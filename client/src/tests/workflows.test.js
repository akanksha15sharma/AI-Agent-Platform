import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankWorkflow, chainConnections, isConnected, moveStep, removeStep, toggleConnection, reduceExecution } from '../features/workflows/workflowGraph.js';
import { readExecutionStream } from '../features/workflows/executionStream.js';

const graph = () => { const steps = ['a', 'b', 'c'].map((id) => ({ id, agentId: `agent-${id}` })); return { ...blankWorkflow(), steps, connections: chainConnections(steps) }; };

test('visual connections can be added and removed without duplicate edges', () => {
  const initial = { ...graph(), connections: [] };
  const one = toggleConnection(initial, 0), both = toggleConnection(one, 1);
  assert.equal(isConnected(initial), false); assert.equal(isConnected(both), true);
  assert.equal(toggleConnection(both, 0).connections.length, 1);
  assert.equal(initial.connections.length, 0);
});

test('reordering a connected chain reconnects it in the new order without mutating it', () => {
  const initial = graph(); const moved = moveStep(initial, 2, 0);
  assert.deepEqual(moved.steps.map((step) => step.id), ['c', 'a', 'b']);
  assert.deepEqual(moved.connections, [{ from: 'c', to: 'a' }, { from: 'a', to: 'b' }]);
  assert.deepEqual(initial.steps.map((step) => step.id), ['a', 'b', 'c']);
  assert.equal(isConnected(moved), true);
  assert.equal(moveStep(initial, -1, 0), initial);
});

test('removing nodes reconnects complete chains and drops invalid partial links', () => {
  assert.deepEqual(removeStep(graph(), 'b').connections, [{ from: 'a', to: 'c' }]);
  const partial = { ...graph(), connections: [{ from: 'a', to: 'b' }] };
  assert.deepEqual(moveStep(partial, 1, 2).connections, []);
  assert.equal(isConnected(blankWorkflow()), false);
  assert.equal(isConnected({ ...blankWorkflow(), steps: [{ id: 'a' }], connections: [] }), true);
});

test('execution reducer preserves completed outputs on failure and cancellation', () => {
  let state = reduceExecution({}, { type: 'start', totalSteps: 2 });
  state = reduceExecution(state, { type: 'step_started', index: 0, stepId: 'a', input: 'Question' });
  state = reduceExecution(state, { type: 'step_completed', index: 0, stepId: 'a', output: 'First output' });
  state = reduceExecution(state, { type: 'step_started', index: 1, stepId: 'b', input: 'First output' });
  const cancelled = reduceExecution(state, { type: 'cancelled', message: 'Stopped' });
  assert.equal(cancelled.steps.a.output, 'First output'); assert.equal(cancelled.steps.b.status, 'cancelled');
  const failed = reduceExecution(state, { type: 'error', message: 'Quota reached' });
  assert.equal(failed.status, 'failed'); assert.equal(failed.steps.b.status, 'failed');
  assert.equal(state.steps.b.status, 'running');
});

function responseWithChunks(text) {
  const bytes = new TextEncoder().encode(text);
  return new Response(new ReadableStream({ start(controller) { for (let i = 0; i < bytes.length; i += 3) controller.enqueue(bytes.slice(i, i + 3)); controller.close(); } }));
}
test('stream reader handles split UTF-8 and multiple newline-delimited progress events', async () => {
  const events = [{ type: 'start', totalSteps: 1 }, { type: 'step_completed', output: 'Hello 世界' }, { type: 'completed', output: 'Hello 世界' }];
  const received = [];
  await readExecutionStream(responseWithChunks(events.map((event) => JSON.stringify(event)).join('\n') + '\n'), (event) => received.push(event));
  assert.deepEqual(received, events);
});

test('stream reader reports provider errors, incomplete streams, and malformed progress', async () => {
  await assert.rejects(readExecutionStream(responseWithChunks('{"type":"error","status":429,"message":"Quota reached","retryAfter":12}\n'), () => {}), (error) => error.status === 429 && error.retryAfter === 12);
  await assert.rejects(readExecutionStream(responseWithChunks('{"type":"start"}\n'), () => {}), /before completion/);
  await assert.rejects(readExecutionStream(responseWithChunks('not-json\n'), () => {}), /could not be read/);
  await assert.rejects(readExecutionStream(responseWithChunks('null\n'), () => {}), /Unexpected workflow progress/);
});
