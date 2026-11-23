import { test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import router from '../routes/agents.routes.js';
import Agent from '../models/Agent.js';
import { validateAgent } from '../validation/agent.js';

const input = { name: ' Assistant ', description: 'Helps users', instructions: 'Be helpful', category: 'support', status: 'draft' };
test('validation trims and allowlists fields, rejects invalid input', () => {
  assert.deepEqual(validateAgent({ ...input, admin: true }), { ...input, name: 'Assistant' });
  for (const value of [null, [], {}, { ...input, name: ' ' }, { ...input, description: 'a'.repeat(1001) }, { ...input, instructions: 42 }, { ...input, category: 'other' }, { ...input, status: 'other' }]) {
    assert.throws(() => validateAgent(value), { statusCode: 400 });
  }
});

test('CRUD route contracts, validation, missing records, and database outage', async (t) => {
  // Stub persistence so these contract checks never contact a database.
  const originals = Object.fromEntries(['find', 'create', 'findById', 'findByIdAndUpdate', 'findByIdAndDelete'].map((key) => [key, Agent[key]]));
  const ready = mongoose.connection.readyState;
  mongoose.connection.readyState = 1;
  const id = '507f1f77bcf86cd799439011';
  let record;
  Agent.find = () => ({ sort: async () => record ? [record] : [] });
  Agent.create = async (value) => (record = { ...value, id });
  Agent.findById = async () => record;
  Agent.findByIdAndUpdate = async (_id, value) => record ? (record = { ...value, id }) : null;
  Agent.findByIdAndDelete = async () => { const old = record; record = null; return old; };
  t.after(() => {
    Object.assign(Agent, originals);
    mongoose.connection.readyState = ready;
  });
  async function request(path = '', method = 'GET', body) {
    return new Promise((resolve, reject) => {
      const result = { status: 200, json: async () => result.body, text: async () => '' };
      const res = {
        status(code) { result.status = code; return this; },
        json(value) { result.body = value; resolve(result); },
        end() { resolve(result); },
      };
      router.handle({ method, url: path || '/', body, headers: {} }, res, (error) => {
        if (!error) return reject(new Error('Route did not respond'));
        result.status = error.statusCode || 500;
        result.body = { message: error.message };
        resolve(result);
      });
    });
  }
  assert.deepEqual(await (await request()).json(), []);
  assert.equal((await request('', 'POST', {})).status, 400);
  const created = await request('', 'POST', input);
  assert.equal(created.status, 201);
  assert.equal((await created.json()).name, 'Assistant');
  assert.equal((await (await request()).json()).length, 1);
  assert.equal((await request('/bad')).status, 400);
  assert.equal((await (await request('/' + id)).json()).id, id);
  assert.equal((await request('/' + id, 'PUT', { ...input, status: 'invalid' })).status, 400);
  assert.equal((await (await request('/' + id, 'PUT', { ...input, name: 'Updated' })).json()).name, 'Updated');
  const removed = await request('/' + id, 'DELETE');
  assert.equal(removed.status, 204);
  assert.equal(await removed.text(), '');
  assert.equal((await request('/' + id)).status, 404);
  assert.equal((await request('/' + id, 'PUT', input)).status, 404);
  assert.equal((await request('/' + id, 'DELETE')).status, 404);
  mongoose.connection.readyState = 0;
  assert.equal((await request()).status, 503);
});
