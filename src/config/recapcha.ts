import StatusCodes from 'http-status-codes';
import { AppError } from '../errors/AppError';
import envVariables from './env';

const verifyUrl = 'https://www.google.com/recaptcha/api/siteverify';

/** A function, so tests can turn the check on and off. */
export const isRecaptchaConfigured = () =>
  Boolean(envVariables.RECAPTCHA_SECRET_KEY);

/** Asks Google if the token from the reCAPTCHA v2 checkbox is valid. Each token works once. */
export const verifyRecaptcha = async (
  token: string,
  ip?: string
): Promise<boolean> => {
  const body = new URLSearchParams({
    secret: envVariables.RECAPTCHA_SECRET_KEY ?? '',
    response: token,
  });
  if (ip) body.set('remoteip', ip);

  let response: Response;
  try {
    response = await fetch(verifyUrl, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw new AppError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'The captcha cannot be checked right now. Try again.'
    );
  }
  if (!response.ok) {
    throw new AppError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'The captcha cannot be checked right now. Try again.'
    );
  }

  const result = (await response.json()) as { success?: boolean };
  return result.success === true;
};
