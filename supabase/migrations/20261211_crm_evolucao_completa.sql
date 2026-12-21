-- ============================================================================
-- Evolução Completa do CRM (Fases 1, 2 e 3)
-- - Storage bucket `relatorios-adm-pdfs` + evolução de `relatorios_comissao_pdf`
-- - Enriquecimento de `clientes` e `crm_oportunidades`
-- - Nova tabela `crm_agendamentos` (Agenda Comercial + Google Calendar)
-- - Evolução de `crm_regua_automacoes` e `crm_regua_disparos` (Escopo Funil + AtendeCon)
-- - Novas tabelas `crm_integracao_atendecon` e `crm_automacao_fila`
-- Script 100% idempotente (seguro para re-execução no Supabase Dashboard > SQL Editor)
-- ============================================================================

-- ============================================================================
-- 1. STORAGE BUCKET: relatorios-adm-pdfs (PDFs de Relatórios de Comissões ADM)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'relatorios-adm-pdfs',
  'relatorios-adm-pdfs',
  false,
  15728640,
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "relatorios_adm_pdfs_select" ON storage.objects;
CREATE POLICY "relatorios_adm_pdfs_select"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated, service_role
  USING (bucket_id = 'relatorios-adm-pdfs');

DROP POLICY IF EXISTS "relatorios_adm_pdfs_insert" ON storage.objects;
CREATE POLICY "relatorios_adm_pdfs_insert"
  ON storage.objects
  FOR INSERT
  TO anon, authenticated, service_role
  WITH CHECK (bucket_id = 'relatorios-adm-pdfs');

DROP POLICY IF EXISTS "relatorios_adm_pdfs_update" ON storage.objects;
CREATE POLICY "relatorios_adm_pdfs_update"
  ON storage.objects
  FOR UPDATE
  TO anon, authenticated, service_role
  USING (bucket_id = 'relatorios-adm-pdfs')
  WITH CHECK (bucket_id = 'relatorios-adm-pdfs');

DROP POLICY IF EXISTS "relatorios_adm_pdfs_delete" ON storage.objects;
CREATE POLICY "relatorios_adm_pdfs_delete"
  ON storage.objects
  FOR DELETE
  TO anon, authenticated, service_role
  USING (bucket_id = 'relatorios-adm-pdfs');

