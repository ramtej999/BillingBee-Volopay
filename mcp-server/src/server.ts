
import { checkDbHealth, closePool } from '@billingbee/core';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import cors from 'cors';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { createBillingBeeMcpServer } from './tools';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const app = express();

const PORT = parseInt(
  process.env.PORT || process.env.MCP_PORT || '4001',
  10
);
const HOST = process.env.MCP_HOST || '0.0.0.0';

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Accept',
    'Mcp-Session-Id',
    'Authorization',
  ],
  exposedHeaders: ['Mcp-Session-Id'],
}));

app.use(express.json({ limit: '1mb' }));

// Require a configured Bearer token for all MCP endpoints.
function requireMcpAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (req.method === 'OPTIONS') {
    return next();
  }

  const expectedToken = process.env.MCP_AUTH_TOKEN;

  if (!expectedToken) {
    return res.status(503).json({
      success: false,
      error: 'MCP authentication is not configured.',
    });
  }

  const authorization = req.headers.authorization || '';
  const match = authorization.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    res.setHeader('WWW-Authenticate', 'Bearer');
    return res.status(401).json({
      success: false,
      error: 'Authentication required.',
    });
  }

  const supplied = Buffer.from(match[1], 'utf8');
  const expected = Buffer.from(expectedToken, 'utf8');

  if (
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  ) {
    res.setHeader('WWW-Authenticate', 'Bearer');
    return res.status(401).json({
      success: false,
      error: 'Invalid authentication token.',
    });
  }

  next();
}

// Public service information
app.get('/', (_req, res) => {
  res.json({
    success: true,
    service: 'BillingBee Remote MCP Server',
    transport: 'Streamable HTTP (/mcp)',
    health: '/health',
  });
});

// Public database health check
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

// Protect all MCP transports
app.use(['/mcp', '/sse', '/messages'], requireMcpAuth);

// Primary Streamable HTTP MCP endpoint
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
    console.error('Error handling MCP POST:', err);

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

app.get('/mcp', (_req, res) => {
  res.status(405).set('Allow', 'POST').json({
    error: 'Use POST /mcp for Streamable HTTP MCP requests.',
  });
});

app.delete('/mcp', (_req, res) => {
  res.status(405).set('Allow', 'POST').json({
    error: 'DELETE is not supported in stateless mode.',
  });
});

// Legacy SSE transport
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
    console.error('Error initializing SSE transport:', err);
    sseTransports.delete(transport.sessionId);
  }
});

app.post('/messages', async (req, res) => {
  const sessionId =
    typeof req.query.sessionId === 'string'
      ? req.query.sessionId
      : '';

  const transport = sseTransports.get(sessionId);

  if (!transport) {
    return res.status(400).json({
      error: 'Unknown or expired SSE session.',
    });
  }

  try {
    await transport.handlePostMessage(req, res, req.body);
  } catch (err) {
    console.error('Error handling SSE message:', err);

    if (!res.headersSent) {
      res.status(500).json({
        error: 'Internal server error.',
      });
    }
  }
});

const httpServer = app.listen(PORT, HOST, () => {
  console.log(
    `BillingBee MCP Server listening on http://${HOST}:${PORT}/mcp`
  );
});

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
