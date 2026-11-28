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
    throw new ApiError('Cannot reach the server.', 0);
  }

  const data = await response.json().catch((error) => {
    if (error.name === 'AbortError') throw error;
    return null;
  });

  if (method === 'POST' && ((path === '/agents' && response.ok) || (/^\/conversations\/[^/]+\/messages$/.test(path) && !response.ok))) {
    window.dispatchEvent(new Event('notifications:changed'));
  }
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event('auth:expired'));
    }
    throw new ApiError(data?.message ?? 'Request failed.', response.status, Number(response.headers.get('Retry-After')) || 0);
  }
  return data;
}
