import { getDb } from './db';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

export interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
  created_at: string;
}

export const addProduct = async (name: string, price: number, stock: number): Promise<string> => {
  const db = await getDb();
  const id = uuidv4();
  const now = new Date().toISOString();
  const statement = await db.prepareAsync('INSERT INTO products (id, name, price, stock, created_at) VALUES ($id, $name, $price, $stock, $createdAt)');
  try {
    await statement.executeAsync({ $id: id, $name: name, $price: price, $stock: stock, $createdAt: now });
    return id;
  } finally {
    await statement.finalizeAsync();
  }
};

export const getProducts = async (): Promise<Product[]> => {
  const db = await getDb();
  const statement = await db.prepareAsync('SELECT * FROM products ORDER BY name ASC');
  try {
    const result = await statement.executeAsync<Product>();
    return await result.getAllAsync();
  } finally {
    await statement.finalizeAsync();
  }
};

export const updateProduct = async (id: string, name: string, price: number, stock: number): Promise<void> => {
  const db = await getDb();
  const statement = await db.prepareAsync('UPDATE products SET name = $name, price = $price, stock = $stock WHERE id = $id');
  try {
    await statement.executeAsync({ $id: id, $name: name, $price: price, $stock: stock });
  } finally {
    await statement.finalizeAsync();
  }
};

export const deleteProduct = async (id: string): Promise<void> => {
  const db = await getDb();
  const statement = await db.prepareAsync('DELETE FROM products WHERE id = $id');
  try {
    await statement.executeAsync({ $id: id });
  } finally {
    await statement.finalizeAsync();
  }
};

export const updateProductStock = async (id: string, quantityChange: number): Promise<void> => {
  const db = await getDb();
  const statement = await db.prepareAsync('UPDATE products SET stock = stock + $change WHERE id = $id');
  try {
    await statement.executeAsync({ $change: quantityChange, $id: id });
  } finally {
    await statement.finalizeAsync();
  }
};
