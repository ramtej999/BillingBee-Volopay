import {
  Product,
  InventoryMovement,
  validateProductInput,
  isValidPositiveInt,
  sanitizeText,
} from '@billingbee/shared';
import { getPool, withTransaction } from '../db';
import { ConflictError, NotFoundError, ValidationError } from '../errors';

export async function addProduct(input: {
  name: string;
  sku?: string | null;
  category?: string | null;
  unit?: string | null;
  price: number | string;
  stock?: number | string;
  low_stock_threshold?: number | string;
}): Promise<Product> {
  let validated;
  try {
    validated = validateProductInput(input);
  } catch (err) {
    throw new ValidationError(err instanceof Error ? err.message : 'Invalid product input');
  }

  return withTransaction(async (client) => {
    if (validated.sku) {
      const dupSku = await client.query<{ id: string }>(
        'SELECT id FROM products WHERE sku = $1',
        [validated.sku]
      );
      if (dupSku.rows.length > 0) {
        throw new ConflictError(`A product with SKU "${validated.sku}" already exists.`);
      }
    }

    const res = await client.query<Product>(
      `INSERT INTO products (name, sku, category, unit, price, stock, low_stock_threshold)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        validated.name,
        validated.sku,
        validated.category,
        validated.unit,
        validated.price,
        validated.stock,
        validated.low_stock_threshold,
      ]
    );
    const product = res.rows[0];

    if (product.stock > 0) {
      await client.query(
        `INSERT INTO inventory_movements (product_id, change_qty, reason)
         VALUES ($1, $2, 'initial')`,
        [product.id, product.stock]
      );
    }

    return product;
  });
}

export async function listProducts(filters?: {
  search?: string;
  low_stock_only?: boolean;
}): Promise<Product[]> {
  const pool = getPool();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters?.search && filters.search.trim().length > 0) {
    const q = `%${filters.search.trim()}%`;
    params.push(q);
    conditions.push(
      `(name ILIKE $${params.length} OR COALESCE(sku, '') ILIKE $${params.length} OR COALESCE(category, '') ILIKE $${params.length})`
    );
  }

  if (filters?.low_stock_only) {
    conditions.push('stock <= low_stock_threshold');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await pool.query<Product>(
    `SELECT * FROM products ${whereClause} ORDER BY name ASC`,
    params
  );
  return result.rows;
}

export async function getProductById(id: string): Promise<Product> {
  const cleanId = sanitizeText(id);
  if (!cleanId) {
    throw new ValidationError('Product ID is required.');
  }
  const pool = getPool();
  const res = await pool.query<Product>('SELECT * FROM products WHERE id = $1', [cleanId]);
  if (res.rows.length === 0) {
    throw new NotFoundError(`Product not found: ${cleanId}`);
  }
  return res.rows[0];
}

export async function updateProduct(
  id: string,
  input: {
    name?: string;
    sku?: string | null;
    category?: string | null;
    unit?: string | null;
    price?: number | string;
    stock?: number | string;
    low_stock_threshold?: number | string;
  }
): Promise<Product> {
  return withTransaction(async (client) => {
    const existingRes = await client.query<Product>(
      'SELECT * FROM products WHERE id = $1 FOR UPDATE',
      [id]
    );
    if (existingRes.rows.length === 0) {
      throw new NotFoundError(`Product not found: ${id}`);
    }
    const current = existingRes.rows[0];

    let validated;
    try {
      validated = validateProductInput({
        name: input.name !== undefined ? input.name : current.name,
        sku: input.sku !== undefined ? input.sku : current.sku,
        category: input.category !== undefined ? input.category : current.category,
        unit: input.unit !== undefined ? input.unit : current.unit,
        price: input.price !== undefined ? input.price : current.price,
        stock: input.stock !== undefined ? input.stock : current.stock,
        low_stock_threshold:
          input.low_stock_threshold !== undefined
            ? input.low_stock_threshold
            : current.low_stock_threshold,
      });
    } catch (err) {
      throw new ValidationError(err instanceof Error ? err.message : 'Invalid product update input');
    }

    if (validated.sku && validated.sku !== current.sku) {
      const dup = await client.query<{ id: string }>(
        'SELECT id FROM products WHERE sku = $1 AND id <> $2',
        [validated.sku, id]
      );
      if (dup.rows.length > 0) {
        throw new ConflictError(`Another product already uses SKU "${validated.sku}".`);
      }
    }

    const updated = await client.query<Product>(
      `UPDATE products
       SET name = $1, sku = $2, category = $3, unit = $4, price = $5, stock = $6, low_stock_threshold = $7, updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [
        validated.name,
        validated.sku,
        validated.category,
        validated.unit,
        validated.price,
        validated.stock,
        validated.low_stock_threshold,
        id,
      ]
    );

    const stockDiff = validated.stock - current.stock;
    if (stockDiff !== 0) {
      await client.query(
        `INSERT INTO inventory_movements (product_id, change_qty, reason)
         VALUES ($1, $2, 'adjustment')`,
        [id, stockDiff]
      );
    }

    return updated.rows[0];
  });
}

export async function restockProduct(id: string, quantity: number): Promise<Product> {
  if (!isValidPositiveInt(quantity)) {
    throw new ValidationError('Restock quantity must be a positive integer >= 1.');
  }

  return withTransaction(async (client) => {
    const res = await client.query<Product>(
      `UPDATE products
       SET stock = stock + $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [quantity, id]
    );
    if (res.rows.length === 0) {
      throw new NotFoundError(`Product not found: ${id}`);
    }

    await client.query(
      `INSERT INTO inventory_movements (product_id, change_qty, reason)
       VALUES ($1, $2, 'restock')`,
      [id, quantity]
    );

    return res.rows[0];
  });
}

export async function listInventoryMovements(productId?: string): Promise<InventoryMovement[]> {
  const pool = getPool();
  if (productId) {
    const res = await pool.query<InventoryMovement>(
      `SELECT im.*, p.name AS product_name
       FROM inventory_movements im
       JOIN products p ON p.id = im.product_id
       WHERE im.product_id = $1
       ORDER BY im.created_at DESC
       LIMIT 100`,
      [productId]
    );
    return res.rows;
  }

  const res = await pool.query<InventoryMovement>(
    `SELECT im.*, p.name AS product_name
     FROM inventory_movements im
     JOIN products p ON p.id = im.product_id
     ORDER BY im.created_at DESC
     LIMIT 100`
  );
  return res.rows;
}
