import type { EnrollmentStatus } from '@prisma/client';
import request from 'supertest';
import { app } from '../app';
import { prisma } from '../config/prisma';
import { clearDatabase, courseBody, logInAs } from './helpers';

// The routes behind the admin and instructor dashboards.
const api = '/api/v1';

let admin: string;
let instructor: string;
let otherInstructor: string;
let student: string;
let categoryId: string;
let courseId: string;
let otherCourseId: string;

const send = (
  method: 'get' | 'post' | 'patch',
  path: string,
  cookie: string,
  body?: object
) => request(app)[method](`${api}${path}`).set('Cookie', cookie).send(body);

const idOf = async (email: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { email } })).id;

const createCourse = async (cookie: string, title: string): Promise<string> =>
  (
    await send('post', '/courses', cookie, {
      ...courseBody(categoryId),
      title,
    })
  ).body.data.id;

/** Saves an enrollment with its payment, as if the student went through checkout. */
const enroll = async (
  course: string,
  status: EnrollmentStatus,
  email = 'student@example.com',
  createdAt = new Date()
) => {
  const isPaid = status === 'PAID' || status === 'COMPLETED';
  const { id } = await prisma.enrollment.create({
    data: {
      studentId: await idOf(email),
      courseId: course,
      status,
      createdAt,
      payment: {
        create: {
          amount: 120,
          status: isPaid
            ? 'PAID'
            : status === 'CANCELLED'
              ? 'FAILED'
              : 'PENDING',
          createdAt,
        },
      },
    },
  });
  return id;
};

const statusOf = async (id: string) =>
  (await prisma.enrollment.findUniqueOrThrow({ where: { id } })).status;

beforeEach(async () => {
  await clearDatabase();
  admin = await logInAs('ADMIN', 'admin@example.com', 'Amira Haddad');
  instructor = await logInAs('INSTRUCTOR', 'instructor@example.com');
  otherInstructor = await logInAs('INSTRUCTOR', 'other@example.com');
  student = await logInAs('STUDENT', 'student@example.com', 'Sofia Marin');
  categoryId = (
    await prisma.category.create({
      data: { name: 'Data', nameKey: 'data', topics: 'SQL' },
    })
  ).id;
  courseId = await createCourse(instructor, 'React basics');
  otherCourseId = await createCourse(otherInstructor, 'SQL basics');
});

afterAll(async () => {
  await clearDatabase();
  await prisma.$disconnect();
});

describe('Permissions', () => {
  const adminCalls = (cookie: string) => [
    send('get', '/users', cookie),
    send('patch', '/users/x/role', cookie, { role: 'admin' }),
    send('patch', '/users/x/block', cookie, { isBlocked: true }),
    send('get', '/payments', cookie),
    send('get', '/stats/admin', cookie),
  ];
  const instructorCalls = (cookie: string) => [
    send('get', '/stats/instructor', cookie),
    send('get', '/instructors/me/enrollments', cookie),
    send('patch', '/instructors/me/enrollments/complete', cookie, {
      ids: ['x'],
    }),
  ];

  it('refuses guests', async () => {
    for (const res of await Promise.all([
      ...adminCalls(''),
      ...instructorCalls(''),
    ])) {
      expect(res.status).toBe(401);
    }
  });

  it('refuses other roles', async () => {
    for (const res of await Promise.all([
      ...adminCalls(student),
      ...adminCalls(instructor),
      ...instructorCalls(student),
      ...instructorCalls(admin),
    ])) {
      expect(res.status).toBe(403);
    }
  });
});

describe('GET /users', () => {
  it('lists the newest users first, without private details', async () => {
    const res = await send('get', '/users?limit=1', admin);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      {
        id: expect.any(String),
        name: 'Sofia Marin',
        email: 'student@example.com',
        photoUrl: null,
        role: 'student',
        isBlocked: false,
        joinedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      },
    ]);
    expect(res.body.meta).toEqual({
      page: 1,
      limit: 1,
      total: 4,
      totalPages: 4,
    });
  });

  it.each([
    ['search=sofia', 1],
    ['search=OTHER@', 1],
    ['search=%25', 0],
    ['role=instructor', 2],
    ['role=instructor&search=other', 1],
    ['role=unknown', 4],
  ])('filters with %s', async (query, count) => {
    const res = await send('get', `/users?${query}`, admin);
    expect(res.body.data).toHaveLength(count);
    expect(res.body.meta.total).toBe(count);
  });

  it('shows the last page when the page is too high', async () => {
    const res = await send('get', '/users?limit=3&page=99', admin);
    expect(res.body.meta.page).toBe(2);
    expect(res.body.data).toHaveLength(1);
  });
});

describe('PATCH /users/:id', () => {
  it('changes a role, and it applies at once', async () => {
    const id = await idOf('student@example.com');
    const res = await send('patch', `/users/${id}/role`, admin, {
      role: 'instructor',
    });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id, role: 'instructor' });
    expect((await send('get', '/stats/instructor', student)).status).toBe(200);
  });

  it('refuses an unknown role', async () => {
    const id = await idOf('student@example.com');
    const res = await send('patch', `/users/${id}/role`, admin, {
      role: 'owner',
    });
    expect(res.status).toBe(400);
  });

  it('blocks a user, who then cannot use the API, and unblocks them', async () => {
    const id = await idOf('student@example.com');
    const block = (isBlocked: boolean) =>
      send('patch', `/users/${id}/block`, admin, { isBlocked });

    expect((await block(true)).body.data.isBlocked).toBe(true);
    expect((await send('get', '/users/me', student)).status).toBe(403);

    expect((await block(false)).body.data.isBlocked).toBe(false);
    expect((await send('get', '/users/me', student)).status).toBe(200);
  });

  it('refuses to change your own account', async () => {
    const id = await idOf('admin@example.com');
    const role = await send('patch', `/users/${id}/role`, admin, {
      role: 'student',
    });
    const block = await send('patch', `/users/${id}/block`, admin, {
      isBlocked: true,
    });

    expect(role.status).toBe(403);
    expect(block.status).toBe(403);
    expect(await prisma.user.findUnique({ where: { id } })).toMatchObject({
      role: 'ADMIN',
      isBlocked: false,
    });
  });

  it('returns 404 for a user that does not exist', async () => {
    const res = await send('patch', '/users/x/block', admin, {
      isBlocked: true,
    });
    expect(res.status).toBe(404);
  });
});

