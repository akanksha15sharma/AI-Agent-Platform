import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import Agent from '../models/Agent.js';
import Conversation from '../models/Conversation.js';
import Workflow from '../models/Workflow.js';
import { validateSearchQuery, escapeSearchTerm } from '../services/search.js';
import { mockDatabase, request, credentials, cookieFrom, agentInput } from './helpers.js';

function searchDatabase(db, { fail = false } = {}) {
  const calls = [];
  const values = (object, path) => {
    const [key, ...rest] = path.split('.');
    const value = object?.[key];
    if (!rest.length) return [value];
    return (Array.isArray(value) ? value : [value]).flatMap((item) => values(item, rest.join('.')));
  };
  for (const [model, rows] of [[Agent, db.agents], [Conversation, db.conversations], [Workflow, db.workflows]]) {
    db.stubModel(model, 'find', (filter) => {
      assert.ok(filter.owner, 'Private search must have an owner filter');
      calls.push(filter);
      let fields, limit;
      return {
        select(value) { fields = value.split(' '); return this; },
        sort(value) { assert.equal(value.updatedAt, -1); return this; },
        limit(value) { assert.equal(value, 6); limit = value; return this; },
        maxTimeMS(value) { assert.equal(value, 3000); return this; }, lean() { return this; },
        async exec() {
          if (fail) throw new Error('private-db-error');
          return [...rows.values()].filter((row) => String(row.owner) === String(filter.owner) && filter.$and.every((clause) => clause.$or.some((condition) => {
            const [field, regex] = Object.entries(condition)[0];
            return values(row, field).some((value) => typeof value === 'string' && new RegExp(regex.$regex, regex.$options).test(value));
          }))).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, limit)
            .map((row) => Object.fromEntries(fields.map((field) => [field, row[field]])));
        },
      };
    });
  }
  return calls;
}
async function setup(t) {
  const db = mockDatabase(t);
  const alice = await request('/auth/register', { method: 'POST', body: credentials });
  const bob = await request('/auth/register', { method: 'POST', body: { ...credentials, email: 'bob@example.com' } });
  const owner = alice.body.user.id;
  const a = new Agent({ ...agentInput, owner, name: 'Launch helper', description: 'Plans releases', instructions: 'AGENT_SECRET_ONLY', updatedAt: new Date('2026-01-01') });
  db.agents.set(a.id, a);
  const foreign = new Agent({ ...agentInput, owner: bob.body.user.id, name: 'Launch foreign', updatedAt: new Date() }); db.agents.set(foreign.id, foreign);
  const legacy = new Agent({ ...agentInput, name: 'Launch ownerless' }); db.agents.set(legacy.id, legacy);
  const c = new Conversation({ owner, agent: a.id, agentName: a.name, title: 'Launch discussion', updatedAt: new Date(), messages: [{ role: 'user', content: 'NEVER_RETURN_THIS_BODY about release milestones', requestId: randomUUID() }] }); db.conversations.set(c.id, c);
  const foreignC = new Conversation({ owner: bob.body.user.id, agent: foreign.id, agentName: foreign.name, title: 'Launch foreign chat' }); db.conversations.set(foreignC.id, foreignC);
  const w = new Workflow({ owner, name: 'Launch workflow', description: 'Release planning', steps: [], connections: [], updatedAt: new Date() }); db.workflows.set(w.id, w);
  const foreignW = new Workflow({ owner: bob.body.user.id, name: 'Launch foreign workflow', steps: [], connections: [] }); db.workflows.set(foreignW.id, foreignW);
  return { db, alice, bob, cookie: cookieFrom(alice), a, c, w };
}

test('search validation rejects short, oversized, array, and operator inputs', () => {
  assert.equal(validateSearchQuery('  launch   plan '), 'launch plan');
  for (const value of [undefined, null, '', ' ', 'a', 'x'.repeat(101), ['launch'], { $ne: null }]) assert.throws(() => validateSearchQuery(value), { statusCode: 400 });
  const literal = '.*+?^${}()|[]\\';
  const regex = new RegExp(escapeSearchTerm(literal));
  assert.ok(regex.test(literal)); assert.ok(!regex.test('anything'));
});

