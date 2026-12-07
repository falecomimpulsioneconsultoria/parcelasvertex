import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type SegmentoType = 'Imóveis' | 'Autos Leves' | 'Pesados';
export type TipoTabela = 'Linear' | 'Adesão';
export type StatusParcela = 'A vencer' | 'Vencida' | 'Paga' | 'Cancelada' | 'Estornada';
export type StatusComissao = 'A pagar' | 'Paga' | 'Contestada';
export type StatusCliente = 'Ativo' | 'Cancelado';
export type StatusPosVenda = 'Em Dias' | 'Vai Pagar' | 'Vai Atrasar' | 'Vai Cancelar';

export interface Empresa {
  id: string;
  nome: string;
  ativo: boolean;
  empresaMaeId?: string;
  percentualImposto?: number;
}

export interface Administradora {
  id: string;
  nome: string;
  ativo: boolean;
  createdAt?: string;
}

export interface Vendedor {
  id: string;
  nome: string;
  email: string;
  ativo: boolean;
  percentualComissao?: number;
  empresaId?: string;
}

export interface Cliente {
  id: string;
  nome: string;
  cpfCnpj?: string;
  telefone?: string;
  email?: string;
  observacoes?: string;
  empresaId?: string;
  createdAt?: string;
}

export interface RegraMaster {
  id: string;
  empresaId?: string;
  administradoraId?: string;
  administradoraNome?: string;
  segmento: SegmentoType;
  tabela: string;
  qtdParcelas: number;
  tipoTabela?: TipoTabela;
  percentualComissao: number;
  percentualAdesao?: number;
  percentualMensal?: number;
  percentuaisParcelas?: number[];
  percentualComissaoContemplacao?: number;
}

export interface RegraFilha {
  id: string;
  empresaFilhaId: string;
  regraMasterId: string;
  administradoraId?: string;
  administradoraNome?: string;
  tipoTabela?: TipoTabela;
  percentualComissao: number;
  percentualAdesao?: number;
  percentualMensal?: number;
  percentuaisParcelas?: number[];
  percentualComissaoContemplacao?: number;
}

export interface MesProjecao {
  valorVenda: number;
  valorParcela: number;
  comissaoGerada: number;
  comissaoManual?: boolean;
  status: StatusParcela;
  statusComissao?: StatusComissao;
  dataVencimento: string;
  dataPrevisaoRecebimento?: string;
  dataRecebimento?: string;
  recebida?: boolean;
  dataPagamentoCliente?: string;
  numeroRelatorioRecebimento?: string;
  dataRelatorioRecebimento?: string;
  notaFiscalRecebimento?: string;
  dataCancelamento?: string;
  repasseEmpresaPago?: boolean;
  dataRepasseEmpresa?: string;
  comprovanteRepasseEmpresa?: string;
  observacaoRepasseEmpresa?: string;
}

export type ProjecaoMensalType = Record<string, MesProjecao>;

export interface LancamentoVenda {
  id: string;
  cliente: string;
  clienteId?: string;
  administradoraId?: string;
  administradoraNome?: string;
  vendedorId?: string;
  vendedorNome?: string;
  dataVenda?: string;
  dataVencimentoCliente?: string;
  dataSegundaParcela?: string;
  dataAssembleia?: string;
  mesInicio?: string;
  segmento: SegmentoType;
  tabela: string;
  qtdParcelas: number;
  tipoTabela?: TipoTabela;
  percentualComissao: number;
  percentualAdesao?: number;
  percentualMensal?: number;
  percentuaisParcelas?: number[];
  valorVenda: number;
  valorParcela: number;
  projecaoMensal: ProjecaoMensalType;
  totalVendas: number;
  totalComissoes: number;
  statusCliente: StatusCliente;
  statusPosVenda?: StatusPosVenda;
  pac?: string;
  contemplado?: boolean;
  dataContemplacao?: string;
  comissaoContemplacao?: number;
  numeroRelatorio?: string;
  dataRelatorio?: string;
  empresaId?: string;
  vendaOrigemId?: string;
  isVendaEspelho?: boolean;
  empresaFilhaOrigemId?: string;
  createdAt?: string;
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      'Credenciais do Supabase não configuradas. Defina SUPABASE_URL (ou VITE_SUPABASE_URL) e SUPABASE_SERVICE_ROLE_KEY / SUPABASE_ANON_KEY (ou VITE_SUPABASE_ANON_KEY).'
    );
  }

  cachedClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return cachedClient;
}

