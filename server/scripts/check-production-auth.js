// Isolated, synthetic production-config regression; never connects to services.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
Object.assign(process.env, {
  NODE_ENV: 'production', CLIENT_URL: 'https://app.example.test',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/deployment-config-test',
  GEMINI_API_KEY: 'synthetic-not-a-real-key', JWT_SECRET: randomBytes(32).toString('hex'),
  COOKIE_SAME_SITE: 'none', TRUST_PROXY_HOPS: '1', PORT: '10000',
});
const { default: app } = await import('../src/app.js');
const { cookieOptions, COOKIE_NAME, startSession, clearSessionCookie, verifyToken } = await import('../src/services/auth.js');
const { default: Session } = await import('../src/models/Session.js');
const { httpRequest } = await import('../src/tests/httpHarness.js');
assert.equal(app.get('trust proxy'), 1);
assert.equal(COOKIE_NAME, '__Host-ai_agent_session');
assert.deepEqual(cookieOptions, { httpOnly: true, secure: true, sameSite: 'none', path: '/' });
assert.equal(cookieOptions.domain, undefined);
const { default: mongoose } = await import('mongoose');
const { default: User } = await import('../src/models/User.js');
mongoose.connection.db = { command: async () => ({ setName: 'test' }) };
mongoose.connection.transaction = async (work) => work({ test: true });
User.updateOne = async () => ({ matchedCount: 1 });
Session.init = async () => Session;
Session.create = async () => [{}];
let setOptions, clearedOptions;
await startSession({ _id: '507f1f77bcf86cd799439011' }, { cookie(name, token, options) { assert.equal(name, COOKIE_NAME); assert.equal(verifyToken(token).sub, '507f1f77bcf86cd799439011'); setOptions = options; } });
clearSessionCookie({ clearCookie(name, options) { assert.equal(name, COOKIE_NAME); clearedOptions = options; } });
assert.equal(setOptions.sameSite, clearedOptions.sameSite); assert.equal(setOptions.secure, clearedOptions.secure);
const allowed = await httpRequest('/api/agents', { method: 'OPTIONS', headers: { origin: 'https://app.example.test', 'access-control-request-method': 'POST' } });
assert.equal(allowed.status, 204); assert.equal(allowed.headers['access-control-allow-origin'], 'https://app.example.test');
assert.equal(allowed.headers['access-control-allow-credentials'], 'true');
const denied = await httpRequest('/api/auth/login', { method: 'POST', headers: { origin: 'https://attacker.example.test', 'content-type': 'application/json' }, body: {} });
assert.equal(denied.status, 403);
console.log('PASS isolated production JWT/cookie flags, cookie clearing, proxy configuration, credentialed CORS and untrusted-Origin rejection.');
