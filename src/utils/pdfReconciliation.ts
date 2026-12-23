import type {
  BaixaParcialParcela,
  LancamentoVenda,
  MesProjecao,
  StatusParcela,
} from '../types/index.ts';
import {
  normalizeContractBaseName,
  parseInstallmentInfo,
  type InstallmentInfo,
} from './installmentParser.ts';
import type { ItemRelatorioPDF } from './pdfParser.ts';

// ──────────────────────────────────────────────────────────────────────────────
// Constantes e utilitários determinísticos
// ──────────────────────────────────────────────────────────────────────────────

export const TOLERANCIA_VALOR_PADRAO = 0.05;
export const TOLERANCIA_DIAS_DUPLICIDADE_PADRAO = 3;
export const SCORE_MINIMO_MATCH_PADRAO = 60;

const DESCRICOES_GENERICAS = new Set([
  'comissao s vendas',
  'comissao sobre vendas',
  'comissao vendas',
  'comissao',
  'recebimento',
  'recebimento comissao',
  'pagamento',
  'parcela',
  'mensalidade',
  'baixa',
  'baixa parcial',
  'pagamento parcial',
]);

const STATUS_BAIXA_INATIVOS = new Set(['estornada', 'cancelada', 'pendente']);

export const round2 = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Gera o identificador único estrito de uma parcela pai: `${vendaId}::${mesChave}`.
 */
export const criarParentId = (vendaId: string, mesChave: string): string =>
  `${vendaId}::${mesChave}`;

/**
 * Extrai `vendaId` e `mesChave` de um `parentId` no formato `${vendaId}::${mesChave}`.
 */
export const parseParentId = (
  parentId?: string | null
): { vendaId: string; mesChave: string } | null => {
  if (!parentId || typeof parentId !== 'string') return null;
  const sepIndex = parentId.indexOf('::');
  if (sepIndex <= 0 || sepIndex >= parentId.length - 2) return null;
  const vendaId = parentId.slice(0, sepIndex).trim();
  const mesChave = parentId.slice(sepIndex + 2).trim();
  if (!vendaId || !mesChave) return null;
  return { vendaId, mesChave };
};

/**
 * Normaliza código de contrato/PAC para comparação (remove zeros à esquerda quando numérico).
 */
export const normalizarCodigoContrato = (codigo?: string | null): string => {
  if (!codigo) return '';
  const apenasDigitos = codigo.replace(/\D/g, '').replace(/^0+/, '');
  if (apenasDigitos.length > 0) return apenasDigitos;
  return codigo.trim().toLowerCase();
};

/**
 * Extrai código numérico estrito de contrato/PAC somente quando o texto representa
 * efetivamente um código (evita confundir frações como "(2/4)" ou datas em texto livre).
 */
