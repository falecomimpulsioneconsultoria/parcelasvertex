import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Box,
  Typography,
  Chip,
  IconButton,
  Button,
  Menu,
  MenuItem,
  ListItemText,
  Divider,
  Tooltip,
  Popover,
  TextField,
  alpha,
  useTheme,
} from '@mui/material';
import { getGeminiSurfaceTokens } from '../theme/geminiTheme';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import DateRangeIcon from '@mui/icons-material/DateRange';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import ViewWeekIcon from '@mui/icons-material/ViewWeek';
import TuneIcon from '@mui/icons-material/Tune';
import { formatarData, normalizarDataISO, validarDataISO } from '../utils/formatters';

interface SeletorPeriodoBarraProps {
  dataInicio: string;
  dataFim: string;
  onChangePeriodo: (inicio: string, fim: string) => void;
}

const MESES = [
  { index: 0, sigla: 'Jan', nome: 'Janeiro' },
  { index: 1, sigla: 'Fev', nome: 'Fevereiro' },
  { index: 2, sigla: 'Mar', nome: 'Março' },
  { index: 3, sigla: 'Abr', nome: 'Abril' },
  { index: 4, sigla: 'Mai', nome: 'Maio' },
  { index: 5, sigla: 'Jun', nome: 'Junho' },
  { index: 6, sigla: 'Jul', nome: 'Julho' },
  { index: 7, sigla: 'Ago', nome: 'Agosto' },
  { index: 8, sigla: 'Set', nome: 'Setembro' },
  { index: 9, sigla: 'Out', nome: 'Outubro' },
  { index: 10, sigla: 'Nov', nome: 'Novembro' },
  { index: 11, sigla: 'Dez', nome: 'Dezembro' },
];

