import test from 'node:test';
import assert from 'node:assert/strict';
import User, { publicUser } from '../models/User.js';
import { normalizeAvatar, validateProfile } from '../validation/profile.js';
import { mockDatabase, request, credentials, cookieFrom } from './helpers.js';
import { png, metadataPng, oversizedDimensions, expandedBomb, invalidFilter } from './profileFixtures.js';

async function setup(t) {
  const db = mockDatabase(t);
  const registration = await request('/auth/register', { method: 'POST', body: credentials });
  const cookie = cookieFrom(registration), user = db.users.get(registration.body.user.id);
  const save = (body, extra = {}) => request('/auth/profile', { method: 'PATCH', body: body && { expectedUserId: user.id, ...body }, cookie, ...extra });
  return { db, cookie, user, save };
}

test('profile validates trimmed names and accepts only bounded, checksummed decodable raster PNGs', () => {
  assert.deepEqual(validateProfile({ name: '  Alex Example  ', email: 'ignored@example.test' }), { name: 'Alex Example' });
  assert.deepEqual(validateProfile({ name: 'Alex', avatar: null }), { name: 'Alex', avatar: null });
  const clean = normalizeAvatar(png);
  assert.equal(clean.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const stripped = normalizeAvatar(metadataPng);
  assert.ok(!stripped.includes(Buffer.from('private metadata'))); assert.deepEqual(stripped, clean);
  for (const name of ['', ' ', 'a'.repeat(101), 'bad\nname', { $ne: null }]) assert.throws(() => validateProfile({ name }), { statusCode: 400 });
  for (const avatar of ['', 'https://remote.example/picture.png', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,AAAA', png + '=', oversizedDimensions, expandedBomb, invalidFilter, { $ne: null }]) assert.throws(() => normalizeAvatar(avatar), { statusCode: 400 });
  const damaged = Buffer.from(png.slice(22), 'base64'); damaged[30] ^= 1;
  assert.throws(() => normalizeAvatar('data:image/png;base64,' + damaged.toString('base64')), { statusCode: 400 });
  assert.throws(() => normalizeAvatar('data:image/png;base64,' + 'A'.repeat(500000)), { statusCode: 413 });
});
test('profile updates persist name and private image, refresh me/login, preserve credentials and allow removal', async (t) => {
  const ctx = await setup(t), originalHash = ctx.user.passwordHash;
  const saved = await ctx.save({ name: '  Updated Name  ', avatar: metadataPng, email: 'attacker@example.test', passwordHash: 'ignored', authVersion: 99 });
  assert.equal(saved.status, 200); assert.equal(saved.body.user.name, 'Updated Name'); assert.equal(saved.body.user.email, credentials.email);
  assert.equal(ctx.user.passwordHash, originalHash); assert.equal(ctx.user.authVersion, 0);
  assert.match(saved.body.user.avatarVersion, /^[a-f0-9-]{36}$/); assert.ok(Buffer.isBuffer(ctx.user.avatarData));
  assert.equal(saved.body.user.avatarData, undefined); assert.equal(ctx.user.toJSON().avatarData, undefined);
  assert.equal(saved.headers['cache-control'], 'no-store');
  const me = await request('/auth/me', { cookie: ctx.cookie }); assert.deepEqual(me.body.user, saved.body.user);
  const login = await request('/auth/login', { method: 'POST', body: credentials }); assert.deepEqual(login.body.user, saved.body.user);
  const image = await request('/auth/profile-picture', { cookie: ctx.cookie });
  assert.equal(image.status, 200); assert.equal(image.headers['content-type'], 'image/png'); assert.equal(image.headers['cache-control'], 'no-store');
  assert.equal(image.headers['cross-origin-resource-policy'], 'same-origin'); assert.equal(image.headers['x-content-type-options'], 'nosniff');
  assert.deepEqual(Buffer.from(image.body), normalizeAvatar(png));
  const version = ctx.user.avatarVersion;
  assert.equal((await ctx.save({ name: 'Name only' })).body.user.avatarVersion, version);
  assert.notEqual((await ctx.save({ name: 'Name only', avatar: png })).body.user.avatarVersion, version);
  const removed = await ctx.save({ name: 'Name only', avatar: null }); assert.equal(removed.body.user.avatarVersion, null);
  assert.equal(ctx.user.avatarData, undefined); assert.equal((await request('/auth/profile-picture', { cookie: ctx.cookie })).status, 404);
  assert.equal((await request('/auth/me', { cookie: ctx.cookie })).status, 200);
});
test('profile identity is authenticated, and pictures cannot be read across accounts', async (t) => {
  const ctx = await setup(t);
  assert.equal((await request('/auth/profile', { method: 'PATCH', body: { name: 'No session' } })).status, 401);
  assert.equal((await request('/auth/profile-picture')).status, 401);
  assert.equal((await ctx.save({ name: 'Changed' }, { origin: 'https://untrusted.example' })).status, 403);
  const other = await request('/auth/register', { method: 'POST', body: { ...credentials, email: 'other@example.test' } });
  await ctx.save({ name: 'Owner', avatar: png, id: other.body.user.id });
  assert.equal(ctx.db.users.get(other.body.user.id).name, credentials.name);
  assert.equal((await request('/auth/profile-picture', { cookie: cookieFrom(other) })).status, 404);
  assert.equal((await request('/auth/me', { cookie: cookieFrom(other) })).body.user.avatarVersion, null);
  assert.equal(publicUser(new User({ name: 'Legacy', email: 'legacy@example.test' })).avatarVersion, null);
});
test('invalid profile writes preserve stored data and database errors are safe', async (t) => {
  const ctx = await setup(t);
  await ctx.save({ name: 'Saved', avatar: png }); const version = ctx.user.avatarVersion;
  for (const body of [{}, { name: ' ' }, { name: 'a'.repeat(101) }, { name: 'Bad image', avatar: expandedBomb }]) assert.equal((await ctx.save(body)).status, 400);
  assert.equal(ctx.user.name, 'Saved'); assert.equal(ctx.user.avatarVersion, version);
  const original = User.findOneAndUpdate; User.findOneAndUpdate = async () => { throw new Error('private database detail'); };
  t.after(() => { User.findOneAndUpdate = original; });
  const failed = await ctx.save({ name: 'Unsaved' }); assert.equal(failed.status, 500); assert.ok(!JSON.stringify(failed.body).includes('private database detail'));
  assert.equal(ctx.user.name, 'Saved');
});
test('profile save racing a password change cannot write under a revoked credential version', async (t) => {
  const ctx = await setup(t), original = User.findOneAndUpdate;
  User.findOneAndUpdate = async (filter, update, options) => { ctx.user.authVersion = 1; return original(filter, update, options); };
  t.after(() => { User.findOneAndUpdate = original; });
  assert.equal((await ctx.save({ name: 'Should not save' })).status, 401); assert.equal(ctx.user.name, credentials.name);
});
test('profile limits repeated updates and serves PNG through real Express/CORS', async (t) => {
  const { httpRequest } = await import('./httpHarness.js');
  const ctx = await setup(t);
  for (let i = 0; i < 20; i++) assert.equal((await ctx.save({ name: 'Profile' }, { ip: 'profile-limit' })).status, 200);
  assert.equal((await ctx.save({ name: 'Blocked' }, { ip: 'profile-limit' })).status, 429);
  const headers = { origin: 'http://localhost:5174', cookie: ctx.cookie, 'content-type': 'application/json' };
  const saved = await httpRequest('/api/auth/profile', { method: 'PATCH', headers, body: { name: 'HTTP Profile', avatar: png, expectedUserId: ctx.user.id } }); assert.equal(saved.status, 200);
  const image = await httpRequest('/api/auth/profile-picture', { headers }); assert.equal(image.status, 200);
  assert.deepEqual(image.bodyBytes, normalizeAvatar(png)); assert.equal(image.headers['access-control-allow-credentials'], 'true');
  assert.equal(image.headers['access-control-allow-origin'], headers.origin);
});

test('stale profile forms cannot update an account after the signed-in identity changes', async (t) => {
  const ctx = await setup(t);
  const other = await request('/auth/register', { method: 'POST', body: { ...credentials, email: 'new-identity@example.test' } });
  const result = await request('/auth/profile', { method: 'PATCH', cookie: cookieFrom(other), body: { name: 'Stale form name', expectedUserId: ctx.user.id } });
  assert.equal(result.status, 409);
  assert.equal(ctx.db.users.get(other.body.user.id).name, credentials.name);
  assert.equal(ctx.user.name, credentials.name);
});
