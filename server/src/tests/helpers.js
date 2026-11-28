import { EventEmitter } from 'node:events';
import mongoose from 'mongoose';
import { serialize } from 'cookie';
import { errorHandler } from '../middleware/errorHandler.js';
import routes from '../routes/index.js';
import { trustedOrigin } from '../middleware/trustedOrigin.js';
import Agent from '../models/Agent.js';
import User from '../models/User.js';
import Session from '../models/Session.js';

let nextIp = 1;
export function request(path, { method = 'GET', body, cookie, origin = 'http://localhost:5174', ip = `test-${nextIp++}` } = {}) {
  return new Promise((resolve, reject) => {
    const result = { status: 200, headers: {}, body: undefined };
    const res = Object.assign(new EventEmitter(), {
      setHeader(key, value) { result.headers[key.toLowerCase()] = value; },
      status(value) { result.status = value; return this; },
      cookie(name, value, options) { result.headers['set-cookie'] = serialize(name, value, { ...options, maxAge: options.maxAge / 1000 }); return this; },
      clearCookie(name, options) { result.headers['set-cookie'] = serialize(name, '', { ...options, expires: new Date(0) }); return this; },
      json(value) { result.body = JSON.parse(JSON.stringify(value)); resolve(result); },
      end() { resolve(result); },
    });
    const req = { method, url: path, body, ip, headers: { origin, cookie } };
    const finish = (error) => {
      if (!error) return reject(new Error('Route did not respond'));
      errorHandler(error, req, res, reject);
    };
    trustedOrigin(req, res, (error) => error ? finish(error) : routes.handle(req, res, finish));
  });
}

export const cookieFrom = (response) => response.headers['set-cookie'].split(';')[0];
export const credentials = { name: 'Alice Example', email: 'alice@example.com', password: 'a-long-test-password' };
export const agentInput = { name: 'Assistant', description: 'Helps users', instructions: 'Be helpful', category: 'support', status: 'draft' };

export function mockDatabase(t) {
  const users = new Map(), sessions = new Map(), agents = new Map();
  const originalState = mongoose.connection.readyState;
  mongoose.connection.readyState = 1;
  const restores = [];
  function stub(model, key, value) { const original = model[key]; model[key] = value; restores.push(() => { model[key] = original; }); }
  stub(User, 'init', async () => User);
  stub(User, 'create', async (values) => {
    if ([...users.values()].some((user) => user.email === values.email)) { const error = new Error('Duplicate'); error.code = 11000; throw error; }
    const user = new User(values);
    await user.validate();
    users.set(user.id, user);
    return user;
  });
  stub(User, 'findOne', (filter) => ({ select: async () => [...users.values()].find((user) => user.email === filter.email) }));
  stub(User, 'findById', async (id) => users.get(String(id)));
  stub(Session, 'create', async (values) => { const session = new Session(values); await session.validate(); sessions.set(session.id, session); return session; });
  stub(Session, 'findOne', async (filter) => {
    const session = sessions.get(filter._id);
    return session && String(session.user) === String(filter.user) && session.expiresAt > filter.expiresAt.$gt ? session : null;
  });
  stub(Session, 'deleteOne', async (filter) => { const found = sessions.get(filter._id); if (found && String(found.user) === String(filter.user)) sessions.delete(filter._id); });
  const owned = (row, filter) => row && String(row.owner) === String(filter.owner) && String(row._id) === String(filter._id);
  stub(Agent, 'create', async (values) => { const row = new Agent(values); await row.validate(); agents.set(row.id, row); return row; });
  stub(Agent, 'find', (filter) => ({ sort: async () => [...agents.values()].filter((row) => String(row.owner) === String(filter.owner)) }));
  stub(Agent, 'findOne', async (filter) => { const row = agents.get(String(filter._id)); return owned(row, filter) ? row : null; });
  stub(Agent, 'findOneAndUpdate', async (filter, values, options) => {
    if (!options.runValidators) throw new Error('Update must enable validation');
    const row = agents.get(String(filter._id));
    if (!owned(row, filter)) return null;
    row.set(values); await row.validate(); return row;
  });
  stub(Agent, 'findOneAndDelete', async (filter) => { const row = agents.get(String(filter._id)); if (!owned(row, filter)) return null; agents.delete(row.id); return row; });
  t.after(() => { restores.reverse().forEach((restore) => restore()); mongoose.connection.readyState = originalState; });
  return { users, sessions, agents };
}
