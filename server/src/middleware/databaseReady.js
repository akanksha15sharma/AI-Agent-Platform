import mongoose from 'mongoose';
import { HttpError } from '../utils/HttpError.js';

export function databaseReady(_req, _res, next) {
  if (mongoose.connection.readyState !== 1) {
    return next(new HttpError(503, 'Database unavailable. Please try again shortly.'));
  }
  next();
}
