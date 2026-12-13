import type {
  ApiResponse,
  Bill,
  Customer,
  CustomerDetails,
  DashboardSummary,
  Payment,
  PaymentMethod,
  Product,
  SupplierOrder,
  SupplierOrderStatus,
} from '@billingbee/shared';

function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL as string | undefined;
  if (configured && configured.trim().length > 0) {
    return configured.replace(/\/+$/, '');
  }
  if (import.meta.env.DEV) {
    return 'http://localhost:4000';
  }
  throw new Error('VITE_API_URL is not configured for production.');
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });

  const payload = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || !payload?.success) {
    throw new Error(payload?.error || `Request failed (${res.status})`);
  }
  return payload.data as T;
}

export const api = {
  health: async () => {
    const baseUrl = getApiBaseUrl();
    const res = await fetch(`${baseUrl}/health`);
    return res.json();
  },

  getDashboard: () => request<DashboardSummary>('/api/dashboard'),

  // Customers
  listCustomers: (params?: { search?: string; has_due?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.has_due) qs.set('has_due', 'true');
    const query = qs.toString();
    return request<Customer[]>(`/api/customers${query ? `?${query}` : ''}`);
  },
  getCustomerDetails: (id: string) => request<CustomerDetails>(`/api/customers/${id}`),
  createCustomer: (body: {
    name: string;
    phone: string;
    email?: string | null;
    address?: string | null;
  }) => request<Customer>('/api/customers', { method: 'POST', body: JSON.stringify(body) }),
  updateCustomer: (
    id: string,
    body: {
      name?: string;
      phone?: string;
      email?: string | null;
      address?: string | null;
    }
  ) => request<Customer>(`/api/customers/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

  // Products
  listProducts: (params?: { search?: string; low_stock?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.low_stock) qs.set('low_stock', 'true');
    const query = qs.toString();
    return request<Product[]>(`/api/products${query ? `?${query}` : ''}`);
  },
  createProduct: (body: {
    name: string;
    sku?: string | null;
    category?: string | null;
    unit?: string | null;
    price: number;
    stock: number;
    low_stock_threshold?: number;
  }) => request<Product>('/api/products', { method: 'POST', body: JSON.stringify(body) }),
  updateProduct: (
    id: string,
    body: {
      name?: string;
      sku?: string | null;
      category?: string | null;
      unit?: string | null;
      price?: number;
      stock?: number;
      low_stock_threshold?: number;
    }
  ) => request<Product>(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  restockProduct: (id: string, quantity: number) =>
    request<Product>(`/api/products/${id}/restock`, {
      method: 'POST',
      body: JSON.stringify({ quantity }),
    }),

  // Bills
  listBills: (params?: { search?: string; payment_status?: string; customer_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.payment_status) qs.set('payment_status', params.payment_status);
    if (params?.customer_id) qs.set('customer_id', params.customer_id);
    const query = qs.toString();
    return request<Bill[]>(`/api/bills${query ? `?${query}` : ''}`);
  },
  getBill: (id: string) => request<Bill>(`/api/bills/${id}`),
  createBill: (body: {
    customer_id: string;
    items: Array<{ product_id: string; quantity: number }>;
    amount_paid?: number;
    mark_as_paid?: boolean;
    payment_method?: PaymentMethod;
    notes?: string | null;
  }) =>
    request<Bill & { customer_outstanding_due: number }>('/api/bills', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Payments
  listPayments: (params?: { customer_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.customer_id) qs.set('customer_id', params.customer_id);
    const query = qs.toString();
    return request<Payment[]>(`/api/payments${query ? `?${query}` : ''}`);
  },
  recordPayment: (body: {
    customer_id: string;
    bill_id?: string | null;
    amount: number;
    payment_method?: PaymentMethod;
    notes?: string | null;
  }) =>
    request<{
      payment: Payment;
      customer_id: string;
      customer_name: string;
      customer_phone: string;
      previous_due: number;
      remaining_due: number;
    }>('/api/payments', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Supplier Orders
  listSupplierOrders: () => request<SupplierOrder[]>('/api/supplier-orders'),
  createSupplierOrder: (body: {
    supplier_name: string;
    supplier_phone: string;
    items: Array<{ product_name: string; quantity: number }>;
    notes?: string | null;
  }) =>
    request<SupplierOrder>('/api/supplier-orders', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateSupplierOrderStatus: (id: string, status: SupplierOrderStatus) =>
    request<SupplierOrder>(`/api/supplier-orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};
