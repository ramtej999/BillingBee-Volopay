import { Router } from 'express';
import { z } from 'zod';
import {
  addCustomer,
  listCustomers,
  getCustomerDetails,
  updateCustomer,
  getCustomerDues,
} from '@billingbee/core';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

const createCustomerSchema = z.object({
  name: z.string().min(1),
  phone: z.string().min(1),
  email: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
});

const updateCustomerSchema = z.object({
  name: z.string().min(1).optional(),
  phone: z.string().min(1).optional(),
  email: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const has_due = req.query.has_due === 'true';
    const customers = await listCustomers({ search, has_due });
    res.json({ success: true, data: customers });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = createCustomerSchema.parse(req.body);
    const customer = await addCustomer(body);
    res.status(201).json({ success: true, data: customer });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const details = await getCustomerDetails(String(req.params.id));
    res.json({ success: true, data: details });
  })
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const body = updateCustomerSchema.parse(req.body);
    const customer = await updateCustomer(String(req.params.id), body);
    res.json({ success: true, data: customer });
  })
);

router.get(
  '/:id/dues',
  asyncHandler(async (req, res) => {
    const dues = await getCustomerDues({ customer_id: String(req.params.id) });
    res.json({ success: true, data: dues });
  })
);

export default router;
