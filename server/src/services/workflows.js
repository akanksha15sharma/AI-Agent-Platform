import User from '../models/User.js';
import Agent from '../models/Agent.js';
import Workflow from '../models/Workflow.js';
import Session from '../models/Session.js';
import { HttpError } from '../utils/HttpError.js';
import { generateReply } from './gemini.js';

export async function ownedWorkflowAgents(steps, owner) {
  const rows = await Promise.all([...new Set(steps.map((step) => String(step.agentId)))].map((id) => Agent.findOne({ _id: id, owner })));
  if (rows.some((agent) => !agent)) throw new HttpError(404, 'One or more workflow agents is unavailable. Remove or replace those steps.');
  return new Map(rows.map((agent) => [String(agent._id), agent]));
}
function checkSignal(signal) {
  if (signal.aborted) throw signal.reason instanceof HttpError ? signal.reason : new HttpError(408, 'Workflow cancelled.');
}

export async function runWorkflow(workflow, input, { owner, sessionId, signal, emit, generate = generateReply }) {
  emit({ type: 'start', workflowId: String(workflow._id), totalSteps: workflow.steps.length });
  let output = input;
  for (let index = 0; index < workflow.steps.length; index++) {
    checkSignal(signal);
    const step = workflow.steps[index];
    // Recheck permissions at every step; deleted agents or revoked sessions stop execution.
    const [currentWorkflow, agent, session, user] = await Promise.all([
      Workflow.findOne({ _id: workflow._id, owner }, null, { readPreference: 'primary' }),
      Agent.findOne({ _id: step.agentId, owner }, null, { readPreference: 'primary' }),
      Session.findOne({ _id: sessionId, user: owner, expiresAt: { $gt: new Date() } }, null, { readPreference: 'primary' }),
      User.findById(owner, null, { readPreference: 'primary' }),
    ]);
    checkSignal(signal);
    if (!session || !user || (session.authVersion ?? 0) !== (user.authVersion ?? 0)) throw new HttpError(401, 'Your session has ended. Sign in before running again.');
    if (!currentWorkflow || !agent) throw new HttpError(404, 'The workflow or one of its agents is no longer available.');
    emit({ type: 'step_started', index, stepId: step.id, agentName: agent.name, input: output });
    checkSignal(signal);
    const result = await generate(agent.instructions, [{ role: 'user', content: output }], { signal });
    checkSignal(signal);
    output = result.reply;
    emit({ type: 'step_completed', index, stepId: step.id, agentName: agent.name, output, model: result.model, truncated: result.truncated });
  }
  emit({ type: 'completed', output });
  return output;
}
