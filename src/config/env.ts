import dotenv from 'dotenv';

dotenv.config({ quiet: true });

interface EnvVariables {
  PORT: string;
  DATABASE_URL: string;
  NODE_ENV: 'development' | 'production' | 'test';
  FRONTEND_URL: string;
  LOG_LEVEL?:
    'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
}

const loadEnvVariable = (): EnvVariables => {
  const requiredEnvVariables = [
    'PORT',
    'DATABASE_URL',
    'NODE_ENV',
    'FRONTEND_URL',
  ];

  requiredEnvVariables.forEach((key) => {
    if (!process.env[key]) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  });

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
    LOG_LEVEL: process.env.LOG_LEVEL as EnvVariables['LOG_LEVEL'],
  };
};

const envVariables = loadEnvVariable();
export default envVariables;
