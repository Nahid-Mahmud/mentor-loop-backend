import type { UserRole } from '@prisma/client';
import { logger } from '../config/logger';
import { prisma } from '../config/prisma';
import { toNameKey } from '../modules/category/category.service';
import { hashPassword } from '../utils/hashPassword';

// The demo buttons on the login page use these emails.
const demoUsers: { email: string; name: string; role: UserRole }[] = [
  { email: 'admin@example.com', name: 'Amira Haddad', role: 'ADMIN' },
  {
    email: 'instructor@example.com',
    name: 'Farhana Rahman',
    role: 'INSTRUCTOR',
  },
  { email: 'student@example.com', name: 'Sofia Marin', role: 'STUDENT' },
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

  for (const { email, name, role } of demoUsers) {
    const data = {
      name,
      role,
      password,
      isBlocked: false,
      emailVerifiedAt: new Date(),
    };

    await prisma.user.upsert({
      where: { email },
      create: { email, ...data },
      update: data,
    });
    logger.info(`Demo ${role.toLowerCase()} is ready: ${email}`);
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

const seed = async () => {
  await seedUsers();
  await seedCategories();
};

seed()
  .catch((error: unknown) => {
    logger.fatal({ err: error }, 'Seeding failed.');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
