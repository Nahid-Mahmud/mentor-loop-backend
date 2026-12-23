import { Router } from 'express';
import { checkAuth } from '../../middlewares/checkAuth';
import { validateRequest } from '../../middlewares/validateRequest';
import {
  completeEnrollmentsSchema,
  courseEnrollmentQuerySchema,
} from '../enrollment/enrollment.validation';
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

// The enrollments in the instructor's own courses.
instructorRouter.get(
  '/me/enrollments',
  checkAuth({ roles: ['INSTRUCTOR'] }),
  validateRequest({ query: courseEnrollmentQuerySchema }),
  InstructorController.getEnrollments
);

instructorRouter.patch(
  '/me/enrollments/complete',
  checkAuth({ roles: ['INSTRUCTOR'] }),
  validateRequest({ body: completeEnrollmentsSchema }),
  InstructorController.completeEnrollments
);
