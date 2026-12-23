import { prisma } from '../../config/prisma';

const MONTH_COUNT = 6;

/** The first moment of a month in UTC. An offset of -1 is last month. */
const startOfMonth = (offset: number) => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset));
};

/** New enrollments in each of the last months, oldest first. An empty month is zero. */
const getEnrollmentsPerMonth = () =>
  Promise.all(
    Array.from({ length: MONTH_COUNT }, async (_, index) => {
      const offset = index - (MONTH_COUNT - 1);
      const start = startOfMonth(offset);
      return {
        /** Year and month, such as "2026-12". */
        month: start.toISOString().slice(0, 7),
        enrollments: await prisma.enrollment.count({
          where: { createdAt: { gte: start, lt: startOfMonth(offset + 1) } },
        }),
      };
    })
  );

/** The numbers on the admin's overview page. */
const getForAdmin = async () => {
  const [users, courses, enrollments, revenue, enrollmentsPerMonth] =
    await Promise.all([
      prisma.user.count(),
      prisma.course.count(),
      prisma.enrollment.count(),
      prisma.payment.aggregate({
        where: { status: 'PAID' },
        _sum: { amount: true },
      }),
      getEnrollmentsPerMonth(),
    ]);

  return {
    users,
    courses,
    enrollments,
    revenue: revenue._sum.amount ?? 0,
    enrollmentsPerMonth,
  };
};

/** The numbers on the instructor's overview page, for their own courses. */
const getForInstructor = async (instructorId: string) => {
  const [courses, paidStudents, revenue] = await Promise.all([
    prisma.course.count({ where: { instructorId } }),
    // Counts users, so a student in two courses counts once.
    prisma.user.count({
      where: {
        enrollments: {
          some: {
            status: { in: ['PAID', 'COMPLETED'] },
            course: { instructorId },
          },
        },
      },
    }),
    prisma.payment.aggregate({
      where: { status: 'PAID', enrollment: { course: { instructorId } } },
      _sum: { amount: true },
    }),
  ]);

  return { courses, paidStudents, revenue: revenue._sum.amount ?? 0 };
};

export const StatsService = { getForAdmin, getForInstructor };
