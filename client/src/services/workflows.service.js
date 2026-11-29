import { showToast } from '../components/feedback/toastLogic';
import { request, ApiError } from './api';
import { env } from '../config/env';
import { readExecutionStream } from '../features/workflows/executionStream';
export const listWorkflows = (signal) => request('/workflows', { signal });
export const getWorkflow = (id, signal) => request(`/workflows/${id}`, { signal });
export const saveWorkflow = (workflow, saved) => request(saved ? `/workflows/${saved.id}` : '/workflows', { method: saved ? 'PUT' : 'POST', body: { ...workflow, ...(saved ? { revision: saved.revision } : {}) } });
export const deleteWorkflow = (id) => request(`/workflows/${id}`, { method: 'DELETE' });
export async function executeWorkflow(id, input, signal, onEvent, revision) {
  let response;
  try { response = await fetch(`${env.apiUrl}/workflows/${id}/execute`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input, revision }), signal }); }
  catch (error) { if (error.name === 'AbortError') throw error; throw new ApiError('Cannot reach the server.', 0); }
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event('auth:expired'));
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.message || 'Workflow could not start.', response.status, Number(response.headers.get('Retry-After')) || 0);
  }
  return readExecutionStream(response, (event) => {
    if (event.type === 'completed') showToast('Workflow completed');
    if (event.type === 'error') showToast(event.message, 'error');
    if (event.type === 'completed' || event.type === 'error') window.dispatchEvent(new Event('notifications:changed'));
    if (event.type === 'error' && event.status === 401) window.dispatchEvent(new Event('auth:expired'));
    onEvent(event);
  });
}
