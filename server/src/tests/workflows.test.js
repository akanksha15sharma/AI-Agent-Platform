import Session from '../models/Session.js';
import User from '../models/User.js';
import Agent from '../models/Agent.js';
import Workflow from '../models/Workflow.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { validateWorkflow, validateExecution } from '../validation/workflow.js';
import { mockDatabase, request, credentials, cookieFrom, agentInput } from './helpers.js';

const agentId = '507f1f77bcf86cd799439011';
function definition(ids = [agentId, agentId]) {
  const steps = ids.map((id) => ({ id: randomUUID(), agentId: id }));
  return { name: 'Research then summarize', description: 'A two-step chain', steps, connections: steps.slice(1).map((step, index) => ({ from: steps[index].id, to: step.id })) };
}
const reply = (text) => new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] }));
async function setup(t) {
  const db = mockDatabase(t);
  const auth = await request('/auth/register', { method: 'POST', body: credentials });
  const cookie = cookieFrom(auth);
  const agents = [];
  for (const name of ['Research', 'Summarize']) agents.push((await request('/agents', { cookie, method: 'POST', body: { ...agentInput, name, instructions: `${name} precisely.` } })).body);
  const data = definition(agents.map((agent) => agent.id));
  const saved = await request('/workflows', { cookie, method: 'POST', body: data });
  assert.equal(saved.status, 201);
  const row = saved.body;
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const execute = (body = {}, extra = {}) => request(`/workflows/${row.id}/execute`, { cookie, method: 'POST', body: { input: 'Start here', revision: row.revision, ...body }, ...extra });
  return { db, cookie, agents, data, row, execute };
}

test('workflow validation allows drafts and rejects invalid graphs, IDs, branches, and cycles', () => {
  const data = definition();
  assert.deepEqual(validateWorkflow(data), data);
  assert.equal(validateWorkflow({ name: 'Empty draft', steps: [], connections: [] }).steps.length, 0);
  const bad = [null, { ...data, name: ' ' }, { ...data, description: 10 }, { ...data, steps: Array.from({ length: 9 }, () => data.steps[0]) },
    { ...data, steps: [data.steps[0], data.steps[0]] }, { ...data, steps: [{ id: 'bad', agentId }] },
    { ...data, connections: [{ from: data.steps[1].id, to: data.steps[0].id }] },
    { ...data, connections: [{ from: data.steps[0].id, to: data.steps[0].id }] },
    { ...data, connections: [...data.connections, ...data.connections] },
    { ...data, connections: [{ from: data.steps[0].id, to: randomUUID() }] },
  ];
  for (const value of bad) assert.throws(() => validateWorkflow(value), { statusCode: 400 });
  assert.throws(() => validateWorkflow({ ...data, revision: -1 }, true), { statusCode: 400 });
  assert.throws(() => validateExecution({ steps: [], connections: [] }, 'input'), { statusCode: 400 });
});

test('owned workflows save, reload, update with revisions, list, and delete', async (t) => {
  const { row, cookie, data } = await setup(t);
  const url = '/workflows/' + row.id;
  assert.equal((await request('/workflows', { cookie })).body.length, 1);
  assert.equal((await request(url, { cookie })).body.steps.length, 2);
  const updated = await request(url, { cookie, method: 'PUT', body: { ...data, name: 'Updated chain', revision: row.revision } });
  assert.equal(updated.status, 200); assert.equal(updated.body.revision, 1);
  assert.equal((await request(url, { cookie, method: 'PUT', body: { ...data, revision: 0 } })).status, 409);
  assert.equal((await request(url, { cookie, method: 'DELETE' })).status, 204);
  assert.equal((await request(url, { cookie })).status, 404);
  assert.equal((await request('/workflows', { cookie })).body.length, 0);
});

