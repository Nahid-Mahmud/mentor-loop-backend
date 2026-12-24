import type { User } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { toPublicCourse, withInstructor } from '../course/course.service';
import type { ProfileInput } from './instructor.validation';

/** The profile fields are empty until the instructor fills them in. */
const toProfile = ({
  id,
  name,
  photoUrl,
  expertise,
  bio,
}: Pick<User, 'id' | 'name' | 'photoUrl' | 'expertise' | 'bio'>) => ({
  id,
  name,
  photoUrl,
  expertise: expertise ?? '',
  bio: bio ?? '',
});

/**
 * The instructors with their courses, for the public pages.
 * Anyone can sign up as an instructor, so accounts without a profile are left out.
 */
const getAll = async () => {
  const instructors = await prisma.user.findMany({
    where: {
      role: 'INSTRUCTOR',
      isBlocked: false,
      expertise: { not: null },
      bio: { not: null },
    },
    include: {
      courses: {
        include: withInstructor,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

  return instructors.map((instructor) => ({
    ...toProfile(instructor),
    courses: instructor.courses.map(toPublicCourse),
  }));
};

const getMe = async (id: string) =>
  toProfile(await prisma.user.findUniqueOrThrow({ where: { id } }));

const updateMe = async (id: string, { expertise, bio }: ProfileInput) =>
  toProfile(
    await prisma.user.update({ where: { id }, data: { expertise, bio } })
  );

export const InstructorService = { getAll, getMe, updateMe };
