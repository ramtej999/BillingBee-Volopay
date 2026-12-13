import { Router } from 'express';
import { z } from 'zod';
import { createBill, listBills, getBillById } from '@billingbee/core';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

const createBillSchema = z.object({
  customer_id: z.string().optional(),
  customer_phone: z.string().optional(),
  items: z
    .array(
      z.object({
        product_id: z.string().optional(),
        product_name: z.string().optional(),
        quantity: z.number().int().min(1),
      })
    )
    .min(1),
  amount_paid: z.number().min(0).optional(),
  mark_as_paid: z.boolean().optional(),
  payment_method: z.enum(['cash', 'upi', 'card', 'bank_transfer', 'other']).optional(),
  notes: z.string().nullable().optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const customer_id =
      typeof req.query.customer_id === 'string' ? req.query.customer_id : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const payment_status =
      typeof req.query.payment_status === 'string' ? req.query.payment_status : undefined;
    const limit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : undefined;

    const bills = await listBills({ customer_id, search, payment_status, limit });
    res.json({ success: true, data: bills });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = createBillSchema.parse(req.body);
    const bill = await createBill(body);
    res.status(201).json({ success: true, data: bill });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const bill = await getBillById(String(req.params.id));
    res.json({ success: true, data: bill });
  })
);

export default router;