function extrairCodigoContratoEstrito(codigo?: string | null): string {
  if (!codigo) return '';
  const limpo = codigo.trim();
  if (!limpo) return '';
  // Rejeita datas ou frações puras de parcela
  if (/^\d{1,2}\/\d{1,2}(?:\/\d{2,4})?$/.test(limpo)) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpo)) return '';
  // Aceita apenas códigos numéricos ou com prefixo curto (PAC, CTR, CONT, COD)
  if (!/^(?:(?:pac|ctr|cont|cod|contrato)\s*[:#\-]?\s*)?\d[\d.\-\s]{3,}$/i.test(limpo)) {
    return '';
  }
  const digitos = limpo.replace(/\D/g, '').replace(/^0+/, '');
  return digitos.length >= 4 ? digitos : '';
}

function extrairDataISOPura(valor?: string | null): string {
  if (!valor || typeof valor !== 'string') return '';
  const limpo = valor.trim();
  const mIso = limpo.match(/^(\d{4}-\d{2}-\d{2})/);
  if (mIso) return mIso[1];
  const mBr = limpo.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (mBr) return `${mBr[3]}-${mBr[2]}-${mBr[1]}`;
  return '';
}

/**
 * Calcula a diferença absoluta em dias entre duas datas (YYYY-MM-DD ou DD/MM/YYYY).
 * Retorna `null` se alguma data for ausente ou inválida.
 */
export const calcularDiferencaDias = (
  dataA?: string | null,
  dataB?: string | null
): number | null => {
  const isoA = extrairDataISOPura(dataA);
  const isoB = extrairDataISOPura(dataB);
  if (!isoA || !isoB) return null;
  const tA = Date.parse(`${isoA}T12:00:00Z`);
  const tB = Date.parse(`${isoB}T12:00:00Z`);
  if (!Number.isFinite(tA) || !Number.isFinite(tB)) return null;
  return Math.abs(Math.round((tA - tB) / (1000 * 60 * 60 * 24)));
};

/**
 * Verifica se uma baixa filha é efetivada/paga e deve compor o valor realizado da parcela pai.
 */
export const isBaixaFilhaEfetivada = (baixa: BaixaParcialParcela): boolean => {
  if (!baixa || typeof baixa !== 'object') return false;
  if (baixa.efetivado === false) return false;
  if (!Number.isFinite(baixa.valor) || baixa.valor <= 0) return false;
  const statusNorm = String(baixa.status || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (statusNorm && STATUS_BAIXA_INATIVOS.has(statusNorm)) {
    return false;
  }
  return true;
};

/**
 * Ordena baixas filhas cronologicamente por `dataPagamento` ascendente,
 * com desempate determinístico por `createdAt` e `id`.
 */
export const ordenarBaixasFilhas = (
  baixas: BaixaParcialParcela[]
): BaixaParcialParcela[] => {
  return [...baixas].sort((a, b) => {
    const dataA = extrairDataISOPura(a.dataPagamento) || a.dataPagamento || '';
    const dataB = extrairDataISOPura(b.dataPagamento) || b.dataPagamento || '';
    const cmpData = dataA.localeCompare(dataB);
    if (cmpData !== 0) return cmpData;

    const createdA = a.createdAt || '';
    const createdB = b.createdAt || '';
    const cmpCreated = createdA.localeCompare(createdB);
    if (cmpCreated !== 0) return cmpCreated;

    return (a.id || '').localeCompare(b.id || '');
  });
};

function resolverParentIdBaixa(baixa: BaixaParcialParcela): string {
  if (baixa.parentId && baixa.parentId.trim()) return baixa.parentId.trim();
  if (baixa.vendaId && baixa.mesChave) {
    return criarParentId(baixa.vendaId, baixa.mesChave);
  }
  return '';
}

function deduplicarBaixasPorId(
  listas: Array<BaixaParcialParcela[] | undefined>
): BaixaParcialParcela[] {
  const porId = new Map<string, BaixaParcialParcela>();
  let fallbackCounter = 0;

  for (const lista of listas) {
    if (!Array.isArray(lista)) continue;
    for (const baixa of lista) {
      if (!baixa || typeof baixa !== 'object') continue;
      const key =
        baixa.id && String(baixa.id).trim()
          ? String(baixa.id).trim()
          : `sem_id_${++fallbackCounter}_${resolverParentIdBaixa(baixa)}_${baixa.valor}_${baixa.dataPagamento}`;
      porId.set(key, baixa);
    }
  }

  return Array.from(porId.values());
}

/**
 * Formata rótulo humano da parcela (ex.: "2/4" ou "Parcela 2").
 */
export const formatarLabelParcela = (
  info?: InstallmentInfo | null,
  fallbackParcela?: number
): string => {
  if (info) {
    if (info.total !== undefined) return `${info.current}/${info.total}`;
    return `Parcela ${info.current}`;
  }
  if (typeof fallbackParcela === 'number' && Number.isInteger(fallbackParcela) && fallbackParcela > 0) {
    return `Parcela ${fallbackParcela}`;
  }
  return '';
};

function formatarChaveParcelaCurta(info: InstallmentInfo): string {
  return info.total !== undefined ? `${info.current}/${info.total}` : `${info.current}`;
}

function ordenarParcelasExistentes(parcelas: string[]): string[] {
  const unicas = Array.from(new Set(parcelas.filter(Boolean)));
  return unicas.sort((a, b) => {
    const ma = a.match(/^(\d+)(?:\/(\d+))?/);
    const mb = b.match(/^(\d+)(?:\/(\d+))?/);
    if (ma && mb) {
      const ca = parseInt(ma[1], 10);
      const cb = parseInt(mb[1], 10);
      if (ca !== cb) return ca - cb;
      const ta = ma[2] ? parseInt(ma[2], 10) : 0;
      const tb = mb[2] ? parseInt(mb[2], 10) : 0;
      if (ta !== tb) return ta - tb;
    }
    return a.localeCompare(b);
  });
}

// ──────────────────────────────────────────────────────────────────────────────
// Tipos públicos do motor de tabela filha e conciliação
// ──────────────────────────────────────────────────────────────────────────────

export interface SnapshotTabelaFilha {
  parentId: string;
  vendaId: string;
  mesChave: string;
  valorPai: number;
  filhas: BaixaParcialParcela[];
  todasFilhas: BaixaParcialParcela[];
  qtdBaixasFilhas: number;
  pagoNasFilhas: number;
  realizadoEfetivo: number;
  saldoRestante: number;
  quitado: boolean;
}

export interface OpcoesMapaTabelaFilha {
  vendasEspelhoPorOrigemId?: Map<string, LancamentoVenda[]>;
  obterValorPai?: (
    venda: LancamentoVenda,
    mesChave: string,
    celula: MesProjecao,
    comissaoEspelho: number
  ) => number;
  toleranciaValor?: number;
}

export interface RegistroPaiCandidato {
  parentId: string;
  vendaId: string;
  mesChave: string;
  contratoRef?: string;
  descricao: string;
  cliente?: string;
  valorPrevisto: number;
  valorBase?: number;
  dataVencimento?: string;
  dataVenda?: string;
  dataRecebimento?: string;
  parcelaAtual?: number | null;
  parcelaTotal?: number | null;
  parcelaRaw?: string | null;
  quitado?: boolean;
  cancelado?: boolean;
  statusParcela?: StatusParcela | string;
  baixasParciais?: BaixaParcialParcela[];
  empresaId?: string;
  vendedorNome?: string;
  venda?: LancamentoVenda;
  comissaoFilhaSistema?: number;
  comissaoEspelhoSistema?: number;
  empresaMaeEspelhoId?: string;
  temEspelhoMae?: boolean;
  numeroRelatorioRecebimento?: string;
  dataRelatorioRecebimento?: string;
}

export type ItemPdfEntrada =
  | ItemRelatorioPDF
  | {
      id: string;
      description?: string;
      descricao?: string;
      contractRef?: string;
      contrato?: string;
      contactName?: string;
      installmentCurrent?: number;
      installmentTotal?: number;
      installmentRaw?: string;
      parcela?: number;
      dueDate?: string;
      paymentDate?: string;
      dataRelatorioISO?: string;
      dataVendaISO?: string;
      amount?: number;
      valorComissao?: number;
      valorBase?: number;
      isPartialPayment?: boolean;
      numDoc?: string;
      grupo?: string;
      cota?: string;
    };

export type ClassificacaoCruzamento =
  | 'BAIXA_TOTAL'
  | 'BAIXA_PARCIAL'
  | 'JA_LIQUIDADO'
  | 'CONFLITO_PARCELA'
  | 'SEM_VINCULO';

export type AcaoConciliacao =
  | 'QUITAR_PARCELA'
  | 'CRIAR_BAIXA_PARCIAL'
  | 'NENHUMA';

export interface OpcoesConciliacaoPdf {
  baixasParciaisExternas?: BaixaParcialParcela[];
  vinculosManuais?: Record<string, string>; // itemPdf.id -> parentId (preferencial) ou vendaId (legado)
  toleranciaValor?: number;
  toleranciaDiasDuplicidade?: number;
  scoreMinimoMatch?: number;
  evitarColisaoNaSelecaoPadrao?: boolean;
}

export interface OpcoesConciliacaoVendas extends OpcoesConciliacaoPdf {
  vendasEspelhoPorOrigemId?: Map<string, LancamentoVenda[]>;
  obterValorPai?: OpcoesMapaTabelaFilha['obterValorPai'];
}

export interface ResultadoItemCruzamento {
  itemId: string;
  itemPdf: ItemPdfEntrada;
  valorPdf: number;
  dataPdfISO: string;
  parcelaPdf: InstallmentInfo | null;
  parcelaLabel: string;
  classificacao: ClassificacaoCruzamento;
  acaoRecomendada: AcaoConciliacao;
  parentId: string | null;
  vendaId: string | null;
  mesChave: string | null;
  candidato: RegistroPaiCandidato | null;
  vendaEncontrada: LancamentoVenda | null;
  vendaSugerida: LancamentoVenda | null;
  vinculoManual: boolean;
  snapshot: SnapshotTabelaFilha | null;
  duplicidadeFilha: boolean;
  baixaDuplicada: BaixaParcialParcela | null;
  parcelasExistentes: string[];
  score: number;
  motivo: string;
  preSelecionar: boolean;
}

export interface ResultadoConciliacaoPdf {
  itens: ResultadoItemCruzamento[];
  mapaSnapshots: Map<string, SnapshotTabelaFilha>;
  candidatos: RegistroPaiCandidato[];
  selecaoPadraoIds: string[];
  resumo: {
    total: number;
    baixaTotal: number;
    baixaParcial: number;
    jaLiquidado: number;
    duplicidadesFilha: number;
    conflitoParcela: number;
    semVinculo: number;
  };
}

export interface ConflitoParentIdConfirmacao {
  parentId: string;
  itemIds: string[];
  quantidade: number;
  mensagem: string;
}

export interface ResultadoValidacaoSelecao {
  valido: boolean;
  conflitos: ConflitoParentIdConfirmacao[];
  parentIdsDuplicados: string[];
  mensagemErro: string | null;
}

// ──────────────────────────────────────────────────────────────────────────────
// 1. Snapshot e Leitura da Tabela Filha (estritamente por parentId)
// ──────────────────────────────────────────────────────────────────────────────

function indexarEspelhosPorOrigem(
  vendas: LancamentoVenda[],
  fornecido?: Map<string, LancamentoVenda[]>
): Map<string, LancamentoVenda[]> {
  if (fornecido) return fornecido;
  const mapa = new Map<string, LancamentoVenda[]>();
  for (const v of vendas) {
    if (!v || !v.isVendaEspelho || !v.vendaOrigemId) continue;
    const lista = mapa.get(v.vendaOrigemId) || [];
    lista.push(v);
    mapa.set(v.vendaOrigemId, lista);
  }
  return mapa;
}

function indexarBaixasPorParentId(
  baixas?: BaixaParcialParcela[]
): Map<string, BaixaParcialParcela[]> {
  const mapa = new Map<string, BaixaParcialParcela[]>();
  if (!Array.isArray(baixas)) return mapa;
  for (const b of baixas) {
    if (!b || typeof b !== 'object') continue;
    const pid = resolverParentIdBaixa(b);
    if (!pid) continue;
    const lista = mapa.get(pid) || [];
    lista.push(b);
    mapa.set(pid, lista);
  }
  return mapa;
}

/**
 * Calcula o snapshot da tabela filha para um único `parentId`, filtrando estritamente
 * apenas baixas que pertençam exatamente a esse `parentId`.
 */
export function calcularSnapshotTabelaFilha(params: {
  parentId: string;
  vendaId?: string;
  mesChave?: string;
  valorPai: number;
  paiQuitado?: boolean;
  baixas?: BaixaParcialParcela[];
  toleranciaValor?: number;
}): SnapshotTabelaFilha {
  const tolerancia = params.toleranciaValor ?? TOLERANCIA_VALOR_PADRAO;
  const parsed = parseParentId(params.parentId);
  const vendaId = params.vendaId ?? parsed?.vendaId ?? '';
  const mesChave = params.mesChave ?? parsed?.mesChave ?? '';
  const valorPai = round2(Math.max(0, Number.isFinite(params.valorPai) ? params.valorPai : 0));
  const paiQuitado = Boolean(params.paiQuitado);

  // Isolamento estrito por parentId: nunca agrega filhas de outro parentId
  const baixasDoPai = (params.baixas || []).filter(
    (b) => resolverParentIdBaixa(b) === params.parentId
  );

  const todasFilhas = ordenarBaixasFilhas(deduplicarBaixasPorId([baixasDoPai]));
  const filhas = todasFilhas.filter(isBaixaFilhaEfetivada);
  const pagoNasFilhas = round2(filhas.reduce((acc, f) => acc + round2(f.valor), 0));

  const realizadoEfetivo =
    filhas.length > 0 ? pagoNasFilhas : paiQuitado ? valorPai : 0;

  const saldoRestante = Math.max(0, round2(valorPai - realizadoEfetivo));
  const quitado =
    valorPai > 0
      ? saldoRestante <= tolerancia || (filhas.length === 0 && paiQuitado)
      : paiQuitado;

  return {
    parentId: params.parentId,
    vendaId,
    mesChave,
    valorPai,
    filhas,
    todasFilhas,
    qtdBaixasFilhas: filhas.length,
    pagoNasFilhas,
    realizadoEfetivo,
    saldoRestante,
    quitado,
  };
}

/**
 * Constrói o mapa completo de snapshots da tabela filha indexado estritamente por
 * `parentId = "${venda.id}::${mesChave}"`, combinando `parcela_baixas_parciais` (externas)
 * e `mesProjecao.baixasParciais` (deduplicadas por `id`).
 */
export function construirMapaTabelaFilha(
  vendas: LancamentoVenda[],
  baixasParciaisExternas?: BaixaParcialParcela[],
  opcoes?: OpcoesMapaTabelaFilha
): Map<string, SnapshotTabelaFilha> {
  const mapa = new Map<string, SnapshotTabelaFilha>();
  if (!Array.isArray(vendas)) return mapa;

  const espelhosPorOrigem = indexarEspelhosPorOrigem(vendas, opcoes?.vendasEspelhoPorOrigemId);
  const externasPorParentId = indexarBaixasPorParentId(baixasParciaisExternas);
  const tolerancia = opcoes?.toleranciaValor ?? TOLERANCIA_VALOR_PADRAO;

  for (const venda of vendas) {
    if (!venda || !venda.id || venda.isVendaEspelho) continue;
    const projecao = venda.projecaoMensal || {};
    const espelhos = espelhosPorOrigem.get(venda.id) || [];

    for (const [mesChave, celula] of Object.entries(projecao)) {
      if (!celula) continue;
      const parentId = criarParentId(venda.id, mesChave);
      const comissaoEspelho = round2(
        espelhos.reduce(
          (acc, esp) => acc + (esp.projecaoMensal?.[mesChave]?.comissaoGerada || 0),
          0
        )
      );

      const valorPai = opcoes?.obterValorPai
        ? opcoes.obterValorPai(venda, mesChave, celula, comissaoEspelho)
        : round2((celula.comissaoGerada || 0) + comissaoEspelho);

      const combinadas = deduplicarBaixasPorId([
        celula.baixasParciais,
        externasPorParentId.get(parentId),
      ]);

      const snapshot = calcularSnapshotTabelaFilha({
        parentId,
        vendaId: venda.id,
        mesChave,
        valorPai,
        paiQuitado: Boolean(celula.recebida),
        baixas: combinadas,
        toleranciaValor: tolerancia,
      });

      mapa.set(parentId, snapshot);
    }
  }

  return mapa;
}

/**
 * Constrói o mapa de snapshots da tabela filha a partir de candidatos normalizados
 * (`RegistroPaiCandidato[]`) e baixas externas opcionais.
 */
export function construirMapaTabelaFilhaCandidatos(
  candidatos: RegistroPaiCandidato[],
  baixasParciaisExternas?: BaixaParcialParcela[],
  toleranciaValor: number = TOLERANCIA_VALOR_PADRAO
): Map<string, SnapshotTabelaFilha> {
  const mapa = new Map<string, SnapshotTabelaFilha>();
  const externasPorParentId = indexarBaixasPorParentId(baixasParciaisExternas);

  for (const cand of candidatos) {
    if (!cand || !cand.parentId) continue;
    const combinadas = deduplicarBaixasPorId([
      cand.baixasParciais,
      externasPorParentId.get(cand.parentId),
    ]);
    const snapshot = calcularSnapshotTabelaFilha({
      parentId: cand.parentId,
      vendaId: cand.vendaId,
      mesChave: cand.mesChave,
      valorPai: cand.valorPrevisto,
      paiQuitado: Boolean(cand.quitado),
      baixas: combinadas,
      toleranciaValor,
    });
    mapa.set(cand.parentId, snapshot);
  }

  return mapa;
}

/**
 * Aplica uma nova baixa filha em memória a um snapshot existente (recálculo ao vivo),
 * respeitando estritamente o `parentId`.
 */
export function aplicarBaixaNoSnapshot(
  snapshot: SnapshotTabelaFilha,
  novaBaixa: BaixaParcialParcela,
  toleranciaValor: number = TOLERANCIA_VALOR_PADRAO
): SnapshotTabelaFilha {
  if (resolverParentIdBaixa(novaBaixa) !== snapshot.parentId) {
    return snapshot;
  }
  return calcularSnapshotTabelaFilha({
    parentId: snapshot.parentId,
    vendaId: snapshot.vendaId,
    mesChave: snapshot.mesChave,
    valorPai: snapshot.valorPai,
    paiQuitado: snapshot.filhas.length === 0 ? snapshot.quitado : false,
    baixas: [...snapshot.todasFilhas, novaBaixa],
    toleranciaValor,
  });
}

/**
 * Detecta duplicidade na tabela filha: retorna a baixa filha efetivada cujo valor
 * coincide com `valorPdf` (tolerância ±R$ 0,05) e cuja `dataPagamento` esteja dentro
 * de ±3 dias de `dataPdfISO` (quando ambas as datas existem).
 * Se não houver data no PDF, não dispara falso positivo de data (salvo `permitirSemData: true`).
 */
export function detectarDuplicidadeFilha(
  snapshot: SnapshotTabelaFilha | null | undefined,
  valorPdf: number,
  dataPdfISO?: string | null,
  opcoes?: {
    toleranciaValor?: number;
    toleranciaDias?: number;
    permitirSemData?: boolean;
  }
): BaixaParcialParcela | null {
  if (!snapshot || snapshot.filhas.length === 0) return null;
  if (!Number.isFinite(valorPdf) || valorPdf <= 0) return null;

  const tolValor = opcoes?.toleranciaValor ?? TOLERANCIA_VALOR_PADRAO;
  const tolDias = opcoes?.toleranciaDias ?? TOLERANCIA_DIAS_DUPLICIDADE_PADRAO;
  const dataPdfLimpa = extrairDataISOPura(dataPdfISO);

  let melhorMatch: { baixa: BaixaParcialParcela; diffDias: number; diffValor: number } | null = null;

  for (const filha of snapshot.filhas) {
    const diffValor = Math.abs(round2(filha.valor) - round2(valorPdf));
    if (diffValor > tolValor + 1e-9) continue;

    const dataFilhaLimpa = extrairDataISOPura(filha.dataPagamento);

    if (dataPdfLimpa && dataFilhaLimpa) {
      const diffDias = calcularDiferencaDias(dataFilhaLimpa, dataPdfLimpa);
      if (diffDias === null || diffDias > tolDias) continue;
      if (
        !melhorMatch ||
        diffDias < melhorMatch.diffDias ||
        (diffDias === melhorMatch.diffDias && diffValor < melhorMatch.diffValor)
      ) {
        melhorMatch = { baixa: filha, diffDias, diffValor };
      }
    } else if (opcoes?.permitirSemData) {
      if (!melhorMatch || diffValor < melhorMatch.diffValor) {
        melhorMatch = { baixa: filha, diffDias: 0, diffValor };
      }
    }
  }

  return melhorMatch ? melhorMatch.baixa : null;
}

// ──────────────────────────────────────────────────────────────────────────────
// 2. Conversão de LancamentoVenda[] -> RegistroPaiCandidato[]
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Converte as parcelas ativas de `LancamentoVenda[]` em `RegistroPaiCandidato[]`,
 * atribuindo `parentId = "${venda.id}::${mesChave}"` e somando eventual diferencial
 * de venda espelho da empresa mãe ao `valorPrevisto`.
 */
export function gerarCandidatosDeVendas(
  vendas: LancamentoVenda[],
  baixasParciaisExternas?: BaixaParcialParcela[],
  opcoes?: {
    vendasEspelhoPorOrigemId?: Map<string, LancamentoVenda[]>;
    obterValorPai?: OpcoesMapaTabelaFilha['obterValorPai'];
  }
): RegistroPaiCandidato[] {
  if (!Array.isArray(vendas)) return [];

  const espelhosPorOrigem = indexarEspelhosPorOrigem(vendas, opcoes?.vendasEspelhoPorOrigemId);
  const externasPorParentId = indexarBaixasPorParentId(baixasParciaisExternas);
  const candidatos: RegistroPaiCandidato[] = [];

  for (const venda of vendas) {
    if (!venda || !venda.id || venda.isVendaEspelho) continue;
    const projecao = venda.projecaoMensal || {};

    const mesesAtivos = Object.keys(projecao)
      .filter((m) => {
        const cel = projecao[m];
        return cel && (cel.valorVenda > 0 || cel.comissaoGerada > 0 || cel.valorParcela > 0);
      })
      .sort();

    const totalDeclarado =
      typeof venda.qtdParcelas === 'number' && venda.qtdParcelas >= 2
        ? Math.max(venda.qtdParcelas, mesesAtivos.length)
        : mesesAtivos.length >= 2
          ? mesesAtivos.length
          : undefined;

    const espelhos = espelhosPorOrigem.get(venda.id) || [];
    const empresaMaeEspelhoId = espelhos[0]?.empresaId;

    mesesAtivos.forEach((mesChave, idx) => {
      const celula = projecao[mesChave];
      if (!celula) return;

      const parentId = criarParentId(venda.id, mesChave);
      const parcelaAtual = idx + 1;
      const parcelaTotal = totalDeclarado;
      const parcelaRaw = parcelaTotal ? `${parcelaAtual}/${parcelaTotal}` : `Parcela ${parcelaAtual}`;

      const comissaoFilhaSistema = round2(celula.comissaoGerada || 0);
      const comissaoEspelhoSistema = round2(
        espelhos.reduce(
          (acc, esp) => acc + (esp.projecaoMensal?.[mesChave]?.comissaoGerada || 0),
          0
        )
      );
      const temEspelhoMae = espelhos.length > 0 && comissaoEspelhoSistema > 0;
      const valorPrevisto = opcoes?.obterValorPai
        ? opcoes.obterValorPai(venda, mesChave, celula, comissaoEspelhoSistema)
        : round2(comissaoFilhaSistema + comissaoEspelhoSistema);

      const baixasCombinadas = deduplicarBaixasPorId([
        celula.baixasParciais,
        externasPorParentId.get(parentId),
      ]);

      const cancelado =
        venda.statusCliente === 'Cancelado' ||
        celula.status === 'Cancelada' ||
        celula.status === 'Estornada';

      const descricaoBase = venda.pac
        ? `${venda.cliente} - ${venda.pac}`
        : venda.cliente || venda.id;

      candidatos.push({
        parentId,
        vendaId: venda.id,
        mesChave,
        contratoRef: venda.pac || '',
        descricao: descricaoBase,
        cliente: venda.cliente || '',
        valorPrevisto,
        valorBase: round2(venda.valorVenda || celula.valorVenda || 0),
        dataVencimento: celula.dataVencimento || '',
        dataVenda: venda.dataVenda || '',
        dataRecebimento: celula.dataRecebimento || '',
        parcelaAtual,
        parcelaTotal,
        parcelaRaw,
        quitado: Boolean(celula.recebida),
        cancelado,
        statusParcela: celula.status,
        baixasParciais: baixasCombinadas,
        empresaId: venda.empresaId,
        vendedorNome: venda.vendedorNome,
        venda,
        comissaoFilhaSistema,
        comissaoEspelhoSistema,
        empresaMaeEspelhoId,
        temEspelhoMae,
        numeroRelatorioRecebimento: celula.numeroRelatorioRecebimento,
        dataRelatorioRecebimento: celula.dataRelatorioRecebimento,
      });
    });
  }

  return candidatos;
}

// ──────────────────────────────────────────────────────────────────────────────
// 3. Motor de Cruzamento (Regra Rígida de Parcela + Atribuição Global 1-para-1)
// ──────────────────────────────────────────────────────────────────────────────

interface ItemPdfNormalizado {
  index: number;
  id: string;
  raw: ItemPdfEntrada;
  valorPdf: number;
  valorBasePdf: number;
  dataPdfISO: string;
  dataVencimentoPdfISO: string;
  dataVendaPdfISO: string;
  descricaoPdf: string;
  contratoPdf: string;
  clientePdf: string;
  nomeBasePdf: string;
  contratoNomeBasePdf: string;
  codigoContratoPdf: string;
  clienteNormPdf: string;
  parcelaPdf: InstallmentInfo | null;
  isPartialPayment: boolean;
}

interface CandidatoNormalizado {
  index: number;
  cand: RegistroPaiCandidato;
  snapshot: SnapshotTabelaFilha;
  nomeBaseCand: string;
  contratoNomeBaseCand: string;
  codigoContratoCand: string;
  clienteNormCand: string;
  parcelaCand: InstallmentInfo | null;
}

interface ArestaCruzamento {
  itemIndex: number;
  candIndex: number;
  parentId: string;
  score: number;
  parcelaExata: boolean;
  diffValor: number;
  diffDias: number;
  isDuplicidade: boolean;
  valorPdf: number;
  isPartialPayment: boolean;
}

function isDescricaoGenerica(nomeBase: string): boolean {
  return !nomeBase || DESCRICOES_GENERICAS.has(nomeBase);
}

function calcularSimilaridadeTokens(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;

  const tokensA = a.split(' ').filter(Boolean);
  const tokensB = b.split(' ').filter(Boolean);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersecao = 0;
  for (const t of setA) {
    if (setB.has(t)) intersecao += 1;
  }

  const uniao = new Set([...setA, ...setB]).size;
  const jaccard = uniao > 0 ? intersecao / uniao : 0;

  // Verifica contenção completa dos tokens do menor texto quando há >= 2 tokens
  const menor = setA.size <= setB.size ? setA : setB;
  const maior = setA.size <= setB.size ? setB : setA;
  if (menor.size >= 2 && intersecao === menor.size && maior.size >= menor.size) {
    return Math.max(jaccard, 0.8);
  }

  return jaccard;
}

function normalizarItemPdf(raw: ItemPdfEntrada, index: number): ItemPdfNormalizado {
  const valorBruto =
    typeof raw.amount === 'number' && Number.isFinite(raw.amount)
      ? raw.amount
      : typeof raw.valorComissao === 'number' && Number.isFinite(raw.valorComissao)
        ? raw.valorComissao
        : 0;
  const valorPdf = round2(valorBruto);
  const valorBasePdf =
    typeof raw.valorBase === 'number' && Number.isFinite(raw.valorBase)
      ? round2(raw.valorBase)
      : 0;

  const descricaoPdf = String(raw.description ?? raw.descricao ?? '').trim();
  const contratoPdf = String(raw.contractRef ?? raw.contrato ?? '').trim();
  const clientePdf = String(raw.contactName ?? '').trim();

  const dataPdfISO =
    extrairDataISOPura(raw.paymentDate) ||
    extrairDataISOPura(raw.dataRelatorioISO) ||
    extrairDataISOPura(raw.dueDate) ||
    extrairDataISOPura(raw.dataVendaISO);

  const dataVencimentoPdfISO = extrairDataISOPura(raw.dueDate);
  const dataVendaPdfISO = extrairDataISOPura(raw.dataVendaISO);

  const parcelaNumerica =
    typeof raw.installmentCurrent === 'number' && raw.installmentCurrent > 0
      ? raw.installmentCurrent
      : typeof raw.parcela === 'number' && raw.parcela > 0
        ? raw.parcela
        : undefined;

  const parcelaPdf = parseInstallmentInfo({
    installmentCurrent: parcelaNumerica,
    installmentTotal: raw.installmentTotal,
    installmentRaw: raw.installmentRaw,
    description: descricaoPdf,
    notes: contratoPdf,
  });

  return {
    index,
    id: raw.id || `pdf_item_${index + 1}`,
    raw,
    valorPdf,
    valorBasePdf,
    dataPdfISO,
    dataVencimentoPdfISO,
    dataVendaPdfISO,
    descricaoPdf,
    contratoPdf,
    clientePdf,
    nomeBasePdf: normalizeContractBaseName(descricaoPdf),
    contratoNomeBasePdf: normalizeContractBaseName(contratoPdf),
    codigoContratoPdf: extrairCodigoContratoEstrito(contratoPdf),
    clienteNormPdf: normalizeContractBaseName(clientePdf),
    parcelaPdf,
    isPartialPayment: Boolean(raw.isPartialPayment),
  };
}

function normalizarCandidato(
  cand: RegistroPaiCandidato,
  snapshot: SnapshotTabelaFilha,
  index: number
): CandidatoNormalizado {
  const parcelaCand = parseInstallmentInfo({
    installmentCurrent: cand.parcelaAtual,
    installmentTotal: cand.parcelaTotal,
    installmentRaw: cand.parcelaRaw,
    description: cand.descricao,
    notes: cand.contratoRef,
  });

  return {
    index,
    cand,
    snapshot,
    nomeBaseCand: normalizeContractBaseName(cand.descricao),
    contratoNomeBaseCand: normalizeContractBaseName(cand.contratoRef),
    codigoContratoCand: extrairCodigoContratoEstrito(cand.contratoRef),
    clienteNormCand: normalizeContractBaseName(cand.cliente),
    parcelaCand,
  };
}

interface AvaliacaoIdentidade {
  mesmoContratoPorCodigo: boolean;
  conflitoCodigoExplicito: boolean;
  mesmoContratoPorNomeBase: boolean;
  contratoCompativel: boolean;
  scoreIdentidade: number;
}

function avaliarIdentidadeContrato(
  item: ItemPdfNormalizado,
  cand: CandidatoNormalizado
): AvaliacaoIdentidade {
  const mesmoContratoPorCodigo = Boolean(
    item.codigoContratoPdf &&
      cand.codigoContratoCand &&
      item.codigoContratoPdf === cand.codigoContratoCand
  );

  const conflitoCodigoExplicito = Boolean(
    item.codigoContratoPdf &&
      cand.codigoContratoCand &&
      item.codigoContratoPdf !== cand.codigoContratoCand
  );

  if (conflitoCodigoExplicito) {
    return {
      mesmoContratoPorCodigo: false,
      conflitoCodigoExplicito: true,
      mesmoContratoPorNomeBase: false,
      contratoCompativel: false,
      scoreIdentidade: 0,
    };
  }

  const nomesPdf = [item.nomeBasePdf, item.contratoNomeBasePdf].filter(
    (n) => !isDescricaoGenerica(n)
  );
  const nomesCand = [cand.nomeBaseCand, cand.contratoNomeBaseCand].filter(
    (n) => !isDescricaoGenerica(n)
  );

  let melhorSimNome = 0;
  for (const np of nomesPdf) {
    for (const nc of nomesCand) {
      const sim = calcularSimilaridadeTokens(np, nc);
      if (sim > melhorSimNome) melhorSimNome = sim;
    }
  }

  const mesmoContratoPorNomeBase = melhorSimNome >= 0.65;

  // Similaridade de cliente/contato
  let simCliente = 0;
  if (item.clienteNormPdf && cand.clienteNormCand) {
    simCliente = calcularSimilaridadeTokens(item.clienteNormPdf, cand.clienteNormCand);
  } else if (!item.clienteNormPdf && cand.clienteNormCand && nomesPdf.length > 0) {
    // Em relatórios genéricos o nome do cliente pode vir embutido na descrição
    for (const np of nomesPdf) {
      if (np.includes(cand.clienteNormCand) && cand.clienteNormCand.length >= 4) {
        simCliente = Math.max(simCliente, 0.75);
      }
    }
  }

  // Se ambos possuem cliente preenchido e totalmente divergentes, evita falso match por nome genérico
  const clientesConflitantes = Boolean(
    item.clienteNormPdf &&
      cand.clienteNormCand &&
      simCliente < 0.3 &&
      !mesmoContratoPorCodigo
  );

  let scoreIdentidade = 0;
  if (mesmoContratoPorCodigo) {
    scoreIdentidade += 120;
  }
  if (melhorSimNome >= 0.999) {
    scoreIdentidade += 70;
  } else if (melhorSimNome >= 0.65) {
    scoreIdentidade += 45;
  }

  if (simCliente >= 0.999) {
    scoreIdentidade += 25;
  } else if (simCliente >= 0.65) {
    scoreIdentidade += 15;
  }

  const contratoCompativel =
    mesmoContratoPorCodigo || (mesmoContratoPorNomeBase && !clientesConflitantes);

  return {
    mesmoContratoPorCodigo,
    conflitoCodigoExplicito: false,
    mesmoContratoPorNomeBase: mesmoContratoPorNomeBase && !clientesConflitantes,
    contratoCompativel,
    scoreIdentidade: clientesConflitantes ? 0 : scoreIdentidade,
  };
}

function calcularMelhorDiferencaDiasItemCand(
  item: ItemPdfNormalizado,
  cand: CandidatoNormalizado
): number | null {
  const pares: Array<[string | undefined, string | undefined]> = [
    [item.dataVencimentoPdfISO, cand.cand.dataVencimento],
    [item.dataPdfISO, cand.cand.dataVencimento],
    [item.dataPdfISO, cand.cand.dataRecebimento],
    [item.dataVendaPdfISO, cand.cand.dataVenda],
  ];

  let menor: number | null = null;
  for (const [dA, dB] of pares) {
    const diff = calcularDiferencaDias(dA, dB);
    if (diff !== null && (menor === null || diff < menor)) {
      menor = diff;
    }
  }
  return menor;
}

function buscarVendaSugerida(
  item: ItemPdfNormalizado,
  candidatos: CandidatoNormalizado[],
  pacsNoPdf: Set<string>
): LancamentoVenda | null {
  if (!item.valorBasePdf && !item.valorPdf) return null;
  const vendasVistas = new Set<string>();
  let melhor: { venda: LancamentoVenda; score: number } | null = null;

  for (const c of candidatos) {
    const v = c.cand.venda;
    if (!v || vendasVistas.has(v.id)) continue;
    vendasVistas.add(v.id);

    const pacNorm = normalizarCodigoContrato(v.pac);
    if (pacNorm && pacsNoPdf.has(pacNorm)) continue;

    const valorAlvo = item.valorBasePdf > 0 ? item.valorBasePdf : item.valorPdf;
    const bateValor = Math.abs((v.valorVenda || 0) - valorAlvo) < 1;
    if (!bateValor) continue;

    const diffDias = calcularDiferencaDias(v.dataVenda, item.dataVendaPdfISO || item.dataPdfISO);
    const codPdfNorm = normalizarCodigoContrato(item.contratoPdf);
    const prefixoComum = Boolean(
      pacNorm && codPdfNorm && pacNorm.length >= 7 && pacNorm.slice(0, 7) === codPdfNorm.slice(0, 7)
    );

    let score = 0;
    if (diffDias === 0) score += 100;
    else if (diffDias !== null && diffDias <= 15) score += 70 - diffDias * 3;
    if (prefixoComum) score += 40;
    if (!v.pac) score += 25;

    if (score > 0 && (!melhor || score > melhor.score)) {
      melhor = { venda: v, score };
    }
  }

  return melhor ? melhor.venda : null;
}

function classificarItemVinculado(params: {
  item: ItemPdfNormalizado;
  candNorm: CandidatoNormalizado;
  vinculoManual: boolean;
  score: number;
  tolValor: number;
  tolDias: number;
}): ResultadoItemCruzamento {
  const { item, candNorm, vinculoManual, score, tolValor, tolDias } = params;
  const { cand, snapshot } = candNorm;

  const baixaDuplicada = detectarDuplicidadeFilha(snapshot, item.valorPdf, item.dataPdfISO, {
    toleranciaValor: tolValor,
    toleranciaDias: tolDias,
  });

  const parcelaLabel = formatarLabelParcela(item.parcelaPdf, item.raw.parcela);

  let classificacao: ClassificacaoCruzamento;
  let acaoRecomendada: AcaoConciliacao;
  let duplicidadeFilha = false;
  let motivo = '';

  if (baixaDuplicada) {
    classificacao = 'JA_LIQUIDADO';
    acaoRecomendada = 'NENHUMA';
    duplicidadeFilha = true;
    motivo = `Baixa duplicada detectada na tabela filha (R$ ${baixaDuplicada.valor.toFixed(2)} em ${baixaDuplicada.dataPagamento}).`;
  } else if (snapshot.quitado || snapshot.saldoRestante <= tolValor) {
    classificacao = 'JA_LIQUIDADO';
    acaoRecomendada = 'NENHUMA';
    motivo =
      snapshot.qtdBaixasFilhas > 0
        ? `Parcela já quitada via ${snapshot.qtdBaixasFilhas} baixa(s) filha(s) (realizado R$ ${snapshot.realizadoEfetivo.toFixed(2)}).`
        : 'Parcela já marcada como recebida/quitada no sistema.';
  } else if (item.valorPdf >= snapshot.saldoRestante - tolValor) {
    classificacao = 'BAIXA_TOTAL';
    acaoRecomendada = 'QUITAR_PARCELA';
    motivo =
      snapshot.qtdBaixasFilhas > 0
        ? `Quita o saldo restante de R$ ${snapshot.saldoRestante.toFixed(2)} (após ${snapshot.qtdBaixasFilhas} baixa(s) filha(s)).`
        : `Quita integralmente a parcela prevista de R$ ${snapshot.valorPai.toFixed(2)}.`;
  } else {
    classificacao = 'BAIXA_PARCIAL';
    acaoRecomendada = 'CRIAR_BAIXA_PARCIAL';
    const saldoApos = Math.max(0, round2(snapshot.saldoRestante - item.valorPdf));
    motivo = `Baixa parcial de R$ ${item.valorPdf.toFixed(2)} sobre saldo de R$ ${snapshot.saldoRestante.toFixed(2)} (restará R$ ${saldoApos.toFixed(2)}).`;
  }

  const preSelecionar =
    (classificacao === 'BAIXA_TOTAL' || classificacao === 'BAIXA_PARCIAL') && !cand.cancelado;

  return {
    itemId: item.id,
    itemPdf: item.raw,
    valorPdf: item.valorPdf,
    dataPdfISO: item.dataPdfISO,
    parcelaPdf: item.parcelaPdf,
    parcelaLabel,
    classificacao,
    acaoRecomendada,
    parentId: cand.parentId,
    vendaId: cand.vendaId,
    mesChave: cand.mesChave,
    candidato: cand,
    vendaEncontrada: cand.venda || null,
    vendaSugerida: null,
    vinculoManual,
    snapshot,
    duplicidadeFilha,
    baixaDuplicada,
    parcelasExistentes: [],
    score,
    motivo,
    preSelecionar,
  };
}

/**
 * Motor principal de cruzamento de itens do PDF contra candidatos normalizados (`RegistroPaiCandidato[]`).
 *
 * Garantias:
 * - Leitura da tabela filha estritamente por `parentId`.
 * - Regra rígida de parcela (nunca cruza 2/4 com 3/4).
 * - Proteção contra falso positivo (retorna `CONFLITO_PARCELA` listando parcelas existentes e
 *   impede que registros não parcelados de mesmo valor/data sequestrem o match).
 * - Atribuição global 1-para-1 do maior score para o menor, permitindo múltiplos itens no mesmo
 *   `parentId` apenas quando forem baixas parciais cuja soma não exceda `saldoRestante + tolerância`.
 */
export function conciliarItensPdfComCandidatos(
  itensPdf: ItemPdfEntrada[],
  candidatos: RegistroPaiCandidato[],
  opcoes?: OpcoesConciliacaoPdf
): ResultadoConciliacaoPdf {
  const tolValor = opcoes?.toleranciaValor ?? TOLERANCIA_VALOR_PADRAO;
  const tolDias = opcoes?.toleranciaDiasDuplicidade ?? TOLERANCIA_DIAS_DUPLICIDADE_PADRAO;
  const scoreMinimo = opcoes?.scoreMinimoMatch ?? SCORE_MINIMO_MATCH_PADRAO;
  const vinculosManuais = opcoes?.vinculosManuais || {};
  const evitarColisaoSelecao = opcoes?.evitarColisaoNaSelecaoPadrao !== false;

  const mapaSnapshots = construirMapaTabelaFilhaCandidatos(
    candidatos,
    opcoes?.baixasParciaisExternas,
    tolValor
  );

  const itensNorm = (itensPdf || []).map((it, idx) => normalizarItemPdf(it, idx));
  const candsNorm = (candidatos || []).map((cand, idx) => {
    const snap =
      mapaSnapshots.get(cand.parentId) ||
      calcularSnapshotTabelaFilha({
        parentId: cand.parentId,
        vendaId: cand.vendaId,
        mesChave: cand.mesChave,
        valorPai: cand.valorPrevisto,
        paiQuitado: Boolean(cand.quitado),
        baixas: cand.baixasParciais,
        toleranciaValor: tolValor,
      });
    mapaSnapshots.set(cand.parentId, snap);
    return normalizarCandidato(cand, snap, idx);
  });

  const candPorParentId = new Map<string, CandidatoNormalizado>();
  const candsPorVendaId = new Map<string, CandidatoNormalizado[]>();
  for (const cn of candsNorm) {
    candPorParentId.set(cn.cand.parentId, cn);
    const lista = candsPorVendaId.get(cn.cand.vendaId) || [];
    lista.push(cn);
    candsPorVendaId.set(cn.cand.vendaId, lista);
  }

  const resultadosPorIndice = new Map<number, ResultadoItemCruzamento>();
  const itensResolvidos = new Set<number>();

  // Controle de uso por parentId (para atribuição global 1-para-1 com exceção de baixas parciais)
  const usoParentId = new Map<
    string,
    { count: number; allocatedSum: number; hasNonPartial: boolean; saldoInicial: number }
  >();

  const registrarUsoParent = (
    parentId: string,
    snapshot: SnapshotTabelaFilha,
    valorPdf: number,
    isPartialPayment: boolean,
    isDuplicidade: boolean
  ) => {
    const atual = usoParentId.get(parentId);
    const ehParcial =
      !isDuplicidade &&
      !snapshot.quitado &&
      snapshot.saldoRestante > tolValor &&
      (valorPdf < snapshot.saldoRestante - tolValor || isPartialPayment);

    if (!atual) {
      usoParentId.set(parentId, {
        count: 1,
        allocatedSum: isDuplicidade ? 0 : valorPdf,
        hasNonPartial: !ehParcial,
        saldoInicial: snapshot.saldoRestante,
      });
    } else {
      atual.count += 1;
      if (!isDuplicidade) {
        atual.allocatedSum = round2(atual.allocatedSum + valorPdf);
      }
      if (!ehParcial) {
        atual.hasNonPartial = true;
      }
    }
  };

  // Passo 1: Resolver vínculos manuais explícitos (por parentId ou por vendaId legado)
  for (const item of itensNorm) {
    const alvoManual = vinculosManuais[item.id];
    if (!alvoManual) continue;

    // 1a. Vínculo manual direto por parentId (`vendaId::mesChave`)
    const candDireto = candPorParentId.get(alvoManual);
    if (candDireto) {
      const res = classificarItemVinculado({
        item,
        candNorm: candDireto,
        vinculoManual: true,
        score: 1000,
        tolValor,
        tolDias,
      });
      resultadosPorIndice.set(item.index, res);
      itensResolvidos.add(item.index);
      registrarUsoParent(
        candDireto.cand.parentId,
        candDireto.snapshot,
        item.valorPdf,
        item.isPartialPayment,
        res.duplicidadeFilha
      );
      continue;
    }

    // 1b. Vínculo manual legado por vendaId: localiza a parcela exata dentro da venda
    const candsDaVenda = candsPorVendaId.get(alvoManual);
    if (candsDaVenda && candsDaVenda.length > 0) {
      let candEncontrado: CandidatoNormalizado | null = null;
      if (item.parcelaPdf) {
        candEncontrado =
          candsDaVenda.find((c) => {
            if (!c.parcelaCand) return false;
            const mesmoCurrent = c.parcelaCand.current === item.parcelaPdf!.current;
            const totalCompat =
              item.parcelaPdf!.total === undefined ||
              c.parcelaCand.total === undefined ||
              item.parcelaPdf!.total === c.parcelaCand.total;
            return mesmoCurrent && totalCompat;
          }) || null;
      } else if (candsDaVenda.length === 1) {
        candEncontrado = candsDaVenda[0];
      }

      if (candEncontrado) {
        const res = classificarItemVinculado({
          item,
          candNorm: candEncontrado,
          vinculoManual: true,
          score: 1000,
          tolValor,
          tolDias,
        });
        resultadosPorIndice.set(item.index, res);
        itensResolvidos.add(item.index);
        registrarUsoParent(
          candEncontrado.cand.parentId,
          candEncontrado.snapshot,
          item.valorPdf,
          item.isPartialPayment,
          res.duplicidadeFilha
        );
      } else {
        const parcelasExistentes = ordenarParcelasExistentes(
          candsDaVenda
            .filter((c) => c.parcelaCand !== null)
            .map((c) => formatarChaveParcelaCurta(c.parcelaCand!))
        );
        const parcelaLabel = formatarLabelParcela(item.parcelaPdf, item.raw.parcela);
        const vendaRef = candsDaVenda[0].cand.venda || null;
        resultadosPorIndice.set(item.index, {
          itemId: item.id,
          itemPdf: item.raw,
          valorPdf: item.valorPdf,
          dataPdfISO: item.dataPdfISO,
          parcelaPdf: item.parcelaPdf,
          parcelaLabel,
          classificacao: 'CONFLITO_PARCELA',
          acaoRecomendada: 'NENHUMA',
          parentId: null,
          vendaId: alvoManual,
          mesChave: null,
          candidato: null,
          vendaEncontrada: vendaRef,
          vendaSugerida: null,
          vinculoManual: true,
          snapshot: null,
          duplicidadeFilha: false,
          baixaDuplicada: null,
          parcelasExistentes,
          score: 0,
          motivo: `Contrato vinculado manualmente não possui ${parcelaLabel || 'a parcela informada'}. Parcelas existentes: ${parcelasExistentes.join(', ') || 'nenhuma'}.`,
          preSelecionar: false,
        });
        itensResolvidos.add(item.index);
      }
    }
  }

  // Passo 2: Construir arestas válidas para os itens restantes + diagnóstico de conflito de parcela
  const diagnosticoParcelasPorItem = new Map<
    number,
    { parcelas: Set<string>; vendaRef: LancamentoVenda | null; vendaId: string | null }
  >();
  const arestasGlobais: ArestaCruzamento[] = [];

  for (const item of itensNorm) {
    if (itensResolvidos.has(item.index)) continue;

    const parcelasDoContrato = new Set<string>();
    let vendaDiagnostico: LancamentoVenda | null = null;
    let vendaIdDiagnostico: string | null = null;
    let encontrouParcelaExataNoContrato = false;

    const arestasComParcelaExata: ArestaCruzamento[] = [];
    const arestasSemParcela: ArestaCruzamento[] = [];

    for (const cand of candsNorm) {
      const identidade = avaliarIdentidadeContrato(item, cand);

      // Proteção contra falso positivo: nunca cruzar sem identidade mínima de contrato/nome/cliente
      if (identidade.conflitoCodigoExplicito || identidade.scoreIdentidade <= 0) {
        continue;
      }

      let bonusParcela = 0;
      let parcelaExata = false;

      if (item.parcelaPdf && cand.parcelaCand) {
        const mesmoCurrent = item.parcelaPdf.current === cand.parcelaCand.current;
        const totalCompativel =
          item.parcelaPdf.total === undefined ||
          cand.parcelaCand.total === undefined ||
          item.parcelaPdf.total === cand.parcelaCand.total;

        if (mesmoCurrent && totalCompativel) {
          parcelaExata = true;
          bonusParcela =
            item.parcelaPdf.total !== undefined && cand.parcelaCand.total !== undefined ? 65 : 50;
          if (identidade.contratoCompativel) {
            encontrouParcelaExataNoContrato = true;
          }
        } else {
          // REGRA RÍGIDA: nunca cruzar parcelas divergentes (ex.: 2/4 com 3/4)
          if (identidade.contratoCompativel) {
            parcelasDoContrato.add(formatarChaveParcelaCurta(cand.parcelaCand));
            if (!vendaDiagnostico && cand.cand.venda) vendaDiagnostico = cand.cand.venda;
            if (!vendaIdDiagnostico) vendaIdDiagnostico = cand.cand.vendaId;
          }
          continue;
        }
      } else if (item.parcelaPdf && !cand.parcelaCand) {
        // PDF pediu parcela (ex.: 3/4), candidato é NÃO parcelado:
        // Exige vínculo explícito de contrato e sofre forte penalidade;
        // além disso, será descartado abaixo se o contrato existir com parcelas no banco.
        if (!identidade.contratoCompativel) {
          continue;
        }
        if (item.parcelaPdf.total !== undefined && !identidade.mesmoContratoPorCodigo) {
          // Se o PDF especifica explicitamente fração X/Y sem código PAC idêntico,
          // não permite que um registro não parcelado sequestre automaticamente o match.
          continue;
        }
        bonusParcela = -35;
      } else if (!item.parcelaPdf && cand.parcelaCand) {
        bonusParcela = -10;
      }

      // Pontuação de valor considerando o snapshot da tabela filha
      const duplicidade = detectarDuplicidadeFilha(
        cand.snapshot,
        item.valorPdf,
        item.dataPdfISO,
        { toleranciaValor: tolValor, toleranciaDias: tolDias }
      );

      let bonusValor = 0;
      const diffSaldo = Math.abs(item.valorPdf - cand.snapshot.saldoRestante);
      const diffPai = Math.abs(item.valorPdf - cand.snapshot.valorPai);
      const diffValor = Math.min(diffSaldo, diffPai);

      if (duplicidade) {
        bonusValor = 38;
      } else if (!cand.snapshot.quitado && cand.snapshot.saldoRestante > tolValor && diffSaldo <= tolValor) {
        bonusValor = 40;
      } else if (diffPai <= tolValor) {
        bonusValor = 35;
      } else if (
        !cand.snapshot.quitado &&
        cand.snapshot.saldoRestante > tolValor &&
        item.valorPdf > 0 &&
        item.valorPdf < cand.snapshot.saldoRestante - tolValor
      ) {
        bonusValor = item.isPartialPayment ? 25 : 20;
      } else if (
        item.valorBasePdf > 0 &&
        cand.cand.valorBase &&
        Math.abs(item.valorBasePdf - cand.cand.valorBase) <= 1
      ) {
        bonusValor = 25;
      } else if (cand.snapshot.valorPai > 0 && diffPai / cand.snapshot.valorPai <= 0.2) {
        bonusValor = 5;
      }

      // Pontuação de data
      const diffDias = calcularMelhorDiferencaDiasItemCand(item, cand);
      let bonusData = 0;
      if (diffDias !== null) {
        if (diffDias === 0) bonusData = 20;
        else if (diffDias <= 3) bonusData = 15;
        else if (diffDias <= 7) bonusData = 10;
        else if (diffDias <= 31) bonusData = 5;
      }

      // Pequeno desempate favorecendo parcelas em aberto (exceto duplicidade já detectada)
      const bonusAberto = !cand.snapshot.quitado && !cand.cand.cancelado ? 8 : 0;

      const scoreTotal = identidade.scoreIdentidade + bonusParcela + bonusValor + bonusData + bonusAberto;
      if (scoreTotal < scoreMinimo) continue;

      const aresta: ArestaCruzamento = {
        itemIndex: item.index,
        candIndex: cand.index,
        parentId: cand.cand.parentId,
        score: scoreTotal,
        parcelaExata,
        diffValor,
        diffDias: diffDias ?? 9999,
        isDuplicidade: Boolean(duplicidade),
        valorPdf: item.valorPdf,
        isPartialPayment: item.isPartialPayment,
      };

      if (parcelaExata) {
        arestasComParcelaExata.push(aresta);
      } else {
        arestasSemParcela.push(aresta);
      }
    }

    if (parcelasDoContrato.size > 0) {
      diagnosticoParcelasPorItem.set(item.index, {
        parcelas: parcelasDoContrato,
        vendaRef: vendaDiagnostico,
        vendaId: vendaIdDiagnostico,
      });
    }

    // Proteção contra falso positivo:
    // Se o PDF pediu uma parcela específica e o contrato foi encontrado no banco com outras
    // parcelas (ex.: 1/4 e 2/4), mas NÃO existe a parcela pedida (3/4), NÃO deixar registros
    // não parcelados competirem pelo match -> forçar CONFLITO_PARCELA!
    if (item.parcelaPdf && parcelasDoContrato.size > 0 && !encontrouParcelaExataNoContrato) {
      continue;
    }

    if (arestasComParcelaExata.length > 0) {
      arestasGlobais.push(...arestasComParcelaExata);
    } else {
      arestasGlobais.push(...arestasSemParcela);
    }
  }

  // Passo 3: Ordenação global das arestas (maior score -> parcela exata -> menor dif valor -> menor dif dias)
  arestasGlobais.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.parcelaExata !== b.parcelaExata) return a.parcelaExata ? -1 : 1;
    if (Math.abs(a.diffValor - b.diffValor) > 1e-6) return a.diffValor - b.diffValor;
    if (a.diffDias !== b.diffDias) return a.diffDias - b.diffDias;
    if (a.itemIndex !== b.itemIndex) return a.itemIndex - b.itemIndex;
    return a.parentId.localeCompare(b.parentId);
  });

  // Passo 4: Atribuição global 1-para-1 (com exceção controlada para múltiplas baixas parciais
  // da mesma parcela cuja soma não exceda saldoRestante + tolerância)
  for (const aresta of arestasGlobais) {
    if (itensResolvidos.has(aresta.itemIndex)) continue;

    const candNorm = candsNorm[aresta.candIndex];
    const item = itensNorm[aresta.itemIndex];
    const usoAtual = usoParentId.get(aresta.parentId);

    if (usoAtual) {
      const itemAtualEhParcial =
        !aresta.isDuplicidade &&
        !candNorm.snapshot.quitado &&
        usoAtual.saldoInicial > tolValor &&
        (aresta.valorPdf < usoAtual.saldoInicial - tolValor || aresta.isPartialPayment);

      const somaAlocada = round2(usoAtual.allocatedSum + aresta.valorPdf);
      const cabeNoSaldo = somaAlocada <= round2(usoAtual.saldoInicial + tolValor);

      if (usoAtual.hasNonPartial || !itemAtualEhParcial || !cabeNoSaldo) {
        continue;
      }
    }

    const res = classificarItemVinculado({
      item,
      candNorm,
      vinculoManual: false,
      score: aresta.score,
      tolValor,
      tolDias,
    });

    resultadosPorIndice.set(item.index, res);
    itensResolvidos.add(item.index);
    registrarUsoParent(
      aresta.parentId,
      candNorm.snapshot,
      aresta.valorPdf,
      aresta.isPartialPayment,
      res.duplicidadeFilha
    );
  }

  // Passo 5: Classificar itens não atribuídos como CONFLITO_PARCELA ou SEM_VINCULO
  const pacsNoPdf = new Set(
    itensNorm.map((it) => normalizarCodigoContrato(it.contratoPdf)).filter(Boolean)
  );

  for (const item of itensNorm) {
    if (resultadosPorIndice.has(item.index)) continue;

    const diag = diagnosticoParcelasPorItem.get(item.index);
    const parcelaLabel = formatarLabelParcela(item.parcelaPdf, item.raw.parcela);

    if (diag && diag.parcelas.size > 0) {
      const parcelasExistentes = ordenarParcelasExistentes(Array.from(diag.parcelas));
      resultadosPorIndice.set(item.index, {
        itemId: item.id,
        itemPdf: item.raw,
        valorPdf: item.valorPdf,
        dataPdfISO: item.dataPdfISO,
        parcelaPdf: item.parcelaPdf,
        parcelaLabel,
        classificacao: 'CONFLITO_PARCELA',
        acaoRecomendada: 'NENHUMA',
        parentId: null,
        vendaId: diag.vendaId,
        mesChave: null,
        candidato: null,
        vendaEncontrada: diag.vendaRef,
        vendaSugerida: null,
        vinculoManual: false,
        snapshot: null,
        duplicidadeFilha: false,
        baixaDuplicada: null,
        parcelasExistentes,
        score: 0,
        motivo: `Contrato localizado, mas ${parcelaLabel || 'a parcela do PDF'} não existe no banco. Parcelas existentes: ${parcelasExistentes.join(', ')}.`,
        preSelecionar: false,
      });
    } else {
      const vendaSugerida = buscarVendaSugerida(item, candsNorm, pacsNoPdf);
      resultadosPorIndice.set(item.index, {
        itemId: item.id,
        itemPdf: item.raw,
        valorPdf: item.valorPdf,
        dataPdfISO: item.dataPdfISO,
        parcelaPdf: item.parcelaPdf,
        parcelaLabel,
        classificacao: 'SEM_VINCULO',
        acaoRecomendada: 'NENHUMA',
        parentId: null,
        vendaId: null,
        mesChave: null,
        candidato: null,
        vendaEncontrada: null,
        vendaSugerida,
        vinculoManual: false,
        snapshot: null,
        duplicidadeFilha: false,
        baixaDuplicada: null,
        parcelasExistentes: [],
        score: 0,
        motivo: 'Nenhum registro pai compatível encontrado no sistema.',
        preSelecionar: false,
      });
    }
  }

  // Monta lista ordenada na mesma ordem dos itens do PDF
  const itensOrdenados = itensNorm.map((it) => resultadosPorIndice.get(it.index)!);

  const selecaoPadraoIds = obterSelecaoPadraoConciliacao(itensOrdenados, {
    evitarColisaoParentId: evitarColisaoSelecao,
  });

  const resumo = {
    total: itensOrdenados.length,
    baixaTotal: itensOrdenados.filter((i) => i.classificacao === 'BAIXA_TOTAL').length,
    baixaParcial: itensOrdenados.filter((i) => i.classificacao === 'BAIXA_PARCIAL').length,
    jaLiquidado: itensOrdenados.filter((i) => i.classificacao === 'JA_LIQUIDADO').length,
    duplicidadesFilha: itensOrdenados.filter((i) => i.duplicidadeFilha).length,
    conflitoParcela: itensOrdenados.filter((i) => i.classificacao === 'CONFLITO_PARCELA').length,
    semVinculo: itensOrdenados.filter((i) => i.classificacao === 'SEM_VINCULO').length,
  };

  return {
    itens: itensOrdenados,
    mapaSnapshots,
    candidatos,
    selecaoPadraoIds,
    resumo,
  };
}

