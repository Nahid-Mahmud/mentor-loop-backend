import { z } from 'zod';

/** Used to create and to update a category. Matches the form in the frontend. */
export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name.')
    .max(40, 'Use 40 characters or fewer.'),
  topics: z
    .string()
    .trim()
    .min(1, 'Enter a few topics.')
    .max(80, 'Use 80 characters or fewer.'),
});

export type CategoryInput = z.infer<typeof categorySchema>;
