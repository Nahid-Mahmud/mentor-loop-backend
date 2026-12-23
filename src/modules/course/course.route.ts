import { Router } from 'express';
import { checkAuth } from '../../middlewares/checkAuth';
import { validateRequest } from '../../middlewares/validateRequest';
import { ReviewController } from '../review/review.controller';
import { reviewSchema } from '../review/review.validation';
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

courseRouter.get('/:id/reviews', ReviewController.getAll);

// A student has one review per course, so this creates it or updates it.
courseRouter.put(
  '/:id/reviews/mine',
  checkAuth({ roles: ['STUDENT'] }),
  validateRequest({ body: reviewSchema }),
  ReviewController.save
);
