import crypto from 'crypto';
import {
  Bill,
  BillItem,
  Customer,
  Product,
  PaymentMethod,
  calculateBillPaymentBreakdown,
  calculateBillSubtotal,
  calculateLineTotal,
  isValidPositiveInt,
  normalizePhone,
  sanitizeText,
} from '@billingbee/shared';
import { getPool, withTransaction } from '../db';
import { InsufficientStockError, NotFoundError, ValidationError } from '../errors';

export interface CreateBillItemInput {
  product_id?: string;
  product_name?: string;
  quantity: number;
}

export interface CreateBillInput {
  customer_id?: string;
  customer_phone?: string;
  items: CreateBillItemInput[];
  amount_paid?: number;
  mark_as_paid?: boolean;
  payment_method?: PaymentMethod;
  notes?: string | null;
}

export interface CreateBillResult extends Bill {
  customer_outstanding_due: number;
}

function generateBillNumber(): string {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BB-${yyyy}${mm}${dd}-${suffix}`;
}

export async function createBill(input: CreateBillInput): Promise<CreateBillResult> {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new ValidationError('At least one product item is required to create a bill.');
  }

  for (const item of input.items) {
    if (!item.product_id && !item.product_name) {
      throw new ValidationError('Each bill item must specify product_id or product_name.');
    }
    if (!isValidPositiveInt(item.quantity)) {
      throw new ValidationError('Each bill item quantity must be a whole number >= 1.');
    }
  }

  const paymentMethod: PaymentMethod = input.payment_method || 'cash';
  const notes = sanitizeText(input.notes) || null;

  return withTransaction(async (client) => {
    // 1. Resolve & lock customer
    let customerRes;
    if (input.customer_id) {
      customerRes = await client.query<Customer>(
        'SELECT * FROM customers WHERE id = $1 FOR UPDATE',
        [sanitizeText(input.customer_id)]
      );
    } else if (input.customer_phone) {
      const phone = normalizePhone(input.customer_phone);
      if (!phone) {
        throw new ValidationError('Valid customer phone is required.');
      }
      customerRes = await client.query<Customer>(
        'SELECT * FROM customers WHERE phone = $1 FOR UPDATE',
        [phone]
      );
    } else {
      throw new ValidationError('Either customer_id or customer_phone is required.');
    }

    if (customerRes.rows.length === 0) {
      throw new NotFoundError('Customer not found.');
    }
    const customer = customerRes.rows[0];

    // 2. Resolve all requested product IDs (supporting product_name lookup if product_id omitted)
    const resolvedItems: Array<{ product_id: string; quantity: number }> = [];
    for (const item of input.items) {
      if (item.product_id) {
        resolvedItems.push({
          product_id: sanitizeText(item.product_id),
          quantity: item.quantity,
        });
      } else if (item.product_name) {
        const cleanName = sanitizeText(item.product_name);
        const prodLookup = await client.query<{ id: string }>(
          'SELECT id FROM products WHERE LOWER(name) = LOWER($1) LIMIT 2',
          [cleanName]
        );
        if (prodLookup.rows.length === 0) {
          throw new NotFoundError(`Product not found: "${cleanName}"`);
        }
        if (prodLookup.rows.length > 1) {
          throw new ValidationError(
            `Multiple products match "${cleanName}". Please specify product_id.`
          );
        }
        resolvedItems.push({
          product_id: prodLookup.rows[0].id,
          quantity: item.quantity,
        });
      }
    }

    // Aggregate quantities per product_id so duplicate line entries cannot bypass stock checks
    const requestedQtyByProduct = new Map<string, number>();
    for (const item of resolvedItems) {
      requestedQtyByProduct.set(
        item.product_id,
        (requestedQtyByProduct.get(item.product_id) || 0) + item.quantity
      );
    }

    const uniqueProductIds = Array.from(requestedQtyByProduct.keys()).sort();

    // 3. Lock all involved product rows in deterministic order
    const productsRes = await client.query<Product>(
      'SELECT * FROM products WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
      [uniqueProductIds]
    );
    const productMap = new Map<string, Product>();
    for (const p of productsRes.rows) {
      productMap.set(p.id, p);
    }

    // Verify existence and available stock
    for (const [productId, totalQty] of requestedQtyByProduct.entries()) {
      const product = productMap.get(productId);
      if (!product) {
        throw new NotFoundError(`Product not found: ${productId}`);
      }
      if (product.stock < totalQty) {
        throw new InsufficientStockError(
          `Insufficient stock for "${product.name}": available ${product.stock}, requested ${totalQty}.`
        );
      }
    }

    // 4. Calculate line items and bill totals strictly on the server
    const preparedLines = resolvedItems.map((item) => {
      const product = productMap.get(item.product_id)!;
      const unit_price = product.price;
      const line_total = calculateLineTotal(unit_price, item.quantity);
      return {
        product_id: product.id,
        product_name: product.name,
        quantity: item.quantity,
        unit_price,
        line_total,
      };
    });

    const totalAmount = calculateBillSubtotal(
      preparedLines.map((l) => ({ unit_price: l.unit_price, quantity: l.quantity }))
    );

    let breakdown;
    try {
      breakdown = calculateBillPaymentBreakdown(
        totalAmount,
        customer.outstanding_due,
        input.amount_paid,
        input.mark_as_paid
      );
    } catch (err) {
      throw new ValidationError(err instanceof Error ? err.message : 'Invalid payment calculation');
    }

    // 5. Insert bill header
    const billNumber = generateBillNumber();
    const billInsert = await client.query<Bill>(
      `INSERT INTO bills (bill_number, customer_id, total_amount, amount_paid, balance_due, payment_status, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        billNumber,
        customer.id,
        breakdown.total_amount,
        breakdown.amount_paid,
        breakdown.balance_due,
        breakdown.payment_status,
        notes,
      ]
    );
    const bill = billInsert.rows[0];

    // 6. Insert bill items
    const insertedItems: BillItem[] = [];
    for (const line of preparedLines) {
      const itemRes = await client.query<BillItem>(
        `INSERT INTO bill_items (bill_id, product_id, product_name, quantity, unit_price, line_total)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [bill.id, line.product_id, line.product_name, line.quantity, line.unit_price, line.line_total]
      );
      insertedItems.push(itemRes.rows[0]);
    }

    // 7. Deduct stock and log inventory movements per unique product
    for (const [productId, totalQty] of requestedQtyByProduct.entries()) {
      await client.query(
        'UPDATE products SET stock = stock - $1, updated_at = NOW() WHERE id = $2',
        [totalQty, productId]
      );
      await client.query(
        `INSERT INTO inventory_movements (product_id, change_qty, reason, reference_id)
         VALUES ($1, $2, 'sale', $3)`,
        [productId, -totalQty, bill.id]
      );
    }

    // 8. Record payment if any amount was paid during billing
    if (breakdown.amount_paid > 0) {
      await client.query(
        `INSERT INTO payments (customer_id, bill_id, amount, payment_method, notes)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          customer.id,
          bill.id,
          breakdown.amount_paid,
          paymentMethod,
          notes || `Payment recorded on bill ${billNumber}`,
        ]
      );
    }

    // 9. Update customer's outstanding balance
    await client.query(
      'UPDATE customers SET outstanding_due = $1, updated_at = NOW() WHERE id = $2',
      [breakdown.new_customer_due, customer.id]
    );

    return {
      ...bill,
      customer_name: customer.name,
      customer_phone: customer.phone,
      items: insertedItems,
      customer_outstanding_due: breakdown.new_customer_due,
    };
  });
}

