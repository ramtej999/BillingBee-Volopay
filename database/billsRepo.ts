import { getDb } from './db';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';
import { updateProductStock } from './productsRepo';

export interface BillItem {
  id: string;
  bill_id: string;
  product_id: string;
  quantity: number;
  price: number;
  product_name?: string; // For joins
}

export interface Bill {
  id: string;
  total_amount: number;
  created_at: string;
  items?: BillItem[];
}

export const createBill = async (items: { product_id: string; quantity: number; price: number }[], totalAmount: number): Promise<string> => {
  const db = await getDb();
  const billId = uuidv4();
  const now = new Date().toISOString();

  // Execute inside a transaction to ensure all or nothing
  try {
    await db.withTransactionAsync(async () => {
      const insertBill = await db.prepareAsync('INSERT INTO bills (id, total_amount, created_at) VALUES ($id, $totalAmount, $createdAt)');
      await insertBill.executeAsync({ $id: billId, $totalAmount: totalAmount, $createdAt: now });
      await insertBill.finalizeAsync();

      const insertItem = await db.prepareAsync('INSERT INTO bill_items (id, bill_id, product_id, quantity, price) VALUES ($id, $billId, $productId, $quantity, $price)');
      
      for (const item of items) {
        await insertItem.executeAsync({
          $id: uuidv4(),
          $billId: billId,
          $productId: item.product_id,
          $quantity: item.quantity,
          $price: item.price
        });
        // Deduct stock
        await updateProductStock(item.product_id, -item.quantity);
      }
      await insertItem.finalizeAsync();
    });
    return billId;
  } catch (error) {
    console.error('Error creating bill', error);
    throw new Error('Failed to create bill. Ensure input data is valid and stock is available.');
  }
};

export const getBills = async (): Promise<Bill[]> => {
  const db = await getDb();
  const statement = await db.prepareAsync('SELECT * FROM bills ORDER BY created_at DESC');
  try {
    const result = await statement.executeAsync<Bill>();
    return await result.getAllAsync();
  } finally {
    await statement.finalizeAsync();
  }
};

export const getBillItems = async (billId: string): Promise<BillItem[]> => {
  const db = await getDb();
  const statement = await db.prepareAsync(`
    SELECT bi.*, p.name as product_name 
    FROM bill_items bi
    JOIN products p ON bi.product_id = p.id
    WHERE bi.bill_id = $billId
  `);
  try {
    const result = await statement.executeAsync<BillItem>({ $billId: billId });
    return await result.getAllAsync();
  } finally {
    await statement.finalizeAsync();
  }
};
