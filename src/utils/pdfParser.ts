import { parseInstallmentInfo } from './installmentParser.ts';

export interface ItemRelatorioPDF {
  id: string;
  numDoc: string;
  repres: string;
  dataRelatorioISO: string; // YYYY-MM-DD
  dataRelatorioBr: string;  // DD/MM/YYYY
  descricao: string;
  tipo: string;
  contrato: string;
  dataVendaISO: string;     // YYYY-MM-DD
  dataVendaBr: string;      // DD/MM/YYYY
  grupo: string;
  cota: string;
  parcela: number;
  valorBase: number;
  valorComissao: number;
  // Campos normalizados para conciliação determinística e tabela filha
  description: string;
  contractRef: string;
  contactName: string;
  installmentCurrent?: number;
  installmentTotal?: number;
  installmentRaw?: string;
  dueDate?: string;         // YYYY-MM-DD
  paymentDate?: string;     // YYYY-MM-DD
  amount: number;           // positivo, arredondado em 2 casas decimais
  isPartialPayment: boolean;
}

export interface DadosRelatorioPDF {
  codigoPN?: string;
  nomePN?: string;
  cnpj?: string;
  numeroDocumento?: string;
  status?: string;
  dataGeracaoISO?: string;
  dataGeracaoBr?: string;
  totalValorBase?: number;
  totalBruto?: number;
  totalLiquido?: number;
  itens: ItemRelatorioPDF[];
  itensDescartados?: number;
  textoBruto: string;
}

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

const PARTIAL_PAYMENT_RE =
  /\b(?:baixa\s+parcial|pagamento\s+parcial|pgto\.?\s+parcial|pagto\.?\s+parcial|parcial|adiantamento|amortiza[cç][aã]o|sinal)\b/i;

const GENERIC_SKIP_LINE_RE =
  /^\s*(?:total|subtotal|resumo|saldo\s+anterior|saldo\s+atual|p[aá]gina\s+\d|relat[oó]rio\s+gerado|cnpj\b|c[óo]digo\s+do\s+pn|nome\s+do\s+pn|n[º°o]\s*documento|status\s*:|descri[cç][aã]o\b.*valor\b)/i;

const DATE_KEYWORD_PREFIX_RE =
  /(?:pago\s+em|vencimento|pagto|pgto|venc|data|dt)\b\.?\s*[:\-]?\s*$/i;

const VENC_KEYWORD_PREFIX_RE = /(?:vencimento|venc)\b\.?\s*[:\-]?\s*$/i;

/** Converte DD/MM/YYYY para YYYY-MM-DD */
export const converterDataBrParaISO = (dataBr: string): string => {
  const m = dataBr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return '';
  const dia = parseInt(m[1], 10);
  const mes = parseInt(m[2], 10);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return '';
  return `${m[3]}-${m[2]}-${m[1]}`;
};

/** Converte YYYY-MM-DD para DD/MM/YYYY */
const converterISOParaDataBr = (dataISO: string): string => {
  const m = dataISO.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
};

/** Normaliza data em DD/MM/YYYY ou YYYY-MM-DD para YYYY-MM-DD */
const normalizarDataParaISO = (valor?: string | null): string => {
  if (!valor) return '';
  const limpo = valor.trim();
  const mIso = limpo.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (mIso) {
    const mes = parseInt(mIso[2], 10);
    const dia = parseInt(mIso[3], 10);
    if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31) return limpo;
    return '';
  }
  return converterDataBrParaISO(limpo);
};

