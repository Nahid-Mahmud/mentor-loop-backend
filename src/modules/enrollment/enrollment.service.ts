import type { Prisma } from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import StatusCodes from 'http-status-codes';
import { prisma } from '../../config/prisma';
import { AppError } from '../../errors/AppError';
import { toPageMeta, toPageRange } from '../../utils/query';
import {
  courseNotFound,
  publicCourseFilter,
  toDateText,
  toLinks,
  toPublicCourse,
  withLinks,
} from '../course/course.service';
import { PaymentService } from '../payment/payment.service';
import type { CourseEnrollmentQuery } from './enrollment.validation';

const withDetails = {
  course: { include: withLinks },
  payment: true,
} satisfies Prisma.EnrollmentInclude;

type EnrollmentWithDetails = Prisma.EnrollmentGetPayload<{
  include: typeof withDetails;
}>;

/** The enrollment as its own student sees it. */
const toOwnEnrollment = ({
  id,
  status,
  createdAt,
  course,
  payment,
}: EnrollmentWithDetails) => ({
  id,
  status: status.toLowerCase(),
  enrolledAt: toDateText(createdAt),
  /** Null when the instructor deleted the course after the student cancelled. */
  course: course && toPublicCourse(course),
  payment: payment && {
    amount: payment.amount,
    status: payment.status.toLowerCase(),
    transactionId: payment.transactionId,
  },
  // The links are private, so only paid students get them.
  ...(course && status === 'PAID'
    ? toLinks(course)
    : { meetingLink: '', sessionLinks: {} }),
});

/** A student can have only one of these per course. */
const activeFilter = {
  status: { not: 'CANCELLED' },
} satisfies Prisma.EnrollmentWhereInput;

const enrollmentNotFound = () =>
  new AppError(StatusCodes.NOT_FOUND, 'This enrollment no longer exists.');

const findActive = (studentId: string, courseId: string) =>
  prisma.enrollment.findFirst({
    where: { studentId, courseId, ...activeFilter },
    include: withDetails,
  });

const getAllMine = async (studentId: string) => {
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId },
    include: withDetails,
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
  });
  return enrollments.map(toOwnEnrollment);
};

/** Loads the student's own enrollment with its payment, or throws. */
const findOwn = async (id: string, studentId: string) => {
  const enrollment = await prisma.enrollment.findFirst({
    where: { id, studentId },
    include: withDetails,
  });
  if (!enrollment?.payment) throw enrollmentNotFound();
  return { ...enrollment, payment: enrollment.payment };
};

const getOneMine = async (id: string, studentId: string) =>
  toOwnEnrollment(await findOwn(id, studentId));

/** The student's enrollment in a course, unless it was cancelled. */
const getMineByCourse = async (courseId: string, studentId: string) => {
  const enrollment = await findActive(studentId, courseId);
  if (!enrollment) {
    throw new AppError(
      StatusCodes.NOT_FOUND,
      'You are not enrolled in this course.'
    );
  }
  return toOwnEnrollment(enrollment);
};

/** The numbers on the student's overview page. A pending enrollment does not count yet. */
const getSummary = async (studentId: string) => {
  const [enrolledCourses, completedCourses, spent] = await Promise.all([
    prisma.enrollment.count({
      where: { studentId, status: { in: ['PAID', 'COMPLETED'] } },
    }),
    prisma.enrollment.count({ where: { studentId, status: 'COMPLETED' } }),
    prisma.payment.aggregate({
      where: { enrollment: { studentId }, status: 'PAID' },
      _sum: { amount: true },
    }),
  ]);
  return {
    enrolledCourses,
    completedCourses,
    totalSpent: spent._sum.amount ?? 0,
  };
};

/** Returns the unpaid enrollment, so the student can go on with it, or throws if it is paid. */
const continueEnrollment = (enrollment: EnrollmentWithDetails) => {
  if (enrollment.status !== 'PENDING') {
    throw new AppError(
      StatusCodes.CONFLICT,
      'You are already enrolled in this course.'
    );
  }
  return { enrollment: toOwnEnrollment(enrollment), isNew: false };
};

