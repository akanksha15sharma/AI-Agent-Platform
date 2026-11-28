import { Router } from 'express';
import { databaseReady } from '../middleware/databaseReady.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { getDashboard } from '../services/dashboard.js';
import { HttpError } from '../utils/HttpError.js';

const router = Router();
router.use(databaseReady, requireAuth);
router.get('/', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const days = req.query.days ?? '14';
  if (typeof days !== 'string' || !['7', '14', '30'].includes(days)) throw new HttpError(400, 'Choose a 7, 14, or 30 day chart period.');
  res.json(await getDashboard(req.user._id, Number(days)));
});
export default router;
