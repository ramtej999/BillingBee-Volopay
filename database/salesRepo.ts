import { getDb } from './db';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

export interface Sale {
  id: string;
  phone_number: string;
  customer_name?: string;
  product_name: string;
  sold_price: number;
  quantity: number;
  date: string;
}

export const addSaleEntry = async (
  phone: string, 
  customerName: string, 
  productName: string, 
  price: number, 
  quantity: number = 1,
  date?: string
): Promise<string> => {
  const db = await getDb();
  const id = uuidv4();
  const finalDate = date || new Date().toISOString();
  
  await db.runAsync(
    'INSERT INTO sales (id, phone_number, customer_name, product_name, sold_price, quantity, date) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, phone, customerName, productName, price, quantity, finalDate]
  );
  return id;
};

export const getSalesByPhone = async (phone: string): Promise<Sale[]> => {
  if (!phone) return [];
  const db = await getDb();
  return await db.getAllAsync<Sale>(
    'SELECT * FROM sales WHERE phone_number = ? ORDER BY date DESC',
    [phone]
  );
};

export const getSalesByNameOrPhone = async (query: string): Promise<Sale[]> => {
  if (!query) return [];
  const db = await getDb();
  const isPhone = /^\d+$/.test(query);
  
  if (isPhone) {
    return await db.getAllAsync<Sale>(
      'SELECT * FROM sales WHERE phone_number = ? ORDER BY date DESC',
      [query]
    );
  } else {
    return await db.getAllAsync<Sale>(
      'SELECT * FROM sales WHERE customer_name LIKE ? ORDER BY date DESC',
      [`%${query}%`]
    );
  }
};

export const getLatestNameByPhone = async (phone: string): Promise<string | null> => {
  if (!phone) return null;
  const db = await getDb();
  const row = await db.getFirstAsync<{ customer_name: string }>(
    'SELECT customer_name FROM sales WHERE phone_number = ? AND customer_name IS NOT NULL ORDER BY date DESC LIMIT 1',
    [phone]
  );
  return row?.customer_name || null;
};

export const getAllSales = async (): Promise<Sale[]> => {
  const db = await getDb();
  return await db.getAllAsync<Sale>('SELECT * FROM sales ORDER BY date DESC');
};

export interface CustomerInfo {
  phone_number: string;
  customer_name: string | null;
  last_order_date: string;
  order_count: number;
}

export const getUniqueCustomers = async (): Promise<CustomerInfo[]> => {
  const db = await getDb();
  return await db.getAllAsync<CustomerInfo>(`
    SELECT 
      phone_number, 
      customer_name, 
      MAX(date) as last_order_date, 
      COUNT(DISTINCT date(date, 'localtime')) as order_count 
    FROM sales 
    GROUP BY phone_number 
    ORDER BY CASE WHEN customer_name IS NULL OR customer_name = '' THEN 1 ELSE 0 END, customer_name ASC
  `);
};

// Helper function to optionally get unique products per user for UI filters
export const getUniqueProductsByPhone = async (phone: string): Promise<string[]> => {
  if (!phone) return [];
  const db = await getDb();
  const results = await db.getAllAsync<{ product_name: string }>(
    'SELECT DISTINCT product_name FROM sales WHERE phone_number = ? ORDER BY product_name ASC',
    [phone]
  );
  return results.map(r => r.product_name);
};

export const importSalesFromExcel = async (sales: Omit<Sale, 'id'>[]): Promise<number> => {
  const db = await getDb();
  let importedCount = 0;
  
  await db.withTransactionAsync(async () => {
    const statement = await db.prepareAsync(
      'INSERT INTO sales (id, phone_number, customer_name, product_name, sold_price, quantity, date) VALUES ($id, $phone, $name, $product, $price, $qty, $date)'
    );
    try {
      for (const sale of sales) {
        await statement.executeAsync({
          $id: uuidv4(),
          $phone: sale.phone_number,
          $name: sale.customer_name || null,
          $product: sale.product_name,
          $price: sale.sold_price,
          $qty: sale.quantity || 1,
          $date: sale.date || new Date().toISOString()
        });
        importedCount++;
      }
    } finally {
      await statement.finalizeAsync();
    }
  });
  
  return importedCount;
};

export const updateSaleEntry = async (id: string, productName: string, price: number, quantity: number): Promise<void> => {
  const db = await getDb();
  await db.runAsync(
    'UPDATE sales SET product_name = ?, sold_price = ?, quantity = ? WHERE id = ?',
    [productName, price, quantity, id]
  );
}; 

export const deleteSaleEntry = async (id: string): Promise<void> => {
  const db = await getDb();
  await db.runAsync('DELETE FROM sales WHERE id = ?', [id]);
};

export const updateCustomerNameGlobally = async (phone: string, newName: string): Promise<void> => {
  const db = await getDb();
  await db.runAsync(
    'UPDATE sales SET customer_name = ? WHERE phone_number = ?',
    [newName, phone]
  );
};

export const deleteCustomerSales = async (phone: string): Promise<void> => {
  const db = await getDb();
  await db.runAsync('DELETE FROM sales WHERE phone_number = ?', [phone]);
};
