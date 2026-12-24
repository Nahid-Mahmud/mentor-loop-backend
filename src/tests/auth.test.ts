import type { UserRole } from '@prisma/client';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../app';
import envVariables from '../config/env';
import { sendPasswordResetEmail } from '../config/mailer';
import passport from '../config/passport';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/hashPassword';

jest.mock('../config/mailer', () => ({
  isMailerConfigured: true,
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
}));

const api = '/api/v1';
const email = 'sofia@example.com';
const password = 'password123';

const createUser = async (
  options: { isBlocked?: boolean; role?: UserRole; verified?: boolean } = {}
) =>
  prisma.user.create({
    data: {
      name: 'Sofia Marin',
      role: options.role ?? 'STUDENT',
      isBlocked: options.isBlocked ?? false,
      email,
      password: await hashPassword(password),
      emailVerifiedAt: options.verified ? new Date() : null,
    },
  });

const logIn = (body: object = { email, password }) =>
  request(app).post(`${api}/auth/login`).send(body);

/** Reads cookies from a response, such as { access_token: "abc" }. */
const getCookies = (res: request.Response): Record<string, string> => {
  const headers = (res.headers['set-cookie'] ?? []) as unknown as string[];
  return Object.fromEntries(
    headers.map((header) => {
      const pair = header.split(';')[0];
      const index = pair.indexOf('=');
      return [
        pair.slice(0, index),
        decodeURIComponent(pair.slice(index + 1)),
      ] as const;
    })
  );
};

const getMe = (accessToken: string) =>
  request(app)
    .get(`${api}/users/me`)
    .set('Cookie', `access_token=${accessToken}`);

beforeEach(async () => {
  jest.mocked(sendPasswordResetEmail).mockClear();
  await prisma.user.deleteMany();
});

afterAll(async () => {
  await prisma.user.deleteMany();
  await prisma.$disconnect();
});

describe('captcha', () => {
  beforeEach(() => {
    envVariables.RECAPTCHA_SECRET_KEY = 'test-secret';
  });
  afterEach(() => {
    envVariables.RECAPTCHA_SECRET_KEY = '';
  });

  it.each(['register', 'login', 'forgot-password'])(
    'rejects /auth/%s without a captcha token',
    async (route) => {
      const res = await request(app)
        .post(`${api}/auth/${route}`)
        .send({ email, password });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Complete the captcha.');
    }
  );
});

describe('POST /auth/register', () => {
  const body = {
    name: 'Sofia Marin',
    email,
    password,
    confirmPassword: password,
    role: 'instructor',
  };
  const register = (changes: object = {}) =>
    request(app)
      .post(`${api}/auth/register`)
      .send({ ...body, ...changes });

  it('creates a user without logging in', async () => {
    const res = await register({ email: ' Sofia@Example.com ' });

    expect(res.status).toBe(201);
    expect(res.body.data.user).toEqual({
      id: expect.any(String),
      name: 'Sofia Marin',
      email,
      photoUrl: null,
      role: 'instructor',
      isBlocked: false,
      joinedAt: new Date().toISOString().slice(0, 10),
    });
    expect(res.headers['set-cookie']).toBeUndefined();

    const user = await prisma.user.findUnique({ where: { email } });
    expect(user?.password).toMatch(/^\$2/);
  });

  it('refuses an email that is in use, in any letter case', async () => {
    await createUser();
    const res = await register({ email: 'SOFIA@example.com' });
    expect(res.status).toBe(409);
  });

  it.each([
    ['the admin role', { role: 'admin' }],
    ['a short password', { password: 'short', confirmPassword: 'short' }],
    ['passwords that differ', { confirmPassword: 'different123' }],
    ['an invalid email', { email: 'sofia' }],
  ])('refuses %s', async (_name, changes) => {
    const res = await register(changes);
    expect(res.status).toBe(400);
    expect(await prisma.user.count()).toBe(0);
  });
});

describe('POST /auth/login', () => {
  it('sets httpOnly cookies and keeps secrets out of the body', async () => {
    await createUser();
    const res = await logIn({ email: 'SOFIA@example.com', password });

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ email, role: 'student' });

    const cookies = getCookies(res);
    expect(cookies.access_token).toBeTruthy();
    expect(cookies.refresh_token).toBeTruthy();
    for (const header of res.headers['set-cookie']) {
      expect(header).toContain('HttpOnly');
      expect(header).toContain('SameSite=Lax');
    }
    expect(res.text).not.toContain(cookies.access_token);
    expect(res.text).not.toContain('password');
  });

  it('gives the same reply for a wrong password and an unknown email', async () => {
    await createUser();
    const wrong = await logIn({ email, password: 'wrong-password' });
    const unknown = await logIn({ email: 'nobody@example.com', password });

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it('tells a blocked user only after the correct password', async () => {
    await createUser({ isBlocked: true });
    expect((await logIn()).status).toBe(403);
    expect((await logIn({ email, password: 'wrong' })).status).toBe(401);
  });

  it('stops after 10 failed attempts for one email', async () => {
    const attempt = () =>
      logIn({ email: 'limit@example.com', password: 'wrong' }).set(
        'x-test-rate-limit',
        '1'
      );
    for (let i = 0; i < 10; i++) expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(429);

    const other = await logIn().set('x-test-rate-limit', '1');
    expect(other.status).toBe(401);
  });
});

