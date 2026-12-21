import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { authenticateMcpToken, TenantDisabledError } from '../mcp-server/src/auth.js';
import { createGestaoParcelasMcpServer } from '../mcp-server/src/server.js';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, x-api-key',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id',
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonError(status: number, code: number, message: string): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      error: { code, message },
      id: null,
    }),
    {
      status,
      headers: {
        'Content-Type': 'application/json',
        ...CORS_HEADERS,
      },
    }
  );
}

function extractRequestToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t) return t;
  }

  const xApiKey = request.headers.get('x-api-key')?.trim();
  if (xApiKey) return xApiKey;

  try {
    const url = new URL(request.url);
    const queryKey = url.searchParams.get('api_key') || url.searchParams.get('token');
    if (queryKey?.trim()) return queryKey.trim();
  } catch {
    // ignore malformed URL
  }

  return null;
}

export async function OPTIONS(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: Request): Promise<Response> {
  const accept = request.headers.get('accept') || '';
  if (!accept.includes('text/event-stream')) {
    const hasUrl = Boolean(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);
    const hasKey = Boolean(
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.SUPABASE_ANON_KEY ||
        process.env.VITE_SUPABASE_ANON_KEY
    );

    return new Response(
      JSON.stringify({
        ok: true,
        service: 'gestao-de-parcelas-mcp-server',
        transport: 'streamable-http',
        endpoint: '/mcp',
        authProtected: true,
        supabaseConfigured: hasUrl && hasKey,
        multiTenantEnabled: hasUrl && hasKey,
        timestamp: new Date().toISOString(),
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          ...CORS_HEADERS,
        },
      }
    );
  }

  return jsonError(405, -32000, 'SSE GET não habilitado no modo stateless. Utilize POST /mcp.');
}

export async function POST(request: Request): Promise<Response> {
  try {
    const token = extractRequestToken(request);
    if (!token) {
      return jsonError(
        401,
        -32001,
        'Chave MCP ausente. Gere seu link de conexão em "Conectar IA (MCP)" no sistema e envie via ?api_key=..., Authorization: Bearer <chave> ou x-api-key.'
      );
    }

    const userContext = await authenticateMcpToken(token);
    if (!userContext) {
      return jsonError(
        401,
        -32001,
        'Chave MCP inválida ou revogada. Gere uma nova chave em "Conectar IA (MCP)" no sistema.'
      );
    }

    const server = createGestaoParcelasMcpServer(userContext);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    await server.connect(transport);
    const response = await transport.handleRequest(request);
    return withCors(response);
  } catch (err) {
    if (err instanceof TenantDisabledError) {
      return jsonError(
        403,
        -32003,
        err.message || 'O acesso da empresa está suspenso/desativado pelo administrador.'
      );
    }
    const message =
      err instanceof Error ? err.message : 'Erro interno ao processar requisição MCP.';
    console.error('[api/mcp][ERROR]', message);
    return jsonError(500, -32603, message);
  }
}

export async function DELETE(): Promise<Response> {
  return jsonError(405, -32000, 'DELETE não suportado no modo stateless.');
}
