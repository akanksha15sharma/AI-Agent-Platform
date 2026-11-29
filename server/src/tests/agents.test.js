import { test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { mockDatabase, request, cookieFrom, credentials } from './helpers.js';
import { validateAgent } from '../validation/agent.js';

const input = { name: ' Assistant ', description: 'Helps users', instructions: 'Be helpful', category: 'support', status: 'draft' };
test('validation trims and allowlists fields, rejects invalid input', () => {
  assert.deepEqual(validateAgent({ ...input, admin: true }), { ...input, name: 'Assistant' });
  for (const value of [null, [], {}, { ...input, name: ' ' }, { ...input, description: 'a'.repeat(1001) }, { ...input, instructions: 42 }, { ...input, category: 'other' }, { ...input, status: 'other' }]) {
    assert.throws(() => validateAgent(value), { statusCode: 400 });
  }
});

test('authenticated CRUD contracts, validation, missing records, and database outage', async (t) => {
  mockDatabase(t);
  const registered = await request('/auth/register', { method: 'POST', body: credentials });
  assert.equal(registered.status, 201);
  const cookie = cookieFrom(registered);
  const call = (path = '', method = 'GET', body) => request('/agents' + path, { method, body, cookie });
  assert.deepEqual((await call()).body, []);
  assert.equal((await call('', 'POST', {})).status, 400);
  const created = await call('', 'POST', input);
  assert.equal(created.status, 201);
  assert.equal(created.body.name, 'Assistant');
  const id = created.body.id;
  const listed = (await call()).body;
  assert.equal(listed.length, 1);
  assert.deepEqual(listed[0], created.body, 'lean list preserves the document JSON contract');
  assert.equal(listed[0]._id, undefined);
  assert.equal(listed[0].__v, undefined);
  assert.equal((await call('/bad')).status, 400);
  assert.equal((await call('/' + id)).body.id, id);
  assert.equal((await call('/' + id, 'PUT', { ...input, status: 'invalid' })).status, 400);
  assert.equal((await call('/' + id, 'PUT', { ...input, name: 'Updated' })).body.name, 'Updated');
  assert.equal((await call('/' + id, 'DELETE')).status, 204);
  for (const method of ['GET', 'PUT', 'DELETE']) {
    assert.equal((await call('/' + id, method, method === 'PUT' ? input : undefined)).status, 404);
  }
  mongoose.connection.readyState = 0;
  assert.equal((await call()).status, 503);
});

test('database connection errors never log driver credentials', async (t) => {
  const { connectDB } = await import('../config/db.js');
  const originalConnect = mongoose.connect;
  const originalError = console.error;
  const messages = [];
  t.after(() => { mongoose.connect = originalConnect; console.error = originalError; });
  console.error = (message) => messages.push(message);
  for (const [name, code] of [['MongoParseError', undefined], ['MongoServerError', 18], ['Error', 'ECONNREFUSED']]) {
    mongoose.connect = async () => { const error = new Error('mongodb+srv://user:SECRET@private-host/'); error.name = name; error.code = code; throw error; };
    await connectDB();
  }
  assert.equal(messages.length, 3);
  assert.ok(messages[0].includes('Invalid MongoDB URI'));
  assert.ok(messages[1].includes('authentication failed'));
  assert.ok(messages.every((message) => !message.includes('SECRET') && !message.includes('private-host')));
});

test('agent compound indexes support owner-scoped list and search ordering', async () => {
  const { default: Agent } = await import('../models/Agent.js');
  const keys = Agent.schema.indexes().map(([key]) => key);
  assert.ok(keys.some((key) => JSON.stringify(key) === JSON.stringify({ owner: 1, createdAt: -1, _id: -1 })));
  assert.ok(keys.some((key) => JSON.stringify(key) === JSON.stringify({ owner: 1, updatedAt: -1, _id: -1 })));
});
