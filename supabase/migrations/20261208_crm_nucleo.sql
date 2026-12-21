-- ============================================================================
-- Fase 2 — Núcleo CRM (Funil de Oportunidades, Timeline 360° e Evolução Clientes)
-- Execute este script no Supabase Dashboard > SQL Editor
-- ============================================================================

-- 1. Evolução incremental das tabelas existentes
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS vendedor_id TEXT;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS origem TEXT;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS status_relacionamento TEXT DEFAULT 'ativo';
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}';
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.vendas ADD COLUMN IF NOT EXISTS oportunidade_id TEXT;

-- ============================================================================
-- 2. ETAPAS DO FUNIL (Pipeline configurável por empresa)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.crm_etapas_funil (
  id TEXT PRIMARY KEY DEFAULT ('etp_' || replace(gen_random_uuid()::text, '-', '')),
  empresa_id TEXT NOT NULL,
  nome TEXT NOT NULL,
  ordem INTEGER NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'aberto' CHECK (tipo IN ('aberto', 'ganho', 'perdido')),
  cor TEXT DEFAULT '#6366f1',
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_etapas_empresa ON public.crm_etapas_funil (empresa_id, ordem);

ALTER TABLE public.crm_etapas_funil ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.crm_etapas_funil TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_etapas_funil TO authenticated;
GRANT ALL ON public.crm_etapas_funil TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
-- Ao migrar para Supabase Auth, restrinja esta policy por `auth.jwt()`.
GRANT INSERT, UPDATE, DELETE ON public.crm_etapas_funil TO anon;

DROP POLICY IF EXISTS "crm_etapas_funil_acesso_app" ON public.crm_etapas_funil;
CREATE POLICY "crm_etapas_funil_acesso_app"
  ON public.crm_etapas_funil
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 3. OPORTUNIDADES / NEGÓCIOS (Pré-venda antes de virar cota em `vendas`)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.crm_oportunidades (
  id TEXT PRIMARY KEY DEFAULT ('opp_' || replace(gen_random_uuid()::text, '-', '')),
  empresa_id TEXT NOT NULL,
  cliente_id TEXT NOT NULL,
  cliente_nome TEXT,
  vendedor_id TEXT,
  vendedor_nome TEXT,
  etapa_id TEXT NOT NULL,
  administradora_id TEXT,
  administradora_nome TEXT,
  tabela TEXT,
  qtd_parcelas INTEGER,
  titulo TEXT NOT NULL,
  segmento TEXT NOT NULL CHECK (segmento IN ('Imóveis', 'Autos Leves', 'Pesados')),
  valor_credito_estimado NUMERIC(14,2) NOT NULL DEFAULT 0,
  valor_parcela_estimado NUMERIC(12,2),
  origem TEXT,
  temperatura TEXT DEFAULT 'morno' CHECK (temperatura IN ('frio', 'morno', 'quente')),
  probabilidade INTEGER DEFAULT 20 CHECK (probabilidade BETWEEN 0 AND 100),
  data_previsao_fechamento DATE,
  status TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'ganha', 'perdida')),
  motivo_perda TEXT,
  observacoes TEXT,
  venda_gerada_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_opp_empresa_etapa ON public.crm_oportunidades (empresa_id, etapa_id, status);
CREATE INDEX IF NOT EXISTS idx_crm_opp_vendedor ON public.crm_oportunidades (vendedor_id, status);
CREATE INDEX IF NOT EXISTS idx_crm_opp_cliente ON public.crm_oportunidades (cliente_id);

ALTER TABLE public.crm_oportunidades ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.crm_oportunidades TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_oportunidades TO authenticated;
GRANT ALL ON public.crm_oportunidades TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
-- Ao migrar para Supabase Auth, restrinja esta policy por `auth.jwt()`.
GRANT INSERT, UPDATE, DELETE ON public.crm_oportunidades TO anon;

DROP POLICY IF EXISTS "crm_oportunidades_acesso_app" ON public.crm_oportunidades;
CREATE POLICY "crm_oportunidades_acesso_app"
  ON public.crm_oportunidades
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 4. INTERAÇÕES / TIMELINE 360° (WhatsApp, ligações, notas, pós-venda)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.crm_interacoes (
  id TEXT PRIMARY KEY DEFAULT ('int_' || replace(gen_random_uuid()::text, '-', '')),
  empresa_id TEXT NOT NULL,
  cliente_id TEXT NOT NULL,
  oportunidade_id TEXT,
  venda_id TEXT,
  usuario_id TEXT,
  usuario_nome TEXT,
  tipo TEXT NOT NULL CHECK (tipo IN ('nota', 'whatsapp', 'ligacao', 'email', 'reuniao', 'status_pos_venda', 'sistema')),
  direcao TEXT CHECK (direcao IN ('entrada', 'saida', 'interno')),
  resumo TEXT NOT NULL,
  detalhes TEXT,
  ocorrido_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_int_cliente_data ON public.crm_interacoes (cliente_id, ocorrido_em DESC);
CREATE INDEX IF NOT EXISTS idx_crm_int_venda ON public.crm_interacoes (venda_id, ocorrido_em DESC);

ALTER TABLE public.crm_interacoes ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.crm_interacoes TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_interacoes TO authenticated;
GRANT ALL ON public.crm_interacoes TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
-- Ao migrar para Supabase Auth, restrinja esta policy por `auth.jwt()`.
GRANT INSERT, UPDATE, DELETE ON public.crm_interacoes TO anon;

DROP POLICY IF EXISTS "crm_interacoes_acesso_app" ON public.crm_interacoes;
CREATE POLICY "crm_interacoes_acesso_app"
  ON public.crm_interacoes
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);
