import { z } from 'zod';

/** Anyone can type anything in the URL, so values we do not know are ignored. */
export const paymentQuerySchema = z.object({
  page: z.coerce.number().int().min(1).catch(1),
  limit: z.coerce.number().int().min(1).max(50).catch(10),
});

export type PaymentQuery = z.infer<typeof paymentQuerySchema>;