export function mapVendaFromRow(v: Record<string, any>): LancamentoVenda {
  const proj = { ...(v.projecao_mensal || {}) };
  const pac = proj.__pac || '';
  const dataVencimentoCliente = proj.__dataVencimentoCliente || '';
  const dataAssembleia = proj.__dataAssembleia || '';
  const administradoraId = v.administradora_id || proj.__administradoraId || undefined;
  const administradoraNome = v.administradora_nome || proj.__administradoraNome || undefined;
  const statusPosVenda: StatusPosVenda =
    proj.__statusPosVenda && proj.__statusPosVenda !== 'Em Dias'
      ? proj.__statusPosVenda
      : v.status_pos_venda || proj.__statusPosVenda || 'Em Dias';

  delete proj.__pac;
  delete proj.__dataVencimentoCliente;
  delete proj.__dataAssembleia;
  delete proj.__administradoraId;
  delete proj.__administradoraNome;
  delete proj.__statusPosVenda;

  return {
    id: v.id,
    cliente: v.cliente,
    clienteId: v.cliente_id || undefined,
    administradoraId,
    administradoraNome,
    pac,
    vendedorId: v.vendedor_id || undefined,
    vendedorNome: v.vendedor_name || v.vendedor_nome || undefined,
    dataVenda: v.data_venda || undefined,
    dataSegundaParcela: v.data_segunda_parcela || undefined,
    dataVencimentoCliente,
    dataAssembleia,
    mesInicio: v.mes_inicio || undefined,
    segmento: v.segmento,
    tabela: v.tabela,
    qtdParcelas: Number(v.qtd_parcelas || 0),
    tipoTabela: (v.tipo_tabela as TipoTabela) || 'Linear',
    percentualComissao: Number(v.percentual_comissao || 0),
    percentualAdesao: v.percentual_adesao != null ? Number(v.percentual_adesao) : undefined,
    percentualMensal: v.percentual_mensal != null ? Number(v.percentual_mensal) : undefined,
    percentuaisParcelas: Array.isArray(v.percentuais_parcelas)
      ? v.percentuais_parcelas.map(Number)
      : undefined,
    valorVenda: Number(v.valor_venda || 0),
    valorParcela: Number(v.valor_parcela || 0),
    projecaoMensal: proj as ProjecaoMensalType,
    totalVendas: Number(v.total_vendas || 0),
    totalComissoes: Number(v.total_comissoes || 0),
    statusCliente: (v.status_cliente as StatusCliente) || 'Ativo',
    statusPosVenda,
    empresaId: v.empresa_id || 'emp_vertex',
    vendaOrigemId: v.venda_origem_id || undefined,
    isVendaEspelho: Boolean(v.is_venda_espelho),
    empresaFilhaOrigemId: v.empresa_filha_origem_id || undefined,
    createdAt: v.created_at || undefined,
  };
}

export async function fetchVendas(): Promise<LancamentoVenda[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('vendas')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw new Error(`Erro ao consultar vendas: ${error.message}`);
  return (data || []).map(mapVendaFromRow);
}

