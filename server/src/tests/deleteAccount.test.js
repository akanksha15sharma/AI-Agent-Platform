import { deleteAccount } from '../services/deleteAccount.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Agent from '../models/Agent.js';
import Conversation from '../models/Conversation.js';
import Workflow from '../models/Workflow.js';
import Notification from '../models/Notification.js';
import Session from '../models/Session.js';
import { mockDatabase, request, credentials, cookieFrom, agentInput } from './helpers.js';
import { ACCOUNT_DELETE_CONFIRMATION, validateAccountDeletion } from '../validation/deleteAccount.js';
import { createAccountDocument, withActiveAccount } from '../services/accountWrites.js';
import { recordNotification } from '../services/notifications.js';
import { startSession } from '../services/auth.js';

const body = { currentPassword: credentials.password, confirmation: ACCOUNT_DELETE_CONFIRMATION, acknowledged: true };
const maps = ['users', 'agents', 'conversations', 'workflows', 'notifications', 'sessions'];
async function setup(t) {
  const db = mockDatabase(t);
  const registered = await request('/auth/register', { method: 'POST', body: credentials });
  assert.equal(registered.status, 201);
  const cookie = cookieFrom(registered), owner = registered.body.user.id;
  const agent = (await request('/agents', { method: 'POST', cookie, body: agentInput })).body;
  const conversation = (await request('/conversations', { method: 'POST', cookie, body: { agentId: agent.id } })).body;
  const step = randomUUID();
  const workflow = (await request('/workflows', { method: 'POST', cookie, body: { name: 'Owned workflow', steps: [{ id: step, agentId: agent.id }], connections: [] } })).body;
  await request('/auth/login', { method: 'POST', body: credentials });
  const remove = (data = body, extra = {}) => request('/auth/account', { method: 'DELETE', cookie, body: data && { expectedUserId: owner, ...data }, ...extra });
  return { db, cookie, owner, agent, conversation, workflow, remove };
}

