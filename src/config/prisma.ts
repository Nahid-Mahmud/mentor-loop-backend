import { setDefaultAutoSelectFamilyAttemptTimeout } from 'net';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import envVariables from './env';

// Node allows only 250ms per IP address when connecting. A distant database can
// take longer than that to answer, which fails every attempt with ETIMEDOUT.
setDefaultAutoSelectFamilyAttemptTimeout(2000);

// envVariables.DATABASE_URL is the test database when NODE_ENV is "test".
const adapter = new PrismaPg({ connectionString: envVariables.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

export { prisma };
