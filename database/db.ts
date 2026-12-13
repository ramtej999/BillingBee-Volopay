import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
const ENCRYPTION_KEY_NAME = 'billabee_db_key_v1';

async function getOrCreateEncryptionKey(): Promise<string> {
  const key = await SecureStore.getItemAsync(ENCRYPTION_KEY_NAME);
  if (key) return key;
  
  const newKey = uuidv4().replace(/-/g, '') + uuidv4().replace(/-/g, '');
  await SecureStore.setItemAsync(ENCRYPTION_KEY_NAME, newKey);
  return newKey;
}

export const getDb = async () => {
  if (!dbPromise) {
    dbPromise = (async () => {
      const key = await getOrCreateEncryptionKey();
      const db = await SQLite.openDatabaseAsync('billabee_sales.db', {
        useEncryptionKey: key
      } as any);
      
      // Perform migrations once inside the opening process
      await runMigrations(db);
      
      return db;
    })();
  }
  return dbPromise;
};

async function runMigrations(db: SQLite.SQLiteDatabase) {
  try {
    // Create sales table
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS sales (
        id TEXT PRIMARY KEY,
        phone_number TEXT NOT NULL,
        customer_name TEXT,
        product_name TEXT NOT NULL,
        sold_price REAL NOT NULL,
        quantity INTEGER DEFAULT 1,
        date TEXT NOT NULL
      );
    `);

    // Create dues table
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS dues (
        phone_number TEXT PRIMARY KEY,
        customer_name TEXT,
        total_due REAL DEFAULT 0,
        last_updated TEXT NOT NULL
      );
    `);

    // Create order_forms table
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS order_forms (
        id TEXT PRIMARY KEY,
        supplier_phone TEXT,
        supplier_name TEXT,
        product_name TEXT NOT NULL,
        quantity INTEGER DEFAULT 1,
        date TEXT NOT NULL
      );
    `);
    
    // Add columns if they don't exist (Migrations for older versions)
    try {
      const tableInfo = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(sales);`);
      const columnNames = tableInfo.map(c => c.name);

      if (!columnNames.includes('customer_name')) {
        await db.execAsync(`ALTER TABLE sales ADD COLUMN customer_name TEXT;`);
      }
      if (!columnNames.includes('quantity')) {
        await db.execAsync(`ALTER TABLE sales ADD COLUMN quantity INTEGER DEFAULT 1;`);
      }
    } catch (e) {
      console.log('Sales table migration check skipped or failed (likely fresh install):', e);
    }

    // Create indexes
    try {
      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_phone_number ON sales (phone_number);
        CREATE INDEX IF NOT EXISTS idx_customer_name ON sales (customer_name);
        CREATE INDEX IF NOT EXISTS idx_dues_phone ON dues (phone_number);
        CREATE INDEX IF NOT EXISTS idx_order_forms_phone ON order_forms (supplier_phone);
      `);
    } catch (e) {
      console.log('Index creation skipped or failed:', e);
    }
    
    console.log('Database migrations completed.');
  } catch (error) {
    console.error('Core Migration failed:', error);
  }
}

export const initDb = async () => {
  // This just triggers getDb to ensure it's initialized
  await getDb();
};

export const clearDatabase = async () => {
  try {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.execAsync('DELETE FROM sales;');
      await db.execAsync('DELETE FROM dues;');
    });
    console.log('Database cleared successfully.');
  } catch (error) {
    console.error('Failed to clear database:', error);
    throw error;
  }
};
