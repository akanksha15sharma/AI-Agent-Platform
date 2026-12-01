import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import Agent from '../models/Agent.js';
import { env } from '../config/env.js';
import { COOKIE_NAME, SESSION_SECONDS, verifyToken } from '../services/auth.js';
import { createAuthRateLimit } from '../middleware/authRateLimit.js';
import { validateCredentials } from '../validation/auth.js';
import { mockDatabase, request, credentials, agentInput, cookieFrom } from './helpers.js';

test('registration validation rejects weak, oversized, and malformed credentials', () => {
  for (const body of [null, [], {}, { ...credentials, email: { $ne: null } }, { ...credentials, name: ' ' }, { ...credentials, password: 'short' }, { ...credentials, password: '😀'.repeat(19) }, { ...credentials, password: 'has\0null-long-password' }]) {
    assert.throws(() => validateCredentials(body, true), { statusCode: 400 });
  }
  assert.equal(validateCredentials({ ...credentials, email: ' ALICE@EXAMPLE.COM ' }, true).email, 'alice@example.com');
});

test('registration hashes passwords, cookies hold JWTs, /me restores identity, logout revokes replay', async (t) => {
  const db = mockDatabase(t);
  const registered = await request('/auth/register', { method: 'POST', body: { ...credentials, email: ' ALICE@EXAMPLE.COM ', owner: 'ignored' } });
  assert.equal(registered.status, 201);
  assert.deepEqual(Object.keys(registered.body), ['user']);
  assert.deepEqual(Object.keys(registered.body.user).sort(), ['avatarVersion', 'email', 'id', 'name']);
  const stored = db.users.get(registered.body.user.id);
  assert.notEqual(stored.passwordHash, credentials.password);
  assert.equal(bcrypt.getRounds(stored.passwordHash), 12);
  assert.ok(await bcrypt.compare(credentials.password, stored.passwordHash));
  const cookie = cookieFrom(registered);
  const header = registered.headers['set-cookie'];
  assert.match(header, /HttpOnly/);
  assert.match(header, /SameSite=Strict/);
  assert.match(header, /Max-Age=3600/);
  assert.equal(registered.headers['cache-control'], 'no-store');
  const token = decodeURIComponent(cookie.slice(cookie.indexOf('=') + 1));
  const claims = verifyToken(token);
  assert.equal(claims.sub, stored.id);
  assert.equal(claims.exp - claims.iat, SESSION_SECONDS);
  assert.equal(claims.passwordHash, undefined);
  const me = await request('/auth/me', { cookie });
  assert.deepEqual(me.body, registered.body);
  assert.equal((await request('/auth/register', { method: 'POST', body: credentials })).status, 409);
  assert.equal((await request('/auth/login', { method: 'POST', body: { ...credentials, password: 'wrong-password' } })).status, 401);
  assert.equal((await request('/auth/login', { method: 'POST', body: { ...credentials, email: 'missing@example.com' } })).status, 401);
  const login = await request('/auth/login', { method: 'POST', body: credentials });
  assert.equal(login.status, 200);
  const loginCookie = cookieFrom(login);
  const logout = await request('/auth/logout', { method: 'POST', cookie: loginCookie });
  assert.equal(logout.status, 204);
  assert.match(logout.headers['set-cookie'], /Expires=Thu, 01 Jan 1970/);
  assert.equal((await request('/auth/me', { cookie: loginCookie })).status, 401);
  assert.equal((await request('/agents', { cookie: loginCookie })).status, 401);
  // Logging out this browser does not unexpectedly revoke another login session.
  assert.equal((await request('/auth/me', { cookie })).status, 200);
  db.users.delete(stored.id);
  assert.equal((await request('/auth/me', { cookie })).status, 401);
});

test('authentication rejects missing, tampered, expired, wrong-algorithm, and unknown-session tokens', async (t) => {
  mockDatabase(t);
  assert.equal((await request('/agents')).status, 401);
  const registration = await request('/auth/register', { method: 'POST', body: credentials });
  const cookie = cookieFrom(registration);
  const claims = verifyToken(decodeURIComponent(cookie.slice(cookie.indexOf('=') + 1)));
  const sign = (options, key = env.jwtSecret) => jwt.sign({}, key, {
    subject: claims.sub, jwtid: claims.jti, issuer: 'ai-agent-platform', audience: 'ai-agent-platform-web', expiresIn: 3600, ...options,
  });
  const badTokens = [
    'not-a-token', sign({}, 'wrong-key'), sign({ expiresIn: -1 }), sign({ algorithm: 'HS384' }),
    sign({ jwtid: 'unknown-session' }), sign({ audience: 'another-app' }), sign({ issuer: 'another-issuer' }),
  ];
  for (const token of badTokens) assert.equal((await request('/agents', { cookie: `${COOKIE_NAME}=${token}` })).status, 401);
});

test('ownership isolates users and preserves inaccessible legacy agents', async (t) => {
  const db = mockDatabase(t);
  const alice = await request('/auth/register', { method: 'POST', body: credentials });
  const bob = await request('/auth/register', { method: 'POST', body: { ...credentials, name: 'Bob', email: 'bob@example.com' } });
  const aliceCookie = cookieFrom(alice), bobCookie = cookieFrom(bob);
  const created = await request('/agents', { method: 'POST', cookie: aliceCookie, body: { ...agentInput, owner: bob.body.user.id } });
  assert.equal(created.body.owner, alice.body.user.id);
  const legacy = new Agent(agentInput);
  db.agents.set(legacy.id, legacy);
  assert.equal((await request('/agents', { cookie: bobCookie })).body.length, 0);
  assert.equal((await request('/agents', { cookie: aliceCookie })).body.length, 1);
  for (const method of ['GET', 'PUT', 'DELETE']) {
    const options = { method, cookie: bobCookie, body: method === 'PUT' ? agentInput : undefined };
    assert.equal((await request('/agents/' + created.body.id, options)).status, 404);
    assert.equal((await request('/agents/' + legacy.id, { ...options, cookie: aliceCookie })).status, 404);
  }
  const updated = await request('/agents/' + created.body.id, { method: 'PUT', cookie: aliceCookie, body: { ...agentInput, owner: bob.body.user.id, name: 'Still Alice’s' } });
  assert.equal(updated.body.owner, alice.body.user.id);
  assert.ok(db.agents.has(legacy.id));
  assert.ok(db.agents.has(created.body.id));
});

test('mutation origin checks protect login, logout, and agent writes', async (t) => {
  mockDatabase(t);
  for (const origin of [undefined, 'null', 'http://localhost:5173', 'https://attacker.example']) {
    // null explicitly represents an absent Origin; helper defaults only undefined.
    for (const path of ['/auth/login', '/auth/register', '/auth/logout', '/agents']) {
      assert.equal((await request(path, { method: 'POST', body: credentials, origin: origin ?? null })).status, 403);
    }
  }
});

test('login/registration rate limiter returns 429 and Retry-After', () => {
  const limit = createAuthRateLimit({ limit: 2 });
  const req = { ip: 'same-client' };
  const headers = {};
  const res = { setHeader: (key, value) => { headers[key] = value; } };
  let error;
  limit(req, res, (err) => { error = err; }); assert.equal(error, undefined);
  limit(req, res, (err) => { error = err; }); assert.equal(error, undefined);
  limit(req, res, (err) => { error = err; }); assert.equal(error.statusCode, 429);
  assert.ok(Number(headers['Retry-After']) > 0);
});
