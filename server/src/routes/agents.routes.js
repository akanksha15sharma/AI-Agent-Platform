import { createAccountDocument } from '../services/accountWrites.js';
import { Router } from 'express';
import mongoose from 'mongoose';
import { databaseReady } from '../middleware/databaseReady.js';
import { requireAuth } from '../middleware/requireAuth.js';
import Agent from '../models/Agent.js';
import { HttpError } from '../utils/HttpError.js';
import { agentCreatedNotification } from '../services/notifications.js';
import { validateAgent } from '../validation/agent.js';

const router = Router();
router.use(databaseReady, requireAuth);
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
router.param('id', (_req, _res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) return next(new HttpError(400, 'Invalid agent ID.'));
  next();
});
router.get('/', async (req, res) => {
  // Read-only lists do not need hydrated Mongoose documents. Preserve the JSON contract.
  const rows = await Agent.find({ owner: req.user._id }).sort({ createdAt: -1, _id: -1 }).lean();
  res.json(rows.map(({ _id, __v, ...agent }) => ({ ...agent, id: String(_id) })));
});
router.post('/', async (req, res) => {
  const agent = await createAccountDocument(Agent, { ...validateAgent(req.body), owner: req.user._id });
  await agentCreatedNotification(req.user._id, agent);
  res.status(201).json(agent);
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
export default router;
