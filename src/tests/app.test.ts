import request from 'supertest';
import { app } from '../app';
import { prisma } from '../config/prisma';

const email = 'app-test@example.com';

describe('App', () => {
  it('responds on the root route', async () => {
    const res = await request(app).get('/');

    expect(res.status).toBe(200);
    expect(res.text).toBe('API is running');
  });

  it('returns 404 JSON for an unknown route', async () => {
    const res = await request(app).get('/api/v1/unknown');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it('returns 400 for a body that is not valid JSON', async () => {
    const res = await request(app)
      .post('/api/v1/unknown')
      .set('Content-Type', 'application/json')
      .send('{bad');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

describe('Database', () => {
  afterAll(async () => {
    await prisma.auth.deleteMany({ where: { email } });
    await prisma.$disconnect();
  });

  it('connects to the test database', async () => {
    const [row] = await prisma.$queryRaw<
      { name: string }[]
    >`SELECT current_database()::text AS name`;

    const testDatabase = new URL(process.env.TEST_DB_URI as string).pathname;
    expect(`/${row.name}`).toBe(testDatabase);
  });

  it('creates and reads an auth record with its user', async () => {
    await prisma.auth.create({
      data: { email, user: { create: { name: 'Test Student' } } },
    });

    const auth = await prisma.auth.findUnique({
      where: { email },
      include: { user: true },
    });

    expect(auth?.user).toMatchObject({
      name: 'Test Student',
      role: 'STUDENT',
      isBlocked: false,
    });
  });
});
