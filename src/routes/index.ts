import { Router } from 'express';

export const router: Router = Router();

interface IModuleRoute {
  path: string;
  route: Router;
}

// Add each module's router here, for example { path: '/users', route: userRouter }
const moduleRoutes: IModuleRoute[] = [];

moduleRoutes.forEach((route) => {
  router.use(route.path, route.route);
});
