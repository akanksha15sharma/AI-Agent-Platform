import mongoose from 'mongoose';
import { HttpError } from '../utils/HttpError.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function validateWorkflow(body, updating = false) {
  if (!body || typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 100) throw new HttpError(400, 'Workflow name must contain 1–100 characters.');
  if (body.description !== undefined && (typeof body.description !== 'string' || body.description.length > 1000)) throw new HttpError(400, 'Description must be at most 1000 characters.');
  if (!Array.isArray(body.steps) || body.steps.length > 8) throw new HttpError(400, 'A workflow can contain at most 8 agent steps.');
  const ids = new Set();
  const steps = body.steps.map((step) => {
    if (!step || typeof step.id !== 'string' || !uuid.test(step.id) || ids.has(step.id) || typeof step.agentId !== 'string' || !mongoose.isObjectIdOrHexString(step.agentId)) throw new HttpError(400, 'Each step needs a unique UUID and a valid agent ID.');
    ids.add(step.id); return { id: step.id, agentId: step.agentId };
  });
  if (!Array.isArray(body.connections) || body.connections.length > Math.max(0, steps.length - 1)) throw new HttpError(400, 'Invalid workflow connections.');
  const links = new Set();
  const connections = body.connections.map((link) => {
    const index = steps.findIndex((step) => step.id === link?.from);
    if (index < 0 || steps[index + 1]?.id !== link.to || links.has(link.from)) throw new HttpError(400, 'Connect each step only to the next step. Branches and cycles are not supported.');
    links.add(link.from); return { from: link.from, to: link.to };
  });
  if (updating && (!Number.isSafeInteger(body.revision) || body.revision < 0)) throw new HttpError(400, 'A valid workflow revision is required.');
  return { name: body.name.trim(), description: body.description?.trim() || '', steps, connections };
}

export function validateExecution(workflow, input) {
  if (!workflow.steps.length || workflow.connections.length !== workflow.steps.length - 1) throw new HttpError(400, 'Connect all workflow steps before running.');
  if (typeof input !== 'string' || !input.trim() || input.length > 8000) throw new HttpError(400, 'Workflow input must contain 1–8000 characters.');
  return input.trim();
}
