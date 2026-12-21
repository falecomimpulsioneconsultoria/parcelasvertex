import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  FormHelperText,
  Grid,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ApiIcon from '@mui/icons-material/Api';
import BusinessIcon from '@mui/icons-material/Business';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import EditIcon from '@mui/icons-material/Edit';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlined';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import SaveIcon from '@mui/icons-material/Save';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';

import type {
  TenantApiAuthTipo,
  TenantApiCategoria,
  TenantApiIntegracao,
} from '../types';
import {
  excluirIntegracaoApiTenant,
  obterIntegracoesApiTenant,
  salvarIntegracaoApiTenant,
  testarIntegracaoApiTenant,
} from '../services/tenantApiService';

export interface TenantApiIntegracoesCardProps {
  empresaId: string;
  empresaNome?: string;
  onFeedback?: (msg: string, severity?: 'success' | 'info' | 'warning' | 'error') => void;
}

const CATEGORIAS_API: Array<{ value: TenantApiCategoria; label: string }> = [
  { value: 'webhook', label: 'Webhook' },
  { value: 'erp', label: 'ERP' },
  { value: 'crm', label: 'CRM' },
  { value: 'administradora', label: 'Administradora' },
  { value: 'automacao', label: 'Automação' },
  { value: 'outro', label: 'Outro' },
];

const METODOS_HTTP: Array<TenantApiIntegracao['metodo']> = ['POST', 'GET', 'PUT', 'PATCH'];

const AUTH_TIPOS: Array<{ value: TenantApiAuthTipo; label: string }> = [
  { value: 'none', label: 'Sem autenticação' },
  { value: 'bearer', label: 'Bearer Token' },
  { value: 'api_key', label: 'API Key (Header customizado)' },
  { value: 'basic', label: 'Basic Auth' },
];

const EVENTOS_DISPONIVEIS = [
  'venda.criada',
  'venda.atualizada',
  'parcela.paga',
  'parcela.vencida',
  'lead.criado',
  'oportunidade.ganha',
  'cliente.criado',
];

const LABEL_CATEGORIA: Record<TenantApiCategoria, string> = {
  webhook: 'Webhook',
  erp: 'ERP',
  crm: 'CRM',
  administradora: 'Administradora',
  automacao: 'Automação',
  outro: 'Outro',
};

const COLOR_METODO: Record<TenantApiIntegracao['metodo'], 'primary' | 'success' | 'warning' | 'info'> = {
  POST: 'primary',
  GET: 'success',
  PUT: 'warning',
  PATCH: 'info',
};

