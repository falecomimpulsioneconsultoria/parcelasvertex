#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { authenticateMcpToken, createSystemAdminContext } from './auth.js';
import { createGestaoParcelasMcpServer } from './server.js';

// Carrega .env da raiz do projeto sem imprimir nada em stdout (que pertence ao protocolo MCP)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootEnvPath = path.resolve(__dirname, '..', '..', '.env');
dotenv.config({ path: rootEnvPath, quiet: true });

async function main() {
  let userContext = createSystemAdminContext();

  const userToken = process.env.MCP_USER_TOKEN?.trim();
  if (userToken) {
    const resolved = await authenticateMcpToken(userToken);
    if (!resolved) {
      console.error('[gestao-de-parcelas-mcp] MCP_USER_TOKEN inválido ou revogado.');
      process.exit(1);
    }
    userContext = resolved;
    console.error(
      `[gestao-de-parcelas-mcp] STDIO autenticado como ${userContext.nome} (${userContext.role}).`
    );
  }

  const server = createGestaoParcelasMcpServer(userContext);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[gestao-de-parcelas-mcp] Servidor STDIO conectado e pronto.');
}

main().catch((err) => {
  console.error('[gestao-de-parcelas-mcp] Erro fatal:', err);
  process.exit(1);
});
