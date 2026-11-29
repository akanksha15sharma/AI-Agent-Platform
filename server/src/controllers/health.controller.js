import mongoose from 'mongoose';
import { getDatabaseStatus } from '../config/db.js';
import { env } from '../config/env.js';

export const getHealth = (req, res) => {
  res.status(200).json({
    status: 'ok',
    environment: env.nodeEnv,
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    database: getDatabaseStatus(),
  });
};

// Readiness depends on MongoDB, but never on a paid Gemini generation request.
export const getReadiness = async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (mongoose.connection.readyState !== 1) throw new Error('Not connected');
    await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 2000 });
    res.status(200).json({ status: 'ready', database: 'connected' });
  } catch { res.status(503).json({ status: 'unavailable', database: 'unavailable' }); }
};
