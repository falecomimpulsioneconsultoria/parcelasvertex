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
  motivoSuspensao?: string;
  suspensoEm?: string;
}

export interface Administradora {
  id: string;
  nome: string;
  ativo: boolean;
  empresaId?: string;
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

export type CrmStatusRelacionamento = 'lead' | 'ativo' | 'inadimplente' | 'inativo';
export type CrmTemperatura = 'frio' | 'morno' | 'quente';
export type CrmStatusOportunidade = 'aberta' | 'ganha' | 'perdida';
export type CrmTipoInteracao = 'nota' | 'whatsapp' | 'ligacao' | 'email' | 'reuniao' | 'status_pos_venda' | 'sistema';
export type CrmDirecaoInteracao = 'entrada' | 'saida' | 'interno';

export interface CrmEtapaFunil {
  id: string;
  empresaId: string;
  nome: string;
  ordem: number;
  tipo: 'aberto' | 'ganho' | 'perdido';
  cor?: string;
  ativo: boolean;
  createdAt?: string;
}

export interface CrmOportunidade {
  id: string;
  empresaId: string;
  clienteId: string;
  clienteNome?: string;
  vendedorId?: string;
  vendedorNome?: string;
  etapaId: string;
  administradoraId?: string;
  administradoraNome?: string;
  tabela?: string;
  qtdParcelas?: number;
  titulo: string;
  segmento: SegmentoType;
  valorCreditoEstimado: number;
  valorParcelaEstimado?: number;
  origem?: string;
  temperatura: CrmTemperatura;
  probabilidade?: number;
  dataPrevisaoFechamento?: string;
  status: CrmStatusOportunidade;
  motivoPerda?: string;
  observacoes?: string;
  vendaGeradaId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CrmInteracao {
  id: string;
  empresaId: string;
  clienteId: string;
  oportunidadeId?: string;
  vendaId?: string;
  usuarioId?: string;
  usuarioNome?: string;
  tipo: CrmTipoInteracao;
  direcao?: CrmDirecaoInteracao;
  resumo: string;
  detalhes?: string;
  ocorridoEm: string;
  createdAt?: string;
}

export type CrmTipoTarefa = 'follow_up' | 'cobranca' | 'pos_venda' | 'reuniao' | 'ligacao' | 'whatsapp' | 'outro';
export type CrmPrioridadeTarefa = 'baixa' | 'media' | 'alta' | 'urgente';
export type CrmStatusTarefa = 'pendente' | 'em_andamento' | 'concluida' | 'cancelada';

export interface CrmTarefa {
  id: string;
  empresaId: string;
  clienteId?: string;
  clienteNome?: string;
  oportunidadeId?: string;
  vendaId?: string;
  responsavelId?: string;
  responsavelNome?: string;
  tipo: CrmTipoTarefa;
  titulo: string;
  descricao?: string;
  prioridade: CrmPrioridadeTarefa;
  status: CrmStatusTarefa;
  dataVencimento: string;
  horaVencimento?: string;
  origemRegra?: string;
  chaveDeduplicacao?: string;
  concluidaEm?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Cliente {
  id: string;
  nome: string;
  cpfCnpj?: string;
  telefone?: string;
  email?: string;
  observacoes?: string;
  empresaId?: string;
  vendedorId?: string;
  origem?: string;
  statusRelacionamento?: CrmStatusRelacionamento;
  tags?: string[];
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
    vendedorId: c.vendedor_id || undefined,
    origem: c.origem || undefined,
    statusRelacionamento: c.status_relacionamento || undefined,
    tags: Array.isArray(c.tags) ? c.tags : undefined,
    createdAt: c.created_at || undefined,
  }));
}

