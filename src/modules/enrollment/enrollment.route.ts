import { Router } from 'express';
import { checkAuth } from '../../middlewares/checkAuth';
import { validateRequest } from '../../middlewares/validateRequest';
import { EnrollmentController } from './enrollment.controller';
import { enrollmentSchema } from './enrollment.validation';

export const enrollmentRouter: Router = Router();

// Every route here works only on the student's own enrollments.
enrollmentRouter.use(checkAuth({ roles: ['STUDENT'] }));

enrollmentRouter.get('/mine', EnrollmentController.getAllMine);
// This comes before "/mine/:id", or Express would read "summary" as an id.
enrollmentRouter.get('/mine/summary', EnrollmentController.getSummary);
enrollmentRouter.get(
  '/mine/course/:courseId',
  EnrollmentController.getMineByCourse
);
enrollmentRouter.get('/mine/:id', EnrollmentController.getOneMine);

enrollmentRouter.post(
  '/',
  validateRequest({ body: enrollmentSchema }),
  EnrollmentController.create
);

enrollmentRouter.post('/:id/checkout', EnrollmentController.checkout);
enrollmentRouter.post(
  '/:id/confirm-payment',
  EnrollmentController.confirmPayment
);
enrollmentRouter.patch('/:id/cancel', EnrollmentController.cancel);
