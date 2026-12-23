import { z } from 'zod';

export const enrollmentSchema = z.object({
  courseId: z.string('Choose a course.').min(1, 'Choose a course.'),
});

/** Anyone can type anything in the URL, so values we do not know are ignored. */
export const courseEnrollmentQuerySchema = z.object({
  /** The id of a course. Leave it out to see every course. */
  course: z.string().catch(''),
  page: z.coerce.number().int().min(1).catch(1),
  limit: z.coerce.number().int().min(1).max(50).catch(10),
});

export type CourseEnrollmentQuery = z.infer<typeof courseEnrollmentQuerySchema>;

export const completeEnrollmentsSchema = z.object({
  ids: z
    .array(z.string())
    .min(1, 'Select at least one student.')
    .max(50, 'Select 50 students or fewer.'),
});
