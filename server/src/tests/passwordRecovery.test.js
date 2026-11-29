import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import Session from '../models/Session.js';
import User from '../models/User.js';
import { mockDatabase, request, credentials, cookieFrom } from './helpers.js';
import { createResetToken, resetTokenHash, sendPasswordResetEmail, RECOVERY_MESSAGE, recoveryEmailConfigured } from '../services/passwordRecovery.js';
import { runWorkflow } from '../services/workflows.js';

const newPassword = 'a-new-unique-password';
const post = (path, body, extra) => request('/auth/' + path, { method: 'POST', body, ...extra });
const settle = () => new Promise((resolve) => setImmediate(resolve));
async function setup(t) {
  const db = mockDatabase(t), sent = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push({ url, init, payload: JSON.parse(init.body) }); return new Response('{}'); };
  t.after(() => { globalThis.fetch = original; });
  const registered = await post('register', credentials);
  assert.equal(registered.status, 201);
  const user = db.users.get(registered.body.user.id), cookie = cookieFrom(registered);
  const recover = () => post('forgot-password', { email: credentials.email });
  const token = () => sent.at(-1).payload.text.match(/#token=([a-f0-9]{64})/)[1];
  return { db, sent, user, cookie, recover, token };
}

test('recovery tokens are random 256-bit secrets, hashed at rest and excluded from user JSON', () => {
  const a = createResetToken(), b = createResetToken();
  assert.match(a.token, /^[a-f0-9]{64}$/); assert.notEqual(a.token, b.token);
  assert.equal(a.hash, resetTokenHash(a.token)); assert.notEqual(a.hash, a.token);
  assert.ok(a.expiresAt > new Date(Date.now() + 14 * 60000));
  const user = new User({ ...credentials, passwordHash: 'hash', passwordResetTokenHash: a.hash, passwordResetExpiresAt: a.expiresAt });
  assert.equal(user.toJSON().passwordResetTokenHash, undefined);
  assert.equal(user.toJSON().passwordHash, undefined);
  assert.ok(!User.schema.indexes().some(([, options]) => options.expireAfterSeconds !== undefined));
});
test('forgot password returns generic responses and atomic account cooldown across different IPs', async (t) => {
  const ctx = await setup(t);
  const unknown = await post('forgot-password', { email: 'unknown@example.test' });
  const known = await post('forgot-password', { email: ' ALICE@EXAMPLE.COM ' });
  assert.equal(known.status, 200); assert.deepEqual(known.body, unknown.body);
  assert.equal(known.body.message, RECOVERY_MESSAGE); assert.equal(known.headers['cache-control'], 'no-store');
  assert.equal(ctx.sent.length, 1);
  const hash = ctx.user.passwordResetTokenHash;
  assert.equal(hash, resetTokenHash(ctx.token()));
  assert.ok(!JSON.stringify(known.body).includes(ctx.token()));
  assert.equal((await ctx.recover()).status, 200);
  assert.equal(ctx.sent.length, 1); assert.equal(ctx.user.passwordResetTokenHash, hash);
  assert.equal((await post('forgot-password', { email: { $ne: null } })).status, 400);
});
test('successful reset consumes the link, preserves unrelated accounts and revokes every old session', async (t) => {
  const ctx = await setup(t);
  const secondLogin = await post('login', credentials);
  const other = await post('register', { ...credentials, email: 'other@example.test' });
  await ctx.recover(); const token = ctx.token();
  const reset = await post('reset-password', { token, password: newPassword });
  assert.equal(reset.status, 200); assert.match(reset.headers['set-cookie'], /Expires=Thu, 01 Jan 1970/);
  assert.equal(ctx.user.passwordResetTokenHash, undefined); assert.equal(ctx.user.authVersion, 1);
  assert.ok(await bcrypt.compare(newPassword, ctx.user.passwordHash)); assert.equal(bcrypt.getRounds(ctx.user.passwordHash), 12);
  assert.equal((await request('/auth/me', { cookie: ctx.cookie })).status, 401);
  assert.equal((await request('/agents', { cookie: cookieFrom(secondLogin) })).status, 401);
  assert.equal((await request('/auth/me', { cookie: cookieFrom(other) })).status, 200);
  assert.equal((await post('login', credentials)).status, 401);
  assert.equal((await post('login', { ...credentials, password: newPassword })).status, 200);
  assert.equal((await post('reset-password', { token, password: 'another-new-password' })).status, 400);
});
test('expiry, malformed tokens and weak passwords fail without consuming a valid link', async (t) => {
  const ctx = await setup(t); await ctx.recover(); const token = ctx.token();
  for (const password of ['short', '😀'.repeat(19), 'contains\0null-password', { $ne: null }]) assert.equal((await post('reset-password', { token, password })).status, 400);
  assert.equal(ctx.user.passwordResetTokenHash, resetTokenHash(token));
  for (const value of ['', null, [], token + 'a', 'x'.repeat(64)]) assert.equal((await post('reset-password', { token: value, password: newPassword })).status, 400);
  ctx.user.passwordResetExpiresAt = new Date(Date.now() - 1);
  const expired = await post('reset-password', { token, password: newPassword });
  const invalid = await post('reset-password', { token: 'f'.repeat(64), password: newPassword });
  assert.equal(expired.status, 400); assert.deepEqual(expired.body, invalid.body);
  assert.equal(ctx.user.authVersion, 0);
});
test('new delivery invalidates the older link and concurrent consumers cannot reset twice', async (t) => {
  const ctx = await setup(t); await ctx.recover(); const old = ctx.token();
  ctx.user.passwordResetRequestedAt = new Date(Date.now() - 61000);
  await ctx.recover(); const token = ctx.token(); assert.notEqual(token, old);
  assert.equal((await post('reset-password', { token: old, password: newPassword })).status, 400);
  const results = await Promise.all([post('reset-password', { token, password: newPassword }), post('reset-password', { token, password: 'different-new-password' })]);
  assert.deepEqual(results.map((item) => item.status).sort(), [200, 400]); assert.equal(ctx.user.authVersion, 1);
});
test('credential version fails closed when session cleanup fails, including old workflow sessions', async (t) => {
  const ctx = await setup(t); await ctx.recover();
  const original = Session.deleteMany; Session.deleteMany = async () => { throw new Error('database details'); };
  const originalError = console.error; console.error = () => {};
  t.after(() => { Session.deleteMany = original; console.error = originalError; });
  const sessionId = [...ctx.db.sessions.keys()][0];
  assert.equal((await post('reset-password', { token: ctx.token(), password: newPassword })).status, 200);
  assert.ok(ctx.db.sessions.size > 0);
  assert.equal((await request('/auth/me', { cookie: ctx.cookie })).status, 401);
  await assert.rejects(runWorkflow({ _id: ctx.user._id, steps: [{ id: 'step', agentId: ctx.user._id }] }, 'start', { owner: ctx.user._id, sessionId, signal: new AbortController().signal, emit() {} }), { statusCode: 401 });
});
test('delivery failure retains the generic response and cleans up the unusable token', async (t) => {
  const ctx = await setup(t);
  globalThis.fetch = async () => new Response('private-provider-details', { status: 403 });
  const logs = [], original = console.error; console.error = (message) => logs.push(message);
  t.after(() => { console.error = original; });
  assert.deepEqual((await ctx.recover()).body, { message: RECOVERY_MESSAGE });
  await settle(); assert.equal(ctx.user.passwordResetTokenHash, undefined);
  assert.ok(logs.length); assert.ok(logs.every((line) => !line.includes('private-provider-details') && !line.includes(ctx.user.email)));
});
test('recovery and reset have separate bounded IP limits and reject untrusted origins', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await post('forgot-password', { email: 'valid@example.test' }, { ip: 'recovery-limit-test' })).status, 503);
  const limited = await post('forgot-password', { email: 'valid@example.test' }, { ip: 'recovery-limit-test' });
  assert.equal(limited.status, 429); assert.ok(Number(limited.headers['retry-after']) > 0);
  for (let i = 0; i < 10; i++) await post('reset-password', {}, { ip: 'reset-limit-test' });
  assert.equal((await post('reset-password', {}, { ip: 'reset-limit-test' })).status, 429);
  assert.equal((await post('forgot-password', { email: credentials.email }, { origin: 'https://untrusted.example' })).status, 403);
});
test('email uses server-only provider credentials and trusted fragment links, rejecting unsafe configuration', async () => {
  let body;
  const options = { apiKey: 'secret', from: 'security@example.test', origin: 'http://localhost:5174', fetchImpl: async (url, init) => {
    assert.equal(url, 'https://api.resend.com/emails'); assert.equal(init.headers.Authorization, 'Bearer secret'); assert.ok(init.signal);
    body = JSON.parse(init.body); return new Response('{}');
  } };
  const token = createResetToken().token;
  await sendPasswordResetEmail('alice@example.test', token, options);
  assert.match(body.text, /http:\/\/localhost:5174\/reset-password#token=/);
  assert.ok(!body.text.includes('secret')); assert.deepEqual(body.to, ['alice@example.test']);
  assert.equal(recoveryEmailConfigured({ apiKey: '', from: 'security@example.test' }), false);
  assert.equal(recoveryEmailConfigured({ apiKey: 'secret', from: 'security@example.test' }), true);
  for (const override of [{ apiKey: '' }, { from: '' }, { from: 'bad\r\naddress' }, { origin: 'https://attacker.example' }]) await assert.rejects(sendPasswordResetEmail('alice@example.test', token, { ...options, ...override }));
});

test('a login using a password snapshot from before the reset cannot revive an old credential version', async (t) => {
  const { startSession } = await import('../services/auth.js');
  const { serialize } = await import('cookie');
  const ctx = await setup(t);
  const beforeReset = new User(ctx.user.toObject());
  await ctx.recover();
  assert.equal((await post('reset-password', { token: ctx.token(), password: newPassword })).status, 200);
  let staleCookie;
  await startSession(beforeReset, { cookie(name, token) { staleCookie = serialize(name, token); } });
  assert.equal((await request('/auth/me', { cookie: staleCookie })).status, 401);
  const freshLogin = await post('login', { ...credentials, password: newPassword });
  assert.equal((await request('/auth/me', { cookie: cookieFrom(freshLogin) })).status, 200);
});
test('password recovery journey works through real Express parsing and response headers', async (t) => {
  const { httpRequest } = await import('./httpHarness.js');
  const ctx = await setup(t);
  const headers = { origin: 'http://localhost:5174', 'content-type': 'application/json' };
  const forgot = await httpRequest('/api/auth/forgot-password', { method: 'POST', headers, body: { email: credentials.email } });
  assert.equal(forgot.status, 200); assert.deepEqual(forgot.body, { message: RECOVERY_MESSAGE });
  const reset = await httpRequest('/api/auth/reset-password', { method: 'POST', headers, body: { token: ctx.token(), password: newPassword } });
  assert.equal(reset.status, 200); assert.equal(reset.headers['cache-control'], 'no-store');
  assert.ok(!JSON.stringify(reset.body).includes(ctx.token()));
  assert.equal((await request('/agents', { cookie: ctx.cookie })).status, 401);
});