test('backend searches all three saved types with user isolation and safe direct links', async (t) => {
  const { db, cookie, alice, bob, a, c, w } = await setup(t);
  const calls = searchDatabase(db);
  assert.equal((await request('/search?q=Launch')).status, 401);
  assert.equal(calls.length, 0);
  const response = await request(`/search?q=LAUNCH&owner=${bob.body.user.id}`, { cookie });
  assert.equal(response.status, 200); assert.equal(response.headers['cache-control'], 'no-store');
  assert.deepEqual(response.body.groups.agents.map((row) => row.id), [a.id]);
  assert.deepEqual(response.body.groups.conversations.map((row) => row.id), [c.id]);
  assert.deepEqual(response.body.groups.workflows.map((row) => row.id), [w.id]);
  assert.equal(response.body.groups.agents[0].href, '/agents/' + a.id);
  assert.equal(response.body.groups.conversations[0].href, '/conversations/' + c.id);
  assert.equal(response.body.groups.workflows[0].href, '/workflows/' + w.id);
  assert.ok(calls.every((filter) => String(filter.owner) === alice.body.user.id));
  assert.ok(!JSON.stringify(response.body).includes('foreign'));
  assert.ok(!JSON.stringify(response.body).includes('AGENT_SECRET_ONLY'));
});

test('conversation message text is searchable without returning transcript content', async (t) => {
  const { db, cookie, c } = await setup(t); searchDatabase(db);
  const response = await request('/search?q=release%20milestones', { cookie });
  assert.deepEqual(response.body.groups.conversations.map((row) => row.id), [c.id]);
  assert.ok(!JSON.stringify(response.body).includes('NEVER_RETURN_THIS_BODY'));
  assert.equal(response.body.groups.conversations[0].messages, undefined);
  assert.equal((await request('/search?q=AGENT_SECRET_ONLY', { cookie })).body.groups.agents.length, 0);
});

test('literal regex characters cannot turn a query into a match-all expression', async (t) => {
  const { db, cookie, alice } = await setup(t);
  const row = new Agent({ ...agentInput, owner: alice.body.user.id, name: 'Literal .* example' }); db.agents.set(row.id, row);
  searchDatabase(db);
  const response = await request('/search?q=.*', { cookie });
  assert.deepEqual(response.body.groups.agents.map((result) => result.id), [row.id]);
  assert.equal(response.body.groups.conversations.length, 0);
});

test('search caps each category and reports additional matches instead of pretending it is exhaustive', async (t) => {
  const { db, cookie, alice } = await setup(t);
  for (let i = 0; i < 7; i++) { const row = new Agent({ ...agentInput, owner: alice.body.user.id, name: `Batch ${i}`, updatedAt: new Date(1000 * i) }); db.agents.set(row.id, row); }
  searchDatabase(db);
  const result = await request('/search?q=batch', { cookie });
  assert.equal(result.body.groups.agents.length, 5); assert.equal(result.body.hasMore.agents, true);
  assert.equal(result.body.groups.agents[0].title, 'Batch 6');
  assert.equal(result.body.hasMore.workflows, false);
});

test('search requires every word and matches fields case-insensitively', async (t) => {
  const { db, cookie, a } = await setup(t); searchDatabase(db);
  const result = await request('/search?q=launch%20RELEASES', { cookie });
  assert.deepEqual(result.body.groups.agents.map((row) => row.id), [a.id]);
  assert.equal((await request('/search?q=launch%20nonexistent', { cookie })).body.groups.agents.length, 0);
});

test('invalid queries and database errors have explicit safe failure responses', async (t) => {
  const { db, cookie } = await setup(t);
  const calls = searchDatabase(db, { fail: true });
  for (const query of ['', 'a', 'x'.repeat(101)]) assert.equal((await request('/search?q=' + query, { cookie })).status, 400);
  assert.equal(calls.length, 0);
  const failed = await request('/search?q=launch', { cookie });
  assert.equal(failed.status, 500); assert.equal(failed.body.groups, undefined);
  assert.ok(!JSON.stringify(failed.body).includes('private-db-error'));
});
