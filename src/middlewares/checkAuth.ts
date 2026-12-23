import type { UserRole } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import StatusCodes from 'http-status-codes';
import { AppError } from '../errors/AppError';
import { UserService } from '../modules/user/user.service';
import { verifyAccessToken } from '../utils/jwt';

interface CheckAuthOptions {
  /** Leave out to allow every logged-in user. */
  roles?: UserRole[];
}

/**
 * Lets only logged-in users through and sets `req.user`.
 * Reads the user from the database each time, so a block or a new role applies at once.
 */
export const checkAuth =
  ({ roles }: CheckAuthOptions = {}) =>
  async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const token = req.cookies?.access_token;
      if (!token) {
        throw new AppError(StatusCodes.UNAUTHORIZED, 'Log in to continue.');
      }

      const user = await UserService.getUserFromToken(verifyAccessToken(token));

      if (roles && !roles.includes(user.role)) {
        throw new AppError(
          StatusCodes.FORBIDDEN,
          'You do not have permission to do this.'
        );
      }

      req.user = user;
      next();
    } catch (error) {
      next(error);
    }
  };
