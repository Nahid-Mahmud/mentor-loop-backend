import type { Request, Response } from 'express';
import StatusCodes from 'http-status-codes';
import { catchAsync } from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { ReviewService } from './review.service';

/** checkAuth runs first and always sets req.user. */
const userId = (req: Request) => (req.user as Express.User).id;

const getAll = catchAsync(async (req: Request, res: Response) => {
  const data = await ReviewService.getAll(req.params.id as string);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Reviews retrieved successfully',
    data,
  });
});

const save = catchAsync(async (req: Request, res: Response) => {
  const data = await ReviewService.save(
    req.params.id as string,
    req.body,
    userId(req)
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Review saved successfully',
    data,
  });
});

const remove = catchAsync(async (req: Request, res: Response) => {
  await ReviewService.remove(req.params.id as string, userId(req));

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Review deleted successfully',
    data: null,
  });
});

export const ReviewController = { getAll, save, remove };
