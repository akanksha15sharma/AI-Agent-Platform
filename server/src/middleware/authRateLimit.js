import { HttpError } from '../utils/HttpError.js';

// Per-process limit; deployments with multiple API instances need a shared store.
export function createAuthRateLimit({ limit = 20, windowMs = 15 * 60 * 1000 } = {}) {
  const attempts = new Map();
  return (req, res, next) => {
    const now = Date.now();
    for (const [ip, entry] of attempts) if (entry.reset <= now) attempts.delete(ip);
    const key = req.ip || 'unknown';
    const entry = attempts.get(key) || { count: 0, reset: now + windowMs };
    // Bound memory and fail closed under an unusually large number of sources.
    if ((!attempts.has(key) && attempts.size >= 10000) || entry.count >= limit) {
      res.setHeader('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
      return next(new HttpError(429, 'Too many authentication attempts. Try again later.'));
    }
    entry.count += 1;
    attempts.set(key, entry);
    next();
  };
}
