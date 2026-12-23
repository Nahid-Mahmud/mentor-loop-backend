import bcrypt from 'bcryptjs';
import envVariables from '../config/env';

export const hashPassword = (plainPassword: string): Promise<string> =>
  bcrypt.hash(plainPassword, envVariables.BCRYPT_SALT_ROUNDS);

export const comparePassword = (
  plainPassword: string,
  hashedPassword: string
): Promise<boolean> => bcrypt.compare(plainPassword, hashedPassword);
