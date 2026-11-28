import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import Notification from '../models/Notification.js';
import { agentCreatedNotification } from '../services/notifications.js';
import { mockDatabase, request, credentials, cookieFrom, agentInput } from './helpers.js';

const reply = () => new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Done' }] } }] }));
async function setup(t) {
  const db = mockDatabase(t);
  const alice = await request('/auth/register', { method: 'POST', body: credentials });
  const bob = await request('/auth/register', { method: 'POST', body: { ...credentials, email: 'bob@example.com' } });
  const cookie = cookieFrom(alice), bobCookie = cookieFrom(bob);
  const agent = (await request('/agents', { cookie, method: 'POST', body: agentInput })).body;
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  return { db, cookie, bobCookie, alice, bob, agent };
}

test('agent creation creates one owned notification and no notification for invalid creation', async (t) => {
  const { db, cookie, bobCookie, agent } = await setup(t);
  const response = await request('/notifications', { cookie });
  assert.equal(response.status, 200); assert.equal(response.body.items.length, 1);
  const row = response.body.items[0];
  assert.equal(row.type, 'agent_created'); assert.equal(row.href, '/agents/' + agent.id);
  assert.equal(row.readAt, null); assert.equal(response.body.unreadCount, 1);
  assert.equal(row.eventKey, undefined); assert.equal(row.owner, undefined);
  assert.equal((await request('/notifications', { cookie: bobCookie })).body.items.length, 0);
  assert.equal((await request('/agents', { cookie, method: 'POST', body: {} })).status, 400);
  assert.equal(db.notifications.size, 1);
});

test('read-one, read-all, deletion, and count endpoints enforce ownership', async (t) => {
  const { cookie, bobCookie, agent } = await setup(t);
  const note = (await request('/notifications', { cookie })).body.items[0];
  for (const [path, method] of [[`/notifications/${note.id}/read`, 'PATCH'], [`/notifications/${note.id}`, 'DELETE']]) assert.equal((await request(path, { cookie: bobCookie, method })).status, 404);
  assert.equal((await request('/notifications')).status, 401);
  const read = await request(`/notifications/${note.id}/read`, { cookie, method: 'PATCH' });
  assert.equal(read.status, 200); assert.equal(read.body.unreadCount, 0);
  const again = await request(`/notifications/${note.id}/read`, { cookie, method: 'PATCH' });
  assert.equal(again.body.notification.readAt, read.body.notification.readAt);
  await request('/agents', { cookie, method: 'POST', body: { ...agentInput, name: 'Another agent' } });
  await request('/agents', { cookie: bobCookie, method: 'POST', body: { ...agentInput, name: 'Bob agent' } });
  assert.equal((await request('/notifications/unread-count', { cookie })).body.unreadCount, 1);
  const all = await request('/notifications/read-all', { cookie, method: 'PATCH' });
  assert.equal(all.body.modifiedCount, 1); assert.equal(all.body.unreadCount, 0);
  assert.equal((await request('/notifications/unread-count', { cookie: bobCookie })).body.unreadCount, 1);
  const removed = await request(`/notifications/${note.id}`, { cookie, method: 'DELETE' });
  assert.equal(removed.status, 200); assert.equal(removed.body.unreadCount, 0);
  assert.equal((await request(`/agents/${agent.id}`, { cookie })).status, 200);
  assert.equal((await request(`/notifications/${note.id}`, { cookie, method: 'DELETE' })).status, 404);
});

test('duplicate event delivery preserves one notification and its existing read state', async (t) => {
  const { db, cookie, alice, agent } = await setup(t);
  const note = (await request('/notifications', { cookie })).body.items[0];
  const read = await request(`/notifications/${note.id}/read`, { cookie, method: 'PATCH' });
  await agentCreatedNotification(alice.body.user.id, db.agents.get(agent.id));
  const response = await request('/notifications', { cookie });
  assert.equal(response.body.items.length, 1); assert.equal(response.body.unreadCount, 0);
  assert.equal(response.body.items[0].readAt, read.body.notification.readAt);
});

test('workflow completion creates one notification before the terminal event', async (t) => {
  const { db, cookie, agent } = await setup(t);
  const workflow = (await request('/workflows', { cookie, method: 'POST', body: { name: 'One-step run', steps: [{ id: randomUUID(), agentId: agent.id }], connections: [] } })).body;
  globalThis.fetch = async () => reply();
  let seen = false;
  const execution = await request(`/workflows/${workflow.id}/execute`, { cookie, method: 'POST', body: { input: 'Try', revision: 0 }, onStreamEvent(event) { if (event.type === 'completed') seen = [...db.notifications.values()].some((row) => row.type === 'workflow_completed'); } });
  assert.equal(execution.events.at(-1).type, 'completed'); assert.equal(seen, true);
  const list = await request('/notifications', { cookie });
  assert.equal(list.body.items.filter((row) => row.type === 'workflow_completed').length, 1);
  assert.ok(list.body.items.some((row) => row.href === '/workflows/' + workflow.id));
});

