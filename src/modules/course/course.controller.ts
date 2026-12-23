import type { Request, Response } from 'express';
import StatusCodes from 'http-status-codes';
import { catchAsync } from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { CourseService } from './course.service';
import type { CourseQuery } from './course.validation';

/** checkAuth runs first and always sets req.user. */
const userId = (req: Request) => (req.user as Express.User).id;

const getAll = catchAsync(async (req: Request, res: Response) => {
  // validateRequest already replaced the query with the parsed values
  const { courses, meta } = await CourseService.getAll(
    req.query as unknown as CourseQuery
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Courses retrieved successfully',
    data: courses,
    meta,
  });
});

const getOne = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Course retrieved successfully',
    data: await CourseService.getOne(req.params.id as string),
  });
});

const getAllMine = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Courses retrieved successfully',
    data: await CourseService.getAllMine(userId(req)),
  });
});

const getOneMine = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Course retrieved successfully',
    data: await CourseService.getOneMine(req.params.id as string, userId(req)),
  });
});

const create = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.CREATED,
    message: 'Course created successfully',
    data: await CourseService.create(req.body, userId(req)),
  });
});

const update = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Course updated successfully',
    data: await CourseService.update(
      req.params.id as string,
      req.body,
      userId(req)
    ),
  });
});

const updateMeetingLink = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Meeting link updated successfully',
    data: await CourseService.updateMeetingLink(
      req.params.id as string,
      req.body,
      userId(req)
    ),
  });
});

const remove = catchAsync(async (req: Request, res: Response) => {
  await CourseService.remove(req.params.id as string, userId(req));

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Course deleted successfully',
    data: null,
  });
});

export const CourseController = {
  getAll,
  getOne,
  getAllMine,
  getOneMine,
  create,
  update,
  updateMeetingLink,
  remove,
};
