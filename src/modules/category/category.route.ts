import { Router } from 'express';
import { checkAuth } from '../../middlewares/checkAuth';
import { validateRequest } from '../../middlewares/validateRequest';
import { CategoryController } from './category.controller';
import { categorySchema } from './category.validation';

export const categoryRouter: Router = Router();

// Public: the home page and the course filters show the categories.
categoryRouter.get('/', CategoryController.getAll);

categoryRouter.post(
  '/',
  checkAuth({ roles: ['ADMIN'] }),
  validateRequest({ body: categorySchema }),
  CategoryController.create
);

categoryRouter.put(
  '/:id',
  checkAuth({ roles: ['ADMIN'] }),
  validateRequest({ body: categorySchema }),
  CategoryController.update
);

categoryRouter.delete(
  '/:id',
  checkAuth({ roles: ['ADMIN'] }),
  CategoryController.remove
);