/** Converte string monetária pt-BR (ex: "300.000,00" ou "-291,36") para number */
export const parseMoedaBr = (valorStr: string): number => {
  if (!valorStr) return 0;
  const limpo = valorStr
    .replace(/[R$\s]/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  const num = parseFloat(limpo);
  return isNaN(num) ? 0 : num;
};

/** Converte string monetária pt-BR ou decimal (ex.: "1.234,56" ou "1234.56") para number */
const parseMoedaFlexivel = (valorStr: string): number => {
  if (!valorStr) return NaN;
  const semSimbolo = valorStr.replace(/[R$\s]/g, '');
  if (!semSimbolo) return NaN;

  const temVirgula = semSimbolo.includes(',');
  const temPonto = semSimbolo.includes('.');

  if (temVirgula && temPonto) {
    const ultimaVirgula = semSimbolo.lastIndexOf(',');
    const ultimoPonto = semSimbolo.lastIndexOf('.');
    if (ultimaVirgula > ultimoPonto) {
      return parseFloat(semSimbolo.replace(/\./g, '').replace(',', '.'));
    }
    return parseFloat(semSimbolo.replace(/,/g, ''));
  }
  if (temVirgula) {
    return parseFloat(semSimbolo.replace(',', '.'));
  }
  if (/^-?\d{1,3}(?:\.\d{3})+$/.test(semSimbolo)) {
    return parseFloat(semSimbolo.replace(/\./g, ''));
  }
  return parseFloat(semSimbolo);
};

const detectarPagamentoParcial = (...textos: Array<string | undefined | null>): boolean =>
  textos.some((t) => typeof t === 'string' && PARTIAL_PAYMENT_RE.test(t));

export interface RawItemRelatorioPDF extends Partial<ItemRelatorioPDF> {
  notes?: string | null;
}

export interface ResultadoSanitizacaoPDF {
  itens: ItemRelatorioPDF[];
  descartados: number;
}

/**
 * Valida e sanitiza os itens extraídos do PDF item a item:
 * descarta linhas malformadas ou com valor <= 0 sem derrubar o restante do relatório,
 * e enriquece os campos normalizados de parcela, datas e pagamento parcial.
 */
export function sanitizarItensRelatorioPDF(rawItems: RawItemRelatorioPDF[]): ResultadoSanitizacaoPDF {
  const itens: ItemRelatorioPDF[] = [];
  let descartados = 0;

  if (!Array.isArray(rawItems)) {
    return { itens: [], descartados: 0 };
  }

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') {
      descartados += 1;
      continue;
    }

    const valorBruto =
      typeof raw.amount === 'number' && Number.isFinite(raw.amount)
        ? raw.amount
        : typeof raw.valorComissao === 'number' && Number.isFinite(raw.valorComissao)
          ? raw.valorComissao
          : NaN;

    if (!Number.isFinite(valorBruto)) {
      descartados += 1;
      continue;
    }

    const amount = round2(valorBruto);
    if (amount <= 0) {
      descartados += 1;
      continue;
    }

    const descricao = String(raw.descricao ?? raw.description ?? '').trim();
    const contrato = String(raw.contrato ?? raw.contractRef ?? '').trim();
    const description = String(raw.description ?? descricao).trim();
    const contractRef = String(raw.contractRef ?? contrato).trim();

    if (!description && !contractRef) {
      descartados += 1;
      continue;
    }

    const contactName = String(raw.contactName ?? '').trim();
    const dataRelatorioISO =
      normalizarDataParaISO(raw.dataRelatorioISO) ||
      normalizarDataParaISO(raw.dataRelatorioBr) ||
      '';
    const dataRelatorioBr =
      (raw.dataRelatorioBr && normalizarDataParaISO(raw.dataRelatorioBr) ? raw.dataRelatorioBr.trim() : '') ||
      (dataRelatorioISO ? converterISOParaDataBr(dataRelatorioISO) : '');

    const dataVendaISO =
      normalizarDataParaISO(raw.dataVendaISO) || normalizarDataParaISO(raw.dataVendaBr) || '';
    const dataVendaBr =
      (raw.dataVendaBr && normalizarDataParaISO(raw.dataVendaBr) ? raw.dataVendaBr.trim() : '') ||
      (dataVendaISO ? converterISOParaDataBr(dataVendaISO) : '');

    const dueDate = normalizarDataParaISO(raw.dueDate) || undefined;
    const paymentDate =
      normalizarDataParaISO(raw.paymentDate) || dataRelatorioISO || undefined;

    const parcelaColuna =
      typeof raw.installmentCurrent === 'number' && Number.isInteger(raw.installmentCurrent) && raw.installmentCurrent > 0
        ? raw.installmentCurrent
        : typeof raw.parcela === 'number' && Number.isInteger(raw.parcela) && raw.parcela > 0
          ? raw.parcela
          : undefined;

    const installmentInfo = parseInstallmentInfo({
      installmentCurrent: parcelaColuna,
      installmentTotal: raw.installmentTotal,
      installmentRaw: raw.installmentRaw,
      description: description || descricao,
      notes: raw.notes ?? contractRef,
    });

    const parcelaFinal = installmentInfo?.current ?? (typeof raw.parcela === 'number' && raw.parcela > 0 ? raw.parcela : 0);
    const valorBaseRaw =
      typeof raw.valorBase === 'number' && Number.isFinite(raw.valorBase) && raw.valorBase >= 0
        ? round2(raw.valorBase)
        : amount;

    const isPartialPayment =
      typeof raw.isPartialPayment === 'boolean'
        ? raw.isPartialPayment
        : detectarPagamentoParcial(description, raw.notes, raw.installmentRaw);

    const safeContratoId = (contractRef || description)
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .slice(0, 32);

    const index = itens.length + 1;

    itens.push({
      id: raw.id && String(raw.id).trim() ? String(raw.id).trim() : `pdf_item_${index}_${safeContratoId}_${parcelaFinal}`,
      numDoc: String(raw.numDoc ?? '').trim(),
      repres: String(raw.repres ?? '').trim(),
      dataRelatorioISO,
      dataRelatorioBr,
      descricao: descricao || description,
      tipo: String(raw.tipo ?? '').trim(),
      contrato: contrato || contractRef,
      dataVendaISO,
      dataVendaBr,
      grupo: String(raw.grupo ?? '').trim(),
      cota: String(raw.cota ?? '').trim(),
      parcela: parcelaFinal,
      valorBase: valorBaseRaw,
      valorComissao: amount,
      description: description || descricao,
      contractRef: contractRef || contrato,
      contactName,
      installmentCurrent: installmentInfo?.current,
      installmentTotal: installmentInfo?.total,
      installmentRaw: installmentInfo?.raw ?? (raw.installmentRaw ? String(raw.installmentRaw).trim() : undefined),
      dueDate,
      paymentDate,
      amount,
      isPartialPayment,
    });
  }

  return { itens, descartados };
}

