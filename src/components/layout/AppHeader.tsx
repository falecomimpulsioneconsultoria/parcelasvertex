import React, { useState } from 'react';
import {
  AppBar,
  Toolbar,
  Box,
  Typography,
  IconButton,
  Button,
  Select,
  MenuItem,
  FormControl,
  Avatar,
  Menu,
  Divider,
  ListItemIcon,
  ListItemText,
  Tooltip,
  Chip,
  useTheme,
  alpha,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import SearchIcon from '@mui/icons-material/Search';
import AddIcon from '@mui/icons-material/Add';
import CloudDoneIcon from '@mui/icons-material/CloudDone';
import CloudQueueIcon from '@mui/icons-material/CloudQueue';
import CloudOffIcon from '@mui/icons-material/CloudOff';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import LogoutIcon from '@mui/icons-material/Logout';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import BusinessIcon from '@mui/icons-material/Business';

import type { Empresa, Usuario } from '../../types';
import { APP_VERSION } from '../../version';
import { getGeminiSurfaceTokens } from '../../theme/geminiTheme';
import {
  formatarLabelRole,
  getNavGroupLabelForRole,
  getNavItem,
  getNavLabelForRole,
  type NavViewId,
} from './navigationConfig';

interface AppHeaderProps {
  activeView: NavViewId;
  usuarioLogado: Usuario;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenMobileMenu: () => void;
  onOpenGlobalSearch: () => void;
  canFilterCompany: boolean;
  empresas: Empresa[];
  empresaAtual?: Empresa;
  empresaFiltroMaster: string;
  onChangeEmpresaFiltro: (empresaId: string) => void;
  statusSincronizacao: 'sincronizando' | 'sincronizado' | 'erro';
  podeEditarVendas: boolean;
  podeEditarClientes?: boolean;
  podeUsarMcp?: boolean;
  onNovaVenda: () => void;
  onNovoCliente: () => void;
  onNovaOportunidade?: () => void;
  onNovaTarefa?: () => void;
  onOpenConectarIA: () => void;
  onLogout: () => void;
}

const getInitials = (name: string): string => {
  const parts = (name || 'U').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
};

export const AppHeader: React.FC<AppHeaderProps> = ({
  activeView,
  usuarioLogado,
  darkMode,
  onToggleDarkMode,
  onOpenMobileMenu,
  onOpenGlobalSearch,
  canFilterCompany,
  empresas,
  empresaAtual,
  empresaFiltroMaster,
  onChangeEmpresaFiltro,
  statusSincronizacao,
  podeEditarVendas,
  podeEditarClientes,
  podeUsarMcp,
  onNovaVenda,
  onNovoCliente,
  onNovaOportunidade,
  onNovaTarefa,
  onOpenConectarIA,
  onLogout,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const surface = getGeminiSurfaceTokens(isDark);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const navItem = getNavItem(activeView);
  const isSuperMaster = usuarioLogado?.role === 'super_master';
  const isFinanceiroMaster = usuarioLogado?.role === 'financeiro_master';
  const isVendedor = usuarioLogado?.role === 'vendedor';
  const permitirMcp = podeUsarMcp ?? !isVendedor;
  const showCompanySelector = canFilterCompany && empresas.length > 0;
  const visualizandoFilial = Boolean(!isSuperMaster && showCompanySelector && empresaAtual?.empresaMaeId);
  const groupLabelAtual = getNavGroupLabelForRole(navItem.group, usuarioLogado?.role);
  const viewLabelAtual = getNavLabelForRole(navItem, usuarioLogado?.role);

  const syncTooltip =
    statusSincronizacao === 'sincronizado'
      ? 'Sincronizado com a nuvem'
      : statusSincronizacao === 'sincronizando'
        ? 'Sincronizando dados...'
        : 'Modo offline — verifique a conexão';

  const primaryAction = (() => {
    if (activeView === 'vendas' && podeEditarVendas) {
      return (
        <Button
          variant="contained"
          size="small"
          startIcon={<AddIcon />}
          onClick={onNovaVenda}
          sx={{ borderRadius: 1, px: 2, whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          Nova Venda
        </Button>
      );
    }
    if (activeView === 'clientes' && (podeEditarClientes ?? isVendedor)) {
      return (
        <Button
          variant="contained"
          size="small"
          startIcon={<AddIcon />}
          onClick={onNovoCliente}
          sx={{ borderRadius: 1, px: 2, whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          Novo Cliente
        </Button>
      );
    }
    if (!isVendedor) {
      return null;
    }
    if (activeView === 'meu_dia') {
      return (
        <Button
          variant="contained"
          size="small"
          startIcon={<AddIcon />}
          onClick={() => onNovaTarefa?.()}
          sx={{ borderRadius: 1, px: 2, whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          Nova Tarefa
        </Button>
      );
    }
    if (activeView === 'pipeline') {
      return (
        <Button
          variant="contained"
          size="small"
          startIcon={<AddIcon />}
          onClick={() => onNovaOportunidade?.()}
          sx={{ borderRadius: 1, px: 2, whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          Nova Oportunidade
        </Button>
      );
    }
    return null;
  })();

  return (
    <AppBar
      position="sticky"
      elevation={0}
      color="default"
      className="tw-glass-bar shadow-xs dark:shadow-black/25"
      sx={{
        bgcolor: alpha(theme.palette.background.default, 0.92),
        backdropFilter: 'blur(12px)',
        borderBottom: `1px solid ${theme.palette.divider}`,
        color: 'text.primary',
        zIndex: theme.zIndex.appBar,
      }}
    >
      <Toolbar
        sx={{
          minHeight: { xs: 60, md: 64 },
          px: { xs: 1.5, md: 3 },
          gap: { xs: 1, md: 2 },
          justifyContent: 'space-between',
        }}
      >
        {/* Bloco 1: Menu Mobile + Breadcrumb / Título único */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
          <IconButton
            onClick={onOpenMobileMenu}
            aria-label="Abrir menu de navegação"
            sx={{ display: { xs: 'inline-flex', md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="caption"
              noWrap
              sx={{
                color: 'text.secondary',
                display: { xs: 'none', sm: 'block' },
                fontSize: '0.7rem',
                lineHeight: 1.1,
              }}
            >
              {groupLabelAtual}
            </Typography>
            <Typography
              variant="h6"
              noWrap
              sx={{
                fontWeight: 700,
                fontFamily: 'Outfit, sans-serif',
                fontSize: { xs: '1rem', md: '1.15rem' },
                lineHeight: 1.2,
              }}
            >
              {viewLabelAtual}
            </Typography>
          </Box>
        </Box>

        {/* Bloco 2: Busca Global (Ctrl+K) estilo Pill Gemini */}
        <Box sx={{ flex: 1, display: 'flex', justifyContent: 'center', maxWidth: 440 }}>
          <Button
            onClick={onOpenGlobalSearch}
            variant="text"
            size="small"
            fullWidth
            startIcon={<SearchIcon fontSize="small" />}
            className="transition-all duration-150 hover:shadow-xs"
            sx={{
              justifyContent: 'space-between',
              color: 'text.secondary',
              border: `1px solid ${theme.palette.divider}`,
              bgcolor: surface.pillBg,
              borderRadius: 2,
              px: 1.75,
              py: 0.65,
              fontWeight: 500,
              display: { xs: 'none', sm: 'flex' },
              '&:hover': {
                borderColor: 'primary.main',
                bgcolor: surface.pillBg,
              },
            }}
          >
            <Typography variant="body2" noWrap sx={{ color: 'text.secondary', fontSize: '0.82rem' }}>
              {isSuperMaster ? 'Buscar configuração ou tela...' : 'Buscar cliente, PAC ou tela...'}
            </Typography>
            <Chip
              label="Ctrl+K"
              size="small"
              sx={{
                height: 20,
                fontSize: '0.68rem',
                fontWeight: 700,
                bgcolor: alpha(theme.palette.text.primary, 0.08),
              }}
            />
          </Button>
          <Tooltip title="Buscar (Ctrl+K)">
            <IconButton
              onClick={onOpenGlobalSearch}
              aria-label="Abrir busca global"
              sx={{ display: { xs: 'inline-flex', sm: 'none' } }}
            >
              <SearchIcon />
            </IconButton>
          </Tooltip>
        </Box>

        {/* Bloco 3 & 4: Tenant + Tema Claro/Escuro + Sync + Ação Primária + Menu de Perfil */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.75, md: 1.25 }, flexShrink: 0 }}>
          {showCompanySelector && (
            <Tooltip
              title={
                visualizandoFilial && empresaAtual
                  ? `Visualizando dados da filial: ${empresaAtual.nome}`
                  : isSuperMaster
                    ? 'Filtrar contexto por empresa'
                    : 'Alternar entre Matriz e Filiais'
              }
            >
              <FormControl size="small" sx={{ minWidth: { xs: 140, md: 215 } }}>
                <Select
                  value={empresaFiltroMaster}
                  displayEmpty
                  onChange={(e) => onChangeEmpresaFiltro(e.target.value)}
                  aria-label="Filtrar por empresa"
                  renderValue={(selected) => {
                    if (!selected) {
                      return (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
                          <BusinessIcon sx={{ fontSize: 16, color: 'primary.main', flexShrink: 0 }} />
                          <Typography variant="body2" noWrap sx={{ fontSize: '0.82rem', fontWeight: 600 }}>
                            {isSuperMaster ? 'Todas as Empresas' : 'Todas (Matriz + Filhas)'}
                          </Typography>
                        </Box>
                      );
                    }
                    const empSel = empresas.find((e) => e.id === selected);
                    const label = empSel
                      ? empSel.ativo === false
                        ? `${empSel.nome} (Desativada)`
                        : empSel.nome
                      : selected;
                    const ehFilhaSel = Boolean(empSel?.empresaMaeId);
                    return (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
                        <BusinessIcon
                          sx={{
                            fontSize: 16,
                            color: ehFilhaSel && !isSuperMaster ? 'primary.main' : 'text.secondary',
                            flexShrink: 0,
                          }}
                        />
                        <Typography variant="body2" noWrap sx={{ fontSize: '0.82rem', fontWeight: 600 }}>
                          {label}
                        </Typography>
                      </Box>
                    );
                  }}
                  sx={{
                    borderRadius: 9999,
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    bgcolor: visualizandoFilial ? alpha(theme.palette.primary.main, 0.1) : surface.pillBg,
                    '& .MuiOutlinedInput-notchedOutline': {
                      borderColor: visualizandoFilial ? 'primary.main' : undefined,
                    },
                  }}
                >
                  {(isSuperMaster || isFinanceiroMaster) && (
                    <MenuItem value="">
                      {isSuperMaster ? 'Todas as Empresas' : 'Todas (Matriz + Filhas)'}
                    </MenuItem>
                  )}
                  {[...empresas]
                    .sort((a, b) => {
                      if (!isSuperMaster) {
                        const aEhMatriz = !a.empresaMaeId;
                        const bEhMatriz = !b.empresaMaeId;
                        if (aEhMatriz !== bEhMatriz) return aEhMatriz ? -1 : 1;
                      }
                      const aAtiva = a.ativo !== false;
                      const bAtiva = b.ativo !== false;
                      if (aAtiva !== bAtiva) return aAtiva ? -1 : 1;
                      return a.nome.localeCompare(b.nome);
                    })
                    .map((emp) => {
                      const ativa = emp.ativo !== false;
                      const ehMatriz = !emp.empresaMaeId;
                      return (
                        <MenuItem
                          key={emp.id}
                          value={emp.id}
                          sx={
                            ativa
                              ? { display: 'flex', justifyContent: 'space-between', gap: 1 }
                              : {
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  gap: 1,
                                  color: 'text.disabled',
                                  opacity: 0.75,
                                  fontStyle: 'italic',
                                }
                          }
                        >
                          <span>{ativa ? emp.nome : `${emp.nome} (Desativada)`}</span>
                          {!isSuperMaster && (
                            <Chip
                              label={ehMatriz ? 'Matriz' : 'Filial'}
                              size="small"
                              color={ehMatriz ? 'default' : 'primary'}
                              variant="outlined"
                              sx={{ height: 18, fontSize: '0.65rem', fontWeight: 700 }}
                            />
                          )}
                        </MenuItem>
                      );
                    })}
                </Select>
              </FormControl>
            </Tooltip>
          )}

          {!showCompanySelector && empresaAtual && (
            <Tooltip title={`Tenant atual: ${empresaAtual.nome}`}>
              <Chip
                icon={<BusinessIcon sx={{ fontSize: '15px !important' }} />}
                label={empresaAtual.nome}
                size="small"
                variant="outlined"
                sx={{
                  display: { xs: 'none', sm: 'inline-flex' },
                  maxWidth: { sm: 160, md: 210 },
                  height: 30,
                  borderRadius: 9999,
                  bgcolor: surface.pillBg,
                  borderColor: 'divider',
                  color: 'text.secondary',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  '& .MuiChip-icon': { color: 'primary.main', ml: 0.75 },
                }}
              />
            </Tooltip>
          )}

          <Tooltip title={darkMode ? 'Alternar para Modo Claro' : 'Alternar para Modo Escuro'}>
            <IconButton
              onClick={onToggleDarkMode}
              size="small"
              aria-label={darkMode ? 'Ativar Modo Claro' : 'Ativar Modo Escuro'}
              sx={{
                width: 36,
                height: 36,
                borderRadius: 1,
                bgcolor: surface.pillBg,
                color: darkMode ? 'warning.main' : 'primary.main',
                border: `1px solid ${theme.palette.divider}`,
                '&:hover': {
                  bgcolor: surface.navHoverBg,
                },
              }}
            >
              {darkMode ? <LightModeIcon fontSize="small" /> : <DarkModeIcon fontSize="small" />}
            </IconButton>
          </Tooltip>

          <Tooltip title={syncTooltip}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 32,
                height: 32,
                borderRadius: 1.5,
                color:
                  statusSincronizacao === 'sincronizado'
                    ? 'success.main'
                    : statusSincronizacao === 'sincronizando'
                      ? 'warning.main'
                      : 'error.main',
              }}
            >
              {statusSincronizacao === 'sincronizado' ? (
                <CloudDoneIcon fontSize="small" />
              ) : statusSincronizacao === 'sincronizando' ? (
                <CloudQueueIcon fontSize="small" />
              ) : (
                <CloudOffIcon fontSize="small" />
              )}
            </Box>
          </Tooltip>

          {primaryAction}

          <Tooltip title="Conta e preferências">
            <IconButton
              onClick={(e) => setAnchorEl(e.currentTarget)}
              size="small"
              aria-label="Abrir menu do perfil"
              sx={{ p: 0.25 }}
            >
              <Avatar
                sx={{
                  width: 34,
                  height: 34,
                  bgcolor: 'primary.main',
                  color: 'primary.contrastText',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                }}
              >
                {getInitials(usuarioLogado.nome)}
              </Avatar>
            </IconButton>
          </Tooltip>

          <Menu
            anchorEl={anchorEl}
            open={Boolean(anchorEl)}
            onClose={() => setAnchorEl(null)}
            transformOrigin={{ horizontal: 'right', vertical: 'top' }}
            anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
            slotProps={{
              paper: {
                sx: { width: 250, mt: 1, borderRadius: 2.5 },
              },
            }}
          >
            <Box sx={{ px: 2, py: 1.25 }}>
              <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700 }}>
                {usuarioLogado.nome}
              </Typography>
              <Typography variant="caption" noWrap sx={{ color: 'text.secondary', display: 'block' }}>
                {usuarioLogado.email}
              </Typography>
              <Chip
                label={formatarLabelRole(usuarioLogado.role)}
                size="small"
                color="primary"
                variant="outlined"
                sx={{ mt: 0.75, height: 20, fontSize: '0.7rem', fontWeight: 700 }}
              />
            </Box>

            <Divider />

            <MenuItem
              onClick={() => {
                onToggleDarkMode();
              }}
            >
              <ListItemIcon>
                {darkMode ? <LightModeIcon fontSize="small" /> : <DarkModeIcon fontSize="small" />}
              </ListItemIcon>
              <ListItemText primary={darkMode ? 'Tema Claro' : 'Tema Escuro'} />
            </MenuItem>

            {permitirMcp && (
              <MenuItem
                onClick={() => {
                  setAnchorEl(null);
                  onOpenConectarIA();
                }}
              >
                <ListItemIcon>
                  <AutoAwesomeIcon fontSize="small" color="primary" />
                </ListItemIcon>
                <ListItemText primary="Conectar IA (MCP)" />
              </MenuItem>
            )}

            <MenuItem disabled>
              <ListItemIcon>
                <InfoOutlinedIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText
                primary={`Versão v${APP_VERSION.version}`}
                secondary={`Build ${APP_VERSION.buildNumber}`}
              />
            </MenuItem>

            <Divider />

            <MenuItem
              onClick={() => {
                setAnchorEl(null);
                onLogout();
              }}
              sx={{ color: 'error.main' }}
            >
              <ListItemIcon sx={{ color: 'error.main' }}>
                <LogoutIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary="Sair do Sistema" />
            </MenuItem>
          </Menu>
        </Box>
      </Toolbar>
    </AppBar>
  );
};
