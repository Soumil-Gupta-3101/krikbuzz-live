import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { createUser, findUserByEmail } from '../db/repos.js';
import { AppError } from '../lib/errors.js';

const BCRYPT_COST = 10;
const TOKEN_TTL = '7d';

const signupSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72),
  name: z.string().trim().min(1, 'Name is required').max(40),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1, 'Password is required').max(72),
});

/**
 * Sign a 7-day HS256 JWT containing sub and role claims.
 * @param {{ id: string, role: string }} user
 * @param {string} secret
 * @returns {string}
 */
export function signAuthToken(user, secret) {
  if (!secret) {
    throw new AppError(500, 'AUTH_CONFIG_ERROR', 'Authentication secret is not configured');
  }
  return jwt.sign({ sub: user.id, role: user.role }, secret, {
    algorithm: 'HS256',
    expiresIn: TOKEN_TTL,
  });
}

/**
 * Create Express router for /api/auth.
 * @param {{ pool: import('pg').Pool, jwtSecret: string | undefined, authLimiter?: import('express').RequestHandler }} deps
 * @returns {import('express').Router}
 */
export function createAuthRouter({ pool, jwtSecret, authLimiter }) {
  const router = express.Router();

  if (authLimiter) {
    router.use(authLimiter);
  }

  router.post('/signup', async (req, res, next) => {
    try {
      const parsed = signupSchema.safeParse(req.body);
      if (!parsed.success) {
        const message = parsed.error.issues[0]?.message || 'Invalid signup input';
        return next(new AppError(400, 'VALIDATION_ERROR', message));
      }

      const email = parsed.data.email.toLowerCase();
      const passwordHash = await bcrypt.hash(parsed.data.password, BCRYPT_COST);

      // Role injection is ignored: public signup always assigns 'fan'.
      const user = await createUser(pool, {
        email,
        passwordHash,
        name: parsed.data.name,
        role: 'fan',
      });

      if (!user) {
        return next(new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists'));
      }

      const token = signAuthToken(user, jwtSecret);
      return res.status(201).json({
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        const message = parsed.error.issues[0]?.message || 'Invalid login input';
        return next(new AppError(400, 'VALIDATION_ERROR', message));
      }

      const email = parsed.data.email.toLowerCase();
      const user = await findUserByEmail(pool, email);
      if (!user) {
        return next(new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password'));
      }

      const matches = await bcrypt.compare(parsed.data.password, user.passwordHash);
      if (!matches) {
        return next(new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password'));
      }

      const token = signAuthToken(user, jwtSecret);
      return res.status(200).json({
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
