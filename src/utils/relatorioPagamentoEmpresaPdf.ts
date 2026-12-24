import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatarData, formatarMoeda } from './formatters.ts';

export interface ItemRelatorioPagamentoEmpresa {
  vendedorNome: string;
  cliente: string;
  pac?: string;
  contrato?: string;
  dataVenda?: string;
  dataVencimento?: string;
  valorCota: number;
  valorParcela: number;
  tabela: string;
  statusVenda: string;
  parcelaLabel: string;
  valorComissaoEmpresa: number;
  statusComissao: string;
}

export interface OpcoesRelatorioPagamentoEmpresaPDF {
  empresaNome: string;
  periodoReferencia: string;
  administradoraNome?: string;
  numeroRelatorio?: string;
  notaFiscal?: string;
  isEmpresaFilha?: boolean;
}

export interface DadosRelatorioPagamentoEmpresa {
  empresaNome: string;
  titulo: string;
  subtitulo: string;
  nomeArquivo: string;
  totalParcelas: number;
  totalCredito: number;
  totalComissao: number;
  headers: string[];
  rows: string[][];
}

const HEADERS_RELATORIO_PAGAMENTO: string[] = [
  'Vendedor',
  'Cliente / PAC',
  'Data Venda',
  'Vencimento',
  'Valor da Cota',
  'Parcela',
  'Tabela',
  'Status Venda',
  'Parcela Nº',
  '% Comissão',
  'Valor Comissão',
  'Status',
];

function sanitizarSlug(valor: string | undefined, fallback: string): string {
  const slug = (valor || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return slug || fallback;
}

function formatarDataDefensiva(valor?: string): string {
  if (!valor) return '—';
  const limpa = valor.trim();
  if (!limpa || limpa.includes('undefined')) return '—';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(limpa)) return limpa;
  if (/^\d{4}-\d{2}-\d{2}/.test(limpa)) return formatarData(limpa);
  return limpa;
}

function formatarPercentualComissao(valorComissao: number, valorCota: number): string {
  if (!Number.isFinite(valorCota) || valorCota <= 0) return '—';
  const comissaoSegura = Number.isFinite(valorComissao) ? valorComissao : 0;
  const percentual = (comissaoSegura / valorCota) * 100;
  return `${percentual.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}%`;
}

function montarSubtitulo(
  opcoes: OpcoesRelatorioPagamentoEmpresaPDF,
  periodoReferencia: string
): string {
  const partes = [`Período de Referência: ${periodoReferencia}`];
  const administradora = opcoes.administradoraNome?.trim();
  const numeroRelatorio = opcoes.numeroRelatorio?.trim();
  const notaFiscal = opcoes.notaFiscal?.trim();

  if (administradora) {
    partes.push(`Administradora: ${administradora}`);
  }
  if (numeroRelatorio) {
    partes.push(`Relatório: ${numeroRelatorio}`);
  }
  if (notaFiscal) {
    partes.push(`NF: ${notaFiscal}`);
  }

  return partes.join(' | ');
}

/**
 * Monta os dados estruturados, totais, linhas tabulares e metadados do PDF
 * de Relatório de Pagamento por Empresa.
 */
