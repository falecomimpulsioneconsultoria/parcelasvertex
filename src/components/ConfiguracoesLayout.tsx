import React, { useMemo } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Grid,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Paper,
  Tab,
  Tabs,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import BuildIcon from '@mui/icons-material/Build';
import BusinessIcon from '@mui/icons-material/Business';
import CloudDoneIcon from '@mui/icons-material/CloudDone';
import CloudOffIcon from '@mui/icons-material/CloudOff';
import CloudQueueIcon from '@mui/icons-material/CloudQueue';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import LightModeIcon from '@mui/icons-material/LightMode';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import StorageIcon from '@mui/icons-material/Storage';
import SyncIcon from '@mui/icons-material/Sync';

import type {
  CrmEtapaFunil,
  CrmIntegracaoAtendeCon,
  CrmRegraAutomacao,
  Empresa,
  Usuario,
} from '../types';
import { APP_VERSION } from '../version';
import { getGeminiSurfaceTokens } from '../theme/geminiTheme';
import { formatarLabelRole } from './layout/navigationConfig';
import { TenantApiIntegracoesCard } from './TenantApiIntegracoesCard';
import { AtendeConConfigCard } from './AtendeConConfigCard';

export type SubAbaConfiguracoes =
  | 'regras'
  | 'regras_filha'
  | 'administradoras'
  | 'acessos'
  | 'empresas'
  | 'sistema';

export interface ConfiguracoesLayoutProps {
  subAbaAtiva: SubAbaConfiguracoes;
  onChangeSubAba: (subAba: SubAbaConfiguracoes) => void;
  usuarioLogado: Usuario | null;
  empresaAtual?: Empresa;
  isSuperMaster: boolean;
  empresaAtualEhFilha: boolean;
  podeVerRegras?: boolean;
  podeVerRegrasFilha: boolean;
  podeVerAcessos: boolean;
  podeVerAdministradoras?: boolean;
  podeGerenciarFilhas?: boolean;
  podeGerenciarIntegracoes?: boolean;
  podeAbrirRegua?: boolean;
  podeUsarMcp?: boolean;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  statusSincronizacao: 'sincronizando' | 'sincronizado' | 'erro';
  contadores: {
    regras: number;
    filhas: number;
    administradoras: number;
    vendedores: number;
    empresas: number;
  };
  onOpenConectarIA: () => void;
  onAbrirRegua: () => void;
  onExportarBackup: () => void;
  onAbrirConfirmRecalcular: () => void;
  renderRegras: () => React.ReactNode;
  renderRegrasFilha: () => React.ReactNode;
  renderAdministradoras: () => React.ReactNode;
  renderAcessos: () => React.ReactNode;
  renderEmpresas: () => React.ReactNode;
  integracaoAtendeCon?: CrmIntegracaoAtendeCon | null;
  onSalvarIntegracaoAtendeCon?: (config: CrmIntegracaoAtendeCon) => void;
  regrasRegua?: CrmRegraAutomacao[];
  etapasFunil?: CrmEtapaFunil[];
  onSalvarRegraRegua?: (regra: CrmRegraAutomacao) => void;
  onExcluirRegraRegua?: (id: string) => void;
  empresaAtivaId?: string;
  onFeedback?: (msg: string, severity?: 'success' | 'info' | 'warning' | 'error') => void;
}

interface ConfigNavItem {
  id: SubAbaConfiguracoes;
  grupo: 'regras_parceiros' | 'organizacao' | 'sistema_integracoes';
  grupoLabel: string;
  label: string;
  subtitulo: string;
  icon: React.ReactNode;
  badge?: number;
  visivel: boolean;
}

const GRUPOS_CONFIG: Array<{
  id: 'regras_parceiros' | 'organizacao' | 'sistema_integracoes';
  label: string;
}> = [
  { id: 'regras_parceiros', label: 'Regras & Parceiros' },
  { id: 'organizacao', label: 'Organização & Equipe' },
  { id: 'sistema_integracoes', label: 'Sistema & Integrações' },
];

