import { Router } from 'express';
import { uploadSingleImage } from '../../config/multer.config';
import { checkAuth } from '../../middlewares/checkAuth';
import { validateRequest } from '../../middlewares/validateRequest';
import { UserController } from './user.controller';
import {
  blockUserSchema,
  changeRoleSchema,
  updateMeSchema,
  userQuerySchema,
} from './user.validation';

export const userRouter: Router = Router();

const adminOnly = checkAuth({ roles: ['ADMIN'] });

userRouter.get('/me', checkAuth(), UserController.getMe);

// A form with the name and an optional photo. checkAuth goes first, so guests cannot upload.
userRouter.patch(
  '/me',
  checkAuth(),
  uploadSingleImage('photo'),
  validateRequest({ body: updateMeSchema }),
  UserController.updateMe
);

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
