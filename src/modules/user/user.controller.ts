import type { Request, Response } from 'express';
import StatusCodes from 'http-status-codes';
import { catchAsync } from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { toPublicUser } from './user.service';

const getMe = catchAsync(async (req: Request, res: Response) => {
  // checkAuth runs first and always sets req.user
  const data = toPublicUser(req.user as Express.User);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'User retrieved successfully',
    data,
  });
});

export const UserController = { getMe };
