import { HttpError } from '../utils/HttpError.js';

export const categories = ['support', 'research', 'engineering', 'marketing', 'data', 'productivity'];
export const statuses = ['draft', 'active', 'paused'];

export function validateAgent(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'An agent object is required.');
  }
  const result = {};
  for (const [key, max] of [['name', 100], ['description', 1000], ['instructions', 10000]]) {
    if (typeof body[key] !== 'string' || !body[key].trim() || body[key].trim().length > max) {
      throw new HttpError(400, `${key} is required and must be at most ${max} characters.`);
    }
    result[key] = body[key].trim();
  }
  for (const [key, values] of [['category', categories], ['status', statuses]]) {
    if (!values.includes(body[key])) throw new HttpError(400, `Invalid ${key}.`);
    result[key] = body[key];
  }
  return result;
}
