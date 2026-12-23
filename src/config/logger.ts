import pino, { type Logger, type LoggerOptions } from 'pino';
import envVariables from './env';

const isTest =
  process.env.NODE_ENV === 'test' || envVariables.NODE_ENV === 'test';
const isDev = envVariables.NODE_ENV === 'development';

const defaultLogLevel = isTest ? 'silent' : isDev ? 'debug' : 'info';
const logLevel = isTest
  ? (process.env.TEST_LOG_LEVEL as string) || 'silent'
  : envVariables.LOG_LEVEL || defaultLogLevel;

const pinoOptions: LoggerOptions = {
  level: logLevel,
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level: (label: string) => ({ level: label }),
  },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-access-token"]',
      'req.headers["access_token"]',
      'req.headers["refresh_token"]',
      'res.headers["set-cookie"]',
      'password',
      '*.password',
      'confirmPassword',
      '*.confirmPassword',
      'currentPassword',
      '*.currentPassword',
      'newPassword',
      '*.newPassword',
      'token',
      '*.token',
      'accessToken',
      '*.accessToken',
      'refreshToken',
      '*.refreshToken',
      'secret',
      '*.secret',
      'creditCard',
      '*.creditCard',
      'cvv',
      '*.cvv',
    ],
    censor: '[REDACTED]',
  },
  serializers: {
    err: pino.stdSerializers.err,
  },
  ...(isDev && {
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:yyyy-mm-dd HH:MM:ss.l',
        ignore: 'pid,hostname',
      },
    },
  }),
};

export { pinoOptions };
export const logger: Logger = pino(pinoOptions);
export default logger;