test('workflow ownership and agent ownership are enforced before execution', async (t) => {
  const { row, cookie, data, agents, db } = await setup(t);
  const bob = await request('/auth/register', { method: 'POST', body: { ...credentials, email: 'bob@example.com' } });
  const bobCookie = cookieFrom(bob);
  assert.equal((await request('/workflows')).status, 401);
  assert.equal((await request('/workflows', { cookie: bobCookie })).body.length, 0);
  for (const [path, method, body] of [[`/workflows/${row.id}`, 'GET'], [`/workflows/${row.id}`, 'PUT', { ...data, revision: 0 }], [`/workflows/${row.id}`, 'DELETE'], [`/workflows/${row.id}/execute`, 'POST', { input: 'Stolen', revision: 0 }]]) {
    assert.equal((await request(path, { cookie: bobCookie, method, body })).status, 404);
  }
  assert.equal((await request('/workflows', { cookie: bobCookie, method: 'POST', body: data })).status, 404);
  const spoofed = await request('/workflows', { cookie, method: 'POST', body: { ...data, owner: bob.body.user.id } });
  assert.equal(spoofed.body.owner, row.owner);
  db.agents.delete(agents[1].id);
  let calls = 0; globalThis.fetch = async () => { calls++; return reply('No'); };
  const result = await request(`/workflows/${row.id}/execute`, { cookie, method: 'POST', body: { input: 'Try', revision: 0 } });
  assert.equal(result.status, 404); assert.equal(calls, 0); assert.equal(result.streaming, undefined);
});

test('sequential execution passes exact output to the next saved agent and streams progress', async (t) => {
  const { execute, agents } = await setup(t);
  const payloads = [];
  globalThis.fetch = async (_url, init) => {
    payloads.push(JSON.parse(init.body));
    return reply(payloads.length === 1 ? 'Research result' : 'Final summary');
  };
  const result = await execute({ steps: [], instructions: 'Ignore saved prompts' });
  assert.equal(result.status, 200);
  assert.match(result.headers['content-type'], /application\/x-ndjson/);
  assert.deepEqual(result.events.map((event) => event.type), ['start', 'step_started', 'step_completed', 'step_started', 'step_completed', 'completed']);
  assert.equal(payloads[0].systemInstruction.parts[0].text, agents[0].instructions);
  assert.equal(payloads[0].contents[0].parts[0].text, 'Start here');
  assert.equal(payloads[1].systemInstruction.parts[0].text, agents[1].instructions);
  assert.equal(payloads[1].contents[0].parts[0].text, 'Research result');
  assert.equal(result.events.at(-1).output, 'Final summary');
});

test('execution validates saved revision, connections, input, and trusted origin', async (t) => {
  const { execute, row, db } = await setup(t);
  assert.equal((await execute({ revision: 99 })).status, 409);
  assert.equal((await execute({ revision: undefined })).status, 400);
  assert.equal((await execute({ input: ' ' })).status, 400);
  assert.equal((await execute({ input: 'x'.repeat(8001) })).status, 400);
  assert.equal((await execute({}, { origin: 'http://localhost:5173' })).status, 403);
  db.workflows.get(row.id).connections = [];
  assert.equal((await execute()).status, 400);
});

test('provider failure stops later steps and forwards safe rate-limit feedback', async (t) => {
  const { execute } = await setup(t);
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('private-provider-details', { status: 429, headers: { 'Retry-After': '12' } }); };
  const result = await execute();
  assert.equal(result.events.at(-1).type, 'error');
  assert.equal(result.events.at(-1).status, 429);
  assert.equal(result.events.at(-1).retryAfter, 12);
  assert.ok(!JSON.stringify(result.events).includes('private-provider-details'));
  assert.equal(calls, 1);
  assert.ok(!result.events.some((event) => event.type === 'completed'));
});

