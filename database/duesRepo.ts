import { getDb } from './db';

export interface DueRecord {
  phone_number: string;
  customer_name: string | null;
  total_due: number;
  last_updated: string;
}

/**
 * Get the current total due for a customer
 */
export const getCustomerDue = async (phone: string): Promise<number> => {
  const db = await getDb();
  const result = await db.getFirstAsync<DueRecord>(
    'SELECT total_due FROM dues WHERE phone_number = ?',
    [phone]
  );
  return result ? result.total_due : 0;
};

/**
 * Update (add or subtract) from a customer's total due
 */
export const updateCustomerDue = async (phone: string, name: string | null, amountChange: number) => {
  const db = await getDb();
  const current = await getCustomerDue(phone);
  const newTotal = current + amountChange;
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO dues (phone_number, customer_name, total_due, last_updated)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(phone_number) DO UPDATE SET
       customer_name = COALESCE(?, customer_name),
       total_due = ?,
       last_updated = ?`,
    [phone, name, newTotal, now, name, newTotal, now]
  );
};

/**
 * Clear or set a specific due amount (repayment)
 */
export const setCustomerDue = async (phone: string, name: string | null, absoluteAmount: number) => {
  const db = await getDb();
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO dues (phone_number, customer_name, total_due, last_updated)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(phone_number) DO UPDATE SET
       customer_name = COALESCE(?, customer_name),
       total_due = ?,
       last_updated = ?`,
    [phone, name, absoluteAmount, now, name, absoluteAmount, now]
  );
};

/**
 * Get all customers with pending dues
 */
export const getAllDues = async (): Promise<DueRecord[]> => {
  const db = await getDb();
  return await db.getAllAsync<DueRecord>(
    'SELECT * FROM dues WHERE total_due > 0 ORDER BY customer_name ASC'
  );
};

/**
 * Search dues by name or phone
 */
export const searchDues = async (query: string): Promise<DueRecord[]> => {
  const db = await getDb();
  const searchTerm = `%${query}%`;
  return await db.getAllAsync<DueRecord>(
    `SELECT * FROM dues 
     WHERE (phone_number LIKE ? OR customer_name LIKE ?) 
     AND total_due > 0 
     ORDER BY customer_name ASC`,
    [searchTerm, searchTerm]
  );
};
