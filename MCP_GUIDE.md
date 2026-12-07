# Servidor MCP Online (Multiusuário) — Gestão de Parcelas

Integrado no mesmo modelo do **Finances AI**: endpoint único `/mcp` na Vercel (`WebStandardStreamableHTTPServerTransport`), link de conexão individual por usuário (`https://SEU-DOMINIO.vercel.app/mcp?api_key=gp_u_...`) e isolamento automático de empresa, vendedor e permissões.

---

## Como ativar online (1 vez)

### 1. Criar a tabela `public.mcp_api_keys` no Supabase
Abra o **Supabase Dashboard → SQL Editor**, cole e execute o arquivo:
`supabase/migrations/20261206_mcp_api_keys.sql`

### 2. Conferir variáveis de ambiente na Vercel
No projeto **`parcelas-vertex`** (**Settings → Environment Variables**):
- `VITE_SUPABASE_URL` (ou `SUPABASE_URL`)
- `SUPABASE_SERVICE_ROLE_KEY` (recomendada no servidor) ou `VITE_SUPABASE_ANON_KEY`

### 3. Publicar na Vercel
```powershell
git add api/ mcp-server/ src/components/ConectarIAModal.tsx src/services/mcpKeyService.ts src/App.tsx supabase/migrations/20261206_mcp_api_keys.sql MCP_GUIDE.md vercel.json package.json package-lock.json .env.example
git commit -m "feat: servidor MCP online individual por usuario (padrao Finances AI)"
git push
```

### 4. Validar saúde do endpoint online
Acesse no navegador:
```text
https://SEU-DOMINIO.vercel.app/mcp
```
Resposta esperada:
```json
{
  "ok": true,
  "service": "gestao-de-parcelas-mcp-server",
  "transport": "streamable-http",
  "endpoint": "/mcp",
  "authProtected": true,
  "supabaseConfigured": true,
  "multiTenantEnabled": true
}
```

---

## Como cada usuário conecta sua IA (Gemini, ChatGPT, Claude, Cursor, n8n...)

1. Entre no **Gestão de Parcelas** com seu usuário e clique em **Conectar IA (MCP)** na barra lateral.
2. Dê um nome (ex: `Gemini`, `ChatGPT`, `Claude`) e clique em **Gerar Link de Conexão**.
3. Clique em **Copiar Link** (`https://SEU-DOMINIO.vercel.app/mcp?api_key=gp_u_...`).
4. Na sua IA, vá em **Configurações / Integrações / Conectores → Adicionar Servidor MCP**, cole o link completo e salve.

*(Clientes que preferirem header também podem enviar `Authorization: Bearer gp_u_...` ou `x-api-key: gp_u_...` apontando para `https://SEU-DOMINIO.vercel.app/mcp`.)*
