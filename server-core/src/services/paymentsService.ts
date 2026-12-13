import {
  Bill,
  Customer,
  Payment,
  PaymentMethod,
  PaymentStatus,
  calculateRemainingDueAfterPayment,
  normalizePhone,
  roundCurrency,
  sanitizeText,
} from '@billingbee/shared';
import { getPool, withTransaction } from '../db';
import { NotFoundError, ValidationError } from '../errors';

export interface RecordPaymentInput {
  customer_id?: string;
  customer_phone?: string;
  bill_id?: string | null;
  amount: number;
  payment_method?: PaymentMethod;
  notes?: string | null;
}

export interface RecordPaymentResult {
  payment: Payment;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  previous_due: number;
  remaining_due: number;
}

export interface CustomerDuesSummary {
  customer: Customer;
  outstanding_due: number;
  unpaid_bills: Bill[];
  recent_bills: Bill[];
  payments: Payment[];
}

export async function recordPayment(input: RecordPaymentInput): Promise<RecordPaymentResult> {
  const paymentMethod: PaymentMethod = input.payment_method || 'cash';
  const notes = sanitizeText(input.notes) || null;
  const billId = input.bill_id ? sanitizeText(input.bill_id) : null;

  return withTransaction(async (client) => {
    let customerRes;
    if (input.customer_id) {
      customerRes = await client.query<Customer>(
        'SELECT * FROM customers WHERE id = $1 FOR UPDATE',
        [sanitizeText(input.customer_id)]
      );
    } else if (input.customer_phone) {
      const phone = normalizePhone(input.customer_phone);
      if (!phone) {
        throw new ValidationError('Valid customer phone number is required.');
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

    let remainingDue: number;
    try {
      remainingDue = calculateRemainingDueAfterPayment(customer.outstanding_due, input.amount);
    } catch (err) {
      throw new ValidationError(err instanceof Error ? err.message : 'Invalid payment amount');
    }

    const amount = roundCurrency(input.amount);

    if (billId) {
      const billRes = await client.query<Bill>(
        'SELECT * FROM bills WHERE id = $1 AND customer_id = $2 FOR UPDATE',
        [billId, customer.id]
      );
      if (billRes.rows.length === 0) {
        throw new NotFoundError(`Bill ${billId} not found for this customer.`);
      }
    }

    // Insert payment record
    const paymentRes = await client.query<Payment>(
      `INSERT INTO payments (customer_id, bill_id, amount, payment_method, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [customer.id, billId, amount, paymentMethod, notes]
    );
    const payment = paymentRes.rows[0];

    // Update customer outstanding due
    await client.query(
      'UPDATE customers SET outstanding_due = $1, updated_at = NOW() WHERE id = $2',
      [remainingDue, customer.id]
    );

    // Allocate payment toward open bills so bill statuses remain consistent
    let toAllocate = amount;
    if (billId) {
      const targetBillRes = await client.query<Bill>(
        'SELECT * FROM bills WHERE id = $1',
        [billId]
      );
      const targetBill = targetBillRes.rows[0];
      if (targetBill && targetBill.balance_due > 0) {
        const applied = roundCurrency(Math.min(toAllocate, targetBill.balance_due));
        const newPaid = roundCurrency(targetBill.amount_paid + applied);
        const newBalance = roundCurrency(Math.max(0, targetBill.balance_due - applied));
        const newStatus: PaymentStatus = newBalance === 0 ? 'paid' : 'partial';
        await client.query(
          'UPDATE bills SET amount_paid = $1, balance_due = $2, payment_status = $3 WHERE id = $4',
          [newPaid, newBalance, newStatus, targetBill.id]
        );
        toAllocate = roundCurrency(toAllocate - applied);
      }
    }

    if (toAllocate > 0) {
      const openBillsRes = await client.query<Bill>(
        `SELECT * FROM bills
         WHERE customer_id = $1 AND balance_due > 0
         ORDER BY created_at ASC
         FOR UPDATE`,
        [customer.id]
      );

      for (const bill of openBillsRes.rows) {
        if (toAllocate <= 0) break;
        const applied = roundCurrency(Math.min(toAllocate, bill.balance_due));
        const newPaid = roundCurrency(bill.amount_paid + applied);
        const newBalance = roundCurrency(Math.max(0, bill.balance_due - applied));
        const newStatus: PaymentStatus = newBalance === 0 ? 'paid' : 'partial';
        await client.query(
          'UPDATE bills SET amount_paid = $1, balance_due = $2, payment_status = $3 WHERE id = $4',
          [newPaid, newBalance, newStatus, bill.id]
        );
        toAllocate = roundCurrency(toAllocate - applied);
      }
    }

    return {
      payment: {
        ...payment,
        customer_name: customer.name,
        customer_phone: customer.phone,
      },
      customer_id: customer.id,
      customer_name: customer.name,
      customer_phone: customer.phone,
      previous_due: customer.outstanding_due,
      remaining_due: remainingDue,
    };
  });
}

export async function listPayments(filters?: {
  customer_id?: string;
  limit?: number;
}): Promise<Payment[]> {
  const pool = getPool();
  const params: unknown[] = [];
  let whereClause = '';

  if (filters?.customer_id) {
    params.push(filters.customer_id);
    whereClause = `WHERE p.customer_id = $${params.length}`;
  }

  const limit = Math.min(Math.max(filters?.limit || 100, 1), 300);
  params.push(limit);

  const res = await pool.query<Payment>(
    `SELECT p.*, c.name AS customer_name, c.phone AS customer_phone, b.bill_number
     FROM payments p
     JOIN customers c ON c.id = p.customer_id
     LEFT JOIN bills b ON b.id = p.bill_id
     ${whereClause}
     ORDER BY p.created_at DESC
     LIMIT $${params.length}`,
    params
  );
  return res.rows;
}

export async function getCustomerDues(input: {
  customer_id?: string;
  customer_phone?: string;
}): Promise<CustomerDuesSummary> {
  const pool = getPool();
  let customerRes;

  if (input.customer_id) {
    customerRes = await pool.query<Customer>(
      'SELECT * FROM customers WHERE id = $1',
      [sanitizeText(input.customer_id)]
    );
  } else if (input.customer_phone) {
    const phone = normalizePhone(input.customer_phone);
    if (!phone) {
      throw new ValidationError('Valid customer phone number is required.');
    }
    customerRes = await pool.query<Customer>(
      'SELECT * FROM customers WHERE phone = $1',
      [phone]
    );
  } else {
    throw new ValidationError('Either customer_id or customer_phone is required.');
  }

  if (customerRes.rows.length === 0) {
    throw new NotFoundError('Customer not found.');
  }
  const customer = customerRes.rows[0];

  const [unpaidRes, recentRes, paymentsRes] = await Promise.all([
    pool.query<Bill>(
      `SELECT * FROM bills
       WHERE customer_id = $1 AND balance_due > 0
       ORDER BY created_at DESC`,
      [customer.id]
    ),
    pool.query<Bill>(
      `SELECT * FROM bills
       WHERE customer_id = $1
       ORDER BY created_at DESC
       LIMIT 10`,
      [customer.id]
    ),
    pool.query<Payment>(
      `SELECT p.*, b.bill_number
       FROM payments p
       LEFT JOIN bills b ON b.id = p.bill_id
       WHERE p.customer_id = $1
       ORDER BY p.created_at DESC
       LIMIT 20`,
      [customer.id]
    ),
  ]);

  return {
    customer,
    outstanding_due: customer.outstanding_due,
    unpaid_bills: unpaidRes.rows,
    recent_bills: recentRes.rows,
    payments: paymentsRes.rows,
  };
}
