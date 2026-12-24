import type { UserRole } from '@prisma/client';

declare global {
  namespace Express {
    /** The logged-in user in `req.user`. */
    interface User {
      id: string;
      email: string;
      name: string;
      photoUrl: string | null;
      role: UserRole;
      isBlocked: boolean;
      tokenVersion: number;
      createdAt: Date;
    }
  }
}
