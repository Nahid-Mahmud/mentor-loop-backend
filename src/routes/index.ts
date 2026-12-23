import { Router } from 'express';
import { authRouter } from '../modules/auth/auth.route';
import { categoryRouter } from '../modules/category/category.route';
import { courseRouter } from '../modules/course/course.route';
import { enrollmentRouter } from '../modules/enrollment/enrollment.route';
import { instructorRouter } from '../modules/instructor/instructor.route';
import { paymentRouter } from '../modules/payment/payment.route';
import { reviewRouter } from '../modules/review/review.route';
import { statsRouter } from '../modules/stats/stats.route';
import { userRouter } from '../modules/user/user.route';

export const router: Router = Router();

interface IModuleRoute {
  path: string;
  route: Router;
}

// Add each module's router here
const moduleRoutes: IModuleRoute[] = [
  { path: '/auth', route: authRouter },
  { path: '/users', route: userRouter },
  { path: '/categories', route: categoryRouter },
  { path: '/courses', route: courseRouter },
  { path: '/instructors', route: instructorRouter },
  { path: '/enrollments', route: enrollmentRouter },
  { path: '/payments', route: paymentRouter },
  { path: '/reviews', route: reviewRouter },
  { path: '/stats', route: statsRouter },
];

moduleRoutes.forEach((route) => {
  router.use(route.path, route.route);
});
