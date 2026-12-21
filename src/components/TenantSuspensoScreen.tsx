import React from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Alert,
  Chip,
  Divider,
  useTheme,
  alpha,
} from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import BusinessIcon from '@mui/icons-material/Business';
import LogoutIcon from '@mui/icons-material/Logout';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import type { Empresa } from '../types';

interface TenantSuspensoScreenProps {
  empresa: Empresa;
  onLogout: () => void;
}

const formatarDataSuspensao = (iso?: string): string | null => {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const TenantSuspensoScreen: React.FC<TenantSuspensoScreenProps> = ({
  empresa,
  onLogout,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const dataSuspensaoFormatada = formatarDataSuspensao(empresa.suspensoEm);

  return (
    <Box
      sx={{
        minHeight: '100vh',
        width: '100vw',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        color: 'text.primary',
        px: 2,
        py: 4,
        backgroundImage: isDark
          ? 'radial-gradient(ellipse at top, rgba(251, 113, 133, 0.12), transparent 55%)'
          : 'radial-gradient(ellipse at top, rgba(225, 29, 72, 0.08), transparent 55%)',
      }}
    >
      <Card
        variant="outlined"
        sx={{
          width: '100%',
          maxWidth: 480,
          borderRadius: 3,
          bgcolor: 'background.paper',
          borderColor: alpha(theme.palette.error.main, 0.35),
          boxShadow: isDark
            ? '0 24px 48px rgba(0, 0, 0, 0.5)'
            : '0 20px 40px rgba(15, 23, 42, 0.08)',
        }}
      >
        <CardContent sx={{ p: { xs: 3, sm: 4 }, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 1.5 }}>
            <Box
              sx={{
                width: 64,
                height: 64,
                borderRadius: 2.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: alpha(theme.palette.error.main, isDark ? 0.16 : 0.1),
                color: 'error.main',
                border: `1px solid ${alpha(theme.palette.error.main, 0.28)}`,
              }}
            >
              <BlockIcon sx={{ fontSize: 34 }} />
            </Box>

            <Box>
              <Typography
                variant="h5"
                sx={{
                  fontWeight: 800,
                  fontFamily: 'Outfit, sans-serif',
                  letterSpacing: '-0.02em',
                }}
              >
                Acesso da Empresa Desativado
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                O acesso a este ambiente foi temporariamente suspenso pelo administrador da plataforma.
              </Typography>
            </Box>

            <Chip
              icon={<BusinessIcon sx={{ fontSize: '16px !important' }} />}
              label={empresa.nome}
              color="error"
              variant="outlined"
              sx={{ fontWeight: 700, px: 0.75, borderRadius: 2 }}
            />
          </Box>

          <Divider />

          {(empresa.motivoSuspensao || dataSuspensaoFormatada) && (
            <Box
              sx={{
                p: 2,
                borderRadius: 2,
                bgcolor: alpha(theme.palette.error.main, isDark ? 0.08 : 0.04),
                border: `1px solid ${alpha(theme.palette.error.main, 0.2)}`,
                display: 'flex',
                flexDirection: 'column',
                gap: 1,
              }}
            >
              {empresa.motivoSuspensao && (
                <Box>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, color: 'error.main', textTransform: 'uppercase', letterSpacing: '0.04em' }}
                  >
                    Motivo da suspensão
                  </Typography>
                  <Typography variant="body2" sx={{ mt: 0.25, fontWeight: 500 }}>
                    {empresa.motivoSuspensao}
                  </Typography>
                </Box>
              )}

              {dataSuspensaoFormatada && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: 'text.secondary' }}>
                  <EventBusyIcon sx={{ fontSize: 16 }} />
                  <Typography variant="caption" sx={{ fontWeight: 600 }}>
                    Suspenso em {dataSuspensaoFormatada}
                  </Typography>
                </Box>
              )}
            </Box>
          )}

          <Alert
            severity="info"
            icon={<ShieldOutlinedIcon fontSize="small" />}
            sx={{ borderRadius: 2 }}
          >
            Todos os dados, contratos, clientes e histórico da empresa estão <strong>preservados com segurança</strong> e podem ser reativados a qualquer momento pelo Super Admin.
          </Alert>

          <Button
            variant="contained"
            color="primary"
            size="large"
            fullWidth
            startIcon={<LogoutIcon />}
            onClick={onLogout}
            sx={{ py: 1.25, borderRadius: 2, fontWeight: 700 }}
          >
            Sair e trocar de conta
          </Button>
        </CardContent>
      </Card>
    </Box>
  );
};
