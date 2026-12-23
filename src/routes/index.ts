import { Router } from 'express';
import { authRouter } from '../modules/auth/auth.route';
import { categoryRouter } from '../modules/category/category.route';
import { courseRouter } from '../modules/course/course.route';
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
];

moduleRoutes.forEach((route) => {
  router.use(route.path, route.route);
});
