import React, { useEffect, useMemo, useState } from 'react';
import {
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import DownloadIcon from '@mui/icons-material/Download';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import StorefrontIcon from '@mui/icons-material/Storefront';
import TodayIcon from '@mui/icons-material/Today';
import UpdateIcon from '@mui/icons-material/Update';
import VideocamOutlinedIcon from '@mui/icons-material/VideocamOutlined';
import ViewListIcon from '@mui/icons-material/ViewList';
import ViewWeekIcon from '@mui/icons-material/ViewWeek';

import type {
  Cliente,
  CrmAgendamento,
  CrmOportunidade,
  CrmStatusAgendamento,
  ModalidadeAtendimento,
  Usuario,
  Vendedor,
} from '../types';
import {
  baixarArquivoIcsAgendamento,
  gerarLinkGoogleAgenda,
} from '../services/crmService';
import { formatarData } from '../utils/formatters';

export interface AgendamentosPanelProps {
  agendamentos: CrmAgendamento[];
  clientes: Cliente[];
  oportunidades: CrmOportunidade[];
  vendedores: Vendedor[];
  empresaAtivaId: string;
  usuarioLogado: Usuario | null;
  vendedorIdEfetivo?: string;
  abrirModalNovoSignal?: number;
  clienteInicialModalId?: string | null;
  onSalvarAgendamento?: (ag: CrmAgendamento) => void;
  onExcluirAgendamento?: (id: string) => void;
  onRegistrarComparecimento?: (ag: CrmAgendamento) => void;
  onRegistrarNaoComparecimento?: (ag: CrmAgendamento) => void;
  onAbrirCliente360?: (clienteId?: string, clienteNome?: string) => void;
  onFeedback?: (msg: string, severity?: 'success' | 'info' | 'warning' | 'error') => void;
  modoSomenteLeitura?: boolean;
}

const DURACOES_OPCOES = [
  { label: '30m', minutos: 30 },
  { label: '45m', minutos: 45 },
  { label: '1h', minutos: 60 },
] as const;

const STATUS_CONFIG: Record<
  CrmStatusAgendamento,
  { label: string; color: 'primary' | 'success' | 'error' | 'warning' | 'default' }
> = {
  agendado: { label: 'Agendado', color: 'primary' },
  compareceu: { label: 'Compareceu', color: 'success' },
  nao_compareceu: { label: 'Não Compareceu', color: 'error' },
  remarcado: { label: 'Remarcado', color: 'warning' },
  cancelado: { label: 'Cancelado', color: 'default' },
};

const DIAS_SEMANA_CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const formatarDataISO = (d: Date): string => {
  const ano = d.getFullYear();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
};

const obterHojeISO = (): string => formatarDataISO(new Date());

const parseDataLocal = (isoDate: string): Date => {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
};

const adicionarDiasISO = (isoDate: string, delta: number): string => {
  const dt = parseDataLocal(isoDate);
  dt.setDate(dt.getDate() + delta);
  return formatarDataISO(dt);
};

const obterSegundaFeiraDaSemana = (isoDate: string): string => {
  const dt = parseDataLocal(isoDate);
  const dow = dt.getDay(); // 0=Dom..6=Sab
  const diff = dow === 0 ? -6 : 1 - dow;
  dt.setDate(dt.getDate() + diff);
  return formatarDataISO(dt);
};

const extrairDataLocalISO = (isoTimestamp?: string): string => {
  if (!isoTimestamp) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoTimestamp.trim())) return isoTimestamp.trim();
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp.slice(0, 10);
  return formatarDataISO(d);
};

