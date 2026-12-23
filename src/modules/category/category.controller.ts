import type { Request, Response } from 'express';
import StatusCodes from 'http-status-codes';
import { catchAsync } from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { CategoryService } from './category.service';

const getAll = catchAsync(async (_req: Request, res: Response) => {
  const data = await CategoryService.getAll();

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Categories retrieved successfully',
    data,
  });
});

const create = catchAsync(async (req: Request, res: Response) => {
  const data = await CategoryService.create(req.body);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.CREATED,
    message: 'Category created successfully',
    data,
  });
});

const update = catchAsync(async (req: Request, res: Response) => {
  const data = await CategoryService.update(req.params.id as string, req.body);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Category updated successfully',
    data,
  });
});

const remove = catchAsync(async (req: Request, res: Response) => {
  await CategoryService.remove(req.params.id as string);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Category deleted successfully',
    data: null,
  });
});

export const CategoryController = { getAll, create, update, remove };
