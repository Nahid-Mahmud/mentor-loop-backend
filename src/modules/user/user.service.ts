import type { User } from '@prisma/client';
import StatusCodes from 'http-status-codes';
import { prisma } from '../../config/prisma';
import { AppError } from '../../errors/AppError';
import type { TokenPayload } from '../../utils/jwt';

/** The user as the server keeps it in `req.user`. Leaves out the password hash. */
export const toSessionUser = (user: User): Express.User => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  isBlocked: user.isBlocked,
  tokenVersion: user.tokenVersion,
  createdAt: user.createdAt,
});

/** The user as the API returns it. Matches the `User` type in the frontend. */
export const toPublicUser = (user: Express.User) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role.toLowerCase(),
  isBlocked: user.isBlocked,
  joinedAt: user.createdAt.toISOString().slice(0, 10),
});

export const assertNotBlocked = (user: { isBlocked: boolean }) => {
  if (user.isBlocked) {
    throw new AppError(
      StatusCodes.FORBIDDEN,
      'This account is blocked, so you cannot log in.'
    );
  }
};

/** Loads the owner of a verified token, or throws if the token no longer counts. */
const getUserFromToken = async (token: TokenPayload): Promise<Express.User> => {
  const user = await prisma.user.findUnique({
    where: { id: token.id },
  });

  // The version changes after a password reset, which ends all older sessions.
  if (!user || user.tokenVersion !== token.tokenVersion) {
    throw new AppError(
      StatusCodes.UNAUTHORIZED,
      'Your session is invalid or has expired. Log in again.'
    );
  }

  assertNotBlocked(user);
  return toSessionUser(user);
};

export const UserService = { getUserFromToken };
