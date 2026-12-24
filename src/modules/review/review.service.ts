import type { Prisma } from '@prisma/client';
import StatusCodes from 'http-status-codes';
import { prisma } from '../../config/prisma';
import { AppError } from '../../errors/AppError';
import {
  courseNotFound,
  publicCourseFilter,
  toDateText,
} from '../course/course.service';
import type { ReviewInput } from './review.validation';

/** Loads only the parts of the student that everyone may see. */
const withStudent = {
  student: { select: { id: true, name: true, photoUrl: true } },
} satisfies Prisma.ReviewInclude;

const toPublicReview = (
  review: Prisma.ReviewGetPayload<{ include: typeof withStudent }>
) => ({
  id: review.id,
  courseId: review.courseId,
  rating: review.rating,
  comment: review.comment,
  createdAt: toDateText(review.createdAt),
  student: review.student,
});

/** The reviews of a course for its public page, newest first. */
const getAll = async (courseId: string) => {
  const course = await prisma.course.findFirst({
    where: { id: courseId, ...publicCourseFilter },
    include: {
      reviews: {
        include: withStudent,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      },
    },
  });
  if (!course) throw courseNotFound();
  return course.reviews.map(toPublicReview);
};

/** Creates the student's review of a course, or updates it if there is one. */
const save = async (
  courseId: string,
  { rating, comment }: ReviewInput,
  studentId: string
) => {
  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId, courseId, status: { in: ['PAID', 'COMPLETED'] } },
  });
  if (!enrollment) {
    throw new AppError(
      StatusCodes.FORBIDDEN,
      'Only students who paid for this course can review it.'
    );
  }

  const review = await prisma.review.upsert({
    where: { studentId_courseId: { studentId, courseId } },
    create: { studentId, courseId, rating, comment },
    update: { rating, comment },
    include: withStudent,
  });
  return toPublicReview(review);
};

const remove = async (id: string, studentId: string) => {
  const { count } = await prisma.review.deleteMany({
    where: { id, studentId },
  });
  if (count === 0) {
    throw new AppError(StatusCodes.NOT_FOUND, 'This review no longer exists.');
  }
};

export const ReviewService = { getAll, save, remove };
