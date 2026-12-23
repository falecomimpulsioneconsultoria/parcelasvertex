import type {
  LancamentoVenda,
  MesProjecao,
  RelatorioComissaoStatusConciliacao,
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
]);

const STATUS_CANDIDATO_LIQUIDADOS = new Set([
  'quitado',
  'quitada',
  'liquidado',
  'liquidada',
  'recebido',
  'recebida',
]);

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
  if (/^\d{1,2}\/\d{1,2}(?:\/\d{2,4})?$/.test(limpo)) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpo)) return '';
  if (!/^(?:(?:pac|ctr|cont|cod|contrato)\s*[:#-]?\s*)?\d[\d.\-\s]{3,}$/i.test(limpo)) {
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
  if (
    typeof fallbackParcela === 'number' &&
    Number.isInteger(fallbackParcela) &&
    fallbackParcela > 0
  ) {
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
// Tipos públicos do motor de cruzamento de parcelas e status do relatório
// ──────────────────────────────────────────────────────────────────────────────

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
  recebida?: boolean;
  cancelado?: boolean;
  statusParcela?: StatusParcela | string;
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
  | 'JA_LIQUIDADO'
  | 'CONFLITO_PARCELA'
  | 'SEM_VINCULO';

export type AcaoConciliacao = 'QUITAR_PARCELA' | 'NENHUMA';

export interface OpcoesGerarCandidatos {
  vendasEspelhoPorOrigemId?: Map<string, LancamentoVenda[]>;
  obterValorPai?: (
    venda: LancamentoVenda,
    mesChave: string,
    celula: MesProjecao,
    comissaoEspelho: number
  ) => number;
}

export interface OpcoesConciliacaoPdf {
  vinculosManuais?: Record<string, string>; // itemPdf.id -> parentId (preferencial) ou vendaId (legado)
  toleranciaValor?: number;
  scoreMinimoMatch?: number;
  evitarColisaoNaSelecaoPadrao?: boolean;
}

export interface OpcoesConciliacaoVendas extends OpcoesConciliacaoPdf, OpcoesGerarCandidatos {}

export interface ResultadoItemCruzamento {
  itemId: string;
  itemPdf: ItemPdfEntrada;
  valorPdf: number;
  valorPrevistoSistema: number;
  diferencaValor: number;
  temDivergenciaValor: boolean;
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
  parcelasExistentes: string[];
  score: number;
  motivo: string;
  preSelecionar: boolean;
}

export interface ResultadoConciliacaoPdf {
  itens: ResultadoItemCruzamento[];
  candidatos: RegistroPaiCandidato[];
  selecaoPadraoIds: string[];
  resumo: {
    total: number;
    baixaTotal: number;
    jaLiquidado: number;
    conflitoParcela: number;
    semVinculo: number;
    comDivergenciaValor: number;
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

export type RotuloStatusBaixaRelatorio = 'Pendente' | 'Baixa Parcial' | 'Baixa Completa';

export interface ResumoStatusBaixaRelatorio {
  totalItens: number;
  conciliados: number;
  emAberto: number;
  prontosParaBaixa: number;
  semVinculo: number;
  conflitoParcela: number;
  processado: boolean;
  statusConciliacao: Extract<RelatorioComissaoStatusConciliacao, 'pendente' | 'parcial' | 'conciliado'>;
  rotuloStatus: RotuloStatusBaixaRelatorio;
}

// ──────────────────────────────────────────────────────────────────────────────
// 1. Conversão de LancamentoVenda[] -> RegistroPaiCandidato[]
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

export function isCandidatoQuitado(cand: RegistroPaiCandidato): boolean {
  if (cand.quitado === true || cand.recebida === true) return true;
  if (cand.statusParcela) {
    const norm = String(cand.statusParcela)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (STATUS_CANDIDATO_LIQUIDADOS.has(norm)) return true;
  }
  return false;
}

/**
 * Converte as parcelas ativas de `LancamentoVenda[]` em `RegistroPaiCandidato[]`,
 * atribuindo `parentId = "${venda.id}::${mesChave}"` e somando eventual diferencial
 * de venda espelho da empresa mãe ao `valorPrevisto`.
 */
export function gerarCandidatosDeVendas(
  vendas: LancamentoVenda[],
  opcoes?: OpcoesGerarCandidatos
): RegistroPaiCandidato[] {
  if (!Array.isArray(vendas)) return [];

  const espelhosPorOrigem = indexarEspelhosPorOrigem(vendas, opcoes?.vendasEspelhoPorOrigemId);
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
      const parcelaRaw = parcelaTotal
        ? `${parcelaAtual}/${parcelaTotal}`
        : `Parcela ${parcelaAtual}`;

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

      const cancelado =
        venda.statusCliente === 'Cancelado' ||
        celula.status === 'Cancelada' ||
        celula.status === 'Estornada';

      const descricaoBase = venda.pac
        ? `${venda.cliente} - ${venda.pac}`
        : venda.cliente || venda.id;

      const jaRecebida = Boolean(celula.recebida);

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
        quitado: jaRecebida,
        recebida: jaRecebida,
        cancelado,
        statusParcela: celula.status,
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
// 2. Motor de Cruzamento (Regra Rígida de Parcela + Atribuição Global 1-para-1)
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
}

interface CandidatoNormalizado {
  index: number;
  cand: RegistroPaiCandidato;
  quitado: boolean;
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
  };
}

function normalizarCandidato(cand: RegistroPaiCandidato, index: number): CandidatoNormalizado {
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
    quitado: isCandidatoQuitado(cand),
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

  let simCliente = 0;
  if (item.clienteNormPdf && cand.clienteNormCand) {
    simCliente = calcularSimilaridadeTokens(item.clienteNormPdf, cand.clienteNormCand);
  } else if (!item.clienteNormPdf && cand.clienteNormCand && nomesPdf.length > 0) {
    for (const np of nomesPdf) {
      if (np.includes(cand.clienteNormCand) && cand.clienteNormCand.length >= 4) {
        simCliente = Math.max(simCliente, 0.75);
      }
    }
  }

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

    const diffDias = calcularDiferencaDias(
      v.dataVenda,
      item.dataVendaPdfISO || item.dataPdfISO
    );
    const codPdfNorm = normalizarCodigoContrato(item.contratoPdf);
    const prefixoComum = Boolean(
      pacNorm &&
        codPdfNorm &&
        pacNorm.length >= 7 &&
        pacNorm.slice(0, 7) === codPdfNorm.slice(0, 7)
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
}): ResultadoItemCruzamento {
  const { item, candNorm, vinculoManual, score, tolValor } = params;
  const { cand, quitado } = candNorm;

  const valorPrevistoSistema = round2(Math.max(0, cand.valorPrevisto || 0));
  const diferencaValor = round2(item.valorPdf - valorPrevistoSistema);
  const temDivergenciaValor = Math.abs(diferencaValor) > tolValor;
  const parcelaLabel = formatarLabelParcela(item.parcelaPdf, item.raw.parcela);

  let classificacao: ClassificacaoCruzamento;
  let acaoRecomendada: AcaoConciliacao;
  let motivo: string;

  if (quitado) {
    classificacao = 'JA_LIQUIDADO';
    acaoRecomendada = 'NENHUMA';
    motivo = 'Parcela já marcada como recebida/quitada no sistema.';
  } else {
    // Sem pagamento parcial de parcela individual: toda parcela não recebida cruzada
    // fica pronta para quitação (eventual diferença de comissão é tratada como divergência de valor).
    classificacao = 'BAIXA_TOTAL';
    acaoRecomendada = 'QUITAR_PARCELA';
    motivo = temDivergenciaValor
      ? `Parcela localizada com divergência de comissão (PDF R$ ${item.valorPdf.toFixed(2)} vs Sistema R$ ${valorPrevistoSistema.toFixed(2)}).`
      : `Pronta para quitar parcela (R$ ${valorPrevistoSistema.toFixed(2)}).`;
  }

  const preSelecionar = classificacao === 'BAIXA_TOTAL' && !cand.cancelado;

  return {
    itemId: item.id,
    itemPdf: item.raw,
    valorPdf: item.valorPdf,
    valorPrevistoSistema,
    diferencaValor,
    temDivergenciaValor,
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
 * - Regra rígida de parcela (nunca cruza 2/4 com 3/4).
 * - Proteção contra falso positivo (retorna `CONFLITO_PARCELA` listando parcelas existentes e
 *   impede que registros não parcelados de mesmo valor/data sequestrem o match).
 * - Atribuição global estritamente 1-para-1 do maior score para o menor (cada linha do PDF
 *   reivindica no máximo um `parentId` disponível).
 * - Parcelas cruzadas e ainda não recebidas classificam como `BAIXA_TOTAL` (`QUITAR_PARCELA`),
 *   sendo diferenças de valor sinalizadas em `temDivergenciaValor` / `diferencaValor`.
 */
export function conciliarItensPdfComCandidatos(
  itensPdf: ItemPdfEntrada[],
  candidatos: RegistroPaiCandidato[],
  opcoes?: OpcoesConciliacaoPdf
): ResultadoConciliacaoPdf {
  const tolValor = opcoes?.toleranciaValor ?? TOLERANCIA_VALOR_PADRAO;
  const scoreMinimo = opcoes?.scoreMinimoMatch ?? SCORE_MINIMO_MATCH_PADRAO;
  const vinculosManuais = opcoes?.vinculosManuais || {};
  const evitarColisaoSelecao = opcoes?.evitarColisaoNaSelecaoPadrao !== false;

  const itensNorm = (itensPdf || []).map((it, idx) => normalizarItemPdf(it, idx));
  const candsNorm = (candidatos || []).map((cand, idx) => normalizarCandidato(cand, idx));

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
  const parentIdsAtribuidos = new Set<string>();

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
      });
      resultadosPorIndice.set(item.index, res);
      itensResolvidos.add(item.index);
      parentIdsAtribuidos.add(candDireto.cand.parentId);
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
        });
        resultadosPorIndice.set(item.index, res);
        itensResolvidos.add(item.index);
        parentIdsAtribuidos.add(candEncontrado.cand.parentId);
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
          valorPrevistoSistema: 0,
          diferencaValor: 0,
          temDivergenciaValor: false,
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
            item.parcelaPdf.total !== undefined && cand.parcelaCand.total !== undefined
              ? 65
              : 50;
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
        if (!identidade.contratoCompativel) {
          continue;
        }
        if (item.parcelaPdf.total !== undefined && !identidade.mesmoContratoPorCodigo) {
          continue;
        }
        bonusParcela = -35;
      } else if (!item.parcelaPdf && cand.parcelaCand) {
        bonusParcela = -10;
      }

      // Pontuação de valor (comissão prevista e/ou valor base do crédito)
      const valorPrevisto = round2(Math.max(0, cand.cand.valorPrevisto || 0));
      const diffValor = Math.abs(item.valorPdf - valorPrevisto);
      let bonusValor = 0;

      if (diffValor <= tolValor) {
        bonusValor = 40;
      } else if (
        item.valorBasePdf > 0 &&
        cand.cand.valorBase &&
        Math.abs(item.valorBasePdf - cand.cand.valorBase) <= 1
      ) {
        bonusValor = 25;
      } else if (valorPrevisto > 0 && diffValor / valorPrevisto <= 0.25) {
        bonusValor = 15;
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

      const bonusAberto = !cand.quitado && !cand.cand.cancelado ? 8 : 0;

      const scoreTotal =
        identidade.scoreIdentidade + bonusParcela + bonusValor + bonusData + bonusAberto;
      if (scoreTotal < scoreMinimo) continue;

      const aresta: ArestaCruzamento = {
        itemIndex: item.index,
        candIndex: cand.index,
        parentId: cand.cand.parentId,
        score: scoreTotal,
        parcelaExata,
        diffValor,
        diffDias: diffDias ?? 9999,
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

    // Proteção contra falso positivo: contrato existe com outras parcelas (ex.: 1/4 e 2/4),
    // mas a parcela pedida (ex.: 3/4) está ausente -> bloqueia registros não parcelados.
    if (item.parcelaPdf && parcelasDoContrato.size > 0 && !encontrouParcelaExataNoContrato) {
      continue;
    }

    if (arestasComParcelaExata.length > 0) {
      arestasGlobais.push(...arestasComParcelaExata);
    } else {
      arestasGlobais.push(...arestasSemParcela);
    }
  }

  // Passo 3: Ordenação global determinística das arestas
  arestasGlobais.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.parcelaExata !== b.parcelaExata) return a.parcelaExata ? -1 : 1;
    if (Math.abs(a.diffValor - b.diffValor) > 1e-6) return a.diffValor - b.diffValor;
    if (a.diffDias !== b.diffDias) return a.diffDias - b.diffDias;
    if (a.itemIndex !== b.itemIndex) return a.itemIndex - b.itemIndex;
    return a.parentId.localeCompare(b.parentId);
  });

  // Passo 4: Atribuição global estritamente 1-para-1 (cada parentId só pode ser atribuído a 1 linha)
  for (const aresta of arestasGlobais) {
    if (itensResolvidos.has(aresta.itemIndex)) continue;
    if (parentIdsAtribuidos.has(aresta.parentId)) continue;

    const candNorm = candsNorm[aresta.candIndex];
    const item = itensNorm[aresta.itemIndex];

    const res = classificarItemVinculado({
      item,
      candNorm,
      vinculoManual: false,
      score: aresta.score,
      tolValor,
    });

    resultadosPorIndice.set(item.index, res);
    itensResolvidos.add(item.index);
    parentIdsAtribuidos.add(aresta.parentId);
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
        valorPrevistoSistema: 0,
        diferencaValor: 0,
        temDivergenciaValor: false,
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
        valorPrevistoSistema: 0,
        diferencaValor: 0,
        temDivergenciaValor: false,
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
        parcelasExistentes: [],
        score: 0,
        motivo: 'Nenhum registro pai compatível encontrado no sistema.',
        preSelecionar: false,
      });
    }
  }

  const itensOrdenados = itensNorm.map((it) => resultadosPorIndice.get(it.index)!);

  const selecaoPadraoIds = obterSelecaoPadraoConciliacao(itensOrdenados, {
    evitarColisaoParentId: evitarColisaoSelecao,
  });

  const resumo = {
    total: itensOrdenados.length,
    baixaTotal: itensOrdenados.filter((i) => i.classificacao === 'BAIXA_TOTAL').length,
    jaLiquidado: itensOrdenados.filter((i) => i.classificacao === 'JA_LIQUIDADO').length,
    conflitoParcela: itensOrdenados.filter((i) => i.classificacao === 'CONFLITO_PARCELA').length,
    semVinculo: itensOrdenados.filter((i) => i.classificacao === 'SEM_VINCULO').length,
    comDivergenciaValor: itensOrdenados.filter(
      (i) => i.classificacao === 'BAIXA_TOTAL' && i.temDivergenciaValor
    ).length,
  };

  return {
    itens: itensOrdenados,
    candidatos,
    selecaoPadraoIds,
    resumo,
  };
}