test('account deletion requires exact typed confirmation, acknowledgement and valid current password input', () => {
  assert.equal(validateAccountDeletion({ ...body, expectedUserId: 'test-user' }, 'test-user'), credentials.password);
  for (const data of [null, {}, { ...body, confirmation: 'delete my account' }, { ...body, confirmation: body.confirmation + ' ' }, { ...body, acknowledged: 'true' }, { ...body, acknowledged: false }, { ...body, currentPassword: { $ne: null } }, { ...body, currentPassword: '😀'.repeat(19) }, { ...body, currentPassword: 'bad\0password' }]) assert.throws(() => validateAccountDeletion(data, 'test-user'), { statusCode: 400 });
});
test('deletion removes all owned collections, profile/reset data and sessions while preserving other and legacy data', async (t) => {
  const ctx = await setup(t);
  const user = ctx.db.users.get(ctx.owner); user.avatarData = Buffer.from('synthetic profile'); user.avatarVersion = randomUUID(); user.passwordResetTokenHash = 'a'.repeat(64); user.passwordResetExpiresAt = new Date(Date.now() + 60000);
  const other = await request('/auth/register', { method: 'POST', body: { ...credentials, email: 'other@example.test' } });
  const otherCookie = cookieFrom(other), otherOwner = other.body.user.id;
  const otherAgent = (await request('/agents', { method: 'POST', cookie: otherCookie, body: agentInput })).body;
  await request('/conversations', { method: 'POST', cookie: otherCookie, body: { agentId: otherAgent.id } });
  await request('/workflows', { method: 'POST', cookie: otherCookie, body: { name: 'Other workflow', steps: [], connections: [] } });
  const legacy = new Agent(agentInput); ctx.db.agents.set(legacy.id, legacy);
  const before = Object.fromEntries(maps.map((key) => [key, ctx.db[key].size]));
  const result = await ctx.remove({ ...body, userId: otherOwner, email: 'other@example.test', owner: otherOwner });
  assert.equal(result.status, 204); assert.equal(result.body, undefined); assert.match(result.headers['set-cookie'], /Expires=Thu, 01 Jan 1970/);
  assert.equal(result.headers['cache-control'], 'no-store'); assert.ok(!ctx.db.users.has(ctx.owner));
  for (const key of ['agents', 'conversations', 'workflows', 'notifications']) assert.ok([...ctx.db[key].values()].every((row) => String(row.owner) !== ctx.owner));
  assert.ok([...ctx.db.sessions.values()].every((row) => String(row.user) !== ctx.owner));
  assert.ok(ctx.db.agents.has(legacy.id)); assert.ok(ctx.db.agents.has(otherAgent.id));
  for (const key of maps) assert.ok(ctx.db[key].size < before[key]);
  assert.equal((await request('/auth/me', { cookie: ctx.cookie })).status, 401);
  assert.equal((await request('/auth/me', { cookie: otherCookie })).status, 200);
  assert.equal((await request('/auth/login', { method: 'POST', body: credentials })).status, 401);
  const registered = await request('/auth/register', { method: 'POST', body: credentials }); assert.equal(registered.status, 201); assert.notEqual(registered.body.user.id, ctx.owner);
  assert.deepEqual((await request('/agents', { cookie: cookieFrom(registered) })).body, []);
});
test('wrong password, missing confirmation, no authentication and untrusted Origin never delete data', async (t) => {
  const ctx = await setup(t), sizes = maps.map((key) => ctx.db[key].size);
  assert.equal((await ctx.remove({ ...body, currentPassword: 'incorrect-password' })).status, 400);
  assert.equal((await ctx.remove({ currentPassword: credentials.password })).status, 400);
  assert.equal((await request('/auth/account', { method: 'DELETE', body })).status, 401);
  assert.equal((await ctx.remove(body, { origin: 'https://untrusted.example' })).status, 403);
  assert.deepEqual(maps.map((key) => ctx.db[key].size), sizes);
  assert.equal((await request('/auth/me', { cookie: ctx.cookie })).status, 200);
});
test('a failed cascade rolls back every collection and leaves the account/session usable', async (t) => {
  const ctx = await setup(t), before = maps.map((key) => [...ctx.db[key].keys()]);
  ctx.db.stubModel(Notification, 'deleteMany', async () => { throw new Error('private database details'); });
  const failed = await ctx.remove(); assert.equal(failed.status, 500); assert.equal(failed.headers['set-cookie'], undefined);
  assert.ok(!JSON.stringify(failed.body).includes('private database details'));
  assert.deepEqual(maps.map((key) => [...ctx.db[key].keys()]), before);
  assert.equal((await request('/auth/me', { cookie: ctx.cookie })).status, 200);
  assert.equal((await request('/agents/' + ctx.agent.id, { cookie: ctx.cookie })).status, 200);
});
test('password changes between verification and delete prevent the cascade', async (t) => {
  const ctx = await setup(t), original = User.deleteOne;
  ctx.db.stubModel(User, 'deleteOne', async (filter, options) => {
    assert.ok(options.session.active);
    // Emulate a concurrently committed new hash winning the compare-and-set.
    return { deletedCount: 0 };
  });
  assert.equal((await ctx.remove()).status, 409);
  assert.ok(ctx.db.users.has(ctx.owner)); assert.ok(ctx.db.agents.has(ctx.agent.id));
  assert.equal(typeof original, 'function');
});
test('transaction passes one session to all six deletes, with a guarded account as its first write', async (t) => {
  const ctx = await setup(t), seen = [];
  for (const [Model, method] of [[User, 'deleteOne'], [Agent, 'deleteMany'], [Conversation, 'deleteMany'], [Workflow, 'deleteMany'], [Notification, 'deleteMany'], [Session, 'deleteMany']]) {
    const original = Model[method];
    ctx.db.stubModel(Model, method, async (filter, options) => { seen.push({ Model, filter, session: options.session }); return original(filter, options); });
  }
  assert.equal((await ctx.remove()).status, 204); assert.equal(seen.length, 6);
  assert.equal(seen[0].Model, User); assert.equal(seen[0].filter.passwordHash.length > 20, true);
  assert.ok(seen.every((item) => item.session === seen[0].session));
  for (const item of seen.slice(1, 5)) assert.equal(String(item.filter.owner), ctx.owner);
  assert.equal(String(seen[5].filter.user), ctx.owner);
});
test('stale creation requests after deletion cannot recreate agents, conversations, workflows or sessions', async (t) => {
  const ctx = await setup(t), staleUser = new User(ctx.db.users.get(ctx.owner).toObject());
  // Exercise the deleted-first ordering using stale, already-authorized user data.
  assert.equal((await ctx.remove()).status, 204);
  for (const [Model, values] of [[Agent, { ...agentInput, owner: ctx.owner }], [Conversation, { owner: ctx.owner, agent: ctx.agent.id, agentName: 'Agent' }], [Workflow, { owner: ctx.owner, name: 'Late', steps: [], connections: [] }]]) await assert.rejects(createAccountDocument(Model, values), { statusCode: 401 });
  await assert.rejects(startSession(staleUser, { cookie() { throw new Error('Must not issue cookie'); } }), { statusCode: 401 });
  const error = console.error; console.error = () => {}; t.after(() => { console.error = error; });
  assert.equal(await recordNotification(ctx.owner, { eventKey: 'late', type: 'agent_created', title: 'Late', message: 'Late', resourceType: 'agents', resourceId: ctx.agent.id }), false);
  assert.deepEqual(maps.map((key) => ctx.db[key].size), [0, 0, 0, 0, 0, 0]);
});
test('creation committed before deletion is included, and guarded writes roll back on failure', async (t) => {
  const ctx = await setup(t);
  const row = await createAccountDocument(Agent, { ...agentInput, owner: ctx.owner }); assert.ok(ctx.db.agents.has(row.id));
  const version = ctx.db.users.get(ctx.owner).accountWriteVersion;
  await assert.rejects(withActiveAccount(ctx.owner, async () => { throw new Error('write failed'); }), /write failed/);
  assert.equal(ctx.db.users.get(ctx.owner).accountWriteVersion, version);
  assert.equal((await ctx.remove()).status, 204); assert.equal(ctx.db.agents.size, 0);
});
test('deletion has a separate five-attempt IP limit', async (t) => {
  const ctx = await setup(t);
  for (let i = 0; i < 5; i++) assert.equal((await ctx.remove({ ...body, currentPassword: 'wrong-password' }, { ip: 'delete-account-rate' })).status, 400);
  const limited = await ctx.remove(body, { ip: 'delete-account-rate' }); assert.equal(limited.status, 429); assert.ok(Number(limited.headers['retry-after']) > 0);
  assert.ok(ctx.db.users.has(ctx.owner));
});
test('real Express DELETE JSON/cookie request commits and rejects replay', async (t) => {
  const { httpRequest } = await import('./httpHarness.js'); const ctx = await setup(t);
  const response = await httpRequest('/api/auth/account', { method: 'DELETE', headers: { origin: 'http://localhost:5174', cookie: ctx.cookie, 'content-type': 'application/json' }, body: { ...body, expectedUserId: ctx.owner } });
  assert.equal(response.status, 204); assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal((await httpRequest('/api/auth/me', { headers: { cookie: ctx.cookie } })).status, 401);
});

