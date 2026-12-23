import { Router } from 'express';
import { checkAuth } from '../../middlewares/checkAuth';
import { StatsController } from './stats.controller';

export const statsRouter: Router = Router();

statsRouter.get(
  '/admin',
  checkAuth({ roles: ['ADMIN'] }),
  StatsController.getForAdmin
);

statsRouter.get(
  '/instructor',
  checkAuth({ roles: ['INSTRUCTOR'] }),
  StatsController.getForInstructor
);
