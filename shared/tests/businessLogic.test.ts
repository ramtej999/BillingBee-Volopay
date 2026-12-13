
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateBillPaymentBreakdown,
  calculateBillSubtotal,
  calculateLineTotal,
  calculateRemainingDueAfterPayment,
  isLowStock,
  isValidPrice,
  isValidPositiveAmount,
  validateCustomerInput,
  validateProductInput,
} from '../src/index.ts';

test('validateCustomerInput normalizes phone and validates required fields', () => {
  const c = validateCustomerInput({
    name: '  Aarav Sharma ',
    phone: '+91 98765-43210',
    email: 'aarav@example.com',
  });

  assert.equal(c.name, 'Aarav Sharma');
  assert.equal(c.phone, '919876543210');
  assert.equal(c.email, 'aarav@example.com');

  assert.throws(() =>
    validateCustomerInput({ name: 'Test', phone: '12345' })
  );

  assert.throws(() =>
    validateCustomerInput({ name: '   ', phone: '9876543210' })
  );
});

test('validateProductInput validates price, stock, and threshold', () => {
  const p = validateProductInput({
    name: 'Paracetamol 500mg',
    price: 35.5,
    stock: 25,
    low_stock_threshold: 5,
  });

  assert.equal(p.price, 35.5);
  assert.equal(p.stock, 25);
  assert.equal(p.low_stock_threshold, 5);

  assert.throws(() =>
    validateProductInput({ name: 'Bad', price: -5, stock: 1 })
  );

  assert.throws(() =>
    validateProductInput({ name: 'Bad', price: 10, stock: -1 })
  );

  assert.throws(() =>
    validateProductInput({ name: 'Bad', price: '100abc', stock: 1 })
  );
});

test('price and payment amount validation rejects invalid numeric strings', () => {
  assert.equal(isValidPrice('100'), true);
  assert.equal(isValidPrice('99.50'), true);
  assert.equal(isValidPrice('100abc'), false);
  assert.equal(isValidPrice('abc100'), false);
  assert.equal(isValidPrice('-10'), false);

  assert.equal(isValidPositiveAmount('250'), true);
  assert.equal(isValidPositiveAmount('25.50'), true);
  assert.equal(isValidPositiveAmount('25xyz'), false);
  assert.equal(isValidPositiveAmount('abc'), false);
  assert.equal(isValidPositiveAmount('0'), false);
  assert.equal(isValidPositiveAmount('-5'), false);
});

test('server-side billing totals and payment breakdown handle paid, partial, and unpaid', () => {
  assert.equal(calculateLineTotal(19.99, 3), 59.97);

  const subtotal = calculateBillSubtotal([
    { unit_price: 35.5, quantity: 2 },
    { unit_price: 12.25, quantity: 3 },
  ]);

  assert.equal(subtotal, 107.75);

  const unpaid = calculateBillPaymentBreakdown(107.75, 50, 0, false);
  assert.equal(unpaid.payment_status, 'unpaid');
  assert.equal(unpaid.balance_due, 107.75);
  assert.equal(unpaid.new_customer_due, 157.75);

  const partial = calculateBillPaymentBreakdown(107.75, 50, 40, false);
  assert.equal(partial.payment_status, 'partial');
  assert.equal(partial.balance_due, 67.75);
  assert.equal(partial.new_customer_due, 117.75);

  const full = calculateBillPaymentBreakdown(107.75, 50, undefined, true);
  assert.equal(full.payment_status, 'paid');
  assert.equal(full.amount_paid, 107.75);
  assert.equal(full.balance_due, 0);
  assert.equal(full.new_customer_due, 50);

  assert.throws(() =>
    calculateBillPaymentBreakdown(100, 20, 150, false)
  );
});

test('calculateRemainingDueAfterPayment prevents overpayments and zero-due payments', () => {
  assert.equal(calculateRemainingDueAfterPayment(250, 100), 150);
  assert.equal(calculateRemainingDueAfterPayment(250, 250), 0);

  assert.throws(() => calculateRemainingDueAfterPayment(0, 10));
  assert.throws(() => calculateRemainingDueAfterPayment(100, 101));
  assert.throws(() => calculateRemainingDueAfterPayment(100, 0));
});

test('isLowStock flags stock at or below threshold', () => {
  assert.equal(isLowStock(10, 10), true);
  assert.equal(isLowStock(11, 10), false);
  assert.equal(isLowStock(0, 5), true);
});
