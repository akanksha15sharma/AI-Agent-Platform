import { Router } from 'express';
import bcrypt from 'bcrypt';
import User, { publicUser } from '../models/User.js';
import Session from '../models/Session.js';
import { validateCredentials } from '../validation/auth.js';
import { startSession, clearSessionCookie } from '../services/auth.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { databaseReady } from '../middleware/databaseReady.js';
import { createAuthRateLimit } from '../middleware/authRateLimit.js';
import { HttpError } from '../utils/HttpError.js';

const router = Router();
const limit = createAuthRateLimit();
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
router.get('/me', databaseReady, requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));
router.post('/logout', databaseReady, requireAuth, async (req, res) => {
  await Session.deleteOne({ _id: req.sessionId, user: req.user._id });
  clearSessionCookie(res);
  res.status(204).end();
});
export default router;
