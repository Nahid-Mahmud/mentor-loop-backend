import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import StatusCodes from 'http-status-codes';
import envVariables from '../config/env';
import { AppError } from '../errors/AppError';

interface RateLimiterOptions {
  limit: number;
  /** Count each email separately, so one user cannot lock out others on the same network. */
  perEmail?: boolean;
  onlyFailedAttempts?: boolean;
}

/**
 * Allows `limit` requests every 15 minutes.
 * Counts are kept in memory, so they are correct only while one server runs.
 */
export const rateLimiter = ({
  limit,
  perEmail = false,
  onlyFailedAttempts = false,
}: RateLimiterOptions) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: onlyFailedAttempts,
    // Tests send many requests. A test of the limit itself sets this header.
    skip: (req) =>
      envVariables.NODE_ENV === 'test' && !req.headers['x-test-rate-limit'],
    keyGenerator: (req: Request) => {
      const ip = ipKeyGenerator(req.ip ?? 'unknown');
      const email = req.body?.email;
      return perEmail && typeof email === 'string'
        ? `${ip}:${email.trim().toLowerCase()}`
        : ip;
    },
    handler: (_req, _res, next) =>
      next(
        new AppError(
          StatusCodes.TOO_MANY_REQUESTS,
          'Too many attempts. Try again in 15 minutes.'
        )
      ),
  });