test('standalone MongoDB preserves existing creation but refuses deletion before any cascade', async (t) => {
  const ctx = await setup(t), db = mongoose.connection.db;
  mongoose.connection.db = { command: async () => ({ ok: 1 }) };
  t.after(() => { mongoose.connection.db = db; });
  const created = await createAccountDocument(Agent, { ...agentInput, owner: ctx.owner });
  assert.ok(ctx.db.agents.has(created.id));
  const response = await ctx.remove(); assert.equal(response.status, 503); assert.match(response.body.message, /replica set/);
  assert.ok(ctx.db.users.has(ctx.owner)); assert.ok(ctx.db.agents.has(ctx.agent.id)); assert.ok(ctx.db.agents.has(created.id));
});

test('stale account identity confirmation cannot delete a different signed-in account', async (t) => {
  const ctx = await setup(t);
  const result = await ctx.remove({ ...body, expectedUserId: new mongoose.Types.ObjectId().toString() });
  assert.equal(result.status, 409); assert.ok(ctx.db.users.has(ctx.owner)); assert.ok(ctx.db.agents.has(ctx.agent.id));
});

test('concurrent deletion attempts commit only once', async (t) => {
  const ctx = await setup(t);
  const results = await Promise.all([ctx.remove(), ctx.remove()]);
  assert.equal(results.filter((result) => result.status === 204).length, 1);
  assert.ok(results.some((result) => [401, 409].includes(result.status)));
  assert.deepEqual(maps.map((key) => ctx.db[key].size), [0, 0, 0, 0, 0, 0]);
});
test('transaction capability lookup failure is sanitized and fails before deletion', async (t) => {
  const ctx = await setup(t), db = mongoose.connection.db;
  mongoose.connection.db = { command: async () => { throw new Error('private topology information'); } };
  t.after(() => { mongoose.connection.db = db; });
  const result = await ctx.remove(); assert.equal(result.status, 503);
  assert.ok(!JSON.stringify(result.body).includes('private topology information'));
  assert.ok(ctx.db.users.has(ctx.owner)); assert.ok(ctx.db.agents.has(ctx.agent.id));
});

test('internal deletion rejects query-shaped or missing account IDs before starting a transaction', async () => {
  for (const _id of [undefined, '', { $ne: null }, ['507f1f77bcf86cd799439011']]) await assert.rejects(deleteAccount({ _id, passwordHash: 'hash' }), { statusCode: 401 });
});
