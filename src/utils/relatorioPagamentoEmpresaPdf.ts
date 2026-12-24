import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatarData } from './formatters.ts';

const formatarMoeda = (v: number): string =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(v);

export interface ItemRelatorioPagamentoEmpresa {
  vendedorNome: string;
  cliente: string;
  pac?: string;
  administradoraNome?: string;
  dataVenda?: string;
  dataVencimento?: string;
  valorCota: number;
  valorParcela: number;
  tabela: string;
  percentualEfetivo?: number;
  statusParcela: string;
  situacaoRecebimento: string;
  numeroRelatorio?: string;
  dataRelatorio?: string;
  parcelaLabel: string;
  parcelaIndex?: number;
  valorComissaoEmpresa: number;
}

export interface OpcoesRelatorioPagamentoEmpresaPDF {
  empresaNome: string;
  competencia?: string;        // "YYYY-MM" -> formata como "Dezembro/2026"
  periodoReferencia?: string;  // fallback se competencia não vier
  percentualImposto?: number;  // > 0 exibe 5 cards (com IMPOSTO e LÍQUIDO A RECEBER)
  filtrosStr?: string;
}

export interface KpiRelatorioPagamentoEmpresa {
  label: string;
  valor: string;
}

export interface DadosRelatorioPagamentoEmpresa {
  empresaNome: string;
  mesAnoFormatado: string;
  competenciaISO: string;
  titulo: string;
  subtitulo: string;
  filtrosStr: string;
  nomeArquivo: string;
  totalParcelas: number;
  totalCredito: number;
  totalComissoes: number;
  aliquotaImposto: number;
  totalImposto: number;
  temImposto: boolean;
  totalComissaoLiquida: number;
  kpis: KpiRelatorioPagamentoEmpresa[];
  headers: string[];
  rows: string[][];
}

const MESES_EXTENSO = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

const HEADERS_RELATORIO_PAGAMENTO: string[] = [
  'Cliente / PAC',
  'Administradora',
  'Vendedor',
  'Data\nVenda',
  'Vencimento',
  'Valor da\nCota',
  'Parcela',
  'Tabela',
  'Status\nParcela',
  'Recebimento',
  'Relatório\n(Nº / Data)',
  'Parcela\nNº',
  'Comissão',
];

function normalizarTextoComparacao(valor: string): string {
  return valor
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function resolverPeriodo(
  competencia?: string,
  periodoReferencia?: string
): { mesAnoFormatado: string; competenciaISO: string } {
  const compLimpa = competencia?.trim() || '';
  const refLimpa = periodoReferencia?.trim() || '';

  const matchYYYYMM = (valor: string) => valor.match(/^(\d{4})-(\d{2})/);
  const matchMMYYYY = (valor: string) => valor.match(/^(\d{2})\/(\d{4})$/);

  const compMatch = matchYYYYMM(compLimpa) || matchYYYYMM(refLimpa);
  if (compMatch) {
    const [, ano, mes] = compMatch;
    const mesNum = parseInt(mes, 10);
    if (mesNum >= 1 && mesNum <= 12) {
      return {
        mesAnoFormatado: `${MESES_EXTENSO[mesNum - 1]}/${ano}`,
        competenciaISO: `${ano}-${mes}`,
      };
    }
  }

  const mmYyyyMatch = matchMMYYYY(refLimpa);
  if (mmYyyyMatch) {
    const [, mes, ano] = mmYyyyMatch;
    const mesNum = parseInt(mes, 10);
    if (mesNum >= 1 && mesNum <= 12) {
      return {
        mesAnoFormatado: `${MESES_EXTENSO[mesNum - 1]}/${ano}`,
        competenciaISO: `${ano}-${mes}`,
      };
    }
  }

  if (refLimpa) {
    const [parteMes = '', parteAno = ''] = refLimpa.split('/');
    const idxMes = MESES_EXTENSO.findIndex(
      (m) => normalizarTextoComparacao(m) === normalizarTextoComparacao(parteMes)
    );
    const competenciaISO =
      idxMes >= 0 && /^\d{4}$/.test(parteAno.trim())
        ? `${parteAno.trim()}-${String(idxMes + 1).padStart(2, '0')}`
        : '';
    return {
      mesAnoFormatado: refLimpa,
      competenciaISO,
    };
  }

  return {
    mesAnoFormatado: '—',
    competenciaISO: '',
  };
}

function extrairMesYYYYMM(valor?: string): string {
  if (!valor) return '';
  const limpa = valor.trim();
  if (!limpa || limpa.includes('undefined')) return '';
  const isoMatch = limpa.match(/^(\d{4})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}`;
  }
  const brMatch = limpa.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2]}`;
  }
  return '';
}

