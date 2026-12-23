import type { Request, Response } from 'express';
import StatusCodes from 'http-status-codes';
import { catchAsync } from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { InstructorService } from './instructor.service';

/** checkAuth runs first and always sets req.user. */
const userId = (req: Request) => (req.user as Express.User).id;

const getAll = catchAsync(async (_req: Request, res: Response) => {
  const data = await InstructorService.getAll();

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Instructors retrieved successfully',
    data,
  });
});

const getMe = catchAsync(async (req: Request, res: Response) => {
  const data = await InstructorService.getMe(userId(req));

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Profile retrieved successfully',
    data,
  });
});

const updateMe = catchAsync(async (req: Request, res: Response) => {
  const data = await InstructorService.updateMe(userId(req), req.body);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Profile updated successfully',
    data,
  });
});

export const InstructorController = { getAll, getMe, updateMe };
