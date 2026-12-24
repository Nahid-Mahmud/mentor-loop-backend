import request from 'supertest';
import type Stripe from 'stripe';
import { app } from '../app';
import { sendEmail } from '../config/mailer';
import { prisma } from '../config/prisma';
import { stripe as stripeOrNull } from '../config/stripe';
import { clearDatabase, courseBody, logInAs } from './helpers';

jest.mock('../config/mailer', () => ({
  isMailerConfigured: true,
  sendEmail: jest.fn(),
}));

const sendEmailMock = jest.mocked(sendEmail);
const stripe = stripeOrNull as Stripe;
const url = '/api/v1/enrollments';
const courseLink = 'https://example.com/course';

let student: string;
let other: string;
let instructor: string;
let courseId: string;

/** Stands in for Stripe. Tests change `status` and `payment_status` here. */
let sessions: Map<string, Stripe.Checkout.Session>;
let create: jest.SpyInstance;

const send = (
  method: 'get' | 'post' | 'patch' | 'put' | 'delete',
  path: string,
  cookie = student,
  body?: object
) => request(app)[method](path).set('Cookie', cookie).send(body);

const enroll = (cookie = student, id = courseId) =>
  send('post', url, cookie, { courseId: id });
const enrollId = async (cookie = student): Promise<string> =>
  (await enroll(cookie)).body.data.id;
const checkout = (id: string, cookie = student) =>
  send('post', `${url}/${id}/checkout`, cookie);
const confirm = (id: string, cookie = student) =>
  send('post', `${url}/${id}/confirm-payment`, cookie);
const cancel = (id: string, cookie = student) =>
  send('patch', `${url}/${id}/cancel`, cookie);

const seatsLeft = async () =>
  (await prisma.course.findUniqueOrThrow({ where: { id: courseId } }))
    .seatsLeft;

/** The student fills in the card form on the Stripe page. */
const payOnStripe = () => {
  const session = [...sessions.values()].at(-1) as Stripe.Checkout.Session;
  session.status = 'complete';
  session.payment_status = 'paid';
  session.payment_intent = `pi_${session.id}`;
  return session;
};

const sendWebhook = (session: object, secret = 'whsec_fake') => {
  const payload = JSON.stringify({
    id: 'evt_1',
    object: 'event',
    type: 'checkout.session.completed',
    data: { object: session },
  });
  return request(app)
    .post('/api/v1/payments/webhook')
    .set('Content-Type', 'application/json')
    .set(
      'stripe-signature',
      stripe.webhooks.generateTestHeaderString({ payload, secret })
    )
    .send(payload);
};

const enrollAndPay = async (cookie = student) => {
  const id = await enrollId(cookie);
  await checkout(id, cookie);
  payOnStripe();
  await confirm(id, cookie);
  return id;
};

beforeEach(async () => {
  sendEmailMock.mockReset().mockResolvedValue(undefined);
  await clearDatabase();
  instructor = await logInAs('INSTRUCTOR');
  student = await logInAs('STUDENT', 'student@example.com', 'Sofia Marin');
  other = await logInAs('STUDENT', 'other@example.com', 'Tomas Novak');
  const category = await prisma.category.create({
    data: { name: 'Data', nameKey: 'data', topics: 'SQL' },
  });
  const course = await send('post', '/api/v1/courses', instructor, {
    ...courseBody(category.id),
    totalSeats: 2,
  });
  courseId = course.body.data.id;

  sessions = new Map();
  const byKey = new Map<string, Stripe.Checkout.Session>();
  const api = stripe.checkout.sessions;
  create = jest.spyOn(api, 'create').mockImplementation((async (
    params: Stripe.Checkout.SessionCreateParams,
    options: Stripe.RequestOptions
  ) => {
    const key = options.idempotencyKey as string;
    const id = `cs_${sessions.size + 1}`;
    const session = byKey.get(key) ?? {
      id,
      url: `https://checkout.stripe.com/${id}`,
      status: 'open',
      payment_status: 'unpaid',
      payment_intent: null,
      client_reference_id: params.client_reference_id,
    };
    byKey.set(key, session as Stripe.Checkout.Session);
    sessions.set(session.id, session as Stripe.Checkout.Session);
    return { ...session };
  }) as never);
  jest
    .spyOn(api, 'retrieve')
    .mockImplementation((async (id: string) => sessions.get(id)) as never);
  jest.spyOn(api, 'expire').mockImplementation((async (id: string) => {
    const session = sessions.get(id) as Stripe.Checkout.Session;
    if (session.status !== 'open') throw new Error('Not open');
    session.status = 'expired';
    return session;
  }) as never);
});

afterEach(() => jest.restoreAllMocks());