export async function saveCliente(cliente: Cliente): Promise<void> {
  const supabase = getSupabaseClient();
  const basePayload = {
    id: cliente.id,
    nome: cliente.nome,
    cpf_cnpj: cliente.cpfCnpj || null,
    telefone: cliente.telefone || null,
    email: cliente.email || null,
    observacoes: cliente.observacoes || null,
    empresa_id: cliente.empresaId || null,
  };

  const { error } = await supabase.from('clientes').upsert({
    ...basePayload,
    vendedor_id: cliente.vendedorId || null,
    origem: cliente.origem || null,
    status_relacionamento: cliente.statusRelacionamento || 'ativo',
    tags: cliente.tags || [],
  });

  if (error) {
    if (error.code === '42703' || error.code === 'PGRST204') {
      const { error: retryErr } = await supabase.from('clientes').upsert(basePayload);
      if (retryErr) throw new Error(`Erro ao salvar cliente: ${retryErr.message}`);
      return;
    }
    throw new Error(`Erro ao salvar cliente: ${error.message}`);
  }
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
    motivoSuspensao: e.motivo_suspensao || undefined,
    suspensoEm: e.suspenso_em || undefined,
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
    empresaId: a.empresa_id || undefined,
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

export async function fetchCrmEtapas(): Promise<CrmEtapaFunil[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('crm_etapas_funil')
    .select('*')
    .order('ordem', { ascending: true });

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return [];
    throw new Error(`Erro ao consultar crm_etapas_funil: ${error.message}`);
  }

  return (data || []).map((r: any) => ({
    id: r.id,
    empresaId: r.empresa_id,
    nome: r.nome,
    ordem: Number(r.ordem ?? 1),
    tipo: r.tipo || 'aberto',
    cor: r.cor || '#6366f1',
    ativo: r.ativo !== false,
    createdAt: r.created_at || undefined,
  }));
}

export async function fetchCrmOportunidades(): Promise<CrmOportunidade[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('crm_oportunidades')
    .select('*')
    .order('updated_at', { ascending: false });

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return [];
    throw new Error(`Erro ao consultar crm_oportunidades: ${error.message}`);
  }

  return (data || []).map((r: any) => ({
    id: r.id,
    empresaId: r.empresa_id,
    clienteId: r.cliente_id,
    clienteNome: r.cliente_nome || undefined,
    vendedorId: r.vendedor_id || undefined,
    vendedorNome: r.vendedor_nome || undefined,
    etapaId: r.etapa_id,
    administradoraId: r.administradora_id || undefined,
    administradoraNome: r.administradora_nome || undefined,
    tabela: r.tabela || undefined,
    qtdParcelas: r.qtd_parcelas != null ? Number(r.qtd_parcelas) : undefined,
    titulo: r.titulo,
    segmento: r.segmento,
    valorCreditoEstimado: Number(r.valor_credito_estimado ?? 0),
    valorParcelaEstimado: r.valor_parcela_estimado != null ? Number(r.valor_parcela_estimado) : undefined,
    origem: r.origem || undefined,
    temperatura: r.temperatura || 'morno',
    probabilidade: r.probabilidade != null ? Number(r.probabilidade) : 20,
    dataPrevisaoFechamento: r.data_previsao_fechamento || undefined,
    status: r.status || 'aberta',
    motivoPerda: r.motivo_perda || undefined,
    observacoes: r.observacoes || undefined,
    vendaGeradaId: r.venda_gerada_id || undefined,
    createdAt: r.created_at || undefined,
    updatedAt: r.updated_at || undefined,
  }));
}

export async function saveCrmOportunidade(op: CrmOportunidade): Promise<void> {
  const supabase = getSupabaseClient();
  const agora = new Date().toISOString();
  const { error } = await supabase.from('crm_oportunidades').upsert({
    id: op.id,
    empresa_id: op.empresaId,
    cliente_id: op.clienteId,
    cliente_nome: op.clienteNome || null,
    vendedor_id: op.vendedorId || null,
    vendedor_nome: op.vendedorNome || null,
    etapa_id: op.etapaId,
    administradora_id: op.administradoraId || null,
    administradora_nome: op.administradoraNome || null,
    tabela: op.tabela || null,
    qtd_parcelas: op.qtdParcelas ?? null,
    titulo: op.titulo,
    segmento: op.segmento,
    valor_credito_estimado: op.valorCreditoEstimado,
    valor_parcela_estimado: op.valorParcelaEstimado ?? null,
    origem: op.origem || null,
    temperatura: op.temperatura,
    probabilidade: op.probabilidade ?? 20,
    data_previsao_fechamento: op.dataPrevisaoFechamento || null,
    status: op.status,
    motivo_perda: op.motivoPerda || null,
    observacoes: op.observacoes || null,
    venda_gerada_id: op.vendaGeradaId || null,
    updated_at: agora,
  });

  if (error) {
    throw new Error(`Erro ao salvar crm_oportunidades: ${error.message}`);
  }
}

