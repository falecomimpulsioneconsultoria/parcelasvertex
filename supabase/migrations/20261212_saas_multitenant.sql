-- ============================================================================
-- Evolução SaaS Multi-Tenant
-- - Evolução de `public.empresas` (CNPJ, slug, plano, suspensão, imposto, updated_at)
-- - Isolamento por tenant em `public.administradoras` e `public.mcp_api_keys`
-- - Nova tabela `public.tenant_api_integracoes` (APIs / Webhooks por tenant)
-- - RLS + GRANTs explícitos para anon, authenticated e service_role
-- Script 100% idempotente (seguro para re-execução no Supabase Dashboard > SQL Editor)
-- ============================================================================

-- ============================================================================
-- 1. EVOLUÇÃO DE TABELA: public.empresas
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.empresas (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT true,
  empresa_mae_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS cnpj TEXT;
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS plano TEXT DEFAULT 'standard';
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS motivo_suspensao TEXT;
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS suspenso_em TIMESTAMPTZ;
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS percentual_imposto NUMERIC DEFAULT 0;
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.empresas ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.empresas TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.empresas TO authenticated;
GRANT ALL ON public.empresas TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
GRANT INSERT, UPDATE, DELETE ON public.empresas TO anon;

DROP POLICY IF EXISTS "empresas_acesso_app" ON public.empresas;
CREATE POLICY "empresas_acesso_app"
  ON public.empresas
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 2. EVOLUÇÃO DE TABELA: public.administradoras
-- ============================================================================
ALTER TABLE public.administradoras ADD COLUMN IF NOT EXISTS empresa_id TEXT;

CREATE INDEX IF NOT EXISTS idx_administradoras_empresa_id
  ON public.administradoras (empresa_id);

ALTER TABLE public.administradoras ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.administradoras TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.administradoras TO authenticated;
GRANT ALL ON public.administradoras TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
GRANT INSERT, UPDATE, DELETE ON public.administradoras TO anon;

DROP POLICY IF EXISTS "administradoras_acesso_app" ON public.administradoras;
CREATE POLICY "administradoras_acesso_app"
  ON public.administradoras
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 3. EVOLUÇÃO DE TABELA: public.mcp_api_keys
-- ============================================================================
ALTER TABLE public.mcp_api_keys ADD COLUMN IF NOT EXISTS empresa_id TEXT;

CREATE INDEX IF NOT EXISTS idx_mcp_api_keys_empresa_id
  ON public.mcp_api_keys (empresa_id);

UPDATE public.mcp_api_keys k
SET empresa_id = u.empresa_id
FROM public.usuarios u
WHERE k.user_id = u.id
  AND k.empresa_id IS NULL;

-- ============================================================================
-- 4. NOVA TABELA: public.tenant_api_integracoes
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tenant_api_integracoes (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL,
  nome TEXT NOT NULL,
  categoria TEXT NOT NULL DEFAULT 'webhook' CHECK (categoria IN ('webhook', 'erp', 'crm', 'administradora', 'automacao', 'outro')),
  base_url TEXT NOT NULL,
  metodo TEXT NOT NULL DEFAULT 'POST' CHECK (metodo IN ('GET', 'POST', 'PUT', 'PATCH')),
  auth_tipo TEXT NOT NULL DEFAULT 'bearer' CHECK (auth_tipo IN ('none', 'bearer', 'api_key', 'basic')),
  auth_header TEXT DEFAULT 'Authorization',
  auth_token TEXT,
  eventos TEXT[] DEFAULT '{}',
  headers_extra JSONB DEFAULT '{}'::jsonb,
  ativo BOOLEAN NOT NULL DEFAULT true,
  ultimo_teste_em TIMESTAMPTZ,
  ultimo_teste_ok BOOLEAN,
  ultimo_teste_status INTEGER,
  ultimo_teste_msg TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_api_integracoes_empresa
  ON public.tenant_api_integracoes (empresa_id, ativo);

ALTER TABLE public.tenant_api_integracoes ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.tenant_api_integracoes TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_api_integracoes TO authenticated;
GRANT ALL ON public.tenant_api_integracoes TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
GRANT INSERT, UPDATE, DELETE ON public.tenant_api_integracoes TO anon;

DROP POLICY IF EXISTS "tenant_api_integracoes_acesso_app" ON public.tenant_api_integracoes;
CREATE POLICY "tenant_api_integracoes_acesso_app"
  ON public.tenant_api_integracoes
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);
