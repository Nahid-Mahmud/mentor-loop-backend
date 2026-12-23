import { Router } from 'express';
import { checkAuth } from '../../middlewares/checkAuth';
import { ReviewController } from './review.controller';

export const reviewRouter: Router = Router();

// Reading and saving reviews is part of the course routes.
reviewRouter.delete(
  '/:id',
  checkAuth({ roles: ['STUDENT'] }),
  ReviewController.remove
);
