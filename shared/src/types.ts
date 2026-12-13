export type PaymentStatus = 'paid' | 'partial' | 'unpaid';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'other';
export type SupplierOrderStatus = 'pending' | 'ordered' | 'received' | 'cancelled';

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
  outstanding_due: number;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string | null;
  category: string | null;
  unit: string;
  price: number;
  stock: number;
  low_stock_threshold: number;
  created_at: string;
  updated_at: string;
}

export interface BillItem {
  id: string;
  bill_id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface Bill {
  id: string;
  bill_number: string;
  customer_id: string;
  customer_name?: string;
  customer_phone?: string;
  total_amount: number;
  amount_paid: number;
  balance_due: number;
  payment_status: PaymentStatus;
  notes: string | null;
  created_at: string;
  items?: BillItem[];
}

export interface Payment {
  id: string;
  customer_id: string;
  customer_name?: string;
  customer_phone?: string;
  bill_id: string | null;
  bill_number?: string | null;
  amount: number;
  payment_method: PaymentMethod;
  notes: string | null;
  created_at: string;
}

export interface SupplierOrderItem {
  id: string;
  order_id: string;
  product_name: string;
  quantity: number;
}

export interface SupplierOrder {
  id: string;
  supplier_name: string;
  supplier_phone: string;
  status: SupplierOrderStatus;
  notes: string | null;
  created_at: string;
  items?: SupplierOrderItem[];
}

export interface InventoryMovement {
  id: string;
  product_id: string;
  product_name?: string;
  change_qty: number;
  reason: 'initial' | 'restock' | 'sale' | 'adjustment';
  reference_id: string | null;
  created_at: string;
}

export interface DashboardSummary {
  total_sales: number;
  total_bills: number;
  total_customers: number;
  total_products: number;
  low_stock_count: number;
  outstanding_dues: number;
  low_stock_products: Product[];
  recent_bills: Bill[];
  recent_payments: Payment[];
}

export interface CustomerDetails {
  customer: Customer;
  bills: Bill[];
  payments: Payment[];
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  details?: unknown;
}
