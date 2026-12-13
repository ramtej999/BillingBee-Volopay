# BillingBee — NeonDB, Deployment & Claude MCP Connection Guide

## 1. Architecture Overview

- **`shared/`**: Shared TypeScript types, input validation, and financial calculations (reused from BillingBee's mobile validation & billing rules).
- **`server-core/`**: PostgreSQL data layer, SQL migrations (`server-core/migrations/001_init.sql`), and atomic transaction services shared by both Backend API and MCP Server.
- **`backend/`**: Node.js + TypeScript REST API (`Express`) serving the web frontend.
- **`mcp-server/`**: Standalone Node.js + TypeScript remote MCP server (`@modelcontextprotocol/sdk`) exposing the 8 essential tools over public HTTPS (`/mcp`).
- **`web/`**: React + TypeScript + Vite medical shop management dashboard.
- **Original Mobile App (`app/`, `database/`, `components/`, etc.)**: Completely preserved and untouched.

Zero AI inference APIs or AI SDKs exist anywhere inside BillingBee. Claude connects externally through MCP.

---

## 2. Database Setup & Migrations (NeonDB PostgreSQL)

1. Create a NeonDB project and database (e.g., `billingbee`).
2. Copy the PostgreSQL connection string (`postgresql://USER:PASSWORD@HOST/billingbee?sslmode=require`).
3. For local development, copy `.env.example` to `.env` and set `DATABASE_URL`.
4. Run SQL migrations against NeonDB:
   ```bash
   npm --prefix server-core run migrate
   ```
   Or set `AUTO_MIGRATE=true` on the deployed backend so migrations run automatically on startup.

---

## 3. Production Deployment (No Localhost Dependency)

### A. Backend API (`backend/`) — Render / Railway / Fly.io
- **Build Command**:
  ```bash
  npm --prefix shared install && npm --prefix server-core install && npm --prefix backend install && npm --prefix backend run build
  ```
- **Start Command**:
  ```bash
  npm --prefix backend run start
  ```
- **Environment Variables**:
  - `NODE_ENV=production`
  - `DATABASE_URL=<your-neon-postgres-connection-string>`
  - `AUTO_MIGRATE=true`
  - `CORS_ORIGIN=<your-deployed-web-url>` (e.g., `https://billingbee.vercel.app`)
- **Health Check**: `GET https://<your-backend-domain>/health`

### B. Remote MCP Server (`mcp-server/`) — Render / Railway / Fly.io
- **Build Command**:
  ```bash
  npm --prefix shared install && npm --prefix server-core install && npm --prefix mcp-server install && npm --prefix mcp-server run build
  ```
- **Start Command**:
  ```bash
  npm --prefix mcp-server run start
  ```
- **Environment Variables**:
  - `NODE_ENV=production`
  - `DATABASE_URL=<same-neon-postgres-connection-string>`
  - `MCP_ALLOWED_ORIGINS=*`
- **Health Check**: `GET https://<your-mcp-domain>/health`
- **Public MCP Endpoint URL**: `https://<your-mcp-domain>/mcp`

*(A `render.yaml` blueprint is included at the repository root to deploy both `billingbee-backend` and `billingbee-mcp`.)*

### C. Web Frontend (`web/`) — Vercel / Netlify / Cloudflare Pages
- **Root Directory**: `web` (or build from root with `npm --prefix shared install && npm --prefix web install && npm --prefix web run build` and publish `web/dist`)
- **Environment Variable**:
  - `VITE_API_URL=https://<your-backend-domain>`

---

## 4. Connecting Claude to the Deployed MCP Server

1. Open **Claude** (claude.ai or Claude Desktop) -> **Settings** -> **Connectors** (or **Integrations**) -> **Add Custom Connector**.
2. Enter:
   - **Name**: `BillingBee`
   - **Remote MCP Server URL**: `https://<your-mcp-domain>/mcp`
3. Save and enable the `BillingBee` connector in a new Claude chat.

---

## 5. Testing End-to-End in Claude + Website

Run these prompts in Claude:
1. `"Add a new customer named Riya Mehta with phone 9876543210 and email riya@example.com."` -> calls `add_customer`.
2. `"Add a medicine Paracetamol 500mg priced at 35 with stock 50 units."` -> calls `add_product`.
3. `"Create a bill for Riya Mehta (9876543210) for 3 units of Paracetamol 500mg, unpaid credit."` -> calls `create_bill`.
4. `"Check Riya Mehta's outstanding dues."` -> calls `get_customer_dues`.
5. Open the **BillingBee Web Dashboard** -> refresh Customers, Products & Stock (now 47 units), Sales & Bills, and Payments & Dues -> verify all records match!
6. Record a partial payment or edit a customer in the **BillingBee Website**, then ask Claude: `"List customers and check Riya Mehta's updated dues"` -> verify Claude sees the website changes immediately.