/** Takes a seat and creates a pending enrollment, or returns the one the student already has. */
const create = async (courseId: string, studentId: string) => {
  const existing = await findActive(studentId, courseId);
  if (existing) return continueEnrollment(existing);

  const course = await prisma.course.findFirst({
    where: { id: courseId, ...publicCourseFilter },
  });
  if (!course) throw courseNotFound();

  try {
    const enrollment = await prisma.$transaction(async (tx) => {
      // Checks and takes the seat in one step, so two students cannot get the last one.
      const [updated] = await tx.course.updateManyAndReturn({
        where: { id: courseId, seatsLeft: { gt: 0 } },
        data: { seatsLeft: { decrement: 1 } },
      });
      if (!updated) {
        throw new AppError(
          StatusCodes.CONFLICT,
          'This course has no seats left.'
        );
      }

      return tx.enrollment.create({
        data: {
          studentId,
          courseId,
          payment: { create: { amount: updated.price } },
        },
      });
    });
    return {
      enrollment: await getOneMine(enrollment.id, studentId),
      isNew: true,
    };
  } catch (error) {
    // The same student enrolled at the same moment. The database gave this seat back.
    if (
      error instanceof PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      const other = await findActive(studentId, courseId);
      if (other) return continueEnrollment(other);
    }
    throw error;
  }
};

/** Returns the URL of the Stripe page where the student pays for the enrollment. */
const checkout = async (id: string, student: Express.User) => {
  const { status, payment, course } = await findOwn(id, student.id);
  if (status !== 'PENDING' || !course) {
    throw new AppError(
      StatusCodes.CONFLICT,
      status === 'CANCELLED'
        ? 'This enrollment was cancelled. Enroll in the course again.'
        : 'You already paid for this course.'
    );
  }

  return {
    url: await PaymentService.getCheckoutUrl(
      payment,
      course.title,
      student.email
    ),
  };
};

/** For the page after the payment. The enrollment stays pending if Stripe has no payment. */
const confirmPayment = async (id: string, studentId: string) => {
  const { payment } = await findOwn(id, studentId);
  await PaymentService.confirm(payment);
  return getOneMine(id, studentId);
};

/** Cancels an unpaid enrollment and frees its seat. */
const cancel = async (id: string, studentId: string) => {
  const { status, payment, courseId } = await findOwn(id, studentId);
  if (status !== 'PENDING') {
    throw new AppError(
      StatusCodes.CONFLICT,
      'Only an enrollment that is not paid can be cancelled.'
    );
  }

  await PaymentService.closeCheckout(payment);

  await prisma.$transaction(async (tx) => {
    // Changes nothing if the student paid, cancelled or opened a new Stripe page meanwhile.
    const { count } = await tx.payment.updateMany({
      where: {
        id: payment.id,
        status: 'PENDING',
        checkoutSessionId: payment.checkoutSessionId,
      },
      data: { status: 'FAILED' },
    });
    if (count === 0) throw PaymentService.paymentChanged();

    await tx.enrollment.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });
    await tx.course.update({
      where: { id: courseId as string },
      data: { seatsLeft: { increment: 1 } },
    });
  });

  return getOneMine(id, studentId);
};

/** One page of the enrollments in the instructor's own courses, newest first. */
const getAllForInstructor = async (
  instructorId: string,
  query: CourseEnrollmentQuery
) => {
  const where: Prisma.EnrollmentWhereInput = {
    course: { instructorId, ...(query.course && { id: query.course }) },
  };

  const meta = toPageMeta(await prisma.enrollment.count({ where }), query);
  const enrollments = await prisma.enrollment.findMany({
    where,
    include: {
      course: { select: { id: true, title: true } },
      student: { select: { id: true, name: true } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    ...toPageRange(meta),
  });

  return {
    enrollments: enrollments.map(
      ({ id, status, createdAt, course, student }) => ({
        id,
        status: status.toLowerCase(),
        enrolledAt: toDateText(createdAt),
        course,
        student,
      })
    ),
    meta,
  };
};

/**
 * Marks paid enrollments in the instructor's own courses as completed.
 * If one of them cannot change, none do.
 */
const completeAll = async (ids: string[], instructorId: string) => {
  const uniqueIds = [...new Set(ids)];
  const own = { id: { in: uniqueIds }, course: { instructorId } };

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.enrollment.updateMany({
      where: { ...own, status: 'PAID' },
      data: { status: 'COMPLETED' },
    });
    if (count === uniqueIds.length) return;

    // An error undoes the update above. This finds out which one to show.
    if ((await tx.enrollment.count({ where: own })) < uniqueIds.length) {
      throw enrollmentNotFound();
    }
    throw new AppError(
      StatusCodes.CONFLICT,
      'Only a paid enrollment can be marked as completed.'
    );
  });
};

export const EnrollmentService = {
  getAllMine,
  getOneMine,
  getMineByCourse,
  getSummary,
  create,
  checkout,
  confirmPayment,
  cancel,
  getAllForInstructor,
  completeAll,
};
