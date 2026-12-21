-- ============================================================================
-- Dashboard Comercial — Campos Opcionais Retrocompatíveis nas Tabelas Existentes
-- Script 100% idempotente (seguro para re-execução no Supabase Dashboard > SQL Editor)
-- ============================================================================

-- 1. Clientes: qualificação comercial do lead e rastreamento de atualização
ALTER TABLE public.clientes
  ADD COLUMN IF NOT EXISTS qualificacao_lead TEXT
  CHECK (qualificacao_lead IN ('parcelado', 'indefinido'));

ALTER TABLE public.clientes
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 2. Interações CRM: modalidade, 1º atendimento e status de comparecimento
ALTER TABLE public.crm_interacoes
  ADD COLUMN IF NOT EXISTS modalidade_atendimento TEXT
  CHECK (modalidade_atendimento IN ('presencial', 'online'));

ALTER TABLE public.crm_interacoes
  ADD COLUMN IF NOT EXISTS primeiro_atendimento BOOLEAN DEFAULT false;

ALTER TABLE public.crm_interacoes
  ADD COLUMN IF NOT EXISTS status_comparecimento TEXT
  CHECK (status_comparecimento IN ('compareceu', 'nao_compareceu', 'agendado'));

-- 3. Tarefas CRM: modalidade, 1º atendimento e status de comparecimento
ALTER TABLE public.crm_tarefas
  ADD COLUMN IF NOT EXISTS modalidade_atendimento TEXT
  CHECK (modalidade_atendimento IN ('presencial', 'online'));

ALTER TABLE public.crm_tarefas
  ADD COLUMN IF NOT EXISTS primeiro_atendimento BOOLEAN DEFAULT false;

ALTER TABLE public.crm_tarefas
  ADD COLUMN IF NOT EXISTS status_comparecimento TEXT
  CHECK (status_comparecimento IN ('compareceu', 'nao_compareceu', 'agendado'));

-- 4. Vendas: modalidade, tipo de comissão comercial, esteira de contratos e canal de origem
ALTER TABLE public.vendas
  ADD COLUMN IF NOT EXISTS modalidade_venda TEXT
  CHECK (modalidade_venda IN ('presencial', 'online'));

ALTER TABLE public.vendas
  ADD COLUMN IF NOT EXISTS tipo_comissao_modalidade TEXT
  CHECK (tipo_comissao_modalidade IN ('Linear Parcela', 'Linear Antecipada', 'Adesão'));

ALTER TABLE public.vendas
  ADD COLUMN IF NOT EXISTS contrato_assinado BOOLEAN DEFAULT false;

ALTER TABLE public.vendas
  ADD COLUMN IF NOT EXISTS controle_qualidade_ok BOOLEAN DEFAULT false;

ALTER TABLE public.vendas
  ADD COLUMN IF NOT EXISTS pre_checada BOOLEAN DEFAULT false;

ALTER TABLE public.vendas
  ADD COLUMN IF NOT EXISTS checada_adm BOOLEAN DEFAULT false;

ALTER TABLE public.vendas
  ADD COLUMN IF NOT EXISTS origem_canal TEXT;

-- Índices opcionais para consultas analíticas do Dashboard Comercial
CREATE INDEX IF NOT EXISTS idx_clientes_qualificacao_lead
  ON public.clientes (qualificacao_lead)
  WHERE qualificacao_lead IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_vendas_origem_canal
  ON public.vendas (origem_canal)
  WHERE origem_canal IS NOT NULL;
