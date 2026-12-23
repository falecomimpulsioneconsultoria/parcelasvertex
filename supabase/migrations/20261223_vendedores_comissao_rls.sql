-- ============================================================================
-- Migration: Garantir schema, índice, RLS e GRANTs de public.vendedores
-- Script 100% idempotente (seguro para re-execução no Supabase Dashboard > SQL Editor)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.vendedores (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  ativo BOOLEAN NOT NULL DEFAULT true,
  percentual_comissao NUMERIC DEFAULT 0,
  empresa_id TEXT
);

ALTER TABLE public.vendedores
  ADD COLUMN IF NOT EXISTS percentual_comissao NUMERIC DEFAULT 0;

ALTER TABLE public.vendedores
  ADD COLUMN IF NOT EXISTS empresa_id TEXT;

CREATE INDEX IF NOT EXISTS idx_vendedores_empresa_id
  ON public.vendedores (empresa_id);

ALTER TABLE public.vendedores ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.vendedores TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendedores TO authenticated;
GRANT ALL ON public.vendedores TO service_role;
-- Compatibilidade com autenticação atual via tabela própria usuarios usando anon key
GRANT INSERT, UPDATE, DELETE ON public.vendedores TO anon;

DROP POLICY IF EXISTS "vendedores_acesso_app" ON public.vendedores;
CREATE POLICY "vendedores_acesso_app"
  ON public.vendedores
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);
