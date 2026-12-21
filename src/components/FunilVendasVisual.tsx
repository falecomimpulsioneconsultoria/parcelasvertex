import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  ButtonBase,
  Chip,
  Collapse,
  Divider,
  InputAdornment,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import FilterAltIcon from '@mui/icons-material/FilterAlt';
import FilterListIcon from '@mui/icons-material/FilterList';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import PeopleIcon from '@mui/icons-material/People';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import type { FunilDegrauItem } from '../utils/comercialMetrics';
import { formatarMoeda } from '../utils/formatters';
import { getGeminiSurfaceTokens } from '../theme/geminiTheme';

export interface FunilVendasVisualProps {
  funil: FunilDegrauItem[];
  onAbrirCliente360?: (clienteId: string) => void;
  canalFiltro?: string | null;
}

const CORES_DEGRAU_HEX = [
  '#2563eb', // blue-600
  '#0284c7', // sky-600
  '#4f46e5', // indigo-600
  '#7c3aed', // violet-600
  '#0891b2', // cyan-600
  '#0d9488', // teal-600
  '#059669', // emerald-600
];

const formatarPct = (valor: number): string => {
  const seguro = Number.isFinite(valor) ? valor : 0;
  return `${seguro.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
};

const formatarInt = (valor: number): string =>
  Math.round(Number.isFinite(valor) ? valor : 0).toLocaleString('pt-BR');

/**
 * Calcula larguras superior e inferior (%) de cada trapézio para formar
 * uma silhueta contínua de funil do topo (100%) até a base (~30%).
 */
function calcularGeometriaFunil(funil: FunilDegrauItem[]): Array<{
  topPct: number;
  bottomPct: number;
}> {
  const n = funil.length;
  if (n === 0) return [];
  if (n === 1) return [{ topPct: 100, bottomPct: 78 }];

  const maxQtd = Math.max(1, ...funil.map((d) => d.qtd));
  // Combina proporção real dos dados (45%) com afunilamento geométrico contínuo (55%)
  // para garantir que o funil sempre tenha formato de funil legível mesmo com valores próximos ou zerados.
  const limites: number[] = [100];
  for (let i = 1; i <= n; i++) {
    const progresso = i / n;
    const baseGeometrica = 100 - progresso * 66; // 100% -> 34%
    const itemRef = funil[Math.min(i, n - 1)];
    const proporcaoDados = 34 + (itemRef.qtd / maxQtd) * 66;
    const combinada = baseGeometrica * 0.6 + proporcaoDados * 0.4;
    // Garante monotonicidade estritamente decrescente (sempre afunila)
    const anterior = limites[i - 1];
    const valor = Math.max(28, Math.min(anterior - 5, combinada));
    limites.push(Number(valor.toFixed(2)));
  }

  return funil.map((_, idx) => ({
    topPct: limites[idx],
    bottomPct: limites[idx + 1],
  }));
}

export const FunilVendasVisual: React.FC<FunilVendasVisualProps> = ({
  funil,
  onAbrirCliente360,
  canalFiltro,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const surfaces = getGeminiSurfaceTokens(isDark);

  const [degrauSelecionadoId, setDegrauSelecionadoId] = useState<string | null>(null);
  const [buscaCliente, setBuscaCliente] = useState('');

  const degrauSelecionado = useMemo(
    () => funil.find((d) => d.id === degrauSelecionadoId) ?? null,
    [funil, degrauSelecionadoId]
  );

  const maiorGargalo = useMemo(
    () => funil.find((d) => d.isMaiorGargalo) ?? null,
    [funil]
  );

  const geometria = useMemo(() => calcularGeometriaFunil(funil), [funil]);

  const conversaoPontaAPonta = useMemo(() => {
    if (funil.length < 2) return 0;
    const topo = funil[0]?.qtd ?? 0;
    const base = funil[funil.length - 1]?.qtd ?? 0;
    if (topo <= 0) return 0;
    return (base / topo) * 100;
  }, [funil]);

  const clientesFiltrados = useMemo(() => {
    if (!degrauSelecionado) return [];
    const termo = buscaCliente.trim().toLowerCase();
    if (!termo) return degrauSelecionado.clientes;
    return degrauSelecionado.clientes.filter(
      (c) =>
        c.clienteNome.toLowerCase().includes(termo) ||
        (c.detalhe && c.detalhe.toLowerCase().includes(termo)) ||
        (c.etapaLabel && c.etapaLabel.toLowerCase().includes(termo))
    );
  }, [degrauSelecionado, buscaCliente]);

  const handleToggleDegrau = (degrauId: string) => {
    setBuscaCliente('');
    setDegrauSelecionadoId((prev) => (prev === degrauId ? null : degrauId));
  };

  return (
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
      {/* Cabeçalho do Card */}
      <Box
        sx={{
          px: 2.5,
          py: 2,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25, minWidth: 0 }}>
          <Box
            sx={{
              p: 0.9,
              borderRadius: 1,
              bgcolor: alpha(theme.palette.primary.main, 0.12),
              color: 'primary.main',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              mt: 0.15,
            }}
          >
            <FilterAltIcon sx={{ fontSize: 19 }} />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography
                variant="subtitle1"
                sx={{
                  fontFamily: 'Outfit, sans-serif',
                  fontWeight: 700,
                  color: 'text.primary',
                  lineHeight: 1.2,
                }}
              >
                Funil de Vendas — Evolução do Cliente
              </Typography>
              {canalFiltro && (
                <Chip
                  size="small"
                  icon={<FilterListIcon sx={{ fontSize: 14 }} />}
                  label={canalFiltro}
                  color="primary"
                  variant="outlined"
                  sx={{ height: 22, fontSize: '0.72rem', fontWeight: 600 }}
                />
              )}
            </Box>
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.25 }}>
              Jornada comercial em {funil.length} etapas com conversão entre degraus. Clique em uma etapa para inspecionar os clientes.
            </Typography>
          </Box>
        </Box>

        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <Box
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 1,
              px: 1.5,
              py: 0.65,
              borderRadius: 1.5,
              bgcolor: surfaces.pillBg,
              border: `1px solid ${theme.palette.divider}`,
            }}
          >
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
              Leads → Pagos
            </Typography>
            <Typography
              variant="body2"
              sx={{
                fontFamily: 'Outfit, sans-serif',
                fontWeight: 800,
                fontVariantNumeric: 'tabular-nums',
                color: 'success.main',
              }}
            >
              {formatarPct(conversaoPontaAPonta)}
            </Typography>
          </Box>

          {maiorGargalo && (
            <Chip
              size="small"
              clickable
              icon={<WarningAmberIcon sx={{ fontSize: 15 }} />}
              label={`Gargalo: ${maiorGargalo.label}`}
              onClick={() => handleToggleDegrau(maiorGargalo.id)}
              sx={{
                height: 30,
                fontWeight: 700,
                fontSize: '0.74rem',
                borderRadius: 1.5,
                bgcolor: alpha(theme.palette.warning.main, isDark ? 0.16 : 0.12),
                color: isDark ? 'warning.light' : 'warning.dark',
                border: `1px solid ${alpha(theme.palette.warning.main, 0.4)}`,
                '& .MuiChip-icon': { color: 'inherit' },
              }}
            />
          )}
        </Stack>
      </Box>

      <Divider />

      {/* Corpo do Funil */}
      <Box sx={{ px: { xs: 2, sm: 3 }, py: 2.5 }}>
        {/* Cabeçalho de colunas no desktop */}
        <Box
          sx={{
            display: { xs: 'none', md: 'grid' },
            gridTemplateColumns: '230px minmax(260px, 1fr) 210px',
            gap: 2,
            px: 1,
            pb: 1.25,
            borderBottom: `1px dashed ${theme.palette.divider}`,
            mb: 1.5,
          }}
        >
          <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Etapa do Funil
          </Typography>
          <Typography variant="caption" align="center" sx={{ fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Volume & Funil de Conversão
          </Typography>
          <Typography variant="caption" align="right" sx={{ fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Conversão / Perda
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.6 }}>
          {funil.map((degrau, idx) => {
            const corBase = degrau.isMaiorGargalo
              ? theme.palette.error.main
              : CORES_DEGRAU_HEX[idx % CORES_DEGRAU_HEX.length];
            const selecionado = degrauSelecionadoId === degrau.id;
            const geo = geometria[idx] || { topPct: 100, bottomPct: 80 };
            const insetTop = (100 - geo.topPct) / 2;
            const insetBottom = (100 - geo.bottomPct) / 2;

            return (
              <ButtonBase
                key={degrau.id}
                onClick={() => handleToggleDegrau(degrau.id)}
                aria-expanded={selecionado}
                sx={{
                  width: '100%',
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: '1fr',
                    md: '230px minmax(260px, 1fr) 210px',
                  },
                  alignItems: 'center',
                  gap: { xs: 1, md: 2 },
                  px: 1.25,
                  py: 0.75,
                  borderRadius: 1.5,
                  textAlign: 'left',
                  transition: 'background-color 0.15s ease, box-shadow 0.15s ease',
                  bgcolor: selecionado
                    ? alpha(corBase, isDark ? 0.14 : 0.08)
                    : 'transparent',
                  border: `1px solid ${selecionado ? alpha(corBase, 0.45) : 'transparent'}`,
                  '&:hover': {
                    bgcolor: selecionado
                      ? alpha(corBase, isDark ? 0.18 : 0.1)
                      : surfaces.navHoverBg,
                  },
                }}
              >
                {/* Coluna 1: Identificação da Etapa */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
                  <Box
                    sx={{
                      width: 24,
                      height: 24,
                      borderRadius: 1,
                      bgcolor: corBase,
                      color: '#fff',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {idx + 1}
                  </Box>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                      <Typography
                        variant="body2"
                        noWrap
                        sx={{
                          fontWeight: 700,
                          color: 'text.primary',
                          fontSize: '0.84rem',
                        }}
                      >
                        {degrau.label}
                      </Typography>
                      {degrau.isMaiorGargalo && (
                        <Chip
                          size="small"
                          label="Gargalo"
                          color="error"
                          variant="outlined"
                          sx={{ height: 18, fontSize: '0.64rem', fontWeight: 700 }}
                        />
                      )}
                    </Box>
                    {degrau.subBadge && (
                      <Typography variant="caption" noWrap sx={{ color: 'text.secondary', display: 'block', fontSize: '0.7rem' }}>
                        {degrau.subBadge}
                      </Typography>
                    )}
                  </Box>
                </Box>

                {/* Coluna 2: Trapézio Real do Funil */}
                <Tooltip
                  arrow
                  placement="top"
                  title={`${degrau.label}: ${formatarInt(degrau.qtd)} ${degrau.qtd === 1 ? 'registro' : 'registros'}${
                    degrau.valor ? ` · ${formatarMoeda(degrau.valor)}` : ''
                  } (${formatarPct(degrau.percentualDoTopo)} do topo)`}
                >
                  <Box
                    sx={{
                      position: 'relative',
                      width: '100%',
                      height: 46,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {/* Forma Trapezoidal */}
                    <Box
                      sx={{
                        position: 'absolute',
                        inset: 0,
                        clipPath: `polygon(${insetTop}% 0%, ${100 - insetTop}% 0%, ${100 - insetBottom}% 100%, ${insetBottom}% 100%)`,
                        background: isDark
                          ? `linear-gradient(180deg, ${alpha(corBase, 0.72)} 0%, ${alpha(corBase, 0.48)} 100%)`
                          : `linear-gradient(180deg, ${alpha(corBase, 0.9)} 0%, ${alpha(corBase, 0.72)} 100%)`,
                        transition: 'filter 0.15s ease, transform 0.15s ease',
                        boxShadow: selecionado ? `inset 0 0 0 2px #fff` : 'none',
                      }}
                    />

                    {/* Conteúdo central dentro do trapézio */}
                    <Box
                      sx={{
                        position: 'relative',
                        zIndex: 1,
                        display: 'flex',
                        alignItems: 'baseline',
                        justifyContent: 'center',
                        gap: 1,
                        px: 2,
                        color: '#ffffff',
                        textShadow: '0 1px 2px rgba(0,0,0,0.28)',
                      }}
                    >
                      <Typography
                        variant="subtitle1"
                        sx={{
                          fontFamily: 'Outfit, sans-serif',
                          fontWeight: 800,
                          fontVariantNumeric: 'tabular-nums',
                          lineHeight: 1,
                          fontSize: '1rem',
                        }}
                      >
                        {formatarInt(degrau.qtd)}
                      </Typography>
                      {degrau.valor !== undefined && degrau.valor > 0 && (
                        <Typography
                          variant="caption"
                          sx={{
                            fontWeight: 700,
                            fontVariantNumeric: 'tabular-nums',
                            opacity: 0.95,
                            fontSize: '0.73rem',
                            display: { xs: 'none', sm: 'inline' },
                          }}
                        >
                          · {formatarMoeda(degrau.valor)}
                        </Typography>
                      )}
                    </Box>
                  </Box>
                </Tooltip>

                {/* Coluna 3: Métricas de Conversão e Perda */}
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: { xs: 'space-between', md: 'flex-end' },
                    gap: 1,
                  }}
                >
                  <Box sx={{ textAlign: { xs: 'left', md: 'right' } }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: { xs: 'flex-start', md: 'flex-end' }, gap: 0.75 }}>
                      {idx > 0 && degrau.taxaConversaoAnterior !== null ? (
                        <Chip
                          size="small"
                          icon={<ArrowDownwardIcon sx={{ fontSize: 12 }} />}
                          label={formatarPct(degrau.taxaConversaoAnterior)}
                          sx={{
                            height: 20,
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            fontVariantNumeric: 'tabular-nums',
                            bgcolor: degrau.isMaiorGargalo
                              ? alpha(theme.palette.error.main, 0.14)
                              : surfaces.pillBg,
                            color: degrau.isMaiorGargalo ? 'error.main' : 'text.primary',
                            '& .MuiChip-icon': { color: 'inherit', fontSize: 12 },
                          }}
                        />
                      ) : (
                        <Chip
                          size="small"
                          label="Topo (100%)"
                          sx={{
                            height: 20,
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            bgcolor: surfaces.pillBg,
                            color: 'text.secondary',
                          }}
                        />
                      )}

                      {idx > 0 && degrau.perdaAnterior > 0 && (
                        <Typography
                          variant="caption"
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.25,
                            color: 'error.main',
                            fontWeight: 700,
                            fontVariantNumeric: 'tabular-nums',
                            fontSize: '0.72rem',
                          }}
                        >
                          <TrendingDownIcon sx={{ fontSize: 13 }} />-{formatarInt(degrau.perdaAnterior)}
                        </Typography>
                      )}
                    </Box>
                    <Typography
                      variant="caption"
                      sx={{
                        color: 'text.secondary',
                        fontVariantNumeric: 'tabular-nums',
                        fontSize: '0.69rem',
                        display: 'block',
                        mt: 0.25,
                      }}
                    >
                      {formatarPct(degrau.percentualDoTopo)} do topo
                    </Typography>
                  </Box>

                  <ExpandMoreIcon
                    fontSize="small"
                    sx={{
                      color: selecionado ? 'primary.main' : 'text.secondary',
                      transform: selecionado ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.2s ease',
                      flexShrink: 0,
                    }}
                  />
                </Box>
              </ButtonBase>
            );
          })}
        </Box>

        {/* Painel de Drill-down em 1 clique */}
        <Collapse in={Boolean(degrauSelecionado)} unmountOnExit>
          {degrauSelecionado && (
            <Paper
              elevation={0}
              variant="outlined"
              sx={{
                mt: 2.5,
                p: 2,
                borderRadius: 1.5,
                borderColor: 'divider',
                bgcolor: surfaces.pillBg,
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <PeopleIcon fontSize="small" color="action" />
                  <Typography
                    variant="subtitle2"
                    sx={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700 }}
                  >
                    {degrauSelecionado.label}
                  </Typography>
                  <Chip
                    size="small"
                    label={`${formatarInt(degrauSelecionado.clientes.length)} ${
                      degrauSelecionado.clientes.length === 1 ? 'cliente' : 'clientes'
                    }`}
                    sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', height: 22 }}
                  />
                  {degrauSelecionado.valor !== undefined && degrauSelecionado.valor > 0 && (
                    <Chip
                      size="small"
                      color="success"
                      variant="outlined"
                      label={formatarMoeda(degrauSelecionado.valor)}
                      sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', height: 22 }}
                    />
                  )}
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  {degrauSelecionado.clientes.length > 5 && (
                    <TextField
                      size="small"
                      placeholder="Filtrar cliente..."
                      value={buscaCliente}
                      onChange={(e) => setBuscaCliente(e.target.value)}
                      sx={{ width: 200 }}
                      slotProps={{
                        input: {
                          startAdornment: (
                            <InputAdornment position="start">
                              <SearchIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                            </InputAdornment>
                          ),
                        },
                      }}
                    />
                  )}
                  <Button
                    size="small"
                    color="inherit"
                    startIcon={<CloseIcon fontSize="small" />}
                    onClick={() => setDegrauSelecionadoId(null)}
                    sx={{ textTransform: 'none', fontWeight: 600 }}
                  >
                    Fechar
                  </Button>
                </Box>
              </Box>

              <Divider sx={{ my: 1.5 }} />

              {clientesFiltrados.length === 0 ? (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', py: 2 }}>
                  Nenhum cliente encontrado nesta etapa para o filtro selecionado.
                </Typography>
              ) : (
                <Stack spacing={1} sx={{ maxHeight: 280, overflowY: 'auto', pr: 0.5 }}>
                  {clientesFiltrados.map((cli, i) => (
                    <Paper
                      key={`${cli.clienteId || cli.clienteNome}_${i}`}
                      elevation={0}
                      variant="outlined"
                      sx={{
                        px: 1.5,
                        py: 1,
                        borderRadius: 1.5,
                        bgcolor: 'background.paper',
                        borderColor: 'divider',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1.5,
                      }}
                    >
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          <Typography variant="body2" noWrap sx={{ fontWeight: 700 }}>
                            {cli.clienteNome}
                          </Typography>
                          {cli.etapaLabel && (
                            <Chip
                              size="small"
                              variant="outlined"
                              label={cli.etapaLabel}
                              sx={{ height: 18, fontSize: '0.68rem', fontWeight: 600 }}
                            />
                          )}
                        </Box>
                        {cli.detalhe && (
                          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', mt: 0.2 }}>
                            {cli.detalhe}
                          </Typography>
                        )}
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        {cli.valor !== undefined && cli.valor > 0 && (
                          <Typography
                            variant="caption"
                            sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'text.primary' }}
                          >
                            {formatarMoeda(cli.valor)}
                          </Typography>
                        )}
                        {cli.clienteId && onAbrirCliente360 && (
                          <Button
                            size="small"
                            variant="outlined"
                            endIcon={<OpenInNewIcon sx={{ fontSize: 13 }} />}
                            onClick={() => onAbrirCliente360(cli.clienteId as string)}
                            sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 1, py: 0.25 }}
                          >
                            Ficha 360°
                          </Button>
                        )}
                      </Box>
                    </Paper>
                  ))}
                </Stack>
              )}
            </Paper>
          )}
        </Collapse>
      </Box>
    </Paper>
  );
};
