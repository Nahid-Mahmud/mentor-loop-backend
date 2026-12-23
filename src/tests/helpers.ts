import type { UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { createTokens } from '../utils/jwt';

/** Creates a user with this role and returns their login cookie. */
export const logInAs = async (
  role: UserRole,
  email = `${role}@example.com`,
  name = 'Test User'
) => {
  const user = await prisma.user.create({ data: { name, role, email } });
  const { accessToken } = createTokens({ id: user.id, tokenVersion: 0 });
  return `access_token=${accessToken}`;
};

/** Enrollments and courses go first, because they point to the other tables. */
export const clearDatabase = async () => {
  await prisma.enrollment.deleteMany();
  await prisma.course.deleteMany();
  await prisma.category.deleteMany();
  await prisma.user.deleteMany();
};

/** A valid request body for a course. 4 January 2100 is a Monday. */
export const courseBody = (category: string) => ({
  title: 'React basics',
  description: '<p>Build a task board.</p>',
  outcomes: '<ul><li>Write components</li></ul>',
  platform: 'Google Meet',
  days: ['Wednesday', 'Monday'],
  startDate: '2100-01-04',
  startTime: '19:00',
  sessionMinutes: 90,
  sessionCount: 8,
  meetingLink: 'https://example.com/course',
  category,
  level: 'Beginner',
  price: 120,
  totalSeats: 20,
});
