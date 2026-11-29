import { readApiResponse } from './apiResponse';
import { mutationFeedback, showToast } from '../components/feedback/toastLogic';
import { env } from '../config/env';

export class ApiError extends Error {
  constructor(message, status, retryAfter = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export async function request(path, { method = 'GET', body, signal } = {}) {
  let response;
  try {
    response = await fetch(`${env.apiUrl}${path}`, {
      method,
      credentials: 'include',
      signal,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    if (mutationFeedback(path, method)) showToast('Cannot reach the server. Your changes have not been confirmed.', 'error');
    throw new ApiError('Cannot reach the server.', 0);
  }

  let data;
  try { data = await readApiResponse(response); }
  catch (error) {
    if (error.name === 'AbortError') throw error;
    if (mutationFeedback(path, method)) showToast(error.message, 'error');
    throw new ApiError(error.message, 502);
  }

  if (method === 'POST' && ((path === '/agents' && response.ok) || (/^\/conversations\/[^/]+\/messages$/.test(path) && !response.ok))) {
    window.dispatchEvent(new Event('notifications:changed'));
  }
  const feedback = mutationFeedback(path, method);
  if (feedback && response.ok) showToast(feedback);
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event('auth:expired'));
    }
    if (feedback) showToast(data?.message || 'The action could not finish. Please try again.', 'error');
    throw new ApiError(data?.message ?? 'Request failed.', response.status, Number(response.headers.get('Retry-After')) || 0);
  }
  return data;
}
