import type { Course, Prisma, SessionLink } from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import StatusCodes from 'http-status-codes';
import { prisma } from '../../config/prisma';
import { AppError } from '../../errors/AppError';
import {
  labelsOf,
  levels,
  platforms,
  toLabel,
  weekdays,
} from './course.constant';
import type {
  CourseInput,
  CourseQuery,
  MeetingLinkInput,
} from './course.validation';

type WithInstructor = Course & { instructor: { id: string; name: string } };

/** Loads only the parts of the instructor that everyone may see. */
export const withInstructor = {
  instructor: { select: { id: true, name: true } },
} satisfies Prisma.CourseInclude;

export const withLinks = {
  ...withInstructor,
  sessionLinks: { orderBy: { sessionNumber: 'asc' } },
} satisfies Prisma.CourseInclude;

/** Year, month and day, such as "2026-11-03". */
export const toDateText = (date: Date) => date.toISOString().slice(0, 10);

/**
 * The course as everyone sees it. Matches the `Course` type in the frontend.
 * Never add the meeting link here: only the instructor and paid students may see it.
 */
export const toPublicCourse = (course: WithInstructor) => ({
  id: course.id,
  title: course.title,
  description: course.description,
  category: course.categoryId,
  level: toLabel(levels, course.level),
  price: course.price,
  totalSeats: course.totalSeats,
  seatsTaken: course.totalSeats - course.seatsLeft,
  schedule: {
    platform: toLabel(platforms, course.platform),
    startDate: toDateText(course.startDate),
    days: course.days.map((day) => toLabel(weekdays, day)),
    startTime: course.startTime,
    sessionMinutes: course.sessionMinutes,
    sessionCount: course.sessionCount,
  },
  outcomes: course.outcomes,
  instructor: { id: course.instructor.id, name: course.instructor.name },
});

/** The private links. Only the instructor and paid students may see them. */
export const toLinks = (course: Course & { sessionLinks: SessionLink[] }) => ({
  meetingLink: course.meetingLink ?? '',
  /** Links by session number, for sessions that do not use the course link. */
  sessionLinks: Object.fromEntries(
    course.sessionLinks.map(({ sessionNumber, link }) => [sessionNumber, link])
  ),
});

/** The course as its own instructor sees it, with the private links. */
const toOwnCourse = (
  course: WithInstructor & { sessionLinks: SessionLink[] }
) => ({ ...toPublicCourse(course), ...toLinks(course) });

/** The database values that come straight from the form. Leaves out the seats. */
export const toCourseData = (input: CourseInput) => ({
  title: input.title,
  description: input.description,
  outcomes: input.outcomes,
  level: levels[input.level],
  price: input.price,
  platform: platforms[input.platform],
  startDate: new Date(input.startDate),
  // In the order of the week, and each day once
  days: labelsOf(weekdays)
    .filter((day) => input.days.includes(day))
    .map((day) => weekdays[day]),
  startTime: input.startTime,
  sessionMinutes: input.sessionMinutes,
  sessionCount: input.sessionCount,
  meetingLink: input.meetingLink || null,
  categoryId: input.category,
});

export const courseNotFound = () =>
  new AppError(StatusCodes.NOT_FOUND, 'This course no longer exists.');

const assertNotInPast = (startDate: string) => {
  if (startDate < toDateText(new Date())) {
    throw new AppError(
      StatusCodes.BAD_REQUEST,
      'Choose today or a later date.'
    );
  }
};

/** An admin can delete the category while the instructor fills in the form. */
const throwCourseError = (error: unknown): never => {
  // The id does not match a record in the other table
  if (
    error instanceof PrismaClientKnownRequestError &&
    error.code === 'P2003'
  ) {
    throw new AppError(
      StatusCodes.BAD_REQUEST,
      'This category no longer exists. Choose another one.'
    );
  }
  throw error;
};

// Public pages hide the courses of blocked instructors.
export const publicCourseFilter = {
  instructor: { isBlocked: false },
} satisfies Prisma.CourseWhereInput;

const sortOrders = {
  'price-asc': { price: 'asc' },
  'price-desc': { price: 'desc' },
  seats: { seatsLeft: 'desc' },
} satisfies Record<string, Prisma.CourseOrderByWithRelationInput>;

/** One page of the courses that match every filter. */
const getAll = async (query: CourseQuery) => {
  // In a database search, % and _ match any text. The backslash makes them normal characters.
  const contains = query.search.replace(/[\\%_]/g, '\\$&');
  const where: Prisma.CourseWhereInput = {
    ...publicCourseFilter,
    ...(query.category && { categoryId: query.category }),
    ...(query.level && { level: levels[query.level] }),
    ...(contains && {
      OR: [
        { title: { contains, mode: 'insensitive' } },
        { instructor: { name: { contains, mode: 'insensitive' } } },
      ],
    }),
  };

  const total = await prisma.course.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / query.limit));
  // A page past the end shows the last page.
  const page = Math.min(query.page, totalPages);

  const courses = await prisma.course.findMany({
    where,
    include: withInstructor,
    // The last two keep the order the same on every page when other values are equal.
    orderBy: [
      ...(query.sort ? [sortOrders[query.sort]] : []),
      { createdAt: 'asc' },
      { id: 'asc' },
    ],
    skip: (page - 1) * query.limit,
    take: query.limit,
  });

  return {
    courses: courses.map(toPublicCourse),
    meta: { page, limit: query.limit, total, totalPages },
  };
};

