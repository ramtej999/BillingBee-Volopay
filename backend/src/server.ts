
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  checkDbHealth,
  closePool,
  getDashboardSummary,
  runMigrations,
} from '@billingbee/core';
import customersRouter from './routes/customers';
import productsRouter from './routes/products';
import billsRouter from './routes/bills';
import paymentsRouter from './routes/payments';
import supplierOrdersRouter from './routes/supplierOrders';
import { asyncHandler, errorHandler } from './middleware/errorHandler';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || '4000', 10);

const allowedOrigins = (process.env.CORS_ORIGIN || '*')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('CORS origin not allowed.'));
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));

app.get('/', (_req, res) => {
  res.json({
    success: true,
    service: 'BillingBee Backend API',
    health: '/health',
  });
});

app.get(
  '/health',
  asyncHandler(async (_req, res) => {
    const db = await checkDbHealth();
    const status = db.ok ? 200 : 503;

    res.status(status).json({
      success: db.ok,
      service: 'billingbee-backend',
      database: db.ok ? 'connected' : 'disconnected',
      latencyMs: db.latencyMs,
      ...(db.error ? { error: db.error } : {}),
      timestamp: new Date().toISOString(),
    });
  })
);

app.get(
  '/api/dashboard',
  asyncHandler(async (_req, res) => {
    const summary = await getDashboardSummary();
    res.json({ success: true, data: summary });
  })
);

app.use('/api/customers', customersRouter);
app.use('/api/products', productsRouter);
app.use('/api/bills', billsRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/supplier-orders', supplierOrdersRouter);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route not found.',
    code: 'NOT_FOUND',
  });
});

app.use(errorHandler);

async function start() {
  if (process.env.AUTO_MIGRATE === 'true') {
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL is required when AUTO_MIGRATE is enabled.');
    }

    const applied = await runMigrations();

    if (applied.length > 0) {
      console.log('Applied database migrations:', applied.join(', '));
    } else {
      console.log('Database schema is up to date.');
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`BillingBee Backend API listening on port ${PORT}`);
  });

  const shutdown = async () => {
    console.log('Shutting down BillingBee Backend API...');

    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch(async (err) => {
  console.error('BillingBee startup failed:', err);

  try {
    await closePool();
  } catch (closeError) {
    console.error('Database pool shutdown failed.');
  }

  process.exit(1);
});
