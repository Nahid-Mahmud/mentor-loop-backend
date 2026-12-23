import { Router } from 'express';
import { checkAuth } from '../../middlewares/checkAuth';
import { validateRequest } from '../../middlewares/validateRequest';
import { PaymentController } from './payment.controller';
import { paymentQuerySchema } from './payment.validation';

export const paymentRouter: Router = Router();

paymentRouter.get(
  '/mine',
  checkAuth({ roles: ['STUDENT'] }),
  validateRequest({ query: paymentQuerySchema }),
  PaymentController.getAllMine
);

paymentRouter.get(
  '/',
  checkAuth({ roles: ['ADMIN'] }),
  validateRequest({ query: paymentQuerySchema }),
  PaymentController.getAll
);

// Stripe calls this, so there is no login. The signature proves who sent it.
paymentRouter.post('/webhook', PaymentController.webhook);