afterAll(async () => {
  await clearDatabase();
  await prisma.$disconnect();
});

describe('Permissions', () => {
  it('refuses guests and other roles', async () => {
    const id = await enrollId();
    const calls = (cookie: string) => [
      enroll(cookie),
      checkout(id, cookie),
      confirm(id, cookie),
      cancel(id, cookie),
      send('get', `${url}/mine`, cookie),
      send('get', `${url}/mine/summary`, cookie),
      send('get', '/api/v1/payments/mine', cookie),
      send('put', `/api/v1/courses/${courseId}/reviews/mine`, cookie),
      send('delete', '/api/v1/reviews/x', cookie),
    ];

    for (const res of await Promise.all(calls(''))) {
      expect(res.status).toBe(401);
    }
    for (const res of await Promise.all(calls(instructor))) {
      expect(res.status).toBe(403);
    }
  });

  it('hides an enrollment from other students', async () => {
    const id = await enrollId();

    expect((await send('get', `${url}/mine`, other)).body.data).toEqual([]);
    expect((await send('get', `${url}/mine/${id}`, other)).status).toBe(404);
    expect((await checkout(id, other)).status).toBe(404);
    expect((await confirm(id, other)).status).toBe(404);
    expect((await cancel(id, other)).status).toBe(404);
  });
});

describe('POST /enrollments', () => {
  it('takes a seat and starts as pending, without the meeting link', async () => {
    const res = await enroll();

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: 'pending',
      course: { id: courseId, seatsTaken: 1 },
      payment: { amount: 120, status: 'pending', transactionId: null },
      meetingLink: '',
      sessionLinks: {},
    });
    expect(res.text).not.toContain(courseLink);
    expect(await seatsLeft()).toBe(1);
  });

  it('returns the unpaid enrollment again, at the same price', async () => {
    const id = await enrollId();
    await prisma.course.update({
      where: { id: courseId },
      data: { price: 500 },
    });
    const again = await enroll();

    expect(again.status).toBe(200);
    expect(again.body.data).toMatchObject({ id, payment: { amount: 120 } });
    expect(await seatsLeft()).toBe(1);
  });

  it('enrolls a student once, even with requests at the same moment', async () => {
    const results = await Promise.all([enroll(), enroll(), enroll(), enroll()]);

    expect(await prisma.enrollment.count()).toBe(1);
    expect(await seatsLeft()).toBe(1);
    expect(results.filter(({ status }) => status === 201)).toHaveLength(1);
  });

  it('gives the last seat to only one of two students', async () => {
    await prisma.course.update({
      where: { id: courseId },
      data: { totalSeats: 1, seatsLeft: 1 },
    });
    const results = await Promise.all([enroll(student), enroll(other)]);

    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await seatsLeft()).toBe(0);
  });

  it('refuses a paid course, an unknown course and a blocked instructor', async () => {
    await enrollAndPay();
    expect((await enroll()).status).toBe(409);
    expect((await enroll(student, 'unknown')).status).toBe(404);
    expect((await send('post', url, student, {})).status).toBe(400);

    await prisma.user.updateMany({
      where: { role: 'INSTRUCTOR' },
      data: { isBlocked: true },
    });
    expect((await enroll(other)).status).toBe(404);
  });
});

describe('Payment', () => {
  it('sends the saved price to Stripe and returns the page', async () => {
    const id = await enrollId();
    const res = await checkout(id);

    expect(res.status).toBe(200);
    expect(res.body.data.url).toBe('https://checkout.stripe.com/cs_1');
    const [params] = create.mock.calls[0];
    expect(params.line_items[0].price_data).toMatchObject({
      currency: 'usd',
      unit_amount: 12000,
    });
    expect(params.success_url).toContain(`/payment/success?enrollment=${id}`);
    expect(params.cancel_url).toContain(`/payment/cancel?enrollment=${id}`);
  });

  it('uses an open page again, and makes a new one after it expires', async () => {
    const id = await enrollId();
    await Promise.all([checkout(id), checkout(id)]);
    await checkout(id);
    expect(sessions.size).toBe(1);

    (sessions.get('cs_1') as Stripe.Checkout.Session).status = 'expired';
    const res = await checkout(id);
    expect(res.body.data.url).toBe('https://checkout.stripe.com/cs_2');
  });

  it('stays pending until Stripe says it is paid', async () => {
    const id = await enrollId();
    expect((await confirm(id)).body.data.status).toBe('pending');
    await checkout(id);
    expect((await confirm(id)).body.data.status).toBe('pending');

    payOnStripe();
    const paid = await confirm(id);
    expect(paid.body.data).toMatchObject({
      status: 'paid',
      payment: { status: 'paid', transactionId: 'pi_cs_1' },
      meetingLink: courseLink,
    });
    expect((await confirm(id)).body.data.status).toBe('paid');
    expect((await checkout(id)).status).toBe(409);
  });

  it('confirms from the webhook, also when it arrives twice', async () => {
    const id = await enrollId();
    await checkout(id);
    const session = payOnStripe();

    expect((await sendWebhook(session)).status).toBe(200);
    expect((await sendWebhook(session)).status).toBe(200);
    const res = await send('get', `${url}/mine/${id}`);
    expect(res.body.data.status).toBe('paid');
  });

  it('refuses a webhook that Stripe did not sign', async () => {
    const id = await enrollId();
    await checkout(id);

    expect((await sendWebhook(payOnStripe(), 'whsec_wrong')).status).toBe(400);
    const unsigned = await request(app)
      .post('/api/v1/payments/webhook')
      .send({ type: 'checkout.session.completed' });
    expect(unsigned.status).toBe(400);
    const res = await send('get', `${url}/mine/${id}`);
    expect(res.body.data.status).toBe('pending');
  });

  it('hides the details of a Stripe error', async () => {
    create.mockRejectedValue(new Error('Invalid API Key provided'));
    const res = await checkout(await enrollId());

    expect(res.status).toBe(502);
    expect(res.text).not.toContain('API Key');
  });
});

