import { Router } from 'express';
import mongoose from 'mongoose';
import { databaseReady } from '../middleware/databaseReady.js';
import { requireAuth } from '../middleware/requireAuth.js';
import Agent from '../models/Agent.js';
import { HttpError } from '../utils/HttpError.js';
import { generateReply } from '../services/gemini.js';
import { createChatLimiter } from '../services/chatLimiter.js';
import { validateChat } from '../validation/chat.js';
import { validateAgent } from '../validation/agent.js';

const router = Router();
const chatLimiter = createChatLimiter();
router.use(databaseReady, requireAuth);
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
router.param('id', (_req, _res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) return next(new HttpError(400, 'Invalid agent ID.'));
  next();
});
router.get('/', async (req, res) => {
  res.json(await Agent.find({ owner: req.user._id }).sort({ createdAt: -1 }));
});
router.post('/', async (req, res) => {
  res.status(201).json(await Agent.create({ ...validateAgent(req.body), owner: req.user._id }));
});
router.get('/:id', async (req, res) => {
  const agent = await Agent.findOne({ _id: req.params.id, owner: req.user._id });
  if (!agent) throw new HttpError(404, 'Agent not found.');
  res.json(agent);
});
router.put('/:id', async (req, res) => {
  const agent = await Agent.findOneAndUpdate({ _id: req.params.id, owner: req.user._id }, validateAgent(req.body), { new: true, runValidators: true });
  if (!agent) throw new HttpError(404, 'Agent not found.');
  res.json(agent);
});
router.delete('/:id', async (req, res) => {
  const agent = await Agent.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
  if (!agent) throw new HttpError(404, 'Agent not found.');
  res.status(204).end();
});
router.post('/:id/chat', async (req, res) => {
  // Fetch the prompt from an owned record; never accept client system instructions.
  const agent = await Agent.findOne({ _id: req.params.id, owner: req.user._id });
  if (!agent) throw new HttpError(404, 'Agent not found.');
  const messages = validateChat(req.body);
  const release = chatLimiter.acquire(req.user._id);
  const controller = new AbortController();
  const disconnect = () => controller.abort();
  res.once('close', disconnect);
  try {
    const reply = await generateReply(agent.instructions, messages, { signal: controller.signal });
    if (!res.destroyed) res.json(reply);
  } finally {
    res.off('close', disconnect);
    release();
  }
});
export default router;
