import type { UserRole } from '@prisma/client';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { prisma } from '../config/prisma';
import { checkAuth } from '../middlewares/checkAuth';
import globalErrorHandler from '../middlewares/globalErrorHandler';
import { createTokens } from '../utils/jwt';

const app = express();
app.use(cookieParser());
app.get('/any', checkAuth(), (req, res) => {
  res.json(req.user);
});
app.get('/admin', checkAuth({ roles: ['ADMIN'] }), (_req, res) => {
  res.json({});
});
app.use(globalErrorHandler);

const createUser = (role: UserRole) =>
  prisma.user.create({
    data: {
      name: 'Test User',
      role,
      email: 'check-auth@example.com',
    },
  });

const get = (path: string, token: string) =>
  request(app).get(path).set('Cookie', `access_token=${token}`);

beforeEach(() => prisma.user.deleteMany());

afterAll(async () => {
  await prisma.user.deleteMany();
  await prisma.$disconnect();
});

describe('checkAuth', () => {
  it('refuses a missing, invalid or refresh token', async () => {
    const user = await createUser('STUDENT');
    const { refreshToken } = createTokens({ id: user.id, tokenVersion: 0 });

    expect((await request(app).get('/any')).status).toBe(401);
    expect((await get('/any', 'invalid')).status).toBe(401);
    expect((await get('/any', refreshToken)).status).toBe(401);
  });

  it('sets req.user', async () => {
    const user = await createUser('STUDENT');
    const { accessToken } = createTokens({ id: user.id, tokenVersion: 0 });
    const res = await get('/any', accessToken);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: user.id, role: 'STUDENT' });
    expect(res.body).not.toHaveProperty('password');
  });

  it('applies a new role, a block and a new token version at once', async () => {
    const user = await createUser('STUDENT');
    const { accessToken } = createTokens({ id: user.id, tokenVersion: 0 });
    const update = (data: object) =>
      prisma.user.update({ where: { id: user.id }, data });

    expect((await get('/admin', accessToken)).status).toBe(403);

    await update({ role: 'ADMIN' });
    expect((await get('/admin', accessToken)).status).toBe(200);

    await update({ isBlocked: true });
    expect((await get('/admin', accessToken)).status).toBe(403);

    await update({
      isBlocked: false,
      tokenVersion: 1,
    });
    expect((await get('/admin', accessToken)).status).toBe(401);
  });

  it('refuses the token of a deleted user', async () => {
    const user = await createUser('STUDENT');
    const { accessToken } = createTokens({ id: user.id, tokenVersion: 0 });
    await prisma.user.deleteMany();
    expect((await get('/any', accessToken)).status).toBe(401);
  });
});
