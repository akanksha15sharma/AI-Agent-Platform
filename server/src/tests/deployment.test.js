import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { deploymentSettings } from '../config/deployment.js';
import { httpRequest } from './httpHarness.js';

const production = { NODE_ENV: 'production', CLIENT_URL: 'https://app.example.test/', MONGODB_URI: 'mongodb+srv://placeholder', GEMINI_API_KEY: 'test-key' };
test('deployment configuration requires exact HTTPS origins, explicit secrets and safe cookie/proxy settings', () => {
  assert.deepEqual(deploymentSettings({}), { clientOrigins: ['http://localhost:5174'], cookieSameSite: 'strict', trustProxyHops: 0, port: 5001 });
  assert.deepEqual(deploymentSettings({ ...production, PORT: '10000' }), { clientOrigins: ['https://app.example.test'], cookieSameSite: 'none', trustProxyHops: 1, port: 10000 });
  assert.equal(deploymentSettings({ ...production, COOKIE_SAME_SITE: 'lax' }).cookieSameSite, 'lax');
  for (const override of [{ CLIENT_URL: '*' }, { CLIENT_URL: 'http://app.example.test' }, { CLIENT_URL: 'https://app.example.test/path' }, { CLIENT_URL: 'https://user:secret@app.example.test' }, { CLIENT_URL: '' }, { MONGODB_URI: '' }, { GEMINI_API_KEY: '' }, { TRUST_PROXY_HOPS: 'true' }, { TRUST_PROXY_HOPS: '-1' }, { PORT: '0' }, { COOKIE_SAME_SITE: 'invalid' }]) assert.throws(() => deploymentSettings({ ...production, ...override }));
  assert.throws(() => deploymentSettings({ COOKIE_SAME_SITE: 'none' }));
});
test('readiness fails closed for disconnected or unresponsive MongoDB; liveness stays available', async (t) => {
  const state = mongoose.connection.readyState, db = mongoose.connection.db;
  t.after(() => { mongoose.connection.readyState = state; mongoose.connection.db = db; });
  mongoose.connection.readyState = 0;
  assert.equal((await httpRequest('/api/health')).status, 200);
  const down = await httpRequest('/api/health/ready');
  assert.equal(down.status, 503); assert.equal(down.headers['cache-control'], 'no-store');
  mongoose.connection.readyState = 1;
  mongoose.connection.db = { command: async (value, options) => { assert.deepEqual(value, { ping: 1 }); assert.equal(options.timeoutMS, 2000); return { ok: 1 }; } };
  assert.equal((await httpRequest('/api/health/ready')).status, 200);
  mongoose.connection.db = { command: async () => { throw new Error('private-driver-details'); } };
  const failed = await httpRequest('/api/health/ready');
  assert.equal(failed.status, 503); assert.ok(!JSON.stringify(failed.body).includes('private-driver-details'));
});
