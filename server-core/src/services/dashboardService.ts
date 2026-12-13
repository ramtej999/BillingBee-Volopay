import { Bill, DashboardSummary, Payment, Product } from '@billingbee/shared';
import { getPool } from '../db';

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const pool = getPool();

  const [
    salesAggRes,
    customersAggRes,
    productsAggRes,
    duesAggRes,
    lowStockRes,
    recentBillsRes,
    recentPaymentsRes,
  ] = await Promise.all([
    pool.query<{ total_sales: number; total_bills: string }>(
      'SELECT COALESCE(SUM(total_amount), 0) AS total_sales, COUNT(*)::text AS total_bills FROM bills'
    ),
    pool.query<{ total_customers: string }>('SELECT COUNT(*)::text AS total_customers FROM customers'),
    pool.query<{ total_products: string; low_stock_count: string }>(
      `SELECT
         COUNT(*)::text AS total_products,
         COUNT(*) FILTER (WHERE stock <= low_stock_threshold)::text AS low_stock_count
       FROM products`
    ),
    pool.query<{ outstanding_dues: number }>(
      'SELECT COALESCE(SUM(outstanding_due), 0) AS outstanding_dues FROM customers'
    ),
    pool.query<Product>(
      `SELECT * FROM products
       WHERE stock <= low_stock_threshold
       ORDER BY stock ASC, name ASC
       LIMIT 10`
    ),
    pool.query<Bill>(
      `SELECT b.*, c.name AS customer_name, c.phone AS customer_phone
       FROM bills b
       JOIN customers c ON c.id = b.customer_id
       ORDER BY b.created_at DESC
       LIMIT 8`
    ),
    pool.query<Payment>(
      `SELECT p.*, c.name AS customer_name, c.phone AS customer_phone, b.bill_number
       FROM payments p
       JOIN customers c ON c.id = p.customer_id
       LEFT JOIN bills b ON b.id = p.bill_id
       ORDER BY p.created_at DESC
       LIMIT 8`
    ),
  ]);

  return {
    total_sales: Number(salesAggRes.rows[0]?.total_sales || 0),
    total_bills: parseInt(salesAggRes.rows[0]?.total_bills || '0', 10),
    total_customers: parseInt(customersAggRes.rows[0]?.total_customers || '0', 10),
    total_products: parseInt(productsAggRes.rows[0]?.total_products || '0', 10),
    low_stock_count: parseInt(productsAggRes.rows[0]?.low_stock_count || '0', 10),
    outstanding_dues: Number(duesAggRes.rows[0]?.outstanding_dues || 0),
    low_stock_products: lowStockRes.rows,
    recent_bills: recentBillsRes.rows,
    recent_payments: recentPaymentsRes.rows,
  };
}
