import { PaymentStatus } from './types';

/**
 * Shared financial and inventory calculations for BillingBee.
 * All monetary amounts are rounded to 2 decimal places to avoid floating-point drift.
 */

export const roundCurrency = (value: number): number => {
  return Math.round((value + Number.EPSILON) * 100) / 100;
};

export const calculateLineTotal = (unitPrice: number, quantity: number): number => {
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new Error('Unit price must be a non-negative number.');
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error('Quantity must be an integer >= 1.');
  }
  return roundCurrency(unitPrice * quantity);
};

export const calculateBillSubtotal = (
  items: Array<{ unit_price: number; quantity: number }>
): number => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('A bill must include at least one item.');
  }
  const total = items.reduce(
    (sum, item) => sum + calculateLineTotal(item.unit_price, item.quantity),
    0
  );
  return roundCurrency(total);
};

export interface BillPaymentBreakdown {
  total_amount: number;
  amount_paid: number;
  balance_due: number;
  payment_status: PaymentStatus;
  new_customer_due: number;
}

/**
 * Preserves BillingBee's mobile billing semantics:
 * - If paid_amount >= total_amount, any excess reduces previous_due (clamped at 0).
 * - If paid_amount < total_amount, the remaining bill balance is added to previous_due.
 */
export const calculateBillPaymentBreakdown = (
  totalAmount: number,
  previousDue: number,
  amountPaidInput?: number,
  markAsPaid?: boolean
): BillPaymentBreakdown => {
  const total_amount = roundCurrency(totalAmount);
  const safePrevDue = roundCurrency(Math.max(0, previousDue));

  let amount_paid = 0;
  if (amountPaidInput !== undefined && amountPaidInput !== null) {
    if (!Number.isFinite(amountPaidInput) || amountPaidInput < 0) {
      throw new Error('Paid amount must be a non-negative number.');
    }
    amount_paid = roundCurrency(amountPaidInput);
  } else if (markAsPaid) {
    amount_paid = total_amount;
  }

  const maxPayable = roundCurrency(total_amount + safePrevDue);
  if (amount_paid > maxPayable) {
    throw new Error(
      `Paid amount (${amount_paid.toFixed(2)}) exceeds total bill plus previous due (${maxPayable.toFixed(2)}).`
    );
  }

  const appliedToBill = Math.min(amount_paid, total_amount);
  const balance_due = roundCurrency(Math.max(0, total_amount - appliedToBill));

  let payment_status: PaymentStatus = 'unpaid';
  if (balance_due === 0 && total_amount > 0) {
    payment_status = 'paid';
  } else if (appliedToBill > 0) {
    payment_status = 'partial';
  } else if (total_amount === 0) {
    payment_status = 'paid';
  }

  const new_customer_due = roundCurrency(Math.max(0, safePrevDue + total_amount - amount_paid));

  return {
    total_amount,
    amount_paid,
    balance_due,
    payment_status,
    new_customer_due,
  };
};

export const calculateRemainingDueAfterPayment = (
  currentDue: number,
  paymentAmount: number
): number => {
  if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
    throw new Error('Payment amount must be greater than 0.');
  }
  const safeDue = roundCurrency(Math.max(0, currentDue));
  const amount = roundCurrency(paymentAmount);
  if (safeDue === 0) {
    throw new Error('Customer has no outstanding dues to pay.');
  }
  if (amount > safeDue) {
    throw new Error(
      `Payment amount (${amount.toFixed(2)}) exceeds customer's outstanding due (${safeDue.toFixed(2)}).`
    );
  }
  return roundCurrency(safeDue - amount);
};

export const isLowStock = (stock: number, threshold: number = 10): boolean => {
  return stock <= threshold;
};
