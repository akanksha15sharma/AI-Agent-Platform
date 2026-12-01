import { withActiveAccount } from './accountWrites.js';
import Notification from '../models/Notification.js';

// Primary work must not be retried merely because its notification failed to save.
// Unique event keys make duplicate delivery safe without resetting read state.
export async function recordNotification(owner, event) {
  try {
    await Notification.init();
    await withActiveAccount(owner, (session) => Notification.updateOne({ owner, eventKey: event.eventKey }, { $setOnInsert: { ...event, owner, readAt: null } }, { session, upsert: true, runValidators: true, maxTimeMS: 3000 }));
    return true;
  } catch (error) {
    if (error.code === 11000) return true;
    console.error('Notification persistence failed.');
    return false;
  }
}
export const agentCreatedNotification = (owner, agent) => recordNotification(owner, {
  eventKey: `agent-created:${agent.id}`, type: 'agent_created', title: 'Agent created',
  message: `Your agent “${agent.name}” is ready to configure or run.`, resourceType: 'agents', resourceId: agent._id,
});
export const workflowCompletedNotification = (owner, workflow, runId) => recordNotification(owner, {
  eventKey: `workflow-completed:${runId}`, type: 'workflow_completed', title: 'Workflow completed',
  message: `“${workflow.name}” completed all ${workflow.steps.length} steps.`, resourceType: 'workflows', resourceId: workflow._id,
});
export function executionFailedNotification(owner, { resourceType, resourceId, name, eventId, status }) {
  const reason = status === 429 ? 'The provider rate or quota limit was reached.' : status === 504 ? 'The execution timed out.' : status === 401 ? 'The session ended.' : status === 404 ? 'A required resource became unavailable.' : 'The execution could not finish.';
  return recordNotification(owner, {
    eventKey: `execution-failed:${resourceType}:${resourceId}:${eventId}`, type: 'execution_failed', title: 'Execution failed',
    message: `“${name}”: ${reason}`, resourceType, resourceId,
  });
}