/**
 * Wrapper de alto nível para conciliar itens extraídos do PDF diretamente contra
 * o modelo `LancamentoVenda[]` do Parcelas Vertex (incluindo vendas espelho).
 */
export function conciliarItensPdfComVendas(
  itensPdf: ItemPdfEntrada[],
  vendas: LancamentoVenda[],
  opcoes?: OpcoesConciliacaoVendas
): ResultadoConciliacaoPdf {
  const candidatos = gerarCandidatosDeVendas(vendas, {
    vendasEspelhoPorOrigemId: opcoes?.vendasEspelhoPorOrigemId,
    obterValorPai: opcoes?.obterValorPai,
  });
  return conciliarItensPdfComCandidatos(itensPdf, candidatos, opcoes);
}

// ──────────────────────────────────────────────────────────────────────────────
// 3. Helpers de UI, Pré-seleção, Validação e Status de Baixa do Relatório
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Retorna os IDs que devem vir pré-marcados ao abrir a prévia:
 * APENAS itens `BAIXA_TOTAL` elegíveis (nunca `JA_LIQUIDADO`, `CONFLITO_PARCELA` ou `SEM_VINCULO`).
 */
export function obterSelecaoPadraoConciliacao(
  resultados: ResultadoItemCruzamento[],
  opcoes?: { evitarColisaoParentId?: boolean; incluirDivergentesValor?: boolean }
): string[] {
  const evitarColisao = opcoes?.evitarColisaoParentId !== false;
  const incluirDivergentes = opcoes?.incluirDivergentesValor !== false;
  const parentIdsUsados = new Set<string>();
  const selecionados: string[] = [];

  for (const r of resultados) {
    if (!r.preSelecionar || !r.parentId) continue;
    if (r.classificacao !== 'BAIXA_TOTAL') continue;
    if (!incluirDivergentes && r.temDivergenciaValor) continue;
    if (evitarColisao && parentIdsUsados.has(r.parentId)) continue;
    parentIdsUsados.add(r.parentId);
    selecionados.push(r.itemId);
  }

  return selecionados;
}