export const ConfiguracoesLayout: React.FC<ConfiguracoesLayoutProps> = ({
  subAbaAtiva,
  onChangeSubAba,
  usuarioLogado,
  empresaAtual,
  isSuperMaster,
  podeVerRegras,
  podeVerRegrasFilha,
  podeVerAcessos,
  podeVerAdministradoras,
  podeGerenciarFilhas,
  podeGerenciarIntegracoes,
  podeAbrirRegua = false,
  podeUsarMcp,
  darkMode,
  onToggleDarkMode,
  statusSincronizacao,
  contadores,
  onOpenConectarIA,
  onAbrirRegua,
  onExportarBackup,
  onAbrirConfirmRecalcular,
  renderRegras,
  renderRegrasFilha,
  renderAdministradoras,
  renderAcessos,
  renderEmpresas,
  integracaoAtendeCon,
  onSalvarIntegracaoAtendeCon,
  regrasRegua,
  etapasFunil,
  onSalvarRegraRegua,
  onExcluirRegraRegua,
  empresaAtivaId,
  onFeedback,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const surface = getGeminiSurfaceTokens(isDark);

  const tenantEmConfiguracaoId =
    empresaAtivaId ||
    empresaAtual?.id ||
    (!isSuperMaster ? usuarioLogado?.empresaId || 'emp_vertex' : '');
  const tenantEmConfiguracaoLabel =
    empresaAtual?.nome ||
    empresaAtivaId ||
    (isSuperMaster ? 'Plataforma SaaS' : tenantEmConfiguracaoId);

  const itens = useMemo<ConfigNavItem[]>(
    () => [
      {
        id: 'regras',
        grupo: 'regras_parceiros',
        grupoLabel: 'Regras & Parceiros',
        label: 'Tabelas de Consórcio',
        subtitulo: 'Comissões e prazos',
        icon: <StorageIcon fontSize="small" />,
        badge: contadores.regras,
        visivel: Boolean(
          podeVerRegras ??
            (isSuperMaster ||
              usuarioLogado?.role === 'master' ||
              Boolean(usuarioLogado?.permissoes?.cadastrarRegras))
        ),
      },
      {
        id: 'regras_filha',
        grupo: 'regras_parceiros',
        grupoLabel: 'Regras & Parceiros',
        label: 'Tabelas das Filhas',
        subtitulo: 'Repasse e diferenciais',
        icon: <AccountTreeIcon fontSize="small" />,
        badge: contadores.filhas,
        visivel: podeVerRegrasFilha,
      },
      {
        id: 'administradoras',
        grupo: 'regras_parceiros',
        grupoLabel: 'Regras & Parceiros',
        label: 'Administradoras',
        subtitulo: 'Parceiras de consórcio',
        icon: <AccountBalanceIcon fontSize="small" />,
        badge: contadores.administradoras,
        visivel:
          podeVerAdministradoras ??
          (isSuperMaster ||
            usuarioLogado?.role === 'master' ||
            Boolean(usuarioLogado?.permissoes?.cadastrarRegras)),
      },
      {
        id: 'acessos',
        grupo: 'organizacao',
        grupoLabel: 'Organização & Equipe',
        label: 'Equipe & Acessos',
        subtitulo: 'Usuários e vendedores',
        icon: <AdminPanelSettingsIcon fontSize="small" />,
        badge: contadores.vendedores,
        visivel: podeVerAcessos,
      },
      {
        id: 'empresas',
        grupo: 'organizacao',
        grupoLabel: 'Organização & Equipe',
        label: isSuperMaster ? 'Tenants (Empresas)' : 'Empresas Filhas',
        subtitulo: isSuperMaster ? 'SaaS · ativar e desativar' : 'Cadastrar e gerenciar sub-empresas',
        icon: <BusinessIcon fontSize="small" />,
        badge: isSuperMaster ? contadores.empresas : contadores.filhas,
        visivel: isSuperMaster || Boolean(podeGerenciarFilhas),
      },
      {
        id: 'sistema',
        grupo: 'sistema_integracoes',
        grupoLabel: 'Sistema & Integrações',
        label: 'APIs & Integrações',
        subtitulo: 'Webhooks, AtendeCon, MCP e sistema',
        icon: <BuildIcon fontSize="small" />,
        visivel: Boolean(isSuperMaster || usuarioLogado?.role === 'master'),
      },
    ],
    [
      contadores,
      isSuperMaster,
      podeGerenciarFilhas,
      podeVerAcessos,
      podeVerAdministradoras,
      podeVerRegras,
      podeVerRegrasFilha,
      usuarioLogado,
    ]
  );

  const itensVisiveis = useMemo(() => itens.filter((item) => item.visivel), [itens]);
  const abaEfetiva: SubAbaConfiguracoes = itensVisiveis.some((i) => i.id === subAbaAtiva)
    ? subAbaAtiva
    : itensVisiveis[0]?.id || 'sistema';

  const syncInfo =
    statusSincronizacao === 'sincronizado'
      ? {
          label: 'Sincronizado',
          color: 'success.main',
          chipColor: 'success' as const,
          icon: <CloudDoneIcon fontSize="small" color="success" />,
        }
      : statusSincronizacao === 'sincronizando'
        ? {
            label: 'Sincronizando...',
            color: 'warning.main',
            chipColor: 'warning' as const,
            icon: <CloudQueueIcon fontSize="small" color="warning" />,
          }
        : {
            label: 'Modo Offline',
            color: 'error.main',
            chipColor: 'error' as const,
            icon: <CloudOffIcon fontSize="small" color="error" />,
          };

  const renderPainelSistema = () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {/* Identificação discreta do Tenant em configuração */}
      <Paper
        variant="outlined"
        sx={{
          px: 2,
          py: 1.25,
          borderRadius: 2.5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
          bgcolor: alpha(theme.palette.primary.main, 0.04),
          borderColor: alpha(theme.palette.primary.main, 0.22),
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <BusinessIcon fontSize="small" color="primary" />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {isSuperMaster && !tenantEmConfiguracaoId
              ? 'Escopo de Configuração:'
              : 'Configuração isolada para o Tenant:'}
          </Typography>
          <Chip
            size="small"
            color="primary"
            variant="outlined"
            label={tenantEmConfiguracaoLabel}
            sx={{ fontWeight: 700, height: 22 }}
          />
        </Box>
        <Typography variant="caption" color="text.secondary">
          {isSuperMaster && !tenantEmConfiguracaoId
            ? 'Selecione um tenant no filtro superior ou clique em "Abrir Tenant" em Tenants (Empresas) para configurar APIs e WhatsApp específicos.'
            : 'Webhooks, AtendeCon e vínculos de API são salvos exclusivamente para esta empresa.'}
        </Typography>
      </Paper>

      {/* Bloco 1: Resumo do Ambiente */}
      <Box>
        <Typography
          variant="overline"
          sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.6px', display: 'block', mb: 1 }}
        >
          Resumo do Ambiente
        </Typography>
        <Grid container spacing={2}>
          <Grid size={{ xs: 6, md: 3 }}>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, height: '100%' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                VERSÃO DO SISTEMA
              </Typography>
              <Typography variant="h6" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.5 }}>
                v{APP_VERSION.version}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Build {APP_VERSION.buildNumber}
              </Typography>
            </Paper>
          </Grid>

          <Grid size={{ xs: 6, md: 3 }}>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, height: '100%' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                ESCOPO ATUAL
              </Typography>
              <Typography variant="subtitle1" noWrap sx={{ fontWeight: 700, mt: 0.5 }}>
                {empresaAtual?.nome || (isSuperMaster ? 'Plataforma SaaS' : 'Multi-empresa')}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                {formatarLabelRole(usuarioLogado?.role)}
              </Typography>
            </Paper>
          </Grid>

          <Grid size={{ xs: 6, md: 3 }}>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, height: '100%' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                CATÁLOGO ATIVO
              </Typography>
              <Typography variant="h6" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.5 }}>
                {contadores.regras} tabelas
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                {contadores.empresas} empresa(s) · {contadores.vendedores} vendedor(es)
              </Typography>
            </Paper>
          </Grid>

          <Grid size={{ xs: 6, md: 3 }}>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, height: '100%' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                SINCRONIZAÇÃO NUVEM
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.75 }}>
                {syncInfo.icon}
                <Typography variant="subtitle2" sx={{ fontWeight: 700, color: syncInfo.color }}>
                  {syncInfo.label}
                </Typography>
              </Box>
              <Typography variant="caption" color="text.secondary">
                Supabase Data API
              </Typography>
            </Paper>
          </Grid>
        </Grid>
      </Box>

      {/* Bloco 1.5: Aparência (Modo Claro & Escuro) */}
      <Box>
        <Typography
          variant="overline"
          sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.6px', display: 'block', mb: 1 }}
        >
          Aparência do Sistema
        </Typography>
        <Card variant="outlined" sx={{ borderRadius: 3 }}>
          <CardContent
            sx={{
              p: 2.5,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 2,
            }}
          >
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                Tema de Exibição (Claro / Escuro)
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                Alterne entre o modo claro de alta legibilidade e o modo escuro estilo grafite Gemini.
              </Typography>
            </Box>
            <Box
              sx={{
                display: 'inline-flex',
                p: 0.5,
                borderRadius: 9999,
                bgcolor: surface.pillBg,
                border: `1px solid ${theme.palette.divider}`,
                gap: 0.5,
              }}
            >
              <Button
                size="small"
                variant={!darkMode ? 'contained' : 'text'}
                startIcon={<LightModeIcon fontSize="small" />}
                onClick={() => {
                  if (darkMode) onToggleDarkMode();
                }}
                sx={{
                  px: 2,
                  color: !darkMode ? undefined : 'text.secondary',
                }}
              >
                Modo Claro
              </Button>
              <Button
                size="small"
                variant={darkMode ? 'contained' : 'text'}
                startIcon={<DarkModeIcon fontSize="small" />}
                onClick={() => {
                  if (!darkMode) onToggleDarkMode();
                }}
                sx={{
                  px: 2,
                  color: darkMode ? undefined : 'text.secondary',
                }}
              >
                Modo Escuro
              </Button>
            </Box>
          </CardContent>
        </Card>
      </Box>

      {/* Bloco 1.75: WhatsApp AtendeCon Plug-and-Play & Follow-ups por Fase */}
      {(podeGerenciarIntegracoes ?? (isSuperMaster || usuarioLogado?.role === 'master')) && onSalvarIntegracaoAtendeCon && (
        <Box>
          <Typography
            variant="overline"
            sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.6px', display: 'block', mb: 1 }}
          >
            WhatsApp AtendeCon & Follow-ups do Funil
          </Typography>
          {tenantEmConfiguracaoId ? (
            <AtendeConConfigCard
              empresaId={tenantEmConfiguracaoId}
              integracaoAtendeCon={integracaoAtendeCon}
              onSalvarIntegracaoAtendeCon={onSalvarIntegracaoAtendeCon}
              regrasRegua={regrasRegua}
              etapasFunil={etapasFunil}
              onSalvarRegraRegua={onSalvarRegraRegua}
              onExcluirRegraRegua={onExcluirRegraRegua}
            />
          ) : (
            <Alert severity="info" variant="outlined" sx={{ borderRadius: 2.5 }}>
              Selecione um tenant no filtro superior (ou via "Abrir Tenant") para configurar WhatsApp AtendeCon e follow-ups isolados.
            </Alert>
          )}
        </Box>
      )}

      {/* Bloco 2: Integrações & Automação */}
      <Box>
        <Typography
          variant="overline"
          sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.6px', display: 'block', mb: 1 }}
        >
          Integrações & Automação
        </Typography>
        {(podeGerenciarIntegracoes ?? (isSuperMaster || usuarioLogado?.role === 'master')) && (
          <Box sx={{ mb: 2 }}>
            {tenantEmConfiguracaoId ? (
              <TenantApiIntegracoesCard
                empresaId={tenantEmConfiguracaoId}
                empresaNome={empresaAtual?.nome}
                onFeedback={onFeedback}
              />
            ) : (
              <Alert severity="info" variant="outlined" sx={{ borderRadius: 2.5 }}>
                Selecione um tenant específico para gerenciar vínculos de API e webhooks exclusivos do cliente.
              </Alert>
            )}
          </Box>
        )}
        <Grid container spacing={2}>
          {(podeUsarMcp ?? usuarioLogado?.role !== 'vendedor') && (
            <Grid size={{ xs: 12, md: 6 }}>
              <Card variant="outlined" sx={{ height: '100%', borderRadius: 3 }}>
                <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, height: '100%', p: 2.5 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <Box
                        sx={{
                          width: 40,
                          height: 40,
                          borderRadius: 2,
                          bgcolor: alpha(theme.palette.primary.main, 0.12),
                          color: 'primary.main',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <AutoAwesomeIcon fontSize="small" />
                      </Box>
                      <Box>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                          Conectar IA (MCP)
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Acesso individual via token
                        </Typography>
                      </Box>
                    </Box>
                    <Chip label="MCP" size="small" color="primary" variant="outlined" sx={{ fontWeight: 700 }} />
                  </Box>

                  <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                    Gere sua chave pessoal para consultar vendas, parcelas, oportunidades e tarefas pelo seu assistente de IA respeitando suas permissões.
                  </Typography>

                  <Box>
                    <Button variant="outlined" onClick={onOpenConectarIA}>
                      Configurar Conexão IA
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          )}

          {podeAbrirRegua && (
            <Grid size={{ xs: 12, md: 6 }}>
              <Card variant="outlined" sx={{ height: '100%', borderRadius: 3 }}>
                <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, height: '100%', p: 2.5 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <Box
                        sx={{
                          width: 40,
                          height: 40,
                          borderRadius: 2,
                          bgcolor: alpha(theme.palette.success.main, 0.12),
                          color: 'success.main',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <NotificationsActiveIcon fontSize="small" />
                      </Box>
                      <Box>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                          Régua WhatsApp & n8n
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Templates D-3 / D+1 / D+7 e webhooks
                        </Typography>
                      </Box>
                    </Box>
                    <Chip label="n8n + WhatsApp" size="small" color="success" variant="outlined" sx={{ fontWeight: 700 }} />
                  </Box>

                  <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                    Personalize mensagens automáticas de cobrança e retenção, configure webhooks do n8n e importe o template{' '}
                    <code>n8n/workflows/crm_regua_whatsapp_template.json</code>.
                  </Typography>

                  <Box>
                    <Button variant="outlined" color="success" onClick={onAbrirRegua}>
                      Abrir Régua & Webhooks
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          )}
        </Grid>
      </Box>

      {/* Bloco 3: Manutenção & Segurança (Somente Super Master) */}
      {isSuperMaster && (
        <Box>
          <Typography
            variant="overline"
            sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.6px', display: 'block', mb: 1 }}
          >
            Manutenção & Segurança
          </Typography>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <Card variant="outlined" sx={{ height: '100%', borderRadius: 3 }}>
                <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, height: '100%', p: 2.5 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <Box
                        sx={{
                          width: 40,
                          height: 40,
                          borderRadius: 2,
                          bgcolor: alpha(theme.palette.text.primary, 0.06),
                          color: 'text.primary',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <FileDownloadIcon fontSize="small" />
                      </Box>
                      <Box>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                          Backup Completo (JSON)
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Exportação local instantânea
                        </Typography>
                      </Box>
                    </Box>
                    <Chip label="Segurança" size="small" variant="outlined" sx={{ fontWeight: 700 }} />
                  </Box>

                  <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                    Exporte um arquivo JSON com todas as tabelas de consórcio, vendas e vendedores atuais para cópia de segurança offline.
                  </Typography>

                  <Box>
                    <Button variant="outlined" startIcon={<FileDownloadIcon />} onClick={onExportarBackup}>
                      Exportar Backup JSON
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            </Grid>

            <Grid size={{ xs: 12, md: 6 }}>
              <Card
                variant="outlined"
                sx={{
                  height: '100%',
                  borderRadius: 3,
                  borderColor: alpha(theme.palette.warning.main, 0.45),
                }}
              >
                <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, height: '100%', p: 2.5 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <Box
                        sx={{
                          width: 40,
                          height: 40,
                          borderRadius: 2,
                          bgcolor: alpha(theme.palette.warning.main, 0.14),
                          color: 'warning.main',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <SyncIcon fontSize="small" />
                      </Box>
                      <Box>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                          Recalcular Comissões
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Reprocessamento global em nuvem
                        </Typography>
                      </Box>
                    </Box>
                    <Chip label="Ação em lote" size="small" color="warning" variant="outlined" sx={{ fontWeight: 700 }} />
                  </Box>

                  <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                    Recalcula os totais e projeções mensais de todas as vendas cadastradas e sincroniza as alterações com o Supabase.
                  </Typography>

                  <Box>
                    <Button variant="outlined" color="warning" startIcon={<SyncIcon />} onClick={onAbrirConfirmRecalcular}>
                      Recalcular Tudo
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </Box>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* Navegação Horizontal Responsiva (< lg) */}
      <Paper
        variant="outlined"
        sx={{
          display: { xs: 'block', lg: 'none' },
          borderRadius: 2.5,
          bgcolor: 'background.paper',
          overflow: 'hidden',
        }}
      >
        <Tabs
          value={abaEfetiva}
          onChange={(_, val) => onChangeSubAba(val as SubAbaConfiguracoes)}
          variant="scrollable"
          scrollButtons="auto"
        >
          {itensVisiveis.map((item) => (
            <Tab
              key={item.id}
              value={item.id}
              icon={item.icon as React.ReactElement}
              iconPosition="start"
              label={
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <span>{item.label}</span>
                  {item.badge != null && (
                    <Chip
                      label={item.badge}
                      size="small"
                      sx={{ height: 18, fontSize: '0.68rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                    />
                  )}
                </Box>
              }
            />
          ))}
        </Tabs>
      </Paper>

      {/* Layout Master-Detail Desktop (lg+) + Conteúdo */}
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 3 }}>
        {/* Menu Lateral Interno de Configurações (lg+) */}
        <Paper
          variant="outlined"
          sx={{
            display: { xs: 'none', lg: 'flex' },
            flexDirection: 'column',
            width: 272,
            flexShrink: 0,
            borderRadius: 3,
            bgcolor: 'background.paper',
            position: 'sticky',
            top: 84,
            overflow: 'hidden',
          }}
        >
          <Box sx={{ p: 2, borderBottom: `1px solid ${theme.palette.divider}` }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 800, fontFamily: 'Outfit, sans-serif', lineHeight: 1.2 }}>
              Configurações
            </Typography>
            <Chip
              label={empresaAtual?.nome || (isSuperMaster ? 'Plataforma SaaS' : 'Acesso Global')}
              size="small"
              variant="outlined"
              sx={{ mt: 1, height: 22, fontSize: '0.72rem', fontWeight: 600 }}
            />
          </Box>

          <Box sx={{ py: 1 }}>
            {GRUPOS_CONFIG.map((grupo, idx) => {
              const itensGrupo = itensVisiveis.filter((i) => i.grupo === grupo.id);
              if (itensGrupo.length === 0) return null;

              return (
                <List
                  key={grupo.id}
                  dense
                  disablePadding
                  subheader={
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
                        lineHeight: '26px',
                        px: 2,
                        mt: idx > 0 ? 1 : 0.25,
                      }}
                    >
                      {grupo.label}
                    </ListSubheader>
                  }
                >
                  {itensGrupo.map((item) => {
                    const selected = abaEfetiva === item.id;
                    return (
                      <ListItemButton
                        key={item.id}
                        selected={selected}
                        onClick={() => onChangeSubAba(item.id)}
                        sx={{
                          mx: 1,
                          my: 0.25,
                          borderRadius: 9999,
                          px: 1.75,
                          py: 0.9,
                          position: 'relative',
                          color: selected ? surface.navActiveColor : 'text.primary',
                          bgcolor: selected ? surface.navActiveBg : 'transparent',
                          '&:hover': {
                            bgcolor: selected ? surface.navActiveBg : surface.navHoverBg,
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
                            minWidth: 32,
                            color: selected ? 'inherit' : 'text.secondary',
                          }}
                        >
                          {item.icon}
                        </ListItemIcon>
                        <ListItemText
                          primary={item.label}
                          secondary={item.subtitulo}
                          slotProps={{
                            primary: {
                              noWrap: true,
                              sx: {
                                fontSize: '0.84rem',
                                fontWeight: selected ? 700 : 600,
                                lineHeight: 1.25,
                              },
                            },
                            secondary: {
                              noWrap: true,
                              sx: {
                                fontSize: '0.7rem',
                                color: 'text.secondary',
                              },
                            },
                          }}
                        />
                        {item.badge != null && (
                          <Chip
                            label={item.badge}
                            size="small"
                            color={selected ? 'primary' : 'default'}
                            variant={selected ? 'filled' : 'outlined'}
                            sx={{
                              height: 20,
                              minWidth: 24,
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              fontVariantNumeric: 'tabular-nums',
                              '& .MuiChip-label': { px: 0.75 },
                            }}
                          />
                        )}
                      </ListItemButton>
                    );
                  })}
                </List>
              );
            })}
          </Box>

          <Divider />

          <Box sx={{ px: 2, py: 1.5, bgcolor: alpha(theme.palette.text.primary, 0.02) }}>
            <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', color: 'text.secondary' }}>
              {formatarLabelRole(usuarioLogado?.role)}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
              v{APP_VERSION.version} · Build {APP_VERSION.buildNumber}
            </Typography>
          </Box>
        </Paper>

        {/* Área de Conteúdo Principal */}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {abaEfetiva === 'sistema' ? (
            renderPainelSistema()
          ) : (
            <Paper
              variant="outlined"
              sx={{
                p: { xs: 2, md: 3 },
                borderRadius: 3,
                bgcolor: 'background.paper',
              }}
            >
              {abaEfetiva === 'regras' && renderRegras()}
              {abaEfetiva === 'regras_filha' && renderRegrasFilha()}
              {abaEfetiva === 'administradoras' && renderAdministradoras()}
              {abaEfetiva === 'acessos' && renderAcessos()}
              {abaEfetiva === 'empresas' && renderEmpresas()}
            </Paper>
          )}
        </Box>
      </Box>
    </Box>
  );
};
