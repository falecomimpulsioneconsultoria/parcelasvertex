-- ============================================================================
-- Separação entre Super Admin da Plataforma e Master do Tenant (InvestCon)
-- - RLS + GRANTs explícitos para anon, authenticated e service_role em public.usuarios
-- - Vinculação de master@apex.com ao tenant InvestCon - Master com role = 'master'
-- - Seed idempotente do usuário Super Admin (superadmin@apex.com / role = 'super_master')
-- Script 100% idempotente (seguro para re-execução no Supabase Dashboard > SQL Editor)
-- ============================================================================

-- ============================================================================
-- 1. GARANTIA DE COLUNAS, RLS E GRANTS EM public.usuarios
-- ============================================================================
ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS empresa_id TEXT;
ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS vendedor_id TEXT;

ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.usuarios TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.usuarios TO authenticated;
GRANT ALL ON public.usuarios TO service_role;

-- Compatibilidade com autenticação atual via tabela própria `usuarios` usando anon key.
GRANT INSERT, UPDATE, DELETE ON public.usuarios TO anon;

DROP POLICY IF EXISTS "usuarios_acesso_app" ON public.usuarios;
CREATE POLICY "usuarios_acesso_app"
  ON public.usuarios
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 2. HIERARQUIA MASTER: vincular master@apex.com ao tenant InvestCon - Master
-- ============================================================================
UPDATE public.usuarios
SET
  role = 'master',
  empresa_id = COALESCE(
    (SELECT id FROM public.empresas WHERE id = 'emp_vetex_master_1787074898183' LIMIT 1),
    (SELECT id FROM public.empresas WHERE empresa_mae_id IS NULL AND lower(nome) LIKE '%investcon%' LIMIT 1),
    'emp_vetex_master_1787074898183'
  ),
  nome = CASE
    WHEN nome = 'Super Administrador Master' THEN 'Master InvestCon'
    ELSE nome
  END
WHERE lower(email) = 'master@apex.com';

-- ============================================================================
-- 3. SEED IDEMPOTENTE DO SUPER ADMIN DA PLATAFORMA
-- ============================================================================
DO $$
DECLARE
  v_permissoes JSONB := '{
    "visualizar": true,
    "editarVendas": true,
    "cadastrarVendedores": true,
    "cadastrarRegras": true,
    "receberParcelas": true,
    "visualizarDashboardVendedores": true,
    "editarParcelas": true
  }'::jsonb;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.usuarios
    WHERE id = 'u_superadmin' OR lower(email) = 'superadmin@apex.com'
  ) THEN
    UPDATE public.usuarios
    SET
      nome = 'Super Admin Plataforma',
      email = 'superadmin@apex.com',
      senha = 'SuperAdmin@2026',
      role = 'super_master',
      empresa_id = NULL,
      permissoes = v_permissoes
    WHERE id = 'u_superadmin' OR lower(email) = 'superadmin@apex.com';
  ELSE
    INSERT INTO public.usuarios (
      id,
      nome,
      email,
      senha,
      role,
      empresa_id,
      permissoes
    ) VALUES (
      'u_superadmin',
      'Super Admin Plataforma',
      'superadmin@apex.com',
      'SuperAdmin@2026',
      'super_master',
      NULL,
      v_permissoes
    );
  END IF;
END $$;