export async function saveVenda(venda: LancamentoVenda): Promise<void> {
  const supabase = getSupabaseClient();
  const projecaoComMetadata = {
    ...(venda.projecaoMensal || {}),
    __pac: venda.pac || '',
    __dataVencimentoCliente: venda.dataVencimentoCliente || '',
    __dataAssembleia: venda.dataAssembleia || '',
    __administradoraId: venda.administradoraId,
    __administradoraNome: venda.administradoraNome,
    __statusPosVenda: venda.statusPosVenda || 'Em Dias',
  };

  const payload: Record<string, unknown> = {
    id: venda.id,
    cliente: venda.cliente,
    cliente_id: venda.clienteId || null,
    administradora_id: venda.administradoraId || null,
    administradora_nome: venda.administradoraNome || null,
    vendedor_id: venda.vendedorId || null,
    vendedor_nome: venda.vendedorNome || null,
    data_venda: venda.dataVenda || null,
    data_segunda_parcela: venda.dataSegundaParcela || null,
    mes_inicio: venda.mesInicio || null,
    segmento: venda.segmento,
    tabela: venda.tabela,
    qtd_parcelas: venda.qtdParcelas,
    tipo_tabela: venda.tipoTabela || 'Linear',
    percentual_comissao: venda.percentualComissao,
    percentual_adesao: venda.percentualAdesao ?? null,
    percentual_mensal: venda.percentualMensal ?? null,
    percentuais_parcelas:
      venda.percentuaisParcelas && Array.isArray(venda.percentuaisParcelas)
        ? venda.percentuaisParcelas
        : null,
    valor_venda: venda.valorVenda,
    valor_parcela: venda.valorParcela,
    projecao_mensal: projecaoComMetadata,
    total_vendas: venda.totalVendas,
    total_comissoes: venda.totalComissoes,
    status_cliente: venda.statusCliente,
    status_pos_venda: venda.statusPosVenda || 'Em Dias',
    empresa_id: venda.empresaId || 'emp_vertex',
    venda_origem_id: venda.vendaOrigemId || null,
    is_venda_espelho: venda.isVendaEspelho || false,
    empresa_filha_origem_id: venda.empresaFilhaOrigemId || null,
  };

  const { error } = await supabase.from('vendas').upsert(payload);
  if (!error) return;

  if (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('status_pos_venda')) {
    const payloadSemPosVenda = { ...payload };
    delete payloadSemPosVenda.status_pos_venda;
    const { error: fallback1 } = await supabase.from('vendas').upsert(payloadSemPosVenda);
    if (!fallback1) return;

    if (fallback1.code === '42703' || fallback1.code === 'PGRST204') {
      const safePayload = { ...payloadSemPosVenda };
      delete safePayload.cliente_id;
      delete safePayload.administradora_id;
      delete safePayload.administradora_nome;
      delete safePayload.percentual_adesao;
      delete safePayload.percentual_mensal;
      delete safePayload.percentuais_parcelas;
      delete safePayload.tipo_tabela;
      delete safePayload.venda_origem_id;
      delete safePayload.is_venda_espelho;
      delete safePayload.empresa_filha_origem_id;

      const { error: fallback2 } = await supabase.from('vendas').upsert(safePayload);
      if (fallback2) throw new Error(`Erro ao salvar venda (fallback): ${fallback2.message}`);
      return;
    }

    throw new Error(`Erro ao salvar venda: ${fallback1.message}`);
  }

  throw new Error(`Erro ao salvar venda: ${error.message}`);
}

export async function fetchClientes(): Promise<Cliente[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('clientes')
    .select('*')
    .order('nome', { ascending: true });

  if (error) throw new Error(`Erro ao consultar clientes: ${error.message}`);
  return (data || []).map((c: any) => ({
    id: c.id,
    nome: c.nome,
    cpfCnpj: c.cpf_cnpj || undefined,
    telefone: c.telefone || undefined,
    email: c.email || undefined,
    observacoes: c.observacoes || undefined,
    empresaId: c.empresa_id || undefined,
    createdAt: c.created_at || undefined,
  }));
}

export async function saveCliente(cliente: Cliente): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('clientes').upsert({
    id: cliente.id,
    nome: cliente.nome,
    cpf_cnpj: cliente.cpfCnpj || null,
    telefone: cliente.telefone || null,
    email: cliente.email || null,
    observacoes: cliente.observacoes || null,
    empresa_id: cliente.empresaId || null,
  });

  if (error) throw new Error(`Erro ao salvar cliente: ${error.message}`);
}

export async function fetchVendedores(): Promise<Vendedor[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('vendedores')
    .select('*')
    .order('nome', { ascending: true });

  if (error) throw new Error(`Erro ao consultar vendedores: ${error.message}`);
  return (data || []).map((v: any) => ({
    id: v.id,
    nome: v.nome,
    email: v.email,
    ativo: v.ativo !== false,
    percentualComissao: Number(v.percentual_comissao ?? v.percentualComissao ?? 0),
    empresaId: v.empresa_id || 'emp_vertex',
  }));
}

