import request from 'supertest';
import { app } from '../app';
import { prisma } from '../config/prisma';
import { clearDatabase, courseBody, logInAs } from './helpers';

const url = '/api/v1/courses';
const courseLink = 'https://example.com/course';
const sessionLink = 'https://example.com/session';

let owner: string;
let other: string;
let categoryId: string;

const create = (changes: object = {}, cookie = owner) =>
  request(app)
    .post(url)
    .set('Cookie', cookie)
    .send({ ...courseBody(categoryId), ...changes });
const update = (id: string, changes: object = {}, cookie = owner) =>
  request(app)
    .put(`${url}/${id}`)
    .set('Cookie', cookie)
    .send({ ...courseBody(categoryId), ...changes });
const saveLink = (id: string, body: object, cookie = owner) =>
  request(app)
    .put(`${url}/${id}/meeting-link`)
    .set('Cookie', cookie)
    .send(body);
const remove = (id: string, cookie = owner) =>
  request(app).delete(`${url}/${id}`).set('Cookie', cookie);
const getMine = (path = '', cookie = owner) =>
  request(app).get(`${url}/mine${path}`).set('Cookie', cookie);

const createId = async (changes?: object): Promise<string> =>
  (await create(changes)).body.data.id;

/** Takes seats, as the enrollment module will do later. */
const takeSeats = (id: string, count: number) =>
  prisma.course.update({
    where: { id },
    data: { seatsLeft: { decrement: count } },
  });

beforeEach(async () => {
  await clearDatabase();
  owner = await logInAs('INSTRUCTOR', 'owner@example.com', 'Farhana Rahman');
  other = await logInAs('INSTRUCTOR', 'other@example.com', 'Daniel Okoye');
  const category = await prisma.category.create({
    data: { name: 'Data', nameKey: 'data', topics: 'SQL' },
  });
  categoryId = category.id;
});

afterAll(async () => {
  await clearDatabase();
  await prisma.$disconnect();
});

describe('Permissions', () => {
  it('refuses guests', async () => {
    const id = await createId();

    expect((await getMine('', '')).status).toBe(401);
    expect((await getMine(`/${id}`, '')).status).toBe(401);
    expect((await create({}, '')).status).toBe(401);
    expect((await update(id, {}, '')).status).toBe(401);
    expect((await saveLink(id, { meetingLink: '' }, '')).status).toBe(401);
    expect((await remove(id, '')).status).toBe(401);
  });

  it.each(['STUDENT', 'ADMIN'] as const)(
    'refuses the role %s',
    async (role) => {
      const id = await createId();
      const cookie = await logInAs(role);

      expect((await getMine('', cookie)).status).toBe(403);
      expect((await getMine(`/${id}`, cookie)).status).toBe(403);
      expect((await create({}, cookie)).status).toBe(403);
      expect((await update(id, {}, cookie)).status).toBe(403);
      expect((await saveLink(id, { meetingLink: '' }, cookie)).status).toBe(
        403
      );
      expect((await remove(id, cookie)).status).toBe(403);
    }
  );

  it('hides a course from other instructors', async () => {
    const id = await createId();

    expect((await getMine('', other)).body.data).toEqual([]);
    expect((await getMine(`/${id}`, other)).status).toBe(404);
    expect((await update(id, { title: 'Mine' }, other)).status).toBe(404);
    expect((await saveLink(id, { meetingLink: '' }, other)).status).toBe(404);
    expect((await remove(id, other)).status).toBe(404);
    expect((await getMine(`/${id}`)).body.data).toMatchObject({
      title: 'React basics',
      meetingLink: courseLink,
    });
  });
});

