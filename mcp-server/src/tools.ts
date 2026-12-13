import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  addCustomer,
  listCustomers,
  addProduct,
  listProducts,
  createBill,
  listBills,
  recordPayment,
  getCustomerDues,
} from '@billingbee/core';

function okResult(data: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify({ success: true, data }, null, 2),
      },
    ],
  };
}

function errorResult(err: unknown) {
  const message = err instanceof Error ? err.message : 'Unexpected error occurred.';
  return {
    isError: true,
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify({ success: false, error: message }, null, 2),
      },
    ],
  };
}

export function createBillingBeeMcpServer(): McpServer {
  const server = new McpServer({
    name: 'billingbee-mcp',
    version: '1.0.0',
  });

  // 1. add_customer
  server.tool(
    'add_customer',
    'Create a new medical shop customer in NeonDB PostgreSQL.',
    {
      name: z.string().min(1).describe('Full name of the customer'),
      phone: z.string().min(10).describe('10 to 15 digit phone number'),
      email: z.string().email().optional().describe('Optional email address'),
      address: z.string().optional().describe('Optional customer address'),
    },
    async (args) => {
      try {
        const customer = await addCustomer({
          name: args.name,
          phone: args.phone,
          email: args.email ?? null,
          address: args.address ?? null,
        });
        return okResult(customer);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 2. list_customers
  server.tool(
    'list_customers',
    'Retrieve customers from NeonDB with optional search or outstanding-due filtering.',
    {
      search: z.string().optional().describe('Optional search term matching name, phone, or email'),
      has_due: z.boolean().optional().describe('If true, return only customers with outstanding dues > 0'),
    },
    async (args) => {
      try {
        const customers = await listCustomers({
          search: args.search,
          has_due: args.has_due,
        });
        return okResult({ count: customers.length, customers });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 3. add_product
  server.tool(
    'add_product',
    'Add a new product / medicine to BillingBee inventory in NeonDB.',
    {
      name: z.string().min(1).describe('Product or medicine name'),
      price: z.number().min(0).describe('Unit selling price in INR'),
      stock: z.number().int().min(0).default(0).describe('Initial stock quantity (integer >= 0)'),
      unit: z.string().optional().describe('Unit label, e.g. strip, bottle, box, tablet'),
      category: z.string().optional().describe('Product category, e.g. Analgesics, Antibiotics'),
      sku: z.string().optional().describe('Optional unique SKU code'),
      low_stock_threshold: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe('Threshold for low-stock alerts (default 10)'),
    },
    async (args) => {
      try {
        const product = await addProduct({
          name: args.name,
          price: args.price,
          stock: args.stock,
          unit: args.unit ?? 'unit',
          category: args.category ?? null,
          sku: args.sku ?? null,
          low_stock_threshold: args.low_stock_threshold ?? 10,
        });
        return okResult(product);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 4. list_products
  server.tool(
    'list_products',
    'Retrieve products and current stock levels from NeonDB.',
    {
      search: z.string().optional().describe('Optional search term matching product name, SKU, or category'),
      low_stock_only: z
        .boolean()
        .optional()
        .describe('If true, return only products at or below their low-stock threshold'),
    },
    async (args) => {
      try {
        const products = await listProducts({
          search: args.search,
          low_stock_only: args.low_stock_only,
        });
        return okResult({ count: products.length, products });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 5. create_bill
  server.tool(
    'create_bill',
    'Create a customer bill in a NeonDB transaction: validates stock, computes totals on the server, deducts inventory, and updates customer dues.',
    {
      customer_id: z.string().optional().describe('UUID of the customer (or provide customer_phone)'),
      customer_phone: z.string().optional().describe('Phone number of the customer if customer_id is not provided'),
      items: z
        .array(
          z.object({
            product_id: z.string().optional().describe('UUID of the product (or provide product_name)'),
            product_name: z.string().optional().describe('Exact product name if product_id is not provided'),
            quantity: z.number().int().min(1).describe('Quantity to purchase (integer >= 1)'),
          })
        )
        .min(1)
        .describe('List of products and quantities to bill'),
      amount_paid: z
        .number()
        .min(0)
        .optional()
        .describe('Amount paid immediately in INR. Omit if mark_as_paid is true or if unpaid credit.'),
      mark_as_paid: z
        .boolean()
        .optional()
        .describe('If true and amount_paid is omitted, marks the entire bill as paid.'),
      payment_method: z
        .enum(['cash', 'upi', 'card', 'bank_transfer', 'other'])
        .optional()
        .describe('Payment method if paid immediately (default: cash)'),
      notes: z.string().optional().describe('Optional bill notes'),
    },
    async (args) => {
      try {
        const bill = await createBill({
          customer_id: args.customer_id,
          customer_phone: args.customer_phone,
          items: args.items,
          amount_paid: args.amount_paid,
          mark_as_paid: args.mark_as_paid,
          payment_method: args.payment_method,
          notes: args.notes ?? null,
        });
        return okResult(bill);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 6. list_bills
  server.tool(
    'list_bills',
    'Retrieve saved bills from NeonDB including customer info and line items.',
    {
      customer_id: z.string().optional().describe('Filter bills by customer UUID'),
      search: z.string().optional().describe('Search by bill number, customer name, or phone'),
      payment_status: z
        .enum(['paid', 'partial', 'unpaid'])
        .optional()
        .describe('Filter by payment status'),
      limit: z.number().int().min(1).max(100).optional().describe('Maximum bills to return (default 50)'),
    },
    async (args) => {
      try {
        const bills = await listBills({
          customer_id: args.customer_id,
          search: args.search,
          payment_status: args.payment_status,
          limit: args.limit,
        });
        return okResult({ count: bills.length, bills });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 7. record_payment
  server.tool(
    'record_payment',
    'Record a payment from a customer in NeonDB and update their outstanding balance atomically.',
    {
      customer_id: z.string().optional().describe('UUID of the customer (or provide customer_phone)'),
      customer_phone: z.string().optional().describe('Customer phone if customer_id is not provided'),
      amount: z.number().positive().describe('Payment amount in INR (must be > 0 and <= outstanding due)'),
      bill_id: z.string().optional().describe('Optional specific bill UUID to apply payment toward'),
      payment_method: z
        .enum(['cash', 'upi', 'card', 'bank_transfer', 'other'])
        .optional()
        .describe('Payment method (default: cash)'),
      notes: z.string().optional().describe('Optional payment reference or note'),
    },
    async (args) => {
      try {
        const result = await recordPayment({
          customer_id: args.customer_id,
          customer_phone: args.customer_phone,
          bill_id: args.bill_id ?? null,
          amount: args.amount,
          payment_method: args.payment_method,
          notes: args.notes ?? null,
        });
        return okResult(result);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 8. get_customer_dues
  server.tool(
    'get_customer_dues',
    'Retrieve a customer’s current outstanding balance along with unpaid/recent bills and payment history.',
    {
      customer_id: z.string().optional().describe('UUID of the customer (or provide customer_phone)'),
      customer_phone: z.string().optional().describe('Customer phone if customer_id is not provided'),
    },
    async (args) => {
      try {
        const summary = await getCustomerDues({
          customer_id: args.customer_id,
          customer_phone: args.customer_phone,
        });
        return okResult(summary);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  return server;
}
