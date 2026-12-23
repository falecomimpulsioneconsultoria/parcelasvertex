import type { UserRole } from '../../types';

export type NavViewId =
  | 'dashboard'
  | 'meu_dia'
  | 'pipeline'
  | 'clientes'
  | 'vendas'
  | 'minhas_comissoes'
  | 'retencao_ltv'
  | 'relatorio'
  | 'conciliacao_pdf'
  | 'relatorio_comissoes'
  | 'repasse_empresas'
  | 'configuracoes';

export type NavGroupId = 'visao_geral' | 'comercial' | 'financeiro' | 'administracao';

export interface NavItemConfig {
  id: NavViewId;
  hash: string;
  label: string;
  group: NavGroupId;
  groupLabel: string;
  showPeriodBar: boolean;
}

export const NAV_GROUPS: Array<{ id: NavGroupId; label: string }> = [
  { id: 'visao_geral', label: 'Visão Geral' },
  { id: 'comercial', label: 'Comercial (CRM)' },
  { id: 'financeiro', label: 'Financeiro' },
  { id: 'administracao', label: 'Administração' },
];

export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    hash: '#/dashboard',
    label: 'Dashboard',
    group: 'visao_geral',
    groupLabel: 'Visão Geral',
    showPeriodBar: true,
  },
  {
    id: 'meu_dia',
    hash: '#/crm/meu-dia',
    label: 'Agenda & Meu Dia',
    group: 'comercial',
    groupLabel: 'Comercial (CRM)',
    showPeriodBar: false,
  },
  {
    id: 'pipeline',
    hash: '#/crm/pipeline',
    label: 'Pipeline & Simulador',
    group: 'comercial',
    groupLabel: 'Comercial (CRM)',
    showPeriodBar: false,
  },
  {
    id: 'clientes',
    hash: '#/crm/clientes',
    label: 'Clientes',
    group: 'comercial',
    groupLabel: 'Comercial (CRM)',
    showPeriodBar: false,
  },
  {
    id: 'vendas',
    hash: '#/crm/vendas',
    label: 'Vendas & Contratos',
    group: 'comercial',
    groupLabel: 'Comercial (CRM)',
    showPeriodBar: true,
  },
  {
    id: 'minhas_comissoes',
    hash: '#/crm/minhas-comissoes',
    label: 'Minhas Comissões',
    group: 'comercial',
    groupLabel: 'Comercial (Vendas)',
    showPeriodBar: true,
  },
  {
    id: 'retencao_ltv',
    hash: '#/crm/retencao',
    label: 'Pós-Venda & Retenção',
    group: 'comercial',
    groupLabel: 'Comercial (CRM)',
    showPeriodBar: true,
  },
  {
    id: 'relatorio',
    hash: '#/financeiro/recebimentos',
    label: 'Recebimentos',
    group: 'financeiro',
    groupLabel: 'Financeiro',
    showPeriodBar: true,
  },
  {
    id: 'conciliacao_pdf',
    hash: '#/financeiro/conciliacao',
    label: 'Conciliação PDF',
    group: 'financeiro',
    groupLabel: 'Financeiro',
    showPeriodBar: false,
  },
  {
    id: 'relatorio_comissoes',
    hash: '#/financeiro/comissoes',
    label: 'Comissões',
    group: 'financeiro',
    groupLabel: 'Financeiro',
    showPeriodBar: true,
  },
  {
    id: 'repasse_empresas',
    hash: '#/financeiro/repasses',
    label: 'Repasses',
    group: 'financeiro',
    groupLabel: 'Financeiro',
    showPeriodBar: true,
  },
  {
    id: 'configuracoes',
    hash: '#/configuracoes',
    label: 'Configurações',
    group: 'administracao',
    groupLabel: 'Administração',
    showPeriodBar: false,
  },
];

export const getNavItem = (view: NavViewId): NavItemConfig =>
  NAV_ITEMS.find((item) => item.id === view) ?? NAV_ITEMS[0];

export interface NavPermissionContext {
  role?: UserRole | string;
  podeVerFinanceiro: boolean;
  podeVerComissoesVendedores?: boolean;
  podeVerRecebimentos?: boolean;
  podeVerAbaRepasse: boolean;
  podeVerConciliacaoPdf: boolean;
  podeVerConfiguracoes: boolean;
  isAdminOuMaster?: boolean;
  superMasterComTenant?: boolean;
}

