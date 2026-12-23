import { z } from 'zod';

// Lowercase, so "Me@example.com" and "me@example.com" are the same account.
const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a full email address, such as name@example.com.'));

const newPassword = z.string().min(8, 'Use at least 8 characters.');

const passwordMismatch = {
  path: ['confirmPassword'],
  error: 'The passwords do not match.',
};

// No "admin" here: nobody can sign up as an admin.
export const signUpRoleSchema = z
  .enum(['student', 'instructor'])
  .transform((role) => (role === 'student' ? 'STUDENT' : 'INSTRUCTOR'));

export const registerSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name.'),
    email,
    password: newPassword,
    confirmPassword: z.string(),
    role: signUpRoleSchema,
  })
  .refine(
    (values) => values.password === values.confirmPassword,
    passwordMismatch
  );

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password.'),
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1, 'The reset token is missing.'),
    password: newPassword,
    confirmPassword: z.string(),
  })
  .refine(
    (values) => values.password === values.confirmPassword,
    passwordMismatch
  );
