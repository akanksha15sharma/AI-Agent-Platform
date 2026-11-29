import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import Session from '../models/Session.js';
import User from '../models/User.js';
import { mockDatabase, request, credentials, cookieFrom } from './helpers.js';
import { createResetToken } from '../services/passwordRecovery.js';

const nextPassword = 'a-new-settings-password';
const input = { currentPassword: credentials.password, newPassword: nextPassword, confirmPassword: nextPassword };
async function setup(t) {
  const db = mockDatabase(t);
  const registered = await request('/auth/register', { method: 'POST', body: credentials });
  const cookie = cookieFrom(registered), user = db.users.get(registered.body.user.id);
  const change = (body = input, extra = {}) => request('/auth/change-password', { method: 'POST', body, cookie, ...extra });
  return { db, cookie, user, change };
}

test('change password hashes securely, clears reset links and invalidates all old sessions only for its owner', async (t) => {
  const ctx = await setup(t);
  const second = await request('/auth/login', { method: 'POST', body: credentials });
  const other = await request('/auth/register', { method: 'POST', body: { ...credentials, email: 'other@example.test' } });
  const otherHash = ctx.db.users.get(other.body.user.id).passwordHash;
  const reset = createResetToken();
  ctx.user.passwordResetTokenHash = reset.hash; ctx.user.passwordResetExpiresAt = reset.expiresAt; ctx.user.passwordResetRequestedAt = new Date();
  const result = await ctx.change({ ...input, userId: other.body.user.id, email: 'other@example.test', authVersion: 99 });
  assert.equal(result.status, 200); assert.equal(result.headers['cache-control'], 'no-store');
  assert.match(result.headers['set-cookie'], /Expires=Thu, 01 Jan 1970/);
  assert.ok(await bcrypt.compare(nextPassword, ctx.user.passwordHash)); assert.equal(bcrypt.getRounds(ctx.user.passwordHash), 12);
  assert.equal(ctx.user.authVersion, 1); assert.equal(ctx.user.passwordResetTokenHash, undefined);
  for (const cookie of [ctx.cookie, cookieFrom(second)]) assert.equal((await request('/auth/me', { cookie })).status, 401);
  assert.equal(ctx.db.users.get(other.body.user.id).passwordHash, otherHash);
  assert.equal((await request('/auth/me', { cookie: cookieFrom(other) })).status, 200);
  assert.equal((await request('/auth/login', { method: 'POST', body: credentials })).status, 401);
  const signedIn = await request('/auth/login', { method: 'POST', body: { ...credentials, password: nextPassword } });
  assert.equal(signedIn.status, 200);
  assert.equal((await request('/auth/me', { cookie: cookieFrom(signedIn) })).status, 200);
  assert.equal((await request('/auth/reset-password', { method: 'POST', body: { token: reset.token, password: 'another-new-password' } })).status, 400);
  assert.ok(!JSON.stringify(result.body).includes(nextPassword)); assert.equal(result.body.passwordHash, undefined);
});
test('wrong current password and invalid inputs leave credentials and sessions unchanged', async (t) => {
  const ctx = await setup(t), hash = ctx.user.passwordHash;
  for (const body of [null, {}, { ...input, currentPassword: 'incorrect' }, { ...input, currentPassword: { $ne: null } }, { ...input, currentPassword: '😀'.repeat(19) }, { ...input, newPassword: 'short', confirmPassword: 'short' }, { ...input, newPassword: '😀'.repeat(19), confirmPassword: '😀'.repeat(19) }, { ...input, newPassword: 'null\0-in-password', confirmPassword: 'null\0-in-password' }, { ...input, confirmPassword: 'mismatched-password' }, { ...input, confirmPassword: ['invalid'] }, { ...input, newPassword: credentials.password, confirmPassword: credentials.password }]) {
    assert.equal((await ctx.change(body)).status, 400);
    assert.equal(ctx.user.passwordHash, hash); assert.equal(ctx.user.authVersion, 0);
  }
  assert.equal((await request('/auth/me', { cookie: ctx.cookie })).status, 200);
});
test('password changes require authentication and a trusted Origin', async (t) => {
  const ctx = await setup(t);
  assert.equal((await request('/auth/change-password', { method: 'POST', body: input })).status, 401);
  assert.equal((await ctx.change(input, { origin: 'https://untrusted.example' })).status, 403);
  assert.equal((await ctx.change(input, { origin: '' })).status, 403);
});
test('concurrent password changes cannot both overwrite credentials', async (t) => {
  const ctx = await setup(t);
  const alternative = 'an-alternative-password';
  const results = await Promise.all([ctx.change(), ctx.change({ ...input, newPassword: alternative, confirmPassword: alternative })]);
  assert.equal(results.filter((row) => row.status === 200).length, 1);
  assert.ok(results.some((row) => [401, 409].includes(row.status)));
  assert.equal(ctx.user.authVersion, 1);
  assert.equal((await request('/auth/me', { cookie: ctx.cookie })).status, 401);
});
test('cleanup failure cannot leave an old session authorized after a password change', async (t) => {
  const ctx = await setup(t);
  const original = Session.deleteMany, originalError = console.error;
  Session.deleteMany = async () => { throw new Error('private-database-details'); }; console.error = () => {};
  t.after(() => { Session.deleteMany = original; console.error = originalError; });
  assert.equal((await ctx.change()).status, 200); assert.ok(ctx.db.sessions.size > 0);
  assert.equal((await request('/agents', { cookie: ctx.cookie })).status, 401);
});
test('failed database update returns a safe error and preserves the password and session', async (t) => {
  const ctx = await setup(t), hash = ctx.user.passwordHash;
  const original = User.findOneAndUpdate;
  User.findOneAndUpdate = async () => { throw new Error('private-hash-and-password'); };
  t.after(() => { User.findOneAndUpdate = original; });
  const result = await ctx.change(); assert.equal(result.status, 500);
  assert.ok(!JSON.stringify(result.body).includes('private-hash-and-password'));
  assert.equal(ctx.user.passwordHash, hash); assert.equal(ctx.user.authVersion, 0);
  assert.equal((await request('/auth/me', { cookie: ctx.cookie })).status, 200);
});
test('password change rate limits repeated current-password guesses', async (t) => {
  const ctx = await setup(t);
  for (let i = 0; i < 5; i++) assert.equal((await ctx.change({ ...input, currentPassword: 'incorrect' }, { ip: 'change-password-limit' })).status, 400);
  const limited = await ctx.change(input, { ip: 'change-password-limit' });
  assert.equal(limited.status, 429); assert.ok(Number(limited.headers['retry-after']) > 0);
  assert.equal(ctx.user.authVersion, 0);
});
test('change password works through real Express JSON parsing, cookie authentication and logout', async (t) => {
  const { httpRequest } = await import('./httpHarness.js');
  const ctx = await setup(t);
  const result = await httpRequest('/api/auth/change-password', { method: 'POST', headers: { origin: 'http://localhost:5174', 'content-type': 'application/json', cookie: ctx.cookie }, body: input });
  assert.equal(result.status, 200); assert.equal(result.headers['cache-control'], 'no-store');
  assert.equal((await httpRequest('/api/auth/me', { headers: { cookie: ctx.cookie } })).status, 401);
});
