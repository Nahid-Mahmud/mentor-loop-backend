import StatusCodes from 'http-status-codes';
import Stripe from 'stripe';
import { AppError } from '../errors/AppError';
import envVariables from './env';
import { logger } from './logger';

export const stripe = envVariables.STRIPE_SECRET_KEY
  ? new Stripe(envVariables.STRIPE_SECRET_KEY)
  : null;

/** Sends a request to Stripe. Replaces its errors, which are not meant for students. */
export const callStripe = async <T>(
  request: (stripe: Stripe) => Promise<T>
): Promise<T> => {
  if (!stripe) {
    throw new AppError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'Payments are not available right now.'
    );
  }

  try {
    return await request(stripe);
  } catch (error) {
    logger.error({ err: error }, 'A request to Stripe failed.');
    throw new AppError(
      StatusCodes.BAD_GATEWAY,
      'The payment service did not respond as expected. Try again.'
    );
  }
};
