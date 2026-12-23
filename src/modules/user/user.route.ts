import { Router } from 'express';
import { checkAuth } from '../../middlewares/checkAuth';
import { UserController } from './user.controller';

export const userRouter: Router = Router();

userRouter.get('/me', checkAuth(), UserController.getMe);
