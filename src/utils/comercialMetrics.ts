import type {
  Cliente,
  CrmAgendamento,
  CrmEtapaFunil,
  CrmInteracao,
  CrmOportunidade,
  CrmTarefa,
  LancamentoVenda,
  ModalidadeAtendimento,
  TipoComissaoModalidade,
} from '../types';

export interface DashboardComercialInput {
  clientes: Cliente[];
  oportunidades: CrmOportunidade[];
  interacoes: CrmInteracao[];
  tarefas: CrmTarefa[];
  agendamentos?: CrmAgendamento[];
  vendas: LancamentoVenda[];
  etapas: CrmEtapaFunil[];
  dataInicio: string;
  dataFim: string;
  canalFiltro?: string | null;
  hoje?: string; // Opcional (YYYY-MM-DD local), útil para testes determinísticos
}

export interface ValorQtdMetric {
  valor: number;
  qtd: number;
}

export interface ContratosPagosMetric extends ValorQtdMetric {
  faltaAssinar: number;
  pagos: number;
  faltaCtrlQualidade: number;
}

export interface ProducaoTotalMetric extends ValorQtdMetric {
  presencial: number;
  online: number;
}

export interface CanalDistribuicaoItem {
  canal: string;
  qtd: number;
  valor: number;
}

export interface EsteiraContratosMetric {
  totalContratos: number;
  contratosPagos: number;
  assinados: number;
  controleQualidade: number;
  preChecadas: number;
  checadasAdm: number;
}

export interface ModalidadesVendaMetric {
  linearParcela: ValorQtdMetric;
  linearAntecipada: ValorQtdMetric;
  adesao: ValorQtdMetric;
}

export interface FunilDegrauClienteItem {
  clienteId?: string;
  clienteNome: string;
  valor?: number;
  detalhe?: string;
  etapaLabel?: string;
}

export interface FunilDegrauItem {
  id: string;
  label: string;
  qtd: number;
  valor?: number;
  percentualDoTopo: number;
  taxaConversaoAnterior: number | null;
  perdaAnterior: number;
  isMaiorGargalo: boolean;
  subBadge?: string;
  clientes: FunilDegrauClienteItem[];
}

export interface MetricasComerciais {
  // Topo (7 blocos)
  propostasEmNegociacao: ValorQtdMetric;
  potencialFechamento: ValorQtdMetric;
  contratosGerados: ValorQtdMetric;
  contratosPagos: ContratosPagosMetric;
  vendasChecadasTotal: ValorQtdMetric;
  producaoTotal: ProducaoTotalMetric;
  vendasCanceladas: ValorQtdMetric;

  // 4 Distribuições por Canal (ordenadas decrescente)
  leadsPorCanal: CanalDistribuicaoItem[];
  agendamentosPorCanal: CanalDistribuicaoItem[];
  propostasPorCanal: CanalDistribuicaoItem[];
  vendasPorCanal: CanalDistribuicaoItem[];
  canaisDisponiveis: string[];

  // 10 Contadores Operacionais do Funil
  totalLeadsCadastrados: number;
  totalLeadsIndefinidos: number;
  totalLeadsParcelados: number;
  naoCompareceu: number;
  totalAgendamentos: number;
  totalAtendimentos: number;
  atendimentosPresenciais: number;
  primeiroAtendimentoPresencial: number;
  atendimentosOnline: number;
  primeiroAtendimentoOnline: number;

  // 5 Contadores de Pulso do Dia (hoje local YYYY-MM-DD)
  leadsCadastradosDia: number;
  leadsAtualizadosDia: number;
  agendadosDia: number;
  agendamentosParaHoje: number;
  realizadosDia: number;

  // 10 Taxas de Conversão (% 0..100+, protegidas contra divisão por zero)
  leadsTotaisVsParcelados: number;
  leadsParceladosVsAgendamentos: number;
  agendamentosVsAtendimentos: number;
  atendimentosVsPropostasPresencial: number;
  propostasVsFechamentosPresencial: number;
  atendimentosVsFechamentosPresencial: number;
  atendimentosVsPropostasOnline: number;
  propostasVsFechamentosOnline: number;
  atendimentosVsFechamentosOnline: number;
  atendimentosVsFechamentoGeral: number;

  // 6 Indicadores da Esteira de Contratos
  esteiraContratos: EsteiraContratosMetric;

  // Rodapé (Recência + 3 Modalidades)
  ultimoAtendimento: string | null;
  ultimaVenda: string | null;
  modalidades: ModalidadesVendaMetric;

  // Funil de Evolução (7 degraus com detecção automática de gargalo e clientes)
  funilEvolucao: FunilDegrauItem[];
}

const CANAL_NAO_INFORMADO = 'Não informado';

const TIPOS_TAREFA_AGENDAMENTO = new Set<CrmTarefa['tipo']>([
  'reuniao',
  'ligacao',
  'whatsapp',
  'follow_up',
]);

const TIPOS_INTERACAO_ATENDIMENTO = new Set<CrmInteracao['tipo']>([
  'reuniao',
  'ligacao',
  'whatsapp',
  'email',
]);

const normalizarTexto = (texto?: string | null): string =>
  (texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export const normalizarCanal = (raw?: string | null): string => {
  const limpo = (raw ?? '').trim();
  if (!limpo) return CANAL_NAO_INFORMADO;

  const chave = normalizarTexto(limpo);
  if (!chave) return CANAL_NAO_INFORMADO;

  if (chave === 'instagram' || chave === 'insta' || chave === 'ig') return 'Instagram';
  if (chave === 'facebook' || chave === 'fb') return 'Facebook';
  if (chave === 'meta' || chave === 'meta ads' || chave === 'facebook ads' || chave === 'instagram ads') {
    return 'Meta Ads';
  }
  if (chave === 'whatsapp' || chave === 'whats' || chave === 'wpp' || chave === 'zap') {
    return 'WhatsApp';
  }
  if (chave === 'google' || chave === 'google ads' || chave === 'adwords') return 'Google Ads';
  if (chave === 'indicacao' || chave === 'indicado' || chave === 'amigo') return 'Indicação';
  if (chave === 'organico' || chave === 'trafego organico') return 'Orgânico';
  if (chave === 'site' || chave === 'website' || chave === 'landing page' || chave === 'lp') {
    return 'Site';
  }
  if (chave === 'prospeccao' || chave === 'prospeccao ativa' || chave === 'ativo' || chave === 'cold call') {
    return 'Prospecção Ativa';
  }
  if (chave === 'presencial' || chave === 'plantao' || chave === 'loja' || chave === 'balcao') {
    return 'Plantão / Presencial';
  }
  if (chave === 'nao informado' || chave === 'sem origem' || chave === 'outros') {
    return chave === 'outros' ? 'Outros' : CANAL_NAO_INFORMADO;
  }

  return limpo.charAt(0).toUpperCase() + limpo.slice(1);
};

export const obterDataLocalHojeISO = (): string => {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
};

const extrairDataISO = (valor?: string | null): string | null => {
  if (!valor) return null;
  const limpo = valor.trim();
  if (!limpo) return null;

  // YYYY-MM-DD puro: preserva exatamente sem deslocamento de timezone
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpo)) {
    return limpo;
  }

  // Timestamp ISO com horário: converte para data local YYYY-MM-DD
  if (limpo.includes('T') || limpo.includes(' ')) {
    const dt = new Date(limpo);
    if (!Number.isNaN(dt.getTime())) {
      const ano = dt.getFullYear();
      const mes = String(dt.getMonth() + 1).padStart(2, '0');
      const dia = String(dt.getDate()).padStart(2, '0');
      return `${ano}-${mes}-${dia}`;
    }
  }

  const prefixo = limpo.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(prefixo)) {
    return prefixo;
  }
  return null;
};

const extrairTimestampMs = (valor?: string | null): number => {
  if (!valor) return 0;
  const limpo = valor.trim();
  if (!limpo) return 0;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(limpo) ? `${limpo}T12:00:00` : limpo;
  const ms = new Date(normalized).getTime();
  return Number.isNaN(ms) ? 0 : ms;
};

