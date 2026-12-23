import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import globalErrorHandler from '../middlewares/globalErrorHandler';
import { validateRequest } from '../middlewares/validateRequest';

const app = express();
app.get(
  '/',
  validateRequest({
    query: z.object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().default(10),
    }),
  }),
  (req, res) => {
    res.json(req.query);
  }
);
app.use(globalErrorHandler);

describe('validateRequest with a query schema', () => {
  it('passes on converted values and defaults, without unknown keys', async () => {
    const res = await request(app).get('/?page=2&unknown=x');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ page: 2, limit: 10 });
  });

  it('refuses an invalid value', async () => {
    const res = await request(app).get('/?page=0');
    expect(res.status).toBe(400);
  });
});