/**
 * Wrapper de alto nível para conciliar itens extraídos do PDF diretamente contra
 * o modelo `LancamentoVenda[]` do Parcelas Vertex (incluindo vendas espelho e baixas parciais).
 */
export function conciliarItensPdfComVendas(
  itensPdf: ItemPdfEntrada[],
  vendas: LancamentoVenda[],
  opcoes?: OpcoesConciliacaoVendas
): ResultadoConciliacaoPdf {
  const candidatos = gerarCandidatosDeVendas(vendas, opcoes?.baixasParciaisExternas, {
    vendasEspelhoPorOrigemId: opcoes?.vendasEspelhoPorOrigemId,
    obterValorPai: opcoes?.obterValorPai,
  });
  return conciliarItensPdfComCandidatos(itensPdf, candidatos, opcoes);
}

// ──────────────────────────────────────────────────────────────────────────────
// 4. Helpers de UI, Pré-seleção e Validação de Confirmação
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Retorna os IDs que devem vir pré-marcados ao abrir a prévia:
 * APENAS `BAIXA_TOTAL` e `BAIXA_PARCIAL` (nunca `JA_LIQUIDADO`, `CONFLITO_PARCELA` ou `SEM_VINCULO`).
 * Por padrão evita pré-marcar duas linhas apontando para o mesmo `parentId`.
 */
