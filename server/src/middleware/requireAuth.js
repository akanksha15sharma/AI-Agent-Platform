import { parse } from 'cookie';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Session from '../models/Session.js';
import { COOKIE_NAME, clearSessionCookie, sessionId, verifyToken } from '../services/auth.js';
import { HttpError } from '../utils/HttpError.js';

export async function requireAuth(req, res, next) {
  let claims;
  try {
    const token = parse(req.headers.cookie || '')[COOKIE_NAME];
    if (!token) throw new Error('Missing session');
    claims = verifyToken(token);
    if (typeof claims !== 'object' || typeof claims.jti !== 'string' || typeof claims.exp !== 'number' || !mongoose.isObjectIdOrHexString(claims.sub)) {
      throw new Error('Invalid claims');
    }
  } catch {
    clearSessionCookie(res);
    return next(new HttpError(401, 'Please sign in to continue.'));
  }
  const [session, user] = await Promise.all([
    Session.findOne({ _id: sessionId(claims.jti), user: claims.sub, expiresAt: { $gt: new Date() } }, null, { readPreference: 'primary' }),
    User.findById(claims.sub, null, { readPreference: 'primary' }),
  ]);
  if (!session || !user || (claims.v ?? 0) !== (user.authVersion ?? 0) || (session.authVersion ?? 0) !== (user.authVersion ?? 0)) {
    clearSessionCookie(res);
    return next(new HttpError(401, 'Your session has ended. Please sign in again.'));
  }
  req.user = user;
  req.sessionId = session._id;
  next();
}
