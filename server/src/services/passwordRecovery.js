import { createHash, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

export const RECOVERY_MESSAGE = 'If an account exists for that email, password recovery instructions will be sent. Check your inbox and spam folder.';
export const RESET_LIFETIME_MS = 15 * 60 * 1000;
export const resetTokenHash = (token) => createHash('sha256').update(token).digest('hex');
export function createResetToken() {
  const token = randomBytes(32).toString('hex');
  return { token, hash: resetTokenHash(token), expiresAt: new Date(Date.now() + RESET_LIFETIME_MS) };
}
export function recoveryEmailConfigured({ apiKey = env.resendApiKey, from = env.resetEmailFrom } = {}) {
  return Boolean(apiKey && from && !/[\r\n]/.test(from));
}
export async function sendPasswordResetEmail(email, token, {
  fetchImpl = globalThis.fetch, apiKey = env.resendApiKey, from = env.resetEmailFrom, origin = env.passwordResetOrigin,
} = {}) {
  if (!recoveryEmailConfigured({ apiKey, from })) throw new Error('Recovery email configuration unavailable');
  if (!env.clientOrigins.includes(origin)) throw new Error('Untrusted password reset origin');
  const url = new URL('/reset-password', origin);
  // A fragment never travels in HTTP requests, server access logs, or Referer.
  url.hash = new URLSearchParams({ token }).toString();
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [email], subject: 'Reset your AI Agent Platform password',
      text: `A password reset was requested for your AI Agent Platform account.\n\nOpen this link within 15 minutes:\n${url.href}\n\nThis link can be used once. If you did not request this, ignore this email. Your password has not changed.` }),
  });
  if (!response.ok) throw new Error('Recovery email delivery failed');
  // Never parse/log provider error bodies, which can contain email addresses or links.
}
