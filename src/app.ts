import cookieParser from 'cookie-parser';
import cors, { type CorsOptions } from 'cors';
import express, { type Application } from 'express';
import helmet from 'helmet';
import envVariables from './config/env';
import globalErrorHandler from './middlewares/globalErrorHandler';
import { httpLogger } from './middlewares/httpLogger';
import notFound from './middlewares/notFound';
import { router } from './routes';

export const app: Application = express();

app.set('trust proxy', 1);

const corsOptions: CorsOptions = {
  origin: envVariables.FRONTEND_URL,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  credentials: true,
  optionsSuccessStatus: 200,
};

// Middleware
app.use(httpLogger);
app.use(helmet()); // Set security-related HTTP headers
app.use(cors(corsOptions)); // Before the parsers, so their errors also get CORS headers
// Stripe signs the exact bytes it sends, so this route must not parse them as JSON
app.use('/api/v1/payments/webhook', express.raw({ type: 'application/json' }));
app.use(express.json()); // Parse incoming JSON requests
app.use(cookieParser()); // Parse cookies from incoming requests

app.use('/api/v1', router);

// Default route for testing
app.get('/', (_req, res) => {
  res.send('API is running');
});

app.use(notFound);
app.use(globalErrorHandler);

// Vercel runs this default export as a serverless function
export default app;
