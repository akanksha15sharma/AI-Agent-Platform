import { HttpError } from '../utils/HttpError.js';
import { isProduction } from '../config/env.js';

// Express identifies error handlers by their four-argument signature.
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  const isCorsError = err.message?.includes('not allowed by CORS');
  const invalidBody = err.type === 'entity.parse.failed' || err.name === 'ValidationError';
  const statusCode = err.statusCode ?? (isCorsError ? 403 : invalidBody ? 400 : 500);

  // Driver/validation errors may include credentials, hashes, or connection details.
  if (statusCode >= 500) console.error('API request failed with a server error.');
  if (Number.isInteger(err.retryAfter) && err.retryAfter > 0) res.setHeader('Retry-After', String(err.retryAfter));
  const message = invalidBody ? 'Invalid request data.'
    : err instanceof HttpError ? err.message
      : statusCode >= 500 ? (isProduction ? 'Internal server error' : 'Server operation failed. Please try again.')
      : isCorsError ? 'Origin is not allowed by CORS.' : err.message;

  res.status(statusCode).json({ status: 'error', message });
};
