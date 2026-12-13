import { Router } from 'express';
import { z } from 'zod';
import { recordPayment, listPayments } from '@billingbee/core';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

const recordPaymentSchema = z.object({
  customer_id: z.string().optional(),
  customer_phone: z.string().optional(),
  bill_id: z.string().nullable().optional(),
  amount: z.number().positive(),
  payment_method: z.enum(['cash', 'upi', 'card', 'bank_transfer', 'other']).optional(),
  notes: z.string().nullable().optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const customer_id =
      typeof req.query.customer_id === 'string' ? req.query.customer_id : undefined;
    const limit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : undefined;
    const payments = await listPayments({ customer_id, limit });
    res.json({ success: true, data: payments });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = recordPaymentSchema.parse(req.body);
    const result = await recordPayment(body);
    res.status(201).json({ success: true, data: result });
  })
);

export default router;
