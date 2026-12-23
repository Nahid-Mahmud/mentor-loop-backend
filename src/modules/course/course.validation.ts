import { z } from 'zod';
import { cleanHtml, hasText } from '../../utils/cleanHtml';
import { labelsOf, levels, platforms, weekdays } from './course.constant';

const linkError =
  'Enter a full link that starts with https://, or leave this empty.';

const wholeNumber = (max: number, error: string) =>
  z
    .int(error)
    .min(1, error)
    .max(max, `Enter ${max.toLocaleString('en-US')} or less.`);

// Only https: other kinds of links, such as "javascript:", can run code when clicked.
const meetingLink = z.union(
  [
    z.literal(''),
    z.url({
      protocol: /^https$/,
      hostname: z.regexes.domain,
      error: linkError,
    }),
  ],
  linkError
);

/** Used to create and to update a course. Matches the form in the frontend. */
export const courseSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Enter a title.')
      .max(100, 'Use 100 characters or fewer.'),
    description: z
      .string()
      .transform(cleanHtml)
      .refine(hasText, 'Describe the course.'),
    outcomes: z
      .string()
      .transform(cleanHtml)
      .refine(hasText, 'Enter at least one outcome.'),
    platform: z.enum(labelsOf(platforms)),
    days: z
      .array(z.enum(labelsOf(weekdays)))
      .min(1, 'Choose at least one day.'),
    startDate: z.iso.date('Choose a start date.'),
    startTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Choose a start time.'),
    sessionMinutes: wholeNumber(
      1440,
      'Enter a whole number of minutes, 1 or more.'
    ),
    sessionCount: wholeNumber(
      365,
      'Enter a whole number of sessions, 1 or more.'
    ),
    meetingLink,
    category: z.string('Choose a category.').min(1, 'Choose a category.'),
    level: z.enum(labelsOf(levels), 'Choose a level.'),
    price: wholeNumber(100_000, 'Enter a whole number of dollars, 1 or more.'),
    totalSeats: wholeNumber(1000, 'Enter a whole number of seats, 1 or more.'),
  })
  .refine(
    ({ startDate, days }) => {
      // getUTCDay starts on Sunday. The weekdays start on Monday.
      const sundayFirst = new Date(startDate).getUTCDay();
      return days.includes(labelsOf(weekdays)[(sundayFirst + 6) % 7]);
    },
    {
      path: ['startDate'],
      error: 'The first session must be on one of the days you chose.',
    }
  );

export type CourseInput = z.infer<typeof courseSchema>;

export const meetingLinkSchema = z
  .object({
    meetingLink,
    /** Replaces the links of every session. */
    applyToAll: z.boolean().default(false),
    /** The session to change. Leave it out to change the course link. */
    sessionNumber: z.int().min(1).optional(),
  })
  // Without this, an empty link would remove every link of the course at once.
  .refine((values) => values.meetingLink || !values.applyToAll, {
    path: ['meetingLink'],
    error: 'Enter the link to use for all sessions.',
  });

export type MeetingLinkInput = z.infer<typeof meetingLinkSchema>;

/** Anyone can type anything in the URL, so values we do not know are ignored. */
export const courseQuerySchema = z.object({
  search: z.string().trim().catch(''),
  category: z.string().catch(''),
  level: z.enum(labelsOf(levels)).optional().catch(undefined),
  sort: z
    .enum(['price-asc', 'price-desc', 'seats'])
    .optional()
    .catch(undefined),
  page: z.coerce.number().int().min(1).catch(1),
  limit: z.coerce.number().int().min(1).max(50).catch(6),
});

export type CourseQuery = z.infer<typeof courseQuerySchema>;