export function obterSelecaoPadraoConciliacao(
  resultados: ResultadoItemCruzamento[],
  opcoes?: { evitarColisaoParentId?: boolean }
): string[] {
  const evitarColisao = opcoes?.evitarColisaoParentId !== false;
  const parentIdsUsados = new Set<string>();
  const selecionados: string[] = [];

  for (const r of resultados) {
    if (!r.preSelecionar || !r.parentId) continue;
    if (r.classificacao !== 'BAIXA_TOTAL' && r.classificacao !== 'BAIXA_PARCIAL') continue;
    if (evitarColisao && parentIdsUsados.has(r.parentId)) continue;
    parentIdsUsados.add(r.parentId);
    selecionados.push(r.itemId);
  }

  return selecionados;
}

/**
 * Valida se a seleção para confirmação em lote contém 2+ linhas apontando para o MESMO
 * `parentId` no mesmo clique (bloqueando a confirmação simultânea no mesmo `parentId`,
 * enquanto `2/4` e `3/4` — que possuem `parentId` distintos — passam normalmente).
 */
export function validarSelecaoConfirmacao(
  itensSelecionados: Array<{
    itemId?: string;
    itemPdf?: { id: string };
    parentId?: string | null;
  }>
): ResultadoValidacaoSelecao {
  const porParentId = new Map<string, string[]>();

  for (const item of itensSelecionados || []) {
    const pid = item?.parentId?.trim();
    if (!pid) continue;
    const id = item.itemId || item.itemPdf?.id || pid;
    const lista = porParentId.get(pid) || [];
    lista.push(id);
    porParentId.set(pid, lista);
  }

  const conflitos: ConflitoParentIdConfirmacao[] = [];
  for (const [parentId, itemIds] of porParentId.entries()) {
    if (itemIds.length >= 2) {
      conflitos.push({
        parentId,
        itemIds,
        quantidade: itemIds.length,
        mensagem: `${itemIds.length} linhas selecionadas apontam para a mesma parcela (${parentId}). Confirme uma por vez para recalcular o saldo da tabela filha.`,
      });
    }
  }

  const parentIdsDuplicados = conflitos.map((c) => c.parentId);
  const valido = conflitos.length === 0;
  const mensagemErro = valido
    ? null
    : conflitos.length === 1
      ? conflitos[0].mensagem
      : `Existem ${conflitos.length} parcelas com múltiplas linhas selecionadas no mesmo clique (${parentIdsDuplicados.join(', ')}). Confirme uma linha por parcela de cada vez.`;

  return {
    valido,
    conflitos,
    parentIdsDuplicados,
    mensagemErro,
  };
}

