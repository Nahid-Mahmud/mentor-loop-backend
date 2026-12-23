import { z } from 'zod';

const roles = z.enum(['student', 'instructor', 'admin']);
const toUserRole = {
  student: 'STUDENT',
  instructor: 'INSTRUCTOR',
  admin: 'ADMIN',
} as const;

const role = roles.transform((value) => toUserRole[value]);

/** Anyone can type anything in the URL, so values we do not know are ignored. */
export const userQuerySchema = z.object({
  search: z.string().trim().catch(''),
  role: role.optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1),
  limit: z.coerce.number().int().min(1).max(50).catch(10),
});

export type UserQuery = z.infer<typeof userQuerySchema>;

export const changeRoleSchema = z.object({ role });

export const blockUserSchema = z.object({ isBlocked: z.boolean() });