describe('Enrollment emails', () => {
  const emailTo = (address: string) => {
    const emails = sendEmailMock.mock.calls
      .map(([email]) => email)
      .filter(({ to }) => to === address);
    expect(emails).toHaveLength(1);
    return emails[0];
  };

  it('sends nothing until the student paid', async () => {
    const id = await enrollId();
    await checkout(id);
    await confirm(id);

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('tells the student and the instructor, without private details', async () => {
    await enrollAndPay();
    expect(sendEmailMock).toHaveBeenCalledTimes(2);

    const toStudent = emailTo('student@example.com');
    expect(toStudent.subject).toBe('You are enrolled in React basics');
    const toInstructor = emailTo('INSTRUCTOR@example.com');
    expect(toInstructor.subject).toBe('New enrollment in React basics');

    for (const body of [toStudent.text, toStudent.html]) {
      for (const detail of [
        'Google Meet',
        '4 January 2100',
        'Monday and Wednesday, 7:00 PM UTC',
        '8 sessions, 90 minutes each',
        '$120',
        'pi_cs_1',
        `/dashboard/student/courses/${courseId}`,
      ]) {
        expect(body).toContain(detail);
      }
      expect(body).not.toContain(courseLink);
    }
    for (const body of [toInstructor.text, toInstructor.html]) {
      for (const detail of [
        'Sofia Marin',
        '1 of 2',
        '$120',
        `/dashboard/instructor/students?course=${courseId}`,
      ]) {
        expect(body).toContain(detail);
      }
      expect(body).not.toContain('student@example.com');
      expect(body).not.toContain(courseLink);
    }
  });

  it('sends them once when Stripe and the success page both confirm', async () => {
    const id = await enrollId();
    await checkout(id);
    const session = payOnStripe();
    await Promise.all([sendWebhook(session), sendWebhook(session)]);
    await confirm(id);

    expect(sendEmailMock).toHaveBeenCalledTimes(2);
  });

  it('keeps the payment and the other email when one email fails', async () => {
    sendEmailMock.mockRejectedValueOnce(new Error('SMTP is down'));
    const id = await enrollId();
    await checkout(id);
    payOnStripe();
    const res = await confirm(id);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('paid');
    expect(sendEmailMock).toHaveBeenCalledTimes(2);
  });

  it('shows HTML in names and titles as text', async () => {
    await prisma.user.updateMany({
      where: { email: 'student@example.com' },
      data: { name: '<img src=x>' },
    });
    await prisma.course.update({
      where: { id: courseId },
      data: { title: 'R&D <b>basics</b>' },
    });
    await enrollAndPay();

    for (const [{ html }] of sendEmailMock.mock.calls) {
      expect(html).not.toMatch(/<img|<b>/);
      expect(html).toContain('&lt;img src=x&gt;');
      expect(html).toContain('R&amp;D &lt;b&gt;basics&lt;/b&gt;');
    }
  });
});

describe('PATCH /enrollments/:id/cancel', () => {
  it('frees the seat once, closes the Stripe page and lets the student enroll again', async () => {
    const id = await enrollId();
    await checkout(id);
    const res = await cancel(id);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      status: 'cancelled',
      payment: { status: 'failed' },
    });
    expect(sessions.get('cs_1')?.status).toBe('expired');
    expect(await seatsLeft()).toBe(2);

    expect((await cancel(id)).status).toBe(409);
    expect(await seatsLeft()).toBe(2);
    expect((await checkout(id)).status).toBe(409);
    expect((await enroll()).status).toBe(201);
  });

  it('frees one seat when two requests come at the same moment', async () => {
    const id = await enrollId();
    const results = await Promise.all([cancel(id), cancel(id)]);

    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await seatsLeft()).toBe(2);
  });

  it('refuses when the student already paid, and saves the payment', async () => {
    const id = await enrollId();
    await checkout(id);
    payOnStripe();

    expect((await cancel(id)).status).toBe(409);
    const res = await send('get', `${url}/mine/${id}`);
    expect(res.body.data.status).toBe('paid');
    expect(await seatsLeft()).toBe(1);
  });
});

