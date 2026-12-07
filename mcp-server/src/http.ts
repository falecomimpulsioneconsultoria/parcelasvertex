import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { authenticateMcpToken } from './auth.js';
import { createGestaoParcelasMcpServer } from './server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env'), quiet: true });

const PORT = Number(process.env.MCP_PORT || 3333);

function extractToken(req: IncomingMessage): string | null {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  const headerKey = req.headers['x-api-key'];
  if (typeof headerKey === 'string' && headerKey.trim()) {
    return headerKey.trim();
  }

  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const queryKey = url.searchParams.get('api_key') || url.searchParams.get('token');
    if (queryKey?.trim()) return queryKey.trim();
  } catch {
    // URL inválida
  }

  return null;
}

function setCorsHeaders(res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, x-api-key, Accept, Mcp-Session-Id, Last-Event-ID'
  );
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id');
}

const httpServer = http.createServer(async (req, res) => {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (url.pathname === '/health' || (url.pathname === '/mcp' && url.searchParams.get('health') === '1')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        server: 'gestao-de-parcelas-mcp',
        version: '2.0.0',
        transport: 'streamable-http',
        authMode: 'per-user-token',
      })
    );
    return;
  }

  if (url.pathname !== '/mcp' && url.pathname !== '/api/mcp') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Endpoint não encontrado. Use /mcp' }));
    return;
  }

  const rawToken = extractToken(req);
  if (!rawToken) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        error:
          'Token ausente. Envie Authorization: Bearer <SEU_TOKEN_MCP>, x-api-key ou ?token=<SEU_TOKEN_MCP>.',
      })
    );
    return;
  }

  let userContext;
  try {
    userContext = await authenticateMcpToken(rawToken);
  } catch (err) {
    console.error('[gestao-de-parcelas-mcp] Erro ao autenticar token:', err);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Erro interno ao validar token MCP.' }));
    return;
  }

  if (!userContext) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Token MCP inválido ou revogado.' }));
    return;
  }

  try {
    const server = createGestaoParcelasMcpServer(userContext);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });

    await server.connect(transport);
    await transport.handleRequest(req, res);
  } catch (err) {
    console.error('[gestao-de-parcelas-mcp] Erro HTTP:', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          jsonrpc: '2.0',
          error: { code: -32603, message: 'Erro interno no servidor MCP' },
          id: null,
        })
      );
    }
  }
});

httpServer.listen(PORT, () => {
  console.log(`[gestao-de-parcelas-mcp] HTTP Streamable ouvindo em http://localhost:${PORT}/mcp`);
});
