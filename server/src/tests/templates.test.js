import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agentTemplates, templateToAgent, getTemplate } from '../../../client/src/features/templates/templateCatalog.js';
import { validateAgent } from '../validation/agent.js';
import { mockDatabase, request, credentials, cookieFrom } from './helpers.js';

test('every template produces a payload accepted by existing server validation', () => {
  for (const template of agentTemplates) {
    const payload = templateToAgent(template);
    assert.deepEqual(validateAgent(payload), payload);
    assert.equal(payload.status, 'draft');
  }
});

test('customized template saves as a new owned agent through the existing API', async (t) => {
  const db = mockDatabase(t);
  const alice = await request('/auth/register', { method: 'POST', body: credentials });
  const bob = await request('/auth/register', { method: 'POST', body: { ...credentials, email: 'bob@example.com' } });
  const cookie = cookieFrom(alice);
  const template = getTemplate('project-planner');
  const original = JSON.stringify(template);
  const customized = { ...templateToAgent(template), name: 'My launch planner', instructions: 'Plan a launch using only the brief I supply.', description: 'A customized launch planning agent.', category: 'marketing', status: 'active' };
  const response = await request('/agents', { cookie, method: 'POST', body: { ...customized, owner: bob.body.user.id, templateId: template.id } });
  assert.equal(response.status, 201);
  assert.equal(response.body.owner, alice.body.user.id);
  for (const key of Object.keys(customized)) assert.equal(response.body[key], customized[key]);
  assert.equal(response.body.templateId, undefined);
  const loaded = await request(`/agents/${response.body.id}`, { cookie });
  assert.equal(loaded.body.instructions, customized.instructions);
  const another = await request('/agents', { cookie, method: 'POST', body: templateToAgent(template) });
  assert.equal(another.status, 201);
  assert.notEqual(another.body.id, response.body.id);
  assert.equal(another.body.status, 'draft');
  assert.equal(JSON.stringify(template), original);
  assert.equal(db.agents.size, 2);
  assert.equal((await request('/agents', { cookie: cookieFrom(bob) })).body.length, 0);
  assert.equal((await request(`/agents/${response.body.id}`, { cookie: cookieFrom(bob) })).status, 404);
  assert.equal((await request('/agents', { method: 'POST', body: templateToAgent(template) })).status, 401);
  assert.equal((await request('/agents', { cookie, method: 'POST', body: { ...customized, instructions: ' ' } })).status, 400);
  assert.equal(db.agents.size, 2);
});
