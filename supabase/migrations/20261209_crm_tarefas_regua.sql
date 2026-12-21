-- ============================================================================
-- Fase 3 — Agenda "Meu Dia" (Tarefas/Follow-ups) e Régua de Pós-Venda / n8n
-- Execute este script no Supabase Dashboard > SQL Editor
-- ============================================================================

-- 1. TAREFAS / FOLLOW-UPS DO CRM
CREATE TABLE IF NOT EXISTS public.crm_tarefas (
  id TEXT PRIMARY KEY DEFAULT ('tsk_' || replace(gen_random_uuid()::text, '-', '')),
  empresa_id TEXT NOT NULL,
  cliente_id TEXT,
  cliente_nome TEXT,
  oportunidade_id TEXT,
  venda_id TEXT,
  responsavel_id TEXT,
  responsavel_nome TEXT,
  tipo TEXT NOT NULL DEFAULT 'follow_up' CHECK (tipo IN ('follow_up', 'cobranca', 'pos_venda', 'reuniao', 'ligacao', 'whatsapp', 'outro')),
  titulo TEXT NOT NULL,
  descricao TEXT,
  prioridade TEXT NOT NULL DEFAULT 'media' CHECK (prioridade IN ('baixa', 'media', 'alta', 'urgente')),
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'em_andamento', 'concluida', 'cancelada')),
  data_vencimento DATE NOT NULL,
  hora_vencimento TEXT,
  origem_regra TEXT,
  chave_deduplicacao TEXT,
  concluida_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_tarefas_empresa_status
  ON public.crm_tarefas (empresa_id, status, data_vencimento);

CREATE INDEX IF NOT EXISTS idx_crm_tarefas_responsavel
  ON public.crm_tarefas (responsavel_id, status, data_vencimento);

CREATE INDEX IF NOT EXISTS idx_crm_tarefas_cliente
  ON public.crm_tarefas (cliente_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_crm_tarefas_dedup
  ON public.crm_tarefas (empresa_id, chave_deduplicacao)
  WHERE chave_deduplicacao IS NOT NULL AND status IN ('pendente', 'em_andamento');

ALTER TABLE public.crm_tarefas ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.crm_tarefas TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_tarefas TO authenticated;
GRANT ALL ON public.crm_tarefas TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
GRANT INSERT, UPDATE, DELETE ON public.crm_tarefas TO anon;

DROP POLICY IF EXISTS "crm_tarefas_acesso_app" ON public.crm_tarefas;
CREATE POLICY "crm_tarefas_acesso_app"
  ON public.crm_tarefas
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 2. REGRAS DA RÉGUA DE AUTOMAÇÃO / PÓS-VENDA
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.crm_regua_automacoes (
  id TEXT PRIMARY KEY DEFAULT ('reg_' || replace(gen_random_uuid()::text, '-', '')),
  empresa_id TEXT NOT NULL,
  codigo TEXT NOT NULL,
  nome TEXT NOT NULL,
  gatilho TEXT NOT NULL CHECK (gatilho IN ('parcela_vencer_3d', 'parcela_vencida_1d', 'parcela_vencida_7d', 'status_vai_atrasar', 'status_vai_cancelar')),
  ativo BOOLEAN NOT NULL DEFAULT true,
  canal TEXT NOT NULL DEFAULT 'whatsapp' CHECK (canal IN ('whatsapp', 'tarefa', 'ambos')),
  template_mensagem TEXT NOT NULL,
  webhook_n8n_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (empresa_id, codigo)
);

CREATE INDEX IF NOT EXISTS idx_crm_regua_automacoes_empresa
  ON public.crm_regua_automacoes (empresa_id, codigo);

ALTER TABLE public.crm_regua_automacoes ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.crm_regua_automacoes TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_regua_automacoes TO authenticated;
GRANT ALL ON public.crm_regua_automacoes TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
GRANT INSERT, UPDATE, DELETE ON public.crm_regua_automacoes TO anon;

DROP POLICY IF EXISTS "crm_regua_automacoes_acesso_app" ON public.crm_regua_automacoes;
CREATE POLICY "crm_regua_automacoes_acesso_app"
  ON public.crm_regua_automacoes
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 3. HISTÓRICO DE DISPAROS DA RÉGUA (WhatsApp / n8n)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.crm_regua_disparos (
  id TEXT PRIMARY KEY DEFAULT ('dsp_' || replace(gen_random_uuid()::text, '-', '')),
  empresa_id TEXT NOT NULL,
  regra_codigo TEXT NOT NULL,
  cliente_id TEXT,
  cliente_nome TEXT,
  venda_id TEXT,
  mes_chave TEXT,
  telefone TEXT,
  canal TEXT NOT NULL DEFAULT 'whatsapp',
  mensagem TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'enviado' CHECK (status IN ('enviado', 'erro', 'pendente')),
  resposta_webhook TEXT,
  usuario_nome TEXT,
  disparado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_regua_disparos_empresa
  ON public.crm_regua_disparos (empresa_id, disparado_em DESC);

ALTER TABLE public.crm_regua_disparos ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.crm_regua_disparos TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_regua_disparos TO authenticated;
GRANT ALL ON public.crm_regua_disparos TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
GRANT INSERT, UPDATE, DELETE ON public.crm_regua_disparos TO anon;

DROP POLICY IF EXISTS "crm_regua_disparos_acesso_app" ON public.crm_regua_disparos;
CREATE POLICY "crm_regua_disparos_acesso_app"
  ON public.crm_regua_disparos
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);
