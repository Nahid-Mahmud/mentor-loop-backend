import request from 'supertest';
import { app } from '../app';
import { prisma } from '../config/prisma';
import { clearDatabase, courseBody, logInAs } from './helpers';

const url = '/api/v1/categories';
const data = { name: 'Data', topics: 'SQL and Python' };
const design = { name: 'Design', topics: 'Interfaces' };

let admin: string;

const create = (body: object, cookie = admin) =>
  request(app).post(url).set('Cookie', cookie).send(body);
const update = (id: string, body: object, cookie = admin) =>
  request(app).put(`${url}/${id}`).set('Cookie', cookie).send(body);
const remove = (id: string, cookie = admin) =>
  request(app).delete(`${url}/${id}`).set('Cookie', cookie);

beforeEach(async () => {
  await clearDatabase();
  admin = await logInAs('ADMIN');
});

afterAll(async () => {
  await clearDatabase();
  await prisma.$disconnect();
});

describe('GET /categories', () => {
  it('lists the categories to everyone, oldest first', async () => {
    await create(design);
    await create(data);
    const res = await request(app).get(url);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      { id: expect.any(String), ...design, courseCount: 0 },
      { id: expect.any(String), ...data, courseCount: 0 },
    ]);
  });
});

describe('Permissions', () => {
  it('refuses every change without a login', async () => {
    const { id } = (await create(data)).body.data;

    expect((await create(design, '')).status).toBe(401);
    expect((await update(id, design, '')).status).toBe(401);
    expect((await remove(id, '')).status).toBe(401);
    expect(await prisma.category.findMany()).toMatchObject([data]);
  });

  it.each(['STUDENT', 'INSTRUCTOR'] as const)(
    'refuses every change by the role %s',
    async (role) => {
      const { id } = (await create(data)).body.data;
      const cookie = await logInAs(role);

      expect((await create(design, cookie)).status).toBe(403);
      expect((await update(id, design, cookie)).status).toBe(403);
      expect((await remove(id, cookie)).status).toBe(403);
      expect(await prisma.category.findMany()).toMatchObject([data]);
    }
  );
});

describe('POST /categories', () => {
  it('creates a category and trims the values', async () => {
    const res = await create({ name: ' Data ', topics: ' SQL and Python ' });

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({
      id: expect.any(String),
      ...data,
      courseCount: 0,
    });
  });

  it.each([
    ['an empty name', { name: ' ' }],
    ['a long name', { name: 'a'.repeat(41) }],
    ['empty topics', { topics: '' }],
    ['long topics', { topics: 'a'.repeat(81) }],
    ['a missing name', { name: undefined }],
  ])('refuses %s', async (_name, changes) => {
    expect((await create({ ...data, ...changes })).status).toBe(400);
    expect(await prisma.category.count()).toBe(0);
  });

  it('refuses a name that is in use, in any letter case', async () => {
    await create(data);
    const res = await create({ ...data, name: 'DATA' });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Another category already uses this name.');
  });
});

describe('PUT /categories/:id', () => {
  it('updates a category, also when only the letter case changes', async () => {
    const { id } = (await create(data)).body.data;

    const sameName = await update(id, { ...data, topics: 'Charts' });
    expect(sameName.status).toBe(200);
    expect(sameName.body.data).toEqual({
      id,
      name: 'Data',
      topics: 'Charts',
      courseCount: 0,
    });

    const newCase = await update(id, { ...data, name: 'DATA' });
    expect(newCase.status).toBe(200);
    expect(newCase.body.data.name).toBe('DATA');
  });

  it('frees the old name after a rename', async () => {
    const { id } = (await create(data)).body.data;
    await update(id, design);
    expect((await create(data)).status).toBe(201);
  });

  it('refuses the name of another category', async () => {
    await create(data);
    const { id } = (await create(design)).body.data;
    expect((await update(id, { ...design, name: 'data' })).status).toBe(409);
  });

  it('refuses invalid values and an unknown id', async () => {
    const { id } = (await create(data)).body.data;
    expect((await update(id, { ...data, name: '' })).status).toBe(400);
    expect((await update('unknown', design)).status).toBe(404);
  });
});

describe('DELETE /categories/:id', () => {
  it('deletes a category once', async () => {
    const { id } = (await create(data)).body.data;

    expect((await remove(id)).status).toBe(200);
    expect(await prisma.category.count()).toBe(0);

    const again = await remove(id);
    expect(again.status).toBe(404);
    expect(again.body.message).toBe('This category no longer exists.');
  });

  it('refuses to delete a category that has courses', async () => {
    const { id } = (await create(data)).body.data;
    const course = await request(app)
      .post('/api/v1/courses')
      .set('Cookie', await logInAs('INSTRUCTOR'))
      .send(courseBody(id));
    expect(course.status).toBe(201);

    const res = await remove(id);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      'This category has courses, so you cannot delete it.'
    );
    expect(await prisma.category.count()).toBe(1);
  });
});
