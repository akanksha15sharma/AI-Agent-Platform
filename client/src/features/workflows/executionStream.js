export class ExecutionError extends Error {
  constructor(message, status = 502, retryAfter = 0) { super(message); this.status = status; this.retryAfter = retryAfter; }
}
export async function readExecutionStream(response, onEvent) {
  if (!response.body) throw new ExecutionError('Workflow progress is unavailable.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  function consume(line) {
    let event;
    try { event = JSON.parse(line); } catch { throw new ExecutionError('Workflow progress could not be read.'); }
    if (!event || typeof event !== 'object') throw new ExecutionError('Unexpected workflow progress.');
    if (!['start', 'step_started', 'step_completed', 'completed', 'error', 'cancelled'].includes(event.type)) throw new ExecutionError('Unexpected workflow progress.');
    onEvent(event);
    if (event.type === 'error') throw new ExecutionError(event.message, event.status, event.retryAfter);
    return event.type === 'completed' || event.type === 'cancelled';
  }
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
      if (buffer.length > 256000) throw new ExecutionError('Workflow progress exceeded the response limit.');
      let newline;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1);
        if (line.trim() && consume(line)) return;
      }
      if (done) { if (buffer.trim() && consume(buffer)) return; throw new ExecutionError('The workflow connection ended before completion.'); }
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
