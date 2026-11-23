import { Router } from 'express';
import mongoose from 'mongoose';
import Agent from '../models/Agent.js';
import { HttpError } from '../utils/HttpError.js';
import { validateAgent } from '../validation/agent.js';

const router = Router();
router.use((_req, _res, next) => {
  if (mongoose.connection.readyState !== 1) return next(new HttpError(503, 'Database unavailable. Please try again shortly.'));
  next();
});
router.param('id', (_req, _res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) return next(new HttpError(400, 'Invalid agent ID.'));
  next();
});
router.get('/', async (_req, res) => {
  res.json(await Agent.find().sort({ createdAt: -1 }));
});
router.post('/', async (req, res) => {
  res.status(201).json(await Agent.create(validateAgent(req.body)));
});
router.get('/:id', async (req, res) => {
  const agent = await Agent.findById(req.params.id);
  if (!agent) throw new HttpError(404, 'Agent not found.');
  res.json(agent);
});
router.put('/:id', async (req, res) => {
  const agent = await Agent.findByIdAndUpdate(req.params.id, validateAgent(req.body), { new: true, runValidators: true });
  if (!agent) throw new HttpError(404, 'Agent not found.');
  res.json(agent);
});
router.delete('/:id', async (req, res) => {
  const agent = await Agent.findByIdAndDelete(req.params.id);
  if (!agent) throw new HttpError(404, 'Agent not found.');
  res.status(204).end();
});
export default router;
