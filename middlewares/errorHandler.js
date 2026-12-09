import env from '../config/env.js';
import logger from '../logger/winston.js';
import AppError from '../utils/AppError.js';

function normalizeKnownError(err) {
  if (err.name === 'CastError') {
    return new AppError(`Invalid ${err.path}: ${err.value}`, 400);
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return new AppError(`Duplicate value for ${field}`, 409);
  }
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return new AppError(`Validation error: ${messages.join('; ')}`, 400);
  }
  if (err.name === 'JsonWebTokenError') {
    return new AppError('Invalid authentication token', 401);
  }
  if (err.name === 'TokenExpiredError') {
    return new AppError('Authentication token expired', 401);
  }
  return err;
}

export default function globalErrorHandler(err, req, res, _next) {
  const normalized = normalizeKnownError(err);
  const statusCode = normalized.statusCode || 500;
  const message = normalized.message || 'Internal server error';

  if (statusCode >= 500) {
    logger.error('Unhandled API error', {
      statusCode,
      url: req.originalUrl,
      method: req.method,
      message,
      stack: normalized.stack,
    });
  }

  return res.status(statusCode).json({
    success: false,
    status: normalized.status || 'error',
    message: env.isProd && !normalized.isOperational ? 'Something went wrong' : message,
    ...(normalized.details ? { details: normalized.details } : {}),
    ...(!env.isProd ? { stack: normalized.stack } : {}),
  });
}