describe('POST /auth/refresh-token', () => {
  const refresh = (token: string) =>
    request(app)
      .post(`${api}/auth/refresh-token`)
      .set('Cookie', `refresh_token=${token}`);

  it('sets new cookies that work', async () => {
    await createUser();
    const res = await refresh(getCookies(await logIn()).refresh_token);

    expect(res.status).toBe(200);
    expect((await getMe(getCookies(res).access_token)).status).toBe(200);
  });

  it('refuses a missing token and an access token', async () => {
    await createUser();
    const { access_token } = getCookies(await logIn());

    expect((await request(app).post(`${api}/auth/refresh-token`)).status).toBe(
      401
    );
    expect((await refresh(access_token)).status).toBe(401);
  });

  it('refuses a blocked user', async () => {
    const user = await createUser();
    const { refresh_token } = getCookies(await logIn());
    await prisma.user.update({
      where: { id: user.id },
      data: { isBlocked: true },
    });
    expect((await refresh(refresh_token)).status).toBe(403);
  });
});

describe('POST /auth/logout', () => {
  it('clears both cookies without needing a login', async () => {
    const res = await request(app).post(`${api}/auth/logout`);
    expect(res.status).toBe(200);
    expect(getCookies(res)).toEqual({ access_token: '', refresh_token: '' });
  });
});

describe('Google login', () => {
  // Replaces the two calls to Google. Everything else runs for real.
  interface GoogleStrategyInternals {
    _oauth2: { getOAuthAccessToken: (...args: unknown[]) => void };
    userProfile: (...args: unknown[]) => void;
  }
  type Callback = (...args: unknown[]) => void;

  const mockGoogle = (verified = true) => {
    const strategy = (
      passport as unknown as {
        _strategy: (name: string) => GoogleStrategyInternals;
      }
    )._strategy('google');

    jest
      .spyOn(strategy._oauth2, 'getOAuthAccessToken')
      .mockImplementation((_code, _params, done) =>
        (done as Callback)(null, 'google-token', undefined, {})
      );
    jest.spyOn(strategy, 'userProfile').mockImplementation((_token, done) =>
      (done as Callback)(null, {
        id: 'google-1',
        displayName: 'Sofia Google',
        emails: [{ value: 'Sofia@example.com', verified }],
      })
    );
  };

  const start = (query = '') =>
    request(app).get(`${api}/auth/google${query}`).redirects(0);

  const finish = async (query = '') => {
    const { oauth_state } = getCookies(await start(query));
    return request(app)
      .get(`${api}/auth/google/callback`)
      .query({ code: 'abc', state: oauth_state })
      .set('Cookie', `oauth_state=${oauth_state}`);
  };

  const frontend = (path: string) =>
    new URL(path, process.env.FRONTEND_URL).toString();

  afterEach(() => jest.restoreAllMocks());

  it('sends the user to Google with a state that matches the cookie', async () => {
    const res = await start();
    const url = new URL(res.headers.location);

    expect(res.status).toBe(302);
    expect(url.hostname).toBe('accounts.google.com');
    expect(url.searchParams.get('state')).toBe(getCookies(res).oauth_state);
  });

  it('refuses the admin role', async () => {
    expect((await start('?role=admin')).status).toBe(400);
  });

  it('creates a user with the chosen role and puts no token in the URL', async () => {
    mockGoogle();
    const res = await finish('?role=instructor');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(frontend('/dashboard'));

    const me = await getMe(getCookies(res).access_token);
    expect(me.body.data).toMatchObject({
      email,
      name: 'Sofia Google',
      role: 'instructor',
    });
  });

  it('uses the same user on the next login and keeps the role', async () => {
    mockGoogle();
    await finish('?role=instructor');
    const res = await finish('?role=student');

    const me = await getMe(getCookies(res).access_token);
    expect(me.body.data.role).toBe('instructor');
    expect(await prisma.user.count()).toBe(1);
  });

  it('removes the password and sessions of an unverified account when linking', async () => {
    const user = await createUser();
    const { access_token } = getCookies(await logIn());
    mockGoogle();
    const res = await finish();

    const me = await getMe(getCookies(res).access_token);
    expect(me.body.data.id).toBe(user.id);
    expect((await getMe(access_token)).status).toBe(401);
    expect((await logIn()).status).toBe(401);
  });

  it('keeps the password of a verified account when linking', async () => {
    await createUser({ verified: true });
    mockGoogle();
    await finish();

    expect(await prisma.account.count()).toBe(1);
    expect((await logIn()).status).toBe(200);
  });

  it('refuses an email that Google has not verified', async () => {
    mockGoogle(false);
    const res = await finish();
    expect(res.headers.location).toBe(frontend('/login?error=google_failed'));
    expect(await prisma.user.count()).toBe(0);
  });

  it('refuses a blocked user', async () => {
    await createUser({ isBlocked: true });
    mockGoogle();
    const res = await finish();
    expect(res.headers.location).toBe(frontend('/login?error=blocked'));
    expect(getCookies(res).access_token).toBeUndefined();
  });

  it('refuses a state that is missing or does not match', async () => {
    mockGoogle();
    const callback = () =>
      request(app)
        .get(`${api}/auth/google/callback`)
        .query({ code: 'abc', state: 'one.student' });

    for (const res of [
      await callback(),
      await callback().set('Cookie', 'oauth_state=two.student'),
    ]) {
      expect(res.headers.location).toBe(frontend('/login?error=google_failed'));
    }
    expect(await prisma.user.count()).toBe(0);
  });

  it('reports a login that the user cancelled', async () => {
    const res = await request(app)
      .get(`${api}/auth/google/callback`)
      .query({ error: 'access_denied', state: 'one.student' })
      .set('Cookie', 'oauth_state=one.student');
    expect(res.headers.location).toBe(frontend('/login?error=cancelled'));
  });
});

