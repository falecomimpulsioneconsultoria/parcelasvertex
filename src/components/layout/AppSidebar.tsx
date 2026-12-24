import React from 'react';
import {
  Box,
  Drawer,
  List,
  ListSubheader,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
  IconButton,
  Tooltip,
  Typography,
  Chip,
  useTheme,
} from '@mui/material';
import { GEMINI_ACCENT_GRADIENT, getGeminiSurfaceTokens } from '../../theme/geminiTheme';
import DashboardIcon from '@mui/icons-material/Dashboard';
import TodayIcon from '@mui/icons-material/Today';
import ViewKanbanIcon from '@mui/icons-material/ViewKanban';
import GroupIcon from '@mui/icons-material/Group';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import AssessmentIcon from '@mui/icons-material/Assessment';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import PaymentsIcon from '@mui/icons-material/Payments';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import SettingsIcon from '@mui/icons-material/Settings';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';

import {
  NAV_GROUPS,
  NAV_ITEMS,
  getNavGroupLabelForRole,
  getNavLabelForRole,
  isViewAllowed,
  type NavViewId,
  type NavPermissionContext,
} from './navigationConfig';

export const SIDEBAR_WIDTH = 260;
export const SIDEBAR_COLLAPSED_WIDTH = 72;

const NAV_ICONS: Record<NavViewId, React.ReactNode> = {
  dashboard: <DashboardIcon fontSize="small" />,
  meu_dia: <TodayIcon fontSize="small" />,
  pipeline: <ViewKanbanIcon fontSize="small" />,
  clientes: <GroupIcon fontSize="small" />,
  vendas: <ReceiptLongIcon fontSize="small" />,
  minhas_comissoes: <PaymentsIcon fontSize="small" />,
  retencao_ltv: <TrendingDownIcon fontSize="small" />,
  relatorio: <AssessmentIcon fontSize="small" />,
  conciliacao_pdf: <UploadFileIcon fontSize="small" />,
  relatorio_comissoes: <PaymentsIcon fontSize="small" />,
  repasse_empresas: <AccountBalanceWalletIcon fontSize="small" />,
  configuracoes: <SettingsIcon fontSize="small" />,
};

