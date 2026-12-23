import type { Request, Response } from 'express';
import StatusCodes from 'http-status-codes';
import { catchAsync } from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { EnrollmentService } from './enrollment.service';

/** checkAuth runs first and always sets req.user. */
const student = (req: Request) => req.user as Express.User;

const getAllMine = catchAsync(async (req: Request, res: Response) => {
  const data = await EnrollmentService.getAllMine(student(req).id);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Enrollments retrieved successfully',
    data,
  });
});

const getSummary = catchAsync(async (req: Request, res: Response) => {
  const data = await EnrollmentService.getSummary(student(req).id);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Summary retrieved successfully',
    data,
  });
});

const getMineByCourse = catchAsync(async (req: Request, res: Response) => {
  const data = await EnrollmentService.getMineByCourse(
    req.params.courseId as string,
    student(req).id
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Enrollment retrieved successfully',
    data,
  });
});

const getOneMine = catchAsync(async (req: Request, res: Response) => {
  const data = await EnrollmentService.getOneMine(
    req.params.id as string,
    student(req).id
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Enrollment retrieved successfully',
    data,
  });
});

const create = catchAsync(async (req: Request, res: Response) => {
  const { enrollment, isNew } = await EnrollmentService.create(
    req.body.courseId,
    student(req).id
  );

  sendResponse(res, {
    success: true,
    statusCode: isNew ? StatusCodes.CREATED : StatusCodes.OK,
    message: isNew
      ? 'Enrollment created successfully'
      : 'You already have an unpaid enrollment in this course',
    data: enrollment,
  });
});

const checkout = catchAsync(async (req: Request, res: Response) => {
  const data = await EnrollmentService.checkout(
    req.params.id as string,
    student(req)
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Checkout started successfully',
    data,
  });
});

const confirmPayment = catchAsync(async (req: Request, res: Response) => {
  const data = await EnrollmentService.confirmPayment(
    req.params.id as string,
    student(req).id
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Payment status retrieved successfully',
    data,
  });
});

const cancel = catchAsync(async (req: Request, res: Response) => {
  const data = await EnrollmentService.cancel(
    req.params.id as string,
    student(req).id
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Enrollment cancelled successfully',
    data,
  });
});

export const EnrollmentController = {
  getAllMine,
  getSummary,
  getMineByCourse,
  getOneMine,
  create,
  checkout,
  confirmPayment,
  cancel,
};
