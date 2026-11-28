import { env } from '../config/env.js';
import { HttpError } from '../utils/HttpError.js';

// CORS alone does not stop a browser from sending state-changing requests.
export function trustedOrigin(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (!env.clientOrigins.includes(req.headers.origin)) {
    return next(new HttpError(403, 'A trusted frontend Origin is required.'));
  }
  next();
}
