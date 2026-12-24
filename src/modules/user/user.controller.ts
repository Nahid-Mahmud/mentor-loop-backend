import type { Request, Response } from 'express';
import StatusCodes from 'http-status-codes';
import { catchAsync } from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { toPublicUser, UserService } from './user.service';
import type { UserQuery } from './user.validation';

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

const updateMe = catchAsync(async (req: Request, res: Response) => {
  const data = await UserService.updateMe(
    (req.user as Express.User).id,
    req.body,
    req.file
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Profile updated successfully',
    data,
  });
});

const getAll = catchAsync(async (req: Request, res: Response) => {
  const { users, meta } = await UserService.getAll(
    // validateRequest already replaced the query with the parsed values
    req.query as unknown as UserQuery
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Users retrieved successfully',
    data: users,
    meta,
  });
});

const changeRole = catchAsync(async (req: Request, res: Response) => {
  const data = await UserService.updateOther(
    req.params.id as string,
    { role: req.body.role },
    (req.user as Express.User).id
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Role changed successfully',
    data,
  });
});

const setBlocked = catchAsync(async (req: Request, res: Response) => {
  const data = await UserService.updateOther(
    req.params.id as string,
    { isBlocked: req.body.isBlocked },
    (req.user as Express.User).id
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: data.isBlocked
      ? 'User blocked successfully'
      : 'User unblocked successfully',
    data,
  });
});

export const UserController = {
  getMe,
  updateMe,
  getAll,
  changeRole,
  setBlocked,
};
