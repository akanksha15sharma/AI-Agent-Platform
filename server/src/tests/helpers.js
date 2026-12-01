import { EventEmitter } from 'node:events';
import mongoose from 'mongoose';
import { serialize } from 'cookie';
import { errorHandler } from '../middleware/errorHandler.js';
import routes from '../routes/index.js';
import { trustedOrigin } from '../middleware/trustedOrigin.js';
import Agent from '../models/Agent.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import Workflow from '../models/Workflow.js';
import Conversation from '../models/Conversation.js';
import Session from '../models/Session.js';

let nextIp = 1;
export function request(path, { method = 'GET', body, cookie, origin = 'http://localhost:5174', ip = `test-${nextIp++}`, onStreamEvent } = {}) {
  return new Promise((resolve, reject) => {
    const result = { status: 200, headers: {}, body: undefined, events: [] };
    const res = Object.assign(new EventEmitter(), {
      setHeader(key, value) { result.headers[key.toLowerCase()] = value; },
      flushHeaders() { result.streaming = true; },
      write(chunk) { const event = JSON.parse(chunk); result.events.push(event); onStreamEvent?.(event, res); return true; },
      status(value) { result.status = value; return this; },
      cookie(name, value, options) { result.headers['set-cookie'] = serialize(name, value, { ...options, maxAge: options.maxAge / 1000 }); return this; },
      clearCookie(name, options) { result.headers['set-cookie'] = serialize(name, '', { ...options, expires: new Date(0) }); return this; },
      json(value) { result.body = JSON.parse(JSON.stringify(value)); resolve(result); },
      end(value) { if (value !== undefined) result.body = value; resolve(result); },
    });
    const req = { method, url: path, query: Object.fromEntries(new URL(path, 'http://test').searchParams), body, ip, headers: { origin, cookie } };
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
  const users = new Map(), sessions = new Map(), agents = new Map(), conversations = new Map(), workflows = new Map(), notifications = new Map();
  const originalState = mongoose.connection.readyState, originalDb = mongoose.connection.db;
  mongoose.connection.db = { command: async () => ({ setName: 'mock-replica-set', ok: 1 }) };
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
  const userCopy = (row) => row ? new User(row.toObject()) : null;
  stub(User, 'findOne', (filter) => ({ select: async () => userCopy([...users.values()].find((user) => recoveryMatches(user, filter))) }));
  stub(User, 'findById', async (id) => userCopy(users.get(String(id))));
  function recoveryMatches(row, filter) {
    return Object.entries(filter).every(([key, value]) => {
      if (key === '$or') return value.some((part) => recoveryMatches(row, part));
      if (value && typeof value === 'object' && !(value instanceof mongoose.Types.ObjectId)) {
        if ('$exists' in value) return (row[key] !== undefined) === value.$exists;
        if ('$gt' in value) return row[key] > value.$gt;
        if ('$lte' in value) return row[key] <= value.$lte;
        if ('$lt' in value) return row[key] < value.$lt;
      }
      return String(row[key]) === String(value);
    });
  }
  async function updateUser(filter, update, options = {}) {
    const row = [...users.values()].find((item) => recoveryMatches(item, filter));
    if (!row) return null;
    for (const [key, value] of Object.entries(update.$set || {})) row.set(key, value);
    for (const [key, value] of Object.entries(update.$inc || {})) row.set(key, (row[key] || 0) + value);
    for (const key of Object.keys(update.$unset || {})) row.set(key, undefined);
    // Apply synchronously before validation awaits, matching atomic token claims.
    if (options.runValidators) await row.validate();
    return userCopy(row);
  }
  stub(User, 'findOneAndUpdate', updateUser);
  stub(User, 'updateOne', async (filter, update, options) => ({ matchedCount: await updateUser(filter, update, options) ? 1 : 0 }));
  stub(Session, 'deleteMany', async (filter) => {
    let deletedCount = 0;
    for (const [id, row] of sessions) if (recoveryMatches(row, filter)) { sessions.delete(id); deletedCount++; }
    return { deletedCount };
  });
  stub(Session, 'create', async (values) => { const session = new Session(values); await session.validate(); sessions.set(session.id, session); return session; });
  stub(Session, 'findOne', async (filter) => {
    const session = sessions.get(filter._id);
    return session && String(session.user) === String(filter.user) && session.expiresAt > filter.expiresAt.$gt ? session : null;
  });
  stub(Session, 'deleteOne', async (filter) => { const found = sessions.get(filter._id); if (found && String(found.user) === String(filter.user)) sessions.delete(filter._id); });
  const owned = (row, filter) => row && String(row.owner) === String(filter.owner) && String(row._id) === String(filter._id);
  stub(Agent, 'create', async (values) => { const row = new Agent(values); await row.validate(); agents.set(row.id, row); return row; });
  stub(Agent, 'find', (filter) => ({ sort: () => ({ lean: async () => [...agents.values()].filter((row) => String(row.owner) === String(filter.owner)).sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)).map((row) => row.toObject()) }) }));
  stub(Agent, 'findOne', async (filter) => { const row = agents.get(String(filter._id)); return owned(row, filter) ? row : null; });
  stub(Agent, 'findOneAndUpdate', async (filter, values, options) => {
    if (!options.runValidators) throw new Error('Update must enable validation');
    const row = agents.get(String(filter._id));
    if (!owned(row, filter)) return null;
    row.set(values); await row.validate(); return row;
  });
  stub(Agent, 'findOneAndDelete', async (filter) => { const row = agents.get(String(filter._id)); if (!owned(row, filter)) return null; agents.delete(row.id); return row; });
  let tick = Date.now();
  const copy = (row) => row ? new Conversation(row.toObject()) : null;
  const matches = (row, filter) => {
    if (!row) return false;
    for (const [key, value] of Object.entries(filter)) {
      if (key === 'leaseUntil') {
        if (value.$lte && row.leaseUntil > value.$lte) return false;
        if (value.$gt && row.leaseUntil <= value.$gt) return false;
      } else if (String(row[key]) !== String(value)) return false;
    }
    return true;
  };
  stub(Conversation, 'create', async (values) => {
    const row = new Conversation({ ...values, createdAt: new Date(++tick), updatedAt: new Date(tick) });
    await row.validate(); conversations.set(row.id, row); return copy(row);
  });
  stub(Conversation, 'findOne', async (filter) => copy([...conversations.values()].find((row) => matches(row, filter))));
  stub(Conversation, 'find', (filter) => {
    let offset = 0;
    const query = {
      select() { return this; }, sort() { return this; }, skip(value) { offset = value; return this; },
      async limit(value) {
        return [...conversations.values()].filter((row) => matches(row, filter))
          .sort((a, b) => b.updatedAt - a.updatedAt).slice(offset, offset + value)
          .map((row) => { const json = row.toJSON(); delete json.messages; return json; });
      },
    };
    return query;
  });
  async function updateConversation(filter, update, options = {}) {
    const row = [...conversations.values()].find((item) => matches(item, filter));
    if (!row) return null;
    for (const [key, value] of Object.entries(update.$set || {})) row.set(key, value);
    for (const [key, value] of Object.entries(update.$inc || {})) row.set(key, row[key] + value);
    if (update.$push) row.messages.push(...update.$push.messages.$each);
    if (options.timestamps !== false) row.updatedAt = new Date(++tick);
    await row.validate();
    return copy(row);
  }
  stub(Conversation, 'findOneAndUpdate', async (filter, update, options) => {
    if (!options.runValidators) throw new Error('Conversation updates must validate');
    return updateConversation(filter, update, options);
  });
  stub(Conversation, 'updateOne', updateConversation);
  stub(Conversation, 'findOneAndDelete', async (filter) => {
    const row = [...conversations.values()].find((item) => matches(item, filter));
    if (!row) return null; conversations.delete(row.id); return copy(row);
  });
  const workflowCopy = (row) => row ? new Workflow(row.toObject()) : null;
  stub(Workflow, 'create', async (values) => { const row = new Workflow({ ...values, createdAt: new Date(++tick), updatedAt: new Date(tick) }); await row.validate(); workflows.set(row.id, row); return workflowCopy(row); });
  stub(Workflow, 'find', (filter) => ({ sort: async () => [...workflows.values()].filter((row) => matches(row, filter)).sort((a, b) => b.updatedAt - a.updatedAt).map(workflowCopy) }));
  stub(Workflow, 'findOne', async (filter) => workflowCopy([...workflows.values()].find((row) => matches(row, filter))));
  stub(Workflow, 'findOneAndUpdate', async (filter, update, options) => {
    assertValidOptions(options);
    const row = [...workflows.values()].find((item) => matches(item, filter));
    if (!row) return null;
    row.set(update.$set); row.revision += update.$inc.revision; row.updatedAt = new Date(++tick);
    await row.validate(); return workflowCopy(row);
  });
  stub(Workflow, 'findOneAndDelete', async (filter) => { const row = [...workflows.values()].find((item) => matches(item, filter)); if (!row) return null; workflows.delete(row.id); return workflowCopy(row); });
  function assertValidOptions(options) { if (!options.runValidators) throw new Error('Workflow updates must validate'); }
  const notificationCopy = (row) => row ? new Notification(row.toObject()) : null;
  stub(Notification, 'init', async () => Notification);
  stub(Notification, 'updateOne', async (filter, update) => {
    const existing = [...notifications.values()].find((row) => matches(row, filter));
    if (existing) return { matchedCount: 1, upsertedCount: 0 };
    const row = new Notification({ ...update.$setOnInsert, createdAt: new Date(++tick) });
    await row.validate(); notifications.set(row.id, row); return { upsertedCount: 1 };
  });
  stub(Notification, 'find', (filter) => {
    let offset = 0;
    return { sort() { return this; }, skip(value) { offset = value; return this; }, async limit(value) { return [...notifications.values()].filter((row) => matches(row, filter)).sort((a, b) => b.createdAt - a.createdAt).slice(offset, offset + value).map(notificationCopy); } };
  });
  stub(Notification, 'countDocuments', async (filter) => [...notifications.values()].filter((row) => matches(row, filter)).length);
  stub(Notification, 'findOne', async (filter) => notificationCopy([...notifications.values()].find((row) => matches(row, filter))));
  stub(Notification, 'findOneAndUpdate', async (filter, update) => {
    const row = [...notifications.values()].find((item) => matches(item, filter));
    if (!row) return null; row.set(update.$set); await row.validate(); return notificationCopy(row);
  });
  stub(Notification, 'updateMany', async (filter, update) => {
    let modifiedCount = 0;
    for (const row of notifications.values()) if (matches(row, filter)) { row.set(update.$set); modifiedCount++; }
    return { modifiedCount };
  });
  stub(Notification, 'findOneAndDelete', async (filter) => {
    const row = [...notifications.values()].find((item) => matches(item, filter));
    if (!row) return null; notifications.delete(row.id); return notificationCopy(row);
  });
  const collections = [[User, users], [Agent, agents], [Conversation, conversations], [Workflow, workflows], [Notification, notifications], [Session, sessions]];
  stub(User, 'deleteOne', async (filter) => {
    const row = [...users.values()].find((item) => recoveryMatches(item, filter));
    if (!row) return { deletedCount: 0 };
    users.delete(row.id); return { deletedCount: 1 };
  });
  for (const [Model, rows] of collections.slice(1, 5)) stub(Model, 'deleteMany', async (filter) => {
    let deletedCount = 0;
    for (const [id, row] of rows) if (recoveryMatches(row, filter)) { rows.delete(id); deletedCount++; }
    return { deletedCount };
  });
  for (const Model of [Agent, Conversation, Workflow, Session]) {
    stub(Model, 'init', async () => Model);
    const create = Model.create;
    stub(Model, 'create', async (values, options) => {
      if (!Array.isArray(values)) return create(values);
      if (options?.session !== null && !options?.session?.active) throw new Error('Creation must use the active transaction session');
      const result = []; for (const value of values) result.push(await create(value));
      return result;
    });
  }
  // A serial snapshot/rollback test double, not a real MongoDB transaction test.
  let transactionTail = Promise.resolve();
  stub(mongoose.connection, 'transaction', (work) => {
    const task = transactionTail.then(async () => {
      const snapshots = collections.map(([Model, rows]) => [...rows].map(([id, row]) => [id, new Model(row.toObject())]));
      const session = { active: true };
      try { return await work(session); }
      catch (error) { collections.forEach(([, rows], index) => { rows.clear(); for (const [id, row] of snapshots[index]) rows.set(id, row); }); throw error; }
      finally { session.active = false; }
    });
    transactionTail = task.catch(() => {}); return task;
  });
  t.after(() => { restores.reverse().forEach((restore) => restore()); mongoose.connection.readyState = originalState; mongoose.connection.db = originalDb; });
  return { users, sessions, agents, conversations, workflows, notifications, stubModel: stub };
}
