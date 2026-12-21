import React, { useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  TextField,
  Button,
  Typography,
  InputAdornment,
  IconButton,
  Alert,
  CircularProgress,
  useTheme,
} from '@mui/material';
import EmailIcon from '@mui/icons-material/Email';
import LockIcon from '@mui/icons-material/Lock';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import AssessmentIcon from '@mui/icons-material/Assessment';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import { APP_VERSION } from '../version';
import { GEMINI_ACCENT_GRADIENT, getGeminiSurfaceTokens } from '../theme/geminiTheme';
import { supabase, obterUsuariosLocais, verificarStatusEmpresaSupabase } from '../utils/supabase';
import type { Usuario } from '../types';

interface LoginProps {
  onLoginSuccess: (usuario: Usuario) => void;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
}

const SUPER_ADMIN_FALLBACK: Usuario = {
  id: 'u_superadmin',
  nome: 'Super Admin Plataforma',
  email: 'superadmin@apex.com',
  role: 'super_master',
  permissoes: {
    visualizar: true,
    editarVendas: true,
    cadastrarVendedores: true,
    cadastrarRegras: true,
    receberParcelas: true,
    visualizarDashboardVendedores: true,
    editarParcelas: true,
  },
};

export const Login: React.FC<LoginProps> = ({ onLoginSuccess, darkMode = true, onToggleDarkMode }) => {
  const theme = useTheme();
  const surface = getGeminiSurfaceTokens(theme.palette.mode === 'dark');

  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const concluirLoginComVerificacaoTenant = async (usuario: Usuario): Promise<void> => {
    if (usuario.role !== 'super_master') {
      const { ativa, empresa } = await verificarStatusEmpresaSupabase(usuario.empresaId || 'emp_vertex');
      if (!ativa) {
        setError(
          `O acesso da empresa "${empresa?.nome || 'vinculada'}" está desativado pelo administrador da plataforma.${
            empresa?.motivoSuspensao ? ` Motivo: ${empresa.motivoSuspensao}` : ''
          }`
        );
        return;
      }
    }
    onLoginSuccess(usuario);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !senha.trim()) {
      setError('Por favor, preencha todos os campos.');
      return;
    }

    setLoading(true);
    setError(null);

    const emailNormalizado = email.trim().toLowerCase();

    try {
      // Faz a consulta na tabela customizada de usuarios no Supabase
      const { data, error: fetchError } = await supabase
        .from('usuarios')
        .select('*')
        .eq('email', emailNormalizado)
        .maybeSingle();

      if (fetchError) {
        throw fetchError;
      }

      // Se não achou usuário no Supabase ou a senha estiver incorreta, tenta o banco local
      if (!data || data.senha !== senha) {
        // Tenta ver se existe nos usuários salvos localmente
        const locais = obterUsuariosLocais();
        const usuarioLocal = locais.find(
          u => u.email.toLowerCase() === emailNormalizado && u.senha === senha
        );

        if (usuarioLocal) {
          await concluirLoginComVerificacaoTenant(usuarioLocal);
          return;
        }

        // Fallback offline / primeiro acesso do Super Admin padrão (apenas quando não existe registro no banco)
        if (!data && emailNormalizado === 'superadmin@apex.com' && senha === 'SuperAdmin@2026') {
          onLoginSuccess(SUPER_ADMIN_FALLBACK);
          return;
        }

        setError('E-mail ou senha incorretos.');
        return;
      }

      // Login efetuado com sucesso via Supabase!
      const isSuperMaster = data.role === 'super_master';
      const permissoesSeguras = data.permissoes ?? {
        visualizar: true,
        editarVendas: isSuperMaster || data.role === 'master' || data.role === 'editor' || data.role === 'representante',
        cadastrarVendedores: isSuperMaster || data.role === 'master' || data.role === 'editor' || data.role === 'representante',
        cadastrarRegras: isSuperMaster || data.role === 'master' || data.role === 'editor' || data.role === 'representante'
      };
      await concluirLoginComVerificacaoTenant({
        id: data.id,
        nome: data.nome,
        email: data.email,
        role: data.role,
        permissoes: permissoesSeguras,
        empresaId: isSuperMaster ? undefined : (data.empresa_id || undefined),
        vendedorId: data.vendedor_id || undefined
      });
    } catch (err: any) {
      console.error('Erro de autenticação no Supabase, verificando usuários locais:', err);
      
      // Fallback local
      const locais = obterUsuariosLocais();
      const usuarioLocal = locais.find(
        u => u.email.toLowerCase() === emailNormalizado && u.senha === senha
      );

      if (usuarioLocal) {
        await concluirLoginComVerificacaoTenant(usuarioLocal);
        return;
      }

      if (emailNormalizado === 'superadmin@apex.com' && senha === 'SuperAdmin@2026') {
        onLoginSuccess(SUPER_ADMIN_FALLBACK);
      } else {
        setError('E-mail ou senha incorretos.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      className="bg-[radial-gradient(ellipse_at_top,_rgba(37,99,235,0.12),_transparent_55%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(59,130,246,0.14),_transparent_55%)] transition-colors duration-300"
      sx={{
        minHeight: '100vh',
        width: '100vw',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        color: 'text.primary',
        position: 'relative',
        overflow: 'hidden',
        px: 2,
      }}
    >
      {/* Alternador rápido de tema Claro / Escuro na tela de login */}
      {onToggleDarkMode && (
        <Box sx={{ position: 'absolute', top: 20, right: 20, zIndex: 20 }}>
          <Button
            size="small"
            variant="outlined"
            startIcon={darkMode ? <LightModeIcon fontSize="small" /> : <DarkModeIcon fontSize="small" />}
            onClick={onToggleDarkMode}
            sx={{
              bgcolor: surface.pillBg,
              borderColor: 'divider',
              color: 'text.primary',
              px: 2,
            }}
          >
            {darkMode ? 'Modo Claro' : 'Modo Escuro'}
          </Button>
        </Box>
      )}

      {/* Card Clean M3 */}
      <Card
        variant="outlined"
        className="shadow-xl shadow-slate-900/5 dark:shadow-black/45 backdrop-blur-sm transition-all duration-200"
        sx={{
          width: '100%',
          maxWidth: 420,
          borderRadius: 2,
          bgcolor: 'background.paper',
          borderColor: 'divider',
          zIndex: 10,
        }}
      >
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          {/* Logo APEX */}
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', mb: 3.5 }}>
            <Box
              className="shadow-md shadow-blue-500/25 ring-1 ring-white/20"
              sx={{
                width: 56,
                height: 56,
                borderRadius: 2,
                background: GEMINI_ACCENT_GRADIENT,
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                mb: 1.75,
              }}
            >
              <AssessmentIcon sx={{ fontSize: 30 }} />
            </Box>
            <Typography
              variant="h4"
              sx={{
                fontWeight: 800,
                fontFamily: 'Outfit, sans-serif',
                color: 'text.primary',
                letterSpacing: '-0.02em',
                lineHeight: 1,
              }}
            >
              APEX
            </Typography>
            <Typography
              variant="caption"
              sx={{
                fontWeight: 600,
                color: 'primary.main',
                fontSize: '0.72rem',
                letterSpacing: '1.2px',
                textTransform: 'uppercase',
                mt: 0.75,
              }}
            >
              CRM & Gestão de Comissões
            </Typography>
          </Box>

          {/* Mensagem de Erro */}
          {error && (
            <Alert severity="error" sx={{ borderRadius: 2.5, mb: 2.5 }}>
              {error}
            </Alert>
          )}

          {/* Formulário */}
          <form onSubmit={handleSubmit}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}>
              <TextField
                fullWidth
                label="E-mail corporativo"
                variant="outlined"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <EmailIcon fontSize="small" color="action" />
                      </InputAdornment>
                    ),
                  },
                }}
              />

              <TextField
                fullWidth
                label="Senha de acesso"
                type={showPassword ? 'text' : 'password'}
                variant="outlined"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockIcon fontSize="small" color="action" />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          onClick={() => setShowPassword(!showPassword)}
                          edge="end"
                          aria-label="Mostrar ou ocultar senha"
                        >
                          {showPassword ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  },
                }}
              />

              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={loading}
                sx={{ mt: 1, py: 1.4, fontSize: '0.95rem' }}
              >
                {loading ? <CircularProgress size={22} color="inherit" /> : 'Entrar no Sistema'}
              </Button>

              <Box sx={{ mt: 1.5, textAlign: 'center' }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.72rem', fontWeight: 600 }}>
                  Versão {APP_VERSION.version} • Build {APP_VERSION.buildNumber} ({APP_VERSION.releaseDate})
                </Typography>
              </Box>
            </Box>
          </form>
        </CardContent>
      </Card>
    </Box>
  );
};