-- ============================================================================
-- 2. TABELA: public.relatorios_comissao_pdf
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.relatorios_comissao_pdf (
  id TEXT PRIMARY KEY,
  nome_arquivo TEXT NOT NULL,
  numero_documento TEXT NOT NULL,
  codigo_pn TEXT,
  nome_pn TEXT,
  cnpj TEXT,
  data_geracao_iso TEXT,
  data_geracao_br TEXT,
  data_recebimento_input TEXT,
  nota_fiscal_input TEXT,
  total_valor_base NUMERIC DEFAULT 0,
  total_liquido NUMERIC DEFAULT 0,
  qtd_itens INTEGER DEFAULT 0,
  dados_pdf JSONB NOT NULL DEFAULT '{}'::jsonb,
  vinculos_manuais JSONB DEFAULT '{}'::jsonb,
  ajustes_pendentes JSONB DEFAULT '{}'::jsonb,
  processado BOOLEAN DEFAULT false,
  data_processamento TIMESTAMPTZ,
  empresa_id TEXT,
  administradora_id TEXT,
  administradora_nome TEXT,
  competencia TEXT,
  usuario_id TEXT,
  usuario_nome TEXT,
  arquivo_hash TEXT,
  arquivo_tamanho_bytes INTEGER,
  storage_bucket TEXT DEFAULT 'relatorios-adm-pdfs',
  storage_path TEXT,
  status_conciliacao TEXT DEFAULT 'pendente',
  resumo_conciliacao JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS ajustes_pendentes JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS processado BOOLEAN DEFAULT false;
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS data_processamento TIMESTAMPTZ;
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS empresa_id TEXT;
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS administradora_id TEXT;
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS administradora_nome TEXT;
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS competencia TEXT;
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS usuario_id TEXT;
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS usuario_nome TEXT;
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS arquivo_hash TEXT;
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS arquivo_tamanho_bytes INTEGER;
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS storage_bucket TEXT DEFAULT 'relatorios-adm-pdfs';
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS storage_path TEXT;
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS status_conciliacao TEXT DEFAULT 'pendente';
ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS resumo_conciliacao JSONB DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_relatorios_pdf_empresa_comp
  ON public.relatorios_comissao_pdf (empresa_id, competencia DESC);
CREATE INDEX IF NOT EXISTS idx_relatorios_pdf_adm_comp
  ON public.relatorios_comissao_pdf (administradora_id, competencia DESC);
CREATE INDEX IF NOT EXISTS idx_relatorios_pdf_hash
  ON public.relatorios_comissao_pdf (arquivo_hash)
  WHERE arquivo_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_relatorios_pdf_numero_doc
  ON public.relatorios_comissao_pdf (numero_documento);

ALTER TABLE public.relatorios_comissao_pdf ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.relatorios_comissao_pdf TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.relatorios_comissao_pdf TO authenticated;
GRANT ALL ON public.relatorios_comissao_pdf TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
GRANT INSERT, UPDATE, DELETE ON public.relatorios_comissao_pdf TO anon;

DROP POLICY IF EXISTS "relatorios_comissao_pdf_acesso_app" ON public.relatorios_comissao_pdf;
CREATE POLICY "relatorios_comissao_pdf_acesso_app"
  ON public.relatorios_comissao_pdf
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 3. EVOLUÇÃO DE TABELAS EXISTENTES: public.clientes e public.crm_oportunidades
-- ============================================================================
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS qualificacao_lead TEXT;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS data_nascimento DATE;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS cidade TEXT;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS uf TEXT;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS profissao TEXT;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS faixa_renda TEXT;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS temperatura TEXT;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS segmento_interesse TEXT;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS credito_desejado NUMERIC(14,2);
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS prazo_desejado INTEGER;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS proximo_passo TEXT;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS proximo_passo_data DATE;

CREATE INDEX IF NOT EXISTS idx_clientes_temperatura
  ON public.clientes (empresa_id, temperatura)
  WHERE temperatura IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_clientes_proximo_passo_data
  ON public.clientes (empresa_id, proximo_passo_data)
  WHERE proximo_passo_data IS NOT NULL;

ALTER TABLE public.crm_oportunidades
  ADD COLUMN IF NOT EXISTS etapa_alterada_em TIMESTAMPTZ DEFAULT NOW();

UPDATE public.crm_oportunidades
SET etapa_alterada_em = COALESCE(etapa_alterada_em, updated_at, created_at, NOW())
WHERE etapa_alterada_em IS NULL;

CREATE INDEX IF NOT EXISTS idx_crm_opp_etapa_alterada
  ON public.crm_oportunidades (empresa_id, etapa_id, etapa_alterada_em);

-- ============================================================================
-- 4. NOVA TABELA: public.crm_agendamentos (Agenda Comercial + Google Agenda)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.crm_agendamentos (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL,
  cliente_id TEXT,
  cliente_nome TEXT,
  oportunidade_id TEXT,
  vendedor_id TEXT,
  vendedor_nome TEXT,
  titulo TEXT NOT NULL,
  modalidade TEXT NOT NULL DEFAULT 'online' CHECK (modalidade IN ('presencial', 'online')),
  primeiro_atendimento BOOLEAN NOT NULL DEFAULT false,
  inicio_em TIMESTAMPTZ NOT NULL,
  fim_em TIMESTAMPTZ NOT NULL,
  local_ou_obs TEXT,
  status TEXT NOT NULL DEFAULT 'agendado' CHECK (status IN ('agendado', 'compareceu', 'nao_compareceu', 'remarcado', 'cancelado')),
  realizado_em TIMESTAMPTZ,
  remarcado_de_id TEXT,
  google_calendar_id TEXT,
  google_event_id TEXT,
  google_html_link TEXT,
  google_meet_link TEXT,
  sync_status TEXT NOT NULL DEFAULT 'local' CHECK (sync_status IN ('local', 'pendente', 'sincronizado', 'erro')),
  sync_erro TEXT,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_agendamentos_empresa_inicio
  ON public.crm_agendamentos (empresa_id, inicio_em DESC);
CREATE INDEX IF NOT EXISTS idx_crm_agendamentos_vendedor_inicio
  ON public.crm_agendamentos (vendedor_id, inicio_em DESC);
CREATE INDEX IF NOT EXISTS idx_crm_agendamentos_cliente
  ON public.crm_agendamentos (cliente_id, inicio_em DESC);
CREATE INDEX IF NOT EXISTS idx_crm_agendamentos_oportunidade
  ON public.crm_agendamentos (oportunidade_id);
CREATE INDEX IF NOT EXISTS idx_crm_agendamentos_status
  ON public.crm_agendamentos (empresa_id, status, inicio_em);

ALTER TABLE public.crm_agendamentos ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.crm_agendamentos TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_agendamentos TO authenticated;
GRANT ALL ON public.crm_agendamentos TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
GRANT INSERT, UPDATE, DELETE ON public.crm_agendamentos TO anon;

DROP POLICY IF EXISTS "crm_agendamentos_acesso_app" ON public.crm_agendamentos;
CREATE POLICY "crm_agendamentos_acesso_app"
  ON public.crm_agendamentos
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 5. EVOLUÇÃO DE RÉGUA DE AUTOMAÇÕES E DISPAROS (Escopo Funil + AtendeCon)
-- ============================================================================
ALTER TABLE public.crm_regua_automacoes ADD COLUMN IF NOT EXISTS escopo TEXT DEFAULT 'pos_venda';
ALTER TABLE public.crm_regua_automacoes ADD COLUMN IF NOT EXISTS etapa_id TEXT;
ALTER TABLE public.crm_regua_automacoes ADD COLUMN IF NOT EXISTS delay_dias INTEGER DEFAULT 0;
ALTER TABLE public.crm_regua_automacoes ADD COLUMN IF NOT EXISTS antecedencia_horas INTEGER DEFAULT 24;
ALTER TABLE public.crm_regua_automacoes ADD COLUMN IF NOT EXISTS modo_envio TEXT DEFAULT 'manual';

-- Atualiza constraint de gatilho para aceitar gatilhos de pós-venda + funil + agendamentos
DO $$
DECLARE
  v_constraint TEXT;
BEGIN
  FOR v_constraint IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'crm_regua_automacoes'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%gatilho%'
  LOOP
    EXECUTE format('ALTER TABLE public.crm_regua_automacoes DROP CONSTRAINT IF EXISTS %I', v_constraint);
  END LOOP;

  ALTER TABLE public.crm_regua_automacoes
    ADD CONSTRAINT crm_regua_automacoes_gatilho_check
    CHECK (gatilho IN (
      'parcela_vencer_3d',
      'parcela_vencida_1d',
      'parcela_vencida_7d',
      'status_vai_atrasar',
      'status_vai_cancelar',
      'etapa_entrou',
      'etapa_parado_dias',
      'agendamento_lembrete',
      'agendamento_nao_compareceu'
    ));
END $$;

ALTER TABLE public.crm_regua_disparos ADD COLUMN IF NOT EXISTS oportunidade_id TEXT;
ALTER TABLE public.crm_regua_disparos ADD COLUMN IF NOT EXISTS provedor TEXT DEFAULT 'atendecon';
ALTER TABLE public.crm_regua_disparos ADD COLUMN IF NOT EXISTS external_message_id TEXT;

CREATE INDEX IF NOT EXISTS idx_crm_regua_disparos_oportunidade
  ON public.crm_regua_disparos (oportunidade_id)
  WHERE oportunidade_id IS NOT NULL;

-- ============================================================================
-- 6. NOVA TABELA: public.crm_integracao_atendecon (Configuração WhatsApp AtendeCon / n8n)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.crm_integracao_atendecon (
  empresa_id TEXT PRIMARY KEY,
  ativo BOOLEAN NOT NULL DEFAULT false,
  provedor TEXT NOT NULL DEFAULT 'atendecon' CHECK (provedor IN ('atendecon', 'n8n')),
  base_url TEXT,
  endpoint_envio TEXT DEFAULT '/send-message',
  api_token TEXT,
  instancia_sessao TEXT,
  modo_envio_padrao TEXT NOT NULL DEFAULT 'manual' CHECK (modo_envio_padrao IN ('manual', 'automatico')),
  horario_inicio TEXT DEFAULT '08:00',
  horario_fim TEXT DEFAULT '19:00',
  webhook_inbound_secret TEXT,
  criar_lead_inbound BOOLEAN NOT NULL DEFAULT true,
  ultimo_teste_em TIMESTAMPTZ,
  ultimo_teste_ok BOOLEAN,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.crm_integracao_atendecon ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.crm_integracao_atendecon TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_integracao_atendecon TO authenticated;
GRANT ALL ON public.crm_integracao_atendecon TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
GRANT INSERT, UPDATE, DELETE ON public.crm_integracao_atendecon TO anon;

DROP POLICY IF EXISTS "crm_integracao_atendecon_acesso_app" ON public.crm_integracao_atendecon;
CREATE POLICY "crm_integracao_atendecon_acesso_app"
  ON public.crm_integracao_atendecon
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 7. NOVA TABELA: public.crm_automacao_fila (Fila de Disparos / Aprovação)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.crm_automacao_fila (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL,
  regra_codigo TEXT NOT NULL,
  escopo TEXT DEFAULT 'funil',
  cliente_id TEXT,
  cliente_nome TEXT,
  oportunidade_id TEXT,
  agendamento_id TEXT,
  telefone TEXT,
  mensagem TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovado', 'enviado', 'erro', 'cancelado')),
  modo_envio TEXT NOT NULL DEFAULT 'manual',
  agendado_para TIMESTAMPTZ DEFAULT NOW(),
  enviado_em TIMESTAMPTZ,
  erro_detalhe TEXT,
  chave_deduplicacao TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_automacao_fila_empresa_status
  ON public.crm_automacao_fila (empresa_id, status, agendado_para);
CREATE INDEX IF NOT EXISTS idx_crm_automacao_fila_cliente
  ON public.crm_automacao_fila (cliente_id);
CREATE INDEX IF NOT EXISTS idx_crm_automacao_fila_oportunidade
  ON public.crm_automacao_fila (oportunidade_id);
CREATE INDEX IF NOT EXISTS idx_crm_automacao_fila_agendamento
  ON public.crm_automacao_fila (agendamento_id);

ALTER TABLE public.crm_automacao_fila ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.crm_automacao_fila TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_automacao_fila TO authenticated;
GRANT ALL ON public.crm_automacao_fila TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
GRANT INSERT, UPDATE, DELETE ON public.crm_automacao_fila TO anon;

DROP POLICY IF EXISTS "crm_automacao_fila_acesso_app" ON public.crm_automacao_fila;
CREATE POLICY "crm_automacao_fila_acesso_app"
  ON public.crm_automacao_fila
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);
