import { Router } from 'express';
import { checkAuth } from '../../middlewares/checkAuth';
import { validateRequest } from '../../middlewares/validateRequest';
import { CourseController } from './course.controller';
import {
  courseQuerySchema,
  courseSchema,
  meetingLinkSchema,
} from './course.validation';

export const courseRouter: Router = Router();

const instructorOnly = checkAuth({ roles: ['INSTRUCTOR'] });

courseRouter.get(
  '/',
  validateRequest({ query: courseQuerySchema }),
  CourseController.getAll
);

// These come before "/:id", or Express would read "mine" as an id.
courseRouter.get('/mine', instructorOnly, CourseController.getAllMine);
courseRouter.get('/mine/:id', instructorOnly, CourseController.getOneMine);

courseRouter.get('/:id', CourseController.getOne);

courseRouter.post(
  '/',
  instructorOnly,
  validateRequest({ body: courseSchema }),
  CourseController.create
);

courseRouter.put(
  '/:id',
  instructorOnly,
  validateRequest({ body: courseSchema }),
  CourseController.update
);

courseRouter.put(
  '/:id/meeting-link',
  instructorOnly,
  validateRequest({ body: meetingLinkSchema }),
  CourseController.updateMeetingLink
);

courseRouter.delete('/:id', instructorOnly, CourseController.remove);
