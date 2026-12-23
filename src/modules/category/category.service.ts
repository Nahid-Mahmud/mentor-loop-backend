import type { Category, Prisma } from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import StatusCodes from 'http-status-codes';
import { prisma } from '../../config/prisma';
import { AppError } from '../../errors/AppError';
import { publicCourseFilter } from '../course/course.service';
import type { CategoryInput } from './category.validation';

/** The category as the API returns it. The frontend adds the color. */
const toPublicCategory = ({
  id,
  name,
  topics,
  _count,
}: Category & { _count: { courses: number } }) => ({
  id,
  name,
  topics,
  courseCount: _count.courses,
});

/** Counts the courses that everyone can see. */
const withCourseCount = {
  _count: { select: { courses: { where: publicCourseFilter } } },
} satisfies Prisma.CategoryInclude;

/** Names that differ only in letter case get the same key, and keys are unique. */
export const toNameKey = (name: string) => name.toLowerCase();

/** Replaces the database errors that an admin can cause with clear messages. */
const throwCategoryError = (error: unknown): never => {
  if (error instanceof PrismaClientKnownRequestError) {
    // Unique value already in use
    if (error.code === 'P2002') {
      throw new AppError(
        StatusCodes.CONFLICT,
        'Another category already uses this name.'
      );
    }
    // Record not found
    if (error.code === 'P2025') {
      throw new AppError(
        StatusCodes.NOT_FOUND,
        'This category no longer exists.'
      );
    }
    // Courses still point to the record
    if (error.code === 'P2003') {
      throw new AppError(
        StatusCodes.CONFLICT,
        'This category has courses, so you cannot delete it.'
      );
    }
  }
  throw error;
};

const getAll = async () => {
  const categories = await prisma.category.findMany({
    include: withCourseCount,
    orderBy: { createdAt: 'asc' },
  });
  return categories.map(toPublicCategory);
};

const create = async ({ name, topics }: CategoryInput) => {
  const category = await prisma.category
    .create({
      data: { name, nameKey: toNameKey(name), topics },
      include: withCourseCount,
    })
    .catch(throwCategoryError);
  return toPublicCategory(category);
};

const update = async (id: string, { name, topics }: CategoryInput) => {
  const category = await prisma.category
    .update({
      where: { id },
      data: { name, nameKey: toNameKey(name), topics },
      include: withCourseCount,
    })
    .catch(throwCategoryError);
  return toPublicCategory(category);
};

const remove = async (id: string) => {
  await prisma.category.delete({ where: { id } }).catch(throwCategoryError);
};

export const CategoryService = { getAll, create, update, remove };