function formatarDataDefensiva(valor?: string): string {
  if (!valor) return '—';
  const limpa = valor.trim();
  if (!limpa || limpa.includes('undefined')) return '—';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(limpa)) return limpa;
  if (/^\d{4}-\d{2}-\d{2}/.test(limpa)) return formatarData(limpa);
  return limpa;
}

const formatarPercentualCurto = (v: number): string =>
  `${v.toFixed(2).replace('.', ',')}%`;

function extrairParcelaIndex(item: ItemRelatorioPagamentoEmpresa, parcelaLabel: string): number {
  if (typeof item.parcelaIndex === 'number' && Number.isFinite(item.parcelaIndex)) {
    return item.parcelaIndex;
  }
  const parsed = parseInt(parcelaLabel.split('/')[0] || '', 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function montarTextoRelatorio(numeroRelatorio?: string, dataRelatorio?: string): string {
  const numRel = numeroRelatorio?.trim() || '';
  const dataFormatada = formatarDataDefensiva(dataRelatorio);
  const dataRel = dataFormatada !== '—' ? dataFormatada : '';

  if (numRel && dataRel) return `Nº ${numRel}\n${dataRel}`;
  if (numRel) return `Nº ${numRel}`;
  if (dataRel) return dataRel;
  return '—';
}

function montarNomeArquivo(
  empresaNome: string,
  mesAnoFormatado: string,
  filtrosStr: string,
  dataReferencia: Date
): string {
  const empresaSlug =
    empresaNome
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Empresa';

  const [mesNome = '', anoCompleto = ''] = mesAnoFormatado.split('/');
  const mesAbrev = mesNome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .slice(0, 3);
  const mesAbrevFormatado = mesAbrev
    ? mesAbrev.charAt(0).toUpperCase() + mesAbrev.slice(1).toLowerCase()
    : '';
  const anoCurto = anoCompleto.slice(-2);
  const periodoCurto =
    `${mesAbrevFormatado}${anoCurto}` ||
    (mesAnoFormatado !== '—' ? mesAnoFormatado.replace('/', '_') : 'periodo');

  const diaHoje = String(dataReferencia.getDate()).padStart(2, '0');
  const mesHoje = String(dataReferencia.getMonth() + 1).padStart(2, '0');

  let filename = `${empresaSlug}_recebimentos_${periodoCurto}_${diaHoje}-${mesHoje}`;
  if (filtrosStr && filtrosStr !== 'Nenhum') {
    const filterSlug = filtrosStr
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/gi, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase();
    if (filterSlug) {
      filename += `_${filterSlug.substring(0, 50)}`;
    }
  }
  return `${filename}.pdf`;
}

/**
 * Monta os dados estruturados, totais, imposto, linhas tabulares e metadados do PDF
 * replicando exatamente o layout de `exportarRecebimentosParaPDF` em `RelatorioRecebimentos.tsx`.
 */
export function montarDadosRelatorioPagamentoEmpresa(
  itens: ItemRelatorioPagamentoEmpresa[],
  opcoes: OpcoesRelatorioPagamentoEmpresaPDF,
  dataReferencia: Date = new Date()
): DadosRelatorioPagamentoEmpresa {
  const empresaNome = opcoes.empresaNome?.trim() || 'Empresa';
  const { mesAnoFormatado, competenciaISO } = resolverPeriodo(
    opcoes.competencia,
    opcoes.periodoReferencia
  );
  const filtrosStr = opcoes.filtrosStr?.trim() || 'Nenhum';

  const titulo = `APEX · ${empresaNome}`;
  const subtitulo = `Relatório de Previsão de Recebimentos  |  Período: ${mesAnoFormatado}`;
  const nomeArquivo = montarNomeArquivo(empresaNome, mesAnoFormatado, filtrosStr, dataReferencia);

  const totalParcelas = itens.length;
  const totalCredito = itens.reduce(
    (acc, item) => acc + (Number.isFinite(item.valorCota) ? item.valorCota : 0),
    0
  );
  const totalComissoes = itens.reduce(
    (acc, item) =>
      acc + (Number.isFinite(item.valorComissaoEmpresa) ? item.valorComissaoEmpresa : 0),
    0
  );

  const aliquotaImposto =
    Number(opcoes.percentualImposto || 0) > 0 ? Number(opcoes.percentualImposto) : 0;
  const totalImposto =
    aliquotaImposto > 0
      ? Number((totalComissoes * (aliquotaImposto / 100)).toFixed(2))
      : 0;
  const temImposto = totalImposto > 0;
  const totalComissaoLiquida = Number((totalComissoes - totalImposto).toFixed(2));

  const rows = itens.map((item) => {
    const clienteBase = item.cliente?.trim() || '—';
    const pac = item.pac?.trim();
    const parcelaLabel = item.parcelaLabel?.trim() || '—';
    const parcelaIdx = extrairParcelaIndex(item, parcelaLabel);
    const mesVendaItem = extrairMesYYYYMM(item.dataVenda);
    const isVendaNoMes = Boolean(
      competenciaISO && parcelaIdx === 1 && mesVendaItem === competenciaISO
    );

    const valorCota = Number.isFinite(item.valorCota) ? item.valorCota : 0;
    const valorParcela = Number.isFinite(item.valorParcela) ? item.valorParcela : 0;
    const valorComissaoEmpresa = Number.isFinite(item.valorComissaoEmpresa)
      ? item.valorComissaoEmpresa
      : 0;
    const tabela = item.tabela?.trim() || '—';
    const temPercentualEfetivo =
      item.percentualEfetivo != null &&
      Number.isFinite(item.percentualEfetivo) &&
      item.percentualEfetivo > 0;

    return [
      `${clienteBase}${pac ? `\nPAC: ${pac}` : ''}\n(${isVendaNoMes ? 'Venda' : 'Recorrência'})`,
      item.administradoraNome?.trim() || '—',
      item.vendedorNome?.trim() || '—',
      formatarDataDefensiva(item.dataVenda),
      formatarDataDefensiva(item.dataVencimento),
      formatarMoeda(valorCota),
      formatarMoeda(valorParcela),
      temPercentualEfetivo
        ? `${tabela}\n${formatarPercentualCurto(item.percentualEfetivo as number)}`
        : tabela,
      item.statusParcela?.trim() || '—',
      item.situacaoRecebimento?.trim() || '—',
      montarTextoRelatorio(item.numeroRelatorio, item.dataRelatorio),
      parcelaLabel,
      formatarMoeda(valorComissaoEmpresa),
    ];
  });

  const kpis: KpiRelatorioPagamentoEmpresa[] = temImposto
    ? [
        { label: 'PARCELAS', valor: String(totalParcelas) },
        { label: 'CRÉDITO TOTAL', valor: formatarMoeda(totalCredito) },
        { label: 'COMISSÃO BRUTA', valor: formatarMoeda(totalComissoes) },
        { label: `IMPOSTO (${aliquotaImposto}%)`, valor: `- ${formatarMoeda(totalImposto)}` },
        { label: 'LÍQUIDO A RECEBER', valor: formatarMoeda(totalComissaoLiquida) },
      ]
    : [
        { label: 'TOTAL DE PARCELAS', valor: String(totalParcelas) },
        { label: 'VALOR TOTAL DO CRÉDITO', valor: formatarMoeda(totalCredito) },
        { label: 'COMISSÕES A RECEBER', valor: formatarMoeda(totalComissoes) },
      ];

  return {
    empresaNome,
    mesAnoFormatado,
    competenciaISO,
    titulo,
    subtitulo,
    filtrosStr,
    nomeArquivo,
    totalParcelas,
    totalCredito,
    totalComissoes,
    aliquotaImposto,
    totalImposto,
    temImposto,
    totalComissaoLiquida,
    kpis,
    headers: [...HEADERS_RELATORIO_PAGAMENTO],
    rows,
  };
}

/**
 * Gera e salva o PDF de Relatório de Pagamento / Previsão de Recebimentos por Empresa
 * replicando exatamente o layout de `exportarRecebimentosParaPDF` em `RelatorioRecebimentos.tsx`.
 */
export function exportarRelatorioPagamentoEmpresaPDF(
  itens: ItemRelatorioPagamentoEmpresa[],
  opcoes: OpcoesRelatorioPagamentoEmpresaPDF
): void {
  const agora = new Date();
  const dados = montarDadosRelatorioPagamentoEmpresa(itens, opcoes, agora);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  // Cabeçalho do Relatório
  doc.setFillColor(99, 102, 241);
  doc.rect(14, 10, 3, 12, 'F'); // Barra lateral de destaque (accent bar)

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(30, 41, 59); // Slate 800
  doc.text(dados.titulo, 20, 15.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(99, 102, 241); // Indigo
  doc.text(dados.subtitulo, 20, 21);

  // Data de emissão alinhada à direita
  const dataEmissao = agora.toLocaleDateString('pt-BR');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  const textoEmissao = `Emitido em ${dataEmissao}`;
  doc.text(textoEmissao, 283 - doc.getTextWidth(textoEmissao), 15.5);

  let offset = 0;
  if (dados.filtrosStr && dados.filtrosStr !== 'Nenhum') {
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Filtros aplicados: ${dados.filtrosStr}`, 14, 26.5);
    offset = 4.5;
  }

  // Cards KPI de Resumo Financeiro (alinhados em 269mm: x=14 até x=283)
  const kpiY = 26 + offset;
  const kpiH = 16;

  const desenharKpiCard = (
    x: number,
    w: number,
    label: string,
    valor: string,
    estilo?: {
      bg?: [number, number, number];
      border?: [number, number, number];
      labelColor?: [number, number, number];
      valueColor?: [number, number, number];
      valueSize?: number;
    }
  ) => {
    const bg = estilo?.bg ?? [248, 250, 252];
    const border = estilo?.border ?? [226, 232, 240];
    const labelColor = estilo?.labelColor ?? [100, 116, 139];
    const valueColor = estilo?.valueColor ?? [15, 23, 42];
    const valueSize = estilo?.valueSize ?? 10.5;

    doc.setFillColor(bg[0], bg[1], bg[2]);
    doc.setDrawColor(border[0], border[1], border[2]);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, kpiY, w, kpiH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(labelColor[0], labelColor[1], labelColor[2]);
    doc.text(label, x + 3.5, kpiY + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(valueSize);
    doc.setTextColor(valueColor[0], valueColor[1], valueColor[2]);
    doc.text(valor, x + 3.5, kpiY + 12.5);
  };

  if (dados.temImposto) {
    const gap = 3;
    const w1 = 30; // Parcelas
    const w2 = 57; // Crédito Total
    const w3 = 57; // Comissão Bruta
    const w4 = 55; // Imposto
    const w5 = 58; // Líquido a Receber (soma = 30+57+57+55+58 + 12 = 269mm)

    let cx = 14;
    desenharKpiCard(cx, w1, dados.kpis[0].label, dados.kpis[0].valor);
    cx += w1 + gap;
    desenharKpiCard(cx, w2, dados.kpis[1].label, dados.kpis[1].valor);
    cx += w2 + gap;
    desenharKpiCard(cx, w3, dados.kpis[2].label, dados.kpis[2].valor);
    cx += w3 + gap;
    desenharKpiCard(cx, w4, dados.kpis[3].label, dados.kpis[3].valor, {
      bg: [254, 242, 242],
      border: [252, 165, 165],
      labelColor: [185, 28, 28],
      valueColor: [220, 38, 38],
    });
    cx += w4 + gap;
    desenharKpiCard(cx, w5, dados.kpis[4].label, dados.kpis[4].valor, {
      bg: [236, 253, 245],
      border: [110, 231, 183],
      labelColor: [4, 120, 87],
      valueColor: [5, 150, 105],
      valueSize: 11.5,
    });
  } else {
    const gap = 4;
    const w1 = 60;
    const w2 = 100;
    const w3 = 101; // soma = 60+100+101 + 8 = 269mm

    desenharKpiCard(14, w1, dados.kpis[0].label, dados.kpis[0].valor);
    desenharKpiCard(14 + w1 + gap, w2, dados.kpis[1].label, dados.kpis[1].valor);
    desenharKpiCard(
      14 + w1 + gap + w2 + gap,
      w3,
      dados.kpis[2].label,
      dados.kpis[2].valor,
      {
        bg: [236, 253, 245],
        border: [110, 231, 183],
        labelColor: [4, 120, 87],
        valueColor: [5, 150, 105],
        valueSize: 11.5,
      }
    );
  }

  autoTable(doc, {
    startY: kpiY + kpiH + 5,
    head: [dados.headers],
    body: dados.rows,
    theme: 'grid',
    headStyles: {
      fillColor: [99, 102, 241],
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [51, 65, 85],
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 32, halign: 'left' }, // Cliente / PAC
      1: { cellWidth: 21, halign: 'center' }, // Administradora
      2: { cellWidth: 18, halign: 'left' }, // Vendedor
      3: { cellWidth: 16, halign: 'center' }, // Data Venda
      4: { cellWidth: 16, halign: 'center' }, // Vencimento
      5: { cellWidth: 23, halign: 'right' }, // Valor da Cota
      6: { cellWidth: 21, halign: 'right' }, // Parcela
      7: { cellWidth: 23, halign: 'left' }, // Tabela
      8: { cellWidth: 15, halign: 'center' }, // Status Parcela
      9: { cellWidth: 18, halign: 'center' }, // Recebimento
      10: { cellWidth: 28, halign: 'center' }, // Relatório (Nº / Data)
      11: { cellWidth: 16, halign: 'center' }, // Parcela Nº
      12: { cellWidth: 22, halign: 'right' }, // Comissão (soma = 269mm)
    },
    margin: { left: 14, right: 14 },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const text = data.cell.raw as string;
        const rawRow = data.row.raw as unknown[];
        const parcelaNum = String(rawRow?.[11] ?? '');

        // Destacar registros que são 1ª Parcela (linha toda recebe um fundo super claro)
        if (parcelaNum.startsWith('1/')) {
          data.cell.styles.fillColor = [240, 249, 255]; // sky-50
        }

        // Coluna Status Parcela
        if (data.column.index === 8) {
          if (text === 'Paga') {
            data.cell.styles.fillColor = [209, 250, 229];
            data.cell.styles.textColor = [5, 150, 105];
          } else if (text === 'A vencer') {
            data.cell.styles.fillColor = [219, 234, 254];
            data.cell.styles.textColor = [37, 99, 235];
          } else if (text === 'Vencida' || text === 'Cancelada' || text === 'Estornada') {
            data.cell.styles.fillColor = [254, 226, 226];
            data.cell.styles.textColor = [220, 38, 38];
          }
        }
        // Coluna Recebimento
        else if (data.column.index === 9) {
          if (text === 'A receber') {
            data.cell.styles.fillColor = [255, 237, 213];
            data.cell.styles.textColor = [234, 88, 12];
          } else if (text === 'Recebida') {
            data.cell.styles.fillColor = [224, 242, 254];
            data.cell.styles.textColor = [2, 132, 199];
          }
        }
        // Destaque extra apenas para a célula 'Parcela Nº' se for 1ª parcela
        else if (data.column.index === 11 && parcelaNum.startsWith('1/')) {
          data.cell.styles.fillColor = [224, 242, 254];
          data.cell.styles.textColor = [2, 132, 199];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  // Numeração de página no final
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const pageHeight = doc.internal.pageSize.getHeight();
    const pageWidth = doc.internal.pageSize.getWidth();
    const rodapeY = pageHeight - 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    const numPaginaStr = `Página ${i} de ${totalPages}`;
    doc.text(numPaginaStr, pageWidth - 14 - doc.getTextWidth(numPaginaStr), rodapeY);
    doc.text('Gerado por APEX - Previsão de Recebimentos', 14, rodapeY);
  }

  doc.save(dados.nomeArquivo);
}
