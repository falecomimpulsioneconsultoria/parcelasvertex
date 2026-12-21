import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  ButtonBase,
  Chip,
  Collapse,
  Divider,
  Grid,
  Paper,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import HandshakeIcon from '@mui/icons-material/Handshake';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import DescriptionIcon from '@mui/icons-material/Description';
import PaidIcon from '@mui/icons-material/Paid';
import VerifiedIcon from '@mui/icons-material/Verified';
import InsightsIcon from '@mui/icons-material/Insights';
import CancelIcon from '@mui/icons-material/Cancel';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';
import ViewKanbanIcon from '@mui/icons-material/ViewKanban';
import TodayIcon from '@mui/icons-material/Today';
import PeopleIcon from '@mui/icons-material/People';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import StorefrontIcon from '@mui/icons-material/Storefront';
import VideocamIcon from '@mui/icons-material/Videocam';
import BoltIcon from '@mui/icons-material/Bolt';
import PercentIcon from '@mui/icons-material/Percent';
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import PaymentsIcon from '@mui/icons-material/Payments';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import DonutLargeIcon from '@mui/icons-material/DonutLarge';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
} from 'recharts';
import type {
  Cliente,
  CrmAgendamento,
  CrmEtapaFunil,
  CrmInteracao,
  CrmOportunidade,
  CrmTarefa,
  LancamentoVenda,
} from '../types';
import { FunilVendasVisual } from './FunilVendasVisual';
import type { NavViewId } from './layout/navigationConfig';
import {
  calcularMetricasComerciais,
  obterDataLocalHojeISO,
  type CanalDistribuicaoItem,
} from '../utils/comercialMetrics';
import { formatarData, formatarMoeda, formatarMoedaEixo } from '../utils/formatters';
import { getGeminiSurfaceTokens } from '../theme/geminiTheme';

export interface DashboardComercialProps {
  vendas: LancamentoVenda[];
  clientes: Cliente[];
  oportunidades: CrmOportunidade[];
  interacoes: CrmInteracao[];
  tarefas: CrmTarefa[];
  agendamentos?: CrmAgendamento[];
  etapas: CrmEtapaFunil[];
  dataInicio: string;
  dataFim: string;
  onChangePeriodo: (inicio: string, fim: string) => void;
  onNavegarPara: (view: NavViewId) => void;
  mostrarAtalhosOperacionais?: boolean;
  onAbrirCliente360?: (clienteId: string) => void;
}

const formatarInteiro = (valor: number): string =>
  Math.round(Number.isFinite(valor) ? valor : 0).toLocaleString('pt-BR');

