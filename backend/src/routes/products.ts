import { Router } from 'express';
import { z } from 'zod';
import {
  addProduct,
  listProducts,
  getProductById,
  updateProduct,
  restockProduct,
  listInventoryMovements,
} from '@billingbee/core';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

const createProductSchema = z.object({
  name: z.string().min(1),
  sku: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  unit: z.string().nullable().optional(),
  price: z.union([z.number(), z.string()]),
  stock: z.union([z.number(), z.string()]).optional(),
  low_stock_threshold: z.union([z.number(), z.string()]).optional(),
});

const updateProductSchema = z.object({
  name: z.string().min(1).optional(),
  sku: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  unit: z.string().nullable().optional(),
  price: z.union([z.number(), z.string()]).optional(),
  stock: z.union([z.number(), z.string()]).optional(),
  low_stock_threshold: z.union([z.number(), z.string()]).optional(),
});

const restockSchema = z.object({
  quantity: z.number().int().min(1),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const low_stock_only = req.query.low_stock === 'true';
    const products = await listProducts({ search, low_stock_only });
    res.json({ success: true, data: products });
  })
);

router.get(
  '/movements',
  asyncHandler(async (req, res) => {
    const productId = typeof req.query.product_id === 'string' ? req.query.product_id : undefined;
    const movements = await listInventoryMovements(productId);
    res.json({ success: true, data: movements });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = createProductSchema.parse(req.body);
    const product = await addProduct(body);
    res.status(201).json({ success: true, data: product });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const product = await getProductById(String(req.params.id));
    res.json({ success: true, data: product });
  })
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const body = updateProductSchema.parse(req.body);
    const product = await updateProduct(String(req.params.id), body);
    res.json({ success: true, data: product });
  })
);

router.post(
  '/:id/restock',
  asyncHandler(async (req, res) => {
    const body = restockSchema.parse(req.body);
    const product = await restockProduct(String(req.params.id), body.quantity);
    res.json({ success: true, data: product });
  })
);

export default router;
