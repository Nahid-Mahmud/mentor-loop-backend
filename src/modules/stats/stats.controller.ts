import type { Request, Response } from 'express';
import StatusCodes from 'http-status-codes';
import { catchAsync } from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { StatsService } from './stats.service';

const getForAdmin = catchAsync(async (_req: Request, res: Response) => {
  const data = await StatsService.getForAdmin();

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Statistics retrieved successfully',
    data,
  });
});

const getForInstructor = catchAsync(async (req: Request, res: Response) => {
  // checkAuth runs first and always sets req.user
  const { id } = req.user as Express.User;
  const data = await StatsService.getForInstructor(id);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Statistics retrieved successfully',
    data,
  });
});

export const StatsController = { getForAdmin, getForInstructor };