const estaNoPeriodo = (dataIso: string | null, dataInicio: string, dataFim: string): boolean => {
  if (!dataIso) return false;
  if (dataInicio && dataIso < dataInicio) return false;
  if (dataFim && dataIso > dataFim) return false;
  return true;
};

const calcularPercentual = (numerador: number, denominador: number): number => {
  if (denominador <= 0 || numerador <= 0) return 0;
  return Number(((numerador / denominador) * 100).toFixed(2));
};

const inferirModalidadeTexto = (texto?: string | null): ModalidadeAtendimento | null => {
  const norm = normalizarTexto(texto);
  if (!norm) return null;

  if (
    norm.includes('presencial') ||
    norm.includes('escritorio') ||
    norm.includes('visita') ||
    norm.includes('plantao') ||
    norm.includes('loja') ||
    norm.includes('sede') ||
    norm.includes('balcao')
  ) {
    return 'presencial';
  }

  if (
    norm.includes('online') ||
    norm.includes('video') ||
    norm.includes('meet') ||
    norm.includes('zoom') ||
    norm.includes('teams') ||
    norm.includes('remoto') ||
    norm.includes('whatsapp') ||
    norm.includes('ligacao') ||
    norm.includes('telefone') ||
    norm.includes('call')
  ) {
    return 'online';
  }

  return null;
};

const contemNaoCompareceu = (texto?: string | null): boolean => {
  const norm = normalizarTexto(texto);
  if (!norm) return false;
  return (
    norm.includes('nao compareceu') ||
    norm.includes('no-show') ||
    norm.includes('no show') ||
    norm.includes('faltou') ||
    norm.includes('ausente')
  );
};

const obterDataVenda = (v: LancamentoVenda): string | null =>
  extrairDataISO(v.dataVenda) ||
  (v.mesInicio && /^\d{4}-\d{2}$/.test(v.mesInicio) ? `${v.mesInicio}-01` : null) ||
  extrairDataISO(v.createdAt);

const obterValorCreditoVenda = (v: LancamentoVenda): number => {
  const valor = Number(v.valorVenda ?? 0);
  if (valor > 0) return valor;
  return Number(v.totalVendas ?? 0);
};

const isVendaEspelho = (v: LancamentoVenda): boolean =>
  v.isVendaEspelho === true || Boolean(v.vendaOrigemId);

const isPrimeiraParcelaPaga = (v: LancamentoVenda): boolean => {
  const proj = v.projecaoMensal || {};
  const chavesOrdenadas = Object.keys(proj)
    .filter((k) => {
      const c = proj[k];
      return Boolean(c) && (Number(c.valorVenda ?? 0) > 0 || Number(c.valorParcela ?? 0) > 0);
    })
    .sort();

  if (chavesOrdenadas.length === 0) return false;
  const primeira = proj[chavesOrdenadas[0]];
  if (!primeira) return false;

  const statusRaw = String(primeira.status || '');
  return (
    primeira.status === 'Paga' ||
    statusRaw === 'Recebida' ||
    primeira.recebida === true ||
    Boolean(primeira.dataPagamentoCliente)
  );
};

const isVendaChecadaAdm = (v: LancamentoVenda): boolean => {
  if (v.checadaAdm === true) return true;
  if (v.checadaAdm === false) return false;
  if (v.numeroRelatorio && v.numeroRelatorio.trim().length > 0) return true;

  const proj = v.projecaoMensal || {};
  return Object.values(proj).some((parcela) => {
    if (!parcela) return false;
    const statusRaw = String(parcela.status || '');
    return (
      parcela.recebida === true ||
      statusRaw === 'Recebida' ||
      Boolean(parcela.numeroRelatorioRecebimento?.trim())
    );
  });
};

const isContratoAssinado = (v: LancamentoVenda): boolean => {
  if (v.contratoAssinado !== undefined) return v.contratoAssinado;
  return Boolean(v.pac?.trim()) || isVendaChecadaAdm(v);
};

const isControleQualidadeOk = (v: LancamentoVenda): boolean => {
  if (v.controleQualidadeOk !== undefined) return v.controleQualidadeOk;
  return isVendaChecadaAdm(v) || (isPrimeiraParcelaPaga(v) && v.statusPosVenda === 'Em Dias');
};

const isVendaPreChecada = (v: LancamentoVenda): boolean => {
  if (v.preChecada !== undefined) return v.preChecada;
  return (
    isVendaChecadaAdm(v) ||
    (isContratoAssinado(v) && isControleQualidadeOk(v) && isPrimeiraParcelaPaga(v))
  );
};

const classificarModalidadeComissao = (v: LancamentoVenda): TipoComissaoModalidade => {
  if (v.tipoComissaoModalidade) return v.tipoComissaoModalidade;

  const tabelaNorm = normalizarTexto(v.tabela);
  if (v.tipoTabela === 'Adesão' || Number(v.percentualAdesao ?? 0) > 0 || tabelaNorm.includes('adesao')) {
    return 'Adesão';
  }
  if (tabelaNorm.includes('antecipad') || v.qtdParcelas === 1) {
    return 'Linear Antecipada';
  }
  return 'Linear Parcela';
};

const isEtapaNegociacao = (op: CrmOportunidade, etapa?: CrmEtapaFunil): boolean => {
  if (op.status !== 'aberta') return false;
  if (etapa && (etapa.tipo === 'ganho' || etapa.tipo === 'perdido')) return false;

  if (etapa) {
    const nome = normalizarTexto(etapa.nome);
    if (
      nome.includes('simulac') ||
      nome.includes('proposta') ||
      nome.includes('negociac') ||
      nome.includes('assembleia') ||
      nome.includes('fechamento')
    ) {
      return true;
    }
    return etapa.ordem >= 3;
  }

  return Number(op.valorCreditoEstimado ?? 0) > 0 && Number(op.probabilidade ?? 0) >= 30;
};

const isEtapaPotencialFechamento = (op: CrmOportunidade, etapa?: CrmEtapaFunil): boolean => {
  if (op.status !== 'aberta') return false;
  if (etapa && (etapa.tipo === 'ganho' || etapa.tipo === 'perdido')) return false;

  if (op.temperatura === 'quente' || Number(op.probabilidade ?? 0) >= 70) {
    return true;
  }
  if (etapa) {
    const nome = normalizarTexto(etapa.nome);
    if (nome.includes('fechamento') || (etapa.tipo === 'aberto' && etapa.ordem >= 5)) {
      return true;
    }
  }
  return false;
};

const isPropostaEmitida = (op: CrmOportunidade, etapa?: CrmEtapaFunil): boolean => {
  if (op.status === 'ganha' || etapa?.tipo === 'ganho') return true;
  if (isEtapaNegociacao(op, etapa)) return true;

  if (etapa) {
    const nome = normalizarTexto(etapa.nome);
    if (
      nome.includes('simulac') ||
      nome.includes('proposta') ||
      nome.includes('negociac') ||
      nome.includes('assembleia') ||
      nome.includes('fechamento') ||
      etapa.ordem >= 3
    ) {
      return true;
    }
  }
  return false;
};

const ordenarDistribuicao = (
  mapa: Map<string, { qtd: number; valor: number }>,
  prioridade: 'qtd' | 'valor'
): CanalDistribuicaoItem[] =>
  Array.from(mapa.entries())
    .map(([canal, dados]) => ({
      canal,
      qtd: dados.qtd,
      valor: Number(dados.valor.toFixed(2)),
    }))
    .sort((a, b) => {
      if (prioridade === 'valor') {
        if (b.valor !== a.valor) return b.valor - a.valor;
        if (b.qtd !== a.qtd) return b.qtd - a.qtd;
      } else {
        if (b.qtd !== a.qtd) return b.qtd - a.qtd;
        if (b.valor !== a.valor) return b.valor - a.valor;
      }
      return a.canal.localeCompare(b.canal, 'pt-BR');
    });

const acumularCanal = (
  mapa: Map<string, { qtd: number; valor: number }>,
  canal: string,
  valor = 0
): void => {
  const atual = mapa.get(canal);
  if (atual) {
    atual.qtd += 1;
    atual.valor += valor;
  } else {
    mapa.set(canal, { qtd: 1, valor });
  }
};

