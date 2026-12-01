import mongoose from 'mongoose';
import User from '../models/User.js';
import { HttpError } from '../utils/HttpError.js';

export const accountTransactionOptions = {
  readPreference: 'primary', readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' },
  maxCommitTimeMS: 10000,
};
const topologyChecks = new WeakMap();
export async function accountTransactionsSupported() {
  const db = mongoose.connection.db;
  if (!db) throw new HttpError(503, 'Database connection unavailable.');
  if (!topologyChecks.has(db)) {
    topologyChecks.set(db, db.command({ hello: 1 }, { timeoutMS: 2000 }).then((hello) => Boolean(hello.setName || hello.msg === 'isdbgrid')).catch(() => {
      topologyChecks.delete(db); throw new HttpError(503, 'Could not verify database transaction support. Please try again.');
    }));
  }
  return topologyChecks.get(db);
}
// Creation and deletion write the same User document. MongoDB write conflicts
// serialize them, closing the stale-authentication/orphan-record race.
export async function withActiveAccount(owner, write) {
  // Preserve existing local standalone CRUD. Account deletion is unavailable on
  // standalone servers, so its cross-collection race cannot occur there.
  if (!await accountTransactionsSupported()) {
    const result = await User.updateOne({ _id: owner }, { $inc: { accountWriteVersion: 1 } }, { timestamps: false });
    if (!result.matchedCount) throw new HttpError(401, 'Your account is no longer available. Sign in again.');
    return write(null);
  }
  return mongoose.connection.transaction(async (session) => {
    const result = await User.updateOne({ _id: owner }, { $inc: { accountWriteVersion: 1 } }, { session, timestamps: false });
    if (!result.matchedCount) throw new HttpError(401, 'Your account is no longer available. Sign in again.');
    return write(session);
  }, accountTransactionOptions);
}
export async function createAccountDocument(Model, values, owner = values.owner ?? values.user) {
  // Prepare collection/index metadata outside the transaction (including first use).
  await Model.init();
  return withActiveAccount(owner, async (session) => {
    const [row] = await Model.create([values], { session });
    return row;
  });
}