export async function saveVendedor(vendedor: Vendedor): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('vendedores').upsert({
    id: vendedor.id,
    nome: vendedor.nome,
    email: vendedor.email,
    ativo: vendedor.ativo,
    percentual_comissao: vendedor.percentualComissao ?? 0,
    empresa_id: vendedor.empresaId || 'emp_vertex',
  });

  if (error) {
    if (error.code === '42703') {
      const { error: retryErr } = await supabase.from('vendedores').upsert({
        id: vendedor.id,
        nome: vendedor.nome,
        email: vendedor.email,
        ativo: vendedor.ativo,
      });
      if (retryErr) throw new Error(`Erro ao salvar vendedor: ${retryErr.message}`);
      return;
    }
    throw new Error(`Erro ao salvar vendedor: ${error.message}`);
  }
}

export async function fetchEmpresas(): Promise<Empresa[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('empresas')
    .select('*')
    .order('nome', { ascending: true });

  if (error) throw new Error(`Erro ao consultar empresas: ${error.message}`);
  return (data || []).map((e: any) => ({
    id: e.id,
    nome: e.nome,
    ativo: e.ativo !== false,
    empresaMaeId: e.empresa_mae_id || undefined,
    percentualImposto: e.percentual_imposto != null ? Number(e.percentual_imposto) : 0,
  }));
}

export async function fetchAdministradoras(): Promise<Administradora[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('administradoras')
    .select('*')
    .order('nome', { ascending: true });

  if (error) throw new Error(`Erro ao consultar administradoras: ${error.message}`);
  return (data || []).map((a: any) => ({
    id: a.id,
    nome: a.nome,
    ativo: a.ativo !== false,
    createdAt: a.created_at || undefined,
  }));
}

export async function fetchRegrasMaster(): Promise<RegraMaster[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('regras_master')
    .select('*')
    .order('segmento', { ascending: true })
    .order('tabela', { ascending: true });

  if (error) throw new Error(`Erro ao consultar regras_master: ${error.message}`);
  return (data || []).map((r: any) => ({
    id: r.id,
    empresaId: r.empresa_id || undefined,
    administradoraId: r.administradora_id || undefined,
    administradoraNome: r.administradora_nome || undefined,
    segmento: r.segmento,
    tabela: r.tabela,
    qtdParcelas: Number(r.qtd_parcelas ?? r.qtdParcelas ?? 0),
    tipoTabela: (r.tipo_tabela as TipoTabela) || 'Linear',
    percentualComissao: Number(r.percentual_comissao ?? r.percentualComissao ?? 0),
    percentualAdesao: r.percentual_adesao != null ? Number(r.percentual_adesao) : undefined,
    percentualMensal: r.percentual_mensal != null ? Number(r.percentual_mensal) : undefined,
    percentuaisParcelas: Array.isArray(r.percentuais_parcelas)
      ? r.percentuais_parcelas.map(Number)
      : undefined,
    percentualComissaoContemplacao:
      r.percentual_comissao_contemplacao != null
        ? Number(r.percentual_comissao_contemplacao)
        : undefined,
  }));
}

export async function fetchRegrasFilha(): Promise<RegraFilha[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('regras_filha')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) {
    // Tabela pode ainda não ter registros ou não existir em ambientes antigos
    if (error.code === '42P01' || error.code === 'PGRST205') return [];
    throw new Error(`Erro ao consultar regras_filha: ${error.message}`);
  }

  return (data || []).map((r: any) => ({
    id: r.id,
    empresaFilhaId: r.empresa_filha_id,
    regraMasterId: r.regra_master_id,
    administradoraId: r.administradora_id || undefined,
    administradoraNome: r.administradora_nome || undefined,
    tipoTabela: (r.tipo_tabela as TipoTabela) || 'Linear',
    percentualComissao: Number(r.percentual_comissao ?? 0),
    percentualAdesao: r.percentual_adesao != null ? Number(r.percentual_adesao) : undefined,
    percentualMensal: r.percentual_mensal != null ? Number(r.percentual_mensal) : undefined,
    percentuaisParcelas: Array.isArray(r.percentuais_parcelas)
      ? r.percentuais_parcelas.map(Number)
      : undefined,
    percentualComissaoContemplacao:
      r.percentual_comissao_contemplacao != null
        ? Number(r.percentual_comissao_contemplacao)
        : undefined,
  }));
}
