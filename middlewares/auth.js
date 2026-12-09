import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { catchAsync } from '../utils/catchAsync.js';

export function signTokens(user) {
  const payload = { sub: String(user._id), role: user.role, email: user.email };
  const accessToken = jwt.sign(payload, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessExpiresIn,
  });
  const refreshToken = jwt.sign({ sub: String(user._id) }, env.jwtRefreshSecret, {
    expiresIn: env.jwtRefreshExpiresIn,
  });
  return { accessToken, refreshToken };
}

export async function resolveUserFromToken(token) {
  if (!token) return null;
  const decoded = jwt.verify(token, env.jwtAccessSecret);
  const user = await User.findById(decoded.sub);
  return user || null;
}

export const protect = catchAsync(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const token = bearer || req.cookies?.accessToken;

  if (!token) {
    return next(new AppError('Authentication required. Please log in.', 401));
  }

  const user = await resolveUserFromToken(token);
  if (!user) {
    return next(new AppError('User belonging to this token no longer exists.', 401));
  }
  if (user.isSuspended) {
    return next(new AppError('Your account has been suspended by an administrator.', 403));
  }

  req.user = user;
  next();
});

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new AppError('Insufficient permissions for this action.', 403));
  }
  next();
};