/**
 * Carrega o PDF.js dinamicamente via CDN caso ainda não esteja disponível em window.pdfjsLib
 */
async function obterPdfJsLib(): Promise<any | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const win = window as any;
  if (win.pdfjsLib) return win.pdfjsLib;

  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    script.async = true;
    script.onload = () => {
      if (win.pdfjsLib) {
        win.pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        resolve(win.pdfjsLib);
      } else {
        resolve(null);
      }
    };
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
}

/**
 * Extrai o texto do PDF preservando a estrutura de linhas (agrupando itens pela coordenada Y)
 * e unindo fragmentos adjacentes (ex: kerning de "1000452" + "111" ou "03/" + "11/2026") usando PDF.js
 */
async function extrairTextoComPdfJs(buffer: ArrayBuffer): Promise<string | null> {
  try {
    const pdfjsLib = await obterPdfJsLib();
    if (!pdfjsLib) return null;

    const loadingTask = pdfjsLib.getDocument({ data: buffer.slice(0) });
    const pdf = await loadingTask.promise;
    const paginasTexto: string[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();

      interface PosItem {
        str: string;
        x: number;
        y: number;
        width: number;
      }

      const items: PosItem[] = [];
      for (const item of textContent.items) {
        if ('str' in item && item.str.trim().length > 0) {
          const tx = item.transform;
          items.push({
            str: item.str,
            x: tx ? tx[4] : 0,
            y: tx ? tx[5] : 0,
            width: typeof item.width === 'number' ? item.width : item.str.length * 4.2,
          });
        }
      }

      // Agrupa itens que estão na mesma linha horizontal (tolerância de Y = 3.5 unidades)
      const linhasAgrupadas: { y: number; items: PosItem[] }[] = [];
      const toleranciaY = 3.5;

      for (const it of items) {
        let linhaExistente = linhasAgrupadas.find((l) => Math.abs(l.y - it.y) <= toleranciaY);
        if (!linhaExistente) {
          linhaExistente = { y: it.y, items: [] };
          linhasAgrupadas.push(linhaExistente);
        }
        linhaExistente.items.push(it);
      }

      // Ordena de cima para baixo (Y decrescente no sistema de coordenadas do PDF)
      linhasAgrupadas.sort((a, b) => b.y - a.y);

      const linhasPagina = linhasAgrupadas.map((linha) => {
        // Ordena da esquerda para a direita (X crescente)
        linha.items.sort((a, b) => a.x - b.x);
        if (linha.items.length === 0) return '';

        let resultado = linha.items[0].str.trim();
        for (let idx = 1; idx < linha.items.length; idx++) {
          const ant = linha.items[idx - 1];
          const atual = linha.items[idx];
          const txtAnt = ant.str.trim();
          const txtAtual = atual.str.trim();
          const fimAnt = ant.x + (ant.width || 0);
          const gap = atual.x - fimAnt;

          // Se os fragmentos estão colados (kerning Crystal Reports, ex: "1000452" + "111" ou "03/" + "11/2026")
          const colados =
            gap <= 2.5 ||
            txtAnt.endsWith('/') ||
            txtAtual.startsWith('/') ||
            txtAtual === ':';

          resultado += (colados ? '' : ' ') + txtAtual;
        }
        return resultado;
      });

      paginasTexto.push(linhasPagina.join('\n'));
    }

    return paginasTexto.join('\n');
  } catch (err) {
    console.warn('Falha ao extrair texto via PDF.js, tentando extrator nativo CMap:', err);
    return null;
  }
}

/**
 * Descomprime bytes FlateDecode usando DecompressionStream nativo do navegador
 */
async function descomprimirFlate(dados: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  for (const formato of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(formato);
      const writer = ds.writable.getWriter();
      writer.write(new Uint8Array(dados));
      writer.close();
      const resp = new Response(ds.readable);
      const ab = await resp.arrayBuffer();
      return new Uint8Array(ab);
    } catch {
      // Tenta o próximo formato
    }
  }
  return null;
}

