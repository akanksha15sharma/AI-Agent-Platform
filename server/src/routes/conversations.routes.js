import { createAccountDocument } from '../services/accountWrites.js';
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import Conversation, { MAX_CONVERSATION_MESSAGES } from '../models/Conversation.js';
import Agent from '../models/Agent.js';
import { databaseReady } from '../middleware/databaseReady.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { HttpError } from '../utils/HttpError.js';
import { executionFailedNotification } from '../services/notifications.js';
import { generateReply } from '../services/gemini.js';
import { createChatLimiter } from '../services/chatLimiter.js';
import { validateTitle, validateMessage, buildContext } from '../validation/conversation.js';

const router = Router();
const limiter = createChatLimiter();
router.use(databaseReady, requireAuth);
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
const validId = (id) => typeof id === 'string' && mongoose.isObjectIdOrHexString(id);
router.param('id', (_req, _res, next, id) => next(validId(id) ? undefined : new HttpError(400, 'Invalid conversation ID.')));

router.get('/', async (req, res) => {
  const filter = { owner: req.user._id };
  if (req.query.agentId !== undefined) {
    if (!validId(req.query.agentId)) throw new HttpError(400, 'Invalid agent ID.');
    const agent = await Agent.findOne({ _id: req.query.agentId, owner: req.user._id });
    if (!agent) throw new HttpError(404, 'Agent not found.');
    filter.agent = agent._id;
  }
  const pageText = req.query.page ?? '1';
  if (typeof pageText !== 'string' || !/^[1-9]\d{0,4}$/.test(pageText)) throw new HttpError(400, 'Invalid history page.');
  const page = Number(pageText);
  const rows = await Conversation.find(filter).select('-messages').sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * 50).limit(51);
  res.json({ items: rows.slice(0, 50), page, hasMore: rows.length > 50 });
});
router.post('/', async (req, res) => {
  if (!validId(req.body?.agentId)) throw new HttpError(400, 'A valid agent ID is required.');
  const agent = await Agent.findOne({ _id: req.body.agentId, owner: req.user._id });
  if (!agent) throw new HttpError(404, 'Agent not found.');
  const title = req.body.title === undefined ? 'New conversation' : validateTitle(req.body.title);
  const conversation = await createAccountDocument(Conversation, { owner: req.user._id, agent: agent._id, agentName: agent.name, title });
  res.status(201).json(conversation);
});
router.get('/:id', async (req, res) => {
  const conversation = await Conversation.findOne({ _id: req.params.id, owner: req.user._id });
  if (!conversation) throw new HttpError(404, 'Conversation not found.');
  const agent = await Agent.findOne({ _id: conversation.agent, owner: req.user._id });
  // Saved transcripts remain readable when their original agent is deleted.
  res.json({ conversation, agent: agent ? { id: agent.id, name: agent.name } : null });
});
router.patch('/:id', async (req, res) => {
  const title = validateTitle(req.body?.title);
  const conversation = await Conversation.findOneAndUpdate({ _id: req.params.id, owner: req.user._id }, { $set: { title } }, { new: true, runValidators: true });
  if (!conversation) throw new HttpError(404, 'Conversation not found.');
  res.json(conversation);
});
router.delete('/:id', async (req, res) => {
  const conversation = await Conversation.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
  if (!conversation) throw new HttpError(404, 'Conversation not found.');
  res.status(204).end();
});
router.post('/:id/messages', async (req, res) => {
  const input = validateMessage(req.body);
  const filter = { _id: req.params.id, owner: req.user._id };
  const existing = await Conversation.findOne(filter);
  if (!existing) throw new HttpError(404, 'Conversation not found.');
  const agent = await Agent.findOne({ _id: existing.agent, owner: req.user._id });
  if (!agent) throw new HttpError(404, 'This agent is no longer available. Saved messages are read-only.');
  const previous = existing.messages.find((message) => message.role === 'user' && message.requestId === input.requestId);
  if (previous) {
    if (previous.content !== input.content) throw new HttpError(409, 'This request ID was already used for a different message.');
    return res.json({ conversation: existing, replayed: true });
  }
  if (existing.revision !== input.revision) throw new HttpError(409, 'Conversation changed. Reload it before sending again.');
  if (existing.messages.length >= MAX_CONVERSATION_MESSAGES) throw new HttpError(400, 'This conversation has reached 100 turns. Create a new conversation.');
  const release = limiter.acquire(req.user._id);
  const token = randomUUID();
  const controller = new AbortController();
  let executionStarted = false;
  const disconnect = () => controller.abort();
  res.once('close', disconnect);
  try {
    const leased = await Conversation.findOneAndUpdate({ ...filter, revision: input.revision, leaseUntil: { $lte: new Date() } }, {
      $set: { leaseToken: token, leaseUntil: new Date(Date.now() + 75000) },
    }, { new: true, runValidators: true, timestamps: false });
    if (!leased) throw new HttpError(409, 'Conversation changed or is generating a reply. Reload it before sending again.');
    if (leased.messages.length >= MAX_CONVERSATION_MESSAGES) throw new HttpError(400, 'This conversation has reached 100 turns. Create a new conversation.');
    executionStarted = true;
    const reply = await generateReply(agent.instructions, buildContext(leased.messages, input.content), { signal: controller.signal });
    if (controller.signal.aborted || res.destroyed) throw new HttpError(408, 'Chat request cancelled.');
    // Commit the complete exchange in one atomic update, guarded by revision and lease.
    const saved = await Conversation.findOneAndUpdate({ ...filter, revision: input.revision, leaseToken: token, leaseUntil: { $gt: new Date() } }, {
      $push: { messages: { $each: [
        { role: 'user', content: input.content, requestId: input.requestId, createdAt: new Date() },
        { role: 'assistant', content: reply.reply, requestId: input.requestId, model: reply.model, truncated: reply.truncated, createdAt: new Date() },
      ] } },
      $inc: { revision: 1 },
      $set: { leaseToken: null, leaseUntil: new Date(0), lastMessage: reply.reply.slice(0, 160), agentName: agent.name },
    }, { new: true, runValidators: true });
    if (!saved) throw new HttpError(409, 'Conversation changed or was deleted. Reload before retrying.');
    res.json({ conversation: saved, replayed: false });
  } catch (error) {
    if (executionStarted && !controller.signal.aborted) {
      await executionFailedNotification(req.user._id, { resourceType: 'conversations', resourceId: existing._id, name: existing.title, eventId: input.requestId, status: error.statusCode });
    }
    throw error;
  } finally {
    res.off('close', disconnect);
    release();
    // Token matching prevents this request from unlocking a newer request's lease.
    await Conversation.updateOne({ ...filter, leaseToken: token }, { $set: { leaseToken: null, leaseUntil: new Date(0) } }, { timestamps: false }).catch(() => {});
  }
});
export default router;