/**
 * Valida se a seleção para confirmação em lote contém 2+ linhas apontando para o MESMO
 * `parentId` no mesmo clique (bloqueando colisão no mesmo `parentId`, enquanto `2/4` e `3/4`
 * — que possuem `parentId` distintos — passam normalmente).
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
        mensagem: `${itemIds.length} linhas selecionadas apontam para a mesma parcela (${parentId}). Selecione apenas uma linha por parcela.`,
      });
    }
  }

  const parentIdsDuplicados = conflitos.map((c) => c.parentId);
  const valido = conflitos.length === 0;
  const mensagemErro = valido
    ? null
    : conflitos.length === 1
      ? conflitos[0].mensagem
      : `Existem ${conflitos.length} parcelas com múltiplas linhas selecionadas no mesmo clique (${parentIdsDuplicados.join(', ')}).`;

  return {
    valido,
    conflitos,
    parentIdsDuplicados,
    mensagemErro,
  };
}

/**
 * Calcula o status consolidado do RELATÓRIO PDF como um todo:
 * - **Baixa Completa (`conciliado`, `processado: true`)**: 100% das parcelas do relatório foram conciliadas e recebidas.
 * - **Baixa Parcial (`parcial`, `processado: false`)**: ao menos 1 parcela do relatório foi recebida, mas ainda restam parcelas em aberto/pendentes.
 * - **Pendente (`pendente`, `processado: false`)**: nenhuma parcela do relatório foi recebida ainda.
 */
