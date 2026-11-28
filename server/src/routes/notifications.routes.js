import { Router } from 'express';
import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import { databaseReady } from '../middleware/databaseReady.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { HttpError } from '../utils/HttpError.js';

const router = Router();
router.use(databaseReady, requireAuth);
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
router.param('id', (_req, _res, next, id) => next(mongoose.isObjectIdOrHexString(id) ? undefined : new HttpError(400, 'Invalid notification ID.')));
const unreadCount = (owner) => Notification.countDocuments({ owner, readAt: null });
router.get('/unread-count', async (req, res) => res.json({ unreadCount: await unreadCount(req.user._id) }));
router.get('/', async (req, res) => {
  const value = req.query.page ?? '1';
  if (typeof value !== 'string' || !/^[1-9]\d{0,4}$/.test(value)) throw new HttpError(400, 'Invalid notification page.');
  const page = Number(value);
  const [rows, count] = await Promise.all([
    Notification.find({ owner: req.user._id }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(21),
    unreadCount(req.user._id),
  ]);
  res.json({ items: rows.slice(0, 20), unreadCount: count, page, hasMore: rows.length > 20 });
});
router.patch('/read-all', async (req, res) => {
  const result = await Notification.updateMany({ owner: req.user._id, readAt: null }, { $set: { readAt: new Date() } }, { runValidators: true });
  res.json({ modifiedCount: result.modifiedCount, unreadCount: await unreadCount(req.user._id) });
});
router.patch('/:id/read', async (req, res) => {
  const filter = { _id: req.params.id, owner: req.user._id };
  const row = await Notification.findOneAndUpdate({ ...filter, readAt: null }, { $set: { readAt: new Date() } }, { new: true, runValidators: true }) || await Notification.findOne(filter);
  if (!row) throw new HttpError(404, 'Notification not found.');
  res.json({ notification: row, unreadCount: await unreadCount(req.user._id) });
});
router.delete('/:id', async (req, res) => {
  if (!await Notification.findOneAndDelete({ _id: req.params.id, owner: req.user._id })) throw new HttpError(404, 'Notification not found.');
  res.json({ unreadCount: await unreadCount(req.user._id) });
});
export default router;
