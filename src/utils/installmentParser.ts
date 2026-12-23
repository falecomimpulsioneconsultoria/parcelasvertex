export interface InstallmentInfo {
  current: number;
  total?: number;
  raw: string;
  source: 'numeric' | 'text';
}

export interface ParseInstallmentInput {
  installmentCurrent?: number | string | null;
  installmentTotal?: number | string | null;
  installmentRaw?: string | null;
  description?: string | null;
  notes?: string | null;
}

const MIN_TOTAL_INSTALLMENTS = 2;
const MAX_TOTAL_INSTALLMENTS = 360;

const DATE_KEYWORD_PATTERN =
  '(?:pago\\s+em|vencimento|compet[eê]ncia|pagto|pgto|venc|data|dt|ref|em)';

const SHORT_DATE_AFTER_KEYWORD_RE = new RegExp(
  `(?<![A-Za-z0-9À-ÿ])${DATE_KEYWORD_PATTERN}(?:\\.\\s*|\\b\\.?\\s*)[:\\-]?\\s*\\d{1,2}\\s*\\/\\s*\\d{1,2}(?!\\s*\\/\\s*\\d)`,
  'gi'
);

const FULL_ISO_DATE_RE = /\b\d{4}-\d{2}-\d{2}\b/g;
const FULL_BR_DATE_RE = /\b\d{1,2}\s*\/\s*\d{1,2}\s*\/\s*\d{2,4}\b/g;
const FULL_DASH_OR_DOT_DATE_RE = /\b\d{1,2}[-.]\d{1,2}[-.]\d{2,4}\b/g;

/** Rejeita códigos/prefixos com hífen após P isolado (ex.: P-100-200, P-02/04, P-2-4). */
const HYPHENATED_P_CODE_RE = /(?<![A-Za-z0-9À-ÿ])P\s*-\s*\d+(?:\s*[\/\-]\s*\d+)*/gi;

const DATE_KEYWORD_BEFORE_RE = new RegExp(
  `(?<![A-Za-z0-9À-ÿ])${DATE_KEYWORD_PATTERN}(?:\\.?\\s*[:\\-]?\\s*)$`,
  'i'
);

/**
 * Converte número ou string estritamente inteira em inteiro positivo.
 */
function toInteger(value?: number | string | null): number | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = parseInt(trimmed, 10);
    return Number.isInteger(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Valida se o par (parcela atual, total) respeita as regras determinísticas:
 * 1 <= current <= total e 2 <= total <= 360.
 */
export function isValidInstallmentPair(current: number, total: number): boolean {
  return (
    Number.isInteger(current) &&
    Number.isInteger(total) &&
    current >= 1 &&
    current <= total &&
    total >= MIN_TOTAL_INSTALLMENTS &&
    total <= MAX_TOTAL_INSTALLMENTS
  );
}

/**
 * Remove datas completas, datas curtas precedidas por palavras-chave de data e
 * códigos com hífen após "P" isolado antes da busca por frações de parcela.
 */
function stripDateTokensAndNoise(text: string): string {
  return text
    .replace(FULL_ISO_DATE_RE, ' ')
    .replace(FULL_BR_DATE_RE, ' ')
    .replace(FULL_DASH_OR_DOT_DATE_RE, ' ')
    .replace(SHORT_DATE_AFTER_KEYWORD_RE, ' ')
    .replace(HYPHENATED_P_CODE_RE, ' ');
}

/**
 * Extrai estritamente parcela no formato X/Y (1 <= atual <= total, 2 <= total <= 360)
 * a partir de texto livre, ignorando datas e códigos como P-100-200.
 */
export function parseInstallmentFromText(text?: string | null): InstallmentInfo | null {
  if (!text || typeof text !== 'string') return null;
  const cleaned = stripDateTokensAndNoise(text);
  if (!cleaned.trim()) return null;

  const patterns: RegExp[] = [
    // "Parc. 2 de 4", "Parc 2/4", "Parcela 3/4", "Parcela 3 de 4"
    /(?<![A-Za-z0-9À-ÿ])(?:parcela|parc\.?)\s*(\d{1,3})\s*(?:\/|\bde\b)\s*(\d{1,3})(?![0-9\/])/gi,
    // "P3/4", "P03/04", "P 3/4" (sem hífen após P)
    /(?<![A-Za-z0-9À-ÿ])P\s*(\d{1,3})\s*\/\s*(\d{1,3})(?![0-9\/\-])/gi,
    // "(2/4)", "(02/04)"
    /\(\s*(\d{1,3})\s*\/\s*(\d{1,3})\s*\)/g,
    // "2/4", "02/04"
    /(?<![A-Za-z0-9À-ÿ\/\-])(\d{1,3})\s*\/\s*(\d{1,3})(?![A-Za-z0-9À-ÿ\/\-])/g,
  ];

  for (const re of patterns) {
    re.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(cleaned)) !== null) {
      const current = parseInt(match[1], 10);
      const total = parseInt(match[2], 10);
      if (isValidInstallmentPair(current, total)) {
        return {
          current,
          total,
          raw: match[0].trim(),
          source: 'text',
        };
      }
    }
  }

  return null;
}

