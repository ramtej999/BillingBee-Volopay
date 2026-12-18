# BillingBee – Business Management Platform

**BillingBee** is a full-stack medical shop and small-business management platform built for the **Volopay Product & Technology Assignment**. It adapts the original BillingBee Expo/React Native mobile application into a cloud-backed web platform powered by **NeonDB PostgreSQL**, a **Node.js + TypeScript REST API**, a **React + TypeScript web dashboard**, and an external **Model Context Protocol (MCP) server** that lets **Claude** create, retrieve, and update real business records on the exact same database.

> **Important Architectural Principle:** BillingBee contains **zero embedded AI APIs, LLM SDKs, or inference calls** (no OpenAI, Anthropic, Gemini, Groq, or local models inside the application). All AI-assisted interactions happen externally through **Claude** connecting to BillingBee's remote MCP server.

---

## Table of Contents

- [1. Project Overview](#1-project-overview)
- [2. Key Features](#2-key-features)
- [3. Technology Stack](#3-technology-stack)
- [4. System Architecture](#4-system-architecture)
- [5. Project Folder Structure](#5-project-folder-structure)
- [6. Installation and Setup](#6-installation-and-setup)
- [7. Environment Variables](#7-environment-variables)
- [8. API Documentation](#8-api-documentation)
- [9. MCP Server Integration](#9-mcp-server-integration)
- [10. Database Design](#10-database-design)
- [11. Deployment](#11-deployment)
- [12. Security Considerations](#12-security-considerations)
- [13. Important Notes and Limitations](#13-important-notes-and-limitations)
- [14. Future Improvements](#14-future-improvements)
- [15. Author and Acknowledgement](#15-author-and-acknowledgement)

---

## 1. Project Overview

### Business Problem
Medical shops and local retail pharmacies frequently manage customer credit ("dues"), multi-item bills, partial repayments, stock levels, and supplier restock orders in disconnected spreadsheets or device-local storage. When records live only on a single device, staff cannot manage inventory from a browser or interact with live shop data through an external assistant like Claude.

### Solution
BillingBee unifies shop operations around a **single cloud PostgreSQL database (NeonDB)** while preserving the original mobile application intact:

- **Web Dashboard (`web/`)**: Store staff manage dashboard metrics, customers, products and stock levels, multi-item bills, repayments, customer dues, and supplier orders directly from a desktop or mobile browser.
- **External AI via MCP (`mcp-server/`)**: Claude connects remotely over HTTPS to BillingBee's MCP server using Bearer token authentication and invokes structured tools (`add_customer`, `create_bill`, `record_payment`, etc.).
- **Shared Core (`shared/` & `server-core/`)**: Both the REST API and MCP server invoke the same server-side validation, financial calculations, and transactional PostgreSQL services—ensuring any record created or updated in Claude immediately reflects on the web dashboard and vice versa.

---

## 2. Key Features

Only implemented features are listed below:

- **Live Business Dashboard**: Displays total sales, total bill count, total customers, total products, low-stock alert count, total outstanding dues, recent bills, low-stock product list, and recent payments.
- **Customer Management**: Create, search, and edit customers (name, normalized phone number, email, address), inspect full purchase/bill and payment history, and track outstanding due balances.
- **Product & Inventory Management**: Add and edit products (name, SKU, category, unit, selling price, stock quantity, low-stock threshold), filter low-stock items, restock inventory, and record inventory movements (`initial`, `restock`, `sale`, `adjustment`).
- **Multi-Item Sales & Billing**: Create bills linked to a customer with multiple line items; server-side ACID transactions verify stock availability, compute line and bill totals, deduct inventory, record immediate payments (full, partial, or unpaid credit), and update customer dues.
- **Payments & Outstanding Dues**: View customers with pending balances, record payments (full or partial, with cash/UPI/card/bank transfer/other methods), allocate repayments across open bills, and view complete payment history.
- **Supplier Orders**: Create and track supplier restock orders with multiple items and status updates (`pending`, `ordered`, `received`, `cancelled`).
- **Responsive UI**: Liquid-glass themed React dashboard with light/dark mode toggle, mobile navigation drawer, and a desktop collapsible icon-only sidebar.
- **Remote MCP Integration**: Standalone MCP server exposing 8 validated database tools over Streamable HTTP (`/mcp`) and legacy SSE (`/sse`, `/messages`).
- **Preserved Mobile App**: The original Expo React Native + local SQLite application (`app/`, `database/`, `components/`, `constants/`, `context/`, `hooks/`, `utils/`) remains untouched.

---

## 3. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 6, Lucide React (`lucide-react`), Custom CSS |
| **Backend** | Node.js, TypeScript, Express 4, Zod, CORS, `dotenv`, `esbuild` |
| **Database** | NeonDB Serverless PostgreSQL, `pg` (`node-postgres` with connection pooling & SQL migrations) |
| **MCP Integration** | Official `@modelcontextprotocol/sdk`, Streamable HTTP (`StreamableHTTPServerTransport`), Legacy SSE (`SSEServerTransport`) |
| **Development Tools** | `tsx` (TypeScript runner & test runner), `node:test`, `tsc` (TypeScript 5.9), Docker, Render blueprint (`render.yaml`), Vercel SPA config (`web/vercel.json`) |
| **Preserved Mobile App** | Expo ~54, React Native 0.81, Expo Router, `expo-sqlite`, `expo-secure-store`, `xlsx` *(unchanged)* |

---

## 4. System Architecture

BillingBee uses a shared-core monorepo architecture where the **REST API** (`backend/`) and **Remote MCP Server** (`mcp-server/`) act as thin transport layers over a unified business and data layer (`server-core/` and `shared/`).

```mermaid
flowchart LR
    User["Shop Staff (Browser)"] --> Web["React Web Dashboard (web/)"]
    Web -->|"HTTPS REST / JSON"| API["Backend API (backend/ - Express)"]

    Claude["Claude (External MCP Client)"] -->|"HTTPS + Bearer Auth (/mcp or /sse)"| MCP["Remote MCP Server (mcp-server/)"]

    API --> Core["Shared Data & Transaction Layer (server-core/)"]
    MCP --> Core
    Web -->|"Validation & Calculations"| Shared["Shared Types & Rules (shared/)"]
    Core --> Shared

    Core -->|"Parameterized SQL + Transactions (pg)"| Neon[("NeonDB PostgreSQL")]
```

### How Claude Interacts with BillingBee
1. Claude connects externally to the deployed MCP endpoint (`https://<mcp-host>/mcp`) with an `Authorization: Bearer <MCP_AUTH_TOKEN>` header.
2. When a user asks Claude to look up customers, check dues, create a bill, or record a payment, Claude invokes one of the 8 registered MCP tools.
3. The MCP server validates arguments with Zod, executes the corresponding function in `server-core/`, commits the transaction in NeonDB, and returns structured JSON results to Claude.
4. Because `backend/` reads from and writes to the same NeonDB tables, changes made via Claude appear immediately in the React web dashboard on refresh, and records edited in the web dashboard are immediately visible to Claude.

---

## 5. Project Folder Structure

*(Excludes `node_modules/`, `.git/`, `.expo/`, `android/`, `dist/`, `build/`, and local `.env` files.)*

```text
BillingBee - Volopay/
├── shared/                          # Shared TypeScript domain types, validation & calculations
│   ├── src/
│   │   ├── calculations.ts          # Line totals, bill subtotals, payment/due breakdowns, low-stock check
│   │   ├── types.ts                 # Shared interfaces (Customer, Product, Bill, Payment, etc.)
│   │   ├── validation.ts            # Phone normalization, currency formatting, input validators
│   │   └── index.ts
│   ├── tests/
│   │   └── businessLogic.test.ts    # Unit tests using node:test
│   ├── package.json
│   ├── tsconfig.json
│   └── tsconfig.test.json
│
├── server-core/                     # Shared PostgreSQL data layer & transactional services
│   ├── migrations/
│   │   └── 001_init.sql             # Initial NeonDB PostgreSQL schema & indexes
│   ├── src/
│   │   ├── services/
│   │   │   ├── billsService.ts      # Transactional bill creation, stock deduction, due updates
│   │   │   ├── customersService.ts  # Customer CRUD, search, purchase/payment details
│   │   │   ├── dashboardService.ts  # Aggregate dashboard KPIs and recent activity
│   │   │   ├── paymentsService.ts   # Transactional repayments & FIFO bill allocation
│   │   │   ├── productsService.ts   # Product CRUD, restocking, inventory movement logs
│   │   │   └── supplierOrdersService.ts
│   │   ├── db.ts                    # NeonDB pg.Pool configuration & withTransaction helper
│   │   ├── errors.ts                # Domain error classes (ValidationError, NotFoundError, etc.)
│   │   ├── migrate.ts               # Idempotent SQL migration runner
│   │   ├── runMigrate.ts            # CLI entry point for running migrations
│   │   └── index.ts
│   ├── package.json
│   └── tsconfig.json
│
├── backend/                         # Node.js + Express REST API server
│   ├── src/
│   │   ├── middleware/
│   │   │   └── errorHandler.ts      # Domain, Zod, and PostgreSQL error mapping
│   │   ├── routes/
│   │   │   ├── bills.ts
│   │   │   ├── customers.ts
│   │   │   ├── payments.ts
│   │   │   ├── products.ts
│   │   │   └── supplierOrders.ts
│   │   └── server.ts                # Express app, /health, /api/dashboard, CORS, auto-migration
│   ├── package.json
│   └── tsconfig.json
│
├── mcp-server/                      # Standalone Remote MCP Server (Official MCP SDK)
│   ├── src/
│   │   ├── server.ts                # Streamable HTTP (/mcp), Legacy SSE (/sse), Bearer auth
│   │   └── tools.ts                 # 8 registered MCP tools calling @billingbee/core
│   ├── package.json
│   └── tsconfig.json
│
├── web/                             # React + TypeScript + Vite web dashboard
│   ├── public/
│   │   └── branding-logo.jpg
│   ├── src/
│   │   ├── api/
│   │   │   └── client.ts            # Typed fetch client reading VITE_API_URL
│   │   ├── pages/
│   │   │   ├── BillsPage.tsx
│   │   │   ├── CustomersPage.tsx
│   │   │   ├── DashboardPage.tsx
│   │   │   ├── PaymentsPage.tsx
│   │   │   ├── ProductsPage.tsx
│   │   │   └── SupplierOrdersPage.tsx
│   │   ├── App.tsx                  # App shell, collapsible sidebar, light/dark theme toggle
│   │   ├── main.tsx
│   │   ├── styles.css
│   │   └── vite-env.d.ts
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vercel.json                  # SPA rewrite rules for Vercel
│
├── app/                             # Preserved original Expo Router mobile screens
├── assets/                          # Mobile app images & branding assets
├── components/                      # Preserved mobile UI components
├── constants/                       # Preserved mobile theme constants
├── context/                         # Preserved mobile theme context
├── database/                        # Preserved mobile SQLite repositories
├── hooks/                           # Preserved mobile hooks
├── utils/                           # Preserved mobile validation utilities
│
├── .env.example                     # Template environment variables
├── .gitignore
├── Dockerfile.backend               # Container build for backend API
├── Dockerfile.mcp                   # Container build for remote MCP server
├── render.yaml                      # Render blueprint for backend and MCP services
├── DEPLOYMENT_AND_CLAUDE_GUIDE.md   # Supplementary setup notes
├── BillingBee_Volopay_Antigravity_Brief.md
├── package.json                     # Original root Expo package.json
├── tsconfig.json                    # Original root Expo tsconfig.json
└── README.md
```

---

## 6. Installation and Setup

### Prerequisites
- **Node.js** v20+ (tested with Node.js v24) and **npm**
- A **NeonDB PostgreSQL** database and connection string (`sslmode=require`)

### 1. Clone the Repository
```bash
git clone https://github.com/ramtej999/BillingBee-Volopay.git
cd "BillingBee - Volopay"
```

### 2. Install Dependencies in Each Package
Because the root `package.json` belongs to the preserved Expo mobile app, install dependencies in each platform package individually:

```bash
npm --prefix shared install
npm --prefix server-core install
npm --prefix backend install
npm --prefix mcp-server install
npm --prefix web install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` in the repository root and fill in your values:

```bash
cp .env.example .env
```

Also set `MCP_AUTH_TOKEN` in `.env` (required by `mcp-server/src/server.ts` for Bearer authentication; see [Environment Variables](#7-environment-variables)).

### 4. Initialize the NeonDB Schema
Run the SQL migration against your NeonDB database:

```bash
npm --prefix server-core run migrate
```
*(Alternatively, run `npm --prefix backend run migrate` or start the backend with `AUTO_MIGRATE=true`.)*

### 5. Run Services Locally

Open separate terminals from the repository root:

**Start the Backend API (default port `4000`):**
```bash
npm --prefix backend run dev
```

**Start the MCP Server (default port `4001`):**
```bash
npm --prefix mcp-server run dev
```

**Start the Web Frontend (default port `5173`):**
```bash
npm --prefix web run dev
```

### 6. Build, Typecheck, and Test Commands

```bash
# Typecheck all packages
npm --prefix shared run typecheck
npm --prefix server-core run typecheck
npm --prefix backend run typecheck
npm --prefix mcp-server run typecheck
npm --prefix web run typecheck

# Run shared unit tests
./backend/node_modules/.bin/tsx --test shared/tests/businessLogic.test.ts

# Production builds
npm --prefix backend run build
npm --prefix mcp-server run build
npm --prefix web run build
```

---

## 7. Environment Variables

Variables documented in [`.env.example`](.env.example):

| Variable | Used By | Purpose | Example / Placeholder |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | `server-core`, `backend`, `mcp-server` | NeonDB PostgreSQL connection string (kept strictly server-side) | `postgresql://USER:PASSWORD@YOUR_NEON_HOST.neon.tech/billingbee?sslmode=require` |
| `PORT` | `backend`, `mcp-server` | HTTP listening port (`backend` defaults to `4000`; `mcp-server` checks `PORT` then `MCP_PORT`) | `4000` |
| `NODE_ENV` | `backend`, `mcp-server` | Runtime environment (`development` or `production`) | `development` |
| `CORS_ORIGIN` | `backend` | Comma-separated allowed frontend origins for CORS (defaults to `*` if unset) | `http://localhost:5173` |
| `MCP_PORT` | `mcp-server` | Fallback listening port when `PORT` is not set (defaults to `4001`) | `4001` |
| `MCP_HOST` | `mcp-server` | Bind host address for the MCP HTTP server (defaults to `0.0.0.0`) | `0.0.0.0` |
| `MCP_ALLOWED_ORIGINS` | `mcp-server` (config template) | Listed in `.env.example` and `render.yaml` for allowed MCP origins (note: currently `mcp-server/src/server.ts` configures `cors({ origin: '*' })`) | `*` |
| `VITE_API_URL` | `web` | Public base URL of the deployed Backend REST API (no secrets) | `http://localhost:4000` |

**Additional Runtime Variables Referenced in Server Code** *(not yet listed in `.env.example`)*:

| Variable | Used By | Purpose | Example / Placeholder |
| :--- | :--- | :--- | :--- |
| `MCP_AUTH_TOKEN` | `mcp-server` | **Required at runtime** to authenticate requests to `/mcp`, `/sse`, and `/messages` via `Authorization: Bearer <token>` | `replace-with-a-strong-random-secret` |
| `AUTO_MIGRATE` | `backend` | When set to `"true"`, runs pending SQL migrations from `server-core/migrations/` on backend startup | `true` |

> Never commit `.env` files or real credentials to Git. `.gitignore` excludes `.env` and `.env.*` while preserving `!.env.example`.

---

## 8. API Documentation

Base URL (local): `http://localhost:4000`

All `/api/*` endpoints return JSON in a standard envelope:
- **Success**: `{ "success": true, "data": ... }`
- **Error**: `{ "success": false, "error": "<message>", "code": "<ERROR_CODE>" }`

### Health & Dashboard

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/` | Service metadata (`service`, `health`) |
| `GET` | `/health` | Verifies NeonDB connectivity (`SELECT 1`) and returns latency (`200` if connected, `503` if disconnected) |
| `GET` | `/api/dashboard` | Returns `total_sales`, `total_bills`, `total_customers`, `total_products`, `low_stock_count`, `outstanding_dues`, `low_stock_products`, `recent_bills`, and `recent_payments` |

### Customers (`/api/customers`)

| Method | Endpoint | Purpose | Query / Body |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/customers` | List customers ordered by `updated_at DESC, name ASC` | Query: `search` (name/phone/email), `has_due=true` |
| `POST` | `/api/customers` | Create a new customer | Body: `{ name, phone, email?, address? }` |
| `GET` | `/api/customers/:id` | Get customer profile, bills, and payment history | Param: `id` (UUID) |
| `PATCH` | `/api/customers/:id` | Update customer details | Body: `{ name?, phone?, email?, address? }` |
| `GET` | `/api/customers/:id/dues` | Get outstanding balance, unpaid bills, recent bills, and payments | Param: `id` (UUID) |

**Example — Create Customer (`POST /api/customers`)**:
```json
{
  "name": "Riya Mehta",
  "phone": "9876543210",
  "email": "riya@example.com",
  "address": "MG Road, Bengaluru"
}
```

### Products & Inventory (`/api/products`)

| Method | Endpoint | Purpose | Query / Body |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/products` | List products ordered by `name ASC` | Query: `search` (name/SKU/category), `low_stock=true` |
| `GET` | `/api/products/movements` | List up to 100 recent inventory movement logs | Query: `product_id` (optional UUID) |
| `POST` | `/api/products` | Add a new product (and log `initial` stock movement if `stock > 0`) | Body: `{ name, price, stock?, unit?, category?, sku?, low_stock_threshold? }` |
| `GET` | `/api/products/:id` | Get a single product by ID | Param: `id` (UUID) |
| `PATCH` | `/api/products/:id` | Update product details (logs `adjustment` movement if stock changed) | Body: `{ name?, price?, stock?, unit?, category?, sku?, low_stock_threshold? }` |
| `POST` | `/api/products/:id/restock` | Atomically add stock (`quantity >= 1`) and log `restock` movement | Body: `{ quantity }` |

### Sales & Bills (`/api/bills`)

| Method | Endpoint | Purpose | Query / Body |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/bills` | List bills with customer details and line items | Query: `customer_id`, `search`, `payment_status` (`paid` \| `partial` \| `unpaid`), `limit` |
| `POST` | `/api/bills` | Create a bill in an ACID transaction (validates stock, computes totals on server, updates stock & dues) | Body: `{ customer_id? \| customer_phone?, items: [{ product_id? \| product_name?, quantity }], amount_paid?, mark_as_paid?, payment_method?, notes? }` |
| `GET` | `/api/bills/:id` | Retrieve a bill and its line items | Param: `id` (UUID) |

**Example — Create Bill (`POST /api/bills`)**:
```json
{
  "customer_id": "CUSTOMER_UUID",
  "items": [
    { "product_id": "PRODUCT_UUID", "quantity": 2 }
  ],
  "amount_paid": 50,
  "payment_method": "upi",
  "notes": "Partial payment at counter"
}
```

### Payments (`/api/payments`)

| Method | Endpoint | Purpose | Query / Body |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/payments` | List payments joined with customer and bill number | Query: `customer_id`, `limit` |
| `POST` | `/api/payments` | Record a customer payment (`amount > 0` and `<= outstanding_due`), decrement dues, and update open bills | Body: `{ customer_id? \| customer_phone?, amount, bill_id?, payment_method?, notes? }` |

### Supplier Orders (`/api/supplier-orders`)

| Method | Endpoint | Purpose | Query / Body |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/supplier-orders` | List up to 100 recent supplier orders with items | — |
| `POST` | `/api/supplier-orders` | Create a new supplier restock order | Body: `{ supplier_name, supplier_phone, items: [{ product_name, quantity }], notes? }` |
| `PATCH` | `/api/supplier-orders/:id/status` | Update order status | Body: `{ status: "pending" \| "ordered" \| "received" \| "cancelled" }` |

---

## 9. MCP Server Integration

The `mcp-server/` service uses `@modelcontextprotocol/sdk` to expose BillingBee's shared NeonDB data layer (`@billingbee/core`) to external MCP clients such as **Claude**.

### Transport Endpoints
- **`POST /mcp`**: Primary **Streamable HTTP** endpoint (stateless mode per request for reliable cloud scaling).
- **`GET /sse` & `POST /messages`**: Legacy **SSE** transport fallback.
- **`GET /health`**: Public health check verifying NeonDB connectivity.
- **`GET /`**: Public metadata response.

### Authentication
All MCP endpoints (`/mcp`, `/sse`, `/messages`) are protected by `requireMcpAuth` in `mcp-server/src/server.ts`, requiring:
```http
Authorization: Bearer <MCP_AUTH_TOKEN>
```
If `MCP_AUTH_TOKEN` is not set in the server environment, MCP routes return HTTP `503`. Missing or mismatched tokens return HTTP `401`.

### Implemented MCP Tools (8 Tools)

| Tool Name | Purpose | Key Input Parameters |
| :--- | :--- | :--- |
| `add_customer` | Create a new customer in NeonDB | `name`, `phone` (10–15 digits), `email?`, `address?` |
| `list_customers` | Search or list customers from NeonDB | `search?`, `has_due?` |
| `add_product` | Add a new product to inventory | `name`, `price` (`>= 0`), `stock` (default `0`), `unit?`, `category?`, `sku?`, `low_stock_threshold?` (default `10`) |
| `list_products` | Retrieve products and stock levels | `search?`, `low_stock_only?` |
| `create_bill` | Create a bill in a PostgreSQL transaction, validate & deduct stock, compute totals on server, update dues | `customer_id?` / `customer_phone?`, `items` (`product_id?` / `product_name?`, `quantity`), `amount_paid?`, `mark_as_paid?`, `payment_method?`, `notes?` |
| `list_bills` | Retrieve saved bills with customer & line-item details | `customer_id?`, `search?`, `payment_status?`, `limit?` |
| `record_payment` | Record a payment (`> 0` and `<= outstanding_due`) and reduce customer due atomically | `customer_id?` / `customer_phone?`, `amount`, `bill_id?`, `payment_method?`, `notes?` |
| `get_customer_dues` | Retrieve a customer's outstanding balance, unpaid bills, recent bills, and payment history | `customer_id?` / `customer_phone?` |

### Connecting Claude to the Deployed MCP Server
1. Deploy `mcp-server/` over public HTTPS (see [Deployment](#11-deployment)) and set `MCP_AUTH_TOKEN` and `DATABASE_URL`.
2. In **Claude** (`claude.ai` or Claude Desktop), open **Settings → Connectors → Add Custom Connector**.
3. Enter your remote MCP URL:
   ```text
   https://<your-mcp-domain>/mcp
   ```
4. Configure the Bearer token (`MCP_AUTH_TOKEN`) as required by your connector setup.
5. Verify in Claude by asking it to:
   - Create a customer and product (`add_customer`, `add_product`)
   - Generate a bill (`create_bill`)
   - Inspect dues and record a payment (`get_customer_dues`, `record_payment`)
   - Confirm those exact records appear in the BillingBee web dashboard.

---

## 10. Database Design

BillingBee uses **NeonDB PostgreSQL** (`server-core/migrations/001_init.sql`) with UUID primary keys (`gen_random_uuid()`), `NUMERIC(12, 2)` monetary columns, `CHECK` constraints, foreign keys, and indexes.

```mermaid
erDiagram
    customers ||--o{ bills : "has"
    customers ||--o{ payments : "makes"
    bills ||--|{ bill_items : "contains"
    bills ||--o{ payments : "receives"
    products ||--o{ bill_items : "billed in"
    products ||--o{ inventory_movements : "tracks"
    supplier_orders ||--|{ supplier_order_items : "contains"

    customers {
        uuid id PK
        text name
        text phone UK
        text email
        text address
        numeric outstanding_due
        timestamptz created_at
        timestamptz updated_at
    }

    products {
        uuid id PK
        text name
        text sku UK
        text category
        text unit
        numeric price
        integer stock
        integer low_stock_threshold
        timestamptz created_at
        timestamptz updated_at
    }

    bills {
        uuid id PK
        text bill_number UK
        uuid customer_id FK
        numeric total_amount
        numeric amount_paid
        numeric balance_due
        text payment_status
        text notes
        timestamptz created_at
    }

    bill_items {
        uuid id PK
        uuid bill_id FK
        uuid product_id FK
        text product_name
        integer quantity
        numeric unit_price
        numeric line_total
    }

    payments {
        uuid id PK
        uuid customer_id FK
        uuid bill_id FK
        numeric amount
        text payment_method
        text notes
        timestamptz created_at
    }

    inventory_movements {
        uuid id PK
        uuid product_id FK
        integer change_qty
        text reason
        uuid reference_id
        timestamptz created_at
    }

    supplier_orders {
        uuid id PK
        text supplier_name
        text supplier_phone
        text status
        text notes
        timestamptz created_at
    }

    supplier_order_items {
        uuid id PK
        uuid order_id FK
        text product_name
        integer quantity
    }
```

### Transactional Integrity
- **Creating a Bill (`billsService.ts`)**: Runs inside `withTransaction` (`BEGIN` / `COMMIT` / `ROLLBACK`), locks the customer and product rows (`FOR UPDATE`), aggregates duplicate line items per product before checking `stock >= quantity`, computes line totals and bill total on the server from database product prices, inserts `bills` and `bill_items`, decrements `products.stock`, logs `inventory_movements`, inserts a `payments` row if `amount_paid > 0`, and updates `customers.outstanding_due`.
- **Recording a Payment (`paymentsService.ts`)**: Locks the customer row (`FOR UPDATE`), validates `0 < amount <= outstanding_due`, inserts into `payments`, decrements `customers.outstanding_due`, and allocates the payment across open bills (updating `amount_paid`, `balance_due`, and `payment_status`).

---

## 11. Deployment

The repository includes deployment configurations for **Vercel** (frontend) and **Render** / **Docker** (backend and MCP server).

### 1. Frontend Deployment (`web/`) on Vercel
- **Root Directory**: `web` (Note: `web/vite.config.ts` aliases `@billingbee/shared` to `../shared/src/index.ts` and `web/package.json` references `file:../shared`, so ensure Vercel has access to the repository root if deploying via Git integration, or install/build from the repo root with output directory `web/dist`.)
- **SPA Routing**: Configured in [`web/vercel.json`](web/vercel.json) to rewrite routes to `/index.html`.
- **Environment Variable**:
  - `VITE_API_URL=https://<your-deployed-backend-domain>`

### 2. Backend & MCP Server Deployment on Render (`render.yaml`)
A blueprint is provided in [`render.yaml`](render.yaml) defining two Node web services from the repository root:

1. **`billingbee-backend`**
   - **Build Command**: `npm --prefix shared install && npm --prefix server-core install && npm --prefix backend install && npm --prefix backend run build`
   - **Start Command**: `npm --prefix backend run start`
   - **Health Check Path**: `/health`
   - **Environment Variables**: `NODE_ENV=production`, `AUTO_MIGRATE=true`, `DATABASE_URL`, `CORS_ORIGIN`

2. **`billingbee-mcp`**
   - **Build Command**: `npm --prefix shared install && npm --prefix server-core install && npm --prefix mcp-server install && npm --prefix mcp-server run build`
   - **Start Command**: `npm --prefix mcp-server run start`
   - **Health Check Path**: `/health`
   - **Environment Variables**: `NODE_ENV=production`, `DATABASE_URL`, `MCP_ALLOWED_ORIGINS=*`, plus **`MCP_AUTH_TOKEN`** *(add manually in the Render dashboard; see [Important Notes and Limitations](#13-important-notes-and-limitations))*

Containerized deployments are also supported via [`Dockerfile.backend`](Dockerfile.backend) and [`Dockerfile.mcp`](Dockerfile.mcp).

---

## 12. Security Considerations

- **Database Credential Isolation**: `DATABASE_URL` is loaded only in `server-core/`, `backend/`, and `mcp-server/`. The React frontend (`web/`) only receives the public `VITE_API_URL` and never accesses database credentials.
- **MCP Endpoint Authentication**: `mcp-server/src/server.ts` enforces Bearer token authentication (`MCP_AUTH_TOKEN`) on `/mcp`, `/sse`, and `/messages` using constant-time comparison (`crypto.timingSafeEqual`).
- **SQL Injection Prevention**: Every database query in `server-core/src/services/` uses parameterized PostgreSQL queries (`$1`, `$2`, ...).
- **Input Validation & Error Safety**: Request bodies are validated with **Zod** schemas in `backend/` and `mcp-server/`, paired with shared validation helpers (`@billingbee/shared`). Errors are mapped to safe HTTP status codes (`400`, `404`, `409`, `500`) without exposing stack traces or DB credentials to API consumers.
- **CORS Protection**: `backend/` restricts origins via `CORS_ORIGIN` (comma-separated list, defaulting to `*` if omitted).
- **Secret Hygiene**: `.gitignore` ignores `.env` and `.env.*` while allowing `.env.example`.

---

## 13. Important Notes and Limitations

To keep documentation accurate to the current codebase:

- **No Rest API User Authentication**: `backend/` currently has no login, session, or role-based access control middleware on `/api/*` endpoints; it relies on deployment-level CORS (`CORS_ORIGIN`) and network access controls.
- **`MCP_AUTH_TOKEN` Configuration Gap**: `mcp-server/src/server.ts` requires `process.env.MCP_AUTH_TOKEN` and returns HTTP `503` if unset, but `MCP_AUTH_TOKEN` (and `AUTO_MIGRATE`) are not yet listed in `.env.example` or `render.yaml`. Configure `MCP_AUTH_TOKEN` explicitly in your `.env` and cloud environment variables.
- **`MCP_ALLOWED_ORIGINS` Behavior**: `.env.example` and `render.yaml` include `MCP_ALLOWED_ORIGINS=*`, whereas `mcp-server/src/server.ts` currently sets `cors({ origin: '*' })` unconditionally and relies on `MCP_AUTH_TOKEN` for access control.
- **Mobile App Uses Local SQLite**: The preserved Expo React Native app (`app/`, `database/`) continues to use local encrypted SQLite (`expo-sqlite`) and is not wired to the NeonDB REST API.
- **Live Deployment URLs**: Public production URLs depend on your NeonDB, Render, and Vercel accounts and are not hardcoded in the repository.

---

## 14. Future Improvements

- Add `MCP_AUTH_TOKEN` and `AUTO_MIGRATE` entries to `.env.example` and `render.yaml`, and enforce `MCP_ALLOWED_ORIGINS` in `mcp-server/src/server.ts`.
- Add user authentication (e.g., JWT or session-based staff login with role-based permissions) to the React web app and backend `/api/*` routes.
- Add automated integration tests against a test PostgreSQL instance covering `createBill` concurrency, stock rollback, and MCP tool JSON-RPC calls.
- Optionally migrate or sync the Expo mobile app (`database/`) with the backend REST API so mobile and web operate on the same cloud NeonDB records.
- Add pagination controls in the web UI and REST API for large customer, product, and bill datasets.

---

## 15. Author and Acknowledgement

- **Project**: BillingBee – Business Management Platform
- **Context**: Developed for the **Volopay Product & Technology Assignment**.
- **Acknowledgement**: Built upon the original BillingBee medical shop application, extended with NeonDB PostgreSQL persistence, a Node.js/TypeScript REST API, a React/Vite web dashboard, and a remote Model Context Protocol (MCP) server built with the official `@modelcontextprotocol/sdk`.