export async function fetchCrmInteracoes(clienteId?: string): Promise<CrmInteracao[]> {
  const supabase = getSupabaseClient();
  let query = supabase
    .from('crm_interacoes')
    .select('*')
    .order('ocorrido_em', { ascending: false });

  if (clienteId) {
    query = query.eq('cliente_id', clienteId);
  }

  const { data, error } = await query;
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return [];
    throw new Error(`Erro ao consultar crm_interacoes: ${error.message}`);
  }

  return (data || []).map((r: any) => ({
    id: r.id,
    empresaId: r.empresa_id,
    clienteId: r.cliente_id,
    oportunidadeId: r.oportunidade_id || undefined,
    vendaId: r.venda_id || undefined,
    usuarioId: r.usuario_id || undefined,
    usuarioNome: r.usuario_nome || undefined,
    tipo: r.tipo || 'nota',
    direcao: r.direcao || 'interno',
    resumo: r.resumo,
    detalhes: r.detalhes || undefined,
    ocorridoEm: r.ocorrido_em || r.created_at || new Date().toISOString(),
    createdAt: r.created_at || undefined,
  }));
}

export async function saveCrmInteracao(interacao: CrmInteracao): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('crm_interacoes').upsert({
    id: interacao.id,
    empresa_id: interacao.empresaId,
    cliente_id: interacao.clienteId,
    oportunidade_id: interacao.oportunidadeId || null,
    venda_id: interacao.vendaId || null,
    usuario_id: interacao.usuarioId || null,
    usuario_nome: interacao.usuarioNome || null,
    tipo: interacao.tipo,
    direcao: interacao.direcao || 'interno',
    resumo: interacao.resumo,
    detalhes: interacao.detalhes || null,
    ocorrido_em: interacao.ocorridoEm || new Date().toISOString(),
  });

  if (error) {
    throw new Error(`Erro ao salvar crm_interacoes: ${error.message}`);
  }
}

export async function fetchCrmTarefas(): Promise<CrmTarefa[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('crm_tarefas')
    .select('*')
    .order('data_vencimento', { ascending: true });

  if (error) {
    if (error.code === 'PGRST205' || error.code === '42P01') return [];
    throw new Error(`Erro ao buscar crm_tarefas: ${error.message}`);
  }

  return (data || []).map((r: any) => ({
    id: r.id,
    empresaId: r.empresa_id,
    clienteId: r.cliente_id || undefined,
    clienteNome: r.cliente_nome || undefined,
    oportunidadeId: r.oportunidade_id || undefined,
    vendaId: r.venda_id || undefined,
    responsavelId: r.responsavel_id || undefined,
    responsavelNome: r.responsavel_nome || undefined,
    tipo: (r.tipo || 'follow_up') as CrmTipoTarefa,
    titulo: r.titulo,
    descricao: r.descricao || undefined,
    prioridade: (r.prioridade || 'media') as CrmPrioridadeTarefa,
    status: (r.status || 'pendente') as CrmStatusTarefa,
    dataVencimento: r.data_vencimento,
    horaVencimento: r.hora_vencimento || undefined,
    origemRegra: r.origem_regra || undefined,
    chaveDeduplicacao: r.chave_deduplicacao || undefined,
    concluidaEm: r.concluida_em || undefined,
    createdAt: r.created_at || undefined,
    updatedAt: r.updated_at || undefined,
  }));
}

export async function saveCrmTarefa(tarefa: CrmTarefa): Promise<void> {
  const supabase = getSupabaseClient();
  const agora = new Date().toISOString();
  const { error } = await supabase.from('crm_tarefas').upsert({
    id: tarefa.id,
    empresa_id: tarefa.empresaId,
    cliente_id: tarefa.clienteId || null,
    cliente_nome: tarefa.clienteNome || null,
    oportunidade_id: tarefa.oportunidadeId || null,
    venda_id: tarefa.vendaId || null,
    responsavel_id: tarefa.responsavelId || null,
    responsavel_nome: tarefa.responsavelNome || null,
    tipo: tarefa.tipo,
    titulo: tarefa.titulo,
    descricao: tarefa.descricao || null,
    prioridade: tarefa.prioridade,
    status: tarefa.status,
    data_vencimento: tarefa.dataVencimento,
    hora_vencimento: tarefa.horaVencimento || null,
    origem_regra: tarefa.origemRegra || null,
    chave_deduplicacao: tarefa.chaveDeduplicacao || null,
    concluida_em: tarefa.concluidaEm || null,
    updated_at: agora,
  });

  if (error) {
    throw new Error(`Erro ao salvar crm_tarefas: ${error.message}`);
  }
}
