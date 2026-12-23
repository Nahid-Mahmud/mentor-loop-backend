import type { UserRole } from '@prisma/client';
import { logger } from '../config/logger';
import { prisma } from '../config/prisma';
import { toNameKey } from '../modules/category/category.service';
import { toCourseData } from '../modules/course/course.service';
import { hashPassword } from '../utils/hashPassword';
import { sampleCourses } from './sampleCourses';

// The demo buttons on the login page use these emails.
const demoUsers: {
  email: string;
  name: string;
  role: UserRole;
  expertise?: string;
  bio?: string;
}[] = [
  { email: 'admin@example.com', name: 'Amira Haddad', role: 'ADMIN' },
  {
    email: 'instructor@example.com',
    name: 'Farhana Rahman',
    role: 'INSTRUCTOR',
    expertise: 'Web development',
    bio: 'Teaches React and Node.js through small projects that students finish and keep. Every lesson ends with code that runs.',
  },
  { email: 'student@example.com', name: 'Sofia Marin', role: 'STUDENT' },
];

// These have no password, so nobody can log in as them.
const sampleInstructors = [
  {
    email: 'daniel@example.com',
    name: 'Daniel Okoye',
    expertise: 'Data analysis',
    bio: 'Starts with a real question, then teaches the SQL, spreadsheet or chart that answers it. No advanced math needed.',
  },
  {
    email: 'meilin@example.com',
    name: 'Mei Lin Tan',
    expertise: 'Product design',
    bio: "Covers interface design from first sketch to tested prototype, with written feedback on each student's work.",
  },
  {
    email: 'lucas@example.com',
    name: 'Lucas Ferreira',
    expertise: 'Team leadership',
    bio: 'Helps new managers practice hard conversations, planning and delegation before they need them at work.',
  },
];

const sampleCategories = [
  { name: 'Web development', topics: 'React, TypeScript and Node APIs' },
  { name: 'Data', topics: 'SQL, Python and readable charts' },
  { name: 'Design', topics: 'Interfaces, interviews and design systems' },
  { name: 'Leadership', topics: 'Managing people and planning projects' },
];

/** Creates the demo users, or resets them if they exist. Safe to run again. */
const seedUsers = async () => {
  if (!process.env.DEMO_PASSWORD) {
    throw new Error('Missing required environment variable: DEMO_PASSWORD');
  }
  const password = await hashPassword(process.env.DEMO_PASSWORD);

  for (const { email, ...user } of demoUsers) {
    const data = {
      ...user,
      password,
      isBlocked: false,
      emailVerifiedAt: new Date(),
    };

    await prisma.user.upsert({
      where: { email },
      create: { email, ...data },
      update: data,
    });
    logger.info(`Demo ${user.role.toLowerCase()} is ready: ${email}`);
  }
};

/** Creates the sample categories. Leaves existing ones as they are. */
const seedCategories = async () => {
  for (const category of sampleCategories) {
    const nameKey = toNameKey(category.name);
    await prisma.category.upsert({
      where: { nameKey },
      create: { ...category, nameKey },
      update: {},
    });
    logger.info(`Category is ready: ${category.name}`);
  }
};

/** Creates the sample instructors. Leaves existing ones as they are. */
const seedInstructors = async () => {
  for (const instructor of sampleInstructors) {
    await prisma.user.upsert({
      where: { email: instructor.email },
      create: { ...instructor, role: 'INSTRUCTOR' },
      update: {},
    });
    logger.info(`Instructor is ready: ${instructor.name}`);
  }
};

/** Creates the sample courses, with every seat free. Leaves existing ones as they are. */
const seedCourses = async () => {
  for (const { id, instructorEmail, ...course } of sampleCourses) {
    const instructor = await prisma.user.findUniqueOrThrow({
      where: { email: instructorEmail },
    });
    const category = await prisma.category.findUniqueOrThrow({
      where: { nameKey: toNameKey(course.category) },
    });

    await prisma.course.upsert({
      where: { id },
      create: {
        id,
        ...toCourseData({ ...course, category: category.id }),
        totalSeats: course.totalSeats,
        seatsLeft: course.totalSeats,
        instructorId: instructor.id,
      },
      update: {},
    });
    logger.info(`Course is ready: ${course.title}`);
  }
};

const seed = async () => {
  await seedUsers();
  await seedInstructors();
  await seedCategories();
  await seedCourses();
};

seed()
  .catch((error: unknown) => {
    logger.fatal({ err: error }, 'Seeding failed.');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
