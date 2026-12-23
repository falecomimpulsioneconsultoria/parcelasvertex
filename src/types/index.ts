export type SegmentoType = 'Imóveis' | 'Autos Leves' | 'Pesados';

export interface Empresa {
  id: string;
  nome: string;
  ativo: boolean;
  empresaMaeId?: string; // Se preenchido, esta é uma empresa filha
  percentualImposto?: number; // % de imposto cobrado em empresas filhas (descontado no PDF de recebimentos)
  cnpj?: string;
  slug?: string;
  plano?: 'starter' | 'standard' | 'pro' | 'enterprise' | string;
  motivoSuspensao?: string;
  suspensoEm?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Administradora {
  id: string;
  nome: string;
  ativo: boolean;
  empresaId?: string;
  created_at?: string;
}

export type TipoTabela = 'Linear' | 'Adesão';

export interface RegraMaster {
  id: string;
  empresaId?: string; // ID da empresa proprietária da regra (empresa mãe)
  administradoraId?: string; // ID da administradora do consórcio
  administradoraNome?: string; // Nome da administradora do consórcio
  segmento: SegmentoType;
  tabela: string;
  qtdParcelas: number;
  tipoTabela?: TipoTabela; // 'Linear' (default) ou 'Adesão'
  percentualComissao: number; // Percentual linear total (ou total na adesão). Ex: 5 significa 5%
  percentualAdesao?: number; // % pago na 1ª parcela (ex: 2 = 2%)
  percentualMensal?: number; // % restante fracionado nas parcelas restantes (ex: 3 = 3%)
  percentuaisParcelas?: number[]; // Percentual exato de cada parcela individual [p1, p2, ..., pn]
  percentualComissaoContemplacao?: number; // % de comissão pago na contemplação (ex: 2.5 = 2.5%)
}

/**
 * Regra customizada de uma empresa filha.
 * Referencia uma RegraMaster da empresa mãe, e define percentuais menores
 * para a filha. A diferença (mãe - filha) gera parcelas espelho para a mãe.
 */
export interface RegraFilha {
  id: string;
  empresaFilhaId: string;
  regraMasterId: string;      // Referência à regra da mãe
  administradoraId?: string;  // ID da administradora do consórcio
  administradoraNome?: string; // Nome da administradora do consórcio
  tipoTabela?: TipoTabela;    // 'Linear' ou 'Adesão'
  percentualComissao: number; // % da filha (deve ser ≤ % da mãe)
  percentualAdesao?: number;  // % adesão da filha
  percentualMensal?: number;  // % mensal da filha
  percentuaisParcelas?: number[]; // Grade de percentuais por parcela da filha
  percentualComissaoContemplacao?: number; // % contempl. da filha
}

export type StatusParcela = 'A vencer' | 'Vencida' | 'Paga' | 'Cancelada' | 'Estornada';

/** Status independente do pagamento da comissão ao parceiro/vendedor */
export type StatusComissao = 'A pagar' | 'Paga' | 'Contestada';

export type StatusCliente = 'Ativo' | 'Cancelado';

export type StatusPosVenda = 'Em Dias' | 'Vai Pagar' | 'Vai Atrasar' | 'Vai Cancelar';

export interface BaixaParcialParcela {
  id: string;
  parentId: string; // formato `${vendaId}::${mesChave}`
  vendaId: string;
  mesChave: string;
  empresaId?: string;
  valor: number;
  dataPagamento: string; // YYYY-MM-DD
  efetivado: boolean; // default true
  status?: 'Paga' | 'Efetivada' | 'Pendente' | 'Estornada' | 'Cancelada';
  numeroRelatorio?: string;
  notaFiscal?: string;
  observacao?: string;
  origem?: 'pdf_import' | 'manual';
  createdAt?: string;
}

export interface MesProjecao {
  valorVenda: number; // Valor do crédito
  valorParcela: number; // Valor da parcela
  comissaoGerada: number;
  comissaoManual?: boolean; // Quando true, preserva comissaoGerada em recálculos automáticos de totais
  status: StatusParcela;
  statusComissao?: StatusComissao; // Status do pagamento da comissão ao parceiro (independente do status da parcela)
  dataVencimento: string; // Formato YYYY-MM-DD
  dataPrevisaoRecebimento?: string; // Próxima data de corte após o vencimento (YYYY-MM-DD)
  dataRecebimento?: string; // Data real de recebimento da parcela, editável pelo usuário (YYYY-MM-DD). Inicializa igual a dataVencimento
  recebida?: boolean; // Indica se a comissão foi recebida
  dataPagamentoCliente?: string; // Data em que o cliente efetuou o pagamento da parcela (YYYY-MM-DD)
  numeroRelatorioRecebimento?: string; // Nº do relatório da administradora referente ao recebimento da comissão
  dataRelatorioRecebimento?: string; // Data do relatório da administradora referente ao recebimento da comissão (YYYY-MM-DD)
  notaFiscalRecebimento?: string; // Nº ou código da Nota Fiscal relativa ao recebimento da comissão
  dataCancelamento?: string; // Data de cancelamento da parcela (YYYY-MM-DD)
  baixasParciais?: BaixaParcialParcela[]; // Histórico de baixas parciais (espelho da tabela filha parcela_baixas_parciais)
  // Controle de repasse da empresa mãe (InvestCon Master) para a empresa filha
  repasseEmpresaPago?: boolean; // Indica se a comissão desta parcela já foi repassada/paga para a empresa filha
  dataRepasseEmpresa?: string; // Data em que o repasse foi pago para a empresa filha (YYYY-MM-DD)
  comprovanteRepasseEmpresa?: string; // Referência, lote ou nº do comprovante do repasse
  observacaoRepasseEmpresa?: string; // Observação opcional do repasse
}

export type MesesAno =
  | 'janeiro'
  | 'fevereiro'
  | 'março'
  | 'abril'
  | 'maio'
  | 'junho'
  | 'julho'
  | 'agosto'
  | 'setembro'
  | 'outubro'
  | 'novembro'
  | 'dezembro';

export type ProjecaoMensalType = Record<string, MesProjecao>;

export interface Vendedor {
  id: string;
  nome: string;
  email: string;
  ativo: boolean;
  percentualComissao?: number; // Comissão padrão do vendedor (%)
  empresaId?: string; // ID da empresa à qual o vendedor pertence
}

export type CrmStatusRelacionamento = 'lead' | 'ativo' | 'inadimplente' | 'inativo';
export type CrmTemperatura = 'frio' | 'morno' | 'quente';
export type CrmStatusOportunidade = 'aberta' | 'ganha' | 'perdida';
export type CrmTipoInteracao = 'nota' | 'whatsapp' | 'ligacao' | 'email' | 'reuniao' | 'status_pos_venda' | 'sistema';
export type CrmDirecaoInteracao = 'entrada' | 'saida' | 'interno';
export type QualificacaoLead = 'parcelado' | 'indefinido';
export type ModalidadeAtendimento = 'presencial' | 'online';
export type StatusComparecimento = 'compareceu' | 'nao_compareceu' | 'agendado';
export type TipoComissaoModalidade = 'Linear Parcela' | 'Linear Antecipada' | 'Adesão';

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
  etapaAlteradaEm?: string;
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
  modalidadeAtendimento?: ModalidadeAtendimento;
  primeiroAtendimento?: boolean;
  statusComparecimento?: StatusComparecimento;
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
  dataVencimento: string; // YYYY-MM-DD
  horaVencimento?: string;
  origemRegra?: string;
  chaveDeduplicacao?: string;
  modalidadeAtendimento?: ModalidadeAtendimento;
  primeiroAtendimento?: boolean;
  statusComparecimento?: StatusComparecimento;
  concluidaEm?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type CrmGatilhoRegua =
  | 'parcela_vencer_3d'
  | 'parcela_vencida_1d'
  | 'parcela_vencida_7d'
  | 'status_vai_atrasar'
  | 'status_vai_cancelar'
  | 'etapa_entrou'
  | 'etapa_parado_dias'
  | 'agendamento_lembrete'
  | 'agendamento_nao_compareceu';

export type CrmCanalRegua = 'whatsapp' | 'tarefa' | 'ambos';
export type CrmEscopoRegua = 'pos_venda' | 'funil';
export type CrmModoEnvioAutomacao = 'manual' | 'automatico';
export type CrmProvedorDisparo = 'atendecon' | 'n8n' | 'whatsapp_link';

export type CrmStatusAgendamento =
  | 'agendado'
  | 'compareceu'
  | 'nao_compareceu'
  | 'remarcado'
  | 'cancelado';

export type CrmSyncStatusAgendamento = 'local' | 'pendente' | 'sincronizado' | 'erro';

export interface CrmAgendamento {
  id: string;
  empresaId: string;
  clienteId?: string;
  clienteNome?: string;
  oportunidadeId?: string;
  vendedorId?: string;
  vendedorNome?: string;
  titulo: string;
  modalidade: ModalidadeAtendimento;
  primeiroAtendimento: boolean;
  inicioEm: string;
  fimEm: string;
  localOuObs?: string;
  status: CrmStatusAgendamento;
  realizadoEm?: string;
  remarcadoDeId?: string;
  googleCalendarId?: string;
  googleEventId?: string;
  googleHtmlLink?: string;
  googleMeetLink?: string;
  syncStatus: CrmSyncStatusAgendamento;
  syncErro?: string;
  lastSyncedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CrmRegraAutomacao {
  id: string;
  empresaId: string;
  codigo: string;
  nome: string;
  gatilho: CrmGatilhoRegua;
  ativo: boolean;
  canal: CrmCanalRegua;
  templateMensagem: string;
  webhookN8nUrl?: string;
  escopo?: CrmEscopoRegua;
  etapaId?: string;
  delayDias?: number;
  antecedenciaHoras?: number;
  modoEnvio?: CrmModoEnvioAutomacao;
  createdAt?: string;
  updatedAt?: string;
}

export interface CrmReguaDisparo {
  id: string;
  empresaId: string;
  regraCodigo: string;
  clienteId?: string;
  clienteNome?: string;
  oportunidadeId?: string;
  vendaId?: string;
  mesChave?: string;
  telefone?: string;
  canal: string;
  mensagem: string;
  status: 'enviado' | 'erro' | 'pendente';
  provedor?: CrmProvedorDisparo;
  externalMessageId?: string;
  respostaWebhook?: string;
  usuarioNome?: string;
  disparadoEm: string;
}

export interface CrmIntegracaoAtendeCon {
  empresaId: string;
  ativo: boolean;
  provedor: 'atendecon' | 'n8n';
  baseUrl?: string;
  endpointEnvio?: string;
  apiToken?: string;
  instanciaSessao?: string;
  modoEnvioPadrao: CrmModoEnvioAutomacao;
  horarioInicio?: string;
  horarioFim?: string;
  webhookInboundSecret?: string;
  criarLeadInbound: boolean;
  ultimoTesteEm?: string;
  ultimoTesteOk?: boolean;
  updatedAt?: string;
}

export type CrmStatusFilaAutomacao = 'pendente' | 'aprovado' | 'enviado' | 'erro' | 'cancelado';

export interface CrmAutomacaoFilaItem {
  id: string;
  empresaId: string;
  regraCodigo: string;
  escopo?: CrmEscopoRegua;
  clienteId?: string;
  clienteNome?: string;
  oportunidadeId?: string;
  agendamentoId?: string;
  telefone?: string;
  mensagem: string;
  status: CrmStatusFilaAutomacao;
  modoEnvio: CrmModoEnvioAutomacao;
  agendadoPara?: string;
  enviadoEm?: string;
  erroDetalhe?: string;
  chaveDeduplicacao?: string;
  createdAt?: string;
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
  qualificacaoLead?: QualificacaoLead;
  tags?: string[];
  dataNascimento?: string;
  cidade?: string;
  uf?: string;
  profissao?: string;
  faixaRenda?: string;
  temperatura?: CrmTemperatura;
  segmentoInteresse?: SegmentoType;
  creditoDesejado?: number;
  prazoDesejado?: number;
  proximoPasso?: string;
  proximoPassoData?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LancamentoVenda {
  id: string;
  cliente: string;
  clienteId?: string; // Referência ao cadastro do cliente
  administradoraId?: string; // ID da administradora do consórcio
  administradoraNome?: string; // Nome da administradora do consórcio
  vendedorId?: string;
  vendedorNome?: string;
  dataVenda?: string; // Data da venda (YYYY-MM-DD)
  dataVencimentoCliente?: string; // Data de Vencimento do Cliente (YYYY-MM-DD)
  dataSegundaParcela?: string; // Mantido para compatibilidade (legado)
  dataAssembleia?: string; // Data da 1ª Assembleia = vencimento da 1ª parcela (YYYY-MM-DD)
  mesInicio?: string; // Mês inicial de faturamento da venda (YYYY-MM)
  segmento: SegmentoType;
  tabela: string;
  qtdParcelas: number;
  tipoTabela?: TipoTabela; // 'Linear' ou 'Adesão'
  percentualComissao: number; // Percentual copiado/calculado da Regra Master
  percentualAdesao?: number; // % adesão pago na 1ª parcela
  percentualMensal?: number; // % mensal restante
  percentuaisParcelas?: number[]; // Percentual de comissão de cada parcela
  valorVenda: number; // Valor de referência geral da venda (Crédito)
  valorParcela: number; // Valor nominal da parcela
  projecaoMensal: ProjecaoMensalType;
  totalVendas: number; // Calculado (faturamento nominal ativo consolidado)
  totalComissoes: number; // Calculado (soma das comissões geradas dos meses ativos e não cancelados)
  statusCliente: StatusCliente;
  statusPosVenda?: StatusPosVenda; // Status do pós-venda da cota (Em Dias, Vai Pagar, Vai Atrasar, Vai Cancelar)
  pac?: string; // Código do Contrato/PAC
  contemplado?: boolean; // Se o cliente foi contemplado
  dataContemplacao?: string; // Data da contemplação (YYYY-MM-DD)
  comissaoContemplacao?: number; // Valor da comissão gerada na contemplação
  numeroRelatorio?: string; // Número do relatório gerado pela ADM
  dataRelatorio?: string; // Data do relatório ADM (YYYY-MM-DD)
  empresaId?: string; // ID da empresa proprietária do registro

  // Campos de hierarquia empresa mãe/filha
  vendaOrigemId?: string;   // Se preenchido, esta é uma venda espelho da empresa mãe
  isVendaEspelho?: boolean; // Flag explícita: true = venda espelho (diferencial da mãe)
  empresaFilhaOrigemId?: string; // ID da empresa filha que originou esta venda espelho
  oportunidadeId?: string; // ID da oportunidade CRM convertida nesta venda

  // Campos comerciais / esteira de contratos (Dashboard Comercial)
  modalidadeVenda?: ModalidadeAtendimento;
  tipoComissaoModalidade?: TipoComissaoModalidade;
  contratoAssinado?: boolean;
  controleQualidadeOk?: boolean;
  preChecada?: boolean;
  checadaAdm?: boolean;
  origemCanal?: string;

  createdAt?: string; // Data/hora de cadastro do registro (ISO 8601, vinda do Supabase)
}

export const LISTA_MESES: MesesAno[] = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro'
];

export const NOMES_MESES_EXIBICAO: Record<MesesAno, string> = {
  janeiro: 'Jan/26',
  fevereiro: 'Fev/26',
  março: 'Mar/26',
  abril: 'Abr/26',
  maio: 'Mai/26',
  junho: 'Jun/26',
  julho: 'Jul/26',
  agosto: 'Ago/26',
  setembro: 'Set/26',
  outubro: 'Out/26',
  novembro: 'Nov/26',
  dezembro: 'Dez/26'
};

export type UserRole = 'super_master' | 'master' | 'editor' | 'visualizador' | 'financeiro' | 'financeiro_master' | 'vendedor' | 'representante';

export interface UserPermissions {
  visualizar: boolean;
  editarVendas: boolean;
  cadastrarVendedores: boolean;
  cadastrarRegras: boolean;
  receberParcelas?: boolean;
  visualizarDashboardVendedores?: boolean;
  editarParcelas?: boolean; // Permite edição parcela a parcela (todos os campos: datas, valores, status)
}

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  senha?: string;
  role: UserRole;
  permissoes: UserPermissions;
  empresaId?: string; // ID da empresa à qual o usuário pertence
  vendedorId?: string; // ID do vendedor vinculado (quando role === 'vendedor')
  created_at?: string;
}

export interface AjustesPendentesRelatorioPDF {
  datasAjustadas?: Record<string, string>; // itemPdf.id -> novaDataVendaISO
  comissoesAjustadas?: Record<string, number>; // itemPdf.id -> novoValorComissao
  valoresBaseAjustados?: Record<string, number>; // itemPdf.id -> novoValorBase
  divergenciasAceitas?: Record<string, boolean>; // itemPdf.id -> true
}

export type RelatorioComissaoStatusConciliacao = 'pendente' | 'parcial' | 'conciliado' | 'divergente';

export interface RelatorioComissaoPdfResumo {
  totalItens?: number;
  conciliados?: number;
  pendentes?: number;
  divergentes?: number;
  valorConciliado?: number;
  valorDivergente?: number;
  [chave: string]: unknown;
}

export interface RelatorioComissaoSalvo {
  id: string;
  nomeArquivo: string;
  numeroDocumento: string;
  codigoPN?: string;
  nomePN?: string;
  cnpj?: string;
  dataGeracaoISO?: string;
  dataGeracaoBr?: string;
  dataRecebimentoInput?: string;
  notaFiscalInput?: string;
  totalValorBase: number;
  totalLiquido: number;
  qtdItens: number;
  dadosPdf: any;
  vinculosManuais?: Record<string, string>;
  ajustesPendentes?: AjustesPendentesRelatorioPDF;
  processado?: boolean;
  dataProcessamento?: string;
  empresaId?: string;
  administradoraId?: string;
  administradoraNome?: string;
  competencia?: string;
  usuarioId?: string;
  usuarioNome?: string;
  arquivoHash?: string;
  arquivoTamanhoBytes?: number;
  storageBucket?: string;
  storagePath?: string;
  statusConciliacao?: RelatorioComissaoStatusConciliacao;
  resumoConciliacao?: RelatorioComissaoPdfResumo;
  createdAt: string;
  updatedAt: string;
}

export type RelatorioComissaoPdfRegistro = RelatorioComissaoSalvo;

export type TenantApiCategoria = 'webhook' | 'erp' | 'crm' | 'administradora' | 'automacao' | 'outro';
export type TenantApiAuthTipo = 'none' | 'bearer' | 'api_key' | 'basic';

export interface TenantApiIntegracao {
  id: string;
  empresaId: string;
  nome: string;
  categoria: TenantApiCategoria;
  baseUrl: string;
  metodo: 'GET' | 'POST' | 'PUT' | 'PATCH';
  authTipo: TenantApiAuthTipo;
  authHeader?: string;
  authToken?: string;
  eventos: string[];
  headersExtra?: Record<string, string>;
  ativo: boolean;
  ultimoTesteEm?: string;
  ultimoTesteOk?: boolean;
  ultimoTesteStatus?: number;
  ultimoTesteMsg?: string;
  createdAt?: string;
  updatedAt?: string;
}