describe('Password reset', () => {
  const forgot = (address: string) =>
    request(app).post(`${api}/auth/forgot-password`).send({ email: address });

  const reset = (token: string, newPassword = 'new-password123') =>
    request(app).post(`${api}/auth/reset-password`).send({
      token,
      password: newPassword,
      confirmPassword: newPassword,
    });

  const getEmailedToken = () => {
    const [to, url] = jest.mocked(sendPasswordResetEmail).mock.lastCall ?? [];
    expect(to).toBe(email);
    return new URL(url as string).searchParams.get('token') as string;
  };

  it('gives the same reply for a known and an unknown email', async () => {
    await createUser();
    const known = await forgot(email);
    const unknown = await forgot('nobody@example.com');

    expect(known.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(sendPasswordResetEmail).toHaveBeenCalledTimes(1);
  });

  it('changes the password, ends old sessions and works once', async () => {
    await createUser();
    const { access_token, refresh_token } = getCookies(await logIn());
    await forgot(email);
    const token = getEmailedToken();

    expect(await prisma.authToken.count({ where: { tokenHash: token } })).toBe(
      0
    );
    expect((await reset(token)).status).toBe(200);
    expect((await getMe(access_token)).status).toBe(401);
    const refreshed = await request(app)
      .post(`${api}/auth/refresh-token`)
      .set('Cookie', `refresh_token=${refresh_token}`);
    expect(refreshed.status).toBe(401);

    expect((await logIn()).status).toBe(401);
    expect((await logIn({ email, password: 'new-password123' })).status).toBe(
      200
    );
    expect((await reset(token, 'another-password')).status).toBe(400);
  });

  it('refuses an expired, replaced or unknown token', async () => {
    await createUser();
    await forgot(email);
    const replaced = getEmailedToken();
    await forgot(email);
    const expired = getEmailedToken();
    await prisma.authToken.updateMany({ data: { expiresAt: new Date(0) } });

    for (const token of [replaced, expired, 'unknown']) {
      expect((await reset(token)).status).toBe(400);
    }
    expect((await logIn()).status).toBe(200);
  });
});

describe('Tokens', () => {
  it('keeps each cookie as long as its token', async () => {
    await createUser();
    const res = await logIn();
    const days = [...res.headers['set-cookie']].map((header) => {
      const expires = /Expires=([^;]+)/.exec(header)?.[1] as string;
      return Math.round((Date.parse(expires) - Date.now()) / 86_400_000);
    });
    expect(days).toEqual([10, 30]);
  });

  it('refuses a token signed with another secret', async () => {
    const user = await createUser();
    const forged = jwt.sign({ id: user.id, tokenVersion: 0 }, 'other-secret');
    expect((await getMe(forged)).status).toBe(401);
  });
});
