import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { findRecord } from '../data/repository.js';
import { AppError, forbidden } from '../utils/errors.js';
import { normalizeUserRoles } from '../utils/roles.js';

export const authenticate = (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new AppError(401, 'A bearer token is required.'));
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    findRecord('users', (entry) => entry.id === payload.sub)
      .then((user) => {
        if (!user) return next(new AppError(401, 'The authenticated user no longer exists.'));
        if (user.isVerified !== true) return next(new AppError(401, 'Email verification is required.'));
        if (user.isBlocked) return next(forbidden('This account has been blocked.'));
        const normalizedUser = normalizeUserRoles(user);
        if (!normalizedUser.role) {
          return next(forbidden('This account has an invalid role. Please contact support.'));
        }
        req.user = normalizedUser;
        return next();
      })
      .catch(next);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError(401, 'The token is invalid or expired.'));
  }
};

export const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(forbidden('Your role is not permitted to perform this action.'));
  }
  return next();
};

export const requireWorkerProfile = async (req, res, next) => {
  if (req.user?.role !== 'worker') return next();
  const profile = await findRecord('workers', (worker) => worker.userId === req.user.id);
  if (!profile) {
    return next(new AppError(409, 'Complete your worker profile before using this feature.'));
  }
  return next();
};

export const authenticateToken = authenticate;
export const authorizeRole = authorize;