export function calcularStatusRelatorioConciliacao(
  itens: ResultadoItemCruzamento[],
  idsConfirmadosAgora?: Iterable<string>
): ResumoStatusBaixaRelatorio {
  const confirmadosSet = new Set<string>(idsConfirmadosAgora || []);
  const totalItens = itens.length;

  let conciliados = 0;
  let prontosParaBaixa = 0;
  let semVinculo = 0;
  let conflitoParcela = 0;

  for (const item of itens) {
    const foiQuitado =
      item.classificacao === 'JA_LIQUIDADO' ||
      (item.classificacao === 'BAIXA_TOTAL' && confirmadosSet.has(item.itemId));

    if (foiQuitado) {
      conciliados += 1;
    } else if (item.classificacao === 'BAIXA_TOTAL') {
      prontosParaBaixa += 1;
    } else if (item.classificacao === 'CONFLITO_PARCELA') {
      conflitoParcela += 1;
    } else if (item.classificacao === 'SEM_VINCULO') {
      semVinculo += 1;
    }
  }

  const emAberto = Math.max(0, totalItens - conciliados);
  const tudoConciliado = totalItens > 0 && conciliados === totalItens;

  const statusConciliacao: ResumoStatusBaixaRelatorio['statusConciliacao'] = tudoConciliado
    ? 'conciliado'
    : conciliados > 0
      ? 'parcial'
      : 'pendente';

  const rotuloStatus: RotuloStatusBaixaRelatorio = tudoConciliado
    ? 'Baixa Completa'
    : conciliados > 0
      ? 'Baixa Parcial'
      : 'Pendente';

  return {
    totalItens,
    conciliados,
    emAberto,
    prontosParaBaixa,
    semVinculo,
    conflitoParcela,
    processado: tudoConciliado,
    statusConciliacao,
    rotuloStatus,
  };
}