const extrairHoraLocal = (isoTimestamp?: string): string => {
  if (!isoTimestamp) return '09:00';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return '09:00';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const calcularDuracaoMinutos = (inicioIso: string, fimIso: string): number => {
  const ini = new Date(inicioIso).getTime();
  const fim = new Date(fimIso).getTime();
  if (Number.isNaN(ini) || Number.isNaN(fim) || fim <= ini) return 45;
  const mins = Math.round((fim - ini) / 60000);
  if (mins <= 35) return 30;
  if (mins <= 52) return 45;
  return 60;
};

const construirIsoInicioFim = (
  dataISO: string,
  horaHHMM: string,
  duracaoMin: number
): { inicioEm: string; fimEm: string } => {
  const [y, m, d] = dataISO.split('-').map(Number);
  const [hh, mm] = (horaHHMM || '09:00').split(':').map(Number);
  const inicio = new Date(y, (m || 1) - 1, d || 1, hh || 9, mm || 0, 0, 0);
  const fim = new Date(inicio.getTime() + duracaoMin * 60 * 1000);
  return {
    inicioEm: inicio.toISOString(),
    fimEm: fim.toISOString(),
  };
};

const formatarDataExtensoCurta = (isoDate: string): string => {
  const dt = parseDataLocal(isoDate);
  const diaSem = DIAS_SEMANA_CURTO[dt.getDay()];
  return `${diaSem}, ${formatarData(isoDate)}`;
};

export const AgendamentosPanel: React.FC<AgendamentosPanelProps> = ({
  agendamentos,
  clientes,
  oportunidades,
  vendedores,
  empresaAtivaId,
  usuarioLogado,
  vendedorIdEfetivo,
  abrirModalNovoSignal = 0,
  clienteInicialModalId = null,
  onSalvarAgendamento,
  onExcluirAgendamento,
  onRegistrarComparecimento,
  onRegistrarNaoComparecimento,
  onAbrirCliente360,
  onFeedback,
  modoSomenteLeitura = false,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const hojeISO = useMemo(() => obterHojeISO(), []);

  const vendedorTravadoId =
    vendedorIdEfetivo || (usuarioLogado?.role === 'vendedor' ? usuarioLogado.vendedorId || usuarioLogado.id : undefined);
  const podeFiltrarVendedor = !vendedorTravadoId;

  const [visualizacao, setVisualizacao] = useState<'dia' | 'semana'>('dia');
  const [dataReferencia, setDataReferencia] = useState<string>(hojeISO);
  const [filtroVendedorId, setFiltroVendedorId] = useState<string>('todos');
  const [filtroStatus, setFiltroStatus] = useState<'todos' | CrmStatusAgendamento>('todos');

  // Modal de criação/edição rápida (4 campos essenciais + extras recolhíveis)
  const [modalOpen, setModalOpen] = useState(false);
  const [agendamentoEditando, setAgendamentoEditando] = useState<CrmAgendamento | null>(null);
  const [mostrarExtras, setMostrarExtras] = useState(false);

  const [formCliente, setFormCliente] = useState<Cliente | null>(null);
  const [formData, setFormData] = useState<string>(hojeISO);
  const [formHora, setFormHora] = useState<string>('09:30');
  const [formDuracao, setFormDuracao] = useState<number>(45);
  const [formModalidade, setFormModalidade] = useState<ModalidadeAtendimento>('online');
  const [formPrimeiroAtendimento, setFormPrimeiroAtendimento] = useState<boolean>(true);
  const [formVendedorId, setFormVendedorId] = useState<string>(vendedorTravadoId || '');
  const [formTitulo, setFormTitulo] = useState<string>('');
  const [formOportunidadeId, setFormOportunidadeId] = useState<string>('');
  const [formMeetLink, setFormMeetLink] = useState<string>('');
  const [formLocalOuObs, setFormLocalOuObs] = useState<string>('');

  // Dialog rápido de Remarcar
  const [remarcarAlvo, setRemarcarAlvo] = useState<CrmAgendamento | null>(null);
  const [remarcarData, setRemarcarData] = useState<string>(hojeISO);
  const [remarcarHora, setRemarcarHora] = useState<string>('10:00');
  const [remarcarDuracao, setRemarcarDuracao] = useState<number>(45);

  const clienteJaTeveAgendamento = (clienteId?: string, ignorarAgendamentoId?: string): boolean => {
    if (!clienteId) return false;
    return agendamentos.some(
      (ag) =>
        ag.clienteId === clienteId &&
        ag.id !== ignorarAgendamentoId &&
        ag.status !== 'cancelado'
    );
  };

  const abrirModalNovo = (dataPre?: string, clienteIdPre?: string | null) => {
    if (modoSomenteLeitura) return;
    const cliPre = clienteIdPre ? clientes.find((c) => c.id === clienteIdPre) ?? null : null;
    const isPrimeiro = cliPre ? !clienteJaTeveAgendamento(cliPre.id) : true;
    const vendedorInicial =
      vendedorTravadoId ||
      cliPre?.vendedorId ||
      (filtroVendedorId !== 'todos' ? filtroVendedorId : '') ||
      usuarioLogado?.vendedorId ||
      vendedores[0]?.id ||
      '';

    setAgendamentoEditando(null);
    setFormCliente(cliPre);
    setFormData(dataPre || dataReferencia || hojeISO);
    setFormHora('09:30');
    setFormDuracao(45);
    setFormModalidade('online');
    setFormPrimeiroAtendimento(isPrimeiro);
    setFormVendedorId(vendedorInicial);
    setFormTitulo('');
    setFormOportunidadeId('');
    setFormMeetLink('');
    setFormLocalOuObs('');
    setMostrarExtras(false);
    setModalOpen(true);
  };

  const abrirModalEditar = (ag: CrmAgendamento) => {
    if (modoSomenteLeitura) return;
    const cli = ag.clienteId ? clientes.find((c) => c.id === ag.clienteId) ?? null : null;
    setAgendamentoEditando(ag);
    setFormCliente(cli);
    setFormData(extrairDataLocalISO(ag.inicioEm) || hojeISO);
    setFormHora(extrairHoraLocal(ag.inicioEm));
    setFormDuracao(calcularDuracaoMinutos(ag.inicioEm, ag.fimEm));
    setFormModalidade(ag.modalidade || 'online');
    setFormPrimeiroAtendimento(Boolean(ag.primeiroAtendimento));
    setFormVendedorId(vendedorTravadoId || ag.vendedorId || '');
    setFormTitulo(ag.titulo || '');
    setFormOportunidadeId(ag.oportunidadeId || '');
    setFormMeetLink(ag.googleMeetLink || '');
    setFormLocalOuObs(ag.localOuObs || '');
    setMostrarExtras(Boolean(ag.oportunidadeId || ag.googleMeetLink || ag.localOuObs));
    setModalOpen(true);
  };

  useEffect(() => {
    if (!modoSomenteLeitura && abrirModalNovoSignal > 0) {
      abrirModalNovo(hojeISO, clienteInicialModalId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrirModalNovoSignal, modoSomenteLeitura]);

  const handleSelecionarCliente = (cli: Cliente | null) => {
    setFormCliente(cli);
    setFormOportunidadeId('');
    if (!agendamentoEditando && cli) {
      setFormPrimeiroAtendimento(!clienteJaTeveAgendamento(cli.id));
      if (!vendedorTravadoId && cli.vendedorId) {
        setFormVendedorId(cli.vendedorId);
      }
    }
  };

  const agendamentosFiltradosBase = useMemo(() => {
    return agendamentos
      .filter((ag) => {
        if (vendedorTravadoId && ag.vendedorId && ag.vendedorId !== vendedorTravadoId) {
          return false;
        }
        if (podeFiltrarVendedor && filtroVendedorId !== 'todos' && ag.vendedorId !== filtroVendedorId) {
          return false;
        }
        if (filtroStatus !== 'todos' && ag.status !== filtroStatus) {
          return false;
        }
        return true;
      })
      .sort((a, b) => new Date(a.inicioEm).getTime() - new Date(b.inicioEm).getTime());
  }, [agendamentos, vendedorTravadoId, podeFiltrarVendedor, filtroVendedorId, filtroStatus]);

  // Dias da semana (Seg–Sáb)
  const diasSemanaSegSab = useMemo(() => {
    const segunda = obterSegundaFeiraDaSemana(dataReferencia);
    return Array.from({ length: 6 }, (_, i) => adicionarDiasISO(segunda, i));
  }, [dataReferencia]);

  // Agendamentos do dia selecionado
  const agendamentosDoDia = useMemo(
    () => agendamentosFiltradosBase.filter((ag) => extrairDataLocalISO(ag.inicioEm) === dataReferencia),
    [agendamentosFiltradosBase, dataReferencia]
  );

  // Próximos agendamentos ativos (quando em Lista do Dia, ajuda a enxergar o que vem depois)
  const proximosAgendamentos = useMemo(
    () =>
      agendamentosFiltradosBase
        .filter((ag) => {
          const dt = extrairDataLocalISO(ag.inicioEm);
          return dt > dataReferencia && ag.status === 'agendado';
        })
        .slice(0, 6),
    [agendamentosFiltradosBase, dataReferencia]
  );

  // Agrupamento por dia na semana Seg–Sáb
  const agendamentosPorDiaSemana = useMemo(() => {
    const mapa = new Map<string, CrmAgendamento[]>();
    diasSemanaSegSab.forEach((d) => mapa.set(d, []));
    agendamentosFiltradosBase.forEach((ag) => {
      const dt = extrairDataLocalISO(ag.inicioEm);
      const lista = mapa.get(dt);
      if (lista) lista.push(ag);
    });
    return mapa;
  }, [agendamentosFiltradosBase, diasSemanaSegSab]);

  // KPIs rápidos
  const resumoKpis = useMemo(() => {
    let hoje = 0;
    let compareceram = 0;
    let naoCompareceram = 0;
    let pendentes = 0;

    agendamentosFiltradosBase.forEach((ag) => {
      const dt = extrairDataLocalISO(ag.inicioEm);
      if (dt === hojeISO && ag.status !== 'cancelado') hoje += 1;
      if (ag.status === 'agendado') pendentes += 1;
      if (ag.status === 'compareceu') compareceram += 1;
      if (ag.status === 'nao_compareceu') naoCompareceram += 1;
    });

    const totalConcluidos = compareceram + naoCompareceram;
    const taxaComparecimento =
      totalConcluidos > 0 ? Math.round((compareceram / totalConcluidos) * 100) : 0;

    return { hoje, pendentes, compareceram, naoCompareceram, taxaComparecimento };
  }, [agendamentosFiltradosBase, hojeISO]);

  const oportunidadesDoCliente = useMemo(
    () =>
      oportunidades.filter(
        (o) => o.status === 'aberta' && (!formCliente || o.clienteId === formCliente.id)
      ),
    [oportunidades, formCliente]
  );

  const handleSubmitAgendamento = (e: React.FormEvent) => {
    e.preventDefault();
    if (modoSomenteLeitura) return;
    if (!formCliente && !formTitulo.trim()) {
      onFeedback?.('Selecione um cliente/lead ou informe o título do agendamento.', 'warning');
      return;
    }

    const vendIdFinal = vendedorTravadoId || formVendedorId || undefined;
    const vendObj = vendedores.find((v) => v.id === vendIdFinal);
    const vendNomeFinal =
      vendObj?.nome ||
      (usuarioLogado && (usuarioLogado.vendedorId === vendIdFinal || usuarioLogado.id === vendIdFinal)
        ? usuarioLogado.nome
        : agendamentoEditando?.vendedorNome);

    const { inicioEm, fimEm } = construirIsoInicioFim(formData, formHora, formDuracao);
    const clienteNome = formCliente?.nome || agendamentoEditando?.clienteNome;
    const tituloFinal =
      formTitulo.trim() ||
      (clienteNome ? `Atendimento — ${clienteNome}` : 'Atendimento Comercial');

    const registro: CrmAgendamento = {
      id: agendamentoEditando?.id || `agd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      empresaId: agendamentoEditando?.empresaId || empresaAtivaId,
      clienteId: formCliente?.id || agendamentoEditando?.clienteId,
      clienteNome,
      oportunidadeId: formOportunidadeId || undefined,
      vendedorId: vendIdFinal,
      vendedorNome: vendNomeFinal,
      titulo: tituloFinal,
      modalidade: formModalidade,
      primeiroAtendimento: formPrimeiroAtendimento,
      inicioEm,
      fimEm,
      localOuObs: formLocalOuObs.trim() || undefined,
      googleMeetLink: formMeetLink.trim() || undefined,
      status: agendamentoEditando?.status || 'agendado',
      realizadoEm: agendamentoEditando?.realizadoEm,
      remarcadoDeId: agendamentoEditando?.remarcadoDeId,
      googleCalendarId: agendamentoEditando?.googleCalendarId,
      googleEventId: agendamentoEditando?.googleEventId,
      googleHtmlLink: agendamentoEditando?.googleHtmlLink,
      syncStatus: agendamentoEditando?.syncStatus || 'local',
      createdAt: agendamentoEditando?.createdAt,
    };

    onSalvarAgendamento?.(registro);
    setModalOpen(false);
    setDataReferencia(formData);
    onFeedback?.(
      agendamentoEditando ? 'Agendamento atualizado!' : 'Agendamento criado na agenda!',
      'success'
    );
  };

  const handleMarcarCompareceu = (ag: CrmAgendamento) => {
    if (modoSomenteLeitura) return;
    const atualizado: CrmAgendamento = {
      ...ag,
      status: 'compareceu',
      realizadoEm: new Date().toISOString(),
    };
    onSalvarAgendamento?.(atualizado);
    onRegistrarComparecimento?.(atualizado);
    if (!onRegistrarComparecimento) {
      onFeedback?.(`Comparecimento registrado para ${ag.clienteNome || ag.titulo}.`, 'success');
    }
  };

  const handleMarcarNaoCompareceu = (ag: CrmAgendamento) => {
    if (modoSomenteLeitura) return;
    const atualizado: CrmAgendamento = {
      ...ag,
      status: 'nao_compareceu',
    };
    onSalvarAgendamento?.(atualizado);
    onRegistrarNaoComparecimento?.(atualizado);
    if (!onRegistrarNaoComparecimento) {
      onFeedback?.(
        `Não comparecimento registrado para ${ag.clienteNome || ag.titulo}.`,
        'warning'
      );
    }
  };

  const abrirDialogRemarcar = (ag: CrmAgendamento) => {
    if (modoSomenteLeitura) return;
    setRemarcarAlvo(ag);
    const dataAtualAg = extrairDataLocalISO(ag.inicioEm) || hojeISO;
    setRemarcarData(adicionarDiasISO(dataAtualAg >= hojeISO ? dataAtualAg : hojeISO, 1));
    setRemarcarHora(extrairHoraLocal(ag.inicioEm));
    setRemarcarDuracao(calcularDuracaoMinutos(ag.inicioEm, ag.fimEm));
  };

  const handleConfirmarRemarcacao = (e: React.FormEvent) => {
    e.preventDefault();
    if (modoSomenteLeitura || !remarcarAlvo) return;

    const { inicioEm, fimEm } = construirIsoInicioFim(remarcarData, remarcarHora, remarcarDuracao);
    const anteriorAtualizado: CrmAgendamento = {
      ...remarcarAlvo,
      status: 'remarcado',
    };
    const novoAgendamento: CrmAgendamento = {
      ...remarcarAlvo,
      id: `agd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      inicioEm,
      fimEm,
      status: 'agendado',
      realizadoEm: undefined,
      remarcadoDeId: remarcarAlvo.id,
      syncStatus: 'local',
      createdAt: new Date().toISOString(),
      updatedAt: undefined,
    };

    onSalvarAgendamento?.(anteriorAtualizado);
    onSalvarAgendamento?.(novoAgendamento);
    setRemarcarAlvo(null);
    setDataReferencia(remarcarData);
    onFeedback?.(
      `Reunião remarcada para ${formatarData(remarcarData)} às ${remarcarHora}.`,
      'success'
    );
  };

  const handleNavegarPeriodo = (direcao: -1 | 1) => {
    const passo = visualizacao === 'semana' ? 7 * direcao : direcao;
    setDataReferencia((prev) => adicionarDiasISO(prev, passo));
  };

  const renderCardAgendamento = (ag: CrmAgendamento, compacto = false) => {
    const statusCfg = STATUS_CONFIG[ag.status] || STATUS_CONFIG.agendado;
    const horaInicio = extrairHoraLocal(ag.inicioEm);
    const horaFim = extrairHoraLocal(ag.fimEm);
    const linkGoogle = gerarLinkGoogleAgenda(ag);
    const concluidoOuCancelado = ag.status === 'compareceu' || ag.status === 'cancelado' || ag.status === 'remarcado';

    const corBordaStatus =
      ag.status === 'compareceu'
        ? alpha(theme.palette.success.main, 0.45)
        : ag.status === 'nao_compareceu'
          ? alpha(theme.palette.error.main, 0.45)
          : ag.status === 'remarcado'
            ? alpha(theme.palette.warning.main, 0.45)
            : 'divider';

    return (
      <Paper
        key={ag.id}
        elevation={0}
        variant="outlined"
        sx={{
          p: compacto ? 1.25 : 1.75,
          borderRadius: '8px',
          borderColor: corBordaStatus,
          bgcolor:
            ag.status === 'cancelado' || ag.status === 'remarcado'
              ? alpha(theme.palette.action.disabledBackground, 0.22)
              : 'background.paper',
          opacity: ag.status === 'cancelado' || ag.status === 'remarcado' ? 0.78 : 1,
          transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
          '&:hover': {
            borderColor: alpha(theme.palette.primary.main, 0.45),
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexDirection: compacto ? 'column' : { xs: 'column', md: 'row' },
            alignItems: compacto ? 'stretch' : { xs: 'stretch', md: 'center' },
            justifyContent: 'space-between',
            gap: compacto ? 1 : 1.5,
          }}
        >
          {/* Bloco horário + cliente + badges */}
          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5, minWidth: 0, flex: 1 }}>
            <Box
              sx={{
                minWidth: compacto ? 54 : 68,
                px: compacto ? 0.85 : 1.1,
                py: compacto ? 0.5 : 0.75,
                borderRadius: '6px',
                bgcolor: alpha(theme.palette.primary.main, isDark ? 0.16 : 0.08),
                color: 'primary.main',
                textAlign: 'center',
                flexShrink: 0,
              }}
            >
              <Typography
                variant={compacto ? 'caption' : 'subtitle2'}
                sx={{
                  fontWeight: 800,
                  fontVariantNumeric: 'tabular-nums',
                  lineHeight: 1.1,
                  display: 'block',
                }}
              >
                {horaInicio}
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  fontSize: '0.66rem',
                  color: 'text.secondary',
                  fontVariantNumeric: 'tabular-nums',
                  display: 'block',
                  mt: 0.15,
                }}
              >
                {horaFim}
              </Typography>
            </Box>

            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                {ag.clienteId && onAbrirCliente360 ? (
                  <Button
                    size="small"
                    variant="text"
                    onClick={() => onAbrirCliente360(ag.clienteId, ag.clienteNome)}
                    sx={{
                      p: 0,
                      minWidth: 0,
                      fontWeight: 700,
                      fontSize: compacto ? '0.8rem' : '0.9rem',
                      textAlign: 'left',
                      textTransform: 'none',
                      color: 'text.primary',
                      '&:hover': { color: 'primary.main', bgcolor: 'transparent' },
                    }}
                  >
                    {ag.clienteNome || ag.titulo}
                  </Button>
                ) : (
                  <Typography
                    variant={compacto ? 'body2' : 'subtitle2'}
                    sx={{ fontWeight: 700, color: 'text.primary' }}
                    noWrap
                  >
                    {ag.clienteNome || ag.titulo}
                  </Typography>
                )}

                <Chip
                  size="small"
                  label={statusCfg.label}
                  color={statusCfg.color}
                  variant={ag.status === 'agendado' ? 'outlined' : 'filled'}
                  sx={{ height: 20, fontSize: '0.67rem', fontWeight: 700, borderRadius: '6px' }}
                />

                <Chip
                  size="small"
                  icon={
                    ag.modalidade === 'presencial' ? (
                      <StorefrontIcon sx={{ fontSize: '13px !important' }} />
                    ) : (
                      <VideocamOutlinedIcon sx={{ fontSize: '13px !important' }} />
                    )
                  }
                  label={ag.modalidade === 'presencial' ? 'Presencial' : 'Online'}
                  variant="outlined"
                  sx={{ height: 20, fontSize: '0.67rem', fontWeight: 600, borderRadius: '6px' }}
                />

                {ag.primeiroAtendimento && (
                  <Chip
                    size="small"
                    label="1º Atend."
                    color="info"
                    variant="outlined"
                    sx={{ height: 20, fontSize: '0.66rem', fontWeight: 700, borderRadius: '6px' }}
                  />
                )}
              </Box>

              {!compacto && ag.titulo && ag.clienteNome && !ag.titulo.includes(ag.clienteNome) && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                  {ag.titulo}
                </Typography>
              )}

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', mt: 0.5 }}>
                {ag.vendedorNome && (
                  <Typography variant="caption" color="text.secondary">
                    Consultor: <strong>{ag.vendedorNome}</strong>
                  </Typography>
                )}
                {ag.googleMeetLink && (
                  <Button
                    size="small"
                    variant="text"
                    component="a"
                    href={ag.googleMeetLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    startIcon={<VideocamOutlinedIcon sx={{ fontSize: '14px !important' }} />}
                    sx={{ p: 0, minWidth: 0, fontSize: '0.72rem', textTransform: 'none' }}
                  >
                    Abrir Meet
                  </Button>
                )}
                {ag.localOuObs && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.35 }}
                  >
                    <PlaceOutlinedIcon sx={{ fontSize: 13 }} />
                    {ag.localOuObs}
                  </Typography>
                )}
              </Box>
            </Box>
          </Box>

          {/* Ações de 1 clique */}
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.65,
              flexWrap: 'wrap',
              justifyContent: compacto ? 'flex-start' : { xs: 'flex-start', md: 'flex-end' },
              flexShrink: 0,
            }}
          >
            {!modoSomenteLeitura && !concluidoOuCancelado && (
              <>
                <Button
                  size="small"
                  variant="contained"
                  color="success"
                  startIcon={<CheckCircleOutlineIcon sx={{ fontSize: '15px !important' }} />}
                  onClick={() => handleMarcarCompareceu(ag)}
                  sx={{
                    borderRadius: '6px',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    px: 1.15,
                    py: 0.35,
                    minHeight: 28,
                    textTransform: 'none',
                  }}
                >
                  Compareceu
                </Button>
                {ag.status !== 'nao_compareceu' && (
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    startIcon={<EventBusyIcon sx={{ fontSize: '15px !important' }} />}
                    onClick={() => handleMarcarNaoCompareceu(ag)}
                    sx={{
                      borderRadius: '6px',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      px: 1.1,
                      py: 0.35,
                      minHeight: 28,
                      textTransform: 'none',
                    }}
                  >
                    Não Compareceu
                  </Button>
                )}
              </>
            )}

            {!modoSomenteLeitura && ag.status !== 'cancelado' && ag.status !== 'remarcado' && (
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                startIcon={<UpdateIcon sx={{ fontSize: '15px !important' }} />}
                onClick={() => abrirDialogRemarcar(ag)}
                sx={{
                  borderRadius: '6px',
                  borderColor: 'divider',
                  fontSize: '0.73rem',
                  fontWeight: 600,
                  px: 1.1,
                  py: 0.35,
                  minHeight: 28,
                  textTransform: 'none',
                }}
              >
                Remarcar
              </Button>
            )}

            <Tooltip title="Adicionar ao Google Agenda">
              <Button
                size="small"
                variant="outlined"
                color="primary"
                component="a"
                href={linkGoogle}
                target="_blank"
                rel="noopener noreferrer"
                startIcon={<OpenInNewIcon sx={{ fontSize: '14px !important' }} />}
                sx={{
                  borderRadius: '6px',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  px: 1,
                  py: 0.35,
                  minHeight: 28,
                  textTransform: 'none',
                }}
              >
                Google Agenda
              </Button>
            </Tooltip>

            <Tooltip title="Baixar arquivo .ics (Outlook / Apple / Google)">
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                startIcon={<DownloadIcon sx={{ fontSize: '14px !important' }} />}
                onClick={() => {
                  baixarArquivoIcsAgendamento(ag);
                  onFeedback?.('Arquivo .ics baixado!', 'info');
                }}
                sx={{
                  borderRadius: '6px',
                  borderColor: 'divider',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  px: 1,
                  py: 0.35,
                  minHeight: 28,
                  textTransform: 'none',
                }}
              >
                .ics
              </Button>
            </Tooltip>

            {!modoSomenteLeitura && (
              <Tooltip title="Editar agendamento">
                <IconButton size="small" onClick={() => abrirModalEditar(ag)}>
                  <EditOutlinedIcon sx={{ fontSize: 17 }} />
                </IconButton>
              </Tooltip>
            )}

            {!modoSomenteLeitura && onExcluirAgendamento && (
              <Tooltip title="Excluir agendamento">
                <IconButton
                  size="small"
                  color="error"
                  onClick={() => {
                    onExcluirAgendamento(ag.id);
                    onFeedback?.('Agendamento excluído.', 'info');
                  }}
                >
                  <DeleteOutlineIcon sx={{ fontSize: 17 }} />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        </Box>
      </Paper>
    );
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}>
      {/* Mini resumo operacional */}
      <Grid container spacing={1.5}>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Paper variant="outlined" sx={{ p: 1.75, borderRadius: '8px' }}>
            <Typography variant="caption" color="primary.main" sx={{ fontWeight: 700, letterSpacing: '0.3px' }}>
              HOJE
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.25 }}>
              {resumoKpis.hoje}
            </Typography>
          </Paper>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Paper variant="outlined" sx={{ p: 1.75, borderRadius: '8px' }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, letterSpacing: '0.3px' }}>
              AGUARDANDO
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.25 }}>
              {resumoKpis.pendentes}
            </Typography>
          </Paper>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Paper variant="outlined" sx={{ p: 1.75, borderRadius: '8px' }}>
            <Typography variant="caption" color="success.main" sx={{ fontWeight: 700, letterSpacing: '0.3px' }}>
              COMPARECERAM
            </Typography>
            <Typography
              variant="h5"
              sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: 'success.main', mt: 0.25 }}
            >
              {resumoKpis.compareceram}
            </Typography>
          </Paper>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Paper variant="outlined" sx={{ p: 1.75, borderRadius: '8px' }}>
            <Typography variant="caption" color="error.main" sx={{ fontWeight: 700, letterSpacing: '0.3px' }}>
              NO-SHOW · TX. COMP.
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mt: 0.25 }}>
              <Typography
                variant="h5"
                sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: 'error.main' }}
              >
                {resumoKpis.naoCompareceram}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                ({resumoKpis.taxaComparecimento}% comp.)
              </Typography>
            </Box>
          </Paper>
        </Grid>
      </Grid>

      {/* Cabeçalho compacto de controles */}
      <Paper
        elevation={0}
        variant="outlined"
        sx={{
          p: 1.5,
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1.25,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={visualizacao}
            onChange={(_, val) => {
              if (val) setVisualizacao(val);
            }}
            sx={{
              '& .MuiToggleButton-root': {
                borderRadius: '6px',
                textTransform: 'none',
                fontWeight: 700,
                fontSize: '0.78rem',
                px: 1.25,
                py: 0.5,
              },
            }}
          >
            <ToggleButton value="dia">
              <ViewListIcon sx={{ fontSize: 16, mr: 0.6 }} />
              Lista do Dia
            </ToggleButton>
            <ToggleButton value="semana">
              <ViewWeekIcon sx={{ fontSize: 16, mr: 0.6 }} />
              Semana
            </ToggleButton>
          </ToggleButtonGroup>

          <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <IconButton size="small" onClick={() => handleNavegarPeriodo(-1)} aria-label="Período anterior">
              <ChevronLeftIcon fontSize="small" />
            </IconButton>
            <Button
              size="small"
              variant={dataReferencia === hojeISO ? 'contained' : 'outlined'}
              onClick={() => setDataReferencia(hojeISO)}
              sx={{
                borderRadius: '6px',
                minWidth: 0,
                px: 1.2,
                py: 0.35,
                fontSize: '0.76rem',
                fontWeight: 700,
                textTransform: 'none',
              }}
            >
              Hoje
            </Button>
            <IconButton size="small" onClick={() => handleNavegarPeriodo(1)} aria-label="Próximo período">
              <ChevronRightIcon fontSize="small" />
            </IconButton>
            {visualizacao === 'dia' ? (
              <TextField
                size="small"
                type="date"
                value={dataReferencia}
                onChange={(e) => {
                  if (e.target.value) setDataReferencia(e.target.value);
                }}
                sx={{
                  width: 146,
                  '& .MuiInputBase-root': { borderRadius: '6px', height: 32, fontSize: '0.8rem' },
                }}
              />
            ) : (
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', px: 0.75 }}
              >
                {formatarData(diasSemanaSegSab[0])} — {formatarData(diasSemanaSegSab[5])}
              </Typography>
            )}
          </Box>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <FormControl size="small" sx={{ minWidth: 132 }}>
            <InputLabel sx={{ fontSize: '0.8rem' }}>Status</InputLabel>
            <Select
              label="Status"
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value as 'todos' | CrmStatusAgendamento)}
              sx={{ borderRadius: '6px', height: 34, fontSize: '0.8rem' }}
            >
              <MenuItem value="todos">Todos os status</MenuItem>
              <MenuItem value="agendado">Agendado</MenuItem>
              <MenuItem value="compareceu">Compareceu</MenuItem>
              <MenuItem value="nao_compareceu">Não Compareceu</MenuItem>
              <MenuItem value="remarcado">Remarcado</MenuItem>
              <MenuItem value="cancelado">Cancelado</MenuItem>
            </Select>
          </FormControl>

          {podeFiltrarVendedor && (
            <FormControl size="small" sx={{ minWidth: 155 }}>
              <InputLabel sx={{ fontSize: '0.8rem' }}>Vendedor</InputLabel>
              <Select
                label="Vendedor"
                value={filtroVendedorId}
                onChange={(e) => setFiltroVendedorId(e.target.value)}
                sx={{ borderRadius: '6px', height: 34, fontSize: '0.8rem' }}
              >
                <MenuItem value="todos">Toda a equipe</MenuItem>
                {vendedores.map((v) => (
                  <MenuItem key={v.id} value={v.id}>
                    {v.nome}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}

          {!modoSomenteLeitura && (
            <Button
              size="small"
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => abrirModalNovo(dataReferencia)}
              sx={{
                borderRadius: '8px',
                fontWeight: 700,
                px: 1.75,
                height: 34,
                textTransform: 'none',
              }}
            >
              Novo Agendamento
            </Button>
          )}
        </Box>
      </Paper>

      {/* VISUALIZAÇÃO 1: LISTA DO DIA */}
      {visualizacao === 'dia' && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <TodayIcon fontSize="small" color="primary" />
              <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                {dataReferencia === hojeISO
                  ? `Agenda de Hoje — ${formatarDataExtensoCurta(dataReferencia)}`
                  : formatarDataExtensoCurta(dataReferencia)}
              </Typography>
              <Chip
                size="small"
                label={agendamentosDoDia.length}
                color={agendamentosDoDia.length > 0 ? 'primary' : 'default'}
                sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700, borderRadius: '6px' }}
              />
            </Box>
          </Box>

          {agendamentosDoDia.length === 0 ? (
            <Paper
              elevation={0}
              variant="outlined"
              sx={{ p: 4, textAlign: 'center', borderRadius: '10px' }}
            >
              <EventAvailableIcon sx={{ fontSize: 38, color: 'text.disabled', mb: 1 }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Nenhum agendamento para {formatarData(dataReferencia)}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, mb: modoSomenteLeitura ? 0 : 2 }}>
                {modoSomenteLeitura
                  ? 'Não há atendimentos registrados para esta data.'
                  : 'Agende um atendimento presencial ou online em 4 campos rápidos e envie para o Google Agenda.'}
              </Typography>
              {!modoSomenteLeitura && (
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => abrirModalNovo(dataReferencia)}
                  sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 700 }}
                >
                  + Novo Agendamento
                </Button>
              )}
            </Paper>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
              {agendamentosDoDia.map((ag) => renderCardAgendamento(ag, false))}
            </Box>
          )}

          {proximosAgendamentos.length > 0 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, mt: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <CalendarMonthIcon fontSize="small" color="action" />
                <Typography variant="overline" sx={{ fontWeight: 800, color: 'text.secondary' }}>
                  Próximos Agendamentos Confirmados
                </Typography>
                <Chip
                  size="small"
                  label={proximosAgendamentos.length}
                  sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700, borderRadius: '6px' }}
                />
              </Box>
              {proximosAgendamentos.map((ag) => (
                <Box key={`prox_${ag.id}`} sx={{ display: 'flex', flexDirection: 'column', gap: 0.4 }}>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, color: 'text.secondary', pl: 0.5 }}
                  >
                    {formatarDataExtensoCurta(extrairDataLocalISO(ag.inicioEm))}
                  </Typography>
                  {renderCardAgendamento(ag, false)}
                </Box>
              ))}
            </Box>
          )}
        </Box>
      )}

      {/* VISUALIZAÇÃO 2: GRADE SEMANAL (SEG–SÁB) */}
      {visualizacao === 'semana' && (
        <Grid container spacing={1.5}>
          {diasSemanaSegSab.map((diaISO) => {
            const listaDia = agendamentosPorDiaSemana.get(diaISO) || [];
            const ehHoje = diaISO === hojeISO;
            const dtObj = parseDataLocal(diaISO);
            const nomeDia = DIAS_SEMANA_CURTO[dtObj.getDay()];

            return (
              <Grid key={diaISO} size={{ xs: 12, sm: 6, lg: 4, xl: 2 }}>
                <Paper
                  elevation={0}
                  variant="outlined"
                  sx={{
                    height: '100%',
                    minHeight: 260,
                    borderRadius: '10px',
                    borderColor: ehHoje ? 'primary.main' : 'divider',
                    bgcolor: ehHoje
                      ? alpha(theme.palette.primary.main, isDark ? 0.08 : 0.03)
                      : 'background.paper',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                  }}
                >
                  <Box
                    sx={{
                      px: 1.5,
                      py: 1,
                      borderBottom: 1,
                      borderColor: 'divider',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      bgcolor: ehHoje
                        ? alpha(theme.palette.primary.main, isDark ? 0.16 : 0.08)
                        : alpha(theme.palette.text.primary, 0.02),
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <Typography
                        variant="subtitle2"
                        sx={{
                          fontWeight: 800,
                          color: ehHoje ? 'primary.main' : 'text.primary',
                        }}
                      >
                        {nomeDia}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{ fontVariantNumeric: 'tabular-nums', color: 'text.secondary', fontWeight: 600 }}
                      >
                        {formatarData(diaISO).slice(0, 5)}
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <Chip
                        size="small"
                        label={listaDia.length}
                        color={listaDia.length > 0 ? 'primary' : 'default'}
                        sx={{ height: 19, fontSize: '0.67rem', fontWeight: 700, borderRadius: '6px' }}
                      />
                      {!modoSomenteLeitura && (
                        <Tooltip title={`Agendar em ${formatarData(diaISO)}`}>
                          <IconButton size="small" onClick={() => abrirModalNovo(diaISO)}>
                            <AddIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Box>
                  </Box>

                  <Box sx={{ p: 1, display: 'flex', flexDirection: 'column', gap: 1, flex: 1 }}>
                    {listaDia.length === 0 ? (
                      <Box
                        sx={{
                          flex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          py: 3,
                        }}
                      >
                        <Typography variant="caption" color="text.disabled">
                          Livre
                        </Typography>
                      </Box>
                    ) : (
                      listaDia.map((ag) => renderCardAgendamento(ag, true))
                    )}
                  </Box>
                </Paper>
              </Grid>
            );
          })}
        </Grid>
      )}

      {/* MODAL DE CRIAÇÃO RÁPIDA (4 CAMPOS ESSENCIAIS) */}
      {!modoSomenteLeitura && (
      <>
      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        fullWidth
        maxWidth="sm"
        slotProps={{ paper: { sx: { borderRadius: '10px' } } }}
      >
        <Box component="form" onSubmit={handleSubmitAgendamento}>
          <DialogTitle sx={{ fontWeight: 800, pb: 1.5 }}>
            {agendamentoEditando ? 'Editar Agendamento' : 'Novo Agendamento'}
          </DialogTitle>
          <Divider />
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
            {/* Campo 1: Cliente / Lead */}
            <Autocomplete
              options={clientes}
              value={formCliente}
              onChange={(_, val) => handleSelecionarCliente(val)}
              getOptionLabel={(opt) => opt.nome || ''}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              renderOption={(props, option) => {
                const { key, ...rest } = props;
                return (
                  <Box component="li" key={key} {...rest} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {option.nome}
                    </Typography>
                    {option.telefone && (
                      <Typography variant="caption" color="text.secondary">
                        {option.telefone}
                      </Typography>
                    )}
                  </Box>
                );
              }}
              renderInput={(params) => (
                <TextField
                  {...params}
                  size="small"
                  label="1. Cliente / Lead"
                  placeholder="Buscar cliente por nome..."
                  required={!formTitulo.trim()}
                />
              )}
            />

            {/* Campo 2: Data + Hora início + Duração em chips */}
            <Grid container spacing={1.5} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 6, sm: 4.5 }}>
                <TextField
                  size="small"
                  fullWidth
                  required
                  type="date"
                  label="2. Data"
                  value={formData}
                  onChange={(e) => setFormData(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 3.5 }}>
                <TextField
                  size="small"
                  fullWidth
                  required
                  type="time"
                  label="Hora início"
                  value={formHora}
                  onChange={(e) => setFormHora(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                  {DURACOES_OPCOES.map((opt) => (
                    <Chip
                      key={opt.minutos}
                      label={opt.label}
                      size="small"
                      clickable
                      color={formDuracao === opt.minutos ? 'primary' : 'default'}
                      variant={formDuracao === opt.minutos ? 'filled' : 'outlined'}
                      onClick={() => setFormDuracao(opt.minutos)}
                      sx={{ fontWeight: 700, borderRadius: '6px', flex: 1 }}
                    />
                  ))}
                </Box>
              </Grid>
            </Grid>

            {/* Campo 3: Modalidade + Checkbox 1º Atendimento */}
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 1.5,
                p: 1.25,
                borderRadius: '8px',
                border: 1,
                borderColor: 'divider',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                  3. Modalidade:
                </Typography>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={formModalidade}
                  onChange={(_, val) => {
                    if (val) setFormModalidade(val);
                  }}
                  sx={{
                    '& .MuiToggleButton-root': {
                      borderRadius: '6px',
                      textTransform: 'none',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      px: 1.25,
                      py: 0.35,
                    },
                  }}
                >
                  <ToggleButton value="presencial">
                    <StorefrontIcon sx={{ fontSize: 15, mr: 0.5 }} />
                    Presencial
                  </ToggleButton>
                  <ToggleButton value="online">
                    <VideocamOutlinedIcon sx={{ fontSize: 15, mr: 0.5 }} />
                    Online
                  </ToggleButton>
                </ToggleButtonGroup>
              </Box>

              <FormControlLabel
                control={
                  <Checkbox
                    size="small"
                    checked={formPrimeiroAtendimento}
                    onChange={(e) => setFormPrimeiroAtendimento(e.target.checked)}
                  />
                }
                label={
                  <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.82rem' }}>
                    1º Atendimento
                  </Typography>
                }
                sx={{ m: 0 }}
              />
            </Box>

            {/* Campo 4: Vendedor Responsável */}
            <FormControl fullWidth size="small" disabled={Boolean(vendedorTravadoId)}>
              <InputLabel>4. Vendedor Responsável</InputLabel>
              <Select
                label="4. Vendedor Responsável"
                value={vendedorTravadoId || formVendedorId}
                onChange={(e) => setFormVendedorId(e.target.value)}
              >
                {!vendedorTravadoId && (
                  <MenuItem value="">
                    <em>Não atribuído</em>
                  </MenuItem>
                )}
                {vendedores.map((v) => (
                  <MenuItem key={v.id} value={v.id}>
                    {v.nome}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* Campos opcionais recolhidos / discretos */}
            <Box>
              <Button
                type="button"
                size="small"
                variant="text"
                color="inherit"
                onClick={() => setMostrarExtras((prev) => !prev)}
                endIcon={mostrarExtras ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                sx={{
                  px: 0.5,
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  color: 'text.secondary',
                  textTransform: 'none',
                }}
              >
                Campos opcionais (título, oportunidade, link Meet / local)
              </Button>
              <Collapse in={mostrarExtras}>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, pt: 1.25 }}>
                  <TextField
                    size="small"
                    fullWidth
                    label="Título personalizado (opcional)"
                    placeholder="Padrão: Atendimento — Nome do Cliente"
                    value={formTitulo}
                    onChange={(e) => setFormTitulo(e.target.value)}
                  />
                  {oportunidadesDoCliente.length > 0 && (
                    <FormControl fullWidth size="small">
                      <InputLabel>Oportunidade vinculada (opcional)</InputLabel>
                      <Select
                        label="Oportunidade vinculada (opcional)"
                        value={formOportunidadeId}
                        onChange={(e) => setFormOportunidadeId(e.target.value)}
                      >
                        <MenuItem value="">
                          <em>Nenhuma</em>
                        </MenuItem>
                        {oportunidadesDoCliente.map((op) => (
                          <MenuItem key={op.id} value={op.id}>
                            {op.titulo}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  )}
                  <TextField
                    size="small"
                    fullWidth
                    label="Link do Google Meet / Videochamada (opcional)"
                    placeholder="https://meet.google.com/..."
                    value={formMeetLink}
                    onChange={(e) => setFormMeetLink(e.target.value)}
                  />
                  <TextField
                    size="small"
                    fullWidth
                    multiline
                    rows={2}
                    label="Local / Observações (opcional)"
                    placeholder="Endereço da reunião ou pauta rápida..."
                    value={formLocalOuObs}
                    onChange={(e) => setFormLocalOuObs(e.target.value)}
                  />
                </Box>
              </Collapse>
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.75 }}>
            <Button onClick={() => setModalOpen(false)} sx={{ textTransform: 'none' }}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="contained"
              sx={{ borderRadius: '8px', fontWeight: 700, textTransform: 'none' }}
            >
              {agendamentoEditando ? 'Salvar Alterações' : 'Confirmar Agendamento'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* DIALOG SIMPLES DE REMARCAR */}
      <Dialog
        open={Boolean(remarcarAlvo)}
        onClose={() => setRemarcarAlvo(null)}
        fullWidth
        maxWidth="xs"
        slotProps={{ paper: { sx: { borderRadius: '10px' } } }}
      >
        <Box component="form" onSubmit={handleConfirmarRemarcacao}>
          <DialogTitle sx={{ fontWeight: 800, pb: 1.25 }}>Remarcar Atendimento</DialogTitle>
          <Divider />
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
            {remarcarAlvo && (
              <Typography variant="body2" color="text.secondary">
                Cliente: <strong>{remarcarAlvo.clienteNome || remarcarAlvo.titulo}</strong>
              </Typography>
            )}
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 7 }}>
                <TextField
                  size="small"
                  fullWidth
                  required
                  type="date"
                  label="Nova data"
                  value={remarcarData}
                  onChange={(e) => setRemarcarData(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Grid>
              <Grid size={{ xs: 5 }}>
                <TextField
                  size="small"
                  fullWidth
                  required
                  type="time"
                  label="Novo horário"
                  value={remarcarHora}
                  onChange={(e) => setRemarcarHora(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Grid>
            </Grid>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, mr: 0.5 }}>
                Duração:
              </Typography>
              {DURACOES_OPCOES.map((opt) => (
                <Chip
                  key={opt.minutos}
                  label={opt.label}
                  size="small"
                  clickable
                  color={remarcarDuracao === opt.minutos ? 'primary' : 'default'}
                  variant={remarcarDuracao === opt.minutos ? 'filled' : 'outlined'}
                  onClick={() => setRemarcarDuracao(opt.minutos)}
                  sx={{ fontWeight: 700, borderRadius: '6px' }}
                />
              ))}
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.5 }}>
            <Button onClick={() => setRemarcarAlvo(null)} sx={{ textTransform: 'none' }}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="contained"
              sx={{ borderRadius: '8px', fontWeight: 700, textTransform: 'none' }}
            >
              Salvar Nova Data
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
      </>
      )}
    </Box>
  );
};
