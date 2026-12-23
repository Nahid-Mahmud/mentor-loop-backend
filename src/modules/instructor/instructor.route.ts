import { Router } from 'express';
import { checkAuth } from '../../middlewares/checkAuth';
import { validateRequest } from '../../middlewares/validateRequest';
import { InstructorController } from './instructor.controller';
import { profileSchema } from './instructor.validation';

export const instructorRouter: Router = Router();

// Public: the home page and the instructors page show the profiles.
instructorRouter.get('/', InstructorController.getAll);

instructorRouter.get(
  '/me',
  checkAuth({ roles: ['INSTRUCTOR'] }),
  InstructorController.getMe
);

instructorRouter.put(
  '/me',
  checkAuth({ roles: ['INSTRUCTOR'] }),
  validateRequest({ body: profileSchema }),
  InstructorController.updateMe
);
