import { deleteAccount } from '../services/deleteAccount.js';
import { validateAccountDeletion } from '../validation/deleteAccount.js';
import { randomUUID } from 'node:crypto';
import { validateProfile } from '../validation/profile.js';
import { RECOVERY_MESSAGE, createResetToken, resetTokenHash, sendPasswordResetEmail, recoveryEmailConfigured } from '../services/passwordRecovery.js';
import { Router } from 'express';
import bcrypt from 'bcrypt';
import User, { publicUser } from '../models/User.js';
import Session from '../models/Session.js';
import { validateCredentials, validateEmail, validatePassword } from '../validation/auth.js';
import { startSession, clearSessionCookie, revokeOlderSessions } from '../services/auth.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { databaseReady } from '../middleware/databaseReady.js';
import { createAuthRateLimit } from '../middleware/authRateLimit.js';
import { HttpError } from '../utils/HttpError.js';

const router = Router();
const limit = createAuthRateLimit();
const recoveryLimit = createAuthRateLimit({ limit: 5 });
const deleteLimit = createAuthRateLimit({ limit: 5 });
const profileLimit = createAuthRateLimit({ limit: 20 });
const changeLimit = createAuthRateLimit({ limit: 5 });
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
  await revokeOlderSessions(user);
  clearSessionCookie(res);
  res.json({ message: 'Password updated. Sign in with your new password.' });
});
router.post('/change-password', databaseReady, requireAuth, changeLimit, async (req, res) => {
  const currentPassword = validatePassword(req.body?.currentPassword);
  const newPassword = validatePassword(req.body?.newPassword, true);
  if (typeof req.body?.confirmPassword !== 'string' || req.body.confirmPassword !== newPassword) throw new HttpError(400, 'New password and confirmation must match.');
  // Identity comes from the authenticated session, never a supplied email/user ID.
  const user = await User.findOne({ _id: req.user._id }).select('+passwordHash');
  if (!user) { clearSessionCookie(res); throw new HttpError(401, 'Your session has ended. Sign in again.'); }
  if (!await bcrypt.compare(currentPassword, user.passwordHash)) throw new HttpError(400, 'Current password is incorrect.');
  if (currentPassword === newPassword) throw new HttpError(400, 'Choose a new password different from your current password.');
  const passwordHash = await bcrypt.hash(newPassword, 12);
  // Compare-and-set rejects changes racing another password change or recovery.
  const updated = await User.findOneAndUpdate({ _id: user._id, passwordHash: user.passwordHash }, {
    $set: { passwordHash }, $inc: { authVersion: 1 },
    $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1, passwordResetRequestedAt: 1 },
  }, { new: true, runValidators: true });
  if (!updated) { clearSessionCookie(res); throw new HttpError(409, 'Your password changed while this request was running. Sign in again before retrying.'); }
  await revokeOlderSessions(updated);
  clearSessionCookie(res);
  res.json({ message: 'Password updated. Sign in with your new password.' });
});
router.patch('/profile', databaseReady, requireAuth, profileLimit, async (req, res) => {
  if (req.body?.expectedUserId !== String(req.user._id)) throw new HttpError(409, 'Your signed-in account changed. Reload Settings before saving your profile.');
  const data = validateProfile(req.body);
  const update = { $set: { name: data.name } };
  if (Object.hasOwn(data, 'avatar')) {
    if (data.avatar === null) { update.$unset = { avatarData: 1 }; update.$set.avatarVersion = null; }
    else { update.$set.avatarData = data.avatar; update.$set.avatarVersion = randomUUID(); }
  }
  const version = req.user.authVersion ?? 0;
  const filter = { _id: req.user._id, ...(version ? { authVersion: version } : { $or: [{ authVersion: 0 }, { authVersion: { $exists: false } }] }) };
  const user = await User.findOneAndUpdate(filter, update, { new: true, runValidators: true });
  if (!user) throw new HttpError(401, 'Your session has ended. Sign in again.');
  res.json({ user: publicUser(user) });
});
router.get('/profile-picture', databaseReady, requireAuth, async (req, res) => {
  const user = await User.findOne({ _id: req.user._id }).select('+avatarData');
  if (!user?.avatarData || !user.avatarVersion) throw new HttpError(404, 'Profile picture not found.');
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  // Images are private and tied to the authenticated user, never public URLs.
  res.end(user.avatarData);
});
router.delete('/account', databaseReady, requireAuth, deleteLimit, async (req, res) => {
  const password = validateAccountDeletion(req.body, req.user._id);
  const user = await User.findOne({ _id: req.user._id }).select('+passwordHash');
  if (!user) { clearSessionCookie(res); throw new HttpError(401, 'Your session has ended. Sign in again.'); }
  if (!await bcrypt.compare(password, user.passwordHash)) throw new HttpError(400, 'Current password is incorrect.');
  await deleteAccount(user);
  // Only a committed transaction is reported as success or clears the cookie.
  clearSessionCookie(res);
  res.status(204).end();
});
router.get('/me', databaseReady, requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));
router.post('/logout', databaseReady, requireAuth, async (req, res) => {
  await Session.deleteOne({ _id: req.sessionId, user: req.user._id });
  clearSessionCookie(res);
  res.status(204).end();
});
export default router;
