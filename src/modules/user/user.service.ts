import type { Prisma, User } from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import StatusCodes from 'http-status-codes';
import { uploadProfilePhoto } from '../../config/cloudinary';
import { prisma } from '../../config/prisma';
import { AppError } from '../../errors/AppError';
import type { TokenPayload } from '../../utils/jwt';
import { escapeSearch, toPageMeta, toPageRange } from '../../utils/query';
import type { UpdateMeInput, UserQuery } from './user.validation';

/** The user as the server keeps it in `req.user`. Leaves out the password hash. */
export const toSessionUser = (user: User): Express.User => ({
  id: user.id,
  email: user.email,
  name: user.name,
  photoUrl: user.photoUrl,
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
  photoUrl: user.photoUrl,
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

/** Changes the user's own name. Without a new photo, the current one stays. */
const updateMe = async (
  id: string,
  { name }: UpdateMeInput,
  photo?: Express.Multer.File
) => {
  const photoUrl = photo && (await uploadProfilePhoto(id, photo.buffer));
  const user = await prisma.user.update({
    where: { id },
    // Prisma skips a field that is undefined.
    data: { name, photoUrl },
  });
  return toPublicUser(user);
};

/** One page of the users that match the search and the role, newest first. */
const getAll = async (query: UserQuery) => {
  const contains = escapeSearch(query.search);
  const where: Prisma.UserWhereInput = {
    ...(query.role && { role: query.role }),
    ...(contains && {
      OR: [
        { name: { contains, mode: 'insensitive' } },
        { email: { contains, mode: 'insensitive' } },
      ],
    }),
  };

  const meta = toPageMeta(await prisma.user.count({ where }), query);
  const users = await prisma.user.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    ...toPageRange(meta),
  });

  return { users: users.map(toPublicUser), meta };
};

/** Changes the role of another user, or blocks them. It applies to their next request. */
const updateOther = async (
  id: string,
  data: Pick<Prisma.UserUpdateInput, 'role' | 'isBlocked'>,
  adminId: string
) => {
  // Without this rule, the last admin could lock everyone out.
  if (id === adminId) {
    throw new AppError(
      StatusCodes.FORBIDDEN,
      'You cannot change your own role or block yourself.'
    );
  }

  const user = await prisma.user
    .update({ where: { id }, data })
    .catch((error: unknown) => {
      // Record not found
      if (
        error instanceof PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new AppError(
          StatusCodes.NOT_FOUND,
          'This user no longer exists.'
        );
      }
      throw error;
    });
  return toPublicUser(user);
};

export const UserService = {
  getUserFromToken,
  updateMe,
  getAll,
  updateOther,
};