/**
 * Análise determinística de parcela priorizando colunas numéricas validadas
 * e recorrendo ao texto (installmentRaw, description, notes) nessa ordem.
 *
 * - Quando `installmentCurrent` e `installmentTotal` são fornecidos e válidos
 *   (`1 <= current <= total`, `2 <= total <= 360`), retorna com `source: 'numeric'`.
 * - Quando apenas `installmentCurrent` (`1 <= current <= 360`) vem de coluna numérica
 *   dedicada sem total, procura um par `X/Y` compatível no texto para completar `total`;
 *   se não encontrar, retorna `{ current, total: undefined, raw: 'Parcela N', source: 'numeric' }`.
 * - Sem coluna numérica válida, extrai estritamente via `parseInstallmentFromText`
 *   exigindo `1 <= current <= total` e `2 <= total <= 360`.
 */
export function parseInstallmentInfo(input: ParseInstallmentInput): InstallmentInfo | null {
  const numCurrent = toInteger(input.installmentCurrent);
  const numTotal = toInteger(input.installmentTotal);
  const textCandidates = [input.installmentRaw, input.description, input.notes];

  if (numCurrent !== null && numTotal !== null) {
    if (isValidInstallmentPair(numCurrent, numTotal)) {
      return {
        current: numCurrent,
        total: numTotal,
        raw: `${numCurrent}/${numTotal}`,
        source: 'numeric',
      };
    }
  }

  if (numCurrent !== null && numCurrent >= 1 && numCurrent <= MAX_TOTAL_INSTALLMENTS && numTotal === null) {
    for (const candidate of textCandidates) {
      const fromText = parseInstallmentFromText(candidate);
      if (fromText && fromText.current === numCurrent && fromText.total !== undefined) {
        return {
          current: numCurrent,
          total: fromText.total,
          raw: fromText.raw,
          source: 'numeric',
        };
      }
    }

    return {
      current: numCurrent,
      total: undefined,
      raw: `Parcela ${numCurrent}`,
      source: 'numeric',
    };
  }

  for (const candidate of textCandidates) {
    const fromText = parseInstallmentFromText(candidate);
    if (fromText) {
      return fromText;
    }
  }

  return null;
}

/**
 * Normaliza o nome base de um contrato/descrição removendo acentos, caixa alta,
 * marcadores de parcela, pontuação excessiva e espaços redundantes.
 * Ex.: "Contrato X (2/4)" e "Contrato X (3/4)" -> "contrato x".
 */
export function normalizeContractBaseName(text?: string | null): string {
  if (!text || typeof text !== 'string') return '';

  let normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  // Remove marcadores rotulados de parcela (com ou sem parênteses)
  normalized = normalized
    .replace(/\(\s*(?:parcela|parc\.?)\s*\d{1,3}\s*(?:\/|\bde\b)\s*\d{1,3}\s*\)/g, ' ')
    .replace(
      /(?<![a-z0-9])(?:parcela|parc\.?)\s*\d{1,3}\s*(?:\/|\bde\b)\s*\d{1,3}(?![0-9\/])/g,
      ' '
    )
    .replace(/\(\s*(?:parcela|parc\.?)\s*\d{1,3}\s*\)/g, ' ')
    .replace(/(?<![a-z0-9])(?:parcela|parc\.?)\s*\d{1,3}(?![0-9\/])/g, ' ')
    // Remove P3/4, P03/04, P 3/4 (não remove códigos como p-100-200)
    .replace(/\(\s*p\s*\d{1,3}\s*\/\s*\d{1,3}\s*\)/g, ' ')
    .replace(/(?<![a-z0-9])p\s*\d{1,3}\s*\/\s*\d{1,3}(?![0-9\/\-])/g, ' ');

  // Remove frações entre parênteses que sejam parcelas válidas: (2/4), (02/04)
  normalized = normalized.replace(/\(\s*(\d{1,3})\s*\/\s*(\d{1,3})\s*\)/g, (full, a, b) => {
    return isValidInstallmentPair(parseInt(a, 10), parseInt(b, 10)) ? ' ' : full;
  });

  // Remove frações soltas válidas que não sejam datas completas nem precedidas por palavra-chave de data
  normalized = normalized.replace(
    /(?<![a-z0-9\/\-])(\d{1,3})\s*\/\s*(\d{1,3})(?![a-z0-9\/\-])/g,
    (full, a, b, offset: number, src: string) => {
      const before = src.slice(Math.max(0, offset - 25), offset);
      if (DATE_KEYWORD_BEFORE_RE.test(before)) {
        return full;
      }
      // Preserva códigos P-02/04
      if (/(?<![a-z0-9])p\s*-\s*$/i.test(before)) {
        return full;
      }
      return isValidInstallmentPair(parseInt(a, 10), parseInt(b, 10)) ? ' ' : full;
    }
  );

  // Remove pontuação excessiva e normaliza espaços
  return normalized
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
