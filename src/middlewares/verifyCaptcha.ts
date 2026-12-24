import type { NextFunction, Request, Response } from 'express';
import StatusCodes from 'http-status-codes';

import { AppError } from '../errors/AppError';
import { catchAsync } from '../utils/catchAsync';
import { isRecaptchaConfigured, verifyRecaptcha } from '../config/recapcha';

/**
 * Checks req.body.captchaToken with Google, then removes it from the body.
 * Runs before validateRequest. Does nothing until RECAPTCHA_SECRET_KEY is set.
 */
export const verifyCaptcha = catchAsync(
  async (req: Request, _res: Response, next: NextFunction) => {
    if (!isRecaptchaConfigured()) {
      next();
      return;
    }

    const token: unknown = req.body?.captchaToken;
    if (typeof token !== 'string' || !token) {
      throw new AppError(StatusCodes.BAD_REQUEST, 'Complete the captcha.');
    }
    if (!(await verifyRecaptcha(token, req.ip))) {
      throw new AppError(
        StatusCodes.BAD_REQUEST,
        'The captcha check failed. Try again.'
      );
    }

    delete req.body.captchaToken;
    next();
  }
);
