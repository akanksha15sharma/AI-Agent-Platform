export const blankWorkflow = () => ({ name: 'Untitled workflow', description: '', steps: [], connections: [] });
export const workflowDraft = (row) => ({ name: row.name, description: row.description || '', steps: row.steps.map((step) => ({ id: step.id, agentId: step.agentId })), connections: row.connections.map(({ from, to }) => ({ from, to })) });
export const chainConnections = (steps) => steps.slice(1).map((step, index) => ({ from: steps[index].id, to: step.id }));
export const isConnected = (workflow) => workflow.steps.length > 0 && chainConnections(workflow.steps).every((link) => workflow.connections.some((edge) => edge.from === link.from && edge.to === link.to));
function reconnect(workflow, steps) {
  const valid = chainConnections(steps);
  return { ...workflow, steps, connections: isConnected(workflow) ? valid : workflow.connections.filter((edge) => valid.some((link) => edge.from === link.from && edge.to === link.to)) };
}
export function moveStep(workflow, from, to) {
  if (from === to || from < 0 || to < 0 || from >= workflow.steps.length || to >= workflow.steps.length) return workflow;
  const steps = [...workflow.steps]; steps.splice(to, 0, steps.splice(from, 1)[0]);
  return reconnect(workflow, steps);
}
export const removeStep = (workflow, id) => reconnect(workflow, workflow.steps.filter((step) => step.id !== id));
export function toggleConnection(workflow, index) {
  const link = chainConnections(workflow.steps)[index];
  if (!link) return workflow;
  const found = workflow.connections.some((edge) => edge.from === link.from && edge.to === link.to);
  return { ...workflow, connections: found ? workflow.connections.filter((edge) => edge.from !== link.from) : [...workflow.connections, link] };
}
export function reduceExecution(state, event) {
  if (event.type === 'start') return { status: 'running', steps: {}, totalSteps: event.totalSteps, output: '', error: '' };
  if (event.type === 'step_started' || event.type === 'step_completed') return { ...state, steps: { ...state.steps, [event.stepId]: { ...state.steps[event.stepId], ...event, status: event.type === 'step_started' ? 'running' : 'completed' } } };
  if (event.type === 'completed') return { ...state, status: 'completed', output: event.output };
  if (event.type === 'error' || event.type === 'cancelled') return { ...state, status: event.type === 'error' ? 'failed' : 'cancelled', error: event.message || '', steps: Object.fromEntries(Object.entries(state.steps).map(([key, step]) => [key, step.status === 'running' ? { ...step, status: event.type === 'error' ? 'failed' : 'cancelled' } : step])) };
  return state;
}
