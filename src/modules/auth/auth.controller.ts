import type { CookieOptions, Request, Response } from 'express';
import StatusCodes from 'http-status-codes';
import envVariables from '../../config/env';
import { AppError } from '../../errors/AppError';
import { catchAsync } from '../../utils/catchAsync';
import { createTokens, getTokenExpiry } from '../../utils/jwt';
import sendResponse from '../../utils/sendResponse';
import { toPublicUser } from '../user/user.service';
import { AuthService } from './auth.service';

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: envVariables.NODE_ENV === 'production',
  sameSite: 'none',
  path: '/',
};

/** Tokens go only into httpOnly cookies, so scripts in the browser cannot read them. */
const setAuthCookies = (res: Response, user: Express.User) => {
  const { accessToken, refreshToken } = createTokens(user);
  // Each cookie ends at the same time as the token in it.
  res.cookie('access_token', accessToken, {
    ...cookieOptions,
    expires: getTokenExpiry(accessToken),
  });
  res.cookie('refresh_token', refreshToken, {
    ...cookieOptions,
    expires: getTokenExpiry(refreshToken),
  });
};

const register = catchAsync(async (req: Request, res: Response) => {
  const user = await AuthService.register(req.body);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.CREATED,
    message: 'Account created. You can log in now.',
    data: { user: toPublicUser(user) },
  });
});

const login = catchAsync(async (req: Request, res: Response) => {
  // authenticateLocal runs first and always sets req.user
  const user = req.user as Express.User;
  setAuthCookies(res, user);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Logged in successfully',
    data: { user: toPublicUser(user) },
  });
});

const googleCallback = catchAsync(async (req: Request, res: Response) => {
  // authenticateGoogle runs first and always sets req.user
  setAuthCookies(res, req.user as Express.User);
  res.redirect(new URL('/dashboard', envVariables.FRONTEND_URL).toString());
});

const refreshToken = catchAsync(async (req: Request, res: Response) => {
  const token = req.cookies?.refresh_token;
  if (!token) {
    throw new AppError(StatusCodes.UNAUTHORIZED, 'Log in to continue.');
  }

  const user = await AuthService.refresh(token);
  setAuthCookies(res, user);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Session refreshed successfully',
    data: { user: toPublicUser(user) },
  });
});

const logout = catchAsync(async (_req: Request, res: Response) => {
  res.clearCookie('access_token', cookieOptions);
  res.clearCookie('refresh_token', cookieOptions);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Logged out successfully',
    data: null,
  });
});

const forgotPassword = catchAsync(async (req: Request, res: Response) => {
  await AuthService.forgotPassword(req.body.email);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'If an account uses this email, we sent a reset link.',
    data: null,
  });
});

const resetPassword = catchAsync(async (req: Request, res: Response) => {
  await AuthService.resetPassword(req.body.token, req.body.password);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Password changed. Log in with your new password.',
    data: null,
  });
});

export const AuthController = {
  register,
  login,
  googleCallback,
  refreshToken,
  logout,
  forgotPassword,
  resetPassword,
};