describe('Private links', () => {
  it('shows them to the owner and never on public routes', async () => {
    const id = await createId();
    await saveLink(id, { meetingLink: sessionLink, sessionNumber: 2 });

    const mine = await getMine(`/${id}`);
    expect(mine.body.data.meetingLink).toBe(courseLink);
    expect(mine.body.data.sessionLinks).toEqual({ 2: sessionLink });

    for (const path of [url, `${url}/${id}`]) {
      const res = await request(app).get(path);
      expect(res.status).toBe(200);
      expect(res.text).toContain('React basics');
      expect(res.text).not.toContain('https://example.com');
      expect(res.text).not.toMatch(/meetingLink|sessionLinks/);
    }
  });
});

describe('GET /courses', () => {
  const titles = async (query: object) => {
    const res = await request(app).get(url).query(query);
    expect(res.status).toBe(200);
    return res.body.data.map(({ title }: { title: string }) => title);
  };

  beforeEach(async () => {
    await create({ title: 'React', price: 100, totalSeats: 5 });
    await create(
      { title: 'SQL 100%', price: 50, totalSeats: 30, level: 'Advanced' },
      other
    );
    await create({ title: 'Node', price: 75, totalSeats: 10 });
  });

  it('searches the title and the instructor name', async () => {
    expect(await titles({ search: 'rEaC' })).toEqual(['React']);
    expect(await titles({ search: 'daniel' })).toEqual(['SQL 100%']);
    expect(await titles({ search: '%' })).toEqual(['SQL 100%']);
    expect(await titles({ search: '_' })).toEqual([]);
  });

  it('filters by category and level', async () => {
    expect(await titles({ category: categoryId })).toHaveLength(3);
    expect(await titles({ category: 'unknown' })).toEqual([]);
    expect(await titles({ level: 'Advanced' })).toEqual(['SQL 100%']);
  });

  it('sorts', async () => {
    expect(await titles({})).toEqual(['React', 'SQL 100%', 'Node']);
    expect(await titles({ sort: 'price-asc' })).toEqual([
      'SQL 100%',
      'Node',
      'React',
    ]);
    expect(await titles({ sort: 'price-desc' })).toEqual([
      'React',
      'Node',
      'SQL 100%',
    ]);
    expect(await titles({ sort: 'seats' })).toEqual([
      'SQL 100%',
      'Node',
      'React',
    ]);
  });

  it('returns pages, and the last page when the number is too high', async () => {
    const second = await request(app).get(url).query({ limit: 2, page: 2 });
    expect(second.body.data).toHaveLength(1);
    expect(second.body.meta).toEqual({
      page: 2,
      limit: 2,
      total: 3,
      totalPages: 2,
    });

    const tooHigh = await request(app).get(url).query({ limit: 2, page: 99 });
    expect(tooHigh.body.data).toEqual(second.body.data);
    expect(tooHigh.body.meta.page).toBe(2);
  });

  it('ignores values it does not know', async () => {
    const query = { level: 'x', sort: 'x', page: '-1', limit: 'x' };
    expect(await titles(query)).toHaveLength(3);
  });

  it('hides the courses of blocked instructors', async () => {
    const { id } = await prisma.course.findFirstOrThrow({
      where: { title: 'SQL 100%' },
    });
    await prisma.user.update({
      where: { email: 'other@example.com' },
      data: { isBlocked: true },
    });

    expect(await titles({})).toEqual(['React', 'Node']);
    expect((await request(app).get(`${url}/${id}`)).status).toBe(404);
  });
});

describe('GET /courses/:id', () => {
  it('returns the course with the instructor profile', async () => {
    const id = await createId();
    const res = await request(app).get(`${url}/${id}`);

    expect(res.body.data).toEqual({
      id,
      title: 'React basics',
      description: '<p>Build a task board.</p>',
      outcomes: '<ul><li>Write components</li></ul>',
      category: categoryId,
      level: 'Beginner',
      price: 120,
      totalSeats: 20,
      seatsTaken: 0,
      schedule: {
        platform: 'Google Meet',
        startDate: '2100-01-04',
        days: ['Monday', 'Wednesday'],
        startTime: '19:00',
        sessionMinutes: 90,
        sessionCount: 8,
      },
      instructor: {
        id: expect.any(String),
        name: 'Farhana Rahman',
        photoUrl: null,
        expertise: '',
        bio: '',
      },
    });
  });

  it('returns 404 for an unknown id', async () => {
    expect((await request(app).get(`${url}/unknown`)).status).toBe(404);
  });
});

