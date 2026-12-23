import type { Request, Response } from 'express';
import StatusCodes from 'http-status-codes';
import { catchAsync } from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { PaymentService } from './payment.service';
import type { PaymentQuery } from './payment.validation';

const getAllMine = catchAsync(async (req: Request, res: Response) => {
  const { payments, meta } = await PaymentService.getAllMine(
    // checkAuth runs first and always sets req.user
    (req.user as Express.User).id,
    // validateRequest already replaced the query with the parsed values
    req.query as unknown as PaymentQuery
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Payments retrieved successfully',
    data: payments,
    meta,
  });
});

const getAll = catchAsync(async (req: Request, res: Response) => {
  const { payments, meta } = await PaymentService.getAll(
    req.query as unknown as PaymentQuery
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Payments retrieved successfully',
    data: payments,
    meta,
  });
});

const webhook = catchAsync(async (req: Request, res: Response) => {
  await PaymentService.handleWebhook(
    req.body,
    req.headers['stripe-signature'] as string
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Webhook received',
    data: null,
  });
});

export const PaymentController = { getAllMine, getAll, webhook };
