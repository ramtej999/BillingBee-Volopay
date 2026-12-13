import { Router } from 'express';
import { z } from 'zod';
import {
  createSupplierOrder,
  listSupplierOrders,
  updateSupplierOrderStatus,
} from '@billingbee/core';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

const createOrderSchema = z.object({
  supplier_name: z.string().min(1),
  supplier_phone: z.string().min(1),
  items: z
    .array(
      z.object({
        product_name: z.string().min(1),
        quantity: z.number().int().min(1),
      })
    )
    .min(1),
  notes: z.string().nullable().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['pending', 'ordered', 'received', 'cancelled']),
});

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const orders = await listSupplierOrders();
    res.json({ success: true, data: orders });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = createOrderSchema.parse(req.body);
    const order = await createSupplierOrder(body);
    res.status(201).json({ success: true, data: order });
  })
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const body = updateStatusSchema.parse(req.body);
    const order = await updateSupplierOrderStatus(String(req.params.id), body.status);
    res.json({ success: true, data: order });
  })
);

export default router;
