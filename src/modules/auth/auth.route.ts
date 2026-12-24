import { Router } from 'express';
import {
  authenticateGoogle,
  authenticateLocal,
  startGoogleLogin,
} from '../../middlewares/passportAuth';
import { rateLimiter } from '../../middlewares/rateLimiter';
import { validateRequest } from '../../middlewares/validateRequest';
import { AuthController } from './auth.controller';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from './auth.validation';
import { verifyCaptcha } from '../../middlewares/verifyCaptcha';

export const authRouter: Router = Router();

authRouter.post(
  '/register',
  rateLimiter({ limit: 30 }),
  verifyCaptcha,
  validateRequest({ body: registerSchema }),
  AuthController.register
);

authRouter.post(
  '/login',
  rateLimiter({ limit: 10, perEmail: true, onlyFailedAttempts: true }),
  verifyCaptcha,
  validateRequest({ body: loginSchema }),
  authenticateLocal,
  AuthController.login
);

authRouter.get('/google', startGoogleLogin);
authRouter.get(
  '/google/callback',
  authenticateGoogle,
  AuthController.googleCallback
);

authRouter.post('/refresh-token', AuthController.refreshToken);
authRouter.post('/logout', AuthController.logout);

authRouter.post(
  '/forgot-password',
  rateLimiter({ limit: 5, perEmail: true }),
  verifyCaptcha,
  validateRequest({ body: forgotPasswordSchema }),
  AuthController.forgotPassword
);

authRouter.post(
  '/reset-password',
  rateLimiter({ limit: 20 }),
  validateRequest({ body: resetPasswordSchema }),
  AuthController.resetPassword
);
