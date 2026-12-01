import mongoose from 'mongoose';
import User from '../models/User.js';
import Agent from '../models/Agent.js';
import Conversation from '../models/Conversation.js';
import Workflow from '../models/Workflow.js';
import Notification from '../models/Notification.js';
import Session from '../models/Session.js';
import { HttpError } from '../utils/HttpError.js';
import { accountTransactionOptions, accountTransactionsSupported } from './accountWrites.js';

// Password verification happens before opening this short database transaction.
export async function deleteAccount(user) {
  if (!mongoose.isObjectIdOrHexString(user?._id) || typeof user.passwordHash !== 'string') throw new HttpError(401, 'Current account verification is required.');
  if (!await accountTransactionsSupported()) throw new HttpError(503, 'Account deletion requires MongoDB Atlas or a replica set. No changes were made.');
  await mongoose.connection.transaction(async (session) => {
    // Delete/lock the account first: stale credentials or concurrent deletion fail
    // before any associated data is touched. The transaction rolls back on error.
    const removed = await User.deleteOne({ _id: user._id, passwordHash: user.passwordHash }, { session });
    if (!removed.deletedCount) throw new HttpError(409, 'Your account credentials changed. Sign in again before deleting your account.');
    for (const Model of [Agent, Conversation, Workflow, Notification]) {
      await Model.deleteMany({ owner: user._id }, { session });
    }
    await Session.deleteMany({ user: user._id }, { session });
  }, accountTransactionOptions);
}