interface AtendimentoNormalizado {
  id: string;
  clienteId?: string;
  clienteNome?: string;
  oportunidadeId?: string;
  dataIso: string;
  timestampIso: string;
  timestampMs: number;
  modalidade: ModalidadeAtendimento;
  primeiroExplicito?: boolean;
  canal: string;
}

const registrarClienteDegrau = (
  mapa: Map<string, FunilDegrauClienteItem>,
  item: FunilDegrauClienteItem
): void => {
  const nomeLimpo = (item.clienteNome || '').trim() || 'Cliente sem nome';
  const chave = item.clienteId ? `id:${item.clienteId}` : `nm:${normalizarTexto(nomeLimpo)}`;
  const existente = mapa.get(chave);
  if (existente) {
    if (item.valor != null) {
      existente.valor = Number(((existente.valor || 0) + item.valor).toFixed(2));
    }
    if (!existente.detalhe && item.detalhe) existente.detalhe = item.detalhe;
    if (!existente.etapaLabel && item.etapaLabel) existente.etapaLabel = item.etapaLabel;
  } else {
    mapa.set(chave, {
      ...item,
      clienteNome: nomeLimpo,
      valor: item.valor != null ? Number(item.valor.toFixed(2)) : undefined,
    });
  }
};

export const calcularMetricasComerciais = (
  input: DashboardComercialInput
): MetricasComerciais => {
  const {
    clientes = [],
    oportunidades = [],
    interacoes = [],
    tarefas = [],
    agendamentos = [],
    vendas = [],
    etapas = [],
    dataInicio,
    dataFim,
    canalFiltro,
    hoje,
  } = input;

  const hojeLocal = hoje && /^\d{4}-\d{2}-\d{2}$/.test(hoje) ? hoje : obterDataLocalHojeISO();
  const canalFiltroNorm = canalFiltro && canalFiltro.trim() ? normalizarCanal(canalFiltro) : null;

  // Vendas reais (exclui espelhos de empresa mãe para evitar contagem dupla)
  const vendasReais = vendas.filter((v) => !isVendaEspelho(v));

  // Índices de lookup rápido
  const etapaMap = new Map<string, CrmEtapaFunil>(etapas.map((e) => [e.id, e]));
  const clienteMap = new Map<string, Cliente>(clientes.map((c) => [c.id, c]));
  const oportunidadeMap = new Map<string, CrmOportunidade>(oportunidades.map((o) => [o.id, o]));
  const oportunidadePorVendaId = new Map<string, CrmOportunidade>();
  for (const op of oportunidades) {
    if (op.vendaGeradaId) {
      oportunidadePorVendaId.set(op.vendaGeradaId, op);
    }
  }

  // Oportunidades e vendas por cliente (para inferência de qualificação parcelado/indefinido)
  const clientesComQualificacaoHistorica = new Set<string>();
  for (const op of oportunidades) {
    const et = etapaMap.get(op.etapaId);
    const avancou =
      op.status === 'ganha' ||
      et?.tipo === 'ganho' ||
      (et ? et.ordem >= 2 : false) ||
      Number(op.valorParcelaEstimado ?? 0) > 0 ||
      Number(op.valorCreditoEstimado ?? 0) > 0;
    if (avancou && op.clienteId) {
      clientesComQualificacaoHistorica.add(op.clienteId);
    }
  }
  for (const v of vendasReais) {
    if (v.clienteId) {
      clientesComQualificacaoHistorica.add(v.clienteId);
    }
  }

  // Resolvers de canal por entidade
  const canalDoCliente = (c?: Cliente): string => normalizarCanal(c?.origem);

  const canalDaOportunidade = (o?: CrmOportunidade): string => {
    if (!o) return CANAL_NAO_INFORMADO;
    if (o.origem?.trim()) return normalizarCanal(o.origem);
    return canalDoCliente(clienteMap.get(o.clienteId));
  };

  const canalDaInteracao = (i: CrmInteracao): string => {
    const op = i.oportunidadeId ? oportunidadeMap.get(i.oportunidadeId) : undefined;
    if (op) return canalDaOportunidade(op);
    return canalDoCliente(clienteMap.get(i.clienteId));
  };

  const canalDaTarefa = (t: CrmTarefa): string => {
    const op = t.oportunidadeId ? oportunidadeMap.get(t.oportunidadeId) : undefined;
    if (op) return canalDaOportunidade(op);
    if (t.clienteId) return canalDoCliente(clienteMap.get(t.clienteId));
    return CANAL_NAO_INFORMADO;
  };

  const canalDoAgendamento = (ag: CrmAgendamento): string => {
    const op = ag.oportunidadeId ? oportunidadeMap.get(ag.oportunidadeId) : undefined;
    if (op) return canalDaOportunidade(op);
    if (ag.clienteId) return canalDoCliente(clienteMap.get(ag.clienteId));
    return CANAL_NAO_INFORMADO;
  };

  const canalDaVenda = (v: LancamentoVenda): string => {
    if (v.origemCanal?.trim()) return normalizarCanal(v.origemCanal);
    const op =
      (v.oportunidadeId ? oportunidadeMap.get(v.oportunidadeId) : undefined) ||
      oportunidadePorVendaId.get(v.id);
    if (op) return canalDaOportunidade(op);
    if (v.clienteId) return canalDoCliente(clienteMap.get(v.clienteId));
    return CANAL_NAO_INFORMADO;
  };

  const passaFiltroCanal = (canal: string): boolean =>
    !canalFiltroNorm || canal === canalFiltroNorm;

  // Inferência de modalidade para interações e tarefas
  const modalidadeDaInteracao = (i: CrmInteracao): ModalidadeAtendimento => {
    if (i.modalidadeAtendimento) return i.modalidadeAtendimento;
    const inferida = inferirModalidadeTexto(`${i.resumo || ''} ${i.detalhes || ''}`);
    if (inferida) return inferida;
    return i.tipo === 'reuniao' ? 'presencial' : 'online';
  };

  const modalidadeDaTarefa = (t: CrmTarefa): ModalidadeAtendimento => {
    if (t.modalidadeAtendimento) return t.modalidadeAtendimento;
    const inferida = inferirModalidadeTexto(`${t.titulo || ''} ${t.descricao || ''}`);
    if (inferida) return inferida;
    return t.tipo === 'reuniao' ? 'presencial' : 'online';
  };

  // Última modalidade registrada por oportunidade e por cliente (para fallback de propostas/vendas)
  const modalidadePorOportunidade = new Map<string, { mod: ModalidadeAtendimento; ts: number }>();
  const modalidadePorCliente = new Map<string, { mod: ModalidadeAtendimento; ts: number }>();

  const registrarModalidadeHistorico = (
    mod: ModalidadeAtendimento,
    ts: number,
    oportunidadeId?: string,
    clienteId?: string
  ) => {
    if (oportunidadeId) {
      const atual = modalidadePorOportunidade.get(oportunidadeId);
      if (!atual || ts >= atual.ts) {
        modalidadePorOportunidade.set(oportunidadeId, { mod, ts });
      }
    }
    if (clienteId) {
      const atual = modalidadePorCliente.get(clienteId);
      if (!atual || ts >= atual.ts) {
        modalidadePorCliente.set(clienteId, { mod, ts });
      }
    }
  };

  for (const ag of agendamentos) {
    if (ag.status === 'cancelado') continue;
    registrarModalidadeHistorico(
      ag.modalidade === 'presencial' ? 'presencial' : 'online',
      extrairTimestampMs(ag.realizadoEm || ag.inicioEm || ag.updatedAt),
      ag.oportunidadeId,
      ag.clienteId
    );
  }
  for (const i of interacoes) {
    if (TIPOS_INTERACAO_ATENDIMENTO.has(i.tipo) || i.modalidadeAtendimento) {
      registrarModalidadeHistorico(
        modalidadeDaInteracao(i),
        extrairTimestampMs(i.ocorridoEm || i.createdAt),
        i.oportunidadeId,
        i.clienteId
      );
    }
  }
  for (const t of tarefas) {
    if (TIPOS_TAREFA_AGENDAMENTO.has(t.tipo) || t.modalidadeAtendimento) {
      registrarModalidadeHistorico(
        modalidadeDaTarefa(t),
        extrairTimestampMs(t.concluidaEm || t.updatedAt || t.dataVencimento),
        t.oportunidadeId,
        t.clienteId
      );
    }
  }

  const modalidadeDaVenda = (v: LancamentoVenda): ModalidadeAtendimento => {
    if (v.modalidadeVenda) return v.modalidadeVenda;
    const opId = v.oportunidadeId || oportunidadePorVendaId.get(v.id)?.id;
    if (opId) {
      const histOp = modalidadePorOportunidade.get(opId);
      if (histOp) return histOp.mod;
    }
    if (v.clienteId) {
      const histCli = modalidadePorCliente.get(v.clienteId);
      if (histCli) return histCli.mod;
    }
    const canal = canalDaVenda(v);
    if (canal === 'Plantão / Presencial') return 'presencial';
    return 'online';
  };

  const modalidadeDaOportunidade = (op: CrmOportunidade): ModalidadeAtendimento => {
    const histOp = modalidadePorOportunidade.get(op.id);
    if (histOp) return histOp.mod;
    if (op.vendaGeradaId) {
      const vendaVinculada = vendasReais.find((v) => v.id === op.vendaGeradaId);
      if (vendaVinculada?.modalidadeVenda) return vendaVinculada.modalidadeVenda;
    }
    const histCli = modalidadePorCliente.get(op.clienteId);
    if (histCli) return histCli.mod;
    const inferidaTexto = inferirModalidadeTexto(`${op.observacoes || ''} ${op.origem || ''}`);
    if (inferidaTexto) return inferidaTexto;
    return canalDaOportunidade(op) === 'Plantão / Presencial' ? 'presencial' : 'online';
  };

  // =========================================================================
  // 1. Construção unificada de atendimentos realizados (todo histórico para detectar 1º atendimento)
  // =========================================================================
  const atendimentosTodos: AtendimentoNormalizado[] = [];
  const chavesAtendimentoAgendamentoClienteDia = new Set<string>();
  const chavesInteracaoClienteDia = new Set<string>();

  for (const ag of agendamentos) {
    if (ag.status !== 'compareceu') continue;
    const tsIso = ag.realizadoEm || ag.inicioEm || ag.updatedAt || '';
    const dataIso = extrairDataISO(tsIso);
    if (!dataIso) continue;

    if (ag.clienteId) {
      chavesAtendimentoAgendamentoClienteDia.add(`${ag.clienteId}|${dataIso}`);
    }

    const cli = ag.clienteId ? clienteMap.get(ag.clienteId) : undefined;
    atendimentosTodos.push({
      id: `ag:${ag.id}`,
      clienteId: ag.clienteId,
      clienteNome: ag.clienteNome || cli?.nome,
      oportunidadeId: ag.oportunidadeId,
      dataIso,
      timestampIso: tsIso,
      timestampMs: extrairTimestampMs(tsIso),
      modalidade: ag.modalidade === 'presencial' ? 'presencial' : 'online',
      primeiroExplicito: ag.primeiroAtendimento,
      canal: canalDoAgendamento(ag),
    });
  }

  for (const i of interacoes) {
    const ehAtendimento =
      (TIPOS_INTERACAO_ATENDIMENTO.has(i.tipo) || i.statusComparecimento === 'compareceu') &&
      i.statusComparecimento !== 'nao_compareceu' &&
      i.statusComparecimento !== 'agendado' &&
      !contemNaoCompareceu(`${i.resumo || ''} ${i.detalhes || ''}`);

    if (!ehAtendimento) continue;
    const tsIso = i.ocorridoEm || i.createdAt || '';
    const dataIso = extrairDataISO(tsIso);
    if (!dataIso) continue;

    if (i.clienteId && chavesAtendimentoAgendamentoClienteDia.has(`${i.clienteId}|${dataIso}`)) {
      continue;
    }

    if (i.clienteId) {
      chavesInteracaoClienteDia.add(`${i.clienteId}|${dataIso}`);
    }

    const cli = i.clienteId ? clienteMap.get(i.clienteId) : undefined;
    atendimentosTodos.push({
      id: `int:${i.id}`,
      clienteId: i.clienteId,
      clienteNome: cli?.nome,
      oportunidadeId: i.oportunidadeId,
      dataIso,
      timestampIso: tsIso,
      timestampMs: extrairTimestampMs(tsIso),
      modalidade: modalidadeDaInteracao(i),
      primeiroExplicito: i.primeiroAtendimento,
      canal: canalDaInteracao(i),
    });
  }

  for (const t of tarefas) {
    const ehTarefaAtendimentoConcluida =
      (TIPOS_TAREFA_AGENDAMENTO.has(t.tipo) || t.statusComparecimento === 'compareceu') &&
      (t.status === 'concluida' || t.statusComparecimento === 'compareceu') &&
      t.statusComparecimento !== 'nao_compareceu' &&
      t.status !== 'cancelada';

    if (!ehTarefaAtendimentoConcluida) continue;

    const tsIso = t.concluidaEm || (t.horaVencimento ? `${t.dataVencimento}T${t.horaVencimento}` : t.dataVencimento);
    const dataIso = extrairDataISO(t.concluidaEm || t.dataVencimento);
    if (!dataIso) continue;

    // Evita contagem dupla se já houve agendamento ou interação registrada no mesmo dia para o mesmo cliente
    if (
      t.clienteId &&
      (chavesAtendimentoAgendamentoClienteDia.has(`${t.clienteId}|${dataIso}`) ||
        chavesInteracaoClienteDia.has(`${t.clienteId}|${dataIso}`))
    ) {
      continue;
    }

    const cli = t.clienteId ? clienteMap.get(t.clienteId) : undefined;
    atendimentosTodos.push({
      id: `tsk:${t.id}`,
      clienteId: t.clienteId,
      clienteNome: t.clienteNome || cli?.nome,
      oportunidadeId: t.oportunidadeId,
      dataIso,
      timestampIso: tsIso,
      timestampMs: extrairTimestampMs(tsIso),
      modalidade: modalidadeDaTarefa(t),
      primeiroExplicito: t.primeiroAtendimento,
      canal: canalDaTarefa(t),
    });
  }

  // Ordena cronologicamente para descobrir o 1º atendimento de cada cliente quando flag não está explícita
  atendimentosTodos.sort((a, b) => a.timestampMs - b.timestampMs || a.id.localeCompare(b.id));
  const primeiroAtendimentoPorCliente = new Map<string, string>();
  for (const at of atendimentosTodos) {
    if (at.clienteId && !primeiroAtendimentoPorCliente.has(at.clienteId)) {
      primeiroAtendimentoPorCliente.set(at.clienteId, at.id);
    }
  }

  // =========================================================================
  // 2. Descoberta de canaisDisponiveis (antes do canalFiltro)
  // =========================================================================
  const canaisSet = new Set<string>();

  for (const c of clientes) {
    const dataCli = extrairDataISO(c.createdAt);
    if (estaNoPeriodo(dataCli, dataInicio, dataFim)) {
      canaisSet.add(canalDoCliente(c));
    }
  }
  for (const op of oportunidades) {
    const dataCriacao = extrairDataISO(op.createdAt);
    const dataAtualiz = extrairDataISO(op.updatedAt);
    if (
      estaNoPeriodo(dataCriacao, dataInicio, dataFim) ||
      estaNoPeriodo(dataAtualiz, dataInicio, dataFim)
    ) {
      canaisSet.add(canalDaOportunidade(op));
    }
  }
  for (const ag of agendamentos) {
    if (
      ag.status !== 'cancelado' &&
      estaNoPeriodo(extrairDataISO(ag.inicioEm), dataInicio, dataFim)
    ) {
      canaisSet.add(canalDoAgendamento(ag));
    }
  }
  for (const t of tarefas) {
    if (
      (TIPOS_TAREFA_AGENDAMENTO.has(t.tipo) || Boolean(t.statusComparecimento)) &&
      estaNoPeriodo(extrairDataISO(t.dataVencimento), dataInicio, dataFim)
    ) {
      canaisSet.add(canalDaTarefa(t));
    }
  }
  for (const v of vendasReais) {
    if (estaNoPeriodo(obterDataVenda(v), dataInicio, dataFim)) {
      canaisSet.add(canalDaVenda(v));
    }
  }

  const canaisDisponiveis = Array.from(canaisSet).sort((a, b) => {
    if (a === CANAL_NAO_INFORMADO) return 1;
    if (b === CANAL_NAO_INFORMADO) return -1;
    return a.localeCompare(b, 'pt-BR');
  });

  // =========================================================================
  // 3. Leads (Período + Canal + Qualificação Parcelado vs Indefinido)
  // =========================================================================
  const leadsCanalMap = new Map<string, { qtd: number; valor: number }>();
  const funilLeadsClientes = new Map<string, FunilDegrauClienteItem>();
  const funilQualificadosClientes = new Map<string, FunilDegrauClienteItem>();
  let totalLeadsCadastrados = 0;
  let totalLeadsParcelados = 0;
  let totalLeadsIndefinidos = 0;

  for (const c of clientes) {
    const dataCriacao = extrairDataISO(c.createdAt);
    if (!estaNoPeriodo(dataCriacao, dataInicio, dataFim)) continue;

    const canal = canalDoCliente(c);
    if (!passaFiltroCanal(canal)) continue;

    totalLeadsCadastrados += 1;
    acumularCanal(leadsCanalMap, canal, 0);

    registrarClienteDegrau(funilLeadsClientes, {
      clienteId: c.id,
      clienteNome: c.nome,
      valor: c.creditoDesejado,
      detalhe: canal,
      etapaLabel: 'Lead Cadastrado',
    });

    // Classificação Parcelado vs Indefinido
    let ehParcelado: boolean;
    if (c.qualificacaoLead === 'parcelado') {
      ehParcelado = true;
    } else if (c.qualificacaoLead === 'indefinido') {
      ehParcelado = false;
    } else {
      const tagsNorm = (c.tags || []).map((tag) => normalizarTexto(tag));
      if (tagsNorm.some((tag) => tag.includes('parcelado') || tag.includes('qualificado'))) {
        ehParcelado = true;
      } else if (tagsNorm.some((tag) => tag.includes('indefinido') || tag.includes('desqualificado'))) {
        ehParcelado = false;
      } else {
        ehParcelado = clientesComQualificacaoHistorica.has(c.id);
      }
    }

    if (ehParcelado) {
      totalLeadsParcelados += 1;
      registrarClienteDegrau(funilQualificadosClientes, {
        clienteId: c.id,
        clienteNome: c.nome,
        valor: c.creditoDesejado,
        detalhe: canal,
        etapaLabel: 'Qualificado / Parcelado',
      });
    } else {
      totalLeadsIndefinidos += 1;
    }
  }

  // =========================================================================
  // 4. Agendamentos e Não Compareceu (Período + Canal)
  // =========================================================================
  const agendamentosCanalMap = new Map<string, { qtd: number; valor: number }>();
  const funilAgendamentosClientes = new Map<string, FunilDegrauClienteItem>();
  let totalAgendamentos = 0;
  let naoCompareceu = 0;
  const chavesNoShowContadas = new Set<string>();
  const chavesAgendamentoContadas = new Set<string>();

  // Fonte primária: tabela crm_agendamentos
  for (const ag of agendamentos) {
    if (ag.status === 'cancelado') continue;
    const dataAgend = extrairDataISO(ag.inicioEm);
    if (!estaNoPeriodo(dataAgend, dataInicio, dataFim)) continue;

    const canal = canalDoAgendamento(ag);
    if (!passaFiltroCanal(canal)) continue;

    totalAgendamentos += 1;
    acumularCanal(agendamentosCanalMap, canal, 0);

    const cli = ag.clienteId ? clienteMap.get(ag.clienteId) : undefined;
    registrarClienteDegrau(funilAgendamentosClientes, {
      clienteId: ag.clienteId,
      clienteNome: ag.clienteNome || cli?.nome || ag.titulo,
      detalhe: `${ag.modalidade === 'presencial' ? 'Presencial' : 'Online'} · ${dataAgend}`,
      etapaLabel: ag.status === 'nao_compareceu' ? 'Não compareceu' : ag.status === 'compareceu' ? 'Compareceu' : 'Agendado',
    });

    if (ag.clienteId && dataAgend) {
      chavesAgendamentoContadas.add(`${ag.clienteId}|${dataAgend}`);
    }

    if (ag.status === 'nao_compareceu') {
      naoCompareceu += 1;
      if (ag.clienteId && dataAgend) {
        chavesNoShowContadas.add(`${ag.clienteId}|${dataAgend}`);
      }
    }
  }

  for (const t of tarefas) {
    const ehComercial = TIPOS_TAREFA_AGENDAMENTO.has(t.tipo) || Boolean(t.statusComparecimento);
    if (!ehComercial) continue;

    const dataAgend = extrairDataISO(t.dataVencimento);
    if (!estaNoPeriodo(dataAgend, dataInicio, dataFim)) continue;

    const canal = canalDaTarefa(t);
    if (!passaFiltroCanal(canal)) continue;

    const isNoShow =
      t.statusComparecimento === 'nao_compareceu' ||
      (t.status === 'cancelada' && contemNaoCompareceu(`${t.titulo || ''} ${t.descricao || ''}`));

    if (t.status === 'cancelada' && !isNoShow) continue;

    const chaveDia = t.clienteId && dataAgend ? `${t.clienteId}|${dataAgend}` : '';
    if (!chaveDia || !chavesAgendamentoContadas.has(chaveDia)) {
      totalAgendamentos += 1;
      acumularCanal(agendamentosCanalMap, canal, 0);
      if (chaveDia) chavesAgendamentoContadas.add(chaveDia);

      const cli = t.clienteId ? clienteMap.get(t.clienteId) : undefined;
      registrarClienteDegrau(funilAgendamentosClientes, {
        clienteId: t.clienteId,
        clienteNome: t.clienteNome || cli?.nome || t.titulo,
        detalhe: `${modalidadeDaTarefa(t) === 'presencial' ? 'Presencial' : 'Online'} · ${dataAgend}`,
        etapaLabel: isNoShow ? 'Não compareceu' : 'Agendado',
      });
    }

    if (isNoShow && (!chaveDia || !chavesNoShowContadas.has(chaveDia))) {
      naoCompareceu += 1;
      if (chaveDia) {
        chavesNoShowContadas.add(chaveDia);
      }
    }
  }

  // Complementa com interações explícitas de agendamento ou no-show sem agendamento/tarefa correspondente
  for (const i of interacoes) {
    const dataInt = extrairDataISO(i.ocorridoEm || i.createdAt);
    if (!estaNoPeriodo(dataInt, dataInicio, dataFim)) continue;

    const canal = canalDaInteracao(i);
    if (!passaFiltroCanal(canal)) continue;

    const chaveDia = i.clienteId && dataInt ? `${i.clienteId}|${dataInt}` : '';

    if (i.statusComparecimento === 'agendado' && (!chaveDia || !chavesAgendamentoContadas.has(chaveDia))) {
      totalAgendamentos += 1;
      acumularCanal(agendamentosCanalMap, canal, 0);
      if (chaveDia) chavesAgendamentoContadas.add(chaveDia);

      const cli = i.clienteId ? clienteMap.get(i.clienteId) : undefined;
      registrarClienteDegrau(funilAgendamentosClientes, {
        clienteId: i.clienteId,
        clienteNome: cli?.nome || i.resumo,
        detalhe: `${modalidadeDaInteracao(i) === 'presencial' ? 'Presencial' : 'Online'} · ${dataInt}`,
        etapaLabel: 'Agendado',
      });
    }

    const isNoShowInt =
      i.statusComparecimento === 'nao_compareceu' ||
      contemNaoCompareceu(`${i.resumo || ''} ${i.detalhes || ''}`);

    if (isNoShowInt && (!chaveDia || !chavesNoShowContadas.has(chaveDia))) {
      naoCompareceu += 1;
      if (chaveDia) chavesNoShowContadas.add(chaveDia);
    }
  }

  // =========================================================================
  // 5. Atendimentos no Período (Presencial vs Online + 1º Atendimento)
  // =========================================================================
  const funilAtendimentosClientes = new Map<string, FunilDegrauClienteItem>();
  let totalAtendimentos = 0;
  let atendimentosPresenciais = 0;
  let primeiroAtendimentoPresencial = 0;
  let atendimentosOnline = 0;
  let primeiroAtendimentoOnline = 0;

  for (const at of atendimentosTodos) {
    if (!estaNoPeriodo(at.dataIso, dataInicio, dataFim)) continue;
    if (!passaFiltroCanal(at.canal)) continue;

    totalAtendimentos += 1;

    const cli = at.clienteId ? clienteMap.get(at.clienteId) : undefined;
    registrarClienteDegrau(funilAtendimentosClientes, {
      clienteId: at.clienteId,
      clienteNome: at.clienteNome || cli?.nome || 'Atendimento sem cliente',
      detalhe: `${at.modalidade === 'presencial' ? 'Presencial' : 'Online'} · ${at.dataIso}`,
      etapaLabel: 'Atendido',
    });

    const ehPrimeiro =
      at.primeiroExplicito !== undefined
        ? at.primeiroExplicito
        : at.clienteId
          ? primeiroAtendimentoPorCliente.get(at.clienteId) === at.id
          : false;

    if (at.modalidade === 'presencial') {
      atendimentosPresenciais += 1;
      if (ehPrimeiro) primeiroAtendimentoPresencial += 1;
    } else {
      atendimentosOnline += 1;
      if (ehPrimeiro) primeiroAtendimentoOnline += 1;
    }
  }

  // =========================================================================
  // 6. Oportunidades no Período (Propostas em Negociação, Potencial Fechamento, Propostas por Canal)
  // =========================================================================
  const propostasCanalMap = new Map<string, { qtd: number; valor: number }>();
  const funilPropostasClientes = new Map<string, FunilDegrauClienteItem>();
  const propostasEmNegociacao: ValorQtdMetric = { valor: 0, qtd: 0 };
  const potencialFechamento: ValorQtdMetric = { valor: 0, qtd: 0 };
  let propostasEmitidasQtd = 0;
  let propostasEmitidasValor = 0;
  let propostasPresenciais = 0;
  let propostasOnline = 0;
  const oportunidadesGanhasNoPeriodo: CrmOportunidade[] = [];

  for (const op of oportunidades) {
    const dataCriacao = extrairDataISO(op.createdAt);
    const dataAtualiz = extrairDataISO(op.updatedAt);
    const noPeriodo =
      estaNoPeriodo(dataCriacao, dataInicio, dataFim) ||
      estaNoPeriodo(dataAtualiz, dataInicio, dataFim);
    if (!noPeriodo) continue;

    const canal = canalDaOportunidade(op);
    if (!passaFiltroCanal(canal)) continue;

    const etapa = etapaMap.get(op.etapaId);
    const valorCred = Number(op.valorCreditoEstimado ?? 0);

    if (isEtapaNegociacao(op, etapa)) {
      propostasEmNegociacao.valor += valorCred;
      propostasEmNegociacao.qtd += 1;
    }

    if (isEtapaPotencialFechamento(op, etapa)) {
      potencialFechamento.valor += valorCred;
      potencialFechamento.qtd += 1;
    }

    if (isPropostaEmitida(op, etapa)) {
      propostasEmitidasQtd += 1;
      propostasEmitidasValor += valorCred;
      acumularCanal(propostasCanalMap, canal, valorCred);

      const cli = clienteMap.get(op.clienteId);
      registrarClienteDegrau(funilPropostasClientes, {
        clienteId: op.clienteId,
        clienteNome: op.clienteNome || cli?.nome || op.titulo,
        valor: valorCred,
        detalhe: op.segmento,
        etapaLabel: etapa?.nome || 'Proposta',
      });

      const mod = modalidadeDaOportunidade(op);
      if (mod === 'presencial') {
        propostasPresenciais += 1;
      } else {
        propostasOnline += 1;
      }
    }

    if (op.status === 'ganha' || etapa?.tipo === 'ganho') {
      oportunidadesGanhasNoPeriodo.push(op);
    }
  }

  // =========================================================================
  // 7. Vendas no Período (Contratos, Pagos, Checadas, Produção, Canceladas, Esteira, Modalidades)
  // =========================================================================
  const vendasCanalMap = new Map<string, { qtd: number; valor: number }>();
  const funilContratosGeradosClientes = new Map<string, FunilDegrauClienteItem>();
  const funilContratosPagosClientes = new Map<string, FunilDegrauClienteItem>();
  const vendasAtivasIds = new Set<string>();

  const contratosGerados: ValorQtdMetric = { valor: 0, qtd: 0 };
  const contratosPagos: ContratosPagosMetric = {
    valor: 0,
    qtd: 0,
    faltaAssinar: 0,
    pagos: 0,
    faltaCtrlQualidade: 0,
  };
  const vendasChecadasTotal: ValorQtdMetric = { valor: 0, qtd: 0 };
  const producaoTotal: ProducaoTotalMetric = {
    valor: 0,
    qtd: 0,
    presencial: 0,
    online: 0,
  };
  const vendasCanceladas: ValorQtdMetric = { valor: 0, qtd: 0 };

  const esteiraContratos: EsteiraContratosMetric = {
    totalContratos: 0,
    contratosPagos: 0,
    assinados: 0,
    controleQualidade: 0,
    preChecadas: 0,
    checadasAdm: 0,
  };

  const modalidades: ModalidadesVendaMetric = {
    linearParcela: { valor: 0, qtd: 0 },
    linearAntecipada: { valor: 0, qtd: 0 },
    adesao: { valor: 0, qtd: 0 },
  };

  for (const v of vendasReais) {
    const dataVendaIso = obterDataVenda(v);
    if (!estaNoPeriodo(dataVendaIso, dataInicio, dataFim)) continue;

    const canal = canalDaVenda(v);
    if (!passaFiltroCanal(canal)) continue;

    const valorCredito = obterValorCreditoVenda(v);

    if (v.statusCliente === 'Cancelado') {
      vendasCanceladas.valor += valorCredito;
      vendasCanceladas.qtd += 1;
      continue;
    }

    vendasAtivasIds.add(v.id);

    // Produção Total e Vendas por Canal
    producaoTotal.valor += valorCredito;
    producaoTotal.qtd += 1;
    const modVenda = modalidadeDaVenda(v);
    if (modVenda === 'presencial') {
      producaoTotal.presencial += 1;
    } else {
      producaoTotal.online += 1;
    }
    acumularCanal(vendasCanalMap, canal, valorCredito);

    // Contratos Gerados (vendas ativas)
    contratosGerados.valor += valorCredito;
    contratosGerados.qtd += 1;

    // Estados da Esteira de Contratos
    const pago = isPrimeiraParcelaPaga(v);
    const assinado = isContratoAssinado(v);
    const ctrlOk = isControleQualidadeOk(v);
    const preChecada = isVendaPreChecada(v);
    const checadaAdm = isVendaChecadaAdm(v);

    registrarClienteDegrau(funilContratosGeradosClientes, {
      clienteId: v.clienteId,
      clienteNome: v.cliente,
      valor: valorCredito,
      detalhe: v.pac ? `PAC ${v.pac}` : v.segmento,
      etapaLabel: checadaAdm ? 'Checado ADM' : pago ? 'Pago' : 'Gerado',
    });

    esteiraContratos.totalContratos += 1;
    if (pago) {
      esteiraContratos.contratosPagos += 1;
      contratosPagos.valor += valorCredito;
      contratosPagos.qtd += 1;
      contratosPagos.pagos += 1;
      if (!assinado) contratosPagos.faltaAssinar += 1;
      if (!ctrlOk) contratosPagos.faltaCtrlQualidade += 1;

      registrarClienteDegrau(funilContratosPagosClientes, {
        clienteId: v.clienteId,
        clienteNome: v.cliente,
        valor: valorCredito,
        detalhe: v.pac ? `PAC ${v.pac}` : v.segmento,
        etapaLabel: checadaAdm ? 'Checado ADM' : 'Pago',
      });
    }
    if (assinado) esteiraContratos.assinados += 1;
    if (ctrlOk) esteiraContratos.controleQualidade += 1;
    if (preChecada) esteiraContratos.preChecadas += 1;
    if (checadaAdm) {
      esteiraContratos.checadasAdm += 1;
      vendasChecadasTotal.valor += valorCredito;
      vendasChecadasTotal.qtd += 1;
      if (!pago) {
        registrarClienteDegrau(funilContratosPagosClientes, {
          clienteId: v.clienteId,
          clienteNome: v.cliente,
          valor: valorCredito,
          detalhe: v.pac ? `PAC ${v.pac}` : v.segmento,
          etapaLabel: 'Checado ADM',
        });
      }
    }

    // Modalidades de Comissão (Rodapé)
    const tipoMod = classificarModalidadeComissao(v);
    if (tipoMod === 'Adesão') {
      modalidades.adesao.valor += valorCredito;
      modalidades.adesao.qtd += 1;
    } else if (tipoMod === 'Linear Antecipada') {
      modalidades.linearAntecipada.valor += valorCredito;
      modalidades.linearAntecipada.qtd += 1;
    } else {
      modalidades.linearParcela.valor += valorCredito;
      modalidades.linearParcela.qtd += 1;
    }
  }

  // Oportunidades ganhas no período sem venda vinculada já contabilizada somam em Contratos Gerados
  for (const op of oportunidadesGanhasNoPeriodo) {
    if (op.vendaGeradaId && vendasAtivasIds.has(op.vendaGeradaId)) continue;
    const valorCred = Number(op.valorCreditoEstimado ?? 0);
    contratosGerados.valor += valorCred;
    contratosGerados.qtd += 1;
    esteiraContratos.totalContratos += 1;

    const cli = clienteMap.get(op.clienteId);
    registrarClienteDegrau(funilContratosGeradosClientes, {
      clienteId: op.clienteId,
      clienteNome: op.clienteNome || cli?.nome || op.titulo,
      valor: valorCred,
      detalhe: op.segmento,
      etapaLabel: 'Oportunidade Ganha',
    });
  }

  // =========================================================================
  // 8. Pulso do Dia (hoje local YYYY-MM-DD, respeitando canalFiltro)
  // =========================================================================
  let leadsCadastradosDia = 0;
  const leadsAtualizadosHojeSet = new Set<string>();

  for (const c of clientes) {
    const canal = canalDoCliente(c);
    if (!passaFiltroCanal(canal)) continue;

    const dataCriacao = extrairDataISO(c.createdAt);
    const dataAtualiz = extrairDataISO(c.updatedAt);

    if (dataCriacao === hojeLocal) {
      leadsCadastradosDia += 1;
      leadsAtualizadosHojeSet.add(c.id);
    }
    if (dataAtualiz === hojeLocal) {
      leadsAtualizadosHojeSet.add(c.id);
    }
  }

  // Clientes que tiveram movimentação hoje em oportunidades ou interações também entram em Leads Atualizados do Dia
  for (const op of oportunidades) {
    if (!op.clienteId) continue;
    if (!passaFiltroCanal(canalDaOportunidade(op))) continue;
    if (
      extrairDataISO(op.updatedAt) === hojeLocal ||
      extrairDataISO(op.createdAt) === hojeLocal
    ) {
      leadsAtualizadosHojeSet.add(op.clienteId);
    }
  }
  for (const i of interacoes) {
    if (!i.clienteId) continue;
    if (!passaFiltroCanal(canalDaInteracao(i))) continue;
    if (
      extrairDataISO(i.ocorridoEm) === hojeLocal ||
      extrairDataISO(i.createdAt) === hojeLocal
    ) {
      leadsAtualizadosHojeSet.add(i.clienteId);
    }
  }

  for (const ag of agendamentos) {
    if (!ag.clienteId || ag.status === 'cancelado') continue;
    if (!passaFiltroCanal(canalDoAgendamento(ag))) continue;
    if (
      extrairDataISO(ag.createdAt) === hojeLocal ||
      extrairDataISO(ag.updatedAt) === hojeLocal
    ) {
      leadsAtualizadosHojeSet.add(ag.clienteId);
    }
  }

  const leadsAtualizadosDia = leadsAtualizadosHojeSet.size;

  let agendadosDia = 0;
  let agendamentosParaHoje = 0;
  const chavesAgendadosDia = new Set<string>();
  const chavesAgendamentosHoje = new Set<string>();

  for (const ag of agendamentos) {
    if (ag.status === 'cancelado') continue;
    if (!passaFiltroCanal(canalDoAgendamento(ag))) continue;

    const criadoIso = extrairDataISO(ag.createdAt);
    const inicioIso = extrairDataISO(ag.inicioEm);

    if (criadoIso === hojeLocal) {
      agendadosDia += 1;
      if (ag.clienteId) chavesAgendadosDia.add(`${ag.clienteId}|${inicioIso || hojeLocal}`);
    }
    if (inicioIso === hojeLocal) {
      agendamentosParaHoje += 1;
      if (ag.clienteId) chavesAgendamentosHoje.add(`${ag.clienteId}|${hojeLocal}`);
    }
  }

  for (const t of tarefas) {
    const ehComercial = TIPOS_TAREFA_AGENDAMENTO.has(t.tipo) || Boolean(t.statusComparecimento);
    if (!ehComercial || t.status === 'cancelada') continue;
    if (!passaFiltroCanal(canalDaTarefa(t))) continue;

    const vencIso = extrairDataISO(t.dataVencimento);
    const chaveCriado = t.clienteId ? `${t.clienteId}|${vencIso || hojeLocal}` : '';
    const chaveHoje = t.clienteId ? `${t.clienteId}|${hojeLocal}` : '';

    if (extrairDataISO(t.createdAt) === hojeLocal && (!chaveCriado || !chavesAgendadosDia.has(chaveCriado))) {
      agendadosDia += 1;
      if (chaveCriado) chavesAgendadosDia.add(chaveCriado);
    }
    if (vencIso === hojeLocal && (!chaveHoje || !chavesAgendamentosHoje.has(chaveHoje))) {
      agendamentosParaHoje += 1;
      if (chaveHoje) chavesAgendamentosHoje.add(chaveHoje);
    }
  }

  let realizadosDia = 0;
  for (const at of atendimentosTodos) {
    if (at.dataIso === hojeLocal && passaFiltroCanal(at.canal)) {
      realizadosDia += 1;
    }
  }

  // =========================================================================
  // 9. Recência (Último Atendimento e Última Venda na carteira visível filtrada por canal)
  // =========================================================================
  let ultimoAtendimento: string | null = null;
  let ultimoAtendimentoMs = 0;
  for (const at of atendimentosTodos) {
    if (!passaFiltroCanal(at.canal)) continue;
    if (at.timestampMs >= ultimoAtendimentoMs) {
      ultimoAtendimentoMs = at.timestampMs;
      ultimoAtendimento = at.timestampIso;
    }
  }

  let ultimaVenda: string | null = null;
  for (const v of vendasReais) {
    if (v.statusCliente === 'Cancelado') continue;
    if (!passaFiltroCanal(canalDaVenda(v))) continue;
    const dataVendaIso = obterDataVenda(v);
    if (dataVendaIso && (!ultimaVenda || dataVendaIso > ultimaVenda)) {
      ultimaVenda = dataVendaIso;
    }
  }

  // =========================================================================
  // 10. 10 Taxas de Conversão (% protegidas contra divisão por zero)
  // =========================================================================
  const fechamentosPresenciais = producaoTotal.presencial;
  const fechamentosOnline = producaoTotal.online;
  const fechamentosGerais = producaoTotal.qtd;

  const leadsTotaisVsParcelados = calcularPercentual(totalLeadsParcelados, totalLeadsCadastrados);
  const leadsParceladosVsAgendamentos = calcularPercentual(totalAgendamentos, totalLeadsParcelados);
  const agendamentosVsAtendimentos = calcularPercentual(totalAtendimentos, totalAgendamentos);
  const atendimentosVsPropostasPresencial = calcularPercentual(
    propostasPresenciais,
    atendimentosPresenciais
  );
  const propostasVsFechamentosPresencial = calcularPercentual(
    fechamentosPresenciais,
    propostasPresenciais
  );
  const atendimentosVsFechamentosPresencial = calcularPercentual(
    fechamentosPresenciais,
    atendimentosPresenciais
  );
  const atendimentosVsPropostasOnline = calcularPercentual(propostasOnline, atendimentosOnline);
  const propostasVsFechamentosOnline = calcularPercentual(fechamentosOnline, propostasOnline);
  const atendimentosVsFechamentosOnline = calcularPercentual(
    fechamentosOnline,
    atendimentosOnline
  );
  const atendimentosVsFechamentoGeral = calcularPercentual(fechamentosGerais, totalAtendimentos);

  // =========================================================================
  // 11. Funil de Evolução (7 degraus + gargalo automático + clientes deduplicados)
  // =========================================================================
  const ordenarClientesFunil = (mapa: Map<string, FunilDegrauClienteItem>): FunilDegrauClienteItem[] =>
    Array.from(mapa.values()).sort((a, b) => {
      const valDiff = (b.valor || 0) - (a.valor || 0);
      if (valDiff !== 0) return valDiff;
      return a.clienteNome.localeCompare(b.clienteNome, 'pt-BR');
    });

  const degrausBase: Array<{
    id: string;
    label: string;
    qtd: number;
    valor?: number;
    subBadge?: string;
    clientes: FunilDegrauClienteItem[];
  }> = [
    {
      id: 'leads_cadastrados',
      label: 'Leads Cadastrados',
      qtd: totalLeadsCadastrados,
      subBadge: totalLeadsIndefinidos > 0 ? `${totalLeadsIndefinidos} indefinidos` : undefined,
      clientes: ordenarClientesFunil(funilLeadsClientes),
    },
    {
      id: 'leads_qualificados',
      label: 'Qualificados / Parcelados',
      qtd: totalLeadsParcelados,
      clientes: ordenarClientesFunil(funilQualificadosClientes),
    },
    {
      id: 'agendamentos',
      label: 'Agendamentos',
      qtd: totalAgendamentos,
      subBadge: naoCompareceu > 0 ? `${naoCompareceu} não compareceu` : undefined,
      clientes: ordenarClientesFunil(funilAgendamentosClientes),
    },
    {
      id: 'atendimentos',
      label: 'Atendimentos Realizados',
      qtd: totalAtendimentos,
      subBadge:
        totalAtendimentos > 0
          ? `${atendimentosPresenciais} pres. · ${atendimentosOnline} online`
          : undefined,
      clientes: ordenarClientesFunil(funilAtendimentosClientes),
    },
    {
      id: 'propostas',
      label: 'Propostas Emitidas',
      qtd: propostasEmitidasQtd,
      valor: Number(propostasEmitidasValor.toFixed(2)),
      clientes: ordenarClientesFunil(funilPropostasClientes),
    },
    {
      id: 'contratos_gerados',
      label: 'Contratos Gerados',
      qtd: contratosGerados.qtd,
      valor: Number(contratosGerados.valor.toFixed(2)),
      clientes: ordenarClientesFunil(funilContratosGeradosClientes),
    },
    {
      id: 'contratos_pagos',
      label: 'Contratos Pagos / Checados',
      qtd: contratosPagos.qtd,
      valor: Number(contratosPagos.valor.toFixed(2)),
      subBadge:
        vendasChecadasTotal.qtd > 0 ? `${vendasChecadasTotal.qtd} checados ADM` : undefined,
      clientes: ordenarClientesFunil(funilContratosPagosClientes),
    },
  ];

  const topoQtd = degrausBase[0]?.qtd || 0;
  const funilEvolucao: FunilDegrauItem[] = degrausBase.map((degrau, idx) => {
    const anterior = idx > 0 ? degrausBase[idx - 1] : null;
    const percentualDoTopo =
      idx === 0
        ? degrau.qtd > 0
          ? 100
          : 0
        : topoQtd > 0
          ? calcularPercentual(degrau.qtd, topoQtd)
          : 0;
    const taxaConversaoAnterior =
      idx === 0
        ? null
        : anterior && anterior.qtd > 0
          ? calcularPercentual(degrau.qtd, anterior.qtd)
          : 0;
    const perdaAnterior = idx === 0 || !anterior ? 0 : Math.max(0, anterior.qtd - degrau.qtd);

    return {
      ...degrau,
      percentualDoTopo,
      taxaConversaoAnterior,
      perdaAnterior,
      isMaiorGargalo: false,
    };
  });

  // Identifica automaticamente o maior gargalo (menor conversão entre etapas onde etapa anterior > 0 e houve perda)
  let indiceGargalo = -1;
  let menorTaxa = Number.POSITIVE_INFINITY;
  let maiorPerda = -1;
  for (let i = 1; i < funilEvolucao.length; i += 1) {
    const prevQtd = funilEvolucao[i - 1].qtd;
    const atual = funilEvolucao[i];
    if (prevQtd <= 0 || atual.perdaAnterior <= 0 || atual.taxaConversaoAnterior === null) {
      continue;
    }
    if (
      atual.taxaConversaoAnterior < menorTaxa ||
      (atual.taxaConversaoAnterior === menorTaxa && atual.perdaAnterior > maiorPerda)
    ) {
      menorTaxa = atual.taxaConversaoAnterior;
      maiorPerda = atual.perdaAnterior;
      indiceGargalo = i;
    }
  }
  if (indiceGargalo >= 0) {
    funilEvolucao[indiceGargalo].isMaiorGargalo = true;
  }

  return {
    propostasEmNegociacao: {
      valor: Number(propostasEmNegociacao.valor.toFixed(2)),
      qtd: propostasEmNegociacao.qtd,
    },
    potencialFechamento: {
      valor: Number(potencialFechamento.valor.toFixed(2)),
      qtd: potencialFechamento.qtd,
    },
    contratosGerados: {
      valor: Number(contratosGerados.valor.toFixed(2)),
      qtd: contratosGerados.qtd,
    },
    contratosPagos: {
      ...contratosPagos,
      valor: Number(contratosPagos.valor.toFixed(2)),
    },
    vendasChecadasTotal: {
      valor: Number(vendasChecadasTotal.valor.toFixed(2)),
      qtd: vendasChecadasTotal.qtd,
    },
    producaoTotal: {
      ...producaoTotal,
      valor: Number(producaoTotal.valor.toFixed(2)),
    },
    vendasCanceladas: {
      valor: Number(vendasCanceladas.valor.toFixed(2)),
      qtd: vendasCanceladas.qtd,
    },

    leadsPorCanal: ordenarDistribuicao(leadsCanalMap, 'qtd'),
    agendamentosPorCanal: ordenarDistribuicao(agendamentosCanalMap, 'qtd'),
    propostasPorCanal: ordenarDistribuicao(propostasCanalMap, 'qtd'),
    vendasPorCanal: ordenarDistribuicao(vendasCanalMap, 'valor'),
    canaisDisponiveis,

    totalLeadsCadastrados,
    totalLeadsIndefinidos,
    totalLeadsParcelados,
    naoCompareceu,
    totalAgendamentos,
    totalAtendimentos,
    atendimentosPresenciais,
    primeiroAtendimentoPresencial,
    atendimentosOnline,
    primeiroAtendimentoOnline,

    leadsCadastradosDia,
    leadsAtualizadosDia,
    agendadosDia,
    agendamentosParaHoje,
    realizadosDia,

    leadsTotaisVsParcelados,
    leadsParceladosVsAgendamentos,
    agendamentosVsAtendimentos,
    atendimentosVsPropostasPresencial,
    propostasVsFechamentosPresencial,
    atendimentosVsFechamentosPresencial,
    atendimentosVsPropostasOnline,
    propostasVsFechamentosOnline,
    atendimentosVsFechamentosOnline,
    atendimentosVsFechamentoGeral,

    esteiraContratos,

    ultimoAtendimento,
    ultimaVenda,
    modalidades: {
      linearParcela: {
        valor: Number(modalidades.linearParcela.valor.toFixed(2)),
        qtd: modalidades.linearParcela.qtd,
      },
      linearAntecipada: {
        valor: Number(modalidades.linearAntecipada.valor.toFixed(2)),
        qtd: modalidades.linearAntecipada.qtd,
      },
      adesao: {
        valor: Number(modalidades.adesao.valor.toFixed(2)),
        qtd: modalidades.adesao.qtd,
      },
    },
    funilEvolucao,
  };
};