const formatarISO = (ano: number, mesIndex: number, dia: number): string => {
  const d = new Date(ano, mesIndex, dia);
  const a = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${a}-${m}-${dd}`;
};

const parseDataPartes = (iso: string): { ano: number; mesIndex: number; dia: number } | null => {
  if (!iso || iso.length < 10) return null;
  const partes = iso.slice(0, 10).split('-').map(Number);
  if (partes.length !== 3 || partes.some(Number.isNaN)) return null;
  return { ano: partes[0], mesIndex: partes[1] - 1, dia: partes[2] };
};

export const SeletorPeriodoBarra: React.FC<SeletorPeriodoBarraProps> = ({
  dataInicio,
  dataFim,
  onChangePeriodo,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const surface = getGeminiSurfaceTokens(isDark);

  const hoje = useMemo(() => new Date(), []);
  const anoAtualSistema = hoje.getFullYear();
  const mesAtualSistema = hoje.getMonth();

  // Deriva ano e faixa de meses a partir de dataInicio / dataFim
  const periodoDerivado = useMemo(() => {
    const ini = parseDataPartes(dataInicio);
    const fim = parseDataPartes(dataFim);
    if (!ini || !fim) {
      return {
        ano: anoAtualSistema,
        mesInicio: mesAtualSistema,
        mesFim: mesAtualSistema,
        multiAno: false,
      };
    }
    if (ini.ano === fim.ano) {
      return {
        ano: ini.ano,
        mesInicio: Math.min(ini.mesIndex, fim.mesIndex),
        mesFim: Math.max(ini.mesIndex, fim.mesIndex),
        multiAno: false,
      };
    }
    return {
      ano: ini.ano,
      mesInicio: null as number | null,
      mesFim: null as number | null,
      multiAno: true,
    };
  }, [dataInicio, dataFim, anoAtualSistema, mesAtualSistema]);

  const [anoSelecionado, setAnoSelecionado] = useState<number>(periodoDerivado.ano);
  const [modoAgrupar, setModoAgrupar] = useState<boolean>(false);

  // Menus de seleção rápida
  const [anchorAno, setAnchorAno] = useState<null | HTMLElement>(null);
  const [anchorGrupos, setAnchorGrupos] = useState<null | HTMLElement>(null);
  const [anchorDatas, setAnchorDatas] = useState<null | HTMLElement>(null);
  const [tempIni, setTempIni] = useState(dataInicio);
  const [tempFim, setTempFim] = useState(dataFim);

  useEffect(() => {
    setTempIni(dataInicio);
    setTempFim(dataFim);
  }, [dataInicio, dataFim]);

  // Estado de arraste (drag-to-group)
  const [dragAnchor, setDragAnchor] = useState<number | null>(null);
  const [dragCurrent, setDragCurrent] = useState<number | null>(null);
  const isDraggingRef = useRef(false);
  const dragMovedRef = useRef(false);
  const justDraggedRef = useRef(false);

  // Sincroniza o ano exibido quando o período externo muda (ex: botão Filtrar no topo)
  useEffect(() => {
    setAnoSelecionado(periodoDerivado.ano);
  }, [periodoDerivado.ano]);

  const aplicarMeses = useCallback((ano: number, mesIni: number, mesFim: number) => {
    const inicio = Math.min(mesIni, mesFim);
    const fim = Math.max(mesIni, mesFim);
    const isoIni = formatarISO(ano, inicio, 1);
    const isoFim = formatarISO(ano, fim + 1, 0);
    onChangePeriodo(isoIni, isoFim);
  }, [onChangePeriodo]);

  // Finaliza drag globalmente se o usuário soltar o mouse fora dos botões
  useEffect(() => {
    const handleMouseUp = () => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      if (dragMovedRef.current && dragAnchor !== null && dragCurrent !== null) {
        justDraggedRef.current = true;
        aplicarMeses(anoSelecionado, dragAnchor, dragCurrent);
        window.setTimeout(() => {
          justDraggedRef.current = false;
        }, 0);
      }
      setDragAnchor(null);
      setDragCurrent(null);
      dragMovedRef.current = false;
    };

    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, [anoSelecionado, dragAnchor, dragCurrent, aplicarMeses]);

  const handleTrocarAno = (novoAno: number) => {
    setAnoSelecionado(novoAno);
    setAnchorAno(null);

    if (!periodoDerivado.multiAno && periodoDerivado.mesInicio !== null && periodoDerivado.mesFim !== null) {
      // Mantém o mesmo mês ou grupo de meses no novo ano
      aplicarMeses(novoAno, periodoDerivado.mesInicio, periodoDerivado.mesFim);
    } else {
      // Se estava em período multi-ano, aplica o ano inteiro selecionado
      aplicarMeses(novoAno, 0, 11);
    }
  };

  const handleMouseDownMes = (mesIndex: number, e: React.MouseEvent) => {
    if (e.button !== 0) return;
    isDraggingRef.current = true;
    dragMovedRef.current = false;
    setDragAnchor(mesIndex);
    setDragCurrent(mesIndex);
  };

  const handleMouseEnterMes = (mesIndex: number) => {
    if (!isDraggingRef.current || dragAnchor === null) return;
    if (mesIndex !== dragAnchor) {
      dragMovedRef.current = true;
    }
    setDragCurrent(mesIndex);
  };

  const handleClickMes = (mesIndex: number, e: React.MouseEvent) => {
    // Se acabou de concluir um arraste de múltiplos meses, não sobrescrever com clique simples
    if (justDraggedRef.current) return;

    const temRangeNoAno =
      !periodoDerivado.multiAno &&
      periodoDerivado.ano === anoSelecionado &&
      periodoDerivado.mesInicio !== null &&
      periodoDerivado.mesFim !== null;

    const usaAgrupamento = modoAgrupar || e.shiftKey;

    if (!usaAgrupamento || !temRangeNoAno) {
      aplicarMeses(anoSelecionado, mesIndex, mesIndex);
      return;
    }

    const iniAtual = periodoDerivado.mesInicio!;
    const fimAtual = periodoDerivado.mesFim!;

    // Comportamento intuitivo no modo Agrupar:
    if (mesIndex < iniAtual) {
      // Expande para a esquerda
      aplicarMeses(anoSelecionado, mesIndex, fimAtual);
    } else if (mesIndex > fimAtual) {
      // Expande para a direita
      aplicarMeses(anoSelecionado, iniAtual, mesIndex);
    } else if (iniAtual === fimAtual) {
      // Já é o único mês selecionado
      aplicarMeses(anoSelecionado, mesIndex, mesIndex);
    } else if (mesIndex === iniAtual) {
      // Remove a ponta esquerda
      aplicarMeses(anoSelecionado, iniAtual + 1, fimAtual);
    } else if (mesIndex === fimAtual) {
      // Remove a ponta direita
      aplicarMeses(anoSelecionado, iniAtual, fimAtual - 1);
    } else {
      // Clicou no meio do grupo: reinicia novo grupo a partir deste mês
      aplicarMeses(anoSelecionado, mesIndex, mesIndex);
    }
  };

  // Faixa visual ativa (considera preview do arraste em tempo real)
  const faixaVisual = useMemo(() => {
    if (dragAnchor !== null && dragCurrent !== null && dragMovedRef.current) {
      return {
        inicio: Math.min(dragAnchor, dragCurrent),
        fim: Math.max(dragAnchor, dragCurrent),
      };
    }
    if (
      !periodoDerivado.multiAno &&
      periodoDerivado.ano === anoSelecionado &&
      periodoDerivado.mesInicio !== null &&
      periodoDerivado.mesFim !== null
    ) {
      return {
        inicio: periodoDerivado.mesInicio,
        fim: periodoDerivado.mesFim,
      };
    }
    return null;
  }, [dragAnchor, dragCurrent, periodoDerivado, anoSelecionado]);

  const anoInteiroAtivo = faixaVisual !== null && faixaVisual.inicio === 0 && faixaVisual.fim === 11;
  const qtdMesesSelecionados = faixaVisual !== null ? faixaVisual.fim - faixaVisual.inicio + 1 : 0;

  // Lista de anos no dropdown (3 anos antes até 4 anos depois do ano atual, garantindo o ano selecionado)
  const anosDisponiveis = useMemo(() => {
    const minAno = Math.min(anoAtualSistema - 3, anoSelecionado - 1);
    const maxAno = Math.max(anoAtualSistema + 4, anoSelecionado + 1);
    const lista: number[] = [];
    for (let a = minAno; a <= maxAno; a++) {
      lista.push(a);
    }
    return lista;
  }, [anoAtualSistema, anoSelecionado]);

  const aplicarPresetGrupo = (tipo: 't1' | 't2' | 't3' | 't4' | 's1' | 's2' | 'mes_atual' | 'tudo') => {
    setAnchorGrupos(null);
    switch (tipo) {
      case 't1':
        aplicarMeses(anoSelecionado, 0, 2);
        break;
      case 't2':
        aplicarMeses(anoSelecionado, 3, 5);
        break;
      case 't3':
        aplicarMeses(anoSelecionado, 6, 8);
        break;
      case 't4':
        aplicarMeses(anoSelecionado, 9, 11);
        break;
      case 's1':
        aplicarMeses(anoSelecionado, 0, 5);
        break;
      case 's2':
        aplicarMeses(anoSelecionado, 6, 11);
        break;
      case 'mes_atual':
        setAnoSelecionado(anoAtualSistema);
        aplicarMeses(anoAtualSistema, mesAtualSistema, mesAtualSistema);
        break;
      case 'tudo':
        onChangePeriodo(`${anoAtualSistema}-01-01`, `${anoAtualSistema + 3}-12-31`);
        break;
    }
  };

  return (
    <Box
      sx={{
        px: { xs: 2, md: 4 },
        py: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 1.5,
        bgcolor: 'background.default',
        borderBottom: `1px solid ${theme.palette.divider}`,
        userSelect: 'none',
      }}
    >
      {/* Lado Esquerdo: Seletor de Ano + Barra de Meses Agrupáveis + Ações de Grupo */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
        {/* 1. Controle de Ano */}
        <Box
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            height: 28,
            borderRadius: 9999,
            bgcolor: 'background.paper',
            border: `1px solid ${theme.palette.divider}`,
            overflow: 'hidden',
          }}
        >
          <Tooltip title={`Ano anterior (${anoSelecionado - 1})`} arrow>
            <IconButton
              size="small"
              onClick={() => handleTrocarAno(anoSelecionado - 1)}
              sx={{
                borderRadius: 0,
                height: '100%',
                width: 24,
                p: 0,
                color: 'text.secondary',
                '&:hover': {
                  bgcolor: alpha(theme.palette.primary.main, 0.1),
                  color: theme.palette.primary.main,
                },
              }}
            >
              <ChevronLeftIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>

          <Button
            size="small"
            onClick={(e) => setAnchorAno(e.currentTarget)}
            endIcon={<KeyboardArrowDownIcon sx={{ fontSize: '14px !important', ml: -0.5 }} />}
            sx={{
              minWidth: 66,
              height: '100%',
              px: 1,
              borderRadius: 0,
              fontFamily: 'Outfit, sans-serif',
              fontWeight: 800,
              fontSize: '0.78rem',
              color: 'text.primary',
              borderLeft: `1px solid ${theme.palette.divider}`,
              borderRight: `1px solid ${theme.palette.divider}`,
              '&:hover': {
                bgcolor: alpha(theme.palette.primary.main, 0.08),
              },
            }}
          >
            {anoSelecionado}
          </Button>

          <Tooltip title={`Próximo ano (${anoSelecionado + 1})`} arrow>
            <IconButton
              size="small"
              onClick={() => handleTrocarAno(anoSelecionado + 1)}
              sx={{
                borderRadius: 0,
                height: '100%',
                width: 24,
                p: 0,
                color: 'text.secondary',
                '&:hover': {
                  bgcolor: alpha(theme.palette.primary.main, 0.1),
                  color: theme.palette.primary.main,
                },
              }}
            >
              <ChevronRightIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        </Box>

        <Menu
          anchorEl={anchorAno}
          open={Boolean(anchorAno)}
          onClose={() => setAnchorAno(null)}
          slotProps={{
            paper: {
              sx: {
                mt: 0.5,
                minWidth: 100,
                borderRadius: 2.5,
                bgcolor: 'background.paper',
                border: `1px solid ${theme.palette.divider}`,
              },
            },
          }}
        >
          {anosDisponiveis.map((ano) => (
            <MenuItem
              key={ano}
              selected={ano === anoSelecionado}
              onClick={() => handleTrocarAno(ano)}
              sx={{
                fontFamily: 'Outfit, sans-serif',
                fontWeight: ano === anoSelecionado ? 800 : 600,
                fontSize: '0.82rem',
                py: 0.6,
              }}
            >
              {ano}
            </MenuItem>
          ))}
        </Menu>

        {/* 2. Faixa de 12 Meses (clique simples, modo Agrupar, Shift+Clique ou arraste) */}
        <Box
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            p: '3px',
            borderRadius: 9999,
            bgcolor: surface.pillBg,
            border: `1px solid ${theme.palette.divider}`,
            gap: '2px',
            flexWrap: 'wrap',
          }}
        >
          {MESES.map((m) => {
            const ativo = faixaVisual !== null && m.index >= faixaVisual.inicio && m.index <= faixaVisual.fim;
            const ehInicio = faixaVisual !== null && m.index === faixaVisual.inicio;
            const ehFim = faixaVisual !== null && m.index === faixaVisual.fim;
            const ehMeio = ativo && !ehInicio && !ehFim;
            const ehMesAtual = anoSelecionado === anoAtualSistema && m.index === mesAtualSistema;

            // Cantos conectados visualmente quando há meses agrupados
            let borderRadius = '9999px';
            if (ativo && faixaVisual && faixaVisual.inicio !== faixaVisual.fim) {
              if (ehInicio) borderRadius = '9999px 4px 4px 9999px';
              else if (ehFim) borderRadius = '4px 9999px 9999px 4px';
              else borderRadius = '4px';
            }

            return (
              <Tooltip
                key={m.index}
                title={
                  modoAgrupar
                    ? `${m.nome}/${anoSelecionado} — clique para incluir ou remover do grupo`
                    : `${m.nome}/${anoSelecionado} — clique para filtrar, arraste ou Shift+Clique para agrupar`
                }
                arrow
                enterDelay={450}
              >
                <Box
                  role="button"
                  tabIndex={0}
                  onMouseDown={(e) => handleMouseDownMes(m.index, e)}
                  onMouseEnter={() => handleMouseEnterMes(m.index)}
                  onClick={(e) => handleClickMes(m.index, e)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleClickMes(m.index, e as unknown as React.MouseEvent);
                    }
                  }}
                  sx={{
                    position: 'relative',
                    px: 1.15,
                    height: 24,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    borderRadius,
                    fontFamily: 'Outfit, sans-serif',
                    fontSize: '0.72rem',
                    fontWeight: ativo ? 800 : 650,
                    letterSpacing: '0.2px',
                    transition: 'background-color 0.12s ease, color 0.12s ease',
                    bgcolor: ativo
                      ? ehMeio
                        ? alpha(theme.palette.primary.main, isDark ? 0.25 : 0.16)
                        : theme.palette.primary.main
                      : 'transparent',
                    color: ativo
                      ? ehMeio
                        ? theme.palette.primary.main
                        : theme.palette.primary.contrastText
                      : theme.palette.text.secondary,
                    '&:hover': {
                      bgcolor: ativo
                        ? theme.palette.primary.dark
                        : surface.navHoverBg,
                      color: ativo ? theme.palette.primary.contrastText : 'text.primary',
                    },
                  }}
                >
                  {m.sigla}
                  {/* Indicador discreto do mês atual do calendário */}
                  {ehMesAtual && (
                    <Box
                      sx={{
                        position: 'absolute',
                        bottom: 2,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        width: 4,
                        height: 4,
                        borderRadius: '50%',
                        bgcolor: ativo ? '#ffffff' : theme.palette.primary.main,
                        opacity: 0.9,
                      }}
                    />
                  )}
                </Box>
              </Tooltip>
            );
          })}
        </Box>

        {/* 3. Controles de Agrupamento */}
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
          <Tooltip
            title={
              modoAgrupar
                ? 'Modo Agrupar ativo: clique nos meses para expandir ou reduzir o intervalo'
                : 'Ativar modo Agrupar para combinar vários meses com cliques (ou arraste sobre os meses)'
            }
            arrow
          >
            <Chip
              icon={<DateRangeIcon sx={{ fontSize: '14px !important' }} />}
              label={modoAgrupar ? 'Agrupando' : 'Agrupar'}
              size="small"
              onClick={() => setModoAgrupar((prev) => !prev)}
              sx={{
                cursor: 'pointer',
                height: 26,
                borderRadius: 1.5,
                fontFamily: 'Outfit, sans-serif',
                fontWeight: 750,
                fontSize: '0.72rem',
                bgcolor: modoAgrupar
                  ? theme.palette.primary.main
                  : isDark
                    ? '#1e293b'
                    : '#ffffff',
                color: modoAgrupar ? '#ffffff' : 'text.primary',
                border: `1px solid ${
                  modoAgrupar
                    ? theme.palette.primary.main
                    : isDark
                      ? '#334155'
                      : '#cbd5e1'
                }`,
                '& .MuiChip-icon': {
                  color: modoAgrupar ? '#ffffff' : theme.palette.primary.main,
                },
                '&:hover': {
                  bgcolor: modoAgrupar
                    ? theme.palette.primary.dark
                    : isDark
                      ? '#334155'
                      : '#f1f5f9',
                },
              }}
            />
          </Tooltip>

          <Tooltip title={`Selecionar todos os meses de ${anoSelecionado}`} arrow>
            <Chip
              icon={<CalendarMonthIcon sx={{ fontSize: '14px !important' }} />}
              label="Ano Todo"
              size="small"
              onClick={() => aplicarMeses(anoSelecionado, 0, 11)}
              sx={{
                cursor: 'pointer',
                height: 26,
                borderRadius: 1.5,
                fontFamily: 'Outfit, sans-serif',
                fontWeight: 750,
                fontSize: '0.72rem',
                bgcolor: anoInteiroAtivo
                  ? isDark
                    ? 'rgba(99, 102, 241, 0.25)'
                    : 'rgba(99, 102, 241, 0.14)'
                  : isDark
                    ? '#1e293b'
                    : '#ffffff',
                color: anoInteiroAtivo ? theme.palette.primary.main : 'text.primary',
                border: `1px solid ${
                  anoInteiroAtivo
                    ? theme.palette.primary.main
                    : isDark
                      ? '#334155'
                      : '#cbd5e1'
                }`,
                '& .MuiChip-icon': {
                  color: anoInteiroAtivo ? theme.palette.primary.main : 'text.secondary',
                },
                '&:hover': {
                  borderColor: theme.palette.primary.main,
                  color: theme.palette.primary.main,
                },
              }}
            />
          </Tooltip>

          <Button
            size="small"
            variant="outlined"
            startIcon={<ViewWeekIcon sx={{ fontSize: '14px !important' }} />}
            endIcon={<KeyboardArrowDownIcon sx={{ fontSize: '14px !important', ml: -0.5 }} />}
            onClick={(e) => setAnchorGrupos(e.currentTarget)}
            sx={{
              height: 26,
              px: 1,
              borderRadius: 1.5,
              textTransform: 'none',
              fontFamily: 'Outfit, sans-serif',
              fontWeight: 700,
              fontSize: '0.72rem',
              bgcolor: isDark ? '#1e293b' : '#ffffff',
              borderColor: isDark ? '#334155' : '#cbd5e1',
              color: 'text.primary',
              '&:hover': {
                borderColor: theme.palette.primary.main,
                color: theme.palette.primary.main,
                bgcolor: isDark ? '#1e293b' : '#ffffff',
              },
            }}
          >
            Grupos
          </Button>

          <Menu
            anchorEl={anchorGrupos}
            open={Boolean(anchorGrupos)}
            onClose={() => setAnchorGrupos(null)}
            slotProps={{
              paper: {
                sx: {
                  mt: 0.5,
                  minWidth: 200,
                  borderRadius: 2,
                  bgcolor: isDark ? '#1e293b' : '#ffffff',
                  border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
                },
              },
            }}
          >
            <MenuItem onClick={() => aplicarPresetGrupo('t1')} sx={{ py: 0.7 }}>
              <ListItemText
                primary={`1º Trimestre (${anoSelecionado})`}
                secondary="Jan – Mar"
                slotProps={{
                  primary: { sx: { fontSize: '0.8rem', fontWeight: 700, fontFamily: 'Outfit, sans-serif' } },
                  secondary: { sx: { fontSize: '0.7rem' } },
                }}
              />
            </MenuItem>
            <MenuItem onClick={() => aplicarPresetGrupo('t2')} sx={{ py: 0.7 }}>
              <ListItemText
                primary={`2º Trimestre (${anoSelecionado})`}
                secondary="Abr – Jun"
                slotProps={{
                  primary: { sx: { fontSize: '0.8rem', fontWeight: 700, fontFamily: 'Outfit, sans-serif' } },
                  secondary: { sx: { fontSize: '0.7rem' } },
                }}
              />
            </MenuItem>
            <MenuItem onClick={() => aplicarPresetGrupo('t3')} sx={{ py: 0.7 }}>
              <ListItemText
                primary={`3º Trimestre (${anoSelecionado})`}
                secondary="Jul – Set"
                slotProps={{
                  primary: { sx: { fontSize: '0.8rem', fontWeight: 700, fontFamily: 'Outfit, sans-serif' } },
                  secondary: { sx: { fontSize: '0.7rem' } },
                }}
              />
            </MenuItem>
            <MenuItem onClick={() => aplicarPresetGrupo('t4')} sx={{ py: 0.7 }}>
              <ListItemText
                primary={`4º Trimestre (${anoSelecionado})`}
                secondary="Out – Dez"
                slotProps={{
                  primary: { sx: { fontSize: '0.8rem', fontWeight: 700, fontFamily: 'Outfit, sans-serif' } },
                  secondary: { sx: { fontSize: '0.7rem' } },
                }}
              />
            </MenuItem>
            <Divider sx={{ my: 0.5 }} />
            <MenuItem onClick={() => aplicarPresetGrupo('s1')} sx={{ py: 0.7 }}>
              <ListItemText
                primary={`1º Semestre (${anoSelecionado})`}
                secondary="Jan – Jun"
                slotProps={{
                  primary: { sx: { fontSize: '0.8rem', fontWeight: 700, fontFamily: 'Outfit, sans-serif' } },
                  secondary: { sx: { fontSize: '0.7rem' } },
                }}
              />
            </MenuItem>
            <MenuItem onClick={() => aplicarPresetGrupo('s2')} sx={{ py: 0.7 }}>
              <ListItemText
                primary={`2º Semestre (${anoSelecionado})`}
                secondary="Jul – Dez"
                slotProps={{
                  primary: { sx: { fontSize: '0.8rem', fontWeight: 700, fontFamily: 'Outfit, sans-serif' } },
                  secondary: { sx: { fontSize: '0.7rem' } },
                }}
              />
            </MenuItem>
            <Divider sx={{ my: 0.5 }} />
            <MenuItem onClick={() => aplicarPresetGrupo('mes_atual')} sx={{ py: 0.7 }}>
              <ListItemText
                primary="Mês Atual"
                secondary={`${MESES[mesAtualSistema].nome}/${anoAtualSistema}`}
                slotProps={{
                  primary: { sx: { fontSize: '0.8rem', fontWeight: 700, fontFamily: 'Outfit, sans-serif' } },
                  secondary: { sx: { fontSize: '0.7rem' } },
                }}
              />
            </MenuItem>
            <MenuItem onClick={() => aplicarPresetGrupo('tudo')} sx={{ py: 0.7 }}>
              <ListItemText
                primary="Todo o Período"
                secondary={`${anoAtualSistema} – ${anoAtualSistema + 3}`}
                slotProps={{
                  primary: { sx: { fontSize: '0.8rem', fontWeight: 700, fontFamily: 'Outfit, sans-serif' } },
                  secondary: { sx: { fontSize: '0.7rem' } },
                }}
              />
            </MenuItem>
          </Menu>
        </Box>
      </Box>

      {/* Lado Direito: Resumo do Período Vigente + Datas Personalizadas */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.72rem' }}>
          Período Vigente:
        </Typography>
        <Chip
          label={
            qtdMesesSelecionados > 1
              ? `${formatarData(dataInicio)} até ${formatarData(dataFim)} (${qtdMesesSelecionados} meses)`
              : `${formatarData(dataInicio)} até ${formatarData(dataFim)}`
          }
          size="small"
          color="primary"
          variant="outlined"
          sx={{ fontWeight: 800, fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', height: 24 }}
        />
        <Tooltip title="Definir intervalo exato por dia" arrow>
          <Button
            size="small"
            variant="outlined"
            startIcon={<TuneIcon sx={{ fontSize: '14px !important' }} />}
            onClick={(e) => {
              setTempIni(dataInicio);
              setTempFim(dataFim);
              setAnchorDatas(e.currentTarget);
            }}
            sx={{
              height: 24,
              px: 1,
              borderRadius: 1.5,
              textTransform: 'none',
              fontFamily: 'Outfit, sans-serif',
              fontWeight: 700,
              fontSize: '0.72rem',
              bgcolor: isDark ? '#1e293b' : '#ffffff',
              borderColor: isDark ? '#334155' : '#cbd5e1',
              color: 'text.primary',
            }}
          >
            Datas
          </Button>
        </Tooltip>

        <Popover
          open={Boolean(anchorDatas)}
          anchorEl={anchorDatas}
          onClose={() => setAnchorDatas(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{
            paper: {
              sx: { p: 2, mt: 0.75, borderRadius: 2.5, width: 280 },
            },
          }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
            Período Personalizado
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <TextField
              label="De"
              type="date"
              size="small"
              fullWidth
              value={tempIni}
              onChange={(e) => setTempIni(normalizarDataISO(e.target.value))}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: '2000-01-01', max: '2099-12-31' } }}
            />
            <TextField
              label="Até"
              type="date"
              size="small"
              fullWidth
              value={tempFim}
              onChange={(e) => setTempFim(normalizarDataISO(e.target.value))}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: '2000-01-01', max: '2099-12-31' } }}
            />
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 0.5 }}>
              <Button size="small" onClick={() => setAnchorDatas(null)}>
                Cancelar
              </Button>
              <Button
                size="small"
                variant="contained"
                disabled={!validarDataISO(tempIni) || !validarDataISO(tempFim) || tempIni > tempFim}
                onClick={() => {
                  onChangePeriodo(tempIni, tempFim);
                  setAnchorDatas(null);
                }}
              >
                Aplicar
              </Button>
            </Box>
          </Box>
        </Popover>
      </Box>
    </Box>
  );
};