function formatarDataCurta(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const TenantApiIntegracoesCard: React.FC<TenantApiIntegracoesCardProps> = ({
  empresaId,
  empresaNome,
  onFeedback,
}) => {
  const theme = useTheme();
  const empresaAlvo = empresaId || 'emp_vertex';

  const [integracoes, setIntegracoes] = useState<TenantApiIntegracao[]>([]);
  const [usandoLocal, setUsandoLocal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [testandoId, setTestandoId] = useState<string | null>(null);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<TenantApiIntegracao | null>(null);

  // Dialog Novo/Editar Vínculo
  const [openDialog, setOpenDialog] = useState(false);
  const [editItem, setEditItem] = useState<TenantApiIntegracao | null>(null);
  const [nome, setNome] = useState('');
  const [categoria, setCategoria] = useState<TenantApiCategoria>('webhook');
  const [metodo, setMetodo] = useState<TenantApiIntegracao['metodo']>('POST');
  const [baseUrl, setBaseUrl] = useState('');
  const [authTipo, setAuthTipo] = useState<TenantApiAuthTipo>('bearer');
  const [authHeader, setAuthHeader] = useState('X-API-Key');
  const [authToken, setAuthToken] = useState('');
  const [mostrarToken, setMostrarToken] = useState(false);
  const [eventos, setEventos] = useState<string[]>([]);
  const [ativo, setAtivo] = useState(true);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const carregar = useCallback(async () => {
    setLoading(true);
    setErroLista(null);
    try {
      const res = await obterIntegracoesApiTenant(empresaAlvo);
      setIntegracoes(res.integracoes);
      setUsandoLocal(res.usandoLocal);
    } catch {
      setErroLista('Não foi possível carregar as integrações de API desta empresa.');
    } finally {
      setLoading(false);
    }
  }, [empresaAlvo]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const qtdAtivos = useMemo(
    () => integracoes.filter((item) => item.ativo).length,
    [integracoes]
  );

  const resetForm = () => {
    setEditItem(null);
    setNome('');
    setCategoria('webhook');
    setMetodo('POST');
    setBaseUrl('');
    setAuthTipo('bearer');
    setAuthHeader('X-API-Key');
    setAuthToken('');
    setMostrarToken(false);
    setEventos([]);
    setAtivo(true);
    setFormErrors({});
  };

  const handleOpenNovo = () => {
    resetForm();
    setOpenDialog(true);
  };

  const handleOpenEditar = (item: TenantApiIntegracao) => {
    setEditItem(item);
    setNome(item.nome);
    setCategoria(item.categoria);
    setMetodo(item.metodo);
    setBaseUrl(item.baseUrl);
    setAuthTipo(item.authTipo);
    setAuthHeader(item.authHeader || 'X-API-Key');
    setAuthToken(item.authToken || '');
    setMostrarToken(false);
    setEventos(Array.isArray(item.eventos) ? item.eventos : []);
    setAtivo(item.ativo);
    setFormErrors({});
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    resetForm();
  };

  const handleToggleEvento = (ev: string) => {
    setEventos((prev) =>
      prev.includes(ev) ? prev.filter((item) => item !== ev) : [...prev, ev]
    );
  };

  const validarForm = (): boolean => {
    const errs: Record<string, string> = {};
    if (!nome.trim() || nome.trim().length < 2) {
      errs.nome = 'Informe o nome da integração (mínimo 2 caracteres).';
    }
    const urlTrim = baseUrl.trim();
    if (!urlTrim) {
      errs.baseUrl = 'Informe a URL do endpoint.';
    } else {
      try {
        const parsed = new URL(urlTrim);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          errs.baseUrl = 'A URL deve iniciar com http:// ou https://.';
        }
      } catch {
        errs.baseUrl = 'URL inválida. Verifique o endereço informado.';
      }
    }
    if (authTipo === 'api_key' && !authHeader.trim()) {
      errs.authHeader = 'Informe o nome do header para a API Key.';
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSalvar = async () => {
    if (!validarForm()) return;
    setSalvando(true);
    try {
      const agora = new Date().toISOString();
      const registro: TenantApiIntegracao = {
        id: editItem?.id || `api_${empresaAlvo}_${Date.now()}`,
        empresaId: empresaAlvo,
        nome: nome.trim(),
        categoria,
        baseUrl: baseUrl.trim(),
        metodo,
        authTipo,
        authHeader:
          authTipo === 'api_key'
            ? authHeader.trim() || 'X-API-Key'
            : authTipo === 'none'
              ? undefined
              : 'Authorization',
        authToken: authTipo === 'none' ? undefined : authToken.trim() || undefined,
        eventos,
        ativo,
        ultimoTesteEm: editItem?.ultimoTesteEm,
        ultimoTesteOk: editItem?.ultimoTesteOk,
        ultimoTesteStatus: editItem?.ultimoTesteStatus,
        ultimoTesteMsg: editItem?.ultimoTesteMsg,
        createdAt: editItem?.createdAt || agora,
        updatedAt: agora,
      };

      await salvarIntegracaoApiTenant(registro);
      await carregar();
      onFeedback?.(
        editItem
          ? `Vínculo "${registro.nome}" atualizado com sucesso.`
          : `Vínculo "${registro.nome}" criado com sucesso.`,
        'success'
      );
      handleCloseDialog();
    } catch (err: any) {
      const msg = err?.message || 'Erro ao salvar vínculo de API.';
      setFormErrors({ geral: msg });
      onFeedback?.(msg, 'error');
    } finally {
      setSalvando(false);
    }
  };

  const handleToggleAtivo = async (item: TenantApiIntegracao) => {
    const atualizado: TenantApiIntegracao = {
      ...item,
      ativo: !item.ativo,
      updatedAt: new Date().toISOString(),
    };
    setIntegracoes((prev) => prev.map((x) => (x.id === item.id ? atualizado : x)));
    try {
      await salvarIntegracaoApiTenant(atualizado);
      onFeedback?.(
        `Integração "${item.nome}" ${atualizado.ativo ? 'ativada' : 'desativada'}.`,
        'info'
      );
    } catch {
      await carregar();
      onFeedback?.('Não foi possível alterar o status da integração.', 'error');
    }
  };

  const handleTestar = async (item: TenantApiIntegracao) => {
    setTestandoId(item.id);
    try {
      const res = await testarIntegracaoApiTenant(item);
      const atualizado: TenantApiIntegracao = {
        ...item,
        ultimoTesteEm: new Date().toISOString(),
        ultimoTesteOk: res.ok,
        ultimoTesteStatus: res.status,
        ultimoTesteMsg: res.mensagem,
        updatedAt: new Date().toISOString(),
      };
      await salvarIntegracaoApiTenant(atualizado);
      setIntegracoes((prev) => prev.map((x) => (x.id === item.id ? atualizado : x)));
      onFeedback?.(
        `${item.nome}: ${res.mensagem}`,
        res.ok ? 'success' : 'warning'
      );
    } catch {
      onFeedback?.(`Erro inesperado ao testar "${item.nome}".`, 'error');
    } finally {
      setTestandoId(null);
    }
  };

  const handleConfirmarExcluir = async () => {
    if (!confirmDeleteItem) return;
    const alvo = confirmDeleteItem;
    setConfirmDeleteItem(null);
    try {
      await excluirIntegracaoApiTenant(alvo.id, empresaAlvo);
      setIntegracoes((prev) => prev.filter((x) => x.id !== alvo.id));
      onFeedback?.(`Vínculo "${alvo.nome}" excluído.`, 'info');
    } catch {
      onFeedback?.('Erro ao excluir vínculo de API.', 'error');
    }
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardContent sx={{ p: { xs: 2, md: 2.5 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {/* Cabeçalho */}
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: 1.5,
          }}
        >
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
              <ApiIcon fontSize="small" />
            </Box>
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                  APIs & Webhooks Externos do Tenant
                </Typography>
                <Chip
                  size="small"
                  icon={<BusinessIcon sx={{ fontSize: '14px !important' }} />}
                  label={empresaNome || empresaAlvo}
                  color="primary"
                  variant="outlined"
                  sx={{ height: 22, fontSize: '0.72rem', fontWeight: 700 }}
                />
                <Chip
                  size="small"
                  color={qtdAtivos > 0 ? 'success' : 'default'}
                  variant="outlined"
                  label={`${qtdAtivos} ativo(s)`}
                  sx={{ height: 22, fontSize: '0.72rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                />
              </Box>
              <Typography variant="caption" color="text.secondary">
                Gerencie webhooks, ERPs, CRMs e endpoints exclusivos desta empresa com isolamento completo por tenant.
              </Typography>
            </Box>
          </Box>

          <Button
            variant="contained"
            size="small"
            startIcon={<AddIcon />}
            onClick={handleOpenNovo}
            sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700 }}
          >
            Novo Vínculo de API
          </Button>
        </Box>

        {erroLista && (
          <Alert severity="error" onClose={() => setErroLista(null)} sx={{ borderRadius: 2 }}>
            {erroLista}
          </Alert>
        )}

        {usandoLocal && (
          <Alert severity="info" variant="outlined" sx={{ borderRadius: 2, py: 0.5 }}>
            Sincronizando vínculos em armazenamento local deste navegador (aplique a migration SaaS multi-tenant para persistência em nuvem).
          </Alert>
        )}

        <Divider />

        {/* Lista de vínculos */}
        {loading && integracoes.length === 0 ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={26} />
          </Box>
        ) : integracoes.length === 0 ? (
          <Paper
            variant="outlined"
            sx={{
              p: 3,
              textAlign: 'center',
              borderStyle: 'dashed',
              borderRadius: 2.5,
              bgcolor: alpha(theme.palette.text.primary, 0.015),
            }}
          >
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              Nenhum vínculo de API ou webhook externo cadastrado para <strong>{empresaNome || empresaAlvo}</strong>.
            </Typography>
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={handleOpenNovo}
              sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 2 }}
            >
              Cadastrar Primeiro Vínculo
            </Button>
          </Paper>
        ) : (
          <Stack spacing={1.5}>
            {integracoes.map((item) => {
              const testandoEste = testandoId === item.id;
              return (
                <Paper
                  key={item.id}
                  variant="outlined"
                  sx={{
                    p: 2,
                    borderRadius: 2.5,
                    bgcolor: item.ativo
                      ? 'background.paper'
                      : alpha(theme.palette.text.primary, 0.02),
                    opacity: item.ativo ? 1 : 0.78,
                  }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                      gap: 1.5,
                    }}
                  >
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          {item.nome}
                        </Typography>
                        <Chip
                          size="small"
                          label={LABEL_CATEGORIA[item.categoria] || item.categoria}
                          variant="outlined"
                          sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700 }}
                        />
                        <Chip
                          size="small"
                          label={item.metodo}
                          color={COLOR_METODO[item.metodo]}
                          sx={{ height: 20, fontSize: '0.68rem', fontWeight: 800 }}
                        />
                        {item.ultimoTesteEm && (
                          <Tooltip title={item.ultimoTesteMsg || ''}>
                            <Chip
                              size="small"
                              icon={
                                item.ultimoTesteOk ? (
                                  <CheckCircleOutlineIcon sx={{ fontSize: '14px !important' }} />
                                ) : (
                                  <ErrorOutlineIcon sx={{ fontSize: '14px !important' }} />
                                )
                              }
                              color={item.ultimoTesteOk ? 'success' : 'error'}
                              variant="outlined"
                              label={`${item.ultimoTesteOk ? 'OK' : 'Erro'} · ${formatarDataCurta(item.ultimoTesteEm)}`}
                              sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700 }}
                            />
                          </Tooltip>
                        )}
                      </Box>

                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          display: 'block',
                          mt: 0.5,
                          fontFamily: 'monospace',
                          wordBreak: 'break-all',
                        }}
                      >
                        {item.baseUrl}
                      </Typography>

                      {item.eventos && item.eventos.length > 0 && (
                        <Stack direction="row" spacing={0.5} useFlexGap sx={{ mt: 1, flexWrap: 'wrap' }}>
                          {item.eventos.map((ev) => (
                            <Chip
                              key={ev}
                              label={ev}
                              size="small"
                              variant="outlined"
                              sx={{
                                height: 20,
                                fontSize: '0.68rem',
                                fontFamily: 'monospace',
                                borderRadius: 1.5,
                              }}
                            />
                          ))}
                        </Stack>
                      )}
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <FormControlLabel
                        control={
                          <Switch
                            size="small"
                            color="success"
                            checked={item.ativo}
                            onChange={() => handleToggleAtivo(item)}
                          />
                        }
                        label={
                          <Typography variant="caption" sx={{ fontWeight: 600 }}>
                            {item.ativo ? 'Ativo' : 'Inativo'}
                          </Typography>
                        }
                        sx={{ mr: 0.5 }}
                      />

                      <Button
                        size="small"
                        variant="outlined"
                        color="primary"
                        disabled={testandoEste}
                        startIcon={
                          testandoEste ? (
                            <CircularProgress size={14} color="inherit" />
                          ) : (
                            <PlayArrowIcon fontSize="small" />
                          )
                        }
                        onClick={() => handleTestar(item)}
                        sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 2 }}
                      >
                        {testandoEste ? 'Testando...' : 'Testar'}
                      </Button>

                      <Tooltip title="Editar vínculo">
                        <IconButton size="small" onClick={() => handleOpenEditar(item)}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>

                      <Tooltip title="Excluir vínculo">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => setConfirmDeleteItem(item)}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </Box>
                </Paper>
              );
            })}
          </Stack>
        )}
      </CardContent>

      {/* Dialog Novo / Editar Vínculo */}
      <Dialog
        open={openDialog}
        onClose={handleCloseDialog}
        fullWidth
        maxWidth="sm"
        slotProps={{
          paper: {
            sx: { borderRadius: 3, backgroundImage: 'none', p: 0.5 },
          },
        }}
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <ApiIcon color="primary" />
            <Typography variant="h6" sx={{ fontWeight: 700, fontFamily: 'Outfit, sans-serif' }}>
              {editItem ? 'Editar Vínculo de API' : 'Novo Vínculo de API'}
            </Typography>
          </Box>
          <IconButton size="small" onClick={handleCloseDialog}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          <Grid container spacing={2} sx={{ pt: 0.5 }}>
            {formErrors.geral && (
              <Grid size={{ xs: 12 }}>
                <Alert severity="error">{formErrors.geral}</Alert>
              </Grid>
            )}

            <Grid size={{ xs: 12, sm: 7 }}>
              <TextField
                fullWidth
                size="small"
                label="Nome do Vínculo *"
                placeholder="Ex: Webhook n8n Vendas, ERP Omie..."
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                error={!!formErrors.nome}
                helperText={formErrors.nome}
                autoFocus
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 5 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Categoria</InputLabel>
                <Select
                  label="Categoria"
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value as TenantApiCategoria)}
                >
                  {CATEGORIAS_API.map((cat) => (
                    <MenuItem key={cat.value} value={cat.value}>
                      {cat.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 3 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Método</InputLabel>
                <Select
                  label="Método"
                  value={metodo}
                  onChange={(e) => setMetodo(e.target.value as TenantApiIntegracao['metodo'])}
                >
                  {METODOS_HTTP.map((m) => (
                    <MenuItem key={m} value={m}>
                      {m}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 9 }}>
              <TextField
                fullWidth
                size="small"
                label="URL do Endpoint *"
                placeholder="https://api.empresa.com/webhook/eventos"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                error={!!formErrors.baseUrl}
                helperText={formErrors.baseUrl}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: authTipo === 'api_key' ? 6 : 12 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Tipo de Autenticação</InputLabel>
                <Select
                  label="Tipo de Autenticação"
                  value={authTipo}
                  onChange={(e) => setAuthTipo(e.target.value as TenantApiAuthTipo)}
                >
                  {AUTH_TIPOS.map((t) => (
                    <MenuItem key={t.value} value={t.value}>
                      {t.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            {authTipo === 'api_key' && (
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Nome do Header"
                  placeholder="X-API-Key"
                  value={authHeader}
                  onChange={(e) => setAuthHeader(e.target.value)}
                  error={!!formErrors.authHeader}
                  helperText={formErrors.authHeader}
                />
              </Grid>
            )}

            {authTipo !== 'none' && (
              <Grid size={{ xs: 12 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Token / Chave"
                  type={mostrarToken ? 'text' : 'password'}
                  placeholder={
                    authTipo === 'basic'
                      ? 'Credencial Basic (base64 ou usuário:senha)'
                      : 'Cole o token ou API key'
                  }
                  value={authToken}
                  onChange={(e) => setAuthToken(e.target.value)}
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            size="small"
                            edge="end"
                            onClick={() => setMostrarToken((v) => !v)}
                            aria-label={mostrarToken ? 'Ocultar token' : 'Mostrar token'}
                          >
                            {mostrarToken ? (
                              <VisibilityOffIcon fontSize="small" />
                            ) : (
                              <VisibilityIcon fontSize="small" />
                            )}
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              </Grid>
            )}

            <Grid size={{ xs: 12 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 1 }}>
                EVENTOS ASSINADOS
              </Typography>
              <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
                {EVENTOS_DISPONIVEIS.map((ev) => {
                  const selecionado = eventos.includes(ev);
                  return (
                    <Chip
                      key={ev}
                      label={ev}
                      size="small"
                      clickable
                      color={selecionado ? 'primary' : 'default'}
                      variant={selecionado ? 'filled' : 'outlined'}
                      onClick={() => handleToggleEvento(ev)}
                      sx={{ fontFamily: 'monospace', fontSize: '0.73rem', borderRadius: 1.5 }}
                    />
                  );
                })}
              </Stack>
              <FormHelperText>
                Selecione os eventos do sistema que disparam ou consomem este vínculo.
              </FormHelperText>
            </Grid>

            <Grid size={{ xs: 12 }}>
              <FormControlLabel
                control={
                  <Switch
                    checked={ativo}
                    onChange={(e) => setAtivo(e.target.checked)}
                    color="success"
                  />
                }
                label={
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Vínculo Ativo
                  </Typography>
                }
              />
            </Grid>
          </Grid>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={handleCloseDialog} sx={{ textTransform: 'none', fontWeight: 600 }}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            disabled={salvando}
            startIcon={salvando ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
            onClick={handleSalvar}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
          >
            {salvando ? 'Salvando...' : 'Salvar Vínculo'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dialog Confirmação Exclusão */}
      <Dialog
        open={!!confirmDeleteItem}
        onClose={() => setConfirmDeleteItem(null)}
        maxWidth="xs"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: 3, p: 0.5 } } }}
      >
        <DialogTitle sx={{ fontWeight: 700 }}>Excluir Vínculo de API</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Deseja realmente remover o vínculo <strong>{confirmDeleteItem?.nome}</strong>?
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmDeleteItem(null)} sx={{ textTransform: 'none', fontWeight: 600 }}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleConfirmarExcluir}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
          >
            Excluir
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
};
