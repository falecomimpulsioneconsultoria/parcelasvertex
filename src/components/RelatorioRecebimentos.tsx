import { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Collapse,
  IconButton,
  Tooltip,
  useTheme,
  Divider,
  Button,
  TextField,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Stack,
  Alert,
  Radio,
} from '@mui/material';
import Checkbox from '@mui/material/Checkbox';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import TableSortLabel from '@mui/material/TableSortLabel';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import DownloadIcon from '@mui/icons-material/Download';
import SearchIcon from '@mui/icons-material/Search';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import CancelIcon from '@mui/icons-material/Cancel';
import EditIcon from '@mui/icons-material/Edit';
import FlashOnIcon from '@mui/icons-material/FlashOn';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import AttachMoneyIcon from '@mui/icons-material/AttachMoney';
import ReceiptIcon from '@mui/icons-material/Receipt';
import RemoveCircleOutlinedIcon from '@mui/icons-material/RemoveCircleOutlined';
import AddIcon from '@mui/icons-material/Add';
import BlockIcon from '@mui/icons-material/Block';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import SyncIcon from '@mui/icons-material/Sync';
import Snackbar from '@mui/material/Snackbar';
import type { LancamentoVenda, Vendedor, RegraMaster, RegraFilha, Empresa, UserPermissions, StatusParcela, Administradora } from '../types';
import {
  analisarRecalculoParcela,
  obterComissaoEfetivaParcelaParaEmpresa,
  simularEscoposRecalculo,
  type EscopoRecalculo,
} from '../utils/recalculoRegra';
import { EditarVendaDialog } from './SimuladorVendas';
import { NovaVendaDialog } from './NovaVenda';
import { obterStatusEfetivo, normalizarDataISO } from '../utils/formatters';
import { salvarVendaSupabase } from '../utils/supabase';


// ──────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────

const NOMES_MESES: Record<string, string> = {
  '01': 'Janeiro', '02': 'Fevereiro', '03': 'Março', '04': 'Abril',
  '05': 'Maio', '06': 'Junho', '07': 'Julho', '08': 'Agosto',
  '09': 'Setembro', '10': 'Outubro', '11': 'Novembro', '12': 'Dezembro',
};

const formatarMoeda = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

const formatarData = (iso: string): string => {
  if (!iso || iso.includes('undefined')) return '—';
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
};

const formatarMesAno = (iso: string): string => {
  if (!iso || iso.includes('undefined')) return '—';
  const [ano, mes] = iso.split('-');
  return `${NOMES_MESES[mes] || mes}/${ano}`;
};

const calcularDataPrevisaoRecebimento = (
  dataVenc: string,
  _ciclos?: Record<string, [number, number]>
): string => {
  if (!dataVenc || dataVenc.includes('undefined')) return '';
  const dt = new Date(`${dataVenc}T00:00:00`);
  if (isNaN(dt.getTime())) return '';
  // Previsão = último dia do mês de vencimento da parcela
  const ultimoDia = new Date(dt.getFullYear(), dt.getMonth() + 1, 0);
  const ano = ultimoDia.getFullYear();
  const mes = String(ultimoDia.getMonth() + 1).padStart(2, '0');
  const dia = String(ultimoDia.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
};



// ──────────────────────────────────────────────────────────
// Tipos internos
// ──────────────────────────────────────────────────────────

interface ParcelaLinha {
  id: string;
  vendaId: string;
  cliente: string;
  pac: string;
  empresaId?: string;
  administradoraNome?: string;
  vendedorNome: string;
  segmento: string;
  tabela: string;
  dataVenda: string;          // YYYY-MM-DD (data da venda)
  mesReferencia: string;      // YYYY-MM
  dataVencimento: string;     // YYYY-MM-DD
  dataPrevisaoRecebimento: string; // YYYY-MM-DD (último dia do mês de vencimento)
  comissao: number;
  valorParcela: number;
  valorVenda: number;
  statusParcela: StatusParcela;
  situacaoRecebimento: 'A receber' | 'Recebida' | 'Estornada';
  parcelaIndex: number;
  qtdParcelas: number;
  numeroRelatorio?: string;   // Nº do relatório ADM da venda
  dataRelatorio?: string;     // Data do relatório ADM (YYYY-MM-DD)
  // Campos de controle de pagamento e recebimento
  dataPagamentoCliente?: string;       // Data em que o cliente pagou (YYYY-MM-DD)
  numeroRelatorioRecebimento?: string; // Nº do relatório do recebimento da comissão
  notaFiscalRecebimento?: string;      // NF relativa ao recebimento da comissão
  dataRelatorioRecebimento?: string;    // Data de recebimento da comissão (YYYY-MM-DD)
  dataCancelamento?: string;            // Data em que a parcela foi cancelada (YYYY-MM-DD)
  precisaRecalcular?: boolean;          // true quando a tabela base vigente diverge da comissão atual
  comissaoGravadaRegra?: number;        // Valor gravado atualmente na célula (antes do recálculo)
  comissaoEsperadaRegra?: number;       // Valor esperado pela tabela base (Master ou Filha)
  diferencaRegra?: number;              // comissaoEsperadaRegra - comissaoGravadaRegra
  origemRegra?: 'master' | 'filha' | 'espelho'; // Origem da regra usada no cálculo efetivo exibido
  origemRegraRecalculo?: 'master' | 'filha' | 'espelho'; // Origem da regra usada na análise de recálculo
  percentualEfetivo?: number;           // Percentual efetivo da parcela na tabela da empresa
  isVendaEspelho?: boolean;             // True se for venda espelho (diferencial da matriz sobre venda da filha)
  // Espelhamento
  grupoVisual: string;                 // Mês em que a linha será renderizada (YYYY-MM)
  isEspelho: boolean;                  // True se for a linha de caixa (gerada no mês do pagamento)
  pagaForaCompetencia: boolean;        // True se a parcela foi paga num mês diferente do vencimento
}

interface TotaisStatus {
  aVencer: number;
  vencida: number;
  paga: number;
  recebida: number;
  cancelada: number;
  aReceber: number;        // Somente Pagas que NÃO foram recebidas ainda
  espelhoRecebido: number; // Total espelho (meses anteriores) - mantido por compatibilidade
  espelhoAReceber: number; // Espelhos (Parcelas de Meses Anteriores) ainda A Receber
  espelhoRecebidaReal: number; // Espelhos (Parcelas de Meses Anteriores) já Recebidas
  pagaForaMes: number;     // Valor (comissão) da competência original que foi paga apenas em meses futuros
  estornada: number;
}

interface GrupoPeriodo {
  mesPeriodo: string;         // YYYY-MM (chave de agrupamento por mês)
  totalComissoes: number;
  totalParcelas: number;          // Soma do crédito correto (valorVenda p/ vendas, valorParcela p/ recorrência)
  totalCreditoVendas: number;     // Valor da cota das vendas realizadas no mês (dataVenda no mês)
  totalComissaoVendas: number;    // Comissão da 1ª parcela das vendas realizadas no mês (dataVenda no mês)
  qtdNovasVendas: number;         // Quantidade de vendas realizadas no mês (dataVenda no mês)
  totalCreditoRecorrencia: number; // Valor da cota das parcelas de recorrência do mês
  qtdParcelas: number;
  itens: ParcelaLinha[];
  totaisStatus: TotaisStatus;
}

// ──────────────────────────────────────────────────────────
// Helper: calcula totais de comissão por status
// ──────────────────────────────────────────────────────────

const calcularTotaisStatus = (itens: ParcelaLinha[]): TotaisStatus => {
  const t: TotaisStatus = { aVencer: 0, vencida: 0, paga: 0, recebida: 0, cancelada: 0, estornada: 0, aReceber: 0, espelhoRecebido: 0, espelhoAReceber: 0, espelhoRecebidaReal: 0, pagaForaMes: 0 };
  itens.forEach((i) => {
    const v = i.comissao;
    
    // Se for espelho, separa em A Receber vs Recebida (Parcelas de Meses Anteriores)
    if (i.isEspelho) {
      if (i.statusParcela !== 'Estornada') {
        t.espelhoRecebido += v;
        if (i.situacaoRecebimento === 'Recebida') {
          t.espelhoRecebidaReal += v;
        } else {
          t.espelhoAReceber += v;
        }
      }
      return;
    }

    // Se for original e foi paga fora do mês, soma no KPI de atraso/desvio
    if (i.pagaForaCompetencia && i.statusParcela === 'Paga') {
      t.pagaForaMes += v;
    }

    if (i.statusParcela === 'Cancelada') t.cancelada += v;
    else if (i.statusParcela === 'Estornada') t.estornada += v;
    else if (i.statusParcela === 'Paga') t.paga += v;
    else if (i.statusParcela === 'Vencida') t.vencida += v;
    else if (i.statusParcela === 'A vencer') t.aVencer += v;

    if (i.statusParcela !== 'Estornada') {
      if (i.situacaoRecebimento === 'Recebida') t.recebida += v;
      // A Receber = somente Pagas que ainda NÃO foram recebidas
      else if (i.statusParcela === 'Paga') t.aReceber += v;
    }
  });
  return t;
};


// ──────────────────────────────────────────────────────────
// Sub-componente: Mini badges de status com valor
// ──────────────────────────────────────────────────────────

const StatusValorRow = ({ totais }: { totais: TotaisStatus }) => {
  const items = [
    { label: 'Cancelada', value: totais.cancelada, color: '#ef4444', bg: 'rgba(239,68,68,0.12)' },
    { label: 'Estornada', value: totais.estornada, color: '#ef4444', bg: 'rgba(239,68,68,0.12)' },
    { label: 'A vencer',  value: totais.aVencer,   color: '#3b82f6', bg: 'rgba(59,130,246,0.12)' },
    { label: 'Vencida',   value: totais.vencida,   color: '#ef4444', bg: 'rgba(239,68,68,0.12)' },
    { label: 'Paga',      value: totais.paga,      color: '#10b981', bg: 'rgba(16,185,129,0.12)' },
    { label: 'A receber', value: totais.aReceber,  color: '#f97316', bg: 'rgba(249,115,22,0.12)' },
    { label: 'Recebida',  value: totais.recebida,  color: '#0ea5e9', bg: 'rgba(14,165,233,0.12)' },
  ];

  if (totais.pagaForaMes > 0) {
    items.push({ label: 'Paga em Atraso (Outro Mês)', value: totais.pagaForaMes, color: '#eab308', bg: 'rgba(234,179,8,0.12)' });
  }

  // Total a Receber = A Receber (Pagas não recebidas) + Parcelas de Meses Anteriores A Receber
  const totalAReceber = totais.aReceber + totais.espelhoAReceber;

  const validItems = items.filter((item) => item.value > 0);

  // Blocos de Parcelas de Meses Anteriores (espelhos separados)
  const temEspelho = totais.espelhoRecebido > 0;

  return (
    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'nowrap', alignItems: 'center' }}>
      {validItems.map((item) => (
        <Tooltip key={item.label} title={item.label}>
          <Box sx={{
            display: 'inline-flex', flexDirection: 'column', alignItems: 'center',
            px: 0.7, py: 0.2, borderRadius: 1.2,
            bgcolor: item.bg, color: item.color, whiteSpace: 'nowrap'
          }}>
            <Typography sx={{ fontSize: '0.54rem', fontWeight: 700, lineHeight: 1.1, textTransform: 'uppercase', letterSpacing: '0.2px' }}>
              {item.label}
            </Typography>
            <Typography sx={{ fontSize: '0.68rem', fontWeight: 800, lineHeight: 1.1, fontFamily: 'Outfit, sans-serif' }}>
              {formatarMoeda(item.value)}
            </Typography>
          </Box>
        </Tooltip>
      ))}

      {/* Parcelas de Meses Anteriores (espelhos) - divididos em A Receber e Recebida */}
      {temEspelho && (
        <Box sx={{
          display: 'inline-flex', flexDirection: 'column', alignItems: 'center',
          px: 0.7, py: 0.2, borderRadius: 1.2,
          bgcolor: 'rgba(139,92,246,0.12)', color: '#8b5cf6', whiteSpace: 'nowrap',
          border: '1px solid rgba(139,92,246,0.3)',
        }}>
          <Typography sx={{ fontSize: '0.54rem', fontWeight: 700, lineHeight: 1.1, textTransform: 'uppercase', letterSpacing: '0.2px' }}>
            Parc. Meses Ant.
          </Typography>
          <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
            {totais.espelhoAReceber > 0 && (
              <Tooltip title="Parcelas de Meses Anteriores – A Receber">
                <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.3, px: 0.5, py: 0.1, borderRadius: 1, bgcolor: 'rgba(249,115,22,0.18)', color: '#f97316' }}>
                  <Typography sx={{ fontSize: '0.6rem', fontWeight: 800, fontFamily: 'Outfit, sans-serif' }}>
                    {formatarMoeda(totais.espelhoAReceber)}
                  </Typography>
                </Box>
              </Tooltip>
            )}
            {totais.espelhoRecebidaReal > 0 && (
              <Tooltip title="Parcelas de Meses Anteriores – Recebida">
                <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.3, px: 0.5, py: 0.1, borderRadius: 1, bgcolor: 'rgba(14,165,233,0.18)', color: '#0ea5e9' }}>
                  <Typography sx={{ fontSize: '0.6rem', fontWeight: 800, fontFamily: 'Outfit, sans-serif' }}>
                    {formatarMoeda(totais.espelhoRecebidaReal)}
                  </Typography>
                </Box>
              </Tooltip>
            )}
          </Box>
        </Box>
      )}

      {/* Total a Receber = A Receber + Parcelas de Meses Anteriores A Receber */}
      {totalAReceber > 0 && (
        <Tooltip title={`Total a Receber = A Receber (${formatarMoeda(totais.aReceber)}) + Parc. Meses Ant. A Receber (${formatarMoeda(totais.espelhoAReceber)})`}>
          <Box sx={{
            display: 'inline-flex', flexDirection: 'column', alignItems: 'center',
            px: 0.7, py: 0.2, borderRadius: 1.2,
            bgcolor: 'rgba(245,158,11,0.15)', color: '#f59e0b', whiteSpace: 'nowrap',
            border: '1.5px solid rgba(245,158,11,0.5)',
          }}>
            <Typography sx={{ fontSize: '0.54rem', fontWeight: 700, lineHeight: 1.1, textTransform: 'uppercase', letterSpacing: '0.2px' }}>
              Total a Receber
            </Typography>
            <Typography sx={{ fontSize: '0.7rem', fontWeight: 900, lineHeight: 1.1, fontFamily: 'Outfit, sans-serif' }}>
              {formatarMoeda(totalAReceber)}
            </Typography>
          </Box>
        </Tooltip>
      )}
    </Box>
  );
};


// ──────────────────────────────────────────────────────────
// Sub-componente: Badging de Status e Recebimento
// ──────────────────────────────────────────────────────────

const StatusParcelaBadge = ({ status, dataCancelamento }: { status: StatusParcela, dataCancelamento?: string }) => {
  const map: Record<StatusParcela, { color: string; bg: string; icon: React.ReactNode }> = {
    'A vencer':  { color: '#3b82f6', bg: 'rgba(59,130,246,0.12)',   icon: <HourglassEmptyIcon sx={{ fontSize: 12 }} /> },
    'Vencida':   { color: '#ef4444', bg: 'rgba(239,68,68,0.12)',    icon: <CancelIcon sx={{ fontSize: 12 }} /> },
    'Paga':      { color: '#10b981', bg: 'rgba(16,185,129,0.12)',   icon: <CheckCircleIcon sx={{ fontSize: 12 }} /> },
    'Cancelada': { color: '#ef4444', bg: 'rgba(239,68,68,0.12)',    icon: <CancelIcon sx={{ fontSize: 12 }} /> },
    'Estornada': { color: '#f59e0b', bg: 'rgba(245,158,11,0.12)',   icon: <AutorenewIcon sx={{ fontSize: 12 }} /> },
  };
  const s = map[status] || map['A vencer'];
  const badge = (
    <Box sx={{
      display: 'inline-flex', alignItems: 'center', gap: 0.4, px: 1, py: 0.25,
      borderRadius: 99, bgcolor: s.bg, color: s.color, fontWeight: 700, fontSize: '0.7rem'
    }}>
      {s.icon} {status}
    </Box>
  );

  if (status === 'Cancelada' && dataCancelamento) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.2 }}>
        {badge}
        <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#ef4444', fontWeight: 600 }}>
          em {formatarData(dataCancelamento)}
        </Typography>
      </Box>
    );
  }
  return badge;
};

const SituacaoRecebimentoBadge = ({ situacao }: { situacao: 'A receber' | 'Recebida' | 'Estornada' }) => {
  const isRecebida = situacao === 'Recebida';
  const isEstornada = situacao === 'Estornada';
  const color = isRecebida ? '#0ea5e9' : isEstornada ? '#f59e0b' : '#f97316';
  const bg = isRecebida ? 'rgba(14,165,233,0.12)' : isEstornada ? 'rgba(245,158,11,0.12)' : 'rgba(249,115,22,0.12)';
  const icon = isRecebida ? <CheckCircleIcon sx={{ fontSize: 12 }} /> : isEstornada ? <AutorenewIcon sx={{ fontSize: 12 }} /> : <HourglassEmptyIcon sx={{ fontSize: 12 }} />;

  return (
    <Tooltip title="Situação do recebimento (Informação não editável)">
      <Box sx={{
        display: 'inline-flex', alignItems: 'center', gap: 0.4, px: 1, py: 0.25,
        borderRadius: 99, bgcolor: bg, color: color, fontWeight: 700, fontSize: '0.7rem',
        userSelect: 'none', cursor: 'default'
      }}>
        {icon} {situacao}
      </Box>
    </Tooltip>
  );
};

// ──────────────────────────────────────────────────────────
// Helper: obtém Número e Data do Relatório da parcela
// ──────────────────────────────────────────────────────────

const obterDadosRelatorioParcela = (item: ParcelaLinha): { numero?: string; data?: string } => {
  const numero =
    item.numeroRelatorioRecebimento ||
    (item.situacaoRecebimento === 'Recebida' ? item.numeroRelatorio : undefined);
  const data =
    item.dataRelatorioRecebimento ||
    (item.situacaoRecebimento === 'Recebida' ? item.dataRelatorio : undefined);
  return { numero, data };
};

const labelOrigemRegra = (origem?: 'master' | 'filha' | 'espelho'): string => {
  if (origem === 'filha') return 'Tabela Filha';
  if (origem === 'espelho') return 'Diferencial Espelho';
  if (origem === 'master') return 'Tabela Master';
  return 'Tabela Base';
};

const formatarPercentualCurto = (v: number): string =>
  `${v.toFixed(2).replace('.', ',')}%`;

// ──────────────────────────────────────────────────────────
// PDF Export Helper
// ──────────────────────────────────────────────────────────

