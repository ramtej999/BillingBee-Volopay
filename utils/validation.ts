/**
 * Input validation utilities to ensure data integrity
 */

export const sanitizeText = (text: string | undefined | null): string => {
  if (!text) return '';
  return text.trim().replace(/[\x00-\x1F\x7F-\x9F]/g, '');
};

export const isValidPrice = (priceStr: string): boolean => {
  if (!priceStr || priceStr.trim() === '') return false;
  const num = parseFloat(priceStr);
  return !isNaN(num) && num >= 0 && Number.isFinite(num);
};

export const isValidPhoneNumber = (phoneStr: string): boolean => {
  if (!phoneStr) return false;
  const cleanPhone = phoneStr.replace(/\D/g, ''); // strip non-digits
  return cleanPhone.length >= 10 && cleanPhone.length <= 15;
};

export const validateSaleInput = (phone: string, customerName: string, productName: string, price: string, quantity: string, date?: string) => {
  if (!isValidPhoneNumber(phone)) {
    throw new Error('Invalid phone number. Must contain at least 10 digits.');
  }
  
  const cleanCustomerName = sanitizeText(customerName);
  
  const cleanProductName = sanitizeText(productName);
  if (cleanProductName.length === 0) {
    throw new Error('Product name is required');
  }
  
  if (!isValidPrice(price)) {
    throw new Error('Invalid price. Must be a positive number.');
  }

  const numQty = parseInt(quantity, 10);
  if (isNaN(numQty) || numQty < 1) {
    throw new Error('Invalid quantity. Must be at least 1.');
  }
  
  return {
    phone: phone.replace(/\D/g, ''),
    customerName: cleanCustomerName,
    productName: cleanProductName,
    price: parseFloat(price),
    quantity: numQty,
    date: date || new Date().toISOString()
  };
};

// Update to Indian Rupees (INR)
export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2
  }).format(amount);
};