test('workflow execution failure notifies its owner without leaking provider details', async (t) => {
  const { cookie, bobCookie, agent } = await setup(t);
  const workflow = (await request('/workflows', { cookie, method: 'POST', body: { name: 'Failing run', steps: [{ id: randomUUID(), agentId: agent.id }], connections: [] } })).body;
  globalThis.fetch = async () => new Response('PROVIDER_SECRET', { status: 429 });
  await request(`/workflows/${workflow.id}/execute`, { cookie, method: 'POST', body: { input: 'PRIVATE_INPUT', revision: 0 } });
  const list = (await request('/notifications', { cookie })).body;
  assert.equal(list.items.filter((row) => row.type === 'execution_failed').length, 1);
  assert.ok(!JSON.stringify(list).includes('PROVIDER_SECRET')); assert.ok(!JSON.stringify(list).includes('PRIVATE_INPUT'));
  assert.equal((await request('/notifications', { cookie: bobCookie })).body.items.length, 0);
});

test('chat failures are notified once per message request while intentional cancellation is not failure', async (t) => {
  const { cookie, agent, db } = await setup(t);
  const conversation = (await request('/conversations', { cookie, method: 'POST', body: { agentId: agent.id, title: 'Chat failure' } })).body;
  const body = { content: 'PRIVATE_PROMPT', revision: 0, requestId: randomUUID() };
  globalThis.fetch = async () => new Response('PROVIDER_SECRET', { status: 503 });
  for (let i = 0; i < 2; i++) assert.equal((await request(`/conversations/${conversation.id}/messages`, { cookie, method: 'POST', body })).status, 503);
  const failures = [...db.notifications.values()].filter((row) => row.type === 'execution_failed');
  assert.equal(failures.length, 1);
  assert.equal(failures[0].resourceType, 'conversations');
  assert.ok(!failures[0].message.includes('PRIVATE_PROMPT'));
  const workflow = (await request('/workflows', { cookie, method: 'POST', body: { name: 'Cancelled run', steps: [{ id: randomUUID(), agentId: agent.id }], connections: [] } })).body;
  await request(`/workflows/${workflow.id}/execute`, { cookie, method: 'POST', body: { input: 'Try', revision: 0 }, onStreamEvent(event, res) { if (event.type === 'step_started') res.emit('close'); } });
  assert.equal([...db.notifications.values()].filter((row) => row.type === 'execution_failed').length, 1);
});

test('notification storage failure never turns successful primary work into an apparent failure', async (t) => {
  const { db, cookie, agent } = await setup(t);
  db.stubModel(Notification, 'updateOne', async () => { throw new Error('PRIVATE_DB_DETAILS'); });
  const originalError = console.error; const logs = [];
  console.error = (message) => logs.push(message);
  t.after(() => { console.error = originalError; });
  const created = await request('/agents', { cookie, method: 'POST', body: { ...agentInput, name: 'Still saved' } });
  assert.equal(created.status, 201); assert.ok(db.agents.has(created.body.id));
  const workflow = (await request('/workflows', { cookie, method: 'POST', body: { name: 'Still completes', steps: [{ id: randomUUID(), agentId: agent.id }], connections: [] } })).body;
  globalThis.fetch = async () => reply();
  const execution = await request(`/workflows/${workflow.id}/execute`, { cookie, method: 'POST', body: { input: 'Try', revision: 0 } });
  assert.equal(execution.events.at(-1).type, 'completed');
  assert.ok(logs.length >= 2); assert.ok(!logs.join(' ').includes('PRIVATE_DB_DETAILS'));
});

test('pagination, unread deletion, invalid IDs, and trusted-origin protection', async (t) => {
  const { db, cookie, alice, agent } = await setup(t);
  for (let i = 0; i < 20; i++) { const row = new Notification({ owner: alice.body.user.id, eventKey: `extra:${i}`, type: 'agent_created', title: `Extra ${i}`, message: 'Created', resourceType: 'agents', resourceId: agent.id, createdAt: new Date(Date.now() + i * 1000) }); db.notifications.set(row.id, row); }
  const first = await request('/notifications', { cookie });
  assert.equal(first.body.items.length, 20); assert.equal(first.body.hasMore, true); assert.equal(first.body.unreadCount, 21);
  assert.equal((await request('/notifications?page=2', { cookie })).body.items.length, 1);
  const deleted = await request(`/notifications/${first.body.items[0].id}`, { cookie, method: 'DELETE' });
  assert.equal(deleted.body.unreadCount, 20);
  assert.equal((await request('/notifications?page=bad', { cookie })).status, 400);
  assert.equal((await request('/notifications/bad/read', { cookie, method: 'PATCH' })).status, 400);
  assert.equal((await request('/notifications/read-all', { cookie, method: 'PATCH', origin: 'http://localhost:5173' })).status, 403);
  assert.equal((await request('/notifications/unread-count', { cookie })).body.unreadCount, 20);
});