const formatarPercentualBR = (valor: number): string => {
  const seguro = Number.isFinite(valor) ? valor : 0;
  return `${seguro.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
};

const formatarDataHoraBR = (iso?: string | null): string => {
  if (!iso) return 'Sem registros';
  const limpo = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpo)) {
    return `${formatarData(limpo)} 00:00`;
  }
  const dt = new Date(limpo);
  if (!Number.isNaN(dt.getTime())) {
    const dia = String(dt.getDate()).padStart(2, '0');
    const mes = String(dt.getMonth() + 1).padStart(2, '0');
    const ano = dt.getFullYear();
    const hora = String(dt.getHours()).padStart(2, '0');
    const min = String(dt.getMinutes()).padStart(2, '0');
    return `${dia}/${mes}/${ano} ${hora}:${min}`;
  }
  const somenteData = formatarData(limpo);
  return somenteData && somenteData !== '—' ? `${somenteData} 00:00` : 'Sem registros';
};

const formatarDataRecenciaBR = (iso?: string | null): string => {
  if (!iso) return 'Sem registros';
  const formatada = formatarData(iso);
  return formatada && formatada !== '—' ? formatada : 'Sem registros';
};

interface CanalTooltipPayloadEntry {
  payload?: CanalDistribuicaoItem;
}

interface CanalChartTooltipProps {
  active?: boolean;
  payload?: CanalTooltipPayloadEntry[];
  modo: 'qtd' | 'valor';
  total: number;
  unidadeSingular: string;
  unidadePlural: string;
}

const CanalChartTooltip: React.FC<CanalChartTooltipProps> = ({
  active,
  payload,
  modo,
  total,
  unidadeSingular,
  unidadePlural,
}) => {
  const theme = useTheme();
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  const valorBase = modo === 'valor' ? item.valor : item.qtd;
  const pct = total > 0 ? (valorBase / total) * 100 : 0;
  const rotuloQtd = item.qtd === 1 ? unidadeSingular : unidadePlural;

  return (
    <Paper
      elevation={0}
      variant="outlined"
      sx={{
        px: 1.5,
        py: 1.1,
        borderRadius: 3,
        bgcolor: 'background.paper',
        borderColor: 'divider',
        boxShadow: theme.shadows[4],
        minWidth: 150,
      }}
    >
      <Typography
        variant="caption"
        sx={{
          fontWeight: 700,
          color: 'text.primary',
          display: 'block',
          mb: 0.35,
        }}
      >
        {item.canal}
      </Typography>
      {modo === 'valor' && (
        <Typography
          variant="body2"
          sx={{
            fontFamily: 'Outfit, sans-serif',
            fontWeight: 800,
            fontVariantNumeric: 'tabular-nums',
            color: 'text.primary',
            lineHeight: 1.2,
          }}
        >
          {formatarMoeda(item.valor)}
        </Typography>
      )}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          mt: modo === 'valor' ? 0.25 : 0,
        }}
      >
        <Typography
          variant="caption"
          sx={{
            color: 'text.secondary',
            fontVariantNumeric: 'tabular-nums',
            fontWeight: 600,
          }}
        >
          {formatarInteiro(item.qtd)} {rotuloQtd}
        </Typography>
        <Typography
          variant="caption"
          sx={{
            color: 'primary.main',
            fontVariantNumeric: 'tabular-nums',
            fontWeight: 700,
          }}
        >
          {formatarPercentualBR(pct)}
        </Typography>
      </Box>
    </Paper>
  );
};

interface CanalDonutCardProps {
  titulo: string;
  subtitulo: string;
  dados: CanalDistribuicaoItem[];
  modo: 'qtd' | 'valor';
  unidadeSingular: string;
  unidadePlural: string;
  canalFiltro: string | null;
  onToggleCanal: (canal: string) => void;
  obterCorCanal: (canal: string) => string;
}

const CanalDonutCard: React.FC<CanalDonutCardProps> = ({
  titulo,
  subtitulo,
  dados,
  modo,
  unidadeSingular,
  unidadePlural,
  canalFiltro,
  onToggleCanal,
  obterCorCanal,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const surfaces = getGeminiSurfaceTokens(isDark);

  const dadosFiltrados = useMemo(
    () => dados.filter((item) => (modo === 'valor' ? item.valor > 0 || item.qtd > 0 : item.qtd > 0)),
    [dados, modo]
  );

  const totalValor = useMemo(
    () => dadosFiltrados.reduce((acc, item) => acc + (modo === 'valor' ? item.valor : item.qtd), 0),
    [dadosFiltrados, modo]
  );

  const totalQtd = useMemo(
    () => dadosFiltrados.reduce((acc, item) => acc + item.qtd, 0),
    [dadosFiltrados]
  );

  const dataKey = modo === 'valor' ? 'valor' : 'qtd';
  const itensLegenda = dadosFiltrados.slice(0, 5);
  const restantes = Math.max(0, dadosFiltrados.length - itensLegenda.length);

  return (
    <Paper
      elevation={0}
      variant="outlined"
      className="tw-surface-card"
      sx={{
        p: 2.5,
        height: '100%',
        borderRadius: 1.5,
        borderColor: 'divider',
        bgcolor: 'background.paper',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="subtitle1"
              sx={{
                fontFamily: 'Outfit, sans-serif',
                fontWeight: 700,
                color: 'text.primary',
                lineHeight: 1.2,
              }}
            >
              {titulo}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.25 }}>
              {subtitulo}
            </Typography>
          </Box>
          <Box
            sx={{
              width: 30,
              height: 30,
              borderRadius: 1,
              bgcolor: surfaces.pillBg,
              color: 'text.secondary',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <DonutLargeIcon sx={{ fontSize: 16 }} />
          </Box>
        </Box>

        <Box
          sx={{
            width: '100%',
            height: 184,
            mt: 1,
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {dadosFiltrados.length === 0 || totalValor <= 0 ? (
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                gap: 1,
                px: 2,
              }}
            >
              <Box
                sx={{
                  width: 96,
                  height: 96,
                  borderRadius: '50%',
                  border: `8px solid ${surfaces.pillBg}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'text.secondary',
                }}
              >
                <Typography
                  variant="body2"
                  sx={{
                    fontFamily: 'Outfit, sans-serif',
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                    color: 'text.secondary',
                  }}
                >
                  {modo === 'valor' ? 'R$ 0' : '0'}
                </Typography>
              </Box>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                Sem registros no período
              </Typography>
            </Box>
          ) : (
            <>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={dadosFiltrados}
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={76}
                    paddingAngle={dadosFiltrados.length > 1 ? 3 : 0}
                    dataKey={dataKey}
                    nameKey="canal"
                    stroke="none"
                    onClick={(_data, index) => {
                      const item = dadosFiltrados[index];
                      if (item?.canal) onToggleCanal(item.canal);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    {dadosFiltrados.map((entry) => {
                      const cor = obterCorCanal(entry.canal);
                      const selecionado = canalFiltro === entry.canal;
                      return (
                        <Cell
                          key={entry.canal}
                          fill={cor}
                          opacity={!canalFiltro || selecionado ? 1 : 0.35}
                          style={{ cursor: 'pointer', outline: 'none' }}
                        />
                      );
                    })}
                  </Pie>
                  <ChartTooltip
                    content={
                      <CanalChartTooltip
                        modo={modo}
                        total={totalValor}
                        unidadeSingular={unidadeSingular}
                        unidadePlural={unidadePlural}
                      />
                    }
                  />
                </PieChart>
              </ResponsiveContainer>

              <Box
                sx={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  pointerEvents: 'none',
                  textAlign: 'center',
                  px: 3,
                }}
              >
                <Typography
                  variant="caption"
                  sx={{
                    color: 'text.secondary',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.4px',
                    fontSize: '0.62rem',
                  }}
                >
                  Total
                </Typography>
                <Typography
                  variant="subtitle1"
                  sx={{
                    fontFamily: 'Outfit, sans-serif',
                    fontWeight: 800,
                    fontVariantNumeric: 'tabular-nums',
                    color: 'text.primary',
                    lineHeight: 1.15,
                    fontSize: modo === 'valor' ? '0.96rem' : '1.15rem',
                  }}
                >
                  {modo === 'valor' ? formatarMoedaEixo(totalValor) : formatarInteiro(totalQtd)}
                </Typography>
                {modo === 'valor' && (
                  <Typography
                    variant="caption"
                    sx={{
                      color: 'text.secondary',
                      fontVariantNumeric: 'tabular-nums',
                      fontSize: '0.66rem',
                    }}
                  >
                    {formatarInteiro(totalQtd)} {totalQtd === 1 ? unidadeSingular : unidadePlural}
                  </Typography>
                )}
              </Box>
            </>
          )}
        </Box>
      </Box>

      {itensLegenda.length > 0 && (
        <Box sx={{ mt: 1.5, pt: 1.25, borderTop: `1px solid ${theme.palette.divider}`, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          {itensLegenda.map((item) => {
            const cor = obterCorCanal(item.canal);
            const ativo = canalFiltro === item.canal;
            const valorItem = modo === 'valor' ? item.valor : item.qtd;
            const pct = totalValor > 0 ? (valorItem / totalValor) * 100 : 0;

            return (
              <Tooltip
                key={item.canal}
                title={
                  ativo
                    ? `Clique para remover filtro do canal ${item.canal}`
                    : `Clique para filtrar todo o painel por ${item.canal}`
                }
                arrow
                enterDelay={350}
              >
                <ButtonBase
                  onClick={() => onToggleCanal(item.canal)}
                  aria-pressed={ativo}
                  sx={{
                    width: '100%',
                    px: 1,
                    py: 0.55,
                    borderRadius: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                    textAlign: 'left',
                    bgcolor: ativo ? surfaces.navActiveBg : 'transparent',
                    color: ativo ? surfaces.navActiveColor : 'text.primary',
                    transition: 'background-color 0.15s ease',
                    '&:hover': {
                      bgcolor: ativo ? surfaces.navActiveBg : surfaces.navHoverBg,
                    },
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.85, minWidth: 0 }}>
                    <Box
                      sx={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        bgcolor: cor,
                        flexShrink: 0,
                      }}
                    />
                    <Typography
                      variant="caption"
                      noWrap
                      sx={{
                        fontWeight: ativo ? 700 : 600,
                        color: 'inherit',
                        fontSize: '0.76rem',
                      }}
                    >
                      {item.canal}
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.75, flexShrink: 0 }}>
                    <Typography
                      variant="caption"
                      sx={{
                        fontWeight: 700,
                        fontVariantNumeric: 'tabular-nums',
                        color: 'inherit',
                        fontSize: '0.76rem',
                      }}
                    >
                      {modo === 'valor' ? formatarMoeda(item.valor) : formatarInteiro(item.qtd)}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{
                        color: ativo ? surfaces.navActiveColor : 'text.secondary',
                        fontVariantNumeric: 'tabular-nums',
                        fontSize: '0.68rem',
                        fontWeight: 600,
                      }}
                    >
                      {pct.toFixed(0)}%
                    </Typography>
                  </Box>
                </ButtonBase>
              </Tooltip>
            );
          })}

          {restantes > 0 && (
            <Typography
              variant="caption"
              sx={{ color: 'text.secondary', px: 1, pt: 0.25, fontSize: '0.7rem' }}
            >
              +{restantes} {restantes === 1 ? 'outro canal' : 'outros canais'}
            </Typography>
          )}
        </Box>
      )}
    </Paper>
  );
};

interface SecaoTituloProps {
  titulo: string;
  subtitulo: string;
  icone?: React.ReactNode;
  acao?: React.ReactNode;
}