interface AppSidebarProps {
  activeView: NavViewId;
  onSelectView: (view: NavViewId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  permissions: NavPermissionContext;
  empresaNome?: string;
  badgeMeuDiaCount?: number;
  badgeMeuDiaAtrasadas?: boolean;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  activeView,
  onSelectView,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  permissions,
  empresaNome,
  badgeMeuDiaCount = 0,
  badgeMeuDiaAtrasadas = false,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const surface = getGeminiSurfaceTokens(isDark);

  const renderContent = (isCollapsed: boolean, isMobile: boolean) => (
    <Box
      className="transition-colors duration-200"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        bgcolor: surface.sidebarBg,
        borderRight: `1px solid ${theme.palette.divider}`,
      }}
    >
      {/* Logo / Marca */}
      <Box
        sx={{
          height: 64,
          px: isCollapsed ? 1 : 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: isCollapsed ? 'center' : 'space-between',
          flexShrink: 0,
        }}
      >
        {!isCollapsed ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
            <Box
              className="shadow-sm shadow-blue-500/25 ring-1 ring-white/20"
              sx={{
                width: 34,
                height: 34,
                borderRadius: 2.5,
                background: GEMINI_ACCENT_GRADIENT,
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontFamily: 'Outfit, sans-serif',
                fontSize: '0.95rem',
                flexShrink: 0,
              }}
            >
              GP
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography
                variant="subtitle2"
                noWrap
                sx={{
                  fontWeight: 800,
                  fontFamily: 'Outfit, sans-serif',
                  lineHeight: 1.15,
                  letterSpacing: '-0.2px',
                }}
              >
                Gestão CRM
              </Typography>
              <Typography variant="caption" noWrap sx={{ color: 'text.secondary', display: 'block', fontSize: '0.68rem' }}>
                {empresaNome || 'Consórcios & Comissões'}
              </Typography>
            </Box>
          </Box>
        ) : (
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: 2.5,
              background: GEMINI_ACCENT_GRADIENT,
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontFamily: 'Outfit, sans-serif',
              fontSize: '0.95rem',
            }}
          >
            GP
          </Box>
        )}

        {!isMobile && !isCollapsed && (
          <Tooltip title="Recolher menu" placement="right">
            <IconButton size="small" onClick={onToggleCollapse} aria-label="Recolher menu lateral">
              <ChevronLeftIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Box>

      {/* Navegação agrupada por domínio */}
      <Box sx={{ flex: 1, overflowY: 'auto', py: 1 }}>
        {NAV_GROUPS.map((group, groupIdx) => {
          const items = NAV_ITEMS.filter(
            (item) => item.group === group.id && isViewAllowed(item.id, permissions)
          );
          if (items.length === 0) return null;

          return (
            <List
              key={group.id}
              dense
              disablePadding
              subheader={
                !isCollapsed ? (
                  <ListSubheader
                    component="div"
                    disableSticky
                    sx={{
                      bgcolor: 'transparent',
                      color: 'text.secondary',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      letterSpacing: '0.7px',
                      textTransform: 'uppercase',
                      lineHeight: '28px',
                      px: 2.25,
                      mt: groupIdx > 0 ? 1 : 0.25,
                    }}
                  >
                    {getNavGroupLabelForRole(group.id, permissions.role)}
                  </ListSubheader>
                ) : groupIdx > 0 ? (
                  <Divider sx={{ my: 1, mx: 1.5 }} />
                ) : undefined
              }
            >
              {items.map((item) => {
                const selected = activeView === item.id;
                const itemLabel = getNavLabelForRole(item, permissions.role);
                const button = (
                  <ListItemButton
                    key={item.id}
                    selected={selected}
                    onClick={() => {
                      onSelectView(item.id);
                      if (isMobile) onCloseMobile();
                    }}
                    sx={{
                      mx: 1.25,
                      my: 0.25,
                      borderRadius: 1.5,
                      minHeight: 36,
                      px: isCollapsed ? 1.5 : 1.75,
                      justifyContent: isCollapsed ? 'center' : 'flex-start',
                      position: 'relative',
                      border: '1px solid',
                      borderColor: selected ? theme.palette.divider : 'transparent',
                      color: selected ? surface.navActiveColor : 'text.secondary',
                      bgcolor: selected ? surface.navActiveBg : 'transparent',
                      transition: 'all 0.15s ease',
                      '&:hover': {
                        bgcolor: selected ? surface.navActiveBg : surface.navHoverBg,
                        color: 'text.primary',
                      },
                      '&.Mui-selected': {
                        bgcolor: surface.navActiveBg,
                        color: surface.navActiveColor,
                        '&:hover': {
                          bgcolor: surface.navActiveBg,
                        },
                      },
                    }}
                  >
                    <ListItemIcon
                      sx={{
                        minWidth: isCollapsed ? 0 : 34,
                        color: 'inherit',
                        justifyContent: 'center',
                      }}
                    >
                      {NAV_ICONS[item.id]}
                    </ListItemIcon>
                    {!isCollapsed && (
                      <>
                        <ListItemText
                          primary={itemLabel}
                          slotProps={{
                            primary: {
                              noWrap: true,
                              sx: {
                                fontSize: '0.84rem',
                                fontWeight: selected ? 700 : 500,
                              },
                            },
                          }}
                        />
                        {item.id === 'meu_dia' && badgeMeuDiaCount > 0 && (
                          <Chip
                            label={badgeMeuDiaCount}
                            size="small"
                            color={badgeMeuDiaAtrasadas ? 'error' : 'primary'}
                            sx={{
                              height: 20,
                              minWidth: 22,
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              '& .MuiChip-label': { px: 0.75 },
                            }}
                          />
                        )}
                      </>
                    )}
                  </ListItemButton>
                );

                return isCollapsed ? (
                  <Tooltip key={item.id} title={itemLabel} placement="right" arrow>
                    {button}
                  </Tooltip>
                ) : (
                  button
                );
              })}
            </List>
          );
        })}

        {!isCollapsed && (
          <Box sx={{ px: 2.25, pt: 1.5, pb: 0.5 }}>
            <Tooltip
              title={
                [
                  `Versão: ${__APP_VERSION__}`,
                  __GIT_BRANCH__ ? `Branch: ${__GIT_BRANCH__}` : null,
                  `Build: ${__APP_BUILD_DATE__}`,
                ]
                  .filter(Boolean)
                  .join(' • ')
              }
              placement="right"
              arrow
            >
              <Typography
                variant="caption"
                noWrap
                sx={{
                  display: 'inline-block',
                  color: 'text.disabled',
                  fontSize: '0.7rem',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                  letterSpacing: '0.01em',
                  cursor: 'default',
                  userSelect: 'text',
                }}
              >
                {__APP_VERSION__}
              </Typography>
            </Tooltip>
          </Box>
        )}
      </Box>

      {/* Rodapé enxuto apenas para expandir quando contraída */}
      {!isMobile && isCollapsed && (
        <Box
          sx={{
            p: 1,
            borderTop: `1px solid ${theme.palette.divider}`,
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <Tooltip title="Expandir menu" placement="right">
            <IconButton size="small" onClick={onToggleCollapse} aria-label="Expandir menu lateral">
              <ChevronRightIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      )}
    </Box>
  );

  const currentWidth = collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_WIDTH;

  return (
    <>
      {/* Mobile Drawer */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={onCloseMobile}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': {
            width: SIDEBAR_WIDTH,
            boxSizing: 'border-box',
            border: 'none',
          },
        }}
      >
        {renderContent(false, true)}
      </Drawer>

      {/* Desktop Permanent Drawer */}
      <Drawer
        variant="permanent"
        open
        sx={{
          display: { xs: 'none', md: 'block' },
          width: currentWidth,
          flexShrink: 0,
          transition: theme.transitions.create('width', {
            easing: theme.transitions.easing.sharp,
            duration: theme.transitions.duration.shorter,
          }),
          '& .MuiDrawer-paper': {
            width: currentWidth,
            boxSizing: 'border-box',
            overflowX: 'hidden',
            border: 'none',
            transition: theme.transitions.create('width', {
              easing: theme.transitions.easing.sharp,
              duration: theme.transitions.duration.shorter,
            }),
          },
        }}
      >
        {renderContent(collapsed, false)}
      </Drawer>
    </>
  );
};