const exportarRecebimentosParaPDF = (
  mesAnoFormatado: string,
  itens: ParcelaLinha[],
  totais: { totalComissoes: number, totalCredito: number },
  filtrosStr: string = 'Nenhum',
  empresasLista: Empresa[] = []
) => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const mapaEmpresas = new Map<string, Empresa>(empresasLista.map((e) => [e.id, e]));

  const empresasNomes = [
    ...new Set(
      itens.map((item) => {
        if (item.empresaId) {
          const empObj = mapaEmpresas.get(item.empresaId);
          if (empObj?.nome) return empObj.nome;
        }
        return empresasLista.length > 0 ? 'Empresa' : 'Vertex';
      })
    ),
  ];
  const empresaCabecalho = empresasNomes.length > 0 ? empresasNomes.join(' / ') : 'Empresa';

  // Calcula imposto sobre o VALOR TOTAL de comissão por empresa filha (com percentualImposto > 0)
  const totalBrutoPorAliquota = new Map<number, number>();
  itens.forEach((item) => {
    if (item.isEspelho) return;
    const empObj = item.empresaId ? mapaEmpresas.get(item.empresaId) : undefined;
    const pctImposto =
      empObj && empObj.empresaMaeId && Number(empObj.percentualImposto || 0) > 0
        ? Number(empObj.percentualImposto)
        : 0;
    if (pctImposto > 0) {
      totalBrutoPorAliquota.set(
        pctImposto,
        (totalBrutoPorAliquota.get(pctImposto) || 0) + item.comissao
      );
    }
  });

  let totalImposto = 0;
  totalBrutoPorAliquota.forEach((baseTotal, pct) => {
    totalImposto += Number((baseTotal * (pct / 100)).toFixed(2));
  });
  totalImposto = Number(totalImposto.toFixed(2));

  const temImposto = totalImposto > 0;
  const totalComissaoLiquida = Number((totais.totalComissoes - totalImposto).toFixed(2));
  const aliquotasAtivas = [...totalBrutoPorAliquota.keys()];
  const labelAliquota =
    aliquotasAtivas.length === 1 ? ` (${aliquotasAtivas[0]}%)` : '';

  // Cabeçalho do Relatório
  doc.setFillColor(99, 102, 241);
  doc.rect(14, 10, 3, 12, 'F'); // Barra lateral de destaque (accent bar)

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(30, 41, 59); // Slate 800
  doc.text(`APEX · ${empresaCabecalho}`, 20, 15.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(99, 102, 241); // Indigo
  doc.text(`Relatório de Previsão de Recebimentos  |  Período: ${mesAnoFormatado}`, 20, 21);

  // Data de emissão alinhada à direita
  const dataEmissao = new Date().toLocaleDateString('pt-BR');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  const textoEmissao = `Emitido em ${dataEmissao}`;
  doc.text(textoEmissao, 283 - doc.getTextWidth(textoEmissao), 15.5);

  let offset = 0;
  if (filtrosStr && filtrosStr !== 'Nenhum') {
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Filtros aplicados: ${filtrosStr}`, 14, 26.5);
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

  if (temImposto) {
    const gap = 3;
    const w1 = 30; // Parcelas
    const w2 = 57; // Crédito Total
    const w3 = 57; // Comissão Bruta
    const w4 = 55; // Imposto
    const w5 = 58; // Líquido a Receber (soma = 30+57+57+55+58 + 12 = 269mm)

    let cx = 14;
    desenharKpiCard(cx, w1, 'PARCELAS', String(itens.length));
    cx += w1 + gap;
    desenharKpiCard(cx, w2, 'CRÉDITO TOTAL', formatarMoeda(totais.totalCredito));
    cx += w2 + gap;
    desenharKpiCard(cx, w3, 'COMISSÃO BRUTA', formatarMoeda(totais.totalComissoes));
    cx += w3 + gap;
    desenharKpiCard(cx, w4, `IMPOSTO${labelAliquota}`, `- ${formatarMoeda(totalImposto)}`, {
      bg: [254, 242, 242],
      border: [252, 165, 165],
      labelColor: [185, 28, 28],
      valueColor: [220, 38, 38],
    });
    cx += w4 + gap;
    desenharKpiCard(cx, w5, 'LÍQUIDO A RECEBER', formatarMoeda(totalComissaoLiquida), {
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

    desenharKpiCard(14, w1, 'TOTAL DE PARCELAS', String(itens.length));
    desenharKpiCard(14 + w1 + gap, w2, 'VALOR TOTAL DO CRÉDITO', formatarMoeda(totais.totalCredito));
    desenharKpiCard(
      14 + w1 + gap + w2 + gap,
      w3,
      'COMISSÕES A RECEBER',
      formatarMoeda(totais.totalComissoes),
      {
        bg: [236, 253, 245],
        border: [110, 231, 183],
        labelColor: [4, 120, 87],
        valueColor: [5, 150, 105],
        valueSize: 11.5,
      }
    );
  }

  // Tabela (13 colunas limpas, sem imposto por linha)
  const headers = [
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

  const rows = itens.map((item) => {
    const mesVendaItem = item.dataVenda ? item.dataVenda.substring(0, 7) : item.grupoVisual;
    const isVendaNoMes = item.parcelaIndex === 1 && mesVendaItem === item.grupoVisual;
    const { numero: numRel, data: dataRel } = obterDadosRelatorioParcela(item);
    const textoRelatorio =
      numRel && dataRel
        ? `Nº ${numRel}\n${formatarData(dataRel)}`
        : numRel
          ? `Nº ${numRel}`
          : dataRel
            ? formatarData(dataRel)
            : '—';
    return [
      `${item.cliente}${item.pac ? `\nPAC: ${item.pac}` : ''}\n(${isVendaNoMes ? 'Venda' : 'Recorrência'})`,
      item.administradoraNome || '—',
      item.vendedorNome || '—',
      item.dataVenda ? formatarData(item.dataVenda) : '—',
      formatarData(item.dataVencimento),
      formatarMoeda(item.valorVenda),
      formatarMoeda(item.valorParcela),
      item.percentualEfetivo != null
        ? `${item.tabela}\n${item.origemRegra === 'espelho' ? 'Dif. ' : ''}${formatarPercentualCurto(item.percentualEfetivo)}`
        : item.tabela,
      item.statusParcela,
      item.situacaoRecebimento,
      textoRelatorio,
      `${item.parcelaIndex}/${item.qtdParcelas}`,
      formatarMoeda(item.comissao),
    ];
  });

  autoTable(doc, {
    startY: kpiY + kpiH + 5,
    head: [headers],
    body: rows,
    theme: 'grid',
    headStyles: {
      fillColor: [99, 102, 241],
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle'
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [51, 65, 85],
      valign: 'middle'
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
      12: { cellWidth: 22, halign: 'right' } // Comissão (soma = 269mm)
    },
    margin: { left: 14, right: 14 },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const text = data.cell.raw as string;
        const rawRow = data.row.raw as any[];
        const parcelaNum = rawRow[11] as string; // Coluna Parcela Nº
        
        // Destacar registros que são 1ª Parcela (linha toda recebe um fundo super claro)
        if (parcelaNum.startsWith('1/')) {
          data.cell.styles.fillColor = [240, 249, 255]; // sky-50 (azul bem claro)
        }

        // Coluna Status Parcela
        if (data.column.index === 8) {
          if (text === 'Paga') { data.cell.styles.fillColor = [209, 250, 229]; data.cell.styles.textColor = [5, 150, 105]; } // verde
          else if (text === 'A vencer') { data.cell.styles.fillColor = [219, 234, 254]; data.cell.styles.textColor = [37, 99, 235]; } // azul
          else if (text === 'Vencida' || text === 'Cancelada' || text === 'Estornada') { data.cell.styles.fillColor = [254, 226, 226]; data.cell.styles.textColor = [220, 38, 38]; } // vermelho
        }
        // Coluna Recebimento
        else if (data.column.index === 9) {
          if (text === 'A receber') { data.cell.styles.fillColor = [255, 237, 213]; data.cell.styles.textColor = [234, 88, 12]; } // laranja
          else if (text === 'Recebida') { data.cell.styles.fillColor = [224, 242, 254]; data.cell.styles.textColor = [2, 132, 199]; } // cyan
        }
        // Destaque extra apenas para a célula 'Parcela Nº' se for 1ª parcela
        else if (data.column.index === 11 && parcelaNum.startsWith('1/')) {
          data.cell.styles.fillColor = [224, 242, 254]; // cyan-100 mais forte
          data.cell.styles.textColor = [2, 132, 199]; // cyan-600
          data.cell.styles.fontStyle = 'bold';
        }
      }
    }
  });

  // Adicionar numeração de página no final
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const pageHeight = doc.internal.pageSize.getHeight();
    const pageWidth = doc.internal.pageSize.getWidth();
    const rodapeY = pageHeight - 6; // 6mm acima da borda inferior
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    const numPaginaStr = `Página ${i} de ${totalPages}`;
    doc.text(numPaginaStr, pageWidth - 14 - doc.getTextWidth(numPaginaStr), rodapeY);
    doc.text('Gerado por APEX - Previsão de Recebimentos', 14, rodapeY);
  }

  // Salvar PDF: <Empresa>_recebimentos_<MesAA>_<DD-MM> (ex: Shazam_recebimentos_Nov26_02-12.pdf)
  const empresaSlug = empresaCabecalho
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  const [mesNome = '', anoCompleto = ''] = mesAnoFormatado.split('/');
  const mesAbrev = mesNome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .slice(0, 3);
  const mesAbrevFormatado = mesAbrev
    ? mesAbrev.charAt(0).toUpperCase() + mesAbrev.slice(1).toLowerCase()
    : '';
  const anoCurto = anoCompleto.slice(-2);
  const periodoCurto = `${mesAbrevFormatado}${anoCurto}` || mesAnoFormatado.replace('/', '_');

  const agora = new Date();
  const diaHoje = String(agora.getDate()).padStart(2, '0');
  const mesHoje = String(agora.getMonth() + 1).padStart(2, '0');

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
  doc.save(`${filename}.pdf`);
};

// ──────────────────────────────────────────────────────────
// Helper de Ordenação Genérica
// ──────────────────────────────────────────────────────────

type Order = 'asc' | 'desc';

function obterValorOrdenacao(item: ParcelaLinha, campo: string) {
  switch (campo) {
    case 'cliente':
      return item.cliente || '';
    case 'vendedorNome':
      return item.vendedorNome || '';
    case 'dataVenda':
      return item.dataVenda || '';
    case 'dataVencimento':
      return item.dataVencimento || '';
    case 'dataPagamentoCliente':
      return item.dataPagamentoCliente || '';
    case 'numeroRelatorio':
      return obterDadosRelatorioParcela(item).numero || '';
    case 'dataRelatorio':
      return obterDadosRelatorioParcela(item).data || '';
    case 'valorVenda':
      return item.valorVenda || 0;
    case 'valorParcela':
      return item.valorParcela || 0;
    case 'tabela':
      return item.tabela || '';
    case 'statusParcela':
      return item.statusParcela || '';
    case 'situacaoRecebimento':
      return item.situacaoRecebimento || '';
    case 'dataRelatorioRecebimento':
      return item.dataRelatorioRecebimento || '';
    case 'parcelaIndex':
      return item.parcelaIndex || 0;
    case 'comissao':
      return item.comissao || 0;
    default:
      return '';
  }
}

function ordenarItens(itens: ParcelaLinha[], orderBy: string, order: Order): ParcelaLinha[] {
  return [...itens].sort((a, b) => {
    const valA = obterValorOrdenacao(a, orderBy);
    const valB = obterValorOrdenacao(b, orderBy);

    if (typeof valA === 'number' && typeof valB === 'number') {
      return order === 'asc' ? valA - valB : valB - valA;
    }

    const strA = String(valA).toLowerCase();
    const strB = String(valB).toLowerCase();

    if (strA < strB) return order === 'asc' ? -1 : 1;
    if (strA > strB) return order === 'asc' ? 1 : -1;
    return 0;
  });
}

// ──────────────────────────────────────────────────────────
// Sub-componente: Sub-grupo por data de corte
// ──────────────────────────────────────────────────────────

const SubGrupoData = ({
  dataRecebimento,
  itens,
  totalComissoes,
  totalCredito,
  bgCard,
  selecionadas,
  onToggleSelecionar,
  onToggleSelecionarData,
  onEditarVenda,
  onMarcarPaga,
  onMarcarRecebida,
  onDesfazerPaga,
  onDesfazerRecebida,
  onCancelarParcela,
    onEstornarParcela,
  onDesfazerCancelar,
  onRecalcularComissao,
  permissoes,
  isMaster,
  isEmpresaFilhaView = false,
  podeVerFinanceiro,
  podeEditarFinanceiro = true,
  podeReceberParcelas = true,
}: {
  dataRecebimento: string;
  itens: ParcelaLinha[];
  totalComissoes: number;
  totalCredito: number;
  bgCard?: string;
  selecionadas: string[];
  onToggleSelecionar: (id: string) => void;
  onToggleSelecionarData: (ids: string[], marcar: boolean) => void;
  onEditarVenda?: (vendaId: string) => void;
  onMarcarPaga?: (item: ParcelaLinha) => void;
  onMarcarRecebida?: (item: ParcelaLinha) => void;
  onDesfazerPaga?: (item: ParcelaLinha) => void;
  onDesfazerRecebida?: (item: ParcelaLinha) => void;
  onCancelarParcela?: (item: ParcelaLinha) => void;
    onEstornarParcela?: (item: ParcelaLinha) => void;
  onDesfazerCancelar?: (item: ParcelaLinha) => void;
  onRecalcularComissao?: (item: ParcelaLinha) => void;
  permissoes?: UserPermissions;
  isMaster?: boolean;
  isEmpresaFilhaView?: boolean;
  podeVerFinanceiro?: boolean;
  podeEditarFinanceiro?: boolean;
  podeReceberParcelas?: boolean;
  onAdicionarVenda?: (v: any) => void;
  administradoras?: any[];
}) => {
  const totaisStatus = calcularTotaisStatus(itens);
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const isDark = theme.palette.mode === 'dark';
  const hoje = new Date().toISOString().split('T')[0];
  const isHoje = dataRecebimento === hoje;
  const isPast = dataRecebimento < hoje;

  // Estados de Ordenação
  const [orderBy, setOrderBy] = useState<string>('dataVenda');
  const [order, setOrder] = useState<Order>('asc');

  const handleRequestSort = (property: string) => {
    const isAsc = orderBy === property && order === 'asc';
    setOrder(isAsc ? 'desc' : 'asc');
    setOrderBy(property);
  };

  const colunas = [
    { label: 'Cliente / PAC', field: 'cliente' },
    { label: 'Administradora', field: 'administradoraNome' },
    { label: 'Vendedor', field: 'vendedorNome' },
    { label: 'Data Venda', field: 'dataVenda' },
    { label: 'Vencimento', field: 'dataVencimento' },
    { label: 'DT. PAG', field: 'dataPagamentoCliente' },
    { label: 'Valor da Cota', field: 'valorVenda' },
    { label: 'Parcela', field: 'valorParcela' },
    { label: 'Tabela', field: 'tabela' },
    { label: 'Status', field: 'statusParcela' },
    { label: 'Recebimento', field: 'situacaoRecebimento' },
    { label: 'DT. RECEB.', field: 'dataRelatorioRecebimento' },
    { label: 'Relatório', field: 'numeroRelatorio' },
    { label: 'Parcela Nº', field: 'parcelaIndex' },
    ...(podeVerFinanceiro ? [{ label: 'Comissão', field: 'comissao' }] : []),
    { label: 'Ações', field: 'acoes' },
  ];

  const itensOrdenados = useMemo(() => {
    return ordenarItens(itens, orderBy, order);
  }, [itens, orderBy, order]);

  // Cores de fundo sólidas e 100% opacas para colunas congeladas
  const stickyBgHeader = isDark ? '#0f172a' : '#f8fafc';

  return (
    <Box sx={{ borderBottom: `1px solid ${isDark ? '#1f2937' : '#f1f5f9'}`, '&:last-child': { borderBottom: 0 } }}>
      {/* Header do sub-grupo */}
      <Box
        onClick={() => setOpen(!open)}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          px: 3,
          py: 1.2,
          cursor: 'pointer',
          bgcolor: isHoje
            ? (isDark ? 'rgba(99,102,241,0.1)' : 'rgba(99,102,241,0.05)')
            : 'transparent',
          '&:hover': { bgcolor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.025)' },
        }}
      >
        <IconButton size="small" sx={{ p: 0.2, color: 'text.secondary' }}>
          {open ? <KeyboardArrowDownIcon sx={{ fontSize: 16 }} /> : <KeyboardArrowRightIcon sx={{ fontSize: 16 }} />}
        </IconButton>

        {/* Data */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 160 }}>
          <Box sx={{
            width: 7, height: 7, borderRadius: '50%',
            bgcolor: isHoje ? '#6366f1' : isPast ? '#f59e0b' : '#10b981',
            flexShrink: 0,
          }} />
          <Box>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, display: 'block', lineHeight: 1, fontSize: '0.68rem' }}>
              Corte de
            </Typography>
            <Typography variant="body2" sx={{
              fontWeight: 800,
              fontFamily: 'Outfit, sans-serif',
              color: isHoje ? theme.palette.primary.main : isPast ? '#f59e0b' : '#10b981',
              fontSize: '0.88rem',
            }}>
              {formatarData(dataRecebimento)}
            </Typography>
          </Box>
          {isHoje && (
            <Chip label="HOJE" size="small" sx={{
              height: 18, fontSize: '0.58rem', fontWeight: 800,
              background: 'linear-gradient(135deg,#6366f1,#4f46e5)', color: '#fff',
            }} />
          )}
          {isPast && !isHoje && (
            <Chip label="Passado" size="small" sx={{
              height: 18, fontSize: '0.58rem', fontWeight: 700,
              bgcolor: isDark ? '#374151' : '#e5e7eb', color: 'text.secondary',
            }} />
          )}
        </Box>

        <Divider orientation="vertical" flexItem sx={{ mx: 0.5, height: 28 }} />

        {/* Métricas do sub-grupo */}
        <Box sx={{ display: 'flex', gap: 3, flexGrow: 1, flexWrap: 'wrap', alignItems: 'center' }}>
          {podeVerFinanceiro && (
            <Box>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.65rem', display: 'block' }}>
                Comissões
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 800, color: '#10b981', fontFamily: 'Outfit, sans-serif', fontSize: '0.82rem' }}>
                {formatarMoeda(totalComissoes)}
              </Typography>
            </Box>
          )}
          <Box>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.65rem', display: 'block' }}>
              Crédito
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary', fontFamily: 'Outfit, sans-serif', fontSize: '0.82rem' }}>
              {formatarMoeda(totalCredito)}
            </Typography>
          </Box>
          <Box>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.65rem', display: 'block' }}>
              Parcelas
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary', fontFamily: 'Outfit, sans-serif', fontSize: '0.82rem' }}>
              {itens.length}
            </Typography>
          </Box>
          {/* Breakdown por status com valor a receber */}
          <Box sx={{ ml: 1 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.62rem', display: 'block', mb: 0.3 }}>
              Por Status
            </Typography>
            <StatusValorRow totais={totaisStatus} />
          </Box>
        </Box>
      </Box>

      {/* Tabela do sub-grupo */}
      <Collapse in={open} timeout="auto" unmountOnExit>
        <TableContainer sx={{ overflowX: 'auto', width: '100%' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{
                  position: 'sticky',
                  left: 0,
                  zIndex: 12,
                  width: 36,
                  minWidth: 36,
                  maxWidth: 36,
                  bgcolor: stickyBgHeader,
                  py: 0.8,
                  px: 0.5,
                  textAlign: 'center',
                }}>
                  <Checkbox
                    size="small"
                    checked={itens.length > 0 && itens.every(i => selecionadas.includes(i.id))}
                    indeterminate={itens.some(i => selecionadas.includes(i.id)) && !itens.every(i => selecionadas.includes(i.id))}
                    onChange={(e) => onToggleSelecionarData(itens.map(i => i.id), e.target.checked)}
                    sx={{ p: 0.2 }}
                  />
                </TableCell>
                {colunas.map((col, index) => {
                  let stickySx = {};
                  if (index === 0) {
                    stickySx = {
                      position: 'sticky',
                      left: 36,
                      zIndex: 11,
                      width: 210,
                      minWidth: 210,
                      bgcolor: stickyBgHeader,
                    };
                  } else if (index === 1) { // Empresa
                    stickySx = {
                      position: 'sticky',
                      left: 246,
                      zIndex: 11,
                      width: 90,
                      minWidth: 90,
                      bgcolor: stickyBgHeader,
                    };
                  } else if (index === 2) { // Vendedor
                    stickySx = {
                      position: 'sticky',
                      left: 336, // 246 + 90
                      zIndex: 11,
                      width: 120,
                      minWidth: 120,
                      bgcolor: stickyBgHeader,
                    };
                  } else if (index === 3) { // Data Venda
                    stickySx = {
                      position: 'sticky',
                      left: 456, // 336 + 120
                      zIndex: 11,
                      width: 95,
                      minWidth: 95,
                      bgcolor: stickyBgHeader,
                      borderRight: `2px solid ${isDark ? '#334155' : '#cbd5e1'}`,
                    };
                  }
                  const isSortedActive = orderBy === col.field;
                  return (
                    <TableCell key={col.label} sx={{
                      fontWeight: 700, fontSize: '0.68rem', color: 'text.secondary',
                      bgcolor: isDark ? '#0a0e18' : '#f8fafc', textTransform: 'uppercase',
                      letterSpacing: '0.4px', whiteSpace: 'nowrap', py: 0.8,
                      pl: col.label === 'Cliente / PAC' ? 2 : undefined,
                      ...stickySx
                    }}>
                      <TableSortLabel
                        active={isSortedActive}
                        direction={isSortedActive ? order : 'asc'}
                        onClick={() => handleRequestSort(col.field)}
                        sx={{
                          '&.MuiTableSortLabel-root': {
                            color: isSortedActive ? 'text.primary' : 'inherit',
                          },
                          '&.MuiTableSortLabel-root:hover': {
                            color: 'text.primary',
                          },
                          '& .MuiTableSortLabel-icon': {
                            color: `${theme.palette.primary.main} !important`,
                          }
                        }}
                      >
                        {col.label}
                      </TableSortLabel>
                    </TableCell>
                  );
                })}
              </TableRow>
            </TableHead>
            <TableBody>
              {itensOrdenados
                .map((item, idx, arr) => {
                  const isFirstOfGroup = idx === 0 || item.cliente !== arr[idx - 1].cliente;
                  const isLastOfGroup  = idx === arr.length - 1 || item.cliente !== arr[idx + 1].cliente;
                  
                  const isLaranja = item.isEspelho;
                  const isAmarelo = !item.isEspelho && item.pagaForaCompetencia && item.statusParcela === 'Paga';
                  
                  const baseRowBg = bgCard && bgCard !== 'transparent' ? bgCard : (isDark ? '#111827' : '#ffffff');
                  
                  // Cores opacas sólidas para as sticky columns e para todas as células da linha
                  const rowBg = isLaranja 
                    ? (isDark ? '#563020' : '#FCE1CB') 
                    : isAmarelo 
                      ? (isDark ? '#4D4519' : '#FDF1C2') 
                      : baseRowBg;

                  const rowHoverBg = isLaranja 
                    ? (isDark ? '#6B3C28' : '#FBD1AE') 
                    : isAmarelo 
                      ? (isDark ? '#61561E' : '#FCEB9C') 
                      : (isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.04)');

                  return (
                    <TableRow
                      key={item.id}
                      hover
                      sx={{
                        bgcolor: `${rowBg} !important`,
                        '& > td': { 
                          bgcolor: `${rowBg} !important`, 
                          borderBottom: isLastOfGroup ? undefined : 'none' 
                        },
                        '&:last-child td': { border: 0 },
                        '&:hover': {
                          bgcolor: `${rowHoverBg} !important`,
                          '& > td': { bgcolor: `${rowHoverBg} !important` }
                        },
                        ...(isFirstOfGroup && idx > 0 ? {
                          '& td': { borderTop: `2px solid ${isDark ? '#1f2937' : '#e5e7eb'} !important` },
                        } : {}),
                      }}
                    >
                      {/* Checkbox de Linha com Fundo Sólido Opaco */}
                      <TableCell sx={{
                        position: 'sticky',
                        left: 0,
                        zIndex: 3,
                        bgcolor: rowBg,
                        width: 36,
                        minWidth: 36,
                        maxWidth: 36,
                        py: 0.8,
                        px: 0.5,
                        textAlign: 'center',
                      }}>
                        <Checkbox
                          size="small"
                          checked={selecionadas.includes(item.id)}
                          onChange={() => onToggleSelecionar(item.id)}
                          sx={{ p: 0.2 }}
                        />
                      </TableCell>
                      {/* Célula Cliente/PAC com Fundo Sólido Opaco */}
                      <TableCell
                        sx={{
                          py: 0.8, pl: 2, pr: 1.5,
                          borderBottom: isLastOfGroup ? undefined : 'none',
                          verticalAlign: 'top',
                          position: 'sticky',
                          left: 36,
                          zIndex: 3,
                          bgcolor: rowBg,
                          width: 210,
                          minWidth: 210,
                        }}
                      >
                        <Typography variant="body2" sx={{ fontWeight: 700, fontSize: '0.78rem' }}>{item.cliente}</Typography>
                        {item.pac && (
                          <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.65rem', display: 'block' }}>
                            PAC: {item.pac}
                          </Typography>
                        )}
                        <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.65rem', fontWeight: 600, display: 'block' }}>
                          {item.parcelaIndex === 1 && (!item.dataVenda || item.dataVenda.substring(0, 7) === item.grupoVisual) ? 'Venda' : 'Recorrência'}
                        </Typography>
                        {item.isEspelho && (
                           <Box sx={{ display: 'block', mt: 0.5 }}>
                             <Chip size="small" label={`Ref: ${item.dataVencimento.substring(5, 7)}/${item.dataVencimento.substring(0, 4)}`} sx={{ height: 16, fontSize: '0.55rem', bgcolor: 'rgba(139,92,246,0.12)', color: '#8b5cf6', fontWeight: 700 }} />
                           </Box>
                        )}
                      </TableCell>
                      {/* Célula Administradora com Fundo Sólido Opaco */}
                      <TableCell sx={{
                        py: 0.8,
                        position: 'sticky',
                        left: 246,
                        zIndex: 3,
                        bgcolor: rowBg,
                        width: 90,
                        minWidth: 90,
                        fontSize: '0.72rem',
                        fontWeight: 600,
                      }}>
                        {item.administradoraNome || '—'}
                      </TableCell>
                      {/* Célula Vendedor com Fundo Sólido Opaco */}
                      <TableCell sx={{
                        py: 0.8, fontSize: '0.75rem', color: 'text.secondary',
                        position: 'sticky',
                        left: 336,
                        zIndex: 3,
                        bgcolor: rowBg,
                        width: 120,
                        minWidth: 120,
                      }}>
                        {item.vendedorNome || '—'}
                      </TableCell>
                      {/* Célula Data Venda com Fundo Sólido Opaco */}
                      <TableCell sx={{
                        py: 0.8, fontSize: '0.75rem', whiteSpace: 'nowrap', color: 'text.secondary',
                        position: 'sticky',
                        left: 456,
                        zIndex: 3,
                        bgcolor: rowBg,
                        width: 95,
                        minWidth: 95,
                        borderRight: `2px solid ${theme.palette.mode === 'dark' ? '#334155' : '#cbd5e1'}`,
                      }}>
                        {item.dataVenda ? formatarData(item.dataVenda) : '—'}
                      </TableCell>
                      <TableCell sx={{ bgcolor: rowBg, py: 0.8, fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                        {formatarData(item.dataVencimento)}
                      </TableCell>
                      {/* Dt. Pagamento pelo Cliente */}
                      <TableCell sx={{ bgcolor: rowBg, py: 0.8, fontSize: '0.72rem', whiteSpace: 'nowrap' }}>
                        {item.dataPagamentoCliente ? (
                          <Box sx={{
                            display: 'inline-flex', alignItems: 'center', gap: 0.4,
                            px: 0.8, py: 0.2, borderRadius: 1,
                            bgcolor: 'rgba(16,185,129,0.1)', color: '#10b981',
                            fontWeight: 700, fontSize: '0.7rem'
                          }}>
                            {formatarData(item.dataPagamentoCliente)}
                          </Box>
                        ) : (
                          <Typography sx={{ color: 'text.disabled', fontSize: '0.72rem' }}>—</Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ bgcolor: rowBg, py: 0.8, fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap', color: 'text.primary' }}>
                        {formatarMoeda(item.valorVenda)}
                      </TableCell>
                      <TableCell sx={{ bgcolor: rowBg, py: 0.8, fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                        {formatarMoeda(item.valorParcela)}
                      </TableCell>
                      <TableCell sx={{ bgcolor: rowBg, py: 0.8, fontSize: '0.68rem', color: 'text.secondary' }}>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.2 }}>
                          <span>{item.tabela}</span>
                          {podeVerFinanceiro && item.percentualEfetivo != null && (
                            <Tooltip
                              title={labelOrigemRegra(item.origemRegra)}
                              arrow
                            >
                              <Typography
                                variant="caption"
                                sx={{
                                  fontSize: '0.62rem',
                                  fontWeight: 700,
                                  color: item.origemRegra === 'espelho' ? '#8b5cf6' : 'text.secondary',
                                  lineHeight: 1.1,
                                  width: 'fit-content',
                                }}
                              >
                                {item.origemRegra === 'espelho' ? 'Dif. ' : ''}
                                {formatarPercentualCurto(item.percentualEfetivo)}
                              </Typography>
                            </Tooltip>
                          )}
                        </Box>
                      </TableCell>
                      <TableCell sx={{ bgcolor: rowBg, py: 0.8 }}>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'flex-start' }}>
                          <StatusParcelaBadge status={item.statusParcela} dataCancelamento={item.dataCancelamento} />
                          {!item.isEspelho && item.pagaForaCompetencia && item.statusParcela === 'Paga' && (
                            <Chip size="small" label="Paga Atrasada" sx={{ height: 14, fontSize: '0.5rem', bgcolor: 'rgba(234,179,8,0.15)', color: '#eab308', fontWeight: 800 }} />
                          )}
                        </Box>
                      </TableCell>
                      <TableCell sx={{ bgcolor: rowBg, py: 0.8 }}>
                        <SituacaoRecebimentoBadge situacao={item.situacaoRecebimento} />
                      </TableCell>
                      {/* Dt. Recebimento da Comissão */}
                      <TableCell sx={{ bgcolor: rowBg, py: 0.8, fontSize: '0.72rem', whiteSpace: 'nowrap' }}>
                        {item.dataRelatorioRecebimento ? (
                          <Box sx={{
                            display: 'inline-flex', alignItems: 'center', gap: 0.4,
                            px: 0.8, py: 0.2, borderRadius: 1,
                            bgcolor: 'rgba(14,165,233,0.1)', color: '#0ea5e9',
                            fontWeight: 700, fontSize: '0.7rem'
                          }}>
                            {formatarData(item.dataRelatorioRecebimento)}
                          </Box>
                        ) : (
                          <Typography sx={{ color: 'text.disabled', fontSize: '0.72rem' }}>—</Typography>
                        )}
                      </TableCell>
                      {/* Relatório (Nº e Data) */}
                      <TableCell sx={{ bgcolor: rowBg, py: 0.8, fontSize: '0.72rem', whiteSpace: 'nowrap' }}>
                        {(() => {
                          const { numero: numRel, data: dataRel } = obterDadosRelatorioParcela(item);
                          if (!numRel && !dataRel) {
                            return <Typography sx={{ color: 'text.disabled', fontSize: '0.72rem' }}>—</Typography>;
                          }
                          return (
                            <Box sx={{ display: 'inline-flex', flexDirection: 'column', gap: 0.2, alignItems: 'flex-start' }}>
                              {numRel && (
                                <Box sx={{
                                  display: 'inline-flex', alignItems: 'center',
                                  px: 0.7, py: 0.15, borderRadius: 1,
                                  bgcolor: isDark ? 'rgba(99,102,241,0.16)' : 'rgba(99,102,241,0.1)',
                                  color: isDark ? '#a5b4fc' : '#4f46e5',
                                  fontWeight: 700, fontSize: '0.68rem', fontFamily: 'monospace',
                                }}>
                                  Nº {numRel}
                                </Box>
                              )}
                              {dataRel && (
                                <Typography sx={{ fontSize: '0.66rem', color: 'text.secondary', fontWeight: 600, pl: 0.2 }}>
                                  {formatarData(dataRel)}
                                </Typography>
                              )}
                            </Box>
                          );
                        })()}
                      </TableCell>
                      <TableCell sx={{ bgcolor: rowBg, py: 0.8, fontSize: '0.75rem', textAlign: 'center', color: 'text.secondary' }}>
                        <Box sx={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 0.3 }}>
                          <Typography variant="caption" sx={{ fontWeight: 700, fontSize: '0.75rem', color: 'text.primary' }}>
                            {item.parcelaIndex}/{item.qtdParcelas}
                          </Typography>
                          {item.parcelaIndex === 1 ? (
                            <Chip
                              label="1ª Parcela"
                              size="small"
                              sx={{
                                height: 17,
                                fontSize: '0.58rem',
                                fontWeight: 800,
                                bgcolor: isDark ? 'rgba(14,165,233,0.15)' : 'rgba(14,165,233,0.1)',
                                color: '#0ea5e9',
                                border: '1px solid rgba(14,165,233,0.3)',
                                px: 0.2
                              }}
                            />
                          ) : (
                            <Chip
                              label="Recorrência"
                              size="small"
                              sx={{
                                height: 17,
                                fontSize: '0.58rem',
                                fontWeight: 700,
                                bgcolor: isDark ? 'rgba(168,85,247,0.12)' : 'rgba(168,85,247,0.08)',
                                color: '#a855f7',
                                border: '1px solid rgba(168,85,247,0.25)',
                                px: 0.2
                              }}
                            />
                          )}
                        </Box>
                      </TableCell>
                      {podeVerFinanceiro && (
                        <TableCell sx={{ py: 0.8, fontWeight: 800, color: '#10b981', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.6 }}>
                            <span>{formatarMoeda(item.comissao)}</span>
                            {item.precisaRecalcular &&
                              !item.isEspelho &&
                              onRecalcularComissao &&
                              podeEditarFinanceiro &&
                              (!isEmpresaFilhaView || item.origemRegraRecalculo === 'filha') && (
                                <Tooltip
                                  title={`${labelOrigemRegra(item.origemRegraRecalculo)} atualizada: ${formatarMoeda(item.comissaoGravadaRegra ?? item.comissao)} → ${formatarMoeda(item.comissaoEsperadaRegra ?? item.comissao)} (${(item.diferencaRegra ?? 0) >= 0 ? '+' : ''}${formatarMoeda(item.diferencaRegra ?? 0)}). Clique para recalcular.`}
                                  arrow
                                >
                                  <IconButton
                                    size="small"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onRecalcularComissao(item);
                                    }}
                                    sx={{
                                      p: 0.35,
                                      color: '#f59e0b',
                                      bgcolor: isDark ? 'rgba(245,158,11,0.16)' : 'rgba(245,158,11,0.12)',
                                      border: '1px solid rgba(245,158,11,0.4)',
                                      '&:hover': {
                                        bgcolor: isDark ? 'rgba(245,158,11,0.28)' : 'rgba(245,158,11,0.22)',
                                      },
                                    }}
                                  >
                                    <SyncIcon sx={{ fontSize: 14 }} />
                                  </IconButton>
                                </Tooltip>
                              )}
                          </Box>
                        </TableCell>
                      )}
                      <TableCell sx={{ py: 0.8, textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.3 }}>
                          {/* Botão: Registrar Pagamento do Cliente (→ Paga) */}
                          {podeEditarFinanceiro && podeReceberParcelas && item.statusParcela !== 'Paga' && item.statusParcela !== 'Cancelada' && !item.isEspelho && (
                            <Tooltip title={`Registrar pagamento do cliente`}>
                              <IconButton
                                size="small"
                                onClick={() => onMarcarPaga?.(item)}
                                sx={{
                                  p: 0.4,
                                  color: '#10b981',
                                  '&:hover': { bgcolor: 'rgba(16,185,129,0.12)' }
                                }}
                              >
                                <AttachMoneyIcon sx={{ fontSize: 16 }} />
                              </IconButton>
                            </Tooltip>
                          )}
                          {/* Desfazer Pagamento (Master) */}
                          {podeEditarFinanceiro && item.statusParcela === 'Paga' && !item.isEspelho && isMaster && (
                            <Tooltip title="Desfazer pagamento">
                              <IconButton
                                size="small"
                                onClick={() => onDesfazerPaga?.(item)}
                                sx={{
                                  p: 0.4,
                                  color: '#f43f5e',
                                  '&:hover': { bgcolor: 'rgba(244,63,94,0.12)' }
                                }}
                              >
                                <RemoveCircleOutlinedIcon sx={{ fontSize: 16 }} />
                              </IconButton>
                            </Tooltip>
                          )}
                          {/* Indicador visual quando já está Paga mas não Recebida */}
                          {podeEditarFinanceiro && podeReceberParcelas && item.statusParcela === 'Paga' && item.situacaoRecebimento !== 'Recebida' && !item.isEspelho && (
                            <Tooltip title={`Registrar recebimento da comissão`}>
                              <IconButton
                                size="small"
                                onClick={() => onMarcarRecebida?.(item)}
                                sx={{
                                  p: 0.4,
                                  color: '#0ea5e9',
                                  '&:hover': { bgcolor: 'rgba(14,165,233,0.12)' }
                                }}
                              >
                                <ReceiptIcon sx={{ fontSize: 16 }} />
                              </IconButton>
                            </Tooltip>
                          )}
                          {/* Indicador visual quando Recebida */}
                          {item.situacaoRecebimento === 'Recebida' && (
                            <Tooltip title={`Comissão recebida${item.dataRelatorioRecebimento ? ` em ${formatarData(item.dataRelatorioRecebimento)}` : ''}${item.numeroRelatorioRecebimento ? ` · Rel: ${item.numeroRelatorioRecebimento}` : ''}${item.notaFiscalRecebimento ? ` · NF: ${item.notaFiscalRecebimento}` : ''}`}>
                              <Box sx={{
                                display: 'inline-flex', alignItems: 'center', px: 0.6, py: 0.2,
                                borderRadius: 1, bgcolor: 'rgba(14,165,233,0.1)', color: '#0ea5e9'
                              }}>
                                <CheckCircleIcon sx={{ fontSize: 14 }} />
                              </Box>
                            </Tooltip>
                          )}
                          {/* Desfazer Recebimento (Master) */}
                          {podeEditarFinanceiro && item.situacaoRecebimento === 'Recebida' && !item.isEspelho && isMaster && (
                            <Tooltip title="Desfazer recebimento">
                              <IconButton
                                size="small"
                                onClick={() => onDesfazerRecebida?.(item)}
                                sx={{
                                  p: 0.4,
                                  color: '#f43f5e',
                                  '&:hover': { bgcolor: 'rgba(244,63,94,0.12)' }
                                }}
                              >
                                <RemoveCircleOutlinedIcon sx={{ fontSize: 16 }} />
                              </IconButton>
                            </Tooltip>
                          )}
                          {/* Botão Estornar Parcela */}
                          {podeEditarFinanceiro && ['A vencer', 'Vencida', 'Paga', 'Recebida'].includes(item.statusParcela) && !item.isEspelho && (
                            <Tooltip title="Estornar esta parcela e cancelar as futuras">
                              <IconButton
                                size="small"
                                onClick={() => onEstornarParcela?.(item)}
                                sx={{
                                  p: 0.4,
                                  color: '#f59e0b',
                                  '&:hover': { bgcolor: 'rgba(245,158,11,0.12)' }
                                }}
                              >
                                <AutorenewIcon sx={{ fontSize: 16 }} />
                              </IconButton>
                            </Tooltip>
                          )}
                          {/* Botão Cancelar Parcela (A vencer / Vencida) */}
                          {podeEditarFinanceiro && (item.statusParcela === 'A vencer' || item.statusParcela === 'Vencida') && !item.isEspelho && (
                            <Tooltip title="Cancelar esta parcela e as futuras">
                              <IconButton
                                size="small"
                                onClick={() => onCancelarParcela?.(item)}
                                sx={{
                                  p: 0.4,
                                  color: '#ef4444',
                                  '&:hover': { bgcolor: 'rgba(239,68,68,0.12)' }
                                }}
                              >
                                <BlockIcon sx={{ fontSize: 16 }} />
                              </IconButton>
                            </Tooltip>
                          )}
                          {/* Desfazer Cancelamento (Master) */}
                          {podeEditarFinanceiro && ['Cancelada', 'Estornada'].includes(item.statusParcela) && !item.isEspelho && isMaster && (
                            <Tooltip title="Desfazer cancelamento">
                              <IconButton
                                size="small"
                                onClick={() => onDesfazerCancelar?.(item)}
                                sx={{
                                  p: 0.4,
                                  color: '#f97316',
                                  '&:hover': { bgcolor: 'rgba(249,115,22,0.12)' }
                                }}
                              >
                                <RemoveCircleOutlinedIcon sx={{ fontSize: 16 }} />
                              </IconButton>
                            </Tooltip>
                          )}
                          {/* Botão Editar Venda */}
                          {podeEditarFinanceiro && permissoes?.editarVendas && (
                            <Tooltip title="Editar venda">
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => onEditarVenda?.(item.vendaId)}
                                sx={{ p: 0.4, '&:hover': { bgcolor: 'rgba(99,102,241,0.12)' } }}
                              >
                                <EditIcon sx={{ fontSize: 16 }} />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })}
            </TableBody>
          </Table>
        </TableContainer>
      </Collapse>
    </Box>
  );
};

// ──────────────────────────────────────────────────────────
// Sub-componente: Linha do grupo (accordion)
// ──────────────────────────────────────────────────────────

const GrupoRecebimento = ({
  grupo,
  isAtual,
  isPast,
  onEditarVenda,
  onMarcarPaga,
  onMarcarRecebida,
  onDesfazerPaga,
  onDesfazerRecebida,
  onCancelarParcela,
    onEstornarParcela,
  onDesfazerCancelar,
  onRecalcularComissao,
  permissoes,
  isMaster,
  isEmpresaFilhaView = false,
  podeVerFinanceiro,
  podeEditarFinanceiro = true,
  podeReceberParcelas = true,
  filtrosAtivos,
  empresas = [],
}: {
  grupo: GrupoPeriodo;
  isAtual: boolean;
  isPast: boolean;
  onEditarVenda?: (vendaId: string) => void;
  onMarcarPaga?: (item: ParcelaLinha) => void;
  onMarcarRecebida?: (item: ParcelaLinha) => void;
  onDesfazerPaga?: (item: ParcelaLinha) => void;
  onDesfazerRecebida?: (item: ParcelaLinha) => void;
  onCancelarParcela?: (item: ParcelaLinha) => void;
    onEstornarParcela?: (item: ParcelaLinha) => void;
  onDesfazerCancelar?: (item: ParcelaLinha) => void;
  onRecalcularComissao?: (item: ParcelaLinha) => void;
  permissoes?: UserPermissions;
  isMaster?: boolean;
  isEmpresaFilhaView?: boolean;
  podeVerFinanceiro?: boolean;
  podeEditarFinanceiro?: boolean;
  podeReceberParcelas?: boolean;
  filtrosAtivos?: string;
  empresas?: Empresa[];
}) => {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const isDark = theme.palette.mode === 'dark';

  const [selecionados, setSelecionados] = useState<string[]>(() => grupo.itens.map(i => i.id));
  const idsGrupoKey = useMemo(() => grupo.itens.map((i) => i.id).join('|'), [grupo.itens]);

  useEffect(() => {
    setSelecionados(grupo.itens.map((i) => i.id));
  }, [idsGrupoKey]);

  const handleToggleSelecionar = (id: string) => {
    setSelecionados(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleToggleSelecionarData = (ids: string[], marcar: boolean) => {
    if (marcar) {
      setSelecionados(prev => [...new Set([...prev, ...ids])]);
    } else {
      setSelecionados(prev => prev.filter(x => !ids.includes(x)));
    }
  };

  const handleToggleSelecionarTodosMes = (marcar: boolean) => {
    if (marcar) {
      setSelecionados(grupo.itens.map(i => i.id));
    } else {
      setSelecionados([]);
    }
  };

  const handleExportarPDF = (e: React.MouseEvent) => {
    e.stopPropagation();
    const itensParaExportar = grupo.itens.filter(i => selecionados.includes(i.id));
    if (itensParaExportar.length === 0) {
      alert('Selecione pelo menos um registro para exportar.');
      return;
    }

    // Ordenar itensParaExportar por Data da Venda (mais antiga no topo)
    itensParaExportar.sort((a, b) => {
      const da = a.dataVenda || '';
      const db = b.dataVenda || '';
      if (da < db) return -1;
      if (da > db) return 1;
      return 0;
    });

    const totalComissoes = itensParaExportar.reduce((acc, i) => acc + (i.isEspelho ? 0 : i.comissao), 0);
    const pacsUnicos = new Set<string>();
    let totalCredito = 0;
    itensParaExportar.forEach(i => {
      if (!i.isEspelho && !i.isVendaEspelho && !pacsUnicos.has(i.vendaId)) {
        pacsUnicos.add(i.vendaId);
        totalCredito += i.valorVenda;
      }
    });

    exportarRecebimentosParaPDF(
      formatarMesAno(grupo.mesPeriodo + '-01'),
      itensParaExportar,
      { totalComissoes, totalCredito },
      filtrosAtivos || 'Nenhum',
      empresas
    );
  };

  const bgCard = isAtual
    ? (isDark ? 'rgba(99,102,241,0.14)' : 'rgba(99,102,241,0.07)')
    : isPast
    ? (isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)')
    : (isDark ? '#111827' : '#ffffff');

  const borderColor = isAtual
    ? '#6366f1'
    : (isDark ? '#1f2937' : '#e5e7eb');

  const datasUnicas = [...new Set(grupo.itens.map((i) => i.dataPrevisaoRecebimento))].sort();

  // Indicadores de Vendas Novas (pela Data da Venda no mês) vs Recorrência do Mês
  const totalNovasVendasComissao = grupo.totalComissaoVendas;
  const totalNovasVendasCredito = grupo.totalCreditoVendas;
  const qtdNovasVendas = grupo.qtdNovasVendas;

  const itensRecorrencia = useMemo(
    () => grupo.itens.filter(i => !i.isEspelho && (i.parcelaIndex > 1 || (i.dataVenda && i.dataVenda.substring(0, 7) !== grupo.mesPeriodo))),
    [grupo.itens, grupo.mesPeriodo]
  );
  const totalRecorrenciaComissao = useMemo(() => itensRecorrencia.reduce((acc, i) => acc + i.comissao, 0), [itensRecorrencia]);
  const totalRecorrenciaCredito = grupo.totalCreditoRecorrencia;
  const qtdRecorrencia = itensRecorrencia.length;

  return (
    <Paper
      elevation={0}
      sx={{
        border: `1px solid ${borderColor}`,
        borderRadius: 2.5,
        overflow: 'hidden',
        bgcolor: bgCard,
        transition: 'all 0.2s',
        boxShadow: isAtual ? '0 4px 20px rgba(99,102,241,0.2)' : 'none',
      }}
    >
      {/* Header do grupo */}
      <Box
        onClick={() => setOpen(!open)}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          px: 2,
          py: 1.2,
          cursor: 'pointer',
          flexWrap: 'nowrap',
          overflowX: 'auto',
          '&:hover': { bgcolor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' },
        }}
      >
        <IconButton size="small" sx={{ p: 0.25, color: 'text.secondary', flexShrink: 0 }}>
          {open ? <KeyboardArrowDownIcon fontSize="small" /> : <KeyboardArrowRightIcon fontSize="small" />}
        </IconButton>

        <Checkbox
          size="small"
          checked={grupo.itens.length > 0 && grupo.itens.every(i => selecionados.includes(i.id))}
          indeterminate={grupo.itens.some(i => selecionados.includes(i.id)) && !grupo.itens.every(i => selecionados.includes(i.id))}
          onChange={(e) => handleToggleSelecionarTodosMes(e.target.checked)}
          onClick={(e) => e.stopPropagation()}
          sx={{ mr: 0.5, p: 0.25, flexShrink: 0 }}
        />

        {/* Mês de recebimento */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 'auto', flexShrink: 0 }}>
          <Box sx={{
            p: 0.6, borderRadius: 1.5,
            background: isAtual ? 'linear-gradient(135deg,#6366f1,#4f46e5)' : (isDark ? '#1f2937' : '#f1f5f9'),
            color: isAtual ? '#fff' : 'text.secondary',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <CalendarMonthIcon sx={{ fontSize: 16 }} />
          </Box>
          <Box>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.65rem', display: 'block', lineHeight: 1, whiteSpace: 'nowrap' }}>
              Mês de Vencimento
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 800, color: isAtual ? theme.palette.primary.main : 'text.primary', fontFamily: 'Outfit, sans-serif', fontSize: '0.92rem', whiteSpace: 'nowrap' }}>
              {formatarMesAno(grupo.mesPeriodo + '-01')}
            </Typography>
          </Box>
          {isAtual && (
            <Chip label="MÊS ATUAL" size="small" sx={{
              ml: 0.5, height: 18, fontSize: '0.58rem', fontWeight: 800,
              background: 'linear-gradient(135deg,#6366f1,#4f46e5)', color: '#fff',
              letterSpacing: '0.4px', flexShrink: 0
            }} />
          )}
          {isPast && (
            <Chip label="Passado" size="small" sx={{
              ml: 0.5, height: 18, fontSize: '0.58rem', fontWeight: 700,
              bgcolor: isDark ? '#374151' : '#e5e7eb', color: 'text.secondary', flexShrink: 0
            }} />
          )}
        </Box>

        {/* Datas de recebimento do mês */}
        <Box sx={{ display: { xs: 'none', lg: 'flex' }, flexDirection: 'column', minWidth: 'auto', flexShrink: 0 }}>
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.65rem', whiteSpace: 'nowrap' }}>
            Datas de Corte
          </Typography>
          <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.primary', fontSize: '0.72rem', whiteSpace: 'nowrap' }}>
            {datasUnicas.map(formatarData).join(' · ')}
          </Typography>
        </Box>

        <Divider orientation="vertical" flexItem sx={{ mx: 0.2, flexShrink: 0 }} />

        {/* Métricas resumidas com Vendas do Mês e Recorrência em 1 única linha */}
        <Box sx={{ display: 'flex', gap: 1.8, flexGrow: 1, flexWrap: 'nowrap', alignItems: 'center' }}>
          {podeVerFinanceiro && (
            <Box sx={{ flexShrink: 0 }}>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.65rem', display: 'block', whiteSpace: 'nowrap' }}>
                Comissões a Receber
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 800, color: '#10b981', fontFamily: 'Outfit, sans-serif', fontSize: '0.92rem', whiteSpace: 'nowrap' }}>
                {formatarMoeda(grupo.totalComissoes)}
              </Typography>
            </Box>
          )}


          <Box sx={{ flexShrink: 0 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.65rem', display: 'block', whiteSpace: 'nowrap' }}>
              Qtd.
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 800, color: 'text.primary', fontFamily: 'Outfit, sans-serif', fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
              {grupo.qtdParcelas}
            </Typography>
          </Box>

          {/* Crédito: Vendas Novas */}
          {grupo.totalCreditoVendas > 0 && (
            <Tooltip title={`Crédito das vendas novas (1ª parcela) do mês`}>
              <Box sx={{
                display: 'flex', flexDirection: 'column',
                p: '3px 8px', borderRadius: 1.5, flexShrink: 0,
                bgcolor: isDark ? 'rgba(14,165,233,0.1)' : 'rgba(14,165,233,0.07)',
                border: `1px solid ${isDark ? 'rgba(14,165,233,0.25)' : 'rgba(14,165,233,0.2)'}`,
              }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4 }}>
                  <FlashOnIcon sx={{ fontSize: 11, color: '#0ea5e9' }} />
                  <Typography variant="caption" sx={{ color: '#0ea5e9', fontWeight: 800, fontSize: '0.58rem', textTransform: 'uppercase', letterSpacing: '0.3px', whiteSpace: 'nowrap' }}>
                    Crédito Vendas
                  </Typography>
                </Box>
                <Typography variant="body2" sx={{ fontWeight: 800, color: '#0ea5e9', fontFamily: 'Outfit, sans-serif', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                  {formatarMoeda(grupo.totalCreditoVendas)}
                </Typography>
              </Box>
            </Tooltip>
          )}

          {/* Crédito: Recorrência */}
          {grupo.totalCreditoRecorrencia > 0 && (
            <Tooltip title={`Crédito da recorrência (2ª parcela em diante) do mês`}>
              <Box sx={{
                display: 'flex', flexDirection: 'column',
                p: '3px 8px', borderRadius: 1.5, flexShrink: 0,
                bgcolor: isDark ? 'rgba(168,85,247,0.1)' : 'rgba(168,85,247,0.07)',
                border: `1px solid ${isDark ? 'rgba(168,85,247,0.25)' : 'rgba(168,85,247,0.2)'}`,
              }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4 }}>
                  <AutorenewIcon sx={{ fontSize: 11, color: '#a855f7' }} />
                  <Typography variant="caption" sx={{ color: '#a855f7', fontWeight: 800, fontSize: '0.58rem', textTransform: 'uppercase', letterSpacing: '0.3px', whiteSpace: 'nowrap' }}>
                    Crédito Recorr.
                  </Typography>
                </Box>
                <Typography variant="body2" sx={{ fontWeight: 800, color: '#a855f7', fontFamily: 'Outfit, sans-serif', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                  {formatarMoeda(grupo.totalCreditoRecorrencia)}
                </Typography>
              </Box>
            </Tooltip>
          )}

          {/* Indicador: Vendas do Mês (1ª Parcela) */}
          <Tooltip title={`Vendas do Mês: ${qtdNovasVendas} contrato(s) com crédito total de ${formatarMoeda(totalNovasVendasCredito)}`}>
            <Box sx={{
              display: 'flex',
              flexDirection: 'column',
              p: '3px 8px',
              borderRadius: 1.5,
              bgcolor: isDark ? 'rgba(14, 165, 233, 0.12)' : 'rgba(14, 165, 233, 0.08)',
              border: `1px solid ${isDark ? 'rgba(14, 165, 233, 0.3)' : 'rgba(14, 165, 233, 0.25)'}`,
              flexShrink: 0
            }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4 }}>
                <FlashOnIcon sx={{ fontSize: 12, color: '#0ea5e9' }} />
                <Typography variant="caption" sx={{ color: '#0ea5e9', fontWeight: 800, fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.3px', whiteSpace: 'nowrap' }}>
                  Vendas do Mês ({qtdNovasVendas})
                </Typography>
              </Box>
              {podeVerFinanceiro && (
                <Typography variant="body2" sx={{ fontWeight: 800, color: '#0ea5e9', fontFamily: 'Outfit, sans-serif', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                  {formatarMoeda(totalNovasVendasComissao)}
                </Typography>
              )}
            </Box>
          </Tooltip>

          {/* Indicador: Recorrência da Carteira (2ª Parcela em diante) */}
          <Tooltip title={`Recorrência da Carteira: ${qtdRecorrencia} parcela(s) com crédito de ${formatarMoeda(totalRecorrenciaCredito)}`}>
            <Box sx={{
              display: 'flex',
              flexDirection: 'column',
              p: '3px 8px',
              borderRadius: 1.5,
              bgcolor: isDark ? 'rgba(168, 85, 247, 0.12)' : 'rgba(168, 85, 247, 0.08)',
              border: `1px solid ${isDark ? 'rgba(168, 85, 247, 0.3)' : 'rgba(168, 85, 247, 0.25)'}`,
              flexShrink: 0
            }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4 }}>
                <AutorenewIcon sx={{ fontSize: 12, color: '#a855f7' }} />
                <Typography variant="caption" sx={{ color: '#a855f7', fontWeight: 800, fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.3px', whiteSpace: 'nowrap' }}>
                  Recorrência ({qtdRecorrencia})
                </Typography>
              </Box>
              {podeVerFinanceiro && (
                <Typography variant="body2" sx={{ fontWeight: 800, color: '#a855f7', fontFamily: 'Outfit, sans-serif', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                  {formatarMoeda(totalRecorrenciaComissao)}
                </Typography>
              )}
            </Box>
          </Tooltip>

          {/* Breakdown por status */}
          <Box sx={{ flexShrink: 0 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.62rem', display: 'block', mb: 0.2, whiteSpace: 'nowrap' }}>
              Por Status
            </Typography>
            <StatusValorRow totais={grupo.totaisStatus} />
          </Box>
        </Box>

        {/* Barra visual de composição */}
        <Box sx={{ display: { xs: 'none', lg: 'flex' }, alignItems: 'center', gap: 0.5 }}>
          {(['A receber', 'Recebida', 'Cancelada', 'Estornada'] as string[]).map((s) => {
            const count = grupo.itens.filter((i) => i.situacaoRecebimento === s || i.statusParcela === s).length;
            if (!count) return null;
            const colors: Record<string, string> = {
              'A receber': '#f97316', 'Recebida': '#0ea5e9', 'Cancelada': '#ef4444', 'Estornada': '#f59e0b'
            };
            return (
              <Tooltip key={s} title={`${s}: ${count}`}>
                <Box sx={{ px: 0.8, py: 0.3, borderRadius: 1, bgcolor: `${colors[s]}22`, color: colors[s], fontSize: '0.68rem', fontWeight: 700 }}>
                  {count}×{s.charAt(0)}
                </Box>
              </Tooltip>
            );
          })}
        </Box>

        {/* Ações do Grupo (Exportar PDF) */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ml: 1 }}>
          <Button
            variant="contained"
            color="error"
            size="small"
            startIcon={<PictureAsPdfIcon />}
            onClick={handleExportarPDF}
            sx={{
              textTransform: 'none',
              fontWeight: 700,
              fontSize: '0.75rem',
              py: 0.5,
              px: 1.5,
              borderRadius: 1.5,
              bgcolor: '#ef4444',
              '&:hover': { bgcolor: '#dc2626' }
            }}
          >
            PDF ({selecionados.length})
          </Button>
        </Box>
      </Box>

      {/* Sub-grupos por data de corte */}
      <Collapse in={open} timeout="auto" unmountOnExit>
        <Divider />
        <Box sx={{ display: 'flex', flexDirection: 'column' }}>
          {datasUnicas.map((dtPrev) => {
            const itensDaData = grupo.itens.filter((i) => i.dataPrevisaoRecebimento === dtPrev);
            const totalComissaoData = itensDaData.reduce((acc, i) => acc + (i.isEspelho ? 0 : i.comissao), 0);
            const pacsData = new Set<string>();
            let totalCreditoData = 0;
            itensDaData.forEach((i) => {
              if (!i.isEspelho && !i.isVendaEspelho && !pacsData.has(i.vendaId)) {
                pacsData.add(i.vendaId);
                totalCreditoData += i.valorVenda;
              }
            });
            return (
              <SubGrupoData
                key={dtPrev}
                dataRecebimento={dtPrev}
                itens={itensDaData}
                totalComissoes={totalComissaoData}
                totalCredito={totalCreditoData}
                bgCard={bgCard}
                selecionadas={selecionados}
                onToggleSelecionar={handleToggleSelecionar}
                onToggleSelecionarData={handleToggleSelecionarData}
                onEditarVenda={onEditarVenda}
                onMarcarPaga={onMarcarPaga}
                onMarcarRecebida={onMarcarRecebida}
                onDesfazerPaga={onDesfazerPaga}
                onDesfazerRecebida={onDesfazerRecebida}
                onCancelarParcela={onCancelarParcela}
                  onEstornarParcela={onEstornarParcela}
                onDesfazerCancelar={onDesfazerCancelar}
                onRecalcularComissao={onRecalcularComissao}
                permissoes={permissoes}
                isMaster={isMaster}
                isEmpresaFilhaView={isEmpresaFilhaView}
                podeVerFinanceiro={podeVerFinanceiro}
                podeEditarFinanceiro={podeEditarFinanceiro}
                podeReceberParcelas={podeReceberParcelas}
              />
            );
          })}
        </Box>
      </Collapse>
    </Paper>
  );
};

// ──────────────────────────────────────────────────────────
// Componente principal
// ──────────────────────────────────────────────────────────

interface RelatorioRecebimentosProps {
  
  vendas: LancamentoVenda[];
  clientes?: import('../types').Cliente[];
  vendedores?: Vendedor[];
  regras?: RegraMaster[];
  regrasMasterBase?: RegraMaster[];
  regrasFilha?: RegraFilha[];
  empresas?: Empresa[];
  empresaAtivaId?: string;
  empresaAtual?: Empresa;
  isEmpresaFilha?: boolean;
  dataInicio: string;
  dataFim: string;
  ciclos: Record<string, [number, number]>;
  onAtualizarVenda?: (venda: LancamentoVenda) => void;
  onAdicionarVenda?: (venda: LancamentoVenda) => void;
  onRecalcularComissaoVenda?: (vendaId: string, mesChave: string, escopo: EscopoRecalculo) => Promise<boolean>;
  onAbrirConciliacaoPdf?: () => void;
  administradoras?: Administradora[];
  permissoes?: UserPermissions;
  isMaster?: boolean;
  podeVerFinanceiro?: boolean;
  podeEditarFinanceiro?: boolean;
  podeReceberParcelas?: boolean;
}

export const RelatorioRecebimentos = ({
  vendas,
  clientes = [],
  vendedores = [],
  regras = [],
  regrasMasterBase,
  regrasFilha = [],
  empresas = [],
  empresaAtivaId,
  empresaAtual,
  isEmpresaFilha,
  dataInicio,
  dataFim,
  ciclos,
  onAtualizarVenda,
  onAdicionarVenda,
  onRecalcularComissaoVenda,
  onAbrirConciliacaoPdf,
  administradoras = [],
  permissoes,
  isMaster = false,
  podeVerFinanceiro = true,
  podeEditarFinanceiro = true,
  podeReceberParcelas,
}: RelatorioRecebimentosProps) => {
  const podeReceberEfetivo = podeReceberParcelas ?? Boolean(podeEditarFinanceiro && (permissoes?.receberParcelas ?? true));
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const hoje = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

  const [busca, setBusca] = useState('');
  const [buscaRelatorio, setBuscaRelatorio] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<string[]>([]); 
  // Filtro: 'Todos' | 'Vendas' | 'Recorrência'
  const [filtroTipo, setFiltroTipo] = useState<'Todos' | 'Vendas' | 'Recorrência'>('Todos');
  const [filtroDataPagamentoInicio, setFiltroDataPagamentoInicio] = useState('');
  const [filtroDataPagamentoFim, setFiltroDataPagamentoFim] = useState('');

  const [openNovaVenda, setOpenNovaVenda] = useState(false);
  const [openEditDialog, setOpenEditDialog] = useState(false);
  const [vendaEmEdicao, setVendaEmEdicao] = useState<LancamentoVenda | null>(null);
  const [snackbarMsg, setSnackbarMsg] = useState('');
  const [modalRecalculo, setModalRecalculo] = useState<{
    open: boolean;
    item: ParcelaLinha | null;
    escopo: EscopoRecalculo;
    salvando: boolean;
  }>({ open: false, item: null, escopo: 'adiante', salvando: false });

  const regrasBaseParaRecalculo = regrasMasterBase && regrasMasterBase.length > 0 ? regrasMasterBase : regras;

  const empresaAtualResolvida = useMemo(
    () => empresaAtual || (empresaAtivaId ? empresas.find((e) => e.id === empresaAtivaId) : undefined),
    [empresaAtual, empresaAtivaId, empresas]
  );
  const isFilhaEfetiva = Boolean(isEmpresaFilha || empresaAtualResolvida?.empresaMaeId);

  const vendasIsoladas = useMemo(() => {
    return vendas.filter((v) => {
      if (empresaAtivaId && (v.empresaId || 'emp_vertex') !== empresaAtivaId) return false;
      if (isFilhaEfetiva && v.isVendaEspelho) return false;
      return true;
    });
  }, [vendas, empresaAtivaId, isFilhaEfetiva]);

  const handleAbrirModalRecalculo = (item: ParcelaLinha) => {
    setModalRecalculo({
      open: true,
      item,
      escopo: 'adiante',
      salvando: false,
    });
  };

  const handleConfirmarRecalculo = async () => {
    if (!modalRecalculo.item || !onRecalcularComissaoVenda) return;
    setModalRecalculo((prev) => ({ ...prev, salvando: true }));
    try {
      const ok = await onRecalcularComissaoVenda(
        modalRecalculo.item.vendaId,
        modalRecalculo.item.mesReferencia,
        modalRecalculo.escopo
      );
      if (ok) {
        const labelEscopo =
          modalRecalculo.escopo === 'parcela'
            ? `parcela ${modalRecalculo.item.parcelaIndex}/${modalRecalculo.item.qtdParcelas}`
            : modalRecalculo.escopo === 'adiante'
            ? `parcela ${modalRecalculo.item.parcelaIndex}/${modalRecalculo.item.qtdParcelas} em diante`
            : 'toda a cota';
        setSnackbarMsg(`✅ Comissão recalculada (${labelEscopo}) para ${modalRecalculo.item.cliente}`);
        setModalRecalculo({ open: false, item: null, escopo: 'adiante', salvando: false });
      } else {
        setSnackbarMsg('⚠️ Não foi possível recalcular: regra base não encontrada.');
        setModalRecalculo((prev) => ({ ...prev, salvando: false }));
      }
    } catch (err: any) {
      console.error('Erro ao recalcular comissão:', err);
      setSnackbarMsg(`❌ Erro ao salvar recálculo no banco: ${err?.message || 'tente novamente'}`);
      setModalRecalculo((prev) => ({ ...prev, salvando: false }));
    }
  };

  const resumoModalRecalculo = useMemo(() => {
    if (!modalRecalculo.open || !modalRecalculo.item) return null;
    const venda = vendasIsoladas.find((v) => v.id === modalRecalculo.item!.vendaId);
    if (!venda) return null;
    return simularEscoposRecalculo(
      venda,
      modalRecalculo.item.mesReferencia,
      regrasBaseParaRecalculo,
      regrasFilha,
      empresas
    );
  }, [modalRecalculo.open, modalRecalculo.item, vendasIsoladas, regrasBaseParaRecalculo, regrasFilha, empresas]);

  // ── Modal: Registrar Pagamento do Cliente ──
  const [modalPaga, setModalPaga] = useState<{
    open: boolean;
    item: ParcelaLinha | null;
    dataPagamento: string;
  }>({ open: false, item: null, dataPagamento: new Date().toISOString().split('T')[0] });

  // ── Modal: Registrar Recebimento da Comissão ──
  const [modalRecebida, setModalRecebida] = useState<{
    open: boolean;
    item: ParcelaLinha | null;
    numeroRelatorio: string;
    dataRelatorio: string;
    notaFiscal: string;
  }>({ open: false, item: null, numeroRelatorio: '', dataRelatorio: new Date().toISOString().split('T')[0], notaFiscal: '' });

  // ── Modal: Cancelar Parcela ──
  const [modalEstornar, setModalEstornar] = useState<{
    open: boolean;
    item: ParcelaLinha | null;
    dataCancelamento: string;
  }>({ open: false, item: null, dataCancelamento: new Date().toISOString().split('T')[0] });

  const [modalCancelar, setModalCancelar] = useState<{
    open: boolean;
    item: ParcelaLinha | null;
    dataCancelamento: string;
  }>({ open: false, item: null, dataCancelamento: new Date().toISOString().split('T')[0] });

  const handleAbrirModalPaga = (item: ParcelaLinha) => {
    setModalPaga({ open: true, item, dataPagamento: new Date().toISOString().split('T')[0] });
  };

  const handleAbrirModalRecebida = (item: ParcelaLinha) => {
    setModalRecebida({
      open: true,
      item,
      numeroRelatorio: '',
      dataRelatorio: new Date().toISOString().split('T')[0],
      notaFiscal: '',
    });
  };

  const handleAbrirModalEstornar = (item: ParcelaLinha) => {
    setModalEstornar({ open: true, item, dataCancelamento: new Date().toISOString().split('T')[0] });
  };

  const handleConfirmarEstornar = async () => {
    const { item, dataCancelamento } = modalEstornar;
    if (!item || !onAtualizarVenda) return;
    const venda = vendas.find((v) => v.id === item.vendaId);
    if (!venda) return;

    // Estorna a parcela clicada e cancela todas as futuras não-pagas da mesma venda
    const todasChaves = Object.keys(venda.projecaoMensal).sort();
    const chavesCancelar = todasChaves.filter((m) => m >= item.mesReferencia);

    const novaProjecao = { ...venda.projecaoMensal };
    chavesCancelar.forEach((m) => {
      const cel = novaProjecao[m];
      if (cel && cel.status !== 'Paga' && cel.status !== 'Estornada') {
        const isCurrent = m === item.mesReferencia;
        novaProjecao[m] = { ...cel, status: (isCurrent ? 'Estornada' : 'Cancelada') as StatusParcela, dataCancelamento };
      }
    });

    const vendaAtualizada: LancamentoVenda = { ...venda, projecaoMensal: novaProjecao };
    try {
      await salvarVendaSupabase(vendaAtualizada);
      onAtualizarVenda(vendaAtualizada);
      setModalEstornar({ open: false, item: null, dataCancelamento: new Date().toISOString().split('T')[0] });
      setSnackbarMsg(`Parcela de ${item.cliente} estornada (e futuras canceladas).`);
    } catch (err: any) {
      console.error('Erro ao estornar parcela no Supabase:', err);
      const msg = err?.message || err?.details || JSON.stringify(err);
      setSnackbarMsg(`Erro no banco: ${msg.substring(0, 100)}`);
    }
  };

  const handleAbrirModalCancelar = (item: ParcelaLinha) => {
    setModalCancelar({ open: true, item, dataCancelamento: new Date().toISOString().split('T')[0] });
  };

  const handleConfirmarPaga = async () => {
    const { item, dataPagamento } = modalPaga;
    if (!item || !dataPagamento || !onAtualizarVenda) return;
    const venda = vendas.find((v) => v.id === item.vendaId);
    if (!venda) return;
    const celula = venda.projecaoMensal[item.mesReferencia];
    if (!celula) return;

    const novaCelula = { ...celula, status: 'Paga' as StatusParcela, dataPagamentoCliente: dataPagamento };
    const vendaAtualizada: LancamentoVenda = {
      ...venda,
      projecaoMensal: {
        ...venda.projecaoMensal,
        [item.mesReferencia]: novaCelula,
      },
    };
    
    try {
      await salvarVendaSupabase(vendaAtualizada);
      onAtualizarVenda(vendaAtualizada);
      setModalPaga({ open: false, item: null, dataPagamento: '' });
      setSnackbarMsg(`✅ Pagamento registrado para ${item.cliente}`);
    } catch (err: any) {
      console.error('Erro ao salvar no Supabase:', err);
      const msg = err?.message || err?.details || JSON.stringify(err);
      setSnackbarMsg(`❌ Erro no banco: ${msg.substring(0, 100)}`);
    }
  };

  const handleConfirmarRecebida = async () => {
    const { item, numeroRelatorio, dataRelatorio, notaFiscal } = modalRecebida;
    if (!item || !onAtualizarVenda) return;
    const venda = vendas.find((v) => v.id === item.vendaId);
    if (!venda) return;
    const celula = venda.projecaoMensal[item.mesReferencia];
    if (!celula) return;

    const novaCelula = {
      ...celula,
      recebida: true,
      numeroRelatorioRecebimento: numeroRelatorio,
      dataRelatorioRecebimento: dataRelatorio,
      notaFiscalRecebimento: notaFiscal,
    };

    const vendaAtualizada: LancamentoVenda = {
      ...venda,
      projecaoMensal: {
        ...venda.projecaoMensal,
        [item.mesReferencia]: novaCelula,
      },
    };

    try {
      await salvarVendaSupabase(vendaAtualizada);
      onAtualizarVenda(vendaAtualizada);
      setModalRecebida({ open: false, item: null, numeroRelatorio: '', dataRelatorio: '', notaFiscal: '' });
      setSnackbarMsg(`💰 Recebimento da comissão de ${item.cliente} registrado com sucesso!`);
    } catch (err: any) {
      console.error('Erro ao salvar no Supabase:', err);
      const msg = err?.message || err?.details || JSON.stringify(err);
      setSnackbarMsg(`❌ Erro no banco: ${msg.substring(0, 100)}`);
    }
  };

  const handleDesfazerPaga = async (item: ParcelaLinha) => {
    if (!window.confirm(`Deseja desfazer o pagamento da parcela ${item.parcelaIndex}/${item.qtdParcelas} de ${item.cliente}?`)) return;
    if (!onAtualizarVenda) return;
    const venda = vendas.find((v) => v.id === item.vendaId);
    if (!venda) return;
    const celula = venda.projecaoMensal[item.mesReferencia];
    if (!celula) return;

    const novaCelula = { ...celula, status: 'A vencer' as StatusParcela };
    delete novaCelula.dataPagamentoCliente;
    delete novaCelula.dataRecebimento; // Volta a usar default
    novaCelula.recebida = false;
    delete novaCelula.numeroRelatorioRecebimento;
    delete novaCelula.dataRelatorioRecebimento;
    delete novaCelula.notaFiscalRecebimento;

    const vendaAtualizada: LancamentoVenda = {
      ...venda,
      projecaoMensal: {
        ...venda.projecaoMensal,
        [item.mesReferencia]: novaCelula,
      },
    };

    try {
      await salvarVendaSupabase(vendaAtualizada);
      onAtualizarVenda(vendaAtualizada);
      setSnackbarMsg(`✅ Pagamento desfeito para ${item.cliente}`);
    } catch (err: any) {
      console.error('Erro ao desfazer pagamento no Supabase:', err);
      const msg = err?.message || err?.details || JSON.stringify(err);
      setSnackbarMsg(`❌ Erro no banco: ${msg.substring(0, 100)}`);
    }
  };

  const handleDesfazerRecebida = async (item: ParcelaLinha) => {
    if (!window.confirm(`Deseja desfazer o recebimento da comissão da parcela ${item.parcelaIndex}/${item.qtdParcelas} de ${item.cliente}?`)) return;
    if (!onAtualizarVenda) return;
    const venda = vendas.find((v) => v.id === item.vendaId);
    if (!venda) return;
    const celula = venda.projecaoMensal[item.mesReferencia];
    if (!celula) return;

    const novaCelula = { ...celula };
    delete novaCelula.recebida;
    delete novaCelula.numeroRelatorioRecebimento;
    delete novaCelula.dataRelatorioRecebimento;
    delete novaCelula.notaFiscalRecebimento;

    const vendaAtualizada: LancamentoVenda = {
      ...venda,
      projecaoMensal: {
        ...venda.projecaoMensal,
        [item.mesReferencia]: novaCelula,
      },
    };

    try {
      await salvarVendaSupabase(vendaAtualizada);
      onAtualizarVenda(vendaAtualizada);
      setSnackbarMsg(`✅ Recebimento desfeito para ${item.cliente}`);
    } catch (err: any) {
      console.error('Erro ao desfazer recebimento no Supabase:', err);
      const msg = err?.message || err?.details || JSON.stringify(err);
      setSnackbarMsg(`❌ Erro no banco: ${msg.substring(0, 100)}`);
    }
  };

  const handleConfirmarCancelar = async () => {
    const { item, dataCancelamento } = modalCancelar;
    if (!item || !onAtualizarVenda) return;
    const venda = vendas.find((v) => v.id === item.vendaId);
    if (!venda) return;

    // Cancela a parcela clicada e todas as futuras não-pagas da mesma venda
    const todasChaves = Object.keys(venda.projecaoMensal).sort();
    const chavesCancelar = todasChaves.filter((m) => m >= item.mesReferencia);

    const novaProjecao = { ...venda.projecaoMensal };
    chavesCancelar.forEach((m) => {
      const cel = novaProjecao[m];
      if (cel && cel.status !== 'Paga') {
        novaProjecao[m] = { ...cel, status: 'Cancelada' as StatusParcela, dataCancelamento };
      }
    });

    const vendaAtualizada: LancamentoVenda = { ...venda, projecaoMensal: novaProjecao };
    try {
      await salvarVendaSupabase(vendaAtualizada);
      onAtualizarVenda(vendaAtualizada);
      setModalCancelar({ open: false, item: null, dataCancelamento: new Date().toISOString().split('T')[0] });
      setSnackbarMsg(`🚫 Parcela(s) de ${item.cliente} cancelada(s) a partir de ${formatarMesAno(item.mesReferencia + '-01')}`);
    } catch (err: any) {
      console.error('Erro ao cancelar parcela no Supabase:', err);
      const msg = err?.message || err?.details || JSON.stringify(err);
      setSnackbarMsg(`❌ Erro no banco: ${msg.substring(0, 100)}`);
    }
  };

  const handleDesfazerCancelar = async (item: ParcelaLinha) => {
    if (!window.confirm(`Deseja desfazer o cancelamento da parcela ${item.parcelaIndex}/${item.qtdParcelas} de ${item.cliente}?`)) return;
    if (!onAtualizarVenda) return;
    const venda = vendas.find((v) => v.id === item.vendaId);
    if (!venda) return;
    const celula = venda.projecaoMensal[item.mesReferencia];
    if (!celula) return;

    const novaCelula = { ...celula, status: 'A vencer' as StatusParcela };
    delete novaCelula.dataCancelamento;
    const vendaAtualizada: LancamentoVenda = {
      ...venda,
      projecaoMensal: { ...venda.projecaoMensal, [item.mesReferencia]: novaCelula },
    };
    try {
      await salvarVendaSupabase(vendaAtualizada);
      onAtualizarVenda(vendaAtualizada);
      setSnackbarMsg(`✅ Cancelamento desfeito para ${item.cliente}`);
    } catch (err: any) {
      console.error('Erro ao desfazer cancelamento no Supabase:', err);
      const msg = err?.message || err?.details || JSON.stringify(err);
      setSnackbarMsg(`❌ Erro no banco: ${msg.substring(0, 100)}`);
    }
  };

  const handleEditarVenda = (vendaId: string) => {
    const v = vendas.find((item) => item.id === vendaId);
    if (v) {
      setVendaEmEdicao(v);
      setOpenEditDialog(true);
    }
  };

  const toggleFiltroStatus = (s: string) => {
    if (s === 'Todos') { setFiltroStatus([]); return; }
    setFiltroStatus((prev) =>
      prev.includes(s)
        ? prev.filter((x) => x !== s)
        : [...prev, s]
    );
  };

  // 1. Monta lista de parcelas com datas de previsão
  const parcelas = useMemo<ParcelaLinha[]>(() => {
    const lista: ParcelaLinha[] = [];

    vendasIsoladas.forEach((venda) => {
      if (venda.statusCliente === 'Cancelado') return;

      const todasParcelasVenda = Object.keys(venda.projecaoMensal)
        .filter((m) => { const c = venda.projecaoMensal[m]; return c && c.valorVenda > 0; })
        .sort();

      Object.entries(venda.projecaoMensal).forEach(([mesChave, celula]) => {
        if (!celula || !celula.valorVenda || celula.valorVenda <= 0) return;

        const statusParcela = obterStatusEfetivo(celula.status, celula.dataVencimento || `${mesChave}-15`);
        const situacaoRecebimento: 'A receber' | 'Recebida' | 'Estornada' = statusParcela === 'Estornada' ? 'Estornada' : celula.recebida ? 'Recebida' : 'A receber';

        if (filtroStatus.length > 0) {
          const selectedStatus = filtroStatus.filter(s => ['A vencer', 'Vencida', 'Paga', 'Cancelada', 'Estornada'].includes(s));
          const selectedRecebimento = filtroStatus.filter(s => ['A receber', 'Recebida', 'Estornada'].includes(s));

          if (selectedStatus.length > 0) {
            if (!selectedStatus.includes(statusParcela)) return;
          } else {
            if (['Cancelada', 'Estornada'].includes(statusParcela)) return;
          }

          if (selectedRecebimento.length > 0) {
            if (!selectedRecebimento.includes(situacaoRecebimento)) return;
          }
        } else {
          // Nenhum filtro = Todos (exceto canceladas)
          if (['Cancelada', 'Estornada'].includes(statusParcela)) return;
        }

        const dtVenc = celula.dataVencimento || `${mesChave}-15`;
        const dtPrev = calcularDataPrevisaoRecebimento(dtVenc, ciclos);

        if (!dtPrev) return;

        const parcelaIndex = todasParcelasVenda.indexOf(mesChave) + 1;

        // Filtro por busca
        const termoBusca = busca.toLowerCase();
        if (termoBusca && !(
          venda.cliente.toLowerCase().includes(termoBusca) ||
          (venda.pac || '').toLowerCase().includes(termoBusca) ||
          (venda.vendedorNome || '').toLowerCase().includes(termoBusca)
        )) return;

        // Filtro por número de relatório ADM ou de recebimento da parcela
        const termoRel = buscaRelatorio.trim().toLowerCase();
        if (termoRel) {
          const matchVendaRel = (venda.numeroRelatorio || '').toLowerCase().includes(termoRel);
          const matchParcelaRel = (celula.numeroRelatorioRecebimento || '').toLowerCase().includes(termoRel);
          if (!matchVendaRel && !matchParcelaRel) return;
        }

        const dtPag = statusParcela === 'Paga'
          ? (celula.dataRelatorioRecebimento || celula.dataPagamentoCliente || celula.dataRecebimento || celula.dataVencimento)
          : undefined;

        const mesVencimento = dtVenc.substring(0, 7);
        const mesPagamento = dtPag ? dtPag.substring(0, 7) : undefined;
        const pagaForaCompetencia = !!mesPagamento && (mesPagamento !== mesVencimento);

        const comissaoEfetivaInfo = obterComissaoEfetivaParcelaParaEmpresa(
          venda,
          celula,
          mesChave,
          regrasBaseParaRecalculo,
          regrasFilha,
          empresas
        );

        const infoRecalculo = analisarRecalculoParcela(
          venda,
          mesChave,
          regrasBaseParaRecalculo,
          regrasFilha,
          empresas
        );

        const origemRecalculo = infoRecalculo.regraEfetiva?.origem;
        const recalculoPermitidoEmpresa = !isFilhaEfetiva || origemRecalculo === 'filha';

        const linhaBase: Omit<ParcelaLinha, 'id' | 'grupoVisual' | 'isEspelho' | 'pagaForaCompetencia'> = {
          vendaId: venda.id,
          cliente: venda.cliente,
          pac: venda.pac || '',
          empresaId: venda.empresaId,
          administradoraNome: venda.administradoraNome || '',
          vendedorNome: venda.vendedorNome || '',
          segmento: venda.segmento,
          tabela: venda.tabela,
          dataVenda: venda.dataVenda || '',
          mesReferencia: mesChave,
          dataVencimento: dtVenc,
          dataPrevisaoRecebimento: dtPrev,
          comissao: comissaoEfetivaInfo.comissao,
          valorParcela: celula.valorParcela || venda.valorParcela,
          valorVenda: venda.valorVenda,
          statusParcela,
          situacaoRecebimento,
          parcelaIndex,
          qtdParcelas: venda.qtdParcelas,
          numeroRelatorio: celula.numeroRelatorioRecebimento || venda.numeroRelatorio,
          dataRelatorio: celula.dataRelatorioRecebimento || venda.dataRelatorio,
          dataPagamentoCliente: dtPag,
          numeroRelatorioRecebimento: celula.numeroRelatorioRecebimento,
          notaFiscalRecebimento: celula.notaFiscalRecebimento,
          dataRelatorioRecebimento: celula.recebida
            ? (celula.dataRelatorioRecebimento || celula.dataRecebimento)
            : undefined,
          dataCancelamento: celula.dataCancelamento,
          precisaRecalcular: recalculoPermitidoEmpresa ? infoRecalculo.precisaRecalcular : false,
          comissaoGravadaRegra: infoRecalculo.comissaoAtual,
          comissaoEsperadaRegra: infoRecalculo.comissaoEsperada,
          diferencaRegra: infoRecalculo.diferenca,
          origemRegra: comissaoEfetivaInfo.origemRegra,
          origemRegraRecalculo: origemRecalculo,
          percentualEfetivo: comissaoEfetivaInfo.percentualEfetivo,
          isVendaEspelho: Boolean(venda.isVendaEspelho),
        };

        // 1. Linha Original (Competência)
        let criarOriginal = true;

        if (dataInicio && dtVenc < dataInicio) criarOriginal = false;
        if (dataFim && dtVenc > dataFim) criarOriginal = false;

        if (filtroDataPagamentoInicio) {
          if (!dtPag || dtPag < filtroDataPagamentoInicio) criarOriginal = false;
        }
        if (filtroDataPagamentoFim) {
          if (!dtPag || dtPag > filtroDataPagamentoFim) criarOriginal = false;
        }

        // Filtro de tipo: Vendas (1ª parcela no próprio mês da venda) vs Recorrência (2ª em diante ou venda de mês anterior)
        const mesDaVenda = venda.dataVenda ? venda.dataVenda.substring(0, 7) : mesVencimento;
        const isVendaNoMesVencimento = parcelaIndex === 1 && mesDaVenda === mesVencimento;
        if (filtroTipo === 'Vendas' && !isVendaNoMesVencimento) criarOriginal = false;
        if (filtroTipo === 'Recorrência' && isVendaNoMesVencimento) criarOriginal = false;

        if (criarOriginal) {
          lista.push({
            ...linhaBase,
            id: `${venda.id}_${mesChave}`,
            grupoVisual: mesVencimento,
            isEspelho: false,
            pagaForaCompetencia,
          });
        }

        // 2. Linha Espelho (Caixa)
        if (pagaForaCompetencia && dtPag) {
          let criarEspelho = true;
          if (dataInicio && dtPag < dataInicio) criarEspelho = false;
          if (dataFim && dtPag > dataFim) criarEspelho = false;

          // Filtro de tipo também se aplica aos espelhos
          const isVendaNoMesPagamento = parcelaIndex === 1 && mesDaVenda === mesPagamento;
          if (filtroTipo === 'Vendas' && !isVendaNoMesPagamento) criarEspelho = false;
          if (filtroTipo === 'Recorrência' && isVendaNoMesPagamento) criarEspelho = false;

          if (criarEspelho) {
            lista.push({
              ...linhaBase,
              id: `${venda.id}_${mesChave}_espelho`,
              grupoVisual: mesPagamento,
              isEspelho: true,
              pagaForaCompetencia: true,
            });
          }
        }
      });
    });

    return lista;
  }, [vendasIsoladas, isFilhaEfetiva, regrasBaseParaRecalculo, regrasFilha, empresas, dataInicio, dataFim, ciclos, busca, buscaRelatorio, filtroStatus, filtroTipo, filtroDataPagamentoInicio, filtroDataPagamentoFim]);

  // 1.1 Vendas (1ª parcela) avaliadas pela Data da Venda (dataVenda) para o cálculo de "Vendas do Mês" e "Crédito de Vendas"
  const vendasPorDataVenda = useMemo(() => {
    if (filtroTipo === 'Recorrência') return [];

    const resultado: {
      vendaId: string;
      dataVenda: string;
      mesVenda: string;
      valorVenda: number;
      comissaoPrimeiraParcela: number;
      isVendaEspelho: boolean;
    }[] = [];

    vendasIsoladas.forEach((venda) => {
      if (venda.statusCliente === 'Cancelado') return;

      const todasParcelasVenda = Object.keys(venda.projecaoMensal)
        .filter((m) => { const c = venda.projecaoMensal[m]; return c && c.valorVenda > 0; })
        .sort();

      if (todasParcelasVenda.length === 0) return;

      const mesChave1 = todasParcelasVenda[0];
      const celula1 = venda.projecaoMensal[mesChave1];
      if (!celula1 || !celula1.valorVenda || celula1.valorVenda <= 0) return;

      const dtVenc1 = celula1.dataVencimento || `${mesChave1}-15`;
      const statusParcela1 = obterStatusEfetivo(celula1.status, dtVenc1);
      const situacaoRecebimento1: 'A receber' | 'Recebida' | 'Estornada' =
        statusParcela1 === 'Estornada' ? 'Estornada' : celula1.recebida ? 'Recebida' : 'A receber';

      if (filtroStatus.length > 0) {
        const selectedStatus = filtroStatus.filter(s => ['A vencer', 'Vencida', 'Paga', 'Cancelada', 'Estornada'].includes(s));
        const selectedRecebimento = filtroStatus.filter(s => ['A receber', 'Recebida', 'Estornada'].includes(s));

        if (selectedStatus.length > 0) {
          if (!selectedStatus.includes(statusParcela1)) return;
        } else {
          if (['Cancelada', 'Estornada'].includes(statusParcela1)) return;
        }

        if (selectedRecebimento.length > 0) {
          if (!selectedRecebimento.includes(situacaoRecebimento1)) return;
        }
      } else {
        if (['Cancelada', 'Estornada'].includes(statusParcela1)) return;
      }

      const termoBusca = busca.toLowerCase();
      if (termoBusca && !(
        venda.cliente.toLowerCase().includes(termoBusca) ||
        (venda.pac || '').toLowerCase().includes(termoBusca) ||
        (venda.vendedorNome || '').toLowerCase().includes(termoBusca)
      )) return;

      const termoRel = buscaRelatorio.trim().toLowerCase();
      if (termoRel) {
        const matchVendaRel = (venda.numeroRelatorio || '').toLowerCase().includes(termoRel);
        const matchParcelaRel = (celula1.numeroRelatorioRecebimento || '').toLowerCase().includes(termoRel);
        if (!matchVendaRel && !matchParcelaRel) return;
      }

      const dtPag1 = statusParcela1 === 'Paga'
        ? (celula1.dataRelatorioRecebimento || celula1.dataPagamentoCliente || celula1.dataRecebimento || celula1.dataVencimento)
        : undefined;

      if (filtroDataPagamentoInicio && (!dtPag1 || dtPag1 < filtroDataPagamentoInicio)) return;
      if (filtroDataPagamentoFim && (!dtPag1 || dtPag1 > filtroDataPagamentoFim)) return;

      const dtVenda = venda.dataVenda || dtVenc1;
      const mesVenda = dtVenda.substring(0, 7);

      const comissaoEfetiva1 = obterComissaoEfetivaParcelaParaEmpresa(
        venda,
        celula1,
        mesChave1,
        regrasBaseParaRecalculo,
        regrasFilha,
        empresas
      );

      resultado.push({
        vendaId: venda.id,
        dataVenda: dtVenda,
        mesVenda,
        valorVenda: venda.valorVenda,
        comissaoPrimeiraParcela: comissaoEfetiva1.comissao,
        isVendaEspelho: Boolean(venda.isVendaEspelho),
      });
    });

    return resultado;
  }, [vendasIsoladas, regrasBaseParaRecalculo, regrasFilha, empresas, busca, buscaRelatorio, filtroStatus, filtroTipo, filtroDataPagamentoInicio, filtroDataPagamentoFim]);


  // 2. Agrupa por grupoVisual (que é o Mês/Ano onde a linha deve aparecer)
  const grupos = useMemo<GrupoPeriodo[]>(() => {
    const mapa = new Map<string, GrupoPeriodo>();
    const pacsPorMes = new Map<string, Set<string>>(); // Controla PACs únicos por mês para o crédito

    parcelas.forEach((p) => {
      const key = p.grupoVisual; // Agrupamento por mês de visualização
      if (!mapa.has(key)) {
        mapa.set(key, {
          mesPeriodo: key,
          totalComissoes: 0,
          totalParcelas: 0,
          totalCreditoVendas: 0,
          totalComissaoVendas: 0,
          qtdNovasVendas: 0,
          totalCreditoRecorrencia: 0,
          qtdParcelas: 0,
          itens: [],
          totaisStatus: { aVencer: 0, vencida: 0, paga: 0, recebida: 0, cancelada: 0, estornada: 0, aReceber: 0, espelhoRecebido: 0, espelhoAReceber: 0, espelhoRecebidaReal: 0, pagaForaMes: 0 },
        });
        pacsPorMes.set(key, new Set<string>());
      }
      const g = mapa.get(key)!;
      const pacsDoMes = pacsPorMes.get(key)!;
      
      // Espelhos não somam no total base do mês para evitar duplicação.
      if (!p.isEspelho) {
        g.totalComissoes += p.comissao;
        g.qtdParcelas += 1;

        const mesDaVenda = p.dataVenda ? p.dataVenda.substring(0, 7) : p.grupoVisual;
        const isVendaDoProprioMes = p.parcelaIndex === 1 && mesDaVenda === key;
        
        // Garante que o crédito da cota (valorVenda) seja somado apenas 1x por PAC no mês (ignorando vendas espelho)
        if (!p.isVendaEspelho && !pacsDoMes.has(p.vendaId)) {
          pacsDoMes.add(p.vendaId);
          // Parcela de venda realizada em mês anterior ou 2ª+ parcela conta como Recorrência no mês de vencimento
          if (!isVendaDoProprioMes) {
            g.totalCreditoRecorrencia += p.valorVenda;
          }
          g.totalParcelas += p.valorVenda;
        }
      }
      
      g.itens.push(p);
    });

    // Contabiliza "Vendas do Mês" e "Crédito Vendas" no mês correspondente à Data da Venda (mesVenda)
    const pacsVendaPorMes = new Map<string, Set<string>>();
    vendasPorDataVenda.forEach((v) => {
      const g = mapa.get(v.mesVenda);
      if (!g) return;
      if (!v.isVendaEspelho) {
        if (!pacsVendaPorMes.has(v.mesVenda)) {
          pacsVendaPorMes.set(v.mesVenda, new Set<string>());
        }
        const pacsVenda = pacsVendaPorMes.get(v.mesVenda)!;
        if (!pacsVenda.has(v.vendaId)) {
          pacsVenda.add(v.vendaId);
          g.totalCreditoVendas += v.valorVenda;
        }
        g.qtdNovasVendas += 1;
      }
      g.totalComissaoVendas += v.comissaoPrimeiraParcela;
    });

    // Recalcula totais por status após montar os grupos
    const resultado = Array.from(mapa.values());
    resultado.forEach((g) => {
      g.totaisStatus = calcularTotaisStatus(g.itens);
    });

    return resultado.sort((a, b) => a.mesPeriodo.localeCompare(b.mesPeriodo));
  }, [parcelas, vendasPorDataVenda]);


  // 3. Totais gerais
  const totalComissoes = grupos.reduce((acc, g) => acc + g.totalComissoes, 0);
  const totalQtd = grupos.reduce((acc, g) => acc + g.qtdParcelas, 0);

  // Calcula o crédito total considerando PACs únicos (ignorando vendas espelho e espelhos de caixa)
  const totalCredito = useMemo(() => {
    const pacsUnicos = new Set<string>();
    let creditoUnico = 0;
    parcelas.forEach(p => {
      if (!p.isEspelho && !p.isVendaEspelho && !pacsUnicos.has(p.vendaId)) {
        pacsUnicos.add(p.vendaId);
        creditoUnico += p.valorVenda;
      }
    });
    return creditoUnico;
  }, [parcelas]);

  // Totais consolidados de Vendas do Mês (pela Data da Venda no período) vs Recorrência no período filtrado
  const totalNovasVendasGeral = useMemo(() => {
    const vendasNoPeriodo = vendasPorDataVenda.filter((v) => {
      if (dataInicio && v.dataVenda < dataInicio) return false;
      if (dataFim && v.dataVenda > dataFim) return false;
      return true;
    });
    const pacsUnicos = new Set<string>();
    let creditoUnico = 0;
    let qtdReais = 0;
    vendasNoPeriodo.forEach(v => {
      if (!v.isVendaEspelho) {
        if (!pacsUnicos.has(v.vendaId)) {
          pacsUnicos.add(v.vendaId);
          creditoUnico += v.valorVenda;
        }
        qtdReais += 1;
      }
    });
    return {
      comissao: vendasNoPeriodo.reduce((acc, v) => acc + v.comissaoPrimeiraParcela, 0),
      credito: creditoUnico,
      qtd: qtdReais
    };
  }, [vendasPorDataVenda, dataInicio, dataFim]);

  const totalRecorrenciaGeral = useMemo(() => {
    const itensRecorrentes = parcelas.filter(p => {
      if (p.isEspelho) return false;
      const mesDaVenda = p.dataVenda ? p.dataVenda.substring(0, 7) : p.grupoVisual;
      return p.parcelaIndex > 1 || mesDaVenda !== p.grupoVisual;
    });
    const pacsUnicos = new Set<string>();
    let creditoUnico = 0;
    itensRecorrentes.forEach(p => {
      if (!p.isVendaEspelho && !pacsUnicos.has(p.vendaId)) {
        pacsUnicos.add(p.vendaId);
        creditoUnico += p.valorVenda;
      }
    });
    return {
      comissao: itensRecorrentes.reduce((acc, p) => acc + p.comissao, 0),
      credito: creditoUnico,
      qtd: itensRecorrentes.length
    };
  }, [parcelas]);

  const totalCreditosVencidos = useMemo(() => {
    const itensVencidos = parcelas.filter(p => !p.isEspelho && !p.isVendaEspelho && p.statusParcela === 'Vencida');
    const pacsUnicos = new Set<string>();
    let creditoUnico = 0;
    itensVencidos.forEach(p => {
      if (!pacsUnicos.has(p.vendaId)) {
        pacsUnicos.add(p.vendaId);
        creditoUnico += p.valorVenda;
      }
    });
    return { credito: creditoUnico, qtd: pacsUnicos.size };
  }, [parcelas]);

  const totalCreditosCancelados = useMemo(() => {
    const itensCancelados = parcelas.filter(p => !p.isEspelho && !p.isVendaEspelho && ['Cancelada', 'Estornada'].includes(p.statusParcela));
    const pacsUnicos = new Set<string>();
    let creditoUnico = 0;
    itensCancelados.forEach(p => {
      if (!pacsUnicos.has(p.vendaId)) {
        pacsUnicos.add(p.vendaId);
        creditoUnico += p.valorVenda;
      }
    });
    return { credito: creditoUnico, qtd: pacsUnicos.size };
  }, [parcelas]);

  // 4. Próximo período com valor a receber
  const mesAtual = new Date().toISOString().substring(0, 7); // YYYY-MM
  const proximoPeriodo = grupos.find((g) => g.mesPeriodo >= mesAtual);
  const proximoValor = proximoPeriodo ? formatarMoeda(proximoPeriodo.totalComissoes) : '';
  const proximoLabel = proximoPeriodo ? formatarMesAno(proximoPeriodo.mesPeriodo + '-01') : '—';

  // Exportar CSV
  const exportarCSV = () => {
    const header = [
      'Data de Corte', 'Cliente', 'PAC', 'Empresa', 'Vendedor', 'Mês Ref.', 'Vencimento',
      'Valor da Cota', 'Valor Parcela',
      ...(podeVerFinanceiro ? ['Comissão'] : []),
      'Status Parcela', 'Recebimento', 'Parcela Nº',
    ];
    const rows = parcelas.filter((p) => !p.isEspelho).map((p) => [
      formatarData(p.dataPrevisaoRecebimento),
      p.cliente,
      p.pac,
      p.empresaId || 'emp_vertex',
      p.vendedorNome,
      formatarMesAno(p.mesReferencia),
      formatarData(p.dataVencimento),
      p.valorVenda.toFixed(2).replace('.', ','),
      p.valorParcela.toFixed(2).replace('.', ','),
      ...(podeVerFinanceiro ? [p.comissao.toFixed(2).replace('.', ',')] : []),
      p.statusParcela,
      p.situacaoRecebimento,
      `${p.parcelaIndex}/${p.qtdParcelas}`,
    ]);
    const csv = [header, ...rows].map((r) => r.join(';')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio_recebimentos_${hoje}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };


  const STATUS_CORES: Record<string, { active: string; border: string }> = {
    'Todos':      { active: theme.palette.primary.main, border: theme.palette.primary.main },
    'A vencer':   { active: '#3b82f6', border: '#3b82f6' },
    'Vencida':    { active: '#ef4444', border: '#ef4444' },
    'Paga':       { active: '#10b981', border: '#10b981' },
    'Cancelada':  { active: '#ef4444', border: '#ef4444' },
    'Estornada':  { active: '#f59e0b', border: '#f59e0b' },
    'A receber':  { active: '#f97316', border: '#f97316' },
    'Recebida':   { active: '#0ea5e9', border: '#0ea5e9' },
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>

      {/* ── Header ── */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
            <Typography variant="h5" sx={{ fontWeight: 800, fontFamily: 'Outfit, sans-serif', color: isDark ? '#f8fafc' : '#0f172a' }}>
              Relatório de Previsão de Recebimentos
            </Typography>
            {!podeEditarFinanceiro && (
              <Chip label="Modo Leitura Financeira" size="small" variant="outlined" sx={{ fontWeight: 600 }} />
            )}
          </Box>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
            Parcelas agrupadas por mês de vencimento · Período: {formatarData(dataInicio)} até {formatarData(dataFim)}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          {podeEditarFinanceiro && Boolean(onAbrirConciliacaoPdf) && (
            <Button
              variant="contained"
              size="small"
              startIcon={<UploadFileIcon />}
              onClick={() => onAbrirConciliacaoPdf?.()}
              sx={{
                borderRadius: 2,
                fontWeight: 700,
                fontFamily: 'Outfit, sans-serif',
                textTransform: 'none',
                fontSize: '0.85rem',
                py: 0.8,
                px: 2,
                background: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)',
                boxShadow: '0 4px 12px rgba(14, 165, 233, 0.3)',
                '&:hover': {
                  background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                  boxShadow: '0 6px 16px rgba(14, 165, 233, 0.4)',
                }
              }}
            >
              Importar / Conciliar PDF
            </Button>
          )}
          {onAdicionarVenda && (
            <Button
              variant="contained"
              size="small"
              startIcon={<AddIcon />}
              onClick={() => setOpenNovaVenda(true)}
              sx={{
                borderRadius: 2,
                fontWeight: 700,
                fontFamily: 'Outfit, sans-serif',
                textTransform: 'none',
                fontSize: '0.85rem',
                py: 0.8,
                px: 2,
                background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)',
                '&:hover': {
                  background: 'linear-gradient(135deg, #4f46e5 0%, #4338ca 100%)',
                  boxShadow: '0 6px 16px rgba(99, 102, 241, 0.4)',
                }
              }}
            >
              Nova Venda
            </Button>
          )}
          <Button
            variant="outlined"
            size="small"
            startIcon={<DownloadIcon />}
            onClick={exportarCSV}
            sx={{ borderRadius: 2, fontWeight: 600, textTransform: 'none', fontSize: '0.82rem', py: 0.8, px: 2 }}
          >
            Exportar CSV
          </Button>
        </Box>
      </Box>

      {/* ── KPIs ── */}
        {/* 📊 KPIs 📊 */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: '1fr 1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: 2 }}>
          {[
            {
              label: 'Total a Receber',
              value: formatarMoeda(totalComissoes),
              sub: `${totalQtd} parcela(s)`,
              icon: <AccountBalanceWalletIcon />,
              color: '#10b981',
              bg: 'rgba(16,185,129,0.12)',
              show: podeVerFinanceiro
            },
            {
              label: 'Vendas do Mês',
              value: formatarMoeda(totalNovasVendasGeral.comissao),
              sub: `${totalNovasVendasGeral.qtd} venda(s) novas`,
              icon: <FlashOnIcon />,
              color: '#0ea5e9',
              bg: 'rgba(14,165,233,0.12)',
              show: podeVerFinanceiro
            },
            {
              label: 'Crédito de Vendas',
              value: formatarMoeda(totalNovasVendasGeral.credito),
              sub: `${totalNovasVendasGeral.qtd} contrato(s)`,
              icon: <FlashOnIcon />,
              color: '#0284c7', // um tom diferente de azul
              bg: 'rgba(2,132,199,0.12)',
              show: true
            },
            {
              label: 'Recorrência Carteira',
              value: formatarMoeda(totalRecorrenciaGeral.credito),
              sub: `${totalRecorrenciaGeral.qtd} parcela(s) recorrentes`,
              icon: <AutorenewIcon />,
              color: '#a855f7',
              bg: 'rgba(168,85,247,0.12)',
              show: true
            },
            {
              label: 'Valor do Crédito',
              value: formatarMoeda(totalCredito),
              sub: 'Volume total',
              icon: <TrendingUpIcon />,
              color: '#6366f1',
              bg: 'rgba(99,102,241,0.12)',
              show: true
            },
            {
              label: 'Próximo Corte',
              value: proximoLabel,
              sub: proximoValor,
              icon: <CalendarMonthIcon />,
              color: '#f59e0b',
              bg: 'rgba(245,158,11,0.12)',
              show: true
            },
            {
              label: 'Créditos Vencidos',
              value: formatarMoeda(totalCreditosVencidos.credito),
              sub: `${totalCreditosVencidos.qtd} PAC(s) com parcelas vencidas`,
              icon: <HourglassEmptyIcon />,
              color: totalCreditosVencidos.credito > 0 ? '#ef4444' : '#94a3b8',
              bg: totalCreditosVencidos.credito > 0 ? 'rgba(239,68,68,0.12)' : 'rgba(148,163,184,0.08)',
              show: true
            },
            {
              label: 'Canceladas',
              value: formatarMoeda(totalCreditosCancelados.credito),
              sub: `${totalCreditosCancelados.qtd} PAC(s) cancelados`,
              icon: <BlockIcon />,
              color: '#64748b',
              bg: 'rgba(100,116,139,0.12)',
              show: true
            },
          ].filter(kpi => kpi.show).map((kpi) => (
          <Paper
            key={kpi.label}
            elevation={0}
            sx={{
              p: 2.5,
              borderRadius: 2.5,
              border: `1px solid ${isDark ? '#1f2937' : '#e5e7eb'}`,
              bgcolor: isDark ? '#111827' : '#ffffff',
              display: 'flex',
              gap: 2,
              alignItems: 'flex-start',
            }}
          >
            <Box sx={{ p: 1.2, borderRadius: 2, bgcolor: kpi.bg, color: kpi.color, display: 'flex' }}>
              {kpi.icon}
            </Box>
            <Box>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.72rem', display: 'block' }}>
                {kpi.label}
              </Typography>
              <Typography variant="h6" sx={{ fontWeight: 800, color: kpi.color, fontFamily: 'Outfit, sans-serif', lineHeight: 1.2 }}>
                {kpi.value}
              </Typography>
              {kpi.sub && (
                <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.72rem' }}>
                  {kpi.sub}
                </Typography>
              )}
            </Box>
          </Paper>
        ))}
      </Box>

      {/* Subtotal de parcelas */}
      <Box sx={{ px: 0.5 }}>
        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
          {totalQtd} parcelas em {grupos.length} meses de vencimento
        </Typography>
      </Box>

      {/* ── Filtros ── */}
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        
        {/* Busca Cliente */}
        <TextField
          size="small"
          placeholder="Buscar cliente, PAC ou vendedor..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                </InputAdornment>
              ),
            },
          }}
          sx={{ minWidth: 260 }}
        />

        {/* Busca Relatório */}
        <TextField
          size="small"
          placeholder="Filtrar por Nº Relatório ADM..."
          value={buscaRelatorio}
          onChange={(e) => setBuscaRelatorio(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: 18, color: '#6366f1' }} />
                </InputAdornment>
              ),
            },
          }}
          sx={{ minWidth: 220 }}
        />

        {/* Data de Pagamento */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
            Pagamento:
          </Typography>
          <TextField
            type="date"
            size="small"
            value={filtroDataPagamentoInicio}
            onChange={(e) => setFiltroDataPagamentoInicio(normalizarDataISO(e.target.value))}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: '2000-01-01', max: '2099-12-31' } }}
            sx={{ '& .MuiInputBase-input': { py: 0.5, px: 1, fontSize: '0.75rem' } }}
          />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>até</Typography>
          <TextField
            type="date"
            size="small"
            value={filtroDataPagamentoFim}
            onChange={(e) => setFiltroDataPagamentoFim(normalizarDataISO(e.target.value))}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: '2000-01-01', max: '2099-12-31' } }}
            sx={{ '& .MuiInputBase-input': { py: 0.5, px: 1, fontSize: '0.75rem' } }}
          />
        </Box>

        {/* Divisor vertical caso haja quebra ou espaço em tela grande */}
        <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', lg: 'block' }, mx: 0.5, height: 32, alignSelf: 'center' }} />

        {/* Grupo 1 — Status da Parcela */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.6, pr: 2, borderRight: `1px solid ${isDark ? '#374151' : '#e5e7eb'}` }}>
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Status da Parcela
          </Typography>
          <Box sx={{ display: 'flex', gap: 0.7, flexWrap: 'wrap', alignItems: 'center' }}>
            {(['Todos', 'A vencer', 'Vencida', 'Paga', 'Cancelada', 'Estornada'] as const).map((s) => {
              const isAtivo = s === 'Todos'
                ? filtroStatus.filter(x => !['A receber', 'Recebida'].includes(x)).length === 0 && filtroStatus.length === 0
                : filtroStatus.includes(s);
              const cor = STATUS_CORES[s];
              return (
                <Chip
                  key={s}
                  label={s}
                  size="small"
                  onClick={() => toggleFiltroStatus(s)}
                  variant={isAtivo ? 'filled' : 'outlined'}
                  sx={{
                    fontWeight: 600, fontSize: '0.72rem', cursor: 'pointer', transition: 'all 0.15s ease',
                    bgcolor: isAtivo ? cor.active : 'transparent', color: isAtivo ? '#fff' : 'text.secondary',
                    borderColor: isAtivo ? cor.active : (isDark ? '#374151' : '#d1d5db'),
                    '&:hover': { bgcolor: isAtivo ? cor.active : (isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'), borderColor: cor.border },
                  }}
                />
              );
            })}
          </Box>
        </Box>

        {/* Grupo 2 — Recebimento */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.6, pr: 2, borderRight: `1px solid ${isDark ? '#374151' : '#e5e7eb'}` }}>
          <Typography variant="caption" sx={{ color: '#f97316', fontWeight: 700, fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Recebimento
          </Typography>
          <Box sx={{ display: 'flex', gap: 0.7, flexWrap: 'wrap', alignItems: 'center' }}>
            {(['A receber', 'Recebida', 'Estornada'] as const).map((s) => {
              const isAtivo = filtroStatus.includes(s);
              const cor = STATUS_CORES[s];
              return (
                <Chip
                  key={s}
                  label={s}
                  size="small"
                  onClick={() => toggleFiltroStatus(s)}
                  variant={isAtivo ? 'filled' : 'outlined'}
                  sx={{
                    fontWeight: 600, fontSize: '0.72rem', cursor: 'pointer', transition: 'all 0.15s ease',
                    bgcolor: isAtivo ? cor.active : 'transparent', color: isAtivo ? '#fff' : 'text.secondary',
                    borderColor: isAtivo ? cor.active : (isDark ? '#374151' : '#d1d5db'),
                    '&:hover': { bgcolor: isAtivo ? cor.active : (isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'), borderColor: cor.border },
                  }}
                />
              );
            })}
          </Box>
        </Box>

        {/* Grupo 3 — Tipo: Vendas vs Recorrência */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.6 }}>
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Tipo
          </Typography>
          <Box sx={{ display: 'flex', gap: 0.7, flexWrap: 'wrap', alignItems: 'center' }}>
            {(['Todos', 'Vendas', 'Recorrência'] as const).map((tipo) => {
              const isAtivo = filtroTipo === tipo;
              const cor = tipo === 'Vendas' ? '#0ea5e9' : tipo === 'Recorrência' ? '#a855f7' : theme.palette.primary.main;
              const icon = tipo === 'Vendas' ? <FlashOnIcon sx={{ fontSize: 13 }} /> : tipo === 'Recorrência' ? <AutorenewIcon sx={{ fontSize: 13 }} /> : null;
              return (
                <Chip
                  key={tipo}
                  label={tipo}
                  size="small"
                  icon={icon ? <Box sx={{ display: 'flex', alignItems: 'center', color: isAtivo ? '#fff' : cor }}>{icon}</Box> : undefined}
                  onClick={() => setFiltroTipo(tipo)}
                  variant={isAtivo ? 'filled' : 'outlined'}
                  sx={{
                    fontWeight: 700, fontSize: '0.72rem', cursor: 'pointer', transition: 'all 0.15s ease',
                    bgcolor: isAtivo ? cor : 'transparent', color: isAtivo ? '#fff' : 'text.secondary',
                    borderColor: isAtivo ? cor : (isDark ? '#374151' : '#d1d5db'),
                    '&:hover': { bgcolor: isAtivo ? cor : (isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'), borderColor: cor },
                    '& .MuiChip-icon': { ml: 0.5 },
                  }}
                />
              );
            })}
          </Box>
        </Box>

      </Box>


      {/* ── Lista de grupos ── */}
      {grupos.length === 0 ? (
        <Paper elevation={0} sx={{ p: 6, textAlign: 'center', border: `1px dashed ${isDark ? '#374151' : '#d1d5db'}`, borderRadius: 3, bgcolor: 'transparent' }}>
          <CalendarMonthIcon sx={{ fontSize: 48, color: 'text.secondary', opacity: 0.4, mb: 1 }} />
          <Typography variant="body1" sx={{ color: 'text.secondary', fontWeight: 600 }}>
            Nenhum recebimento encontrado para o período selecionado.
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
            Ajuste o filtro de data ou os critérios de busca.
          </Typography>
        </Paper>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {(() => {
            const filtrosParaExibir = [];
            if (busca) filtrosParaExibir.push(`Busca: ${busca}`);
            if (buscaRelatorio) filtrosParaExibir.push(`Nº Rel: ${buscaRelatorio}`);
            if (filtroStatus.length > 0) filtrosParaExibir.push(`Status: ${filtroStatus.join(', ')}`);
            if (filtroTipo !== 'Todos') filtrosParaExibir.push(`Tipo: ${filtroTipo}`);
            if (filtroDataPagamentoInicio || filtroDataPagamentoFim) {
              filtrosParaExibir.push(`Pgto: ${filtroDataPagamentoInicio ? formatarData(filtroDataPagamentoInicio) : 'início'} até ${filtroDataPagamentoFim ? formatarData(filtroDataPagamentoFim) : 'fim'}`);
            }
            const filtrosAplicadosStr = filtrosParaExibir.length > 0 ? filtrosParaExibir.join(' | ') : 'Nenhum';

            return grupos.map((grupo) => (
              <GrupoRecebimento
                key={grupo.mesPeriodo}
                grupo={grupo}
                isAtual={grupo.mesPeriodo === mesAtual}
                isPast={grupo.mesPeriodo < mesAtual}
                onEditarVenda={handleEditarVenda}
                onMarcarPaga={handleAbrirModalPaga}
                onMarcarRecebida={handleAbrirModalRecebida}
                onDesfazerPaga={handleDesfazerPaga}
                onDesfazerRecebida={handleDesfazerRecebida}
                onCancelarParcela={handleAbrirModalCancelar}
                  onEstornarParcela={handleAbrirModalEstornar}
                onDesfazerCancelar={handleDesfazerCancelar}
                onRecalcularComissao={handleAbrirModalRecalculo}
                permissoes={permissoes}
                isMaster={isMaster}
                isEmpresaFilhaView={isFilhaEfetiva}
                podeVerFinanceiro={podeVerFinanceiro}
                podeEditarFinanceiro={podeEditarFinanceiro}
                podeReceberParcelas={podeReceberEfetivo}
                filtrosAtivos={filtrosAplicadosStr}
                empresas={empresas}
              />
            ));
          })()}
        </Box>
      )}

      {/* ── Resumo por mês ── */}
      {grupos.length > 0 && (
        <Paper elevation={0} sx={{ p: 3, borderRadius: 2.5, border: `1px solid ${isDark ? '#1f2937' : '#e5e7eb'}`, bgcolor: isDark ? '#111827' : '#ffffff', mt: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, fontFamily: 'Outfit, sans-serif', mb: 2 }}>
            Resumo por Mês de Recebimento
          </Typography>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  {[
                    'Mês/Ano', 'Parcelas', 'Datas de Recebimento', 'Valor do Crédito',
                    'Total Comissões', 'Cancelada', 'A Vencer', 'Vencida', 'Paga', 'Recebida',
                    'A Receber', 'Parc. Meses Ant. (A Receber)', 'Parc. Meses Ant. (Recebida)', 'Total a Receber'
                  ].map((h) => (
                    <TableCell key={h} sx={{
                      fontWeight: 700, fontSize: '0.72rem', color:
                        h === 'A Receber' ? '#f97316' :
                        h === 'Total a Receber' ? '#f59e0b' :
                        h === 'Cancelada' ? '#ef4444' :
                        h === 'Estornada' ? '#f59e0b' :
                        h === 'A Vencer' ? '#6366f1' :
                        h === 'Vencida' ? '#f59e0b' :
                        h === 'Paga' ? '#10b981' :
                        h === 'Recebida' ? '#0ea5e9' :
                        h.includes('Parc. Meses Ant.') ? '#8b5cf6' :
                        'text.secondary',
                      textTransform: 'uppercase', letterSpacing: '0.4px', whiteSpace: 'nowrap',
                      bgcolor: isDark ? '#0b0f19' : '#f8fafc',
                      borderBottom: h === 'Total a Receber' ? `2px solid #f59e0b` : undefined,
                    }}>
                      {h}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {grupos.map((g) => {
                  const datasUnicas = [...new Set(g.itens.map((i) => i.dataPrevisaoRecebimento))].sort();
                  const ts = g.totaisStatus;
                  const totalAReceberRow = ts.aReceber + ts.espelhoAReceber;
                  return (
                    <TableRow key={g.mesPeriodo} hover sx={{ '&:last-child td': { border: 0 } }}>
                      <TableCell sx={{ fontWeight: 700, fontSize: '0.82rem', fontFamily: 'Outfit, sans-serif' }}>
                        {formatarMesAno(g.mesPeriodo + '-01')}
                      </TableCell>
                      <TableCell sx={{ fontSize: '0.78rem', color: 'text.secondary' }}>{g.qtdParcelas}</TableCell>
                      <TableCell sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>{datasUnicas.map(formatarData).join(' · ')}</TableCell>
                      <TableCell sx={{ fontSize: '0.82rem', fontWeight: 600 }}>{formatarMoeda(g.totalParcelas)}</TableCell>
                      <TableCell sx={{ fontSize: '0.85rem', fontWeight: 800, color: '#10b981' }}>{formatarMoeda(g.totalComissoes)}</TableCell>
                      <TableCell sx={{ fontSize: '0.78rem', fontWeight: 600, color: ts.cancelada > 0 ? '#ef4444' : 'text.disabled' }}>
                        {ts.cancelada > 0 ? formatarMoeda(ts.cancelada) : '—'}
                      </TableCell>
                      <TableCell sx={{ fontSize: '0.78rem', fontWeight: 600, color: ts.aVencer > 0 ? '#6366f1' : 'text.disabled' }}>
                        {ts.aVencer > 0 ? formatarMoeda(ts.aVencer) : '—'}
                      </TableCell>
                      <TableCell sx={{ fontSize: '0.78rem', fontWeight: 600, color: ts.vencida > 0 ? '#f59e0b' : 'text.disabled' }}>
                        {ts.vencida > 0 ? formatarMoeda(ts.vencida) : '—'}
                      </TableCell>
                      <TableCell sx={{ fontSize: '0.78rem', fontWeight: 600, color: ts.paga > 0 ? '#10b981' : 'text.disabled' }}>
                        {ts.paga > 0 ? formatarMoeda(ts.paga) : '—'}
                      </TableCell>
                      <TableCell sx={{ fontSize: '0.78rem', fontWeight: 600, color: ts.recebida > 0 ? '#0ea5e9' : 'text.disabled' }}>
                        {ts.recebida > 0 ? formatarMoeda(ts.recebida) : '—'}
                      </TableCell>
                      {/* A Receber = Pagas não recebidas */}
                      <TableCell sx={{
                        fontSize: '0.78rem', fontWeight: 700,
                        color: ts.aReceber > 0 ? '#f97316' : 'text.disabled',
                      }}>
                        {ts.aReceber > 0 ? formatarMoeda(ts.aReceber) : '—'}
                      </TableCell>
                      {/* Parcelas de Meses Anteriores - A Receber */}
                      <TableCell sx={{
                        fontSize: '0.78rem', fontWeight: 700,
                        color: ts.espelhoAReceber > 0 ? '#8b5cf6' : 'text.disabled',
                        bgcolor: ts.espelhoAReceber > 0 ? 'rgba(139,92,246,0.06)' : 'transparent',
                      }}>
                        {ts.espelhoAReceber > 0 ? formatarMoeda(ts.espelhoAReceber) : '—'}
                      </TableCell>
                      {/* Parcelas de Meses Anteriores - Recebida */}
                      <TableCell sx={{
                        fontSize: '0.78rem', fontWeight: 700,
                        color: ts.espelhoRecebidaReal > 0 ? '#8b5cf6' : 'text.disabled',
                        bgcolor: ts.espelhoRecebidaReal > 0 ? 'rgba(139,92,246,0.06)' : 'transparent',
                      }}>
                        {ts.espelhoRecebidaReal > 0 ? formatarMoeda(ts.espelhoRecebidaReal) : '—'}
                      </TableCell>
                      {/* Total a Receber */}
                      <TableCell sx={{
                        fontSize: '0.82rem', fontWeight: 900,
                        color: totalAReceberRow > 0 ? '#f59e0b' : 'text.disabled',
                        bgcolor: totalAReceberRow > 0 ? 'rgba(245,158,11,0.06)' : 'transparent',
                      }}>
                        {totalAReceberRow > 0 ? formatarMoeda(totalAReceberRow) : '—'}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {/* Totalizador */}
                {(() => {
                  const totGeral = grupos.reduce(
                    (acc, g) => ({
                      cancelada:           acc.cancelada           + g.totaisStatus.cancelada,
                      estornada:           acc.estornada           + g.totaisStatus.estornada,
                      aVencer:             acc.aVencer             + g.totaisStatus.aVencer,
                      vencida:             acc.vencida             + g.totaisStatus.vencida,
                      paga:                acc.paga                + g.totaisStatus.paga,
                      recebida:            acc.recebida            + g.totaisStatus.recebida,
                      aReceber:            acc.aReceber            + g.totaisStatus.aReceber,
                      espelhoAReceber:     acc.espelhoAReceber     + g.totaisStatus.espelhoAReceber,
                      espelhoRecebidaReal: acc.espelhoRecebidaReal + g.totaisStatus.espelhoRecebidaReal,
                    }),
                    { cancelada: 0, estornada: 0, aVencer: 0, vencida: 0, paga: 0, recebida: 0, aReceber: 0, espelhoAReceber: 0, espelhoRecebidaReal: 0 }
                  );
                  const totalGeralAReceber = totGeral.aReceber + totGeral.espelhoAReceber;
                  return (
                    <TableRow sx={{ '& td': { borderTop: `2px solid ${isDark ? '#374151' : '#e5e7eb'}` } }}>
                      <TableCell colSpan={3} sx={{ fontWeight: 800, fontSize: '0.82rem', fontFamily: 'Outfit, sans-serif' }}>TOTAL GERAL</TableCell>
                      <TableCell sx={{ fontWeight: 800, fontSize: '0.85rem' }}>{formatarMoeda(totalCredito)}</TableCell>
                      <TableCell sx={{ fontWeight: 900, fontSize: '0.9rem', color: '#10b981' }}>{formatarMoeda(totalComissoes)}</TableCell>
                      <TableCell sx={{ fontWeight: 800, fontSize: '0.82rem', color: totGeral.cancelada > 0 ? '#ef4444' : 'text.disabled' }}>
                        {totGeral.cancelada > 0 ? formatarMoeda(totGeral.cancelada) : '—'}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 800, fontSize: '0.82rem', color: totGeral.aVencer > 0 ? '#6366f1' : 'text.disabled' }}>
                        {totGeral.aVencer > 0 ? formatarMoeda(totGeral.aVencer) : '—'}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 800, fontSize: '0.82rem', color: totGeral.vencida > 0 ? '#f59e0b' : 'text.disabled' }}>
                        {totGeral.vencida > 0 ? formatarMoeda(totGeral.vencida) : '—'}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 800, fontSize: '0.82rem', color: totGeral.paga > 0 ? '#10b981' : 'text.disabled' }}>
                        {totGeral.paga > 0 ? formatarMoeda(totGeral.paga) : '—'}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 800, fontSize: '0.82rem', color: totGeral.recebida > 0 ? '#0ea5e9' : 'text.disabled' }}>
                        {totGeral.recebida > 0 ? formatarMoeda(totGeral.recebida) : '—'}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 800, fontSize: '0.82rem', color: totGeral.aReceber > 0 ? '#f97316' : 'text.disabled' }}>
                        {totGeral.aReceber > 0 ? formatarMoeda(totGeral.aReceber) : '—'}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 800, fontSize: '0.82rem', color: totGeral.espelhoAReceber > 0 ? '#8b5cf6' : 'text.disabled', bgcolor: totGeral.espelhoAReceber > 0 ? 'rgba(139,92,246,0.06)' : 'transparent' }}>
                        {totGeral.espelhoAReceber > 0 ? formatarMoeda(totGeral.espelhoAReceber) : '—'}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 800, fontSize: '0.82rem', color: totGeral.espelhoRecebidaReal > 0 ? '#8b5cf6' : 'text.disabled', bgcolor: totGeral.espelhoRecebidaReal > 0 ? 'rgba(139,92,246,0.06)' : 'transparent' }}>
                        {totGeral.espelhoRecebidaReal > 0 ? formatarMoeda(totGeral.espelhoRecebidaReal) : '—'}
                      </TableCell>
                      <TableCell sx={{
                        fontWeight: 900, fontSize: '0.9rem',
                        color: totalGeralAReceber > 0 ? '#f59e0b' : 'text.disabled',
                        bgcolor: totalGeralAReceber > 0 ? 'rgba(245,158,11,0.08)' : 'transparent',
                      }}>
                        {totalGeralAReceber > 0 ? formatarMoeda(totalGeralAReceber) : '—'}
                      </TableCell>
                    </TableRow>
                  );
                })()}
              </TableBody>
            </Table>
          </Box>
        </Paper>
      )}

      {/* Dialog para Editar Venda */}
      <EditarVendaDialog
        open={openEditDialog}
        onClose={() => {
          setOpenEditDialog(false);
          setVendaEmEdicao(null);
        }}
        onSave={(vendaAtualizada) => {
          if (onAtualizarVenda) {
            onAtualizarVenda(vendaAtualizada);
          }
          setOpenEditDialog(false);
          setVendaEmEdicao(null);
          setSnackbarMsg('✅ Venda atualizada com sucesso!');
        }}
        venda={vendaEmEdicao}
        vendedores={vendedores}
        regras={regras}
        ciclos={ciclos}
        administradoras={administradoras}
        clientes={clientes}
      />

      {/* ── Modal: Registrar Pagamento do Cliente ── */}
      <Dialog
        open={modalPaga.open}
        onClose={() => setModalPaga((p) => ({ ...p, open: false }))}
        maxWidth="xs"
        fullWidth
        sx={{ '& .MuiDialog-paper': { borderRadius: 3, overflow: 'hidden' } }}
      >
        <DialogTitle sx={{
          fontFamily: 'Outfit, sans-serif', fontWeight: 800, fontSize: '1rem',
          bgcolor: isDark ? '#111827' : '#f8fafc',
          borderBottom: `1px solid ${isDark ? '#1f2937' : '#e5e7eb'}`,
          display: 'flex', alignItems: 'center', gap: 1.2, py: 1.8
        }}>
          <Box sx={{ p: 0.7, borderRadius: 1.5, bgcolor: 'rgba(16,185,129,0.12)', color: '#10b981', display: 'flex' }}>
            <AttachMoneyIcon sx={{ fontSize: 18 }} />
          </Box>
          Registrar Pagamento do Cliente
        </DialogTitle>
        <DialogContent sx={{ pt: 2.5, pb: 1.5 }}>
          {modalPaga.item && (
            <Stack spacing={2}>
              <Alert severity="info" sx={{ fontSize: '0.8rem', py: 0.5, borderRadius: 2 }}>
                <strong>{modalPaga.item.cliente}</strong> · Parcela {modalPaga.item.parcelaIndex}/{modalPaga.item.qtdParcelas} · Venc: {formatarData(modalPaga.item.dataVencimento)}
              </Alert>
              <TextField
                label="Data do Pagamento pelo Cliente"
                type="date"
                fullWidth
                size="small"
                required
                value={modalPaga.dataPagamento}
                onChange={(e) => setModalPaga((p) => ({ ...p, dataPagamento: normalizarDataISO(e.target.value) }))}
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: '2000-01-01', max: '2099-12-31' } }}
                helperText="Data em que o cliente efetuou o pagamento da parcela"
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: `1px solid ${isDark ? '#1f2937' : '#e5e7eb'}`, gap: 1 }}>
          <Button
            onClick={() => setModalPaga((p) => ({ ...p, open: false }))}
            variant="outlined"
            size="small"
            sx={{ textTransform: 'none', borderRadius: 2, fontWeight: 600 }}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleConfirmarPaga}
            variant="contained"
            size="small"
            disabled={!modalPaga.dataPagamento}
            startIcon={<CheckCircleIcon />}
            sx={{
              textTransform: 'none', borderRadius: 2, fontWeight: 700,
              bgcolor: '#10b981', '&:hover': { bgcolor: '#059669' }
            }}
          >
            Confirmar Pagamento
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── Modal: Registrar Recebimento da Comissão ── */}
      <Dialog
        open={modalRecebida.open}
        onClose={() => setModalRecebida((p) => ({ ...p, open: false }))}
        maxWidth="sm"
        fullWidth
        sx={{ '& .MuiDialog-paper': { borderRadius: 3, overflow: 'hidden' } }}
      >
        <DialogTitle sx={{
          fontFamily: 'Outfit, sans-serif', fontWeight: 800, fontSize: '1rem',
          bgcolor: isDark ? '#111827' : '#f8fafc',
          borderBottom: `1px solid ${isDark ? '#1f2937' : '#e5e7eb'}`,
          display: 'flex', alignItems: 'center', gap: 1.2, py: 1.8
        }}>
          <Box sx={{ p: 0.7, borderRadius: 1.5, bgcolor: 'rgba(14,165,233,0.12)', color: '#0ea5e9', display: 'flex' }}>
            <ReceiptIcon sx={{ fontSize: 18 }} />
          </Box>
          Registrar Recebimento da Comissão
        </DialogTitle>
        <DialogContent sx={{ pt: 2.5, pb: 1.5 }}>
          {modalRecebida.item && (
            <Stack spacing={2.5}>
              <Alert severity="info" sx={{ fontSize: '0.8rem', py: 0.5, borderRadius: 2 }}>
                <strong>{modalRecebida.item.cliente}</strong> · Parcela {modalRecebida.item.parcelaIndex}/{modalRecebida.item.qtdParcelas} · Comissão: <strong>{formatarMoeda(modalRecebida.item.comissao)}</strong>
              </Alert>
              <TextField
                label="Nº do Relatório"
                fullWidth
                size="small"
                required
                placeholder="Ex: REL-2026-08-001"
                value={modalRecebida.numeroRelatorio}
                onChange={(e) => setModalRecebida((p) => ({ ...p, numeroRelatorio: e.target.value }))}
                helperText="Número do relatório da administradora referente ao recebimento (obrigatório)"
              />
              <TextField
                label="Data do Relatório"
                type="date"
                fullWidth
                size="small"
                required
                value={modalRecebida.dataRelatorio}
                onChange={(e) => setModalRecebida((p) => ({ ...p, dataRelatorio: normalizarDataISO(e.target.value) }))}
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: '2000-01-01', max: '2099-12-31' } }}
                helperText="Data do relatório da administradora (obrigatório)"
              />
              <TextField
                label="Nota Fiscal (opcional)"
                fullWidth
                size="small"
                placeholder="Ex: NF 000123"
                value={modalRecebida.notaFiscal}
                onChange={(e) => setModalRecebida((p) => ({ ...p, notaFiscal: e.target.value }))}
                helperText="Número ou código da Nota Fiscal relacionada ao recebimento (opcional)"
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: `1px solid ${isDark ? '#1f2937' : '#e5e7eb'}`, gap: 1 }}>
          <Button
            onClick={() => setModalRecebida((p) => ({ ...p, open: false }))}
            variant="outlined"
            size="small"
            sx={{ textTransform: 'none', borderRadius: 2, fontWeight: 600 }}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleConfirmarRecebida}
            variant="contained"
            size="small"
            disabled={!modalRecebida.numeroRelatorio || !modalRecebida.dataRelatorio}
            startIcon={<CheckCircleIcon />}
            sx={{
              textTransform: 'none', borderRadius: 2, fontWeight: 700,
              bgcolor: '#0ea5e9', '&:hover': { bgcolor: '#0284c7' }
            }}
          >
            Confirmar Recebimento
          </Button>
        </DialogActions>
      </Dialog>

      {onAdicionarVenda && (
        <NovaVendaDialog
          open={openNovaVenda}
          onClose={() => setOpenNovaVenda(false)}
          onSave={(novaVenda) => {
            onAdicionarVenda(novaVenda);
            setOpenNovaVenda(false);
            setSnackbarMsg('✅ Venda lançada com sucesso!');
          }}
          vendedores={vendedores}
          regras={regrasBaseParaRecalculo}
          regrasFilha={regrasFilha}
          empresas={empresas}
          empresaAtivaId={empresaAtivaId}
          ciclos={ciclos}
          administradoras={administradoras}
          clientes={clientes}
        />
      )}

      {/* ── Dialog: Confirmar Cancelamento ── */}
      {/* Dialog: Confirmar Estorno */}
      <Dialog
        open={modalEstornar.open}
        onClose={() => setModalEstornar({ open: false, item: null, dataCancelamento: '' })}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.2, py: 1.8 }}>
          <Box sx={{ p: 0.7, borderRadius: 1.5, bgcolor: 'rgba(245,158,11,0.12)', color: '#f59e0b', display: 'flex' }}>
            <AutorenewIcon sx={{ fontSize: 18 }} />
          </Box>
          Estornar Parcela
        </DialogTitle>
        <DialogContent sx={{ pt: 2.5, pb: 1.5 }}>
          {modalEstornar.item && (
            <Stack spacing={2}>
              <Alert severity="warning" sx={{ fontSize: '0.8rem', py: 0.5, borderRadius: 2 }}>
                <strong>{modalEstornar.item.cliente}</strong> — Parcela {modalEstornar.item.parcelaIndex}/{modalEstornar.item.qtdParcelas}
              </Alert>
              <Typography variant="body2" color="text.secondary">
                Esta ação irá <strong>estornar</strong> a parcela selecionada e <strong>cancelar todas as parcelas futuras</strong> desta venda que ainda não estejam pagas.
              </Typography>
              <TextField
                label="Data do Estorno"
                type="date"
                fullWidth
                size="small"
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: '2000-01-01', max: '2099-12-31' } }}
                value={modalEstornar.dataCancelamento}
                onChange={(e) => setModalEstornar({ ...modalEstornar, dataCancelamento: normalizarDataISO(e.target.value) })}
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setModalEstornar({ open: false, item: null, dataCancelamento: '' })} sx={{ color: 'text.secondary', fontWeight: 600 }}>
            Voltar
          </Button>
          <Button
            onClick={handleConfirmarEstornar}
            variant="contained"
            sx={{ bgcolor: '#f59e0b', '&:hover': { bgcolor: '#d97706' }, borderRadius: 2, px: 3, fontWeight: 700 }}
          >
            Confirmar Estorno
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={modalCancelar.open}
        onClose={() => setModalCancelar({ open: false, item: null, dataCancelamento: '' })}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.2, py: 1.8 }}>
          <Box sx={{ p: 0.7, borderRadius: 1.5, bgcolor: 'rgba(239,68,68,0.12)', color: '#ef4444', display: 'flex' }}>
            <BlockIcon sx={{ fontSize: 18 }} />
          </Box>
          Cancelar Parcelas
        </DialogTitle>
        <DialogContent sx={{ pt: 2.5, pb: 1.5 }}>
          {modalCancelar.item && (
            <Stack spacing={2}>
              <Alert severity="warning" sx={{ fontSize: '0.8rem', py: 0.5, borderRadius: 2 }}>
                <strong>{modalCancelar.item.cliente}</strong> · Parcela {modalCancelar.item.parcelaIndex}/{modalCancelar.item.qtdParcelas}
              </Alert>
              <Typography variant="body2" color="text.secondary">
                Esta ação irá cancelar <strong>esta parcela e todas as parcelas futuras</strong> desta venda que ainda não estejam pagas.
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Parcelas já <strong>Pagas</strong> não serão afetadas. O cancelamento pode ser desfeito individualmente por usuários Master.
              </Typography>
              <TextField
                label="Data do Cancelamento"
                type="date"
                fullWidth
                size="small"
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: '2000-01-01', max: '2099-12-31' } }}
                value={modalCancelar.dataCancelamento}
                onChange={(e) => setModalCancelar((prev) => ({ ...prev, dataCancelamento: normalizarDataISO(e.target.value) }))}
                sx={{
                  mt: 2,
                  '& .MuiInputBase-root': { borderRadius: 2 },
                  '& .MuiInputLabel-root': { fontWeight: 600, fontFamily: 'Outfit, sans-serif' }
                }}
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: `1px solid ${isDark ? '#1f2937' : '#e5e7eb'}`, gap: 1 }}>
          <Button
            onClick={() => setModalCancelar({ open: false, item: null, dataCancelamento: '' })}
            variant="outlined"
            size="small"
            sx={{ textTransform: 'none', borderRadius: 2, fontWeight: 600 }}
          >
            Voltar
          </Button>
          <Button
            onClick={handleConfirmarCancelar}
            variant="contained"
            color="error"
            size="small"
            startIcon={<BlockIcon />}
            sx={{ textTransform: 'none', borderRadius: 2, fontWeight: 700 }}
          >
            Confirmar Cancelamento
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── Modal: Recalcular Comissão pela Tabela Base ── */}
      <Dialog
        open={modalRecalculo.open}
        onClose={() => !modalRecalculo.salvando && setModalRecalculo({ open: false, item: null, escopo: 'adiante', salvando: false })}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              borderRadius: 3,
              bgcolor: isDark ? '#0f172a' : '#ffffff',
              border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
            },
          },
        }}
      >
        <DialogTitle
          sx={{
            fontWeight: 800,
            fontFamily: 'Outfit, sans-serif',
            fontSize: '1.05rem',
            pb: 1.5,
            borderBottom: `1px solid ${isDark ? '#1e293b' : '#e2e8f0'}`,
            display: 'flex',
            alignItems: 'center',
            gap: 1.2,
          }}
        >
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: 'rgba(245,158,11,0.14)',
              color: '#f59e0b',
            }}
          >
            <SyncIcon fontSize="small" />
          </Box>
          <Box>
            <Typography sx={{ fontWeight: 800, fontSize: '1rem', fontFamily: 'Outfit, sans-serif', lineHeight: 1.2 }}>
              Recalcular Comissão pela Tabela Base
            </Typography>
            {modalRecalculo.item && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8, flexWrap: 'wrap', mt: 0.3 }}>
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                  {modalRecalculo.item.cliente}
                  {modalRecalculo.item.pac ? ` · PAC ${modalRecalculo.item.pac}` : ''} · {modalRecalculo.item.tabela}
                </Typography>
                <Chip
                  size="small"
                  label={labelOrigemRegra(modalRecalculo.item.origemRegraRecalculo)}
                  sx={{
                    height: 18,
                    fontSize: '0.62rem',
                    fontWeight: 700,
                    bgcolor:
                      modalRecalculo.item.origemRegraRecalculo === 'filha'
                        ? 'rgba(14,165,233,0.14)'
                        : modalRecalculo.item.origemRegraRecalculo === 'espelho'
                        ? 'rgba(139,92,246,0.14)'
                        : 'rgba(99,102,241,0.14)',
                    color:
                      modalRecalculo.item.origemRegraRecalculo === 'filha'
                        ? '#0ea5e9'
                        : modalRecalculo.item.origemRegraRecalculo === 'espelho'
                        ? '#8b5cf6'
                        : '#6366f1',
                  }}
                />
              </Box>
            )}
          </Box>
        </DialogTitle>

        <DialogContent sx={{ pt: 2.5, pb: 2 }}>
          {modalRecalculo.item && resumoModalRecalculo && (
            <Stack spacing={2}>
              {/* Resumo visual da parcela clicada */}
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  bgcolor: isDark ? 'rgba(245,158,11,0.08)' : 'rgba(245,158,11,0.06)',
                  border: '1px solid rgba(245,158,11,0.28)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 1,
                }}
              >
                <Box>
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, display: 'block' }}>
                    PARCELA SELECIONADA ({modalRecalculo.item.parcelaIndex}/{modalRecalculo.item.qtdParcelas})
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700, mt: 0.2 }}>
                    <Box component="span" sx={{ color: 'text.secondary', textDecoration: 'line-through', mr: 1 }}>
                      {formatarMoeda(modalRecalculo.item.comissaoGravadaRegra ?? modalRecalculo.item.comissao)}
                    </Box>
                    <Box component="span" sx={{ color: '#10b981', fontWeight: 800 }}>
                      → {formatarMoeda(modalRecalculo.item.comissaoEsperadaRegra ?? modalRecalculo.item.comissao)}
                    </Box>
                  </Typography>
                </Box>
                <Chip
                  size="small"
                  label={`${(modalRecalculo.item.diferencaRegra ?? 0) >= 0 ? '+' : ''}${formatarMoeda(modalRecalculo.item.diferencaRegra ?? 0)}`}
                  sx={{
                    fontWeight: 800,
                    bgcolor:
                      (modalRecalculo.item.diferencaRegra ?? 0) >= 0
                        ? 'rgba(16,185,129,0.16)'
                        : 'rgba(244,63,94,0.16)',
                    color: (modalRecalculo.item.diferencaRegra ?? 0) >= 0 ? '#10b981' : '#f43f5e',
                  }}
                />
              </Box>

              <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', letterSpacing: 0.4 }}>
                ESCOLHA O ESCOPO DO RECÁLCULO:
              </Typography>

              {/* 3 Opções selecionáveis */}
              {(
                [
                  {
                    key: 'parcela' as EscopoRecalculo,
                    titulo: `Apenas esta parcela (${resumoModalRecalculo.parcela.faixaParcelas})`,
                    desc: 'Atualiza somente a comissão desta parcela e mantém as demais intactas.',
                    resumo: resumoModalRecalculo.parcela,
                  },
                  {
                    key: 'adiante' as EscopoRecalculo,
                    titulo: `Desta parcela em diante (${resumoModalRecalculo.adiante.faixaParcelas})`,
                    desc: 'Atualiza esta parcela e todas as parcelas futuras, preservando as anteriores.',
                    resumo: resumoModalRecalculo.adiante,
                  },
                  {
                    key: 'cota' as EscopoRecalculo,
                    titulo: `Toda a cota (${resumoModalRecalculo.cota.faixaParcelas})`,
                    desc: 'Recalcula todas as parcelas ativas e alinha os percentuais do contrato à tabela base.',
                    resumo: resumoModalRecalculo.cota,
                  },
                ]
              ).map(({ key, titulo, desc, resumo }) => {
                const selecionado = modalRecalculo.escopo === key;
                return (
                  <Box
                    key={key}
                    onClick={() => !modalRecalculo.salvando && setModalRecalculo((prev) => ({ ...prev, escopo: key }))}
                    sx={{
                      p: 1.5,
                      borderRadius: 2.5,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      border: selecionado
                        ? '2px solid #f59e0b'
                        : `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
                      bgcolor: selecionado
                        ? isDark
                          ? 'rgba(245,158,11,0.10)'
                          : 'rgba(245,158,11,0.05)'
                        : isDark
                        ? 'rgba(30,41,59,0.45)'
                        : '#f8fafc',
                      '&:hover': {
                        borderColor: '#f59e0b',
                      },
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                      <Radio
                        checked={selecionado}
                        size="small"
                        sx={{ p: 0.3, mt: 0.1, color: '#f59e0b', '&.Mui-checked': { color: '#f59e0b' } }}
                      />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          <Typography variant="body2" sx={{ fontWeight: 700, fontSize: '0.84rem' }}>
                            {titulo}
                          </Typography>
                          <Chip
                            size="small"
                            label={`${resumo.qtdParcelasComMudanca} ${resumo.qtdParcelasComMudanca === 1 ? 'parcela' : 'parcelas'}`}
                            sx={{
                              height: 20,
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              bgcolor: isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.08)',
                            }}
                          />
                        </Box>
                        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.3 }}>
                          {desc}
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, mt: 0.8, flexWrap: 'wrap' }}>
                          <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary' }}>
                            Total no escopo: {formatarMoeda(resumo.totalAtual)} →{' '}
                            <Box component="span" sx={{ color: '#10b981', fontWeight: 800 }}>
                              {formatarMoeda(resumo.totalNovo)}
                            </Box>
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{
                              fontWeight: 800,
                              color: resumo.diferencaTotal >= 0 ? '#10b981' : '#f43f5e',
                            }}
                          >
                            ({resumo.diferencaTotal >= 0 ? '+' : ''}
                            {formatarMoeda(resumo.diferencaTotal)})
                          </Typography>
                        </Box>
                      </Box>
                    </Box>
                  </Box>
                );
              })}

              {resumoModalRecalculo[modalRecalculo.escopo].qtdJaRecebidas > 0 && (
                <Alert severity="warning" sx={{ borderRadius: 2, fontSize: '0.78rem', py: 0.4 }}>
                  Atenção: este escopo inclui{' '}
                  <strong>{resumoModalRecalculo[modalRecalculo.escopo].qtdJaRecebidas}</strong> parcela(s) com comissão já marcada como <strong>Recebida</strong>.
                </Alert>
              )}
            </Stack>
          )}
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: `1px solid ${isDark ? '#1e293b' : '#e2e8f0'}`, gap: 1 }}>
          <Button
            onClick={() => setModalRecalculo({ open: false, item: null, escopo: 'adiante', salvando: false })}
            disabled={modalRecalculo.salvando}
            variant="outlined"
            size="small"
            sx={{ textTransform: 'none', borderRadius: 2, fontWeight: 600 }}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleConfirmarRecalculo}
            disabled={modalRecalculo.salvando || !resumoModalRecalculo}
            variant="contained"
            size="small"
            startIcon={<SyncIcon />}
            sx={{
              textTransform: 'none',
              borderRadius: 2,
              fontWeight: 700,
              bgcolor: '#f59e0b',
              color: '#0f172a',
              '&:hover': { bgcolor: '#d97706' },
            }}
          >
            {modalRecalculo.salvando ? 'Recalculando...' : 'Aplicar Recálculo'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={!!snackbarMsg}
        autoHideDuration={3500}
        onClose={() => setSnackbarMsg('')}
        message={snackbarMsg}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ '& .MuiSnackbarContent-root': { fontWeight: 700, borderRadius: 2 } }}
      />
    </Box>
  );
};




