import type { Request, Response } from 'express';
import StatusCodes from 'http-status-codes';
import { catchAsync } from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { toPublicUser } from './user.service';

const getMe = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'User retrieved successfully',
    // checkAuth runs first and always sets req.user
    data: toPublicUser(req.user as Express.User),
  });
});

export const UserController = { getMe };
