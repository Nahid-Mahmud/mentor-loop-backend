import crypto from 'crypto';
import type { UserRole } from '@prisma/client';
import StatusCodes from 'http-status-codes';
import envVariables from '../../config/env';
import { logger } from '../../config/logger';
import {
  isMailerConfigured,
  sendPasswordResetEmail,
} from '../../config/mailer';
import { prisma } from '../../config/prisma';
import { AppError } from '../../errors/AppError';
import { comparePassword, hashPassword } from '../../utils/hashPassword';
import {
  createResetToken,
  getTokenExpiry,
  isValidResetToken,
  verifyRefreshToken,
} from '../../utils/jwt';
import {
  assertNotBlocked,
  toSessionUser,
  UserService,
} from '../user/user.service';
import type { RegisterInput } from './auth.validation';

const hashToken = (token: string) =>
  crypto.createHash('sha256').update(token).digest('hex');

// Compared when the email is unknown, so both cases take the same time.
const dummyHash = hashPassword(
  'd877338b4346cc8d0bd0eb40477514a727c9e9f2c7a99e6eb528699903df00fe'
);

const register = async ({ name, email, password, role }: RegisterInput) => {
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    throw new AppError(
      StatusCodes.CONFLICT,
      'An account already uses this email. Log in instead.'
    );
  }

  const user = await prisma.user.create({
    data: { name, role, email, password: await hashPassword(password) },
  });

  return toSessionUser(user);
};

/** Returns the user, or null if the email or password is wrong. */
const checkCredentials = async (email: string, password: string) => {
  const user = await prisma.user.findUnique({ where: { email } });

  // Accounts that only use Google have no password.
  const hash = user?.password;
  const isMatch = await comparePassword(password, hash ?? (await dummyHash));
  if (!user || !hash || !isMatch) return null;

  // After the password check, so a stranger cannot find out who is blocked.
  assertNotBlocked(user);
  return toSessionUser(user);
};

interface GoogleLoginInput {
  googleId: string;
  /** Google must have verified this email. */
  email: string;
  name: string;
  /** Used only when this login creates a new account. */
  role: UserRole;
}

/** Finds the user of a Google account, links it to an existing user, or creates one. */
const loginWithGoogle = async (data: GoogleLoginInput) => {
  const email = data.email.toLowerCase();
  const account = {
    provider: 'GOOGLE',
    providerAccountId: data.googleId,
  } as const;

  const linkedAccount = await prisma.account.findUnique({
    where: { provider_providerAccountId: account },
    include: { user: true },
  });
  if (linkedAccount) {
    assertNotBlocked(linkedAccount.user);
    return toSessionUser(linkedAccount.user);
  }

  const userWithEmail = await prisma.user.findUnique({ where: { email } });
  if (userWithEmail) {
    assertNotBlocked(userWithEmail);

    // Without a verified email, somebody else may have registered this address and
    // still know the password. Remove it and end their sessions before linking.
    const takeOver = userWithEmail.emailVerifiedAt
      ? {}
      : {
          password: null,
          tokenVersion: { increment: 1 },
          emailVerifiedAt: new Date(),
        };

    const user = await prisma.user.update({
      where: { id: userWithEmail.id },
      data: { ...takeOver, accounts: { create: account } },
    });
    return toSessionUser(user);
  }

  const newUser = await prisma.user.create({
    data: {
      name: data.name,
      role: data.role,
      email,
      emailVerifiedAt: new Date(),
      accounts: { create: account },
    },
  });
  return toSessionUser(newUser);
};

const refresh = (refreshToken: string) =>
  UserService.getUserFromToken(verifyRefreshToken(refreshToken));

/** Emails a reset link. Does not tell the caller whether the account exists. */
const forgotPassword = async (email: string) => {
  if (!isMailerConfigured) {
    throw new AppError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'Password reset emails are not available right now.'
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return;

  const token = createResetToken(user.id);
  await prisma.$transaction([
    // Only the newest link works.
    prisma.authToken.deleteMany({
      where: { userId: user.id, type: 'PASSWORD_RESET' },
    }),
    prisma.authToken.create({
      data: {
        userId: user.id,
        type: 'PASSWORD_RESET',
        tokenHash: hashToken(token),
        expiresAt: getTokenExpiry(token),
      },
    }),
  ]);

  const resetUrl = new URL('/reset-password', envVariables.FRONTEND_URL);
  resetUrl.searchParams.set('token', token);

  // Not awaited: a slower reply would show that the account exists.
  sendPasswordResetEmail(
    email,
    resetUrl.toString(),
    getTokenExpiry(token)
  ).catch((error: unknown) => {
    logger.error({ err: error }, 'Password reset email failed.');
  });
};

const resetPassword = async (token: string, password: string) => {
  const invalidLink = new AppError(
    StatusCodes.BAD_REQUEST,
    'This reset link is invalid or has expired. Ask for a new one.'
  );
  if (!isValidResetToken(token)) throw invalidLink;

  const tokenHash = hashToken(token);
  const hashedPassword = await hashPassword(password);

  await prisma.$transaction(async (tx) => {
    // Finds and uses the token in one step, so two requests cannot both use it.
    const { count } = await tx.authToken.updateMany({
      where: {
        tokenHash,
        type: 'PASSWORD_RESET',
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { consumedAt: new Date() },
    });
    if (count === 0) {
      throw invalidLink;
    }

    await tx.authToken.update({
      where: { tokenHash },
      data: {
        user: {
          update: {
            password: hashedPassword,
            // Logs the user out everywhere.
            tokenVersion: { increment: 1 },
            // Opening the link proves that the user owns the email.
            emailVerifiedAt: new Date(),
          },
        },
      },
    });
  });
};

export const AuthService = {
  register,
  checkCredentials,
  loginWithGoogle,
  refresh,
  forgotPassword,
  resetPassword,
};
