import { v2 as cloudinary } from 'cloudinary';
import request from 'supertest';
import { app } from '../app';
import { prisma } from '../config/prisma';
import { clearDatabase, courseBody, logInAs } from './helpers';

// Only the request to Cloudinary is fake. Everything else runs for real.
jest.mock('cloudinary', () => ({
  v2: { config: jest.fn(), uploader: { upload_stream: jest.fn() } },
}));

const uploadStream = cloudinary.uploader.upload_stream as unknown as jest.Mock;
const photoUrl = 'https://res.cloudinary.com/test-cloud/v1/photo.webp';
const jpg = { filename: 'me.jpg', contentType: 'image/jpeg' };

/** Sets the answer of Cloudinary: an error, or the saved photo. */
const answerWith = (error?: { http_code: number }) =>
  uploadStream.mockImplementation((_options, callback) => ({
    end: () => callback(error, error ? undefined : { secure_url: photoUrl }),
  }));

const save = (cookie: string, name = 'Mei Lin Tan') =>
  request(app)
    .patch('/api/v1/users/me')
    .set('Cookie', cookie)
    .field('name', name);

const saveWithPhoto = (
  cookie: string,
  file = jpg,
  photo = Buffer.from('photo')
) => save(cookie).attach('photo', photo, file);

beforeEach(async () => {
  uploadStream.mockReset();
  answerWith();
  await clearDatabase();
});

afterAll(async () => {
  await clearDatabase();
  await prisma.$disconnect();
});

describe('PATCH /users/me', () => {
  it.each(['STUDENT', 'INSTRUCTOR', 'ADMIN'] as const)(
    'saves the name and photo of a user with the role %s',
    async (role) => {
      const cookie = await logInAs(role);
      const res = await saveWithPhoto(cookie);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ name: 'Mei Lin Tan', photoUrl });
      expect(uploadStream.mock.calls[0][0].public_id).toContain(
        res.body.data.id
      );

      const me = await request(app)
        .get('/api/v1/users/me')
        .set('Cookie', cookie);
      expect(me.body.data).toEqual(res.body.data);
    }
  );

  it('keeps the photo when only the name changes', async () => {
    const cookie = await logInAs('STUDENT');
    await saveWithPhoto(cookie);
    const res = await save(cookie, '  Sofia  ');

    expect(res.body.data).toMatchObject({ name: 'Sofia', photoUrl });
    expect(uploadStream).toHaveBeenCalledTimes(1);
  });

  it('changes only the name and photo', async () => {
    const cookie = await logInAs('STUDENT');
    const res = await save(cookie)
      .field('role', 'ADMIN')
      .field('photoUrl', 'https://example.com/other.webp');

    expect(res.body.data).toMatchObject({ role: 'student', photoUrl: null });
  });

  it('refuses guests before it uploads anything', async () => {
    expect((await saveWithPhoto('')).status).toBe(401);
    expect(uploadStream).not.toHaveBeenCalled();
  });

  it.each([
    ['an empty name', ' '],
    ['a long name', 'a'.repeat(101)],
  ])('refuses %s', async (_name, name) => {
    const cookie = await logInAs('STUDENT');
    const res = await save(cookie, name).attach('photo', Buffer.from('x'), jpg);

    expect(res.status).toBe(400);
    expect(uploadStream).not.toHaveBeenCalled();
  });

  it.each([
    ['a PDF', { filename: 'me.pdf', contentType: 'application/pdf' }],
    ['an SVG', { filename: 'me.svg', contentType: 'image/svg+xml' }],
    ['a wrong extension', { filename: 'me.html', contentType: 'image/jpeg' }],
  ])('refuses %s', async (_name, file) => {
    const res = await saveWithPhoto(await logInAs('STUDENT'), file);

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Use a JPG, PNG or WebP image.');
    expect(uploadStream).not.toHaveBeenCalled();
  });

  it('accepts a photo of 4 MB and refuses a larger one', async () => {
    const cookie = await logInAs('STUDENT');
    const limit = 4 * 1024 * 1024;

    const allowed = await saveWithPhoto(cookie, jpg, Buffer.alloc(limit));
    expect(allowed.status).toBe(200);
    const tooLarge = await saveWithPhoto(cookie, jpg, Buffer.alloc(limit + 1));
    expect(tooLarge.status).toBe(413);
  });

  it.each([
    ['is not a real image', 400, 400],
    ['cannot be saved', 500, 502],
  ])('changes nothing when the photo %s', async (_name, http_code, status) => {
    answerWith({ http_code });
    const cookie = await logInAs('STUDENT');

    expect((await saveWithPhoto(cookie)).status).toBe(status);
    expect(await prisma.user.findFirst()).toMatchObject({
      name: 'Test User',
      photoUrl: null,
    });
  });
});

describe('The photo on public pages', () => {
  it('is on the instructor list, the course and the reviews', async () => {
    const instructor = await logInAs('INSTRUCTOR');
    const student = await logInAs('STUDENT');
    await saveWithPhoto(instructor);
    await saveWithPhoto(student);
    await request(app)
      .put('/api/v1/instructors/me')
      .set('Cookie', instructor)
      .send({ expertise: 'React', bio: 'Teaches React.' });

    const category = await prisma.category.create({
      data: { name: 'Data', nameKey: 'data', topics: 'SQL' },
    });
    const created = await request(app)
      .post('/api/v1/courses')
      .set('Cookie', instructor)
      .send(courseBody(category.id));
    const courseId = created.body.data.id as string;
    const { id: studentId } = await prisma.user.findFirstOrThrow({
      where: { role: 'STUDENT' },
    });
    await prisma.review.create({
      data: { studentId, courseId, rating: 5, comment: 'Clear.' },
    });

    const get = async (path: string) =>
      (await request(app).get(`/api/v1${path}`)).body.data;
    expect((await get('/instructors'))[0].photoUrl).toBe(photoUrl);
    expect((await get(`/courses/${courseId}`)).instructor.photoUrl).toBe(
      photoUrl
    );
    expect((await get(`/courses/${courseId}/reviews`))[0].student).toEqual({
      id: studentId,
      name: 'Mei Lin Tan',
      photoUrl,
    });
  });
});
