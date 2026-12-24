import dotenv from 'dotenv';

dotenv.config({ quiet: true });

if (process.env.NODE_ENV !== 'test') {
  throw new Error(
    'Refusing to run tests: NODE_ENV is not "test". Run tests via `npm run test` / `npm test` (which sets NODE_ENV=test) — never `jest` directly — otherwise tests run against your real DATABASE_URL.'
  );
}

if (!process.env.TEST_DB_URI) {
  throw new Error(
    'Refusing to run tests: TEST_DB_URI is not set. Add a TEST_DB_URI to your .env pointing at a dedicated test database.'
  );
}

if (process.env.TEST_DB_URI === process.env.DATABASE_URL) {
  throw new Error(
    'Refusing to run tests: TEST_DB_URI is identical to DATABASE_URL. Point TEST_DB_URI at a separate database so tests cannot wipe real data.'
  );
}

// Fixed values, so tests never use real Google, email, Stripe or Cloudinary credentials.
process.env.ACCESS_TOKEN_JWT_SECRET = 'test-access-secret';
process.env.REFRESH_TOKEN_JWT_SECRET = 'test-refresh-secret';
process.env.FORGET_PASSWORD_TOKEN_JWT_SECRET = 'test-reset-secret';
process.env.ACCESS_TOKEN_JWT_EXPIRATION = '10d';
process.env.REFRESH_TOKEN_JWT_EXPIRATION = '30d';
process.env.FORGET_PASSWORD_TOKEN_JWT_EXPIRATION = '10m';
process.env.BCRYPT_SALT_ROUNDS = '4';
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
// Empty, so the mailer is off unless a test mocks it.
process.env.SMTP_HOST = '';
// Empty, so logins in tests need no captcha.
process.env.RECAPTCHA_SECRET_KEY = '';
process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_fake';
process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
process.env.CLOUDINARY_API_KEY = 'test-key';
process.env.CLOUDINARY_API_SECRET = 'test-secret';
