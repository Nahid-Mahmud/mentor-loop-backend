import crypto from 'crypto';
import type { CookieOptions, NextFunction, Request, Response } from 'express';
import StatusCodes from 'http-status-codes';
import { z } from 'zod';
import envVariables from '../config/env';
import { logger } from '../config/logger';
import passport, { isGoogleConfigured } from '../config/passport';
import { AppError } from '../errors/AppError';

type AuthResult = Express.User | false | undefined;

export const authenticateLocal = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  passport.authenticate(
    'local',
    { session: false },
    (err: unknown, user: AuthResult) => {
      if (err) return next(err);
      if (!user) {
        return next(
          new AppError(StatusCodes.UNAUTHORIZED, 'Wrong email or password.')
        );
      }
      req.user = user;
      next();
    }
  )(req, res, next);
};

const STATE_COOKIE = 'oauth_state';

const stateCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: envVariables.NODE_ENV === 'production',
  sameSite: 'none',
  path: '/api/v1/auth/google',
};

type LoginErrorCode =
  'cancelled' | 'blocked' | 'google_failed' | 'google_unavailable';

/** The browser is on a page of this server, so an error must send it back to the login page. */
const redirectToLogin = (res: Response, code: LoginErrorCode) => {
  const url = new URL('/login', envVariables.FRONTEND_URL);
  url.searchParams.set('error', code);
  res.redirect(url.toString());
};

const googleRoleSchema = z.enum(['student', 'instructor']).default('student');

/** Sends the user to Google. */
export const startGoogleLogin = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!isGoogleConfigured) {
    return redirectToLogin(res, 'google_unavailable');
  }

  const role = googleRoleSchema.safeParse(req.query.role);
  if (!role.success) return next(role.error);

  // Google sends the state back. It must match the cookie, which proves that
  // this browser started the login.
  const state = `${crypto.randomBytes(16).toString('hex')}.${role.data}`;
  res.cookie(STATE_COOKIE, state, {
    ...stateCookieOptions,
    maxAge: 10 * 60 * 1000,
  });

  passport.authenticate('google', {
    session: false,
    scope: ['profile', 'email'],
    state,
  })(req, res, next);
};

/**
 * Handles the return from Google. The browser is on this URL, so every failure
 * goes to the login page with an error code: cancelled, blocked or google_failed.
 */
export const authenticateGoogle = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const fail = (code: LoginErrorCode) => redirectToLogin(res, code);

  const savedState = req.cookies?.[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE, stateCookieOptions);

  if (!isGoogleConfigured || !savedState || req.query.state !== savedState) {
    return fail('google_failed');
  }
  if (req.query.error) return fail('cancelled');

  passport.authenticate(
    'google',
    { session: false },
    (err: unknown, user: AuthResult) => {
      if (err instanceof AppError && err.statusCode === StatusCodes.FORBIDDEN) {
        return fail('blocked');
      }
      if (err) logger.error({ err }, 'Google login failed.');
      if (err || !user) return fail('google_failed');

      req.user = user;
      next();
    }
  )(req, res, next);
};
