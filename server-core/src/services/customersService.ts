import {
  Customer,
  CustomerDetails,
  Bill,
  Payment,
  validateCustomerInput,
  normalizePhone,
  sanitizeText,
} from '@billingbee/shared';
import { getPool, withTransaction } from '../db';
import { ConflictError, NotFoundError, ValidationError } from '../errors';

export async function addCustomer(input: {
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
}): Promise<Customer> {
  let validated;
  try {
    validated = validateCustomerInput(input);
  } catch (err) {
    throw new ValidationError(err instanceof Error ? err.message : 'Invalid customer input');
  }

  const pool = getPool();
  const existing = await pool.query<{ id: string }>(
    'SELECT id FROM customers WHERE phone = $1',
    [validated.phone]
  );
  if (existing.rows.length > 0) {
    throw new ConflictError(`A customer with phone ${validated.phone} already exists.`);
  }

  const result = await pool.query<Customer>(
    `INSERT INTO customers (name, phone, email, address)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [validated.name, validated.phone, validated.email, validated.address]
  );
  return result.rows[0];
}

export async function listCustomers(filters?: {
  search?: string;
  has_due?: boolean;
}): Promise<Customer[]> {
  const pool = getPool();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters?.search && filters.search.trim().length > 0) {
    const q = `%${filters.search.trim()}%`;
    params.push(q);
    conditions.push(`(name ILIKE $${params.length} OR phone ILIKE $${params.length} OR COALESCE(email, '') ILIKE $${params.length})`);
  }

  if (filters?.has_due) {
    conditions.push('outstanding_due > 0');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await pool.query<Customer>(
    `SELECT * FROM customers ${whereClause} ORDER BY updated_at DESC, name ASC`,
    params
  );
  return result.rows;
}

export async function getCustomerById(id: string): Promise<Customer> {
  const cleanId = sanitizeText(id);
  if (!cleanId) {
    throw new ValidationError('Customer ID is required.');
  }
  const pool = getPool();
  const result = await pool.query<Customer>('SELECT * FROM customers WHERE id = $1', [cleanId]);
  if (result.rows.length === 0) {
    throw new NotFoundError(`Customer not found: ${cleanId}`);
  }
  return result.rows[0];
}

export async function getCustomerByPhone(phone: string): Promise<Customer> {
  const normalized = normalizePhone(phone);
  if (!normalized) {
    throw new ValidationError('Valid customer phone number is required.');
  }
  const pool = getPool();
  const result = await pool.query<Customer>('SELECT * FROM customers WHERE phone = $1', [normalized]);
  if (result.rows.length === 0) {
    throw new NotFoundError(`Customer not found with phone: ${normalized}`);
  }
  return result.rows[0];
}

export async function getCustomerDetails(id: string): Promise<CustomerDetails> {
  const customer = await getCustomerById(id);
  const pool = getPool();

  const [billsRes, paymentsRes] = await Promise.all([
    pool.query<Bill>(
      `SELECT b.*, c.name AS customer_name, c.phone AS customer_phone
       FROM bills b
       JOIN customers c ON c.id = b.customer_id
       WHERE b.customer_id = $1
       ORDER BY b.created_at DESC`,
      [customer.id]
    ),
    pool.query<Payment>(
      `SELECT p.*, c.name AS customer_name, c.phone AS customer_phone, b.bill_number
       FROM payments p
       JOIN customers c ON c.id = p.customer_id
       LEFT JOIN bills b ON b.id = p.bill_id
       WHERE p.customer_id = $1
       ORDER BY p.created_at DESC`,
      [customer.id]
    ),
  ]);

  return {
    customer,
    bills: billsRes.rows,
    payments: paymentsRes.rows,
  };
}

export async function updateCustomer(
  id: string,
  input: {
    name?: string;
    phone?: string;
    email?: string | null;
    address?: string | null;
  }
): Promise<Customer> {
  return withTransaction(async (client) => {
    const existingRes = await client.query<Customer>(
      'SELECT * FROM customers WHERE id = $1 FOR UPDATE',
      [id]
    );
    if (existingRes.rows.length === 0) {
      throw new NotFoundError(`Customer not found: ${id}`);
    }
    const current = existingRes.rows[0];

    let validated;
    try {
      validated = validateCustomerInput({
        name: input.name !== undefined ? input.name : current.name,
        phone: input.phone !== undefined ? input.phone : current.phone,
        email: input.email !== undefined ? input.email : current.email,
        address: input.address !== undefined ? input.address : current.address,
      });
    } catch (err) {
      throw new ValidationError(err instanceof Error ? err.message : 'Invalid customer update input');
    }

    if (validated.phone !== current.phone) {
      const dup = await client.query<{ id: string }>(
        'SELECT id FROM customers WHERE phone = $1 AND id <> $2',
        [validated.phone, id]
      );
      if (dup.rows.length > 0) {
        throw new ConflictError(`Another customer already uses phone ${validated.phone}.`);
      }
    }

    const updated = await client.query<Customer>(
      `UPDATE customers
       SET name = $1, phone = $2, email = $3, address = $4, updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [validated.name, validated.phone, validated.email, validated.address, id]
    );
    return updated.rows[0];
  });
}