describe('POST /courses', () => {
  it.each([
    ['an empty title', { title: ' ' }],
    ['a description without text', { description: '<p>&nbsp;</p>' }],
    ['outcomes without text', { outcomes: '<ul><li></li></ul>' }],
    ['a description with only a script', { description: '<script>x</script>' }],
    ['an unknown platform', { platform: 'Skype' }],
    ['no days', { days: [] }],
    ['a date that does not exist', { startDate: '2100-02-30' }],
    ['a date on another day', { startDate: '2100-01-05' }],
    ['a date in the past', { startDate: '2020-01-06' }],
    ['an invalid time', { startTime: '24:00' }],
    ['a price of 0', { price: 0 }],
    ['a price with cents', { price: 9.5 }],
    ['a price that is too high', { price: 3_000_000_000 }],
    ['too many sessions', { sessionCount: 366 }],
    ['an http link', { meetingLink: 'http://example.com' }],
    ['a javascript link', { meetingLink: 'javascript:alert(1)' }],
    ['an unknown category', { category: 'unknown' }],
  ])('refuses %s', async (_name, changes) => {
    expect((await create(changes)).status).toBe(400);
    expect(await prisma.course.count()).toBe(0);
  });

  it('removes unsafe HTML and keeps the formatting', async () => {
    const res = await create({
      description:
        '<h1>Hi</h1><p onclick="x()"><b>Bold</b><script>x()</script></p><img src="x" onerror="x()">',
      outcomes:
        '<a href="javascript:x()">Bad</a><a href="example.com">Good</a>',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.description).toBe(
      '<h3>Hi</h3><p><strong>Bold</strong></p>'
    );
    expect(res.body.data.outcomes).toBe(
      '<a rel="nofollow noopener">Bad</a><a href="https://example.com" rel="nofollow noopener">Good</a>'
    );
  });

  it.each([
    ['a hidden scheme', '<a href="&#106;avascript:x()">A</a>', null],
    ['a data link', '<a href="data:text/html,x">A</a>', null],
    ['an email link', '<a href="mailto:a@b.com">A</a>', 'mailto:a@b.com'],
    ['an unclosed link', '<a href="https://a.com">A', 'https://a.com'],
    ['a stray closing tag', '</td><a href="/a">A</a></p>', '/a'],
  ])('cleans %s', async (_name, outcomes, href) => {
    const res = await create({ outcomes });
    expect(res.status).toBe(201);
    expect(res.body.data.outcomes).toBe(
      `<a${href ? ` href="${href}"` : ''} rel="nofollow noopener">A</a>`
    );
  });

  it('ignores an instructor or free seats sent by the client', async () => {
    const res = await create({ instructorId: 'someone', seatsLeft: 1 });
    expect(res.status).toBe(201);
    expect(res.body.data.instructor.name).toBe('Farhana Rahman');
    expect(res.body.data.seatsTaken).toBe(0);
  });
});

describe('PUT /courses/:id', () => {
  it('updates the details and keeps the seats taken', async () => {
    const id = await createId();
    await takeSeats(id, 5);

    const more = await update(id, { title: 'New title', totalSeats: 30 });
    expect(more.status).toBe(200);
    expect(more.body.data).toMatchObject({
      title: 'New title',
      totalSeats: 30,
      seatsTaken: 5,
    });

    const fewest = await update(id, { totalSeats: 5 });
    expect(fewest.body.data).toMatchObject({ totalSeats: 5, seatsTaken: 5 });
  });

  it('refuses fewer seats than are taken', async () => {
    const id = await createId();
    await takeSeats(id, 5);
    const res = await update(id, { totalSeats: 4 });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      '5 seats are already taken. Enter 5 or more.'
    );
  });

  it('lets a course that started keep its date, but not take another past date', async () => {
    const id = await createId();
    await prisma.course.update({
      where: { id },
      data: { startDate: new Date('2020-01-06') },
    });

    const same = await update(id, { startDate: '2020-01-06', title: 'New' });
    expect(same.status).toBe(200);
    expect((await update(id, { startDate: '2020-01-13' })).status).toBe(400);
  });

  it('refuses an unknown category', async () => {
    const id = await createId();
    const res = await update(id, { category: 'unknown' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(
      'This category no longer exists. Choose another one.'
    );
  });

  it('removes the links of sessions that no longer exist', async () => {
    const id = await createId();
    await saveLink(id, { meetingLink: sessionLink, sessionNumber: 2 });
    await saveLink(id, { meetingLink: sessionLink, sessionNumber: 8 });

    const res = await update(id, { sessionCount: 4 });
    expect(res.body.data.sessionLinks).toEqual({ 2: sessionLink });
  });
});

describe('PUT /courses/:id/meeting-link', () => {
  it('changes and removes the course link', async () => {
    const id = await createId();

    const changed = await saveLink(id, { meetingLink: sessionLink });
    expect(changed.status).toBe(200);
    expect(changed.body.data.meetingLink).toBe(sessionLink);

    const removed = await saveLink(id, { meetingLink: '' });
    expect(removed.body.data.meetingLink).toBe('');
  });

  it.each([
    ['empty', ''],
    ['the same as the course link', courseLink],
  ])('removes the link of a session when it is %s', async (_name, link) => {
    const id = await createId();
    const saved = await saveLink(id, {
      meetingLink: sessionLink,
      sessionNumber: 3,
    });
    expect(saved.body.data.sessionLinks).toEqual({ 3: sessionLink });

    const res = await saveLink(id, { meetingLink: link, sessionNumber: 3 });
    expect(res.body.data.sessionLinks).toEqual({});
    expect(res.body.data.meetingLink).toBe(courseLink);
  });

  it('applies one link to all sessions', async () => {
    const id = await createId();
    await saveLink(id, { meetingLink: sessionLink, sessionNumber: 3 });

    const link = 'https://example.com/all';
    const res = await saveLink(id, {
      meetingLink: link,
      sessionNumber: 1,
      applyToAll: true,
    });
    expect(res.body.data).toMatchObject({ meetingLink: link });
    expect(res.body.data.sessionLinks).toEqual({});
  });

  it('refuses an empty link for all, a bad link and an unknown session', async () => {
    const id = await createId();
    const status = async (body: object) => (await saveLink(id, body)).status;

    expect(await status({ meetingLink: '', applyToAll: true })).toBe(400);
    expect(await status({ meetingLink: 'http://example.com' })).toBe(400);
    expect(await status({ meetingLink: sessionLink, sessionNumber: 0 })).toBe(
      400
    );
    expect(await status({ meetingLink: sessionLink, sessionNumber: 9 })).toBe(
      404
    );
  });
});

describe('DELETE /courses/:id', () => {
  it('deletes a course and its session links once', async () => {
    const id = await createId();
    await saveLink(id, { meetingLink: sessionLink, sessionNumber: 1 });

    expect((await remove(id)).status).toBe(200);
    expect(await prisma.course.count()).toBe(0);
    expect(await prisma.sessionLink.count()).toBe(0);
    expect((await remove(id)).status).toBe(404);
  });

  it('refuses when seats are taken', async () => {
    const id = await createId();
    await takeSeats(id, 1);
    const res = await remove(id);

    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      'This course has enrolled students, so you cannot delete it.'
    );
    expect(await prisma.course.count()).toBe(1);
  });
});

describe('Seats in the database', () => {
  it('can never go below 0 or above the total', async () => {
    const id = await createId({ totalSeats: 2 });
    await expect(takeSeats(id, 3)).rejects.toThrow();
    await expect(takeSeats(id, -1)).rejects.toThrow();
  });
});
