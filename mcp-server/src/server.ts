
import { checkDbHealth, closePool } from '@billingbee/core';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createBillingBeeMcpServer } from './tools';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const app = express();

// Render provides PORT in production.
// MCP_PORT is used as a fallback for local development.
const PORT = parseInt(
  process.env.PORT || process.env.MCP_PORT || '4001',
  10
);
const HOST = process.env.MCP_HOST || '0.0.0.0';

app.use(
  cors({
    origin: '*',
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Accept',
      'Mcp-Session-Id',
      'Authorization',
    ],
    exposedHeaders: ['Mcp-Session-Id'],
  })
);

app.use(express.json({ limit: '1mb' }));

// Health check and discovery information
app.get('/', (_req, res) => {
  res.json({
    success: true,
    service: 'BillingBee Remote MCP Server',
    transport: 'Streamable HTTP (/mcp) + Legacy SSE (/sse)',
    health: '/health',
    tools: [
      'add_customer',
      'list_customers',
      'add_product',
      'list_products',
      'create_bill',
      'list_bills',
      'record_payment',
      'get_customer_dues',
    ],
  });
});

// Database health check
app.get('/health', async (_req, res) => {
  try {
    const db = await checkDbHealth();

    res.status(db.ok ? 200 : 503).json({
      success: db.ok,
      service: 'billingbee-mcp-server',
      database: db.ok ? 'connected' : 'disconnected',
      latencyMs: db.latencyMs,
      ...(db.error ? { error: db.error } : {}),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('MCP health check failed:', err);

    res.status(503).json({
      success: false,
      service: 'billingbee-mcp-server',
      database: 'disconnected',
      error: 'Database health check failed',
      timestamp: new Date().toISOString(),
    });
  }
});

// Primary Remote MCP Endpoint: Streamable HTTP
// Stateless mode for cloud deployment
app.post('/mcp', async (req, res) => {
  const server = createBillingBeeMcpServer();

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on('close', () => {
    transport.close().catch(() => { });
    server.close().catch(() => { });
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('Error handling MCP POST /mcp request:', err);

    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: 'Internal server error',
        },
        id: null,
      });
    }
  }
});

// Streamable HTTP does not use GET in this stateless setup
app.get('/mcp', (_req, res) => {
  res.status(405).set('Allow', 'POST').json({
    jsonrpc: '2.0',
    error: {
      code: -32000,
      message: 'Method not allowed. Use POST /mcp for Streamable HTTP MCP requests.',
    },
    id: null,
  });
});

app.delete('/mcp', (_req, res) => {
  res.status(405).set('Allow', 'POST').json({
    jsonrpc: '2.0',
    error: {
      code: -32000,
      message: 'Method not allowed in stateless Streamable HTTP mode.',
    },
    id: null,
  });
});

// Legacy SSE transport fallback
const sseTransports = new Map<string, SSEServerTransport>();

app.get('/sse', async (_req, res) => {
  const transport = new SSEServerTransport('/messages', res);
  const server = createBillingBeeMcpServer();

  sseTransports.set(transport.sessionId, transport);

  res.on('close', () => {
    sseTransports.delete(transport.sessionId);
    server.close().catch(() => { });
  });

  try {
    await server.connect(transport);
  } catch (err) {
    console.error('Error initializing SSE MCP transport:', err);
    sseTransports.delete(transport.sessionId);
  }
});

app.post('/messages', async (req, res) => {
  const sessionId =
    typeof req.query.sessionId === 'string' ? req.query.sessionId : '';

  const transport = sseTransports.get(sessionId);

  if (!transport) {
    res.status(400).json({
      error: 'Unknown or expired SSE sessionId',
    });
    return;
  }

  try {
    await transport.handlePostMessage(req, res, req.body);
  } catch (err) {
    console.error('Error handling SSE message:', err);

    if (!res.headersSent) {
      res.status(500).json({
        error: 'Internal server error',
      });
    }
  }
});

// Start HTTP server
const httpServer = app.listen(PORT, HOST, () => {
  console.log(
    `BillingBee MCP Server listening on http://${HOST}:${PORT}/mcp`
  );
});

// Graceful shutdown
const shutdown = async () => {
  console.log('Shutting down BillingBee MCP Server...');

  httpServer.close(async () => {
    try {
      await closePool();
      process.exit(0);
    } catch (err) {
      console.error('Error during shutdown:', err);
      process.exit(1);
    }
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