describe('GET /payments', () => {
  it('lists the payments of every student, newest first', async () => {
    await enroll(courseId, 'PAID', undefined, new Date('2026-01-05'));
    await enroll(otherCourseId, 'PENDING', undefined, new Date('2026-02-05'));
    const res = await send('get', '/payments?limit=1', admin);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      {
        id: expect.any(String),
        enrollmentId: expect.any(String),
        transactionId: null,
        amount: 120,
        status: 'pending',
        createdAt: '2026-02-05',
        course: { id: otherCourseId, title: 'SQL basics' },
        student: { id: expect.any(String), name: 'Sofia Marin' },
      },
    ]);
    expect(res.body.meta).toMatchObject({ total: 2, totalPages: 2 });
  });
});

describe('GET /stats/admin', () => {
  it('counts everything, with only paid payments as revenue', async () => {
    const now = new Date();
    const lastMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15)
    );
    await enroll(courseId, 'PAID');
    await enroll(otherCourseId, 'CANCELLED', undefined, lastMonth);
    await enroll(otherCourseId, 'CANCELLED', undefined, new Date('2020-01-01'));

    const { data } = (await send('get', '/stats/admin', admin)).body;
    expect(data).toMatchObject({
      users: 4,
      courses: 2,
      enrollments: 3,
      revenue: 120,
    });
    expect(
      data.enrollmentsPerMonth.map(
        ({ enrollments }: { enrollments: number }) => enrollments
      )
    ).toEqual([0, 0, 0, 0, 1, 1]);
    expect(data.enrollmentsPerMonth.at(-1).month).toBe(
      now.toISOString().slice(0, 7)
    );
  });
});

describe('GET /stats/instructor', () => {
  it('counts only own courses, and each paid student once', async () => {
    const second = await createCourse(instructor, 'Node basics');
    await logInAs('STUDENT', 'pending@example.com');
    await enroll(courseId, 'PAID');
    await enroll(second, 'COMPLETED');
    await enroll(courseId, 'PENDING', 'pending@example.com');
    await enroll(otherCourseId, 'PAID', 'pending@example.com');

    const res = await send('get', '/stats/instructor', instructor);
    expect(res.body.data).toEqual({
      courses: 2,
      paidStudents: 1,
      revenue: 240,
    });
  });
});

describe('GET /instructors/me/enrollments', () => {
  it('lists only the enrollments in own courses', async () => {
    const second = await createCourse(instructor, 'Node basics');
    const older = new Date('2026-01-05');
    const id = await enroll(courseId, 'PAID', undefined, older);
    await enroll(second, 'PENDING');
    await enroll(otherCourseId, 'PAID');
    const list = async (query = '') =>
      (await send('get', `/instructors/me/enrollments${query}`, instructor))
        .body;

    const all = await list();
    expect(all.meta.total).toBe(2);
    expect(all.data[1]).toEqual({
      id,
      status: 'paid',
      enrolledAt: '2026-01-05',
      course: { id: courseId, title: 'React basics' },
      student: { id: expect.any(String), name: 'Sofia Marin' },
    });
    expect((await list(`?course=${courseId}`)).data).toHaveLength(1);
    expect((await list(`?course=${otherCourseId}`)).data).toHaveLength(0);
  });
});

describe('PATCH /instructors/me/enrollments/complete', () => {
  const complete = (ids: string[]) =>
    send('patch', '/instructors/me/enrollments/complete', instructor, { ids });

  it('completes paid enrollments, even when an id is sent twice', async () => {
    const id = await enroll(courseId, 'PAID');
    expect((await complete([id, id])).status).toBe(200);
    expect(await statusOf(id)).toBe('COMPLETED');
  });

  it('changes nothing when one is not paid', async () => {
    const paid = await enroll(courseId, 'PAID');
    await logInAs('STUDENT', 'pending@example.com');
    const pending = await enroll(courseId, 'PENDING', 'pending@example.com');

    expect((await complete([paid, pending])).status).toBe(409);
    expect(await statusOf(paid)).toBe('PAID');
  });

  it("changes nothing when one is in another instructor's course", async () => {
    const own = await enroll(courseId, 'PAID');
    const foreign = await enroll(otherCourseId, 'PAID');

    expect((await complete([own, foreign])).status).toBe(404);
    expect(await statusOf(own)).toBe('PAID');
    expect(await statusOf(foreign)).toBe('PAID');
  });

  it('refuses an empty list', async () => {
    expect((await complete([])).status).toBe(400);
  });
});

describe('GET /categories', () => {
  it('counts the courses, without those of blocked instructors', async () => {
    const count = async () =>
      (await request(app).get(`${api}/categories`)).body.data[0].courseCount;
    expect(await count()).toBe(2);

    const id = await idOf('other@example.com');
    await send('patch', `/users/${id}/block`, admin, { isBlocked: true });
    expect(await count()).toBe(1);
  });
});
