import { createAccountDocument } from './accountWrites.js';
import { createHash, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env, isProduction } from '../config/env.js';
import Session from '../models/Session.js';

export const SESSION_SECONDS = 60 * 60;
export const COOKIE_NAME = isProduction ? '__Host-ai_agent_session' : 'ai_agent_session';
export const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: env.cookieSameSite,
  path: '/',
};
export const sessionId = (jti) => createHash('sha256').update(jti).digest('hex');

export function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret, {
    algorithms: ['HS256'], issuer: 'ai-agent-platform', audience: 'ai-agent-platform-web',
  });
}

export async function startSession(user, res) {
  const jti = randomUUID();
  const token = jwt.sign({ v: user.authVersion ?? 0 }, env.jwtSecret, {
    algorithm: 'HS256', subject: user._id.toString(), jwtid: jti,
    issuer: 'ai-agent-platform', audience: 'ai-agent-platform-web', expiresIn: SESSION_SECONDS,
  });
  const claims = verifyToken(token);
  await createAccountDocument(Session, { _id: sessionId(jti), user: user._id, authVersion: user.authVersion ?? 0, expiresAt: new Date(claims.exp * 1000) });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: SESSION_SECONDS * 1000 });
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions);
}

// The User credential version has already changed atomically before this cleanup.
export async function revokeOlderSessions(user) {
  await Session.deleteMany({ user: user._id, $or: [{ authVersion: { $lt: user.authVersion } }, { authVersion: { $exists: false } }] })
    .catch(() => { console.error('Old session cleanup failed; sessions remain revoked by credential version.'); });
}