/**
 * Cria um registro de baixa parcial (`BaixaParcialParcela`) pronto para persistência na tabela
 * `parcela_baixas_parciais` e atualização em `mesProjecao.baixasParciais`.
 */
export function criarBaixaParcialDoItem(params: {
  parentId: string;
  vendaId?: string;
  mesChave?: string;
  empresaId?: string;
  valor: number;
  dataPagamento: string;
  numeroRelatorio?: string;
  notaFiscal?: string;
  observacao?: string;
  origem?: 'pdf_import' | 'manual';
  id?: string;
}): BaixaParcialParcela {
  const parsed = parseParentId(params.parentId);
  const vendaId = params.vendaId ?? parsed?.vendaId ?? '';
  const mesChave = params.mesChave ?? parsed?.mesChave ?? '';
  const dataLimpa =
    extrairDataISOPura(params.dataPagamento) || new Date().toISOString().slice(0, 10);
  const valorLimpo = round2(Math.max(0, params.valor));
  const idFinal =
    params.id ||
    `bx_${vendaId}_${mesChave}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  return {
    id: idFinal,
    parentId: params.parentId,
    vendaId,
    mesChave,
    empresaId: params.empresaId,
    valor: valorLimpo,
    dataPagamento: dataLimpa,
    efetivado: true,
    status: 'Paga',
    numeroRelatorio: params.numeroRelatorio,
    notaFiscal: params.notaFiscal,
    observacao: params.observacao,
    origem: params.origem ?? 'pdf_import',
    createdAt: new Date().toISOString(),
  };
}