const SecaoTitulo: React.FC<SecaoTituloProps> = ({ titulo, subtitulo, icone, acao }) => (
  <Box
    sx={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: { xs: 'flex-start', sm: 'center' },
      flexDirection: { xs: 'column', sm: 'row' },
      gap: 1,
    }}
  >
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
      {icone && (
        <Box
          sx={{
            width: 32,
            height: 32,
            borderRadius: 1,
            bgcolor: 'action.hover',
            color: 'primary.main',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {icone}
        </Box>
      )}
      <Box>
        <Typography
          variant="subtitle1"
          sx={{
            fontFamily: 'Outfit, sans-serif',
            fontWeight: 700,
            color: 'text.primary',
            lineHeight: 1.2,
          }}
        >
          {titulo}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
          {subtitulo}
        </Typography>
      </Box>
    </Box>
    {acao}
  </Box>
);

export const DashboardComercial: React.FC<DashboardComercialProps> = ({
  vendas,
  clientes,
  oportunidades,
  interacoes,
  tarefas,
  agendamentos = [],
  etapas,
  dataInicio,
  dataFim,
  onChangePeriodo,
  onNavegarPara,
  mostrarAtalhosOperacionais = false,
  onAbrirCliente360,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const surfaces = getGeminiSurfaceTokens(isDark);

  const [canalFiltro, setCanalFiltro] = useState<string | null>(null);
  const [mostrarMetricasDetalhadas, setMostrarMetricasDetalhadas] = useState<boolean>(false);
  const hojeISO = useMemo(() => obterDataLocalHojeISO(), []);

  const metricas = useMemo(
    () =>
      calcularMetricasComerciais({
        clientes,
        oportunidades,
        interacoes,
        tarefas,
        agendamentos,
        vendas,
        etapas,
        dataInicio,
        dataFim,
        canalFiltro,
        hoje: hojeISO,
      }),
    [clientes, oportunidades, interacoes, tarefas, agendamentos, vendas, etapas, dataInicio, dataFim, canalFiltro, hojeISO]
  );

  // Paleta de canais derivada 100% do tema Gemini (Claro e Escuro)
  const paletaCanais = useMemo(
    () => [
      theme.palette.primary.main,
      theme.palette.success.main,
      theme.palette.secondary.main,
      theme.palette.warning.main,
      theme.palette.info.main,
      theme.palette.error.main,
      theme.palette.primary.light,
      alpha(theme.palette.secondary.main, 0.72),
    ],
    [theme]
  );

  const mapaCoresCanal = useMemo(() => {
    const map = new Map<string, string>();
    metricas.canaisDisponiveis.forEach((canal, idx) => {
      map.set(canal, paletaCanais[idx % paletaCanais.length]);
    });
    return map;
  }, [metricas.canaisDisponiveis, paletaCanais]);

  const obterCorCanal = (canal: string): string =>
    mapaCoresCanal.get(canal) ?? theme.palette.primary.main;

  const handleToggleCanal = (canal: string) => {
    setCanalFiltro((prev) => (prev === canal ? null : canal));
  };

  const handleVerMesAtual = () => {
    const agora = new Date();
    const ano = agora.getFullYear();
    const mes = agora.getMonth();
    const inicio = `${ano}-${String(mes + 1).padStart(2, '0')}-01`;
    const ultimoDia = new Date(ano, mes + 1, 0).getDate();
    const fim = `${ano}-${String(mes + 1).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;
    onChangePeriodo(inicio, fim);
  };

  const mesAtualAtivo = useMemo(() => {
    const agora = new Date();
    const ano = agora.getFullYear();
    const mes = agora.getMonth();
    const inicio = `${ano}-${String(mes + 1).padStart(2, '0')}-01`;
    const ultimoDia = new Date(ano, mes + 1, 0).getDate();
    const fim = `${ano}-${String(mes + 1).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;
    return dataInicio === inicio && dataFim === fim;
  }, [dataInicio, dataFim]);

  // Seção 3 — 10 Contadores Operacionais do Funil
  const contadoresFunil = useMemo(
    () => [
      {
        label: 'Total de Leads Cadastrados',
        valor: metricas.totalLeadsCadastrados,
        icone: <PeopleIcon sx={{ fontSize: 16 }} />,
        accent: theme.palette.primary.main,
      },
      {
        label: 'Total de Leads Indefinidos',
        valor: metricas.totalLeadsIndefinidos,
        icone: <PeopleIcon sx={{ fontSize: 16 }} />,
        accent: theme.palette.text.secondary,
      },
      {
        label: 'Total de Leads Parcelados',
        valor: metricas.totalLeadsParcelados,
        icone: <PeopleIcon sx={{ fontSize: 16 }} />,
        accent: theme.palette.info.main,
      },
      {
        label: 'Não Compareceu',
        valor: metricas.naoCompareceu,
        icone: <EventBusyIcon sx={{ fontSize: 16 }} />,
        accent: theme.palette.error.main,
      },
      {
        label: 'Total de Agendamentos',
        valor: metricas.totalAgendamentos,
        icone: <EventAvailableIcon sx={{ fontSize: 16 }} />,
        accent: theme.palette.secondary.main,
      },
      {
        label: 'Total de Atendimentos',
        valor: metricas.totalAtendimentos,
        icone: <SupportAgentIcon sx={{ fontSize: 16 }} />,
        accent: theme.palette.success.main,
      },
      {
        label: 'Atendimentos Presenciais',
        valor: metricas.atendimentosPresenciais,
        icone: <StorefrontIcon sx={{ fontSize: 16 }} />,
        accent: theme.palette.primary.main,
      },
      {
        label: '1º Atendimento Presencial',
        valor: metricas.primeiroAtendimentoPresencial,
        icone: <StorefrontIcon sx={{ fontSize: 16 }} />,
        accent: theme.palette.info.main,
      },
      {
        label: 'Atendimentos Online',
        valor: metricas.atendimentosOnline,
        icone: <VideocamIcon sx={{ fontSize: 16 }} />,
        accent: theme.palette.secondary.main,
      },
      {
        label: '1º Atendimento Online',
        valor: metricas.primeiroAtendimentoOnline,
        icone: <VideocamIcon sx={{ fontSize: 16 }} />,
        accent: theme.palette.warning.main,
      },
    ],
    [metricas, theme]
  );

  // Seção 3b — 5 Contadores de Pulso do Dia (Hoje)
  const contadoresHoje = useMemo(
    () => [
      { label: 'Leads Cadastrados do Dia', valor: metricas.leadsCadastradosDia },
      { label: 'Leads Atualizados do Dia', valor: metricas.leadsAtualizadosDia },
      { label: 'Agendados do Dia', valor: metricas.agendadosDia },
      { label: 'Agendamentos Para Hoje', valor: metricas.agendamentosParaHoje },
      { label: 'Realizados do Dia', valor: metricas.realizadosDia },
    ],
    [metricas]
  );

  // Seção 4 — 10 Taxas de Conversão
  const taxasConversao = useMemo(
    () => [
      {
        label: 'Leads Totais x Leads Parcelados',
        valor: metricas.leadsTotaisVsParcelados,
        grupo: 'Funil',
        accent: theme.palette.info.main,
        destaque: false,
      },
      {
        label: 'Leads Parcelados x Agendamentos',
        valor: metricas.leadsParceladosVsAgendamentos,
        grupo: 'Funil',
        accent: theme.palette.info.main,
        destaque: false,
      },
      {
        label: 'Agendamentos x Atendimentos',
        valor: metricas.agendamentosVsAtendimentos,
        grupo: 'Funil',
        accent: theme.palette.primary.main,
        destaque: false,
      },
      {
        label: 'Atendimentos x Propostas (presenciais)',
        valor: metricas.atendimentosVsPropostasPresencial,
        grupo: 'Presencial',
        accent: theme.palette.primary.main,
        destaque: false,
      },
      {
        label: 'Propostas x Fechamentos (presenciais)',
        valor: metricas.propostasVsFechamentosPresencial,
        grupo: 'Presencial',
        accent: theme.palette.primary.main,
        destaque: false,
      },
      {
        label: 'Atendimentos x Fechamentos (presenciais)',
        valor: metricas.atendimentosVsFechamentosPresencial,
        grupo: 'Presencial',
        accent: theme.palette.primary.main,
        destaque: false,
      },
      {
        label: 'Atendimentos x Propostas (online)',
        valor: metricas.atendimentosVsPropostasOnline,
        grupo: 'Online',
        accent: theme.palette.secondary.main,
        destaque: false,
      },
      {
        label: 'Propostas x Fechamentos (online)',
        valor: metricas.propostasVsFechamentosOnline,
        grupo: 'Online',
        accent: theme.palette.secondary.main,
        destaque: false,
      },
      {
        label: 'Atendimentos x Fechamentos (online)',
        valor: metricas.atendimentosVsFechamentosOnline,
        grupo: 'Online',
        accent: theme.palette.secondary.main,
        destaque: false,
      },
      {
        label: 'Atendimentos x Fechamento',
        valor: metricas.atendimentosVsFechamentoGeral,
        grupo: 'Geral',
        accent: theme.palette.success.main,
        destaque: true,
      },
    ],
    [metricas, theme]
  );

  // Seção 5 — Esteira de Contratos (6 indicadores)
  const etapasEsteira = useMemo(
    () => [
      {
        etapa: '01',
        label: 'Total de Contratos',
        valor: metricas.esteiraContratos.totalContratos,
        accent: theme.palette.primary.main,
      },
      {
        etapa: '02',
        label: 'Contratos Pagos',
        valor: metricas.esteiraContratos.contratosPagos,
        accent: theme.palette.info.main,
      },
      {
        etapa: '03',
        label: 'Assinados',
        valor: metricas.esteiraContratos.assinados,
        accent: theme.palette.secondary.main,
      },
      {
        etapa: '04',
        label: 'Controle de Qualidade',
        valor: metricas.esteiraContratos.controleQualidade,
        accent: theme.palette.warning.main,
      },
      {
        etapa: '05',
        label: 'Pré-checadas',
        valor: metricas.esteiraContratos.preChecadas,
        accent: theme.palette.primary.light,
      },
      {
        etapa: '06',
        label: 'Checadas ADM',
        valor: metricas.esteiraContratos.checadasAdm,
        accent: theme.palette.success.main,
      },
    ],
    [metricas.esteiraContratos, theme]
  );

  // Seção 6 — 3 Modalidades de Venda
  const modalidadesVenda = useMemo(
    () => [
      {
        titulo: 'Linear Parcela',
        subtitulo: 'Comissão distribuída nas parcelas',
        metric: metricas.modalidades.linearParcela,
        icone: <ReceiptLongIcon sx={{ fontSize: 18 }} />,
        accent: theme.palette.primary.main,
      },
      {
        titulo: 'Linear Antecipada',
        subtitulo: 'Antecipação em parcela única',
        metric: metricas.modalidades.linearAntecipada,
        icone: <PaymentsIcon sx={{ fontSize: 18 }} />,
        accent: theme.palette.info.main,
      },
      {
        titulo: 'Adesão',
        subtitulo: 'Comissão na adesão + recorrência',
        metric: metricas.modalidades.adesao,
        icone: <WorkspacePremiumIcon sx={{ fontSize: 18 }} />,
        accent: theme.palette.success.main,
      },
    ],
    [metricas.modalidades, theme]
  );

  const totalEsteiraBase = metricas.esteiraContratos.totalContratos;
  const temCanceladas = metricas.vendasCanceladas.qtd > 0;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {/* ===================================================================== */}
      {/* BARRA SUPERIOR CONTEXTUAL DO DASHBOARD COMERCIAL                      */}
      {/* ===================================================================== */}
      <Paper
        elevation={0}
        variant="outlined"
        sx={{
          px: 2.5,
          py: 1.75,
          borderRadius: 1.5,
          borderColor: 'divider',
          bgcolor: 'background.paper',
          display: 'flex',
          alignItems: { xs: 'flex-start', md: 'center' },
          justifyContent: 'space-between',
          flexDirection: { xs: 'column', md: 'row' },
          gap: 1.5,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.25 }}>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.85 }}>
            <Box
              sx={{
                width: 30,
                height: 30,
                borderRadius: 1,
                bgcolor: alpha(theme.palette.primary.main, 0.12),
                color: 'primary.main',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CalendarMonthIcon sx={{ fontSize: 16 }} />
            </Box>
            <Box>
              <Typography
                variant="caption"
                sx={{
                  color: 'text.secondary',
                  fontWeight: 600,
                  display: 'block',
                  lineHeight: 1.1,
                }}
              >
                Período aplicado
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  fontFamily: 'Outfit, sans-serif',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  color: 'text.primary',
                  lineHeight: 1.25,
                }}
              >
                {formatarData(dataInicio)} até {formatarData(dataFim)}
              </Typography>
            </Box>
          </Box>

          <Button
            size="small"
            variant={mesAtualAtivo ? 'contained' : 'outlined'}
            color="primary"
            onClick={handleVerMesAtual}
            sx={{
              borderRadius: 1,
              px: 1.75,
              py: 0.45,
              fontSize: '0.78rem',
              ...(!mesAtualAtivo && {
                borderColor: 'divider',
                color: 'text.primary',
                '&:hover': {
                  borderColor: 'primary.main',
                  bgcolor: alpha(theme.palette.primary.main, 0.08),
                },
              }),
            }}
          >
            Ver mês atual
          </Button>

          {canalFiltro && (
            <Chip
              size="small"
              icon={<FilterAltOffIcon sx={{ fontSize: '15px !important' }} />}
              label={`Canal: ${canalFiltro}`}
              onDelete={() => setCanalFiltro(null)}
              sx={{
                bgcolor: surfaces.navActiveBg,
                color: surfaces.navActiveColor,
                fontWeight: 700,
                '& .MuiChip-icon': { color: surfaces.navActiveColor },
                '& .MuiChip-deleteIcon': {
                  color: surfaces.navActiveColor,
                  '&:hover': { color: 'text.primary' },
                },
              }}
            />
          )}
        </Box>

        {mostrarAtalhosOperacionais && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              startIcon={<ViewKanbanIcon sx={{ fontSize: 16 }} />}
              onClick={() => onNavegarPara('pipeline')}
              sx={{
                borderRadius: 1,
                borderColor: 'divider',
                color: 'text.secondary',
                px: 1.5,
                fontSize: '0.78rem',
                '&:hover': {
                  borderColor: 'primary.main',
                  color: 'text.primary',
                  bgcolor: surfaces.navHoverBg,
                },
              }}
            >
              Pipeline
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              startIcon={<TodayIcon sx={{ fontSize: 16 }} />}
              onClick={() => onNavegarPara('meu_dia')}
              sx={{
                borderRadius: 1,
                borderColor: 'divider',
                color: 'text.secondary',
                px: 1.5,
                fontSize: '0.78rem',
                '&:hover': {
                  borderColor: 'primary.main',
                  color: 'text.primary',
                  bgcolor: surfaces.navHoverBg,
                },
              }}
            >
              Agenda & Meu Dia
            </Button>
          </Box>
        )}
      </Paper>

      {/* ===================================================================== */}
      {/* FUNIL DE VENDAS VISUAL (7 DEGRAUS + DRILL-DOWN)                       */}
      {/* ===================================================================== */}
      <FunilVendasVisual
        funil={metricas.funilEvolucao}
        onAbrirCliente360={onAbrirCliente360}
        canalFiltro={canalFiltro}
      />

      {/* ===================================================================== */}
      {/* SEÇÃO 1 — FUNIL FINANCEIRO & PRODUÇÃO (7 CARDS)                       */}
      {/* ===================================================================== */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75 }}>
        <SecaoTitulo
          titulo="Funil Financeiro & Produção"
          subtitulo="Visão consolidada do pipeline de propostas até contratos pagos, checados e produção efetiva"
        />

        <Grid container spacing={2}>
          {/* Card 1: Propostas em Negociação */}
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <Paper
              elevation={0}
              variant="outlined"
              sx={{
                p: 2.5,
                height: '100%',
                borderRadius: 1.5,
                bgcolor: 'background.paper',
                borderColor: 'divider',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5 }}>
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 700,
                      color: 'text.secondary',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}
                  >
                    Propostas em Negociação
                  </Typography>
                  <Box
                    sx={{
                      p: 0.85,
                      borderRadius: 1,
                      bgcolor: alpha(theme.palette.info.main, 0.12),
                      color: 'info.main',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <HandshakeIcon sx={{ fontSize: 18 }} />
                  </Box>
                </Box>
                <Typography
                  variant="h4"
                  sx={{
                    fontFamily: 'Outfit, sans-serif',
                    fontWeight: 800,
                    fontSize: { xs: '1.4rem', sm: '1.55rem' },
                    fontVariantNumeric: 'tabular-nums',
                    color: 'text.primary',
                    lineHeight: 1.15,
                  }}
                >
                  {formatarMoeda(metricas.propostasEmNegociacao.valor)}
                </Typography>
              </Box>
              <Box sx={{ mt: 1.75, pt: 1.25, borderTop: `1px solid ${theme.palette.divider}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Oportunidades ativas
                </Typography>
                <Chip
                  size="small"
                  label={`${formatarInteiro(metricas.propostasEmNegociacao.qtd)} qtd`}
                  sx={{
                    height: 22,
                    fontSize: '0.72rem',
                    fontVariantNumeric: 'tabular-nums',
                    bgcolor: alpha(theme.palette.info.main, isDark ? 0.18 : 0.1),
                    color: 'info.main',
                  }}
                />
              </Box>
            </Paper>
          </Grid>

          {/* Card 2: Potencial Fechamento */}
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <Paper
              elevation={0}
              variant="outlined"
              sx={{
                p: 2.5,
                height: '100%',
                borderRadius: 1.5,
                bgcolor: 'background.paper',
                borderColor: 'divider',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5 }}>
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 700,
                      color: 'text.secondary',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}
                  >
                    Potencial Fechamento
                  </Typography>
                  <Box
                    sx={{
                      p: 0.85,
                      borderRadius: 1,
                      bgcolor: alpha(theme.palette.secondary.main, 0.12),
                      color: 'secondary.main',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <TrendingUpIcon sx={{ fontSize: 18 }} />
                  </Box>
                </Box>
                <Typography
                  variant="h4"
                  sx={{
                    fontFamily: 'Outfit, sans-serif',
                    fontWeight: 800,
                    fontSize: { xs: '1.4rem', sm: '1.55rem' },
                    fontVariantNumeric: 'tabular-nums',
                    color: 'text.primary',
                    lineHeight: 1.15,
                  }}
                >
                  {formatarMoeda(metricas.potencialFechamento.valor)}
                </Typography>
              </Box>
              <Box sx={{ mt: 1.75, pt: 1.25, borderTop: `1px solid ${theme.palette.divider}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Alta probabilidade
                </Typography>
                <Chip
                  size="small"
                  label={`${formatarInteiro(metricas.potencialFechamento.qtd)} qtd`}
                  sx={{
                    height: 22,
                    fontSize: '0.72rem',
                    fontVariantNumeric: 'tabular-nums',
                    bgcolor: alpha(theme.palette.secondary.main, isDark ? 0.18 : 0.1),
                    color: 'secondary.main',
                  }}
                />
              </Box>
            </Paper>
          </Grid>

          {/* Card 3: Contratos Gerados */}
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <Paper
              elevation={0}
              variant="outlined"
              sx={{
                p: 2.5,
                height: '100%',
                borderRadius: 1.5,
                bgcolor: 'background.paper',
                borderColor: 'divider',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5 }}>
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 700,
                      color: 'text.secondary',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}
                  >
                    Contratos Gerados
                  </Typography>
                  <Box
                    sx={{
                      p: 0.85,
                      borderRadius: 1,
                      bgcolor: alpha(theme.palette.primary.main, 0.12),
                      color: 'primary.main',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <DescriptionIcon sx={{ fontSize: 18 }} />
                  </Box>
                </Box>
                <Typography
                  variant="h4"
                  sx={{
                    fontFamily: 'Outfit, sans-serif',
                    fontWeight: 800,
                    fontSize: { xs: '1.4rem', sm: '1.55rem' },
                    fontVariantNumeric: 'tabular-nums',
                    color: 'text.primary',
                    lineHeight: 1.15,
                  }}
                >
                  {formatarMoeda(metricas.contratosGerados.valor)}
                </Typography>
              </Box>
              <Box sx={{ mt: 1.75, pt: 1.25, borderTop: `1px solid ${theme.palette.divider}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Contratos no período
                </Typography>
                <Chip
                  size="small"
                  label={`${formatarInteiro(metricas.contratosGerados.qtd)} qtd`}
                  sx={{
                    height: 22,
                    fontSize: '0.72rem',
                    fontVariantNumeric: 'tabular-nums',
                    bgcolor: alpha(theme.palette.primary.main, isDark ? 0.18 : 0.1),
                    color: 'primary.main',
                  }}
                />
              </Box>
            </Paper>
          </Grid>

          {/* Card 4: Vendas Checadas Total */}
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <Paper
              elevation={0}
              variant="outlined"
              sx={{
                p: 2.5,
                height: '100%',
                borderRadius: 1.5,
                bgcolor: 'background.paper',
                borderColor: 'divider',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5 }}>
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 700,
                      color: 'text.secondary',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}
                  >
                    Vendas Checadas Total
                  </Typography>
                  <Box
                    sx={{
                      p: 0.85,
                      borderRadius: 1,
                      bgcolor: alpha(theme.palette.success.main, 0.12),
                      color: 'success.main',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <VerifiedIcon sx={{ fontSize: 18 }} />
                  </Box>
                </Box>
                <Typography
                  variant="h4"
                  sx={{
                    fontFamily: 'Outfit, sans-serif',
                    fontWeight: 800,
                    fontSize: { xs: '1.4rem', sm: '1.55rem' },
                    fontVariantNumeric: 'tabular-nums',
                    color: 'text.primary',
                    lineHeight: 1.15,
                  }}
                >
                  {formatarMoeda(metricas.vendasChecadasTotal.valor)}
                </Typography>
              </Box>
              <Box sx={{ mt: 1.75, pt: 1.25, borderTop: `1px solid ${theme.palette.divider}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Validadas pela ADM
                </Typography>
                <Chip
                  size="small"
                  label={`${formatarInteiro(metricas.vendasChecadasTotal.qtd)} qtd`}
                  sx={{
                    height: 22,
                    fontSize: '0.72rem',
                    fontVariantNumeric: 'tabular-nums',
                    bgcolor: alpha(theme.palette.success.main, isDark ? 0.18 : 0.1),
                    color: 'success.main',
                  }}
                />
              </Box>
            </Paper>
          </Grid>

          {/* Card 5: Contratos Pagos (Valor R$ + 3 sub-indicadores) */}
          <Grid size={{ xs: 12, md: 6, lg: 5 }}>
            <Paper
              elevation={0}
              variant="outlined"
              sx={{
                p: 2.5,
                height: '100%',
                borderRadius: 1.5,
                bgcolor: 'background.paper',
                borderColor: 'divider',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.25 }}>
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 700,
                      color: 'text.secondary',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}
                  >
                    Contratos Pagos
                  </Typography>
                  <Box
                    sx={{
                      p: 0.85,
                      borderRadius: 1,
                      bgcolor: alpha(theme.palette.success.main, 0.12),
                      color: 'success.main',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <PaidIcon sx={{ fontSize: 18 }} />
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
                  <Typography
                    variant="h4"
                    sx={{
                      fontFamily: 'Outfit, sans-serif',
                      fontWeight: 800,
                      fontSize: { xs: '1.45rem', sm: '1.65rem' },
                      fontVariantNumeric: 'tabular-nums',
                      color: 'text.primary',
                      lineHeight: 1.15,
                    }}
                  >
                    {formatarMoeda(metricas.contratosPagos.valor)}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ color: 'text.secondary', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
                  >
                    ({formatarInteiro(metricas.contratosPagos.qtd)} contratos)
                  </Typography>
                </Box>
              </Box>

              <Box
                sx={{
                  mt: 2,
                  pt: 1.5,
                  borderTop: `1px solid ${theme.palette.divider}`,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: 1,
                }}
              >
                <Box sx={{ p: 1, borderRadius: 2.5, bgcolor: surfaces.pillBg }}>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', fontSize: '0.68rem', fontWeight: 600 }}>
                    Falta Assinar
                  </Typography>
                  <Typography
                    variant="subtitle1"
                    sx={{
                      fontFamily: 'Outfit, sans-serif',
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                      color: metricas.contratosPagos.faltaAssinar > 0 ? 'warning.main' : 'text.primary',
                      lineHeight: 1.2,
                    }}
                  >
                    {formatarInteiro(metricas.contratosPagos.faltaAssinar)}
                  </Typography>
                </Box>
                <Box sx={{ p: 1, borderRadius: 2.5, bgcolor: surfaces.pillBg }}>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', fontSize: '0.68rem', fontWeight: 600 }}>
                    Pagos
                  </Typography>
                  <Typography
                    variant="subtitle1"
                    sx={{
                      fontFamily: 'Outfit, sans-serif',
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                      color: 'success.main',
                      lineHeight: 1.2,
                    }}
                  >
                    {formatarInteiro(metricas.contratosPagos.pagos)}
                  </Typography>
                </Box>
                <Box sx={{ p: 1, borderRadius: 2.5, bgcolor: surfaces.pillBg }}>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', fontSize: '0.68rem', fontWeight: 600 }}>
                    Falta Ctrl Qualidade
                  </Typography>
                  <Typography
                    variant="subtitle1"
                    sx={{
                      fontFamily: 'Outfit, sans-serif',
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                      color: metricas.contratosPagos.faltaCtrlQualidade > 0 ? 'warning.main' : 'text.primary',
                      lineHeight: 1.2,
                    }}
                  >
                    {formatarInteiro(metricas.contratosPagos.faltaCtrlQualidade)}
                  </Typography>
                </Box>
              </Box>
            </Paper>
          </Grid>

          {/* Card 6: Produção Total (Valor R$ + 2 sub-indicadores: Presencial, Online) */}
          <Grid size={{ xs: 12, md: 6, lg: 4 }}>
            <Paper
              elevation={0}
              variant="outlined"
              sx={{
                p: 2.5,
                height: '100%',
                borderRadius: 1.5,
                bgcolor: 'background.paper',
                borderColor: 'divider',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.25 }}>
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 700,
                      color: 'text.secondary',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}
                  >
                    Produção Total
                  </Typography>
                  <Box
                    sx={{
                      p: 0.85,
                      borderRadius: 1,
                      bgcolor: alpha(theme.palette.primary.main, 0.12),
                      color: 'primary.main',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <InsightsIcon sx={{ fontSize: 18 }} />
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
                  <Typography
                    variant="h4"
                    sx={{
                      fontFamily: 'Outfit, sans-serif',
                      fontWeight: 800,
                      fontSize: { xs: '1.45rem', sm: '1.65rem' },
                      fontVariantNumeric: 'tabular-nums',
                      color: 'text.primary',
                      lineHeight: 1.15,
                    }}
                  >
                    {formatarMoeda(metricas.producaoTotal.valor)}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ color: 'text.secondary', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
                  >
                    ({formatarInteiro(metricas.producaoTotal.qtd)} vendas)
                  </Typography>
                </Box>
              </Box>

              <Box
                sx={{
                  mt: 2,
                  pt: 1.5,
                  borderTop: `1px solid ${theme.palette.divider}`,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: 1,
                }}
              >
                <Box sx={{ p: 1, borderRadius: 2.5, bgcolor: surfaces.pillBg, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.65 }}>
                    <StorefrontIcon sx={{ fontSize: 15, color: 'primary.main' }} />
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.72rem' }}>
                      Presencial
                    </Typography>
                  </Box>
                  <Typography
                    variant="subtitle1"
                    sx={{
                      fontFamily: 'Outfit, sans-serif',
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                      color: 'text.primary',
                      lineHeight: 1.1,
                    }}
                  >
                    {formatarInteiro(metricas.producaoTotal.presencial)}
                  </Typography>
                </Box>
                <Box sx={{ p: 1, borderRadius: 2.5, bgcolor: surfaces.pillBg, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.65 }}>
                    <VideocamIcon sx={{ fontSize: 15, color: 'secondary.main' }} />
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.72rem' }}>
                      Online
                    </Typography>
                  </Box>
                  <Typography
                    variant="subtitle1"
                    sx={{
                      fontFamily: 'Outfit, sans-serif',
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                      color: 'text.primary',
                      lineHeight: 1.1,
                    }}
                  >
                    {formatarInteiro(metricas.producaoTotal.online)}
                  </Typography>
                </Box>
              </Box>
            </Paper>
          </Grid>

          {/* Card 7: Vendas Canceladas */}
          <Grid size={{ xs: 12, md: 12, lg: 3 }}>
            <Paper
              elevation={0}
              variant="outlined"
              sx={{
                p: 2.5,
                height: '100%',
                borderRadius: 1.5,
                bgcolor: temCanceladas
                  ? alpha(theme.palette.error.main, isDark ? 0.09 : 0.04)
                  : 'background.paper',
                borderColor: temCanceladas
                  ? alpha(theme.palette.error.main, isDark ? 0.35 : 0.25)
                  : 'divider',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.25 }}>
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 700,
                      color: temCanceladas ? 'error.main' : 'text.secondary',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}
                  >
                    Vendas Canceladas
                  </Typography>
                  <Box
                    sx={{
                      p: 0.85,
                      borderRadius: 1,
                      bgcolor: alpha(theme.palette.error.main, 0.14),
                      color: 'error.main',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <CancelIcon sx={{ fontSize: 18 }} />
                  </Box>
                </Box>
                <Typography
                  variant="h4"
                  sx={{
                    fontFamily: 'Outfit, sans-serif',
                    fontWeight: 800,
                    fontSize: { xs: '1.45rem', sm: '1.65rem' },
                    fontVariantNumeric: 'tabular-nums',
                    color: temCanceladas ? 'error.main' : 'text.primary',
                    lineHeight: 1.15,
                  }}
                >
                  {formatarMoeda(metricas.vendasCanceladas.valor)}
                </Typography>
              </Box>

              <Box sx={{ mt: 2, pt: 1.5, borderTop: `1px solid ${theme.palette.divider}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Cancelamentos no período
                </Typography>
                <Chip
                  size="small"
                  label={`${formatarInteiro(metricas.vendasCanceladas.qtd)} qtd`}
                  sx={{
                    height: 22,
                    fontSize: '0.72rem',
                    fontVariantNumeric: 'tabular-nums',
                    bgcolor: alpha(theme.palette.error.main, isDark ? 0.2 : 0.12),
                    color: 'error.main',
                  }}
                />
              </Box>
            </Paper>
          </Grid>
        </Grid>
      </Box>

      {/* ===================================================================== */}
      {/* SEÇÃO 2 — 4 GRÁFICOS POR CANAL                                        */}
      {/* ===================================================================== */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75 }}>
        <SecaoTitulo
          titulo="Distribuição por Canal"
          subtitulo="Clique em qualquer fatia ou item da legenda para filtrar todo o dashboard por canal"
          acao={
            canalFiltro ? (
              <Button
                size="small"
                variant="outlined"
                color="primary"
                startIcon={<FilterAltOffIcon sx={{ fontSize: 16 }} />}
                onClick={() => setCanalFiltro(null)}
                sx={{ borderRadius: 1, fontSize: '0.76rem', px: 1.5 }}
              >
                Limpar filtro ({canalFiltro})
              </Button>
            ) : null
          }
        />

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6, xl: 3 }}>
            <CanalDonutCard
              titulo="Leads por Canal"
              subtitulo="Origem dos leads no período"
              dados={metricas.leadsPorCanal}
              modo="qtd"
              unidadeSingular="lead"
              unidadePlural="leads"
              canalFiltro={canalFiltro}
              onToggleCanal={handleToggleCanal}
              obterCorCanal={obterCorCanal}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, xl: 3 }}>
            <CanalDonutCard
              titulo="Agendamentos por Canal"
              subtitulo="Reuniões e contatos agendados"
              dados={metricas.agendamentosPorCanal}
              modo="qtd"
              unidadeSingular="agendamento"
              unidadePlural="agendamentos"
              canalFiltro={canalFiltro}
              onToggleCanal={handleToggleCanal}
              obterCorCanal={obterCorCanal}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, xl: 3 }}>
            <CanalDonutCard
              titulo="Propostas por Canal"
              subtitulo="Propostas geradas por origem"
              dados={metricas.propostasPorCanal}
              modo="qtd"
              unidadeSingular="proposta"
              unidadePlural="propostas"
              canalFiltro={canalFiltro}
              onToggleCanal={handleToggleCanal}
              obterCorCanal={obterCorCanal}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, xl: 3 }}>
            <CanalDonutCard
              titulo="Vendas por Canal"
              subtitulo="Volume financeiro fechado (R$)"
              dados={metricas.vendasPorCanal}
              modo="valor"
              unidadeSingular="venda"
              unidadePlural="vendas"
              canalFiltro={canalFiltro}
              onToggleCanal={handleToggleCanal}
              obterCorCanal={obterCorCanal}
            />
          </Grid>
        </Grid>
      </Box>

      {/* ===================================================================== */}
      {/* PULSO DO DIA (5 CONTADORES DE HOJE)                                   */}
      {/* ===================================================================== */}
      <Paper
        elevation={0}
        variant="outlined"
        sx={{
          p: 2.25,
          borderRadius: 1.5,
          borderColor: alpha(theme.palette.primary.main, isDark ? 0.35 : 0.25),
          bgcolor: alpha(theme.palette.primary.main, isDark ? 0.08 : 0.04),
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1,
            mb: 1.75,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Chip
              size="small"
              icon={<BoltIcon sx={{ fontSize: '15px !important' }} />}
              label="Hoje"
              color="primary"
              sx={{ height: 24, fontSize: '0.74rem', fontWeight: 700 }}
            />
            <Typography
              variant="subtitle2"
              sx={{
                fontFamily: 'Outfit, sans-serif',
                fontWeight: 700,
                color: 'text.primary',
              }}
            >
              Pulso do Dia
            </Typography>
          </Box>
          <Typography
            variant="caption"
            sx={{
              color: 'text.secondary',
              fontVariantNumeric: 'tabular-nums',
              fontWeight: 600,
            }}
          >
            Referência local: {formatarData(hojeISO)}
          </Typography>
        </Box>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: 'repeat(2, minmax(0, 1fr))',
              sm: 'repeat(3, minmax(0, 1fr))',
              md: 'repeat(5, minmax(0, 1fr))',
            },
            gap: 1.5,
          }}
        >
          {contadoresHoje.map((item) => (
            <Paper
              key={item.label}
              elevation={0}
              variant="outlined"
              sx={{
                p: 1.75,
                borderRadius: 1.5,
                borderColor: 'divider',
                bgcolor: 'background.paper',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 0.75,
              }}
            >
              <Typography
                variant="caption"
                sx={{
                  color: 'text.secondary',
                  fontWeight: 600,
                  lineHeight: 1.3,
                  fontSize: '0.73rem',
                }}
              >
                {item.label}
              </Typography>
              <Typography
                variant="h5"
                sx={{
                  fontFamily: 'Outfit, sans-serif',
                  fontWeight: 800,
                  fontVariantNumeric: 'tabular-nums',
                  color: 'primary.main',
                  lineHeight: 1.1,
                }}
              >
                {formatarInteiro(item.valor)}
              </Typography>
            </Paper>
          ))}
        </Box>
      </Paper>

      {/* ===================================================================== */}
      {/* SEÇÃO RECOLHÍVEL — MÉTRICAS DETALHADAS & TAXAS DE CONVERSÃO (20 IND.) */}
      {/* ===================================================================== */}
      <Paper
        elevation={0}
        variant="outlined"
        sx={{
          borderRadius: 1.5,
          borderColor: 'divider',
          bgcolor: 'background.paper',
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            px: 2.5,
            py: 1.75,
            display: 'flex',
            alignItems: { xs: 'flex-start', sm: 'center' },
            justifyContent: 'space-between',
            flexDirection: { xs: 'column', sm: 'row' },
            gap: 1.5,
            borderBottom: mostrarMetricasDetalhadas ? `1px solid ${theme.palette.divider}` : 'none',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
            <Box
              sx={{
                width: 32,
                height: 32,
                borderRadius: 1,
                bgcolor: 'action.hover',
                color: 'primary.main',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <PercentIcon sx={{ fontSize: 17 }} />
            </Box>
            <Box>
              <Typography
                variant="subtitle1"
                sx={{
                  fontFamily: 'Outfit, sans-serif',
                  fontWeight: 700,
                  color: 'text.primary',
                  lineHeight: 1.2,
                }}
              >
                Métricas detalhadas &amp; Taxas de conversão
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                10 contadores operacionais do funil + 10 taxas de conversão (geral, presencial e online)
              </Typography>
            </Box>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            {!mostrarMetricasDetalhadas && (
              <>
                <Chip
                  size="small"
                  label={`Atend.: ${formatarInteiro(metricas.totalAtendimentos)}`}
                  sx={{ height: 24, fontSize: '0.72rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                />
                <Chip
                  size="small"
                  color="success"
                  variant="outlined"
                  label={`Conv. Geral: ${formatarPercentualBR(metricas.atendimentosVsFechamentoGeral)}`}
                  sx={{ height: 24, fontSize: '0.72rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                />
              </>
            )}
            <Button
              size="small"
              variant="outlined"
              color="primary"
              endIcon={mostrarMetricasDetalhadas ? <ExpandLessIcon /> : <ExpandMoreIcon />}
              onClick={() => setMostrarMetricasDetalhadas((prev) => !prev)}
              sx={{
                borderRadius: 1,
                px: 1.5,
                fontSize: '0.78rem',
                fontWeight: 700,
                textTransform: 'none',
              }}
            >
              {mostrarMetricasDetalhadas ? 'Recolher métricas' : 'Expandir (20 indicadores)'}
            </Button>
          </Box>
        </Box>

        <Collapse in={mostrarMetricasDetalhadas}>
          <Box sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
            {/* 10 Contadores Operacionais */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <SecaoTitulo
                titulo="Operação do Funil"
                subtitulo="Volume operacional de leads, agendamentos, comparecimento e atendimentos no período"
              />

              <Paper
                elevation={0}
                variant="outlined"
                sx={{
                  borderRadius: 1.5,
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                  overflow: 'hidden',
                }}
              >
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: {
                      xs: 'repeat(2, minmax(0, 1fr))',
                      sm: 'repeat(3, minmax(0, 1fr))',
                      lg: 'repeat(5, minmax(0, 1fr))',
                    },
                  }}
                >
                  {contadoresFunil.map((item, idx) => (
                    <Box
                      key={item.label}
                      sx={{
                        p: 2,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 1,
                        borderRight: {
                          xs: idx % 2 === 1 ? 'none' : `1px solid ${theme.palette.divider}`,
                          sm: idx % 3 === 2 ? 'none' : `1px solid ${theme.palette.divider}`,
                          lg: idx % 5 === 4 ? 'none' : `1px solid ${theme.palette.divider}`,
                        },
                        borderBottom: {
                          xs: idx >= 8 ? 'none' : `1px solid ${theme.palette.divider}`,
                          sm: idx >= 9 ? 'none' : `1px solid ${theme.palette.divider}`,
                          lg: idx >= 5 ? 'none' : `1px solid ${theme.palette.divider}`,
                        },
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
                        <Typography
                          variant="caption"
                          sx={{
                            color: 'text.secondary',
                            fontWeight: 600,
                            lineHeight: 1.3,
                            fontSize: '0.74rem',
                          }}
                        >
                          {item.label}
                        </Typography>
                        <Box
                          sx={{
                            width: 26,
                            height: 26,
                            borderRadius: 1,
                            bgcolor: alpha(item.accent, isDark ? 0.16 : 0.1),
                            color: item.accent,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {item.icone}
                        </Box>
                      </Box>
                      <Typography
                        variant="h5"
                        sx={{
                          fontFamily: 'Outfit, sans-serif',
                          fontWeight: 800,
                          fontVariantNumeric: 'tabular-nums',
                          color: 'text.primary',
                          lineHeight: 1.1,
                        }}
                      >
                        {formatarInteiro(item.valor)}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Paper>
            </Box>

            {/* 10 Taxas de Conversão */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <SecaoTitulo
                titulo="Taxas de Conversão"
                subtitulo="Eficiência etapa a etapa do funil geral, presencial e online"
                icone={<PercentIcon sx={{ fontSize: 17 }} />}
              />

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: '1fr',
                    sm: 'repeat(2, minmax(0, 1fr))',
                    lg: 'repeat(5, minmax(0, 1fr))',
                  },
                  gap: 1.5,
                }}
              >
                {taxasConversao.map((taxa) => {
                  const barraPct = Math.min(100, Math.max(0, Number.isFinite(taxa.valor) ? taxa.valor : 0));
                  return (
                    <Paper
                      key={taxa.label}
                      elevation={0}
                      variant="outlined"
                      sx={{
                        p: 2,
                        borderRadius: 1.5,
                        borderColor: taxa.destaque
                          ? alpha(theme.palette.success.main, isDark ? 0.45 : 0.35)
                          : 'divider',
                        bgcolor: taxa.destaque
                          ? alpha(theme.palette.success.main, isDark ? 0.1 : 0.04)
                          : 'background.paper',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 1.25,
                      }}
                    >
                      <Box>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 0.75, mb: 0.85 }}>
                          <Chip
                            size="small"
                            label={taxa.grupo}
                            sx={{
                              height: 20,
                              fontSize: '0.66rem',
                              fontWeight: 700,
                              bgcolor: alpha(taxa.accent, isDark ? 0.18 : 0.1),
                              color: taxa.accent,
                            }}
                          />
                        </Box>
                        <Typography
                          variant="caption"
                          sx={{
                            color: 'text.secondary',
                            fontWeight: 600,
                            display: 'block',
                            lineHeight: 1.35,
                            minHeight: 34,
                          }}
                        >
                          {taxa.label}
                        </Typography>
                      </Box>

                      <Box>
                        <Typography
                          variant="h5"
                          sx={{
                            fontFamily: 'Outfit, sans-serif',
                            fontWeight: 800,
                            fontVariantNumeric: 'tabular-nums',
                            color: taxa.destaque ? 'success.main' : 'text.primary',
                            lineHeight: 1.15,
                            mb: 1,
                          }}
                        >
                          {formatarPercentualBR(taxa.valor)}
                        </Typography>
                        <Box
                          sx={{
                            height: 5,
                            borderRadius: 1,
                            bgcolor: surfaces.pillBg,
                            overflow: 'hidden',
                          }}
                        >
                          <Box
                            sx={{
                              width: `${barraPct}%`,
                              height: '100%',
                              borderRadius: 1,
                              bgcolor: taxa.accent,
                              transition: 'width 0.3s ease',
                            }}
                          />
                        </Box>
                      </Box>
                    </Paper>
                  );
                })}
              </Box>
            </Box>
          </Box>
        </Collapse>
      </Paper>

      {/* ===================================================================== */}
      {/* SEÇÃO 5 — ESTEIRA DE CONTRATOS (6 INDICADORES HORIZONTAIS)            */}
      {/* ===================================================================== */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75 }}>
        <SecaoTitulo
          titulo="Esteira de Contratos"
          subtitulo="Acompanhamento de pagamento, assinatura, qualidade e validação administrativa"
          icone={<AssignmentTurnedInIcon sx={{ fontSize: 17 }} />}
        />

        <Paper
          elevation={0}
          variant="outlined"
          sx={{
            borderRadius: 1.5,
            borderColor: 'divider',
            bgcolor: 'background.paper',
            overflow: 'hidden',
          }}
        >
          <Grid container>
            {etapasEsteira.map((item, idx) => {
              const pctBase =
                totalEsteiraBase > 0 ? Math.min(100, (item.valor / totalEsteiraBase) * 100) : 0;
              return (
                <Grid
                  key={item.label}
                  size={{ xs: 6, sm: 4, md: 2 }}
                  sx={{
                    p: 2.25,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 1,
                    borderBottom: {
                      xs: idx < 4 ? `1px solid ${theme.palette.divider}` : 'none',
                      sm: idx < 3 ? `1px solid ${theme.palette.divider}` : 'none',
                      md: 'none',
                    },
                    borderRight: {
                      xs: idx % 2 === 0 ? `1px solid ${theme.palette.divider}` : 'none',
                      sm: idx % 3 !== 2 ? `1px solid ${theme.palette.divider}` : 'none',
                      md: idx < 5 ? `1px solid ${theme.palette.divider}` : 'none',
                    },
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.75 }}>
                    <Typography
                      variant="caption"
                      sx={{
                        fontFamily: 'Outfit, sans-serif',
                        fontWeight: 700,
                        fontVariantNumeric: 'tabular-nums',
                        color: item.accent,
                        bgcolor: alpha(item.accent, isDark ? 0.18 : 0.1),
                        px: 0.85,
                        py: 0.2,
                        borderRadius: 1,
                        fontSize: '0.68rem',
                      }}
                    >
                      {item.etapa}
                    </Typography>
                    {idx > 0 && (
                      <Typography
                        variant="caption"
                        sx={{
                          color: 'text.secondary',
                          fontVariantNumeric: 'tabular-nums',
                          fontSize: '0.68rem',
                          fontWeight: 600,
                        }}
                      >
                        {pctBase.toFixed(0)}%
                      </Typography>
                    )}
                  </Box>

                  <Typography
                    variant="h4"
                    sx={{
                      fontFamily: 'Outfit, sans-serif',
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                      color: 'text.primary',
                      lineHeight: 1.1,
                      fontSize: '1.65rem',
                    }}
                  >
                    {formatarInteiro(item.valor)}
                  </Typography>

                  <Typography
                    variant="caption"
                    sx={{
                      color: 'text.secondary',
                      fontWeight: 600,
                      lineHeight: 1.3,
                      fontSize: '0.74rem',
                    }}
                  >
                    {item.label}
                  </Typography>
                </Grid>
              );
            })}
          </Grid>
        </Paper>
      </Box>

      {/* ===================================================================== */}
      {/* SEÇÃO 6 — RODAPÉ: RECÊNCIA + 3 MODALIDADES DE VENDA                   */}
      {/* ===================================================================== */}
      <Grid container spacing={2}>
        {/* Coluna Esquerda: Recência */}
        <Grid size={{ xs: 12, lg: 4 }}>
          <Paper
            elevation={0}
            variant="outlined"
            sx={{
              p: 2.5,
              height: '100%',
              borderRadius: 1.5,
              borderColor: 'divider',
              bgcolor: 'background.paper',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 1.75,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography
                variant="caption"
                sx={{
                  fontWeight: 700,
                  color: 'text.secondary',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Recência Comercial
              </Typography>
              <Box
                sx={{
                  p: 0.8,
                  borderRadius: 1,
                  bgcolor: surfaces.pillBg,
                  color: 'text.secondary',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AccessTimeIcon sx={{ fontSize: 17 }} />
              </Box>
            </Box>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Box>
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, display: 'block' }}>
                  Último Atendimento
                </Typography>
                <Typography
                  variant="subtitle1"
                  sx={{
                    fontFamily: 'Outfit, sans-serif',
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                    color: metricas.ultimoAtendimento ? 'text.primary' : 'text.secondary',
                    mt: 0.2,
                  }}
                >
                  {formatarDataHoraBR(metricas.ultimoAtendimento)}
                </Typography>
              </Box>

              <Divider />

              <Box>
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, display: 'block' }}>
                  Última Venda
                </Typography>
                <Typography
                  variant="subtitle1"
                  sx={{
                    fontFamily: 'Outfit, sans-serif',
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                    color: metricas.ultimaVenda ? 'text.primary' : 'text.secondary',
                    mt: 0.2,
                  }}
                >
                  {formatarDataRecenciaBR(metricas.ultimaVenda)}
                </Typography>
              </Box>
            </Box>
          </Paper>
        </Grid>

        {/* Coluna Direita: 3 Modalidades de Venda */}
        <Grid size={{ xs: 12, lg: 8 }}>
          <Grid container spacing={2} sx={{ height: '100%' }}>
            {modalidadesVenda.map((mod) => (
              <Grid key={mod.titulo} size={{ xs: 12, sm: 4 }}>
                <Paper
                  elevation={0}
                  variant="outlined"
                  sx={{
                    p: 2.5,
                    height: '100%',
                    borderRadius: 1.5,
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5 }}>
                      <Typography
                        variant="caption"
                        sx={{
                          fontWeight: 700,
                          color: 'text.secondary',
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px',
                        }}
                      >
                        {mod.titulo}
                      </Typography>
                      <Box
                        sx={{
                          p: 0.85,
                          borderRadius: 1,
                          bgcolor: alpha(mod.accent, 0.12),
                          color: mod.accent,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {mod.icone}
                      </Box>
                    </Box>

                    <Typography
                      variant="h5"
                      sx={{
                        fontFamily: 'Outfit, sans-serif',
                        fontWeight: 800,
                        fontVariantNumeric: 'tabular-nums',
                        color: 'text.primary',
                        lineHeight: 1.15,
                      }}
                    >
                      {formatarMoeda(mod.metric.valor)}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.5 }}>
                      {mod.subtitulo}
                    </Typography>
                  </Box>

                  <Box
                    sx={{
                      mt: 2,
                      pt: 1.25,
                      borderTop: `1px solid ${theme.palette.divider}`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      Contratos
                    </Typography>
                    <Chip
                      size="small"
                      label={`${formatarInteiro(mod.metric.qtd)} qtd`}
                      sx={{
                        height: 22,
                        fontSize: '0.72rem',
                        fontVariantNumeric: 'tabular-nums',
                        bgcolor: alpha(mod.accent, isDark ? 0.18 : 0.1),
                        color: mod.accent,
                      }}
                    />
                  </Box>
                </Paper>
              </Grid>
            ))}
          </Grid>
        </Grid>
      </Grid>
    </Box>
  );
};
