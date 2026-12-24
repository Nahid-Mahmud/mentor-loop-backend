import request from 'supertest';
import { app } from '../app';
import { prisma } from '../config/prisma';
import { clearDatabase, courseBody, logInAs } from './helpers';

const url = '/api/v1/instructors';
const profile = { expertise: 'Web development', bio: 'Teaches React.' };

const saveProfile = (cookie: string, body: object = profile) =>
  request(app).put(`${url}/me`).set('Cookie', cookie).send(body);

beforeEach(clearDatabase);

afterAll(async () => {
  await clearDatabase();
  await prisma.$disconnect();
});

describe('GET /instructors', () => {
  it('lists a profile with its courses, without private details', async () => {
    const cookie = await logInAs('INSTRUCTOR');
    await saveProfile(cookie);
    const category = await prisma.category.create({
      data: { name: 'Data', nameKey: 'data', topics: 'SQL' },
    });
    await request(app)
      .post('/api/v1/courses')
      .set('Cookie', cookie)
      .send(courseBody(category.id));

    const res = await request(app).get(url);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      {
        id: expect.any(String),
        name: 'Test User',
        photoUrl: null,
        ...profile,
        courses: [expect.objectContaining({ title: 'React basics' })],
      },
    ]);
    expect(res.text).not.toContain('INSTRUCTOR@example.com');
    expect(res.text).not.toContain('https://example.com/course');
  });

  it('leaves out blocked users, other roles and empty profiles', async () => {
    await logInAs('INSTRUCTOR', 'empty@example.com');
    await prisma.user.createMany({
      data: [
        {
          ...profile,
          name: 'Blocked',
          email: 'blocked@example.com',
          role: 'INSTRUCTOR',
          isBlocked: true,
        },
        { ...profile, name: 'Student', email: 'student@example.com' },
      ],
    });

    expect((await request(app).get(url)).body.data).toEqual([]);
  });
});

describe('/instructors/me', () => {
  it('returns empty text first, and the saved profile later', async () => {
    const cookie = await logInAs('INSTRUCTOR');
    const getProfile = () =>
      request(app).get(`${url}/me`).set('Cookie', cookie);

    const before = await getProfile();
    expect(before.status).toBe(200);
    expect(before.body.data).toMatchObject({ expertise: '', bio: '' });

    const saved = await saveProfile(cookie, {
      expertise: ` ${profile.expertise} `,
      bio: profile.bio,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data).toMatchObject(profile);
    expect((await getProfile()).body.data).toMatchObject(profile);
  });

  it('refuses guests and other roles', async () => {
    expect((await request(app).get(`${url}/me`)).status).toBe(401);
    expect((await saveProfile('')).status).toBe(401);
    expect((await saveProfile(await logInAs('STUDENT'))).status).toBe(403);
    expect((await saveProfile(await logInAs('ADMIN'))).status).toBe(403);
  });

  it.each([
    ['an empty expertise', { expertise: ' ' }],
    ['a long expertise', { expertise: 'a'.repeat(61) }],
    ['an empty bio', { bio: '' }],
    ['a long bio', { bio: 'a'.repeat(501) }],
  ])('refuses %s', async (_name, changes) => {
    const cookie = await logInAs('INSTRUCTOR');
    const res = await saveProfile(cookie, { ...profile, ...changes });
    expect(res.status).toBe(400);
  });
});
