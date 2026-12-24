import dotenv from 'dotenv';

dotenv.config({ quiet: true });

interface EnvVariables {
  PORT: string;
  DATABASE_URL: string;
  NODE_ENV: 'development' | 'production' | 'test';
  FRONTEND_URL: string;
  BCRYPT_SALT_ROUNDS: number;
  ACCESS_TOKEN_JWT_SECRET: string;
  ACCESS_TOKEN_JWT_EXPIRATION: string;
  REFRESH_TOKEN_JWT_SECRET: string;
  REFRESH_TOKEN_JWT_EXPIRATION: string;
  FORGET_PASSWORD_TOKEN_JWT_SECRET: string;
  FORGET_PASSWORD_TOKEN_JWT_EXPIRATION: string;
  // Google login is off until both are set
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_CALLBACK_URL: string;
  // Password reset and enrollment emails are off until all of these are set
  SMTP_HOST?: string;
  SMTP_PORT: number;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  MAIL_FROM?: string;
  // Payments are off until the key is set. The webhook also needs its secret
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  // Photo uploads are off until all three are set
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
  RECAPTCHA_SECRET_KEY?: string;
  LOG_LEVEL?:
    'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
}

const loadEnvVariable = (): EnvVariables => {
  const requiredEnvVariables = [
    'PORT',
    'DATABASE_URL',
    'NODE_ENV',
    'FRONTEND_URL',
    'ACCESS_TOKEN_JWT_SECRET',
    'ACCESS_TOKEN_JWT_EXPIRATION',
    'REFRESH_TOKEN_JWT_SECRET',
    'REFRESH_TOKEN_JWT_EXPIRATION',
    'FORGET_PASSWORD_TOKEN_JWT_SECRET',
    'FORGET_PASSWORD_TOKEN_JWT_EXPIRATION',
  ];

  requiredEnvVariables.forEach((key) => {
    if (!process.env[key]) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  });

  // With a shared secret, one kind of token would also work as another kind.
  const jwtSecrets = new Set([
    process.env.ACCESS_TOKEN_JWT_SECRET,
    process.env.REFRESH_TOKEN_JWT_SECRET,
    process.env.FORGET_PASSWORD_TOKEN_JWT_SECRET,
  ]);
  if (jwtSecrets.size < 3) {
    throw new Error('The three *_JWT_SECRET variables must all be different');
  }

  let databaseUrl = process.env.DATABASE_URL as string;

  if (process.env.NODE_ENV === 'test') {
    if (!process.env.TEST_DB_URI) {
      throw new Error('Missing required environment variable: TEST_DB_URI');
    }
    databaseUrl = process.env.TEST_DB_URI;
  }

  return {
    PORT: process.env.PORT as string,
    DATABASE_URL: databaseUrl,
    NODE_ENV: process.env.NODE_ENV as EnvVariables['NODE_ENV'],
    FRONTEND_URL: process.env.FRONTEND_URL as string,
    BCRYPT_SALT_ROUNDS: Number(process.env.BCRYPT_SALT_ROUNDS) || 12,
    ACCESS_TOKEN_JWT_SECRET: process.env.ACCESS_TOKEN_JWT_SECRET as string,
    ACCESS_TOKEN_JWT_EXPIRATION: process.env
      .ACCESS_TOKEN_JWT_EXPIRATION as string,
    REFRESH_TOKEN_JWT_SECRET: process.env.REFRESH_TOKEN_JWT_SECRET as string,
    REFRESH_TOKEN_JWT_EXPIRATION: process.env
      .REFRESH_TOKEN_JWT_EXPIRATION as string,
    FORGET_PASSWORD_TOKEN_JWT_SECRET: process.env
      .FORGET_PASSWORD_TOKEN_JWT_SECRET as string,
    FORGET_PASSWORD_TOKEN_JWT_EXPIRATION: process.env
      .FORGET_PASSWORD_TOKEN_JWT_EXPIRATION as string,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    GOOGLE_CALLBACK_URL: process.env.GOOGLE_CALLBACK_URL as string,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
    MAIL_FROM: process.env.MAIL_FROM,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
    LOG_LEVEL: process.env.LOG_LEVEL as EnvVariables['LOG_LEVEL'],
    RECAPTCHA_SECRET_KEY: process.env.RECAPTCHA_SECRET_KEY,
  };
};

const envVariables = loadEnvVariable();
export default envVariables;
