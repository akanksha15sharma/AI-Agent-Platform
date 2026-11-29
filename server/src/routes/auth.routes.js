import { RECOVERY_MESSAGE, createResetToken, resetTokenHash, sendPasswordResetEmail, recoveryEmailConfigured } from '../services/passwordRecovery.js';
import { Router } from 'express';
import bcrypt from 'bcrypt';
import User, { publicUser } from '../models/User.js';
import Session from '../models/Session.js';
import { validateCredentials, validateEmail, validatePassword } from '../validation/auth.js';
import { startSession, clearSessionCookie } from '../services/auth.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { databaseReady } from '../middleware/databaseReady.js';
import { createAuthRateLimit } from '../middleware/authRateLimit.js';
import { HttpError } from '../utils/HttpError.js';

const router = Router();
const limit = createAuthRateLimit();
const recoveryLimit = createAuthRateLimit({ limit: 5 });
const resetLimit = createAuthRateLimit({ limit: 10 });
// A real hash makes missing-user logins perform the same bcrypt work.
const dummyHash = await bcrypt.hash('unused-login-comparison-value', 12);
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
router.post('/register', limit, databaseReady, async (req, res) => {
  const { name, email, password } = validateCredentials(req.body, true);
  const passwordHash = await bcrypt.hash(password, 12);
  let user;
  try {
    await User.init(); // Ensure the unique email index exists before accepting registration.
    user = await User.create({ name, email, passwordHash });
  } catch (error) {
    if (error.code === 11000) throw new HttpError(409, 'Unable to register with this email. Try signing in.');
    throw error;
  }
  await startSession(user, res);
  res.status(201).json({ user: publicUser(user) });
});
router.post('/login', limit, databaseReady, async (req, res) => {
  const { email, password } = validateCredentials(req.body);
  const user = await User.findOne({ email }).select('+passwordHash');
  const valid = await bcrypt.compare(password, user?.passwordHash || dummyHash);
  if (!user || !valid) throw new HttpError(401, 'Invalid email or password.');
  await startSession(user, res);
  res.json({ user: publicUser(user) });
});
router.post('/forgot-password', recoveryLimit, databaseReady, async (req, res) => {
  const email = validateEmail(req.body?.email);
  if (!recoveryEmailConfigured()) throw new HttpError(503, 'Password recovery is temporarily unavailable. Please try again later.');
  const reset = createResetToken();
  // Shared, atomic per-account cooldown; don't reveal whether the account exists.
  const user = await User.findOneAndUpdate({ email, $or: [
    { passwordResetRequestedAt: { $exists: false } },
    { passwordResetRequestedAt: { $lte: new Date(Date.now() - 60000) } },
  ] }, { $set: { passwordResetTokenHash: reset.hash, passwordResetExpiresAt: reset.expiresAt, passwordResetRequestedAt: new Date() } }, { new: true, runValidators: true });
  // Send the same HTTP response before external mail I/O to avoid provider timing
  // identifying real accounts. Delivery is bounded, best-effort background work.
  res.json({ message: RECOVERY_MESSAGE });
  if (user) void sendPasswordResetEmail(user.email, reset.token).catch(async () => {
    console.error('Password recovery email delivery failed. Check server email configuration and provider status.');
    // Remove only this failed delivery's token, never a newer reset request.
    await User.updateOne({ _id: user._id, passwordResetTokenHash: reset.hash }, { $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1, passwordResetRequestedAt: 1 } }).catch(() => {});
  });
});
router.post('/reset-password', resetLimit, databaseReady, async (req, res) => {
  const token = req.body?.token;
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new HttpError(400, 'This reset link is invalid or has expired. Request a new one.');
  const passwordHash = await bcrypt.hash(validatePassword(req.body?.password, true), 12);
  // One atomic User update consumes the token, changes the password, and invalidates
  // every earlier JWT/session version. No cross-collection transaction is needed.
  const user = await User.findOneAndUpdate({ passwordResetTokenHash: resetTokenHash(token), passwordResetExpiresAt: { $gt: new Date() } }, {
    $set: { passwordHash }, $inc: { authVersion: 1 },
    $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1, passwordResetRequestedAt: 1 },
  }, { new: true, runValidators: true });
  if (!user) throw new HttpError(400, 'This reset link is invalid or has expired. Request a new one.');
  // Version checks already revoke sessions even if deleting old records fails.
  await Session.deleteMany({ user: user._id, $or: [{ authVersion: { $lt: user.authVersion } }, { authVersion: { $exists: false } }] }).catch(() => { console.error('Old session cleanup failed; sessions remain revoked by credential version.'); });
  clearSessionCookie(res);
  res.json({ message: 'Password updated. Sign in with your new password.' });
});
router.get('/me', databaseReady, requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));
router.post('/logout', databaseReady, requireAuth, async (req, res) => {
  await Session.deleteOne({ _id: req.sessionId, user: req.user._id });
  clearSessionCookie(res);
  res.status(204).end();
});
export default router;
