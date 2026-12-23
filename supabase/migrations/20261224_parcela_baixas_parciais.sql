-- ============================================================================
-- Migration: Tabela filha public.parcela_baixas_parciais (baixas parciais de parcelas)
-- Cada registro representa um pagamento/baixa individual vinculado a uma parcela pai
-- via chave lógica estrita parent_id = `${venda_id}::${mes_chave}`.
-- Script 100% idempotente (seguro para re-execução no Supabase Dashboard > SQL Editor)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.parcela_baixas_parciais (
  id TEXT PRIMARY KEY,
  parent_id TEXT NOT NULL,
  venda_id TEXT NOT NULL,
  mes_chave TEXT NOT NULL,
  empresa_id TEXT,
  valor NUMERIC(14,2) NOT NULL CHECK (valor > 0),
  data_pagamento DATE NOT NULL,
  efetivado BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'Paga',
  numero_relatorio TEXT,
  nota_fiscal TEXT,
  observacao TEXT,
  origem TEXT DEFAULT 'pdf_import',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_parcela_baixas_parciais_parent_data
  ON public.parcela_baixas_parciais (parent_id, data_pagamento);

CREATE INDEX IF NOT EXISTS idx_parcela_baixas_parciais_venda_mes
  ON public.parcela_baixas_parciais (venda_id, mes_chave);

CREATE INDEX IF NOT EXISTS idx_parcela_baixas_parciais_empresa_id
  ON public.parcela_baixas_parciais (empresa_id);

ALTER TABLE public.parcela_baixas_parciais ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.parcela_baixas_parciais TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.parcela_baixas_parciais TO authenticated;
GRANT ALL ON public.parcela_baixas_parciais TO service_role;
-- Compatibilidade com autenticação atual via tabela própria usuarios usando anon key
GRANT INSERT, UPDATE, DELETE ON public.parcela_baixas_parciais TO anon;

DROP POLICY IF EXISTS "parcela_baixas_parciais_acesso_app" ON public.parcela_baixas_parciais;
CREATE POLICY "parcela_baixas_parciais_acesso_app"
  ON public.parcela_baixas_parciais
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);
