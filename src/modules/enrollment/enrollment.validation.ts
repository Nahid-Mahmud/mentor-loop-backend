import { z } from 'zod';

export const enrollmentSchema = z.object({
  courseId: z.string('Choose a course.').min(1, 'Choose a course.'),
});
