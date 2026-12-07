-- ============================================================================
-- Tabela de Chaves MCP Individuais por Usuário (Modelo Finances AI)
-- Execute este script no Supabase Dashboard > SQL Editor
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.mcp_api_keys (
  id TEXT PRIMARY KEY DEFAULT ('mcptok_' || replace(gen_random_uuid()::text, '-', '')),
  user_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT 'Minha IA (MCP)',
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mcp_api_keys_user_id ON public.mcp_api_keys (user_id);
CREATE INDEX IF NOT EXISTS idx_mcp_api_keys_key_hash ON public.mcp_api_keys (key_hash);

-- Segurança e permissões explícitas conforme política Data API do Supabase
ALTER TABLE public.mcp_api_keys ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.mcp_api_keys TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mcp_api_keys TO authenticated;
GRANT ALL ON public.mcp_api_keys TO service_role;

-- Como o painel autentica via tabela própria `usuarios` usando a anon key no frontend,
-- libera escrita na tabela para que cada usuário crie/revogue/exclua suas chaves no painel.
GRANT INSERT, UPDATE, DELETE ON public.mcp_api_keys TO anon;

DROP POLICY IF EXISTS "mcp_api_keys_acesso_app" ON public.mcp_api_keys;
CREATE POLICY "mcp_api_keys_acesso_app"
  ON public.mcp_api_keys
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);