export function montarDadosRelatorioPagamentoEmpresa(
  itens: ItemRelatorioPagamentoEmpresa[],
  opcoes: OpcoesRelatorioPagamentoEmpresaPDF
): DadosRelatorioPagamentoEmpresa {
  const empresaNome = opcoes.empresaNome?.trim() || 'Gestão CRM';
  const periodoReferencia = opcoes.periodoReferencia?.trim() || '—';
  const titulo = `${empresaNome} - Relatório de Pagamento`;
  const subtitulo = montarSubtitulo(opcoes, periodoReferencia);
  const slugEmpresa = sanitizarSlug(empresaNome, 'gestao_crm');
  const periodoSanitizado = sanitizarSlug(periodoReferencia, 'periodo');
  const nomeArquivo = `${slugEmpresa}_relatorio_pagamento_${periodoSanitizado}.pdf`;

  const totalParcelas = itens.length;
  const totalCredito = itens.reduce(
    (acc, item) => acc + (Number.isFinite(item.valorCota) ? item.valorCota : 0),
    0
  );
  const totalComissao = itens.reduce(
    (acc, item) =>
      acc + (Number.isFinite(item.valorComissaoEmpresa) ? item.valorComissaoEmpresa : 0),
    0
  );

  const rows = itens.map((item) => {
    const clienteBase = item.cliente?.trim() || '—';
    const pac = item.pac?.trim();
    const contrato = item.contrato?.trim();
    const clienteColuna = pac
      ? `${clienteBase}\nPAC: ${pac}`
      : contrato
        ? `${clienteBase}\nContrato: ${contrato}`
        : clienteBase;

    const valorCota = Number.isFinite(item.valorCota) ? item.valorCota : 0;
    const valorParcela = Number.isFinite(item.valorParcela) ? item.valorParcela : 0;
    const valorComissaoEmpresa = Number.isFinite(item.valorComissaoEmpresa)
      ? item.valorComissaoEmpresa
      : 0;

    return [
      item.vendedorNome?.trim() || '—',
      clienteColuna,
      formatarDataDefensiva(item.dataVenda),
      formatarDataDefensiva(item.dataVencimento),
      formatarMoeda(valorCota),
      formatarMoeda(valorParcela),
      item.tabela?.trim() || '—',
      item.statusVenda?.trim() || '—',
      item.parcelaLabel?.trim() || '—',
      formatarPercentualComissao(valorComissaoEmpresa, valorCota),
      formatarMoeda(valorComissaoEmpresa),
      item.statusComissao?.trim() || '—',
    ];
  });

  return {
    empresaNome,
    titulo,
    subtitulo,
    nomeArquivo,
    totalParcelas,
    totalCredito,
    totalComissao,
    headers: [...HEADERS_RELATORIO_PAGAMENTO],
    rows,
  };
}

/**
 * Gera e salva o PDF de Relatório de Pagamento por Empresa seguindo
 * o mesmo padrão visual e layout do Relatório de Comissões.
 */
export function exportarRelatorioPagamentoEmpresaPDF(
  itens: ItemRelatorioPagamentoEmpresa[],
  opcoes: OpcoesRelatorioPagamentoEmpresaPDF
): void {
  const dados = montarDadosRelatorioPagamentoEmpresa(itens, opcoes);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  // Título e Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(245, 158, 11);
  doc.text(dados.titulo, 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  if (doc.getTextWidth(dados.subtitulo) > 265 || dados.subtitulo.length > 90) {
    doc.setFontSize(11);
  }
  doc.setTextColor(71, 85, 105);
  doc.text(dados.subtitulo, 14, 21);

  // Resumo Financeiro
  doc.setFont('helvetica', 'bold');
  doc.setFillColor(248, 250, 252);
  doc.rect(14, 25, 269, 15, 'F');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text(`Total de Parcelas: ${dados.totalParcelas}`, 20, 34);
  doc.text(`Crédito Total: ${formatarMoeda(dados.totalCredito)}`, 100, 34);
  doc.text(`Total a Pagar: ${formatarMoeda(dados.totalComissao)}`, 190, 34);

  autoTable(doc, {
    startY: 45,
    head: [dados.headers],
    body: dados.rows,
    theme: 'grid',
    headStyles: {
      fillColor: [245, 158, 11],
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [51, 65, 85],
      valign: 'top',
    },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 38 },
      2: { cellWidth: 18 },
      3: { cellWidth: 18 },
      4: { cellWidth: 24, halign: 'right' },
      5: { cellWidth: 20, halign: 'right' },
      6: { cellWidth: 28 },
      7: { cellWidth: 20, halign: 'center' },
      8: { cellWidth: 15, halign: 'center' },
      9: { cellWidth: 16, halign: 'right' },
      10: { cellWidth: 26, halign: 'right' },
      11: { cellWidth: 24, halign: 'center' },
    },
    margin: { left: 14, right: 14 },
  });

  // Rodapé com numeração de páginas
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    const numPaginaStr = `Página ${i} de ${totalPages}`;
    doc.text(numPaginaStr, 283 - doc.getTextWidth(numPaginaStr), 200);
    doc.text(`Gerado por ${dados.empresaNome} - Relatório de Pagamento`, 14, 200);
  }

  doc.save(dados.nomeArquivo);
}
