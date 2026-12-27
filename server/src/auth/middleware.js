import jwt from 'jsonwebtoken';
import { findUserById } from '../db/repos.js';
import { AppError } from '../lib/errors.js';

/**
 * Verify Bearer JWT and attach req.user = { id, role }.
 * @param {{ jwtSecret: string | undefined }} deps
 * @returns {import('express').RequestHandler}
 */
export function requireAuth({ jwtSecret }) {
  return (req, _res, next) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token || !jwtSecret) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token'));
    }

    try {
      const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
      if (!payload || typeof payload !== 'object' || typeof payload.sub !== 'string') {
        return next(new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token'));
      }
      req.user = {
        id: payload.sub,
        role: typeof payload.role === 'string' ? payload.role : 'fan',
      };
      return next();
    } catch {
      return next(new AppError(401, 'UNAUTHORIZED', 'Invalid or expired authentication token'));
    }
  };
}

/**
 * Verify that the authenticated user has role 'admin' in the database.
 * @param {{ pool: import('pg').Pool }} deps
 * @returns {import('express').RequestHandler}
 */
export function requireAdmin({ pool }) {
  return async (req, _res, next) => {
    try {
      if (!req.user?.id) {
        return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      }
      const dbUser = await findUserById(pool, req.user.id);
      if (!dbUser) {
        return next(new AppError(401, 'UNAUTHORIZED', 'Account not found'));
      }
      if (dbUser.role !== 'admin') {
        return next(new AppError(403, 'FORBIDDEN', 'Admin access required'));
      }
      req.user.role = dbUser.role;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
