import {
  SupplierOrder,
  SupplierOrderItem,
  SupplierOrderStatus,
  isValidPhoneNumber,
  isValidPositiveInt,
  normalizePhone,
  sanitizeText,
} from '@billingbee/shared';
import { getPool, withTransaction } from '../db';
import { NotFoundError, ValidationError } from '../errors';

export async function createSupplierOrder(input: {
  supplier_name: string;
  supplier_phone: string;
  items: Array<{ product_name: string; quantity: number }>;
  notes?: string | null;
}): Promise<SupplierOrder> {
  const supplierName = sanitizeText(input.supplier_name);
  if (!supplierName) {
    throw new ValidationError('Supplier name is required.');
  }
  if (!input.supplier_phone || !isValidPhoneNumber(input.supplier_phone)) {
    throw new ValidationError('Valid supplier phone number (10-15 digits) is required.');
  }
  const supplierPhone = normalizePhone(input.supplier_phone);

  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new ValidationError('At least one order item is required.');
  }

  const cleanedItems = input.items.map((item) => {
    const productName = sanitizeText(item.product_name);
    if (!productName) {
      throw new ValidationError('Product name is required for each order item.');
    }
    if (!isValidPositiveInt(item.quantity)) {
      throw new ValidationError('Order item quantity must be an integer >= 1.');
    }
    return { product_name: productName, quantity: item.quantity };
  });

  const notes = sanitizeText(input.notes) || null;

  return withTransaction(async (client) => {
    const orderRes = await client.query<SupplierOrder>(
      `INSERT INTO supplier_orders (supplier_name, supplier_phone, status, notes)
       VALUES ($1, $2, 'pending', $3)
       RETURNING *`,
      [supplierName, supplierPhone, notes]
    );
    const order = orderRes.rows[0];

    const insertedItems: SupplierOrderItem[] = [];
    for (const item of cleanedItems) {
      const itemRes = await client.query<SupplierOrderItem>(
        `INSERT INTO supplier_order_items (order_id, product_name, quantity)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [order.id, item.product_name, item.quantity]
      );
      insertedItems.push(itemRes.rows[0]);
    }

    return {
      ...order,
      items: insertedItems,
    };
  });
}

export async function listSupplierOrders(): Promise<SupplierOrder[]> {
  const pool = getPool();
  const ordersRes = await pool.query<SupplierOrder>(
    'SELECT * FROM supplier_orders ORDER BY created_at DESC LIMIT 100'
  );
  const orders = ordersRes.rows;
  if (orders.length === 0) return [];

  const orderIds = orders.map((o) => o.id);
  const itemsRes = await pool.query<SupplierOrderItem>(
    'SELECT * FROM supplier_order_items WHERE order_id = ANY($1::uuid[]) ORDER BY id ASC',
    [orderIds]
  );

  const itemsByOrder = new Map<string, SupplierOrderItem[]>();
  for (const item of itemsRes.rows) {
    const list = itemsByOrder.get(item.order_id) || [];
    list.push(item);
    itemsByOrder.set(item.order_id, list);
  }

  return orders.map((o) => ({
    ...o,
    items: itemsByOrder.get(o.id) || [],
  }));
}

export async function updateSupplierOrderStatus(
  id: string,
  status: SupplierOrderStatus
): Promise<SupplierOrder> {
  const validStatuses: SupplierOrderStatus[] = ['pending', 'ordered', 'received', 'cancelled'];
  if (!validStatuses.includes(status)) {
    throw new ValidationError(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
  }

  const pool = getPool();
  const res = await pool.query<SupplierOrder>(
    'UPDATE supplier_orders SET status = $1 WHERE id = $2 RETURNING *',
    [status, sanitizeText(id)]
  );
  if (res.rows.length === 0) {
    throw new NotFoundError(`Supplier order not found: ${id}`);
  }
  return res.rows[0];
}
