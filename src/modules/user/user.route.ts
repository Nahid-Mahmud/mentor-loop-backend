import { Router } from 'express';
import { checkAuth } from '../../middlewares/checkAuth';
import { validateRequest } from '../../middlewares/validateRequest';
import { UserController } from './user.controller';
import {
  blockUserSchema,
  changeRoleSchema,
  userQuerySchema,
} from './user.validation';

export const userRouter: Router = Router();

const adminOnly = checkAuth({ roles: ['ADMIN'] });

userRouter.get('/me', checkAuth(), UserController.getMe);

userRouter.get(
  '/',
  adminOnly,
  validateRequest({ query: userQuerySchema }),
  UserController.getAll
);

userRouter.patch(
  '/:id/role',
  adminOnly,
  validateRequest({ body: changeRoleSchema }),
  UserController.changeRole
);

userRouter.patch(
  '/:id/block',
  adminOnly,
  validateRequest({ body: blockUserSchema }),
  UserController.setBlocked
);