/** One course for its public page, with the instructor's profile. */
const getOne = async (id: string) => {
  const course = await prisma.course.findFirst({
    where: { id, ...publicCourseFilter },
    include: {
      instructor: {
        select: { id: true, name: true, expertise: true, bio: true },
      },
    },
  });
  if (!course) throw courseNotFound();

  const { id: instructorId, name, expertise, bio } = course.instructor;
  return {
    ...toPublicCourse(course),
    instructor: {
      id: instructorId,
      name,
      expertise: expertise ?? '',
      bio: bio ?? '',
    },
  };
};

const getAllMine = async (instructorId: string) => {
  const courses = await prisma.course.findMany({
    where: { instructorId },
    include: withLinks,
    orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
  });
  return courses.map(toOwnCourse);
};

const getOneMine = async (id: string, instructorId: string) => {
  const course = await prisma.course.findFirst({
    where: { id, instructorId },
    include: withLinks,
  });
  if (!course) throw courseNotFound();
  return toOwnCourse(course);
};

const create = async (input: CourseInput, instructorId: string) => {
  assertNotInPast(input.startDate);

  const course = await prisma.course
    .create({
      data: {
        ...toCourseData(input),
        totalSeats: input.totalSeats,
        seatsLeft: input.totalSeats,
        instructorId,
      },
      include: withLinks,
    })
    .catch(throwCourseError);
  return toOwnCourse(course);
};

const update = async (id: string, input: CourseInput, instructorId: string) => {
  await prisma
    .$transaction(async (tx) => {
      const course = await tx.course.findFirst({ where: { id, instructorId } });
      if (!course) throw courseNotFound();

      // A course that already started keeps its date, so its other details can still change.
      if (input.startDate !== toDateText(course.startDate)) {
        assertNotInPast(input.startDate);
      }

      const seatsTaken = course.totalSeats - course.seatsLeft;
      if (input.totalSeats < seatsTaken) {
        throw new AppError(
          StatusCodes.CONFLICT,
          `${seatsTaken} seats are already taken. Enter ${seatsTaken} or more.`
        );
      }

      // A student can enroll after the check above, so the database checks the seats again.
      const seatsAdded = input.totalSeats - course.totalSeats;
      const { count } = await tx.course.updateMany({
        where: {
          id,
          instructorId,
          totalSeats: course.totalSeats,
          seatsLeft: { gte: -seatsAdded },
        },
        data: {
          ...toCourseData(input),
          totalSeats: input.totalSeats,
          seatsLeft: { increment: seatsAdded },
        },
      });
      if (count === 0) {
        throw new AppError(
          StatusCodes.CONFLICT,
          'The course changed while you were saving. Try again.'
        );
      }

      await tx.sessionLink.deleteMany({
        where: { courseId: id, sessionNumber: { gt: input.sessionCount } },
      });
    })
    .catch(throwCourseError);

  return getOneMine(id, instructorId);
};

/** Changes the link of one session, of the course, or of all sessions at once. */
const updateMeetingLink = async (
  id: string,
  { meetingLink, applyToAll, sessionNumber }: MeetingLinkInput,
  instructorId: string
) => {
  await prisma.$transaction(async (tx) => {
    const course = await tx.course.findFirst({ where: { id, instructorId } });
    if (!course) throw courseNotFound();

    if (applyToAll || sessionNumber === undefined) {
      await tx.course.update({
        where: { id },
        data: { meetingLink: meetingLink || null },
      });
      if (applyToAll) {
        await tx.sessionLink.deleteMany({ where: { courseId: id } });
      }
      return;
    }

    if (sessionNumber > course.sessionCount) {
      throw new AppError(
        StatusCodes.NOT_FOUND,
        'This session no longer exists.'
      );
    }

    // A session with the same link as the course keeps following the course link.
    if (!meetingLink || meetingLink === course.meetingLink) {
      await tx.sessionLink.deleteMany({
        where: { courseId: id, sessionNumber },
      });
    } else {
      await tx.sessionLink.upsert({
        where: { courseId_sessionNumber: { courseId: id, sessionNumber } },
        create: { courseId: id, sessionNumber, link: meetingLink },
        update: { link: meetingLink },
      });
    }
  });

  return getOneMine(id, instructorId);
};

const remove = async (id: string, instructorId: string) => {
  // Checks the seats and deletes in one step, so nobody can enroll in between.
  const { count } = await prisma.course.deleteMany({
    where: {
      id,
      instructorId,
      seatsLeft: { equals: prisma.course.fields.totalSeats },
    },
  });
  if (count > 0) return;

  // Nothing was deleted, so find out why. This throws when there is no such course.
  await getOneMine(id, instructorId);
  throw new AppError(
    StatusCodes.CONFLICT,
    'This course has enrolled students, so you cannot delete it.'
  );
};

export const CourseService = {
  getAll,
  getOne,
  getAllMine,
  getOneMine,
  create,
  update,
  updateMeetingLink,
  remove,
};
