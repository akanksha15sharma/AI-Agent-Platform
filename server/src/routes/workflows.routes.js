import { createAccountDocument } from '../services/accountWrites.js';
import { randomUUID } from 'node:crypto';
import { workflowCompletedNotification, executionFailedNotification } from '../services/notifications.js';
import { Router } from 'express';
import mongoose from 'mongoose';
import Workflow from '../models/Workflow.js';
import { databaseReady } from '../middleware/databaseReady.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { HttpError } from '../utils/HttpError.js';
import { validateWorkflow, validateExecution } from '../validation/workflow.js';
import { ownedWorkflowAgents, runWorkflow } from '../services/workflows.js';
import { createChatLimiter } from '../services/chatLimiter.js';

const router = Router();
const limiter = createChatLimiter({ limit: 5 });
router.use(databaseReady, requireAuth);
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
router.param('id', (_req, _res, next, id) => next(mongoose.isObjectIdOrHexString(id) ? undefined : new HttpError(400, 'Invalid workflow ID.')));
router.get('/', async (req, res) => res.json(await Workflow.find({ owner: req.user._id }).sort({ updatedAt: -1, _id: -1 })));
router.post('/', async (req, res) => {
  const data = validateWorkflow(req.body);
  await ownedWorkflowAgents(data.steps, req.user._id);
  res.status(201).json(await createAccountDocument(Workflow, { ...data, owner: req.user._id }));
});
router.get('/:id', async (req, res) => {
  const row = await Workflow.findOne({ _id: req.params.id, owner: req.user._id });
  if (!row) throw new HttpError(404, 'Workflow not found.');
  res.json(row);
});
router.put('/:id', async (req, res) => {
  const data = validateWorkflow(req.body, true);
  const filter = { _id: req.params.id, owner: req.user._id };
  if (!await Workflow.findOne(filter)) throw new HttpError(404, 'Workflow not found.');
  await ownedWorkflowAgents(data.steps, req.user._id);
  const saved = await Workflow.findOneAndUpdate({ ...filter, revision: req.body.revision }, { $set: data, $inc: { revision: 1 } }, { new: true, runValidators: true });
  if (!saved) throw new HttpError(409, 'Workflow changed. Reload the saved version before editing again.');
  res.json(saved);
});
router.delete('/:id', async (req, res) => {
  if (!await Workflow.findOneAndDelete({ _id: req.params.id, owner: req.user._id })) throw new HttpError(404, 'Workflow not found.');
  res.status(204).end();
});
router.post('/:id/execute', async (req, res) => {
  const workflow = await Workflow.findOne({ _id: req.params.id, owner: req.user._id });
  if (!workflow) throw new HttpError(404, 'Workflow not found.');
  if (!Number.isSafeInteger(req.body?.revision) || req.body.revision < 0) throw new HttpError(400, 'A valid saved workflow revision is required.');
  if (workflow.revision !== req.body.revision) throw new HttpError(409, 'The saved workflow changed. Reload it before running.');
  const input = validateExecution(workflow, req.body?.input);
  await ownedWorkflowAgents(workflow.steps, req.user._id);
  let release;
  try { release = limiter.acquire(req.user._id); }
  catch (error) { if (error.statusCode === 429) error.message = 'Another workflow is running or the workflow start limit was reached. Wait before retrying.'; throw error; }
  const runId = randomUUID();
  const controller = new AbortController();
  const disconnect = () => controller.abort();
  const timer = setTimeout(() => controller.abort(new HttpError(504, 'Workflow exceeded the 120-second execution limit.')), 120000);
  res.once('close', disconnect);
  let completedEvent;
  const writeEvent = (event) => { if (!res.destroyed) res.write(JSON.stringify(event) + '\n'); };
  const emit = (event) => { if (event.type === 'completed') completedEvent = event; else writeEvent(event); };
  try {
    res.setHeader('Content-Type', 'application/x-ndjson');
    res.setHeader('Cache-Control', 'no-store, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    await runWorkflow(workflow.toObject(), input, { owner: req.user._id, sessionId: req.sessionId, signal: controller.signal, emit });
    await workflowCompletedNotification(req.user._id, workflow, runId);
    writeEvent(completedEvent);
  } catch (caught) {
    const error = controller.signal.reason instanceof HttpError ? controller.signal.reason : caught;
    if (controller.signal.aborted && error.statusCode !== 504) emit({ type: 'cancelled', message: 'Workflow cancelled.' });
    else {
      await executionFailedNotification(req.user._id, { resourceType: 'workflows', resourceId: workflow._id, name: workflow.name, eventId: runId, status: error.statusCode });
      emit({ type: 'error', status: error instanceof HttpError ? error.statusCode : 500,
      message: error instanceof HttpError ? error.message : 'Workflow execution failed. Please try again.',
      retryAfter: error instanceof HttpError ? error.retryAfter || 0 : 0 });
    }
  } finally {
    clearTimeout(timer); res.off('close', disconnect); release();
    if (!res.destroyed) res.end();
  }
});
export default router;