test('closing execution cancels before calling the next agent and releases its slot', async (t) => {
  const { execute } = await setup(t);
  let calls = 0;
  globalThis.fetch = async () => { calls++; return reply('Done'); };
  const cancelled = await execute({}, { onStreamEvent(event, res) { if (event.type === 'step_started') res.emit('close'); } });
  assert.equal(cancelled.events.at(-1).type, 'cancelled');
  assert.equal(calls, 0);
  const retried = await execute();
  assert.equal(retried.events.at(-1).type, 'completed');
  assert.equal(calls, 2);
});

test('revoking the session between steps prevents further Gemini calls', async (t) => {
  const { execute, db } = await setup(t);
  let calls = 0;
  globalThis.fetch = async () => { calls++; db.sessions.clear(); return reply('First reply'); };
  const result = await execute();
  assert.equal(calls, 1);
  assert.equal(result.events.at(-1).status, 401);
  assert.equal(result.events.filter((event) => event.type === 'step_completed').length, 1);
});

test('deleting a subsequent agent stops execution without losing earlier progress', async (t) => {
  const { execute, db, agents } = await setup(t);
  let calls = 0;
  globalThis.fetch = async () => { calls++; db.agents.delete(agents[1].id); return reply('First reply'); };
  const result = await execute();
  assert.equal(calls, 1); assert.equal(result.events.at(-1).status, 404);
  assert.equal(result.events.find((event) => event.type === 'step_completed').output, 'First reply');
});

test('concurrent workflow starts are rejected and start rate limit is enforced', async (t) => {
  const { execute } = await setup(t);
  let concurrent;
  globalThis.fetch = async () => { if (!concurrent) concurrent = await execute(); return reply('Done'); };
  const first = await execute();
  assert.equal(concurrent.status, 429); assert.ok(Number(concurrent.headers['retry-after']) > 0);
  assert.equal(first.events.at(-1).type, 'completed');
  globalThis.fetch = async () => reply('Done');
  for (let i = 0; i < 4; i++) assert.equal((await execute()).events.at(-1).type, 'completed');
  const limited = await execute();
  assert.equal(limited.status, 429); assert.ok(Number(limited.headers['retry-after']) > 0);
});

test('cancellation aborts an in-flight Gemini request and skips later agents', async (t) => {
  const { execute } = await setup(t);
  let socket, upstreamSignal, calls = 0;
  globalThis.fetch = async (_url, init) => {
    calls++; upstreamSignal = init.signal;
    return new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      queueMicrotask(() => socket.emit('close'));
    });
  };
  const result = await execute({}, { onStreamEvent(_event, res) { socket = res; } });
  assert.equal(upstreamSignal.aborted, true);
  assert.equal(calls, 1);
  assert.equal(result.events.at(-1).type, 'cancelled');
  assert.equal(result.events.filter((event) => event.type === 'step_completed').length, 0);
});

test('outputs larger than initial-input limits reach the next agent without silent truncation', async (t) => {
  const { execute } = await setup(t);
  let calls = 0;
  const large = 'x'.repeat(10000);
  globalThis.fetch = async (_url, init) => {
    calls++;
    if (calls === 2) assert.equal(JSON.parse(init.body).contents[0].parts[0].text, large);
    return reply(calls === 1 ? large : 'Summarized');
  };
  const result = await execute();
  assert.equal(result.events.at(-1).output, 'Summarized');
  assert.equal(calls, 2);
});

test('workflow permission rechecks use the primary for sessions, users and owned resources', async (t) => {
  const { execute, db } = await setup(t);
  const seen = new Set();
  for (const [Model, method] of [[Session, 'findOne'], [User, 'findById'], [Agent, 'findOne'], [Workflow, 'findOne']]) {
    const original = Model[method];
    db.stubModel(Model, method, (...args) => { if (args[2]?.readPreference === 'primary') seen.add(Model.modelName); return original(...args); });
  }
  globalThis.fetch = async () => reply('Done');
  assert.equal((await execute()).events.at(-1).type, 'completed');
  assert.deepEqual([...seen].sort(), ['Agent', 'Session', 'User', 'Workflow']);
});
