import { Router } from 'express';
import { databaseReady } from '../middleware/databaseReady.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { searchOwnedRecords, validateSearchQuery } from '../services/search.js';

const router = Router();
router.use(databaseReady, requireAuth);
router.get('/', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const query = validateSearchQuery(req.query.q);
  res.json(await searchOwnedRecords(req.user._id, query));
});
export default router;