export async function listBills(filters?: {
  customer_id?: string;
  search?: string;
  payment_status?: string;
  limit?: number;
}): Promise<Bill[]> {
  const pool = getPool();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters?.customer_id) {
    params.push(filters.customer_id);
    conditions.push(`b.customer_id = $${params.length}`);
  }

  if (filters?.payment_status) {
    params.push(filters.payment_status);
    conditions.push(`b.payment_status = $${params.length}`);
  }

  if (filters?.search && filters.search.trim().length > 0) {
    const q = `%${filters.search.trim()}%`;
    params.push(q);
    conditions.push(
      `(b.bill_number ILIKE $${params.length} OR c.name ILIKE $${params.length} OR c.phone ILIKE $${params.length})`
    );
  }

  const limit = Math.min(Math.max(filters?.limit || 50, 1), 200);
  params.push(limit);

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const billsRes = await pool.query<Bill>(
    `SELECT b.*, c.name AS customer_name, c.phone AS customer_phone
     FROM bills b
     JOIN customers c ON c.id = b.customer_id
     ${whereClause}
     ORDER BY b.created_at DESC
     LIMIT $${params.length}`,
    params
  );

  const bills = billsRes.rows;
  if (bills.length === 0) return [];

  const billIds = bills.map((b) => b.id);
  const itemsRes = await pool.query<BillItem>(
    'SELECT * FROM bill_items WHERE bill_id = ANY($1::uuid[]) ORDER BY id ASC',
    [billIds]
  );

  const itemsByBill = new Map<string, BillItem[]>();
  for (const item of itemsRes.rows) {
    const list = itemsByBill.get(item.bill_id) || [];
    list.push(item);
    itemsByBill.set(item.bill_id, list);
  }

  return bills.map((b) => ({
    ...b,
    items: itemsByBill.get(b.id) || [],
  }));
}

export async function getBillById(id: string): Promise<Bill> {
  const cleanId = sanitizeText(id);
  if (!cleanId) {
    throw new ValidationError('Bill ID is required.');
  }
  const pool = getPool();
  const billRes = await pool.query<Bill>(
    `SELECT b.*, c.name AS customer_name, c.phone AS customer_phone
     FROM bills b
     JOIN customers c ON c.id = b.customer_id
     WHERE b.id = $1`,
    [cleanId]
  );

  if (billRes.rows.length === 0) {
    throw new NotFoundError(`Bill not found: ${cleanId}`);
  }

  const itemsRes = await pool.query<BillItem>(
    'SELECT * FROM bill_items WHERE bill_id = $1 ORDER BY id ASC',
    [cleanId]
  );

  return {
    ...billRes.rows[0],
    items: itemsRes.rows,
  };
}
