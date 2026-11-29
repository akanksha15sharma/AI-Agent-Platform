import { HttpError } from '../utils/HttpError.js';

export function validateCredentials(body, registration = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Credentials are required.');
  const email = validateEmail(body.email);
  const password = validatePassword(body.password, registration);
  if (!registration) return { email, password };
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 100) throw new HttpError(400, 'Name is required and must be at most 100 characters.');
  return { name, email, password };
}

export function validateEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.');
  return email;
}

export function validatePassword(password, strong = false) {
  if (typeof password !== 'string' || !password.length || Buffer.byteLength(password, 'utf8') > 72 || password.includes('\0')) throw new HttpError(400, 'Password must contain 1–72 UTF-8 bytes and no null characters.');
  if (strong && password.length < 12) throw new HttpError(400, 'Use a password with at least 12 characters.');
  return password;
}