function decodificarLiteralPdf(raw: string): string {
  return raw
    .replace(/\\(\d{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)))
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

/**
 * Extrator nativo completo com suporte a tabelas ToUnicode CMap (Crystal Reports / SAP B1 / Administradoras)
 * e posicionamento de matriz de texto (Tm / Td / Tj / TJ). Funciona 100% offline no navegador.
 */
async function extrairTextoNativoFallback(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const latin1 = new TextDecoder('latin1').decode(bytes);

  // 1. Descomprime todos os objetos stream do PDF
  const streamsPorObj: Record<string, string> = {};
  const regexObjStream =
    /(\d+)\s+0\s+obj\s*<<(?:(?!endobj)[\s\S])*?>>\s*stream\r?\n([\s\S]*?)\r?\n?endstream/g;
  let matchObj: RegExpExecArray | null;

  while ((matchObj = regexObjStream.exec(latin1)) !== null) {
    const objId = matchObj[1];
    const conteudoRaw = matchObj[2];
    const streamBytes = new Uint8Array(conteudoRaw.length);
    for (let i = 0; i < conteudoRaw.length; i++) {
      streamBytes[i] = conteudoRaw.charCodeAt(i) & 0xff;
    }
    const descomprimido = await descomprimirFlate(streamBytes);
    streamsPorObj[objId] = descomprimido
      ? new TextDecoder('latin1').decode(descomprimido)
      : conteudoRaw;
  }

  // 2. Mapeia fontes (/9, /d, /e, /l, etc.) para suas tabelas ToUnicode CMap
  const fontObjParaToUnicodeObj: Record<string, string> = {};
  const reFontObj =
    /(\d+)\s+0\s+obj\s*<<(?:(?!endobj)[\s\S])*?\/ToUnicode\s+(\d+)\s+0\s+R(?:(?!endobj)[\s\S])*?>>/g;
  let mFont: RegExpExecArray | null;
  while ((mFont = reFontObj.exec(latin1)) !== null) {
    fontObjParaToUnicodeObj[mFont[1]] = mFont[2];
  }

  const fontNameParaUniObj: Record<string, string> = {};
  const reFontRes = /\/Font\s*<<([\s\S]*?)>>/g;
  let mRes: RegExpExecArray | null;
  while ((mRes = reFontRes.exec(latin1)) !== null) {
    const interno = mRes[1];
    const r2 = /(\/[0-9a-zA-Z_]+)\s+(\d+)\s+0\s+R/g;
    let m2: RegExpExecArray | null;
    while ((m2 = r2.exec(interno)) !== null) {
      const fName = m2[1];
      const fObj = m2[2];
      if (fontObjParaToUnicodeObj[fObj]) {
        fontNameParaUniObj[fName] = fontObjParaToUnicodeObj[fObj];
      }
    }
  }

  const cmaps: Record<string, Record<number, string>> = {};
  for (const [fName, uniObjId] of Object.entries(fontNameParaUniObj)) {
    const cmapText = streamsPorObj[uniObjId] || '';
    const map: Record<number, string> = {};

    const bfrangeBlocks = cmapText.match(/beginbfrange[\s\S]*?endbfrange/g) || [];
    for (const blk of bfrangeBlocks) {
      const rRange = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
      let cm: RegExpExecArray | null;
      while ((cm = rRange.exec(blk)) !== null) {
        const start = parseInt(cm[1], 16);
        const end = parseInt(cm[2], 16);
        const uni = parseInt(cm[3], 16);
        for (let c = start; c <= end; c++) {
          map[c] = String.fromCodePoint(uni + (c - start));
        }
      }
    }

    const bfcharBlocks = cmapText.match(/beginbfchar[\s\S]*?endbfchar/g) || [];
    for (const blk of bfcharBlocks) {
      const rChar = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
      let cm: RegExpExecArray | null;
      while ((cm = rChar.exec(blk)) !== null) {
        map[parseInt(cm[1], 16)] = String.fromCodePoint(parseInt(cm[2], 16));
      }
    }

    cmaps[fName] = map;
  }

  // 3. Percorre os content streams que possuem blocos BT ... ET e reconstrói as linhas por coordenada (X, Y)
  interface ItemPosicionado {
    x: number;
    y: number;
    text: string;
  }
  const itemsPosicionados: ItemPosicionado[] = [];

  for (const conteudo of Object.values(streamsPorObj)) {
    if (!conteudo.includes('BT') || conteudo.includes('begincmap')) continue;

    let curFont = '/d';
    let x = 0;
    let y = 0;
    let moveuDesdeUltimoTexto = true;

    const linhasStream = conteudo.split(/\r?\n/);
    for (const l of linhasStream) {
      const fm = l.match(/(\/[0-9a-zA-Z_]+)\s+[\d.]+\s+Tf/);
      if (fm) curFont = fm[1];

      const tm = l.match(/1\s+0\s+0\s+1\s+([-\d.]+)\s+([-\d.]+)\s+Tm/);
      if (tm) {
        x = parseFloat(tm[1]);
        y = parseFloat(tm[2]);
        moveuDesdeUltimoTexto = true;
      }

      const td = l.match(/([-\d.]+)\s+([-\d.]+)\s+T[dD]/);
      if (td) {
        x += parseFloat(td[1]);
        y += parseFloat(td[2]);
        moveuDesdeUltimoTexto = true;
      }

      if (l.includes('Tj') || l.includes('TJ')) {
        const partes: string[] = [];
        const rStr = /\((?:\\.|[^\\()])*\)/g;
        let sm: RegExpExecArray | null;
        while ((sm = rStr.exec(l)) !== null) {
          const raw = decodificarLiteralPdf(sm[0].slice(1, -1));
          const traduzido = Array.from(raw)
            .map((ch) => cmaps[curFont]?.[ch.charCodeAt(0)] ?? ch)
            .join('');
          partes.push(traduzido);
        }
        const textoOp = partes.join('');
        if (
          !moveuDesdeUltimoTexto &&
          itemsPosicionados.length > 0 &&
          Math.abs(itemsPosicionados[itemsPosicionados.length - 1].y - y) < 0.5
        ) {
          // Mesmo ponto sem Td/Tm intermediário (ex: kerning "1000452" + "111" ou "03/" + "11/2026")
          itemsPosicionados[itemsPosicionados.length - 1].text += textoOp;
        } else {
          itemsPosicionados.push({ x, y, text: textoOp });
        }
        moveuDesdeUltimoTexto = false;
      }
    }
  }

  if (itemsPosicionados.length > 0) {
    const linhasAgrupadas: { y: number; items: ItemPosicionado[] }[] = [];
    for (const it of itemsPosicionados) {
      let linha = linhasAgrupadas.find((r) => Math.abs(r.y - it.y) <= 3.5);
      if (!linha) {
        linha = { y: it.y, items: [] };
        linhasAgrupadas.push(linha);
      }
      linha.items.push(it);
    }
    linhasAgrupadas.sort((a, b) => b.y - a.y);
    return linhasAgrupadas
      .map((r) => {
        r.items.sort((a, b) => a.x - b.x);
        return r.items.map((i) => i.text.trim()).join(' ');
      })
      .join('\n');
  }

  return '';
}

/**
 * Extrai itens de relatórios financeiros/tabulares genéricos quando o layout não segue
 * o padrão Âncora (ex.: linhas contendo "Contrato X (2/4)", cliente, data e valor R$).
 */
function extrairItensGenericos(
  textoNormalizado: string,
  meta: { numDoc: string; dataGeracaoBr: string; nomePN: string }
): RawItemRelatorioPDF[] {
  const linhas = textoNormalizado.split(/\n+/);
  const rawItens: RawItemRelatorioPDF[] = [];

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i].trim();
    if (!linha || linha.length < 6) continue;
    if (GENERIC_SKIP_LINE_RE.test(linha)) continue;

    // Identifica valor monetário (com R$, sinal opcional, pt-BR ou decimal)
    // Preferimos o último valor monetário da linha (padrão em relatórios financeiros tabulares)
    const reValor =
      /(?:R\$\s*)?(-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}|-?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2})(?=\s*(?:\||;|$|\)|-))/g;
    const valoresEncontrados: Array<{ match: string; num: number; index: number; end: number }> = [];
    let mv: RegExpExecArray | null;
    while ((mv = reValor.exec(linha)) !== null) {
      const full = mv[0];
      const num = parseMoedaFlexivel(mv[1]);
      if (Number.isFinite(num)) {
        valoresEncontrados.push({
          match: full,
          num,
          index: mv.index,
          end: mv.index + full.length,
        });
      }
    }

    if (valoresEncontrados.length === 0) continue;
    const valorSelecionado = valoresEncontrados[valoresEncontrados.length - 1];

    // Se há colunas delimitadas por "|" ou ";", extrai campos com maior precisão
    const partesColuna = linha.includes('|')
      ? linha.split('|').map((p) => p.trim()).filter(Boolean)
      : linha.includes(';')
        ? linha.split(';').map((p) => p.trim()).filter(Boolean)
        : null;

    // Extrai todas as datas completas (DD/MM/YYYY ou YYYY-MM-DD) preservando contexto de vencimento/pagamento
    const reData = /(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})/g;
    let md: RegExpExecArray | null;
    let dueDate: string | undefined;
    let paymentDate: string | undefined;
    let dataBrPrincipal = '';
    const datasSemKeyword: string[] = [];

    while ((md = reData.exec(linha)) !== null) {
      const iso = normalizarDataParaISO(md[1]);
      if (!iso) continue;
      const before = linha.slice(Math.max(0, md.index - 20), md.index);
      if (VENC_KEYWORD_PREFIX_RE.test(before)) {
        dueDate = dueDate ?? iso;
      } else if (DATE_KEYWORD_PREFIX_RE.test(before)) {
        paymentDate = paymentDate ?? iso;
        if (!dataBrPrincipal) dataBrPrincipal = converterISOParaDataBr(iso);
      } else {
        datasSemKeyword.push(iso);
      }
    }

    if (datasSemKeyword.length === 1 && !paymentDate) {
      paymentDate = datasSemKeyword[0];
      dataBrPrincipal = converterISOParaDataBr(paymentDate);
    } else if (datasSemKeyword.length >= 2) {
      if (!dueDate && !paymentDate) {
        dueDate = datasSemKeyword[0];
        paymentDate = datasSemKeyword[datasSemKeyword.length - 1];
        dataBrPrincipal = converterISOParaDataBr(paymentDate);
      } else if (!paymentDate) {
        paymentDate = datasSemKeyword[datasSemKeyword.length - 1];
        dataBrPrincipal = converterISOParaDataBr(paymentDate);
      } else if (!dueDate) {
        dueDate = datasSemKeyword[0];
      }
    }

    let description = '';
    let contactName = meta.nomePN;

    if (partesColuna && partesColuna.length >= 2) {
      const colunasTexto = partesColuna.filter((col) => {
        const ehSoValor = /^(?:R\$\s*)?-?[\d.,]+$/.test(col);
        const ehSoData =
          /^(?:(?:pago\s+em|vencimento|pagto|pgto|venc|data|dt)\b\.?\s*[:\-]?\s*)?(?:\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})$/i.test(
            col
          );
        return !ehSoValor && !ehSoData;
      });
      if (colunasTexto.length > 0) {
        description = colunasTexto[0];
        if (colunasTexto.length >= 2) {
          contactName = colunasTexto[1];
        }
      }
    } else {
      // Linha livre: remove o trecho do valor monetário, "R$" e datas completas para obter a descrição
      description = linha
        .replace(valorSelecionado.match, ' ')
        .replace(/R\$\s*/gi, ' ')
        .replace(
          /(?:(?:pago\s+em|vencimento|pagto|pgto|venc|data|dt)\b\.?\s*[:\-]?\s*)?(?:\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})/gi,
          ' '
        )
        .replace(/^\s*[-–—|;,:]+\s*|\s*[-–—|;,:]+\s*$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    // Linha precisa ter alguma descrição significativa (não só números ou pontuação)
    if (!description || !/[A-Za-zÀ-ÿ]/.test(description)) continue;

    // Se a linha contém valor <= 0, mantemos no array bruto para que sanitizarItensRelatorioPDF contabilize como descartado
    const inst = parseInstallmentInfo({ description, notes: linha });
    const dataRelBr = dataBrPrincipal || meta.dataGeracaoBr;
    const dataRelISO = paymentDate || normalizarDataParaISO(dataRelBr);

    const matchContratoNum = linha.match(/\b(\d{6,14})\b/);
    const contractRef = matchContratoNum ? matchContratoNum[1] : description;

    rawItens.push({
      id: `pdf_gen_${i + 1}_${rawItens.length + 1}`,
      numDoc: meta.numDoc,
      repres: '',
      dataRelatorioBr: dataRelBr,
      dataRelatorioISO: dataRelISO,
      descricao: description,
      description,
      tipo: 'I',
      contrato: contractRef,
      contractRef,
      contactName,
      dataVendaBr: dueDate ? converterISOParaDataBr(dueDate) : dataRelBr,
      dataVendaISO: dueDate || dataRelISO,
      grupo: '',
      cota: '',
      parcela: inst?.current ?? 0,
      installmentCurrent: inst?.current,
      installmentTotal: inst?.total,
      installmentRaw: inst?.raw,
      dueDate,
      paymentDate: paymentDate || (dataRelISO || undefined),
      valorBase: valorSelecionado.num > 0 ? round2(valorSelecionado.num) : 0,
      valorComissao: round2(valorSelecionado.num),
      amount: round2(valorSelecionado.num),
      isPartialPayment: detectarPagamentoParcial(linha),
      notes: linha,
    });
  }

  return rawItens;
}

