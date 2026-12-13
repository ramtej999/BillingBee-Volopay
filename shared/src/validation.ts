
/**
 * Shared validation and formatting utilities preserved from BillingBee's
 * mobile validation logic (`utils/validation.ts`) and extended for web, API, and MCP.
 */

export const sanitizeText = (text: string | undefined | null): string => {
  if (!text) return '';
  return text.trim().replace(/[\x00-\x1F\x7F-\x9F]/g, '');
};

export const normalizePhone = (phoneStr: string): string => {
  return (phoneStr || '').replace(/\D/g, '');
};

export const isValidPhoneNumber = (phoneStr: string): boolean => {
  if (!phoneStr) return false;
  const cleanPhone = normalizePhone(phoneStr);
  return cleanPhone.length >= 10 && cleanPhone.length <= 15;
};

export const isValidPrice = (priceVal: string | number): boolean => {
  if (priceVal === '' || priceVal === null || priceVal === undefined) return false;
  const num = typeof priceVal === 'number' ? priceVal : Number(priceVal);
  return Number.isFinite(num) && num >= 0;
};

export const isValidPositiveAmount = (val: string | number): boolean => {
  if (val === '' || val === null || val === undefined) return false;
  const num = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(num) && num > 0;
};

export const isValidNonNegativeInt = (val: string | number): boolean => {
  if (val === '' || val === null || val === undefined) return false;
  const num = typeof val === 'number' ? val : Number(val);
  return Number.isInteger(num) && num >= 0;
};

export const isValidPositiveInt = (val: string | number): boolean => {
  if (val === '' || val === null || val === undefined) return false;
  const num = typeof val === 'number' ? val : Number(val);
  return Number.isInteger(num) && num >= 1;
};

export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);
};

export interface ValidatedCustomerInput {
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
}

export const validateCustomerInput = (input: {
  name?: string;
  phone?: string;
  email?: string | null;
  address?: string | null;
}): ValidatedCustomerInput => {
  const name = sanitizeText(input.name);
  if (name.length === 0) {
    throw new Error('Customer name is required.');
  }
  if (!input.phone || !isValidPhoneNumber(input.phone)) {
    throw new Error('Invalid phone number. Must contain 10 to 15 digits.');
  }
  const phone = normalizePhone(input.phone);

  const rawEmail = sanitizeText(input.email);
  let email: string | null = null;
  if (rawEmail.length > 0) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      throw new Error('Invalid email address format.');
    }
    email = rawEmail;
  }

  const rawAddress = sanitizeText(input.address);
  const address = rawAddress.length > 0 ? rawAddress : null;

  return { name, phone, email, address };
};

export interface ValidatedProductInput {
  name: string;
  sku: string | null;
  category: string | null;
  unit: string;
  price: number;
  stock: number;
  low_stock_threshold: number;
}

export const validateProductInput = (input: {
  name?: string;
  sku?: string | null;
  category?: string | null;
  unit?: string | null;
  price?: number | string;
  stock?: number | string;
  low_stock_threshold?: number | string;
}): ValidatedProductInput => {
  const name = sanitizeText(input.name);
  if (name.length === 0) {
    throw new Error('Product name is required.');
  }

  if (input.price === undefined || !isValidPrice(input.price)) {
    throw new Error('Invalid price. Must be a non-negative number.');
  }
  const price = Math.round(Number(input.price) * 100) / 100;

  const stockRaw = input.stock ?? 0;
  if (!isValidNonNegativeInt(stockRaw)) {
    throw new Error('Invalid stock quantity. Must be a whole number >= 0.');
  }
  const stock = Number(stockRaw);

  const thresholdRaw = input.low_stock_threshold ?? 10;
  if (!isValidNonNegativeInt(thresholdRaw)) {
    throw new Error('Invalid low-stock threshold. Must be a whole number >= 0.');
  }
  const low_stock_threshold = Number(thresholdRaw);

  const rawSku = sanitizeText(input.sku);
  const rawCategory = sanitizeText(input.category);
  const rawUnit = sanitizeText(input.unit);

  return {
    name,
    sku: rawSku.length > 0 ? rawSku : null,
    category: rawCategory.length > 0 ? rawCategory : null,
    unit: rawUnit.length > 0 ? rawUnit : 'unit',
    price,
    stock,
    low_stock_threshold,
  };
};
