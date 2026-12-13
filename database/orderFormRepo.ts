import { getDb } from './db';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

export interface OrderFormEntry {
  id: string;
  supplier_phone: string;
  supplier_name: string;
  product_name: string;
  quantity: number;
  date: string;
}

export interface OrderFormItem {
  product_name: string;
  quantity: number;
}

/** Save a full order form (multiple items) to the database */
export const saveOrderForm = async (
  supplierPhone: string,
  supplierName: string,
  items: OrderFormItem[],
  date: string
): Promise<void> => {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const item of items) {
      await db.runAsync(
        `INSERT INTO order_forms (id, supplier_phone, supplier_name, product_name, quantity, date)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [uuidv4(), supplierPhone.trim(), supplierName.trim(), item.product_name.trim(), item.quantity, date]
      );
    }
  });
};

/** Get all order form entries (newest first) */
export const getAllOrderForms = async (): Promise<OrderFormEntry[]> => {
  const db = await getDb();
  return db.getAllAsync<OrderFormEntry>(
    `SELECT * FROM order_forms ORDER BY date DESC`
  );
};

/** Get order form entries by supplier phone */
export const getOrderFormsByPhone = async (phone: string): Promise<OrderFormEntry[]> => {
  const db = await getDb();
  return db.getAllAsync<OrderFormEntry>(
    `SELECT * FROM order_forms WHERE supplier_phone = ? ORDER BY date DESC`,
    [phone]
  );
};