/**
 * Faz o parse do texto extraído do PDF de Relatório de Comissão (padrão Âncora / Administradoras)
 * e também suporta relatórios financeiros/tabulares genéricos com sanitização item a item.
 */
export function analisarTextoRelatorioPDF(texto: string): DadosRelatorioPDF {
  // Normaliza quebras de linha, datas partidas por kerning ("06/ 11 /2026" -> "06/11/2026") e espaços antes de ":"
  const textoNormalizado = texto
    .replace(/\r/g, '\n')
    .replace(/(\d{2})\s*\/\s*(\d{2})\s*\/\s*(\d{4})/g, '$1/$2/$3')
    .replace(/\s+:/g, ':');

  // Metadados do cabeçalho
  const matchCodPN = textoNormalizado.match(/C[óo]digo\s+do\s+PN:\s*([A-Z0-9_-]+)/i);
  const matchNomePN = textoNormalizado.match(/Nome\s+do\s+PN:\s*([^\n]+?)(?:\s+Status:|\s+N[º°o]\s*documento:|\n|$)/i);
  const matchCnpj = textoNormalizado.match(/CNPJ:\s*(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/i);
  const matchNumDocHeader = textoNormalizado.match(/N[º°o]\s*documento:\s*(\d+)/i);
  const matchStatus = textoNormalizado.match(/Status:\s*([A-Za-zÀ-ÿ]+)/i);
  const matchDataGeracao = textoNormalizado.match(/Relat[óo]rio\s+gerado\s+em\s+(\d{2}\/\d{2}\/\d{4})/i);
  const matchTotalLiquido = textoNormalizado.match(/TOTAL\s+L[ÍI]QUIDO:?\s*R?\$?\s*([\d.]+,\d{2})/i);
  const matchTotalBruto = textoNormalizado.match(/TOTAL\s+BRUTO:?\s*R?\$?\s*([\d.]+,\d{2})/i);

  const nomePN = matchNomePN?.[1]?.trim() || '';
  const numDocHeader = matchNumDocHeader?.[1]?.trim() || '';
  const dataGeracaoHeaderBr = matchDataGeracao?.[1]?.trim() || '';

  const rawItens: RawItemRelatorioPDF[] = [];
  // Evita apenas duplicação de match regex no mesmo deslocamento de texto (NUNCA mescla linhas distintas)
  const offsetsVistos = new Set<number>();

  // 1. Regex completa da linha padrão do relatório de comissão:
  // Nº doc | Repres | Data | Descrição | Tipo | Contrato (permite espaço de kerning ex: "1000452 111") | Venda | Grupo | Cota | Parcela | Valor Base | Valor
  const regexLinhaCompleta =
    /(\d{3,10})\s+(\d{3,10})\s+(\d{2}\/\d{2}\/\d{4})\s+(.+?)\s+([A-Z])\s+(\d[\d\s]{4,16}\d)\s+(\d{2}\/\d{2}\/\d{4})\s+(\d{2,6})\s+(\d{1,6})\s+(\d{1,3})\s+([\d.]+,\d{2})\s+(-?[\d.]+,\d{2})/g;

  let m: RegExpExecArray | null;
  while ((m = regexLinhaCompleta.exec(textoNormalizado)) !== null) {
    if (offsetsVistos.has(m.index)) continue;
    offsetsVistos.add(m.index);

    const numDoc = m[1].trim();
    const repres = m[2].trim();
    const dataRelBr = m[3].trim();
    const dataRelISO = converterDataBrParaISO(dataRelBr);
    const descricao = m[4].trim();
    const tipo = m[5].trim();
    const contrato = m[6].replace(/\s+/g, '');
    const dataVendaBr = m[7].trim();
    const dataVendaISO = converterDataBrParaISO(dataVendaBr);
    const grupo = m[8].trim();
    const cota = m[9].trim();
    const parcela = parseInt(m[10].trim(), 10);
    const valorBase = parseMoedaBr(m[11]);
    const valorComissao = parseMoedaBr(m[12]);

    const inst = parseInstallmentInfo({
      installmentCurrent: parcela,
      description: descricao,
      notes: m[0],
    });

    rawItens.push({
      id: `pdf_item_${rawItens.length + 1}_${contrato}_${parcela}`,
      numDoc,
      repres,
      dataRelatorioBr: dataRelBr,
      dataRelatorioISO: dataRelISO,
      descricao,
      description: descricao,
      tipo,
      contrato,
      contractRef: contrato,
      contactName: nomePN,
      dataVendaBr,
      dataVendaISO,
      grupo,
      cota,
      parcela: inst?.current ?? parcela,
      installmentCurrent: inst?.current,
      installmentTotal: inst?.total,
      installmentRaw: inst?.raw,
      paymentDate: dataRelISO || undefined,
      valorBase,
      valorComissao,
      amount: round2(valorComissao),
      isPartialPayment: detectarPagamentoParcial(descricao, m[0]),
      notes: m[0],
    });
  }

  // 2. Fallback Âncora: caso o PDF tenha quebrado a parte inicial da linha ou não tenha coluna "Tipo" de 1 letra
  if (rawItens.length === 0) {
    const regexFallback =
      /(?:(\d{3,10})\s+(?:\d{3,10}\s+)?(\d{2}\/\d{2}\/\d{4})\s+[^\d\n]+?\s+)?(\d[\d\s]{5,16}\d)\s+(\d{2}\/\d{2}\/\d{4})\s+(\d{2,6})\s+(\d{1,6})\s+(\d{1,3})\s+([\d.]+,\d{2})\s+(-?[\d.]+,\d{2})/g;

    while ((m = regexFallback.exec(textoNormalizado)) !== null) {
      if (offsetsVistos.has(m.index)) continue;
      offsetsVistos.add(m.index);

      const numDoc = (m[1] || numDocHeader).trim();
      const dataRelBr = (m[2] || dataGeracaoHeaderBr).trim();
      const dataRelISO = converterDataBrParaISO(dataRelBr);
      const contrato = m[3].replace(/\s+/g, '');
      const dataVendaBr = m[4].trim();
      const dataVendaISO = converterDataBrParaISO(dataVendaBr);
      const grupo = m[5].trim();
      const cota = m[6].trim();
      const parcela = parseInt(m[7].trim(), 10);
      const valorBase = parseMoedaBr(m[8]);
      const valorComissao = parseMoedaBr(m[9]);

      const descricao = 'COMISSÃO S/ VENDAS';
      const inst = parseInstallmentInfo({
        installmentCurrent: parcela,
        description: descricao,
        notes: m[0],
      });

      rawItens.push({
        id: `pdf_item_${rawItens.length + 1}_${contrato}_${parcela}`,
        numDoc,
        repres: '',
        dataRelatorioBr: dataRelBr,
        dataRelatorioISO: dataRelISO,
        descricao,
        description: descricao,
        tipo: 'I',
        contrato,
        contractRef: contrato,
        contactName: nomePN,
        dataVendaBr,
        dataVendaISO,
        grupo,
        cota,
        parcela: inst?.current ?? parcela,
        installmentCurrent: inst?.current,
        installmentTotal: inst?.total,
        installmentRaw: inst?.raw,
        paymentDate: dataRelISO || undefined,
        valorBase,
        valorComissao,
        amount: round2(valorComissao),
        isPartialPayment: detectarPagamentoParcial(m[0]),
        notes: m[0],
      });
    }
  }

  // 3. Fallback genérico: relatórios financeiros/tabulares descritivos (ex.: "Contrato X (2/4) | Cliente | Data | R$ 600,00")
  if (rawItens.length === 0) {
    rawItens.push(
      ...extrairItensGenericos(textoNormalizado, {
        numDoc: numDocHeader,
        dataGeracaoBr: dataGeracaoHeaderBr,
        nomePN,
      })
    );
  }

  const { itens, descartados } = sanitizarItensRelatorioPDF(rawItens);

  const somaBase = round2(itens.reduce((acc, item) => acc + item.valorBase, 0));
  const somaComissao = round2(itens.reduce((acc, item) => acc + item.valorComissao, 0));

  const numDocInferido = numDocHeader || itens[0]?.numDoc || '';
  const dataGeracaoBr = dataGeracaoHeaderBr || itens[0]?.dataRelatorioBr || '';

  return {
    codigoPN: matchCodPN?.[1]?.trim(),
    nomePN: nomePN || undefined,
    cnpj: matchCnpj?.[1]?.trim(),
    numeroDocumento: numDocInferido,
    status: matchStatus?.[1]?.trim(),
    dataGeracaoBr,
    dataGeracaoISO: converterDataBrParaISO(dataGeracaoBr),
    totalValorBase: somaBase,
    totalBruto: matchTotalBruto ? parseMoedaBr(matchTotalBruto[1]) : somaComissao,
    totalLiquido: matchTotalLiquido ? parseMoedaBr(matchTotalLiquido[1]) : somaComissao,
    itens,
    itensDescartados: descartados,
    textoBruto: textoNormalizado,
  };
}

/**
 * Lê um arquivo PDF (File) e retorna os dados estruturados do Relatório de Comissão.
 * Executa tanto o extrator nativo CMap quanto o PDF.js e escolhe o que extrair mais itens com precisão.
 */
export async function extrairDadosRelatorioPDF(arquivo: File): Promise<DadosRelatorioPDF> {
  const buffer = await arquivo.arrayBuffer();

  const textoNativo = await extrairTextoNativoFallback(buffer);
  const resultadoNativo = textoNativo ? analisarTextoRelatorioPDF(textoNativo) : null;

  // Se o extrator nativo CMap já extraiu os itens e bateu com o total líquido do relatório, retorna imediatamente
  if (
    resultadoNativo &&
    resultadoNativo.itens.length > 0 &&
    resultadoNativo.totalLiquido &&
    Math.abs(
      resultadoNativo.itens.reduce((s, i) => s + i.valorComissao, 0) - resultadoNativo.totalLiquido
    ) < 0.05
  ) {
    return resultadoNativo;
  }

  const textoPdfJs = await extrairTextoComPdfJs(buffer);
  const resultadoPdfJs = textoPdfJs ? analisarTextoRelatorioPDF(textoPdfJs) : null;

  if (resultadoPdfJs && resultadoNativo) {
    return resultadoPdfJs.itens.length >= resultadoNativo.itens.length
      ? resultadoPdfJs
      : resultadoNativo;
  }

  return resultadoPdfJs || resultadoNativo || analisarTextoRelatorioPDF('');
}
