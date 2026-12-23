import type { CourseLevel, MeetingPlatform, Weekday } from '@prisma/client';

// The API uses the labels on the left. The database uses the values on the right.

export const levels = {
  Beginner: 'BEGINNER',
  Intermediate: 'INTERMEDIATE',
  Advanced: 'ADVANCED',
} as const satisfies Record<string, CourseLevel>;

export const platforms = {
  Zoom: 'ZOOM',
  'Google Meet': 'GOOGLE_MEET',
} as const satisfies Record<string, MeetingPlatform>;

/** In the order of the week. */
export const weekdays = {
  Monday: 'MONDAY',
  Tuesday: 'TUESDAY',
  Wednesday: 'WEDNESDAY',
  Thursday: 'THURSDAY',
  Friday: 'FRIDAY',
  Saturday: 'SATURDAY',
  Sunday: 'SUNDAY',
} as const satisfies Record<string, Weekday>;

/** The labels of one of the objects above, with their exact types. */
export const labelsOf = <T extends object>(labels: T) =>
  Object.keys(labels) as (keyof T)[];

/** Turns a database value back into its label. */
export const toLabel = <T extends Record<string, string>>(
  labels: T,
  value: T[keyof T]
) => labelsOf(labels).find((label) => labels[label] === value) as keyof T;