export const isViewAllowed = (view: NavViewId, ctx: NavPermissionContext): boolean => {
  if (ctx.role === 'super_master' && !ctx.superMasterComTenant) {
    return view === 'configuracoes';
  }
  const isVendedor = ctx.role === 'vendedor';
  if (isVendedor) {
    return (
      view === 'meu_dia' ||
      view === 'pipeline' ||
      view === 'clientes' ||
      view === 'vendas' ||
      view === 'minhas_comissoes' ||
      view === 'retencao_ltv'
    );
  }
  switch (view) {
    case 'dashboard':
    case 'clientes':
    case 'vendas':
    case 'retencao_ltv':
      return true;
    case 'meu_dia':
    case 'pipeline':
    case 'minhas_comissoes':
      return false;
    case 'relatorio':
      return Boolean(ctx.podeVerRecebimentos ?? ctx.podeVerFinanceiro);
    case 'relatorio_comissoes':
      return Boolean(ctx.podeVerComissoesVendedores ?? ctx.podeVerFinanceiro);
    case 'conciliacao_pdf':
      return ctx.podeVerFinanceiro && ctx.podeVerConciliacaoPdf;
    case 'repasse_empresas':
      return ctx.podeVerFinanceiro && ctx.podeVerAbaRepasse;
    case 'configuracoes':
      return ctx.podeVerConfiguracoes;
    default:
      return false;
  }
};

export const getNavGroupLabelForRole = (groupId: NavGroupId, role?: UserRole | string): string => {
  if (groupId === 'comercial') {
    return role === 'vendedor' ? 'Minha Carteira (Consulta)' : 'Comercial & Carteira';
  }
  return NAV_GROUPS.find((g) => g.id === groupId)?.label ?? '';
};

export const getNavLabelForRole = (item: NavItemConfig, role?: UserRole | string): string => {
  const isVendedor = role === 'vendedor';
  if (item.id === 'clientes') {
    return isVendedor ? 'Meus Clientes' : 'Base de Clientes';
  }
  if (item.id === 'vendas') {
    return isVendedor ? 'Minhas Vendas' : 'Vendas & Contratos';
  }
  if (item.id === 'retencao_ltv') {
    return isVendedor ? 'Pós-Venda da Carteira' : 'Retenção & LTV';
  }
  return item.label;
};

export const getDefaultView = (role?: UserRole | string, superMasterComTenant?: boolean): NavViewId => {
  if (role === 'super_master') return superMasterComTenant ? 'dashboard' : 'configuracoes';
  return role === 'vendedor' ? 'vendas' : 'dashboard';
};

export const parseHashRoute = (hash: string): { view: NavViewId; clienteId?: string } => {
  const limpo = (hash || '').replace(/^#/, '').split('?')[0].replace(/\/+$/, '');
  if (!limpo || limpo === '/') {
    return { view: 'dashboard' };
  }

  if (limpo.startsWith('/crm/clientes/')) {
    const clienteId = decodeURIComponent(limpo.slice('/crm/clientes/'.length));
    return { view: 'clientes', clienteId: clienteId || undefined };
  }

  const matched = NAV_ITEMS.find((item) => item.hash.replace(/^#/, '') === limpo);
  if (matched) {
    return { view: matched.id };
  }

  return { view: 'dashboard' };
};

export const buildHashRoute = (view: NavViewId, clienteId?: string): string => {
  if (view === 'clientes' && clienteId) {
    return `#/crm/clientes/${encodeURIComponent(clienteId)}`;
  }
  return getNavItem(view).hash;
};

export const formatarLabelRole = (role?: string): string => {
  switch (role) {
    case 'super_master':
      return 'Super Admin';
    case 'master':
      return 'Master';
    case 'editor':
      return 'ADM / Operacional';
    case 'representante':
      return 'Representante (Leitura Fin.)';
    case 'financeiro':
      return 'Financeiro';
    case 'financeiro_master':
      return 'Financeiro Master';
    case 'vendedor':
      return 'Vendedor';
    case 'visualizador':
      return 'Visualizador';
    default:
      return role || 'Usuário';
  }
};