describe('Student pages', () => {
  it('lists enrollments and shows the links only while paid', async () => {
    const id = await enrollAndPay();
    const list = await send('get', `${url}/mine`);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ id, meetingLink: courseLink });

    const byCourse = `${url}/mine/course/${courseId}`;
    expect((await send('get', byCourse)).body.data.id).toBe(id);
    expect((await send('get', byCourse, other)).status).toBe(404);

    await prisma.enrollment.update({
      where: { id },
      data: { status: 'COMPLETED' },
    });
    expect((await send('get', byCourse)).text).not.toContain(courseLink);
  });

  it('counts only paid enrollments in the summary', async () => {
    const summary = async () =>
      (await send('get', `${url}/mine/summary`)).body.data;

    await enrollId();
    expect(await summary()).toEqual({
      enrolledCourses: 0,
      completedCourses: 0,
      totalSpent: 0,
    });

    await enrollAndPay();
    await prisma.enrollment.updateMany({ data: { status: 'COMPLETED' } });
    expect(await summary()).toEqual({
      enrolledCourses: 1,
      completedCourses: 1,
      totalSpent: 120,
    });
  });

  it('keeps a transaction after the course is deleted', async () => {
    await cancel(await enrollId());
    await enrollAndPay(other);
    const payments = () => send('get', '/api/v1/payments/mine?page=9');

    const before = await payments();
    expect(before.body.meta).toMatchObject({ page: 1, total: 1 });
    expect(before.body.data[0]).toMatchObject({
      amount: 120,
      status: 'failed',
      transactionId: null,
      course: { id: courseId, title: 'React basics' },
    });

    // The course can only be deleted once nobody has a seat.
    const path = `/api/v1/courses/${courseId}`;
    expect((await send('delete', path, instructor)).status).toBe(409);
    await prisma.enrollment.deleteMany({
      where: { student: { email: 'other@example.com' } },
    });
    await prisma.course.update({
      where: { id: courseId },
      data: { seatsLeft: 2 },
    });
    expect((await send('delete', path, instructor)).status).toBe(200);
    expect((await payments()).body.data[0].course).toBeNull();
  });
});

describe('Reviews', () => {
  const review = { rating: 4, comment: 'Clear plan and good pace.' };
  const reviewsUrl = () => `/api/v1/courses/${courseId}/reviews`;
  const save = (body: object = review, cookie = student) =>
    send('put', `${reviewsUrl()}/mine`, cookie, body);

  it('refuses students who did not pay', async () => {
    expect((await save()).status).toBe(403);
    await enrollId();
    expect((await save()).status).toBe(403);
  });

  it('keeps one review per student, shows it to everyone and deletes it', async () => {
    await enrollAndPay();
    expect((await save()).status).toBe(200);
    expect((await save({ ...review, rating: 5 })).status).toBe(200);

    const list = await request(app).get(reviewsUrl());
    expect(list.body.data).toEqual([
      {
        id: expect.any(String),
        courseId,
        rating: 5,
        comment: review.comment,
        createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        student: {
          id: expect.any(String),
          name: 'Sofia Marin',
          photoUrl: null,
        },
      },
    ]);

    const path = `/api/v1/reviews/${list.body.data[0].id}`;
    expect((await send('delete', path, other)).status).toBe(404);
    expect((await send('delete', path)).status).toBe(200);
    expect((await request(app).get(reviewsUrl())).body.data).toEqual([]);
  });

  it.each([
    ['a rating of 0', { rating: 0 }],
    ['a rating of 6', { rating: 6 }],
    ['half a rating', { rating: 4.5 }],
    ['a short comment', { comment: ' Good.      ' }],
    ['a long comment', { comment: 'a'.repeat(501) }],
  ])('refuses %s', async (_name, changes) => {
    expect((await save({ ...review, ...changes })).status).toBe(400);
  });

  it('returns 404 for an unknown course', async () => {
    const res = await request(app).get('/api/v1/courses/unknown/reviews');
    expect(res.status).toBe(404);
  });
});
