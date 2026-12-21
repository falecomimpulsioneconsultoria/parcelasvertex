import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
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
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AutoModeIcon from '@mui/icons-material/AutoMode';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlined';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import KeyIcon from '@mui/icons-material/Key';
import SaveIcon from '@mui/icons-material/Save';
import ScheduleIcon from '@mui/icons-material/Schedule';
import SendIcon from '@mui/icons-material/Send';
import TouchAppIcon from '@mui/icons-material/TouchApp';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import WebhookIcon from '@mui/icons-material/Webhook';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';

import type {
  CrmEtapaFunil,
  CrmGatilhoRegua,
  CrmIntegracaoAtendeCon,
  CrmModoEnvioAutomacao,
  CrmRegraAutomacao,
} from '../types';
import {
  REGRAS_FUNIL_PADRAO,
  construirConfigAtendeConPadrao,
  dispararMensagemAtendeCon,
} from '../services/crmService';

export interface AtendeConConfigCardProps {
  empresaId: string;
  integracaoAtendeCon?: CrmIntegracaoAtendeCon | null;
  onSalvarIntegracaoAtendeCon: (config: CrmIntegracaoAtendeCon) => void;
  regrasRegua?: CrmRegraAutomacao[];
  etapasFunil?: CrmEtapaFunil[];
  onSalvarRegraRegua?: (regra: CrmRegraAutomacao) => void;
  onExcluirRegraRegua?: (id: string) => void;
}

const VARIAVEIS_FUNIL = [
  '{cliente}',
  '{vendedor}',
  '{etapa}',
  '{segmento}',
  '{credito}',
  '{data_reuniao}',
  '{hora_reuniao}',
  '{link_meet}',
];

const VARIAVEIS_POS_VENDA = [
  '{cliente}',
  '{vendedor}',
  '{pac}',
  '{administradora}',
  '{valor_parcela}',
  '{vencimento}',
];

const LABELS_GATILHO: Record<CrmGatilhoRegua, string> = {
  etapa_entrou: 'Entrou na fase do funil',
  etapa_parado_dias: 'Parado há X dias na fase',
  agendamento_lembrete: 'Lembrete pré-reunião',
  agendamento_nao_compareceu: 'Resgate após não-comparecimento',
  parcela_vencer_3d: 'Parcela a vencer (D-3)',
  parcela_vencida_1d: 'Atraso inicial (D+1 a D+6)',
  parcela_vencida_7d: 'Atraso crítico (D+7+)',
  status_vai_atrasar: 'Pós-venda: Vai Atrasar',
  status_vai_cancelar: 'Pós-venda: Vai Cancelar',
};

const GATILHOS_FUNIL: CrmGatilhoRegua[] = [
  'etapa_entrou',
  'etapa_parado_dias',
  'agendamento_lembrete',
  'agendamento_nao_compareceu',
];

const isRegraDeFunil = (regra: CrmRegraAutomacao): boolean =>
  regra.escopo === 'funil' ||
  regra.gatilho === 'etapa_entrou' ||
  regra.gatilho === 'etapa_parado_dias' ||
  regra.gatilho === 'agendamento_lembrete' ||
  regra.gatilho === 'agendamento_nao_compareceu';

const usaFaseEDelay = (gatilho: CrmGatilhoRegua): boolean =>
  gatilho === 'etapa_entrou' || gatilho === 'etapa_parado_dias';

const gerarSegredoAleatorio = (): string => {
  const bytes = new Uint8Array(18);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `atendecon_wh_${hex}`;
};

const formatarDataHoraCurta = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

interface RegraItemEditorProps {
  regra: CrmRegraAutomacao;
  etapasAbertas: CrmEtapaFunil[];
  modoPadraoGlobal: CrmModoEnvioAutomacao;
  onSalvar: (regra: CrmRegraAutomacao) => void;
  onSolicitarExclusao?: (regra: CrmRegraAutomacao) => void;
}

const RegraItemEditor: React.FC<RegraItemEditorProps> = ({
  regra,
  etapasAbertas,
  modoPadraoGlobal,
  onSalvar,
  onSolicitarExclusao,
}) => {
  const theme = useTheme();
  const ehFunil = isRegraDeFunil(regra);
  const mostraEtapaEDelay = usaFaseEDelay(regra.gatilho);
  const ehLembreteAgendamento = regra.gatilho === 'agendamento_lembrete';
  const variaveis = ehFunil ? VARIAVEIS_FUNIL : VARIAVEIS_POS_VENDA;

  const [expandido, setExpandido] = useState(false);
  const [nome, setNome] = useState(regra.nome);
  const [etapaId, setEtapaId] = useState(regra.etapaId || '');
  const [delayDias, setDelayDias] = useState<number>(
    regra.delayDias ?? (regra.gatilho === 'etapa_parado_dias' ? 2 : 0)
  );
  const [antecedenciaHoras, setAntecedenciaHoras] = useState<number>(
    Math.max(1, Number(regra.antecedenciaHoras ?? 24))
  );
  const [template, setTemplate] = useState(regra.templateMensagem);
  const [salvoFeedback, setSalvoFeedback] = useState(false);
  const templateInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setNome(regra.nome);
    setEtapaId(regra.etapaId || '');
    setDelayDias(regra.delayDias ?? (regra.gatilho === 'etapa_parado_dias' ? 2 : 0));
    setAntecedenciaHoras(Math.max(1, Number(regra.antecedenciaHoras ?? 24)));
    setTemplate(regra.templateMensagem);
  }, [regra]);

  const modoEfetivo: CrmModoEnvioAutomacao = regra.modoEnvio || modoPadraoGlobal;

  const isDirty =
    nome.trim() !== regra.nome ||
    (etapaId || '') !== (regra.etapaId || '') ||
    Number(delayDias) !== Number(regra.delayDias ?? (regra.gatilho === 'etapa_parado_dias' ? 2 : 0)) ||
    (ehLembreteAgendamento && Number(antecedenciaHoras) !== Number(regra.antecedenciaHoras ?? 24)) ||
    template !== regra.templateMensagem;

  const etapaAtualNome = useMemo(() => {
    if (!etapaId) return 'Qualquer etapa aberta';
    return etapasAbertas.find((e) => e.id === etapaId)?.nome || 'Etapa vinculada';
  }, [etapaId, etapasAbertas]);

  const handleToggleAtivo = (checked: boolean) => {
    onSalvar({
      ...regra,
      ativo: checked,
    });
  };

  const handleChangeModo = (novoModo: CrmModoEnvioAutomacao) => {
    onSalvar({
      ...regra,
      modoEnvio: novoModo,
    });
  };

  const handleInserirVariavel = (token: string) => {
    const input = templateInputRef.current;
    if (input && typeof input.selectionStart === 'number' && typeof input.selectionEnd === 'number') {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const atualizado = `${template.slice(0, start)}${token}${template.slice(end)}`;
      setTemplate(atualizado);
      requestAnimationFrame(() => {
        input.focus();
        const pos = start + token.length;
        input.setSelectionRange(pos, pos);
      });
    } else {
      setTemplate((prev) => `${prev}${prev.endsWith(' ') || prev.length === 0 ? '' : ' '}${token}`);
    }
  };

  const handleSalvarDetalhes = () => {
    onSalvar({
      ...regra,
      nome: nome.trim() || regra.nome,
      etapaId: mostraEtapaEDelay ? etapaId || undefined : regra.etapaId,
      delayDias: mostraEtapaEDelay ? Math.max(0, Number(delayDias) || 0) : regra.delayDias,
      antecedenciaHoras: ehLembreteAgendamento
        ? Math.max(1, Number(antecedenciaHoras) || 24)
        : regra.antecedenciaHoras,
      templateMensagem: template.trim() || regra.templateMensagem,
      modoEnvio: modoEfetivo,
    });
    setSalvoFeedback(true);
    setTimeout(() => setSalvoFeedback(false), 2200);
  };

  return (
    <Paper
      variant="outlined"
      sx={{
        borderRadius: '8px',
        p: 2,
        bgcolor: regra.ativo
          ? 'background.paper'
          : alpha(theme.palette.text.primary, 0.02),
        borderColor: regra.ativo ? theme.palette.divider : alpha(theme.palette.divider, 0.7),
        transition: 'border-color 0.15s ease',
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
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 220, flex: 1, opacity: regra.ativo ? 1 : 0.68 }}>
          <Tooltip title={regra.ativo ? 'Clique para inativar esta regra' : 'Clique para ativar esta regra'}>
            <Switch
              size="small"
              color="success"
              checked={regra.ativo}
              onChange={(e) => handleToggleAtivo(e.target.checked)}
              slotProps={{ input: { 'aria-label': `${regra.ativo ? 'Inativar' : 'Ativar'} regra ${regra.nome}` } }}
            />
          </Tooltip>
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
              <Typography
                variant="subtitle2"
                sx={{
                  fontWeight: 700,
                  lineHeight: 1.25,
                  color: regra.ativo ? 'text.primary' : 'text.secondary',
                  textDecoration: regra.ativo ? 'none' : 'line-through',
                }}
              >
                {regra.nome}
              </Typography>
              {!regra.ativo && (
                <Chip
                  size="small"
                  label="Inativa"
                  sx={{
                    height: 18,
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    borderRadius: '6px',
                    bgcolor: alpha(theme.palette.text.secondary, 0.14),
                    color: 'text.secondary',
                  }}
                />
              )}
            </Box>
            <Stack direction="row" spacing={0.75} useFlexGap sx={{ mt: 0.5, flexWrap: 'wrap' }}>
              <Chip
                size="small"
                variant="outlined"
                label={LABELS_GATILHO[regra.gatilho] || regra.gatilho}
                sx={{ height: 20, fontSize: '0.7rem', borderRadius: '6px' }}
              />
              {mostraEtapaEDelay && (
                <Chip
                  size="small"
                  color="primary"
                  variant="outlined"
                  label={`Fase: ${etapaAtualNome}`}
                  sx={{ height: 20, fontSize: '0.7rem', borderRadius: '6px' }}
                />
              )}
              {mostraEtapaEDelay && Number(delayDias) > 0 && (
                <Chip
                  size="small"
                  color="warning"
                  variant="outlined"
                  label={`${delayDias} dia(s)`}
                  sx={{ height: 20, fontSize: '0.7rem', borderRadius: '6px' }}
                />
              )}
              {ehLembreteAgendamento && (
                <Chip
                  size="small"
                  color="info"
                  variant="outlined"
                  label={`${Math.max(1, Number(antecedenciaHoras) || 24)}h antes`}
                  sx={{ height: 20, fontSize: '0.7rem', borderRadius: '6px' }}
                />
              )}
            </Stack>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={modoEfetivo}
            onChange={(_, val: CrmModoEnvioAutomacao | null) => {
              if (val) handleChangeModo(val);
            }}
            sx={{
              '& .MuiToggleButton-root': {
                px: 1.25,
                py: 0.4,
                fontSize: '0.72rem',
                fontWeight: 600,
                textTransform: 'none',
                borderRadius: '6px',
              },
            }}
          >
            <ToggleButton value="manual">
              <TouchAppIcon sx={{ fontSize: 14, mr: 0.5 }} />
              Aprovação 1 clique
            </ToggleButton>
            <ToggleButton value="automatico">
              <AutoModeIcon sx={{ fontSize: 14, mr: 0.5 }} />
              100% Automático
            </ToggleButton>
          </ToggleButtonGroup>

          <Button
            size="small"
            variant="outlined"
            color="inherit"
            onClick={() => setExpandido((v) => !v)}
            endIcon={expandido ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
            sx={{
              borderColor: theme.palette.divider,
              color: 'text.secondary',
              minWidth: 96,
              borderRadius: '6px',
            }}
          >
            {expandido ? 'Ocultar' : 'Editar'}
          </Button>

          {onSolicitarExclusao && (
            <Tooltip title="Excluir regra">
              <IconButton
                size="small"
                color="error"
                aria-label={`Excluir regra ${regra.nome}`}
                onClick={() => onSolicitarExclusao(regra)}
                sx={{
                  border: `1px solid ${alpha(theme.palette.error.main, 0.3)}`,
                  borderRadius: '6px',
                  p: 0.65,
                  '&:hover': {
                    bgcolor: alpha(theme.palette.error.main, 0.08),
                  },
                }}
              >
                <DeleteOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      </Box>

      <Collapse in={expandido} unmountOnExit>
        <Divider sx={{ my: 1.75 }} />
        <Grid container spacing={1.75}>
          <Grid size={{ xs: 12, md: mostraEtapaEDelay ? 5 : ehLembreteAgendamento ? 7 : 12 }}>
            <TextField
              size="small"
              fullWidth
              label="Nome da Regra"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
            />
          </Grid>

          {ehLembreteAgendamento && (
            <Grid size={{ xs: 12, md: 5 }}>
              <TextField
                size="small"
                fullWidth
                type="number"
                label="Notificar horas antes do agendamento"
                value={antecedenciaHoras}
                onChange={(e) => setAntecedenciaHoras(Math.max(1, Math.min(168, Number(e.target.value) || 1)))}
                slotProps={{ htmlInput: { min: 1, max: 168 } }}
              />
              <Stack direction="row" spacing={0.5} useFlexGap sx={{ mt: 0.75, flexWrap: 'wrap' }}>
                {[1, 2, 6, 12, 24, 48].map((h) => (
                  <Chip
                    key={h}
                    label={`${h}h`}
                    size="small"
                    clickable
                    color={antecedenciaHoras === h ? 'info' : 'default'}
                    variant={antecedenciaHoras === h ? 'filled' : 'outlined'}
                    onClick={() => setAntecedenciaHoras(h)}
                    sx={{ height: 20, fontSize: '0.68rem', borderRadius: '6px' }}
                  />
                ))}
              </Stack>
            </Grid>
          )}

          {mostraEtapaEDelay && (
            <>
              <Grid size={{ xs: 12, sm: 7, md: 4 }}>
                <FormControl size="small" fullWidth>
                  <InputLabel>Fase do Funil</InputLabel>
                  <Select
                    label="Fase do Funil"
                    value={etapaId}
                    onChange={(e) => setEtapaId(e.target.value)}
                  >
                    <MenuItem value="">
                      <em>Qualquer etapa aberta</em>
                    </MenuItem>
                    {etapasAbertas.map((et) => (
                      <MenuItem key={et.id} value={et.id}>
                        {et.nome}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              <Grid size={{ xs: 12, sm: 5, md: 3 }}>
                <TextField
                  size="small"
                  fullWidth
                  type="number"
                  label={regra.gatilho === 'etapa_parado_dias' ? 'Dias parado' : 'Aguardar (dias)'}
                  value={delayDias}
                  onChange={(e) => setDelayDias(Math.max(0, Number(e.target.value)))}
                  slotProps={{
                    htmlInput: { min: 0, max: 60 },
                  }}
                />
              </Grid>
            </>
          )}

          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              multiline
              minRows={3}
              size="small"
              label="Template da Mensagem WhatsApp"
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              inputRef={templateInputRef}
            />
            <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, mr: 0.25 }}>
                Inserir variável:
              </Typography>
              {variaveis.map((token) => (
                <Chip
                  key={token}
                  label={token}
                  size="small"
                  variant="outlined"
                  clickable
                  onClick={() => handleInserirVariavel(token)}
                  sx={{
                    height: 22,
                    fontSize: '0.7rem',
                    fontFamily: 'monospace',
                    borderRadius: '6px',
                  }}
                />
              ))}
            </Box>
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 1.25 }}>
              {salvoFeedback && (
                <Typography variant="caption" color="success.main" sx={{ fontWeight: 700 }}>
                  Regra salva!
                </Typography>
              )}
              <Button
                size="small"
                variant="contained"
                startIcon={<SaveIcon fontSize="small" />}
                disabled={!isDirty}
                onClick={handleSalvarDetalhes}
                sx={{ borderRadius: '6px' }}
              >
                Salvar Regra
              </Button>
            </Box>
          </Grid>
        </Grid>
      </Collapse>
    </Paper>
  );
};

export const AtendeConConfigCard: React.FC<AtendeConConfigCardProps> = ({
  empresaId,
  integracaoAtendeCon,
  onSalvarIntegracaoAtendeCon,
  regrasRegua = [],
  etapasFunil = [],
  onSalvarRegraRegua,
  onExcluirRegraRegua,
}) => {
  const theme = useTheme();
  const empresaAlvo = empresaId || 'emp_vertex';

  const [form, setForm] = useState<CrmIntegracaoAtendeCon>(() =>
    integracaoAtendeCon ? { ...integracaoAtendeCon } : construirConfigAtendeConPadrao(empresaAlvo)
  );
  const [mostrarToken, setMostrarToken] = useState(false);
  const [telefoneTeste, setTelefoneTeste] = useState('');
  const [testandoEnvio, setTestandoEnvio] = useState(false);
  const [resultadoTeste, setResultadoTeste] = useState<{
    ok: boolean;
    mensagem: string;
  } | null>(null);
  const [salvoConfigMsg, setSalvoConfigMsg] = useState(false);
  const [copiadoCampo, setCopiadoCampo] = useState<'url' | 'secret' | null>(null);

  // Bloco B — Regras
  const [abaRegras, setAbaRegras] = useState<'funil' | 'pos_venda'>('funil');
  const [regraParaExcluir, setRegraParaExcluir] = useState<CrmRegraAutomacao | null>(null);
  const [openNovaRegra, setOpenNovaRegra] = useState(false);
  const [novaNome, setNovaNome] = useState('');
  const [novaGatilho, setNovaGatilho] = useState<CrmGatilhoRegua>('etapa_parado_dias');
  const [novaEtapaId, setNovaEtapaId] = useState('');
  const [novaDelayDias, setNovaDelayDias] = useState<number>(2);
  const [novaAntecedenciaHoras, setNovaAntecedenciaHoras] = useState<number>(24);
  const [novaModoEnvio, setNovaModoEnvio] = useState<CrmModoEnvioAutomacao>('manual');
  const [novaTemplate, setNovaTemplate] = useState(
    'Olá {cliente}! Passando para acompanhar sua simulação de {segmento} ({credito}) na etapa {etapa}. Podemos avançar? — {vendedor}'
  );
  const [erroNovaRegra, setErroNovaRegra] = useState('');
  const novaTemplateRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setForm(integracaoAtendeCon ? { ...integracaoAtendeCon } : construirConfigAtendeConPadrao(empresaAlvo));
  }, [integracaoAtendeCon, empresaAlvo]);

  const webhookInboundUrl = useMemo(() => {
    const base = String(
      import.meta.env.VITE_SUPABASE_URL || 'https://fisnjgoggqvnvkyyyrwo.supabase.co'
    ).replace(/\/+$/, '');
    return `${base}/functions/v1/atendecon-webhook-inbound?empresa_id=${encodeURIComponent(empresaAlvo)}`;
  }, [empresaAlvo]);

  const etapasAbertas = useMemo(() => {
    return etapasFunil
      .filter((e) => e.empresaId === empresaAlvo && e.ativo && e.tipo === 'aberto')
      .sort((a, b) => a.ordem - b.ordem);
  }, [etapasFunil, empresaAlvo]);

  const regrasDaEmpresa = useMemo(() => {
    return regrasRegua.filter((r) => r.empresaId === empresaAlvo);
  }, [regrasRegua, empresaAlvo]);

  const regrasFunil = useMemo(
    () => regrasDaEmpresa.filter((r) => isRegraDeFunil(r)),
    [regrasDaEmpresa]
  );

  const regrasPosVenda = useMemo(
    () => regrasDaEmpresa.filter((r) => !isRegraDeFunil(r)),
    [regrasDaEmpresa]
  );

  const regrasExibidas = abaRegras === 'funil' ? regrasFunil : regrasPosVenda;

  const atualizarCampo = <K extends keyof CrmIntegracaoAtendeCon>(
    campo: K,
    valor: CrmIntegracaoAtendeCon[K]
  ) => {
    setForm((prev) => ({ ...prev, [campo]: valor }));
  };

  const handleSalvarConfig = () => {
    const payload: CrmIntegracaoAtendeCon = {
      ...form,
      empresaId: empresaAlvo,
      baseUrl: (form.baseUrl || '').trim(),
      endpointEnvio: /\/v\d+\/api\/external\/|\/api\/external\//i.test((form.baseUrl || '').trim())
        && (form.endpointEnvio || '').trim() === '/send-message'
        ? ''
        : (form.endpointEnvio ?? '').trim(),
      apiToken: (form.apiToken || '').trim(),
      instanciaSessao: (form.instanciaSessao || '').trim(),
      horarioInicio: form.horarioInicio || '08:00',
      horarioFim: form.horarioFim || '19:00',
      webhookInboundSecret: (form.webhookInboundSecret || '').trim(),
      updatedAt: new Date().toISOString(),
    };
    setForm(payload);
    onSalvarIntegracaoAtendeCon(payload);
    setSalvoConfigMsg(true);
    setTimeout(() => setSalvoConfigMsg(false), 2600);
  };

  const handleTestarEnvio = async () => {
    if (!telefoneTeste.trim()) {
      setResultadoTeste({
        ok: false,
        mensagem: 'Informe um número de WhatsApp com DDD para enviar o teste.',
      });
      return;
    }

    setTestandoEnvio(true);
    setResultadoTeste(null);

    const configParaTeste: CrmIntegracaoAtendeCon = {
      ...form,
      empresaId: empresaAlvo,
      baseUrl: (form.baseUrl || '').trim(),
      endpointEnvio: /\/v\d+\/api\/external\/|\/api\/external\//i.test((form.baseUrl || '').trim())
        && (form.endpointEnvio || '').trim() === '/send-message'
        ? ''
        : (form.endpointEnvio ?? '').trim(),
      apiToken: (form.apiToken || '').trim(),
      instanciaSessao: (form.instanciaSessao || '').trim(),
    };

    const res = await dispararMensagemAtendeCon(configParaTeste, {
      telefone: telefoneTeste.trim(),
      mensagem:
        'Teste de conexão WhatsApp AtendeCon realizado com sucesso pelo CRM de Consórcios.',
      clienteNome: 'Teste Conexão AtendeCon',
      metadata: {
        tipo: 'teste_conexao',
        empresaId: empresaAlvo,
      },
    });

    const agora = new Date().toISOString();
    const configAtualizada: CrmIntegracaoAtendeCon = {
      ...configParaTeste,
      ultimoTesteEm: agora,
      ultimoTesteOk: res.ok,
      updatedAt: agora,
    };

    setForm(configAtualizada);
    onSalvarIntegracaoAtendeCon(configAtualizada);

    setResultadoTeste({
      ok: res.ok,
      mensagem: res.ok
        ? `Sucesso (HTTP ${res.status})${res.externalMessageId ? ` · ID: ${res.externalMessageId}` : ''} — ${res.resposta}`
        : `Falha no disparo: ${res.resposta}`,
    });
    setTestandoEnvio(false);
  };

  const handleCopiar = async (valor: string, campo: 'url' | 'secret') => {
    if (!valor) return;
    try {
      await navigator.clipboard.writeText(valor);
      setCopiadoCampo(campo);
      setTimeout(() => setCopiadoCampo(null), 1800);
    } catch {
      // ignora indisponibilidade de clipboard
    }
  };

  const handleGerarSegredo = () => {
    atualizarCampo('webhookInboundSecret', gerarSegredoAleatorio());
  };

  const handleAbrirNovaRegra = () => {
    const modeloPadrao = REGRAS_FUNIL_PADRAO[1] || REGRAS_FUNIL_PADRAO[0];
    setNovaNome('');
    setNovaGatilho('etapa_parado_dias');
    setNovaEtapaId(etapasAbertas[0]?.id || '');
    setNovaDelayDias(2);
    setNovaAntecedenciaHoras(24);
    setNovaModoEnvio(form.modoEnvioPadrao || 'manual');
    setNovaTemplate(
      modeloPadrao?.templateMensagem ||
        'Olá {cliente}! Passando para dar continuidade ao seu atendimento de {segmento} ({credito}). — {vendedor}'
    );
    setErroNovaRegra('');
    setOpenNovaRegra(true);
  };

  const handleInserirVariavelNova = (token: string) => {
    const input = novaTemplateRef.current;
    if (input && typeof input.selectionStart === 'number' && typeof input.selectionEnd === 'number') {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const atualizado = `${novaTemplate.slice(0, start)}${token}${novaTemplate.slice(end)}`;
      setNovaTemplate(atualizado);
      requestAnimationFrame(() => {
        input.focus();
        const pos = start + token.length;
        input.setSelectionRange(pos, pos);
      });
    } else {
      setNovaTemplate(
        (prev) => `${prev}${prev.endsWith(' ') || prev.length === 0 ? '' : ' '}${token}`
      );
    }
  };

  const handleCriarNovaRegra = () => {
    if (!onSalvarRegraRegua) return;
    if (!novaNome.trim()) {
      setErroNovaRegra('Informe um nome claro para a regra de follow-up.');
      return;
    }
    if (!novaTemplate.trim()) {
      setErroNovaRegra('Informe o texto da mensagem que será enviada.');
      return;
    }

    const agora = new Date().toISOString();
    const slug = novaNome
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28);

    const codigo = `funil_${slug || 'regra'}_${Date.now().toString(36).slice(-4)}`;
    const mostraEtapa = usaFaseEDelay(novaGatilho);

    const novaRegra: CrmRegraAutomacao = {
      id: `reg_${empresaAlvo}_${codigo}`,
      empresaId: empresaAlvo,
      codigo,
      nome: novaNome.trim(),
      gatilho: novaGatilho,
      ativo: true,
      canal: 'whatsapp',
      escopo: 'funil',
      etapaId: mostraEtapa ? novaEtapaId || undefined : undefined,
      delayDias: mostraEtapa ? Math.max(0, Number(novaDelayDias) || 0) : 0,
      antecedenciaHoras:
        novaGatilho === 'agendamento_lembrete'
          ? Math.max(1, Number(novaAntecedenciaHoras) || 24)
          : undefined,
      modoEnvio: novaModoEnvio,
      templateMensagem: novaTemplate.trim(),
      createdAt: agora,
      updatedAt: agora,
    };

    onSalvarRegraRegua(novaRegra);
    setAbaRegras('funil');
    setOpenNovaRegra(false);
  };

  const handleCarregarModelosFunil = () => {
    if (!onSalvarRegraRegua) return;
    const agora = new Date().toISOString();
    REGRAS_FUNIL_PADRAO.forEach((modelo) => {
      const etapaSugerida =
        modelo.codigo === 'funil_boas_vindas_lead'
          ? etapasAbertas[0]?.id
          : modelo.codigo === 'funil_followup_simulacao_2d'
            ? etapasAbertas.find((e) => e.nome.toLowerCase().includes('simula'))?.id
            : undefined;
      onSalvarRegraRegua({
        ...modelo,
        id: `reg_${empresaAlvo}_${modelo.codigo}`,
        empresaId: empresaAlvo,
        etapaId: etapaSugerida,
        modoEnvio: form.modoEnvioPadrao || modelo.modoEnvio || 'manual',
        createdAt: agora,
        updatedAt: agora,
      });
    });
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* BLOCO A — Conexão WhatsApp AtendeCon */}
      <Card
        variant="outlined"
        sx={{
          borderRadius: '10px',
          borderColor: form.ativo
            ? alpha(theme.palette.success.main, 0.45)
            : theme.palette.divider,
        }}
      >
        <CardContent sx={{ p: { xs: 2, md: 2.5 }, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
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
                  borderRadius: '8px',
                  bgcolor: alpha(theme.palette.success.main, 0.12),
                  color: 'success.main',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <WhatsAppIcon fontSize="small" />
              </Box>
              <Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                    Conexão WhatsApp AtendeCon (Plug-and-Play)
                  </Typography>
                  <Chip
                    size="small"
                    label={form.ativo ? 'Ativa' : 'Inativa'}
                    color={form.ativo ? 'success' : 'default'}
                    variant={form.ativo ? 'filled' : 'outlined'}
                    sx={{ height: 20, fontSize: '0.7rem', borderRadius: '6px' }}
                  />
                  {form.ultimoTesteEm && (
                    <Chip
                      size="small"
                      icon={
                        form.ultimoTesteOk ? (
                          <CheckCircleOutlineIcon sx={{ fontSize: '14px !important' }} />
                        ) : (
                          <ErrorOutlineIcon sx={{ fontSize: '14px !important' }} />
                        )
                      }
                      color={form.ultimoTesteOk ? 'success' : 'error'}
                      variant="outlined"
                      label={`Último teste: ${formatarDataHoraCurta(form.ultimoTesteEm)}`}
                      sx={{ height: 20, fontSize: '0.7rem', borderRadius: '6px' }}
                    />
                  )}
                </Box>
                <Typography variant="caption" color="text.secondary">
                  Configure uma única vez por empresa para disparar follow-ups do funil e alertas de pós-venda.
                </Typography>
              </Box>
            </Box>

            <FormControlLabel
              control={
                <Switch
                  color="success"
                  checked={form.ativo}
                  onChange={(e) => atualizarCampo('ativo', e.target.checked)}
                />
              }
              label={
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Ativar integração WhatsApp
                </Typography>
              }
              sx={{ m: 0 }}
            />
          </Box>

          <Divider />

          {/* Provedor e Credenciais */}
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 4 }}>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ fontWeight: 700, display: 'block', mb: 0.75 }}
              >
                PROVEDOR DE DISPARO
              </Typography>
              <ToggleButtonGroup
                fullWidth
                size="small"
                exclusive
                value={form.provedor}
                onChange={(_, val: 'atendecon' | 'n8n' | null) => {
                  if (val) atualizarCampo('provedor', val);
                }}
                sx={{
                  '& .MuiToggleButton-root': {
                    textTransform: 'none',
                    fontWeight: 600,
                    borderRadius: '6px',
                  },
                }}
              >
                <ToggleButton value="atendecon">API AtendeCon Direta</ToggleButton>
                <ToggleButton value="n8n">Webhook n8n</ToggleButton>
              </ToggleButtonGroup>
            </Grid>

            <Grid size={{ xs: 12, md: 5 }}>
              <TextField
                size="small"
                fullWidth
                label={
                  form.provedor === 'atendecon'
                    ? 'URL Base do Servidor AtendeCon'
                    : 'URL do Webhook n8n'
                }
                placeholder={
                  form.provedor === 'atendecon'
                    ? 'https://sua-instancia-atendecon.com'
                    : 'https://n8n.suaempresa.com/webhook/whatsapp'
                }
                value={form.baseUrl || ''}
                onChange={(e) => atualizarCampo('baseUrl', e.target.value)}
                sx={{ mt: { xs: 0, md: 2.75 } }}
              />
            </Grid>

            <Grid size={{ xs: 12, md: 3 }}>
              <TextField
                size="small"
                fullWidth
                label="Endpoint de Envio (opcional)"
                placeholder="Deixe vazio p/ /v2/api/external/..."
                value={form.endpointEnvio ?? ''}
                onChange={(e) => atualizarCampo('endpointEnvio', e.target.value)}
                helperText="Opcional: deixe vazio se a URL já for completa (/v2/api/external/...)"
                sx={{ mt: { xs: 0, md: 2.75 } }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                size="small"
                fullWidth
                label="Token / API Key"
                type={mostrarToken ? 'text' : 'password'}
                placeholder="Bearer token ou API key da AtendeCon"
                value={form.apiToken || ''}
                onChange={(e) => atualizarCampo('apiToken', e.target.value)}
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

            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                size="small"
                fullWidth
                label="Instância / Sessão"
                placeholder="Ex: comercial-principal"
                value={form.instanciaSessao || ''}
                onChange={(e) => atualizarCampo('instanciaSessao', e.target.value)}
              />
            </Grid>
          </Grid>

          {/* Controles Operacionais */}
          <Paper
            variant="outlined"
            sx={{
              p: 2,
              borderRadius: '8px',
              bgcolor: alpha(theme.palette.text.primary, 0.02),
            }}
          >
            <Grid container spacing={2} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 12, md: 6 }}>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ fontWeight: 700, display: 'block', mb: 0.75 }}
                >
                  MODO DE ENVIO PADRÃO (PODE SER SOBRESCRITO POR REGRA)
                </Typography>
                <ToggleButtonGroup
                  fullWidth
                  size="small"
                  exclusive
                  value={form.modoEnvioPadrao}
                  onChange={(_, val: CrmModoEnvioAutomacao | null) => {
                    if (val) atualizarCampo('modoEnvioPadrao', val);
                  }}
                  sx={{
                    '& .MuiToggleButton-root': {
                      textTransform: 'none',
                      fontWeight: 600,
                      borderRadius: '6px',
                    },
                  }}
                >
                  <ToggleButton value="manual">
                    <TouchAppIcon sx={{ fontSize: 16, mr: 0.75 }} />
                    Aprovação em 1 clique
                  </ToggleButton>
                  <ToggleButton value="automatico">
                    <AutoModeIcon sx={{ fontSize: 16, mr: 0.75 }} />
                    100% Automático
                  </ToggleButton>
                </ToggleButtonGroup>
              </Grid>

              <Grid size={{ xs: 12, md: 6 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.75 }}>
                  <ScheduleIcon sx={{ fontSize: 15, color: 'text.secondary' }} />
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                    JANELA DE HORÁRIO COMERCIAL (DISPAROS AUTOMÁTICOS)
                  </Typography>
                </Box>
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 6 }}>
                    <TextField
                      size="small"
                      fullWidth
                      type="time"
                      label="Início"
                      value={form.horarioInicio || '08:00'}
                      onChange={(e) => atualizarCampo('horarioInicio', e.target.value)}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 6 }}>
                    <TextField
                      size="small"
                      fullWidth
                      type="time"
                      label="Fim"
                      value={form.horarioFim || '19:00'}
                      onChange={(e) => atualizarCampo('horarioFim', e.target.value)}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                </Grid>
              </Grid>
            </Grid>
          </Paper>

          {/* Teste de Envio Real */}
          <Paper variant="outlined" sx={{ p: 2, borderRadius: '8px' }}>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontWeight: 700, display: 'block', mb: 1 }}
            >
              VALIDAR CONEXÃO COM ENVIO REAL
            </Typography>
            <Grid container spacing={1.5} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 12, sm: 7, md: 8 }}>
                <TextField
                  size="small"
                  fullWidth
                  label="Telefone WhatsApp de Teste"
                  placeholder="Ex: (11) 99999-9999"
                  value={telefoneTeste}
                  onChange={(e) => setTelefoneTeste(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 5, md: 4 }}>
                <Button
                  fullWidth
                  variant="outlined"
                  color="success"
                  disabled={testandoEnvio}
                  startIcon={
                    testandoEnvio ? (
                      <CircularProgress size={16} color="inherit" />
                    ) : (
                      <SendIcon fontSize="small" />
                    )
                  }
                  onClick={handleTestarEnvio}
                  sx={{ height: 40, borderRadius: '6px' }}
                >
                  {testandoEnvio ? 'Enviando teste...' : 'Testar Envio WhatsApp'}
                </Button>
              </Grid>
            </Grid>

            {resultadoTeste && (
              <Alert
                severity={resultadoTeste.ok ? 'success' : 'error'}
                variant="outlined"
                sx={{ mt: 1.5, borderRadius: '6px' }}
              >
                {resultadoTeste.mensagem}
              </Alert>
            )}
          </Paper>

          {/* Preparação Inbound (Webhook de Entrada AtendeCon) */}
          <Paper
            variant="outlined"
            sx={{
              p: 2,
              borderRadius: '8px',
              bgcolor: alpha(theme.palette.text.primary, 0.015),
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.25 }}>
              <WebhookIcon fontSize="small" color="action" />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Preparação Inbound (Webhook de Entrada AtendeCon)
              </Typography>
              <Chip
                size="small"
                label="Recepção de Leads"
                variant="outlined"
                sx={{ height: 20, fontSize: '0.68rem', borderRadius: '6px' }}
              />
            </Box>

            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField
                  size="small"
                  fullWidth
                  label="URL Sugerida do Webhook Inbound"
                  value={webhookInboundUrl}
                  slotProps={{
                    input: {
                      readOnly: true,
                      sx: { fontFamily: 'monospace', fontSize: '0.78rem' },
                      endAdornment: (
                        <InputAdornment position="end">
                          <Tooltip title={copiadoCampo === 'url' ? 'Copiado!' : 'Copiar URL'}>
                            <IconButton
                              size="small"
                              onClick={() => handleCopiar(webhookInboundUrl, 'url')}
                              aria-label="Copiar URL do webhook inbound"
                            >
                              <ContentCopyIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              </Grid>

              <Grid size={{ xs: 12, md: 6 }}>
                <TextField
                  size="small"
                  fullWidth
                  label="Segredo do Webhook (Header x-atendecon-secret)"
                  placeholder="Gere um segredo para validar mensagens recebidas"
                  value={form.webhookInboundSecret || ''}
                  onChange={(e) => atualizarCampo('webhookInboundSecret', e.target.value)}
                  slotProps={{
                    input: {
                      sx: { fontFamily: 'monospace', fontSize: '0.78rem' },
                      endAdornment: (
                        <InputAdornment position="end">
                          <Tooltip title="Gerar novo segredo">
                            <IconButton
                              size="small"
                              onClick={handleGerarSegredo}
                              aria-label="Gerar segredo do webhook"
                            >
                              <KeyIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip
                            title={copiadoCampo === 'secret' ? 'Copiado!' : 'Copiar segredo'}
                          >
                            <IconButton
                              size="small"
                              disabled={!form.webhookInboundSecret}
                              onClick={() =>
                                handleCopiar(form.webhookInboundSecret || '', 'secret')
                              }
                              aria-label="Copiar segredo do webhook"
                            >
                              <ContentCopyIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              </Grid>

              <Grid size={{ xs: 12 }}>
                <FormControlLabel
                  control={
                    <Switch
                      size="small"
                      checked={form.criarLeadInbound}
                      onChange={(e) => atualizarCampo('criarLeadInbound', e.target.checked)}
                    />
                  }
                  label={
                    <Typography variant="body2" color="text.secondary">
                      Criar Lead automaticamente ao receber mensagem nova
                    </Typography>
                  }
                  sx={{ m: 0 }}
                />
              </Grid>
            </Grid>
          </Paper>

          {/* Rodapé de Ação do Bloco A */}
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center',
              gap: 1.5,
              flexWrap: 'wrap',
            }}
          >
            {salvoConfigMsg && (
              <Typography variant="body2" color="success.main" sx={{ fontWeight: 700 }}>
                Configuração AtendeCon salva com sucesso!
              </Typography>
            )}
            <Button
              variant="contained"
              startIcon={<SaveIcon />}
              onClick={handleSalvarConfig}
              sx={{ borderRadius: '6px' }}
            >
              Salvar Configuração AtendeCon
            </Button>
          </Box>
        </CardContent>
      </Card>

      {/* BLOCO B — Automações & Follow-ups por Fase do Funil (e Pós-Venda) */}
      {onSalvarRegraRegua && (
        <Card variant="outlined" sx={{ borderRadius: '10px' }}>
          <CardContent sx={{ p: { xs: 2, md: 2.5 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 1.5,
              }}
            >
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                  Automações & Follow-ups por Fase do Funil
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Escolha por regra se o disparo acontece em modo 100% Automático ou com Aprovação em 1 clique.
                </Typography>
              </Box>

              <Button
                size="small"
                variant="contained"
                startIcon={<AddIcon />}
                onClick={handleAbrirNovaRegra}
                sx={{ borderRadius: '6px' }}
              >
                + Nova Regra de Follow-up
              </Button>
            </Box>

            <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
              <Tabs
                value={abaRegras}
                onChange={(_, val: 'funil' | 'pos_venda') => setAbaRegras(val)}
                sx={{ minHeight: 40 }}
              >
                <Tab
                  value="funil"
                  sx={{ minHeight: 40, py: 0.75 }}
                  label={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <span>Funil Comercial</span>
                      <Chip
                        label={regrasFunil.length}
                        size="small"
                        sx={{ height: 18, fontSize: '0.68rem', borderRadius: '6px' }}
                      />
                    </Box>
                  }
                />
                <Tab
                  value="pos_venda"
                  sx={{ minHeight: 40, py: 0.75 }}
                  label={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <span>Pós-Venda / Cobrança</span>
                      <Chip
                        label={regrasPosVenda.length}
                        size="small"
                        sx={{ height: 18, fontSize: '0.68rem', borderRadius: '6px' }}
                      />
                    </Box>
                  }
                />
              </Tabs>
            </Box>

            {regrasExibidas.length === 0 ? (
              <Paper
                variant="outlined"
                sx={{
                  p: 3,
                  borderRadius: '8px',
                  textAlign: 'center',
                  bgcolor: alpha(theme.palette.text.primary, 0.015),
                }}
              >
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                  {abaRegras === 'funil'
                    ? 'Nenhuma regra de follow-up do funil configurada para esta empresa.'
                    : 'Nenhuma regra de pós-venda / cobrança carregada para esta empresa.'}
                </Typography>
                {abaRegras === 'funil' && (
                  <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'center', flexWrap: 'wrap' }}>
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={handleCarregarModelosFunil}
                      sx={{ borderRadius: '6px' }}
                    >
                      Carregar Regras Padrão do Funil
                    </Button>
                    <Button
                      size="small"
                      variant="contained"
                      startIcon={<AddIcon />}
                      onClick={handleAbrirNovaRegra}
                      sx={{ borderRadius: '6px' }}
                    >
                      Criar Regra Personalizada
                    </Button>
                  </Stack>
                )}
              </Paper>
            ) : (
              <Stack spacing={1.25}>
                {regrasExibidas.map((regra) => (
                  <RegraItemEditor
                    key={regra.id}
                    regra={regra}
                    etapasAbertas={etapasAbertas}
                    modoPadraoGlobal={form.modoEnvioPadrao}
                    onSalvar={onSalvarRegraRegua}
                    onSolicitarExclusao={onExcluirRegraRegua ? (r) => setRegraParaExcluir(r) : undefined}
                  />
                ))}
              </Stack>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal: Confirmar Exclusão de Regra */}
      <Dialog
        open={Boolean(regraParaExcluir)}
        onClose={() => setRegraParaExcluir(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>Excluir regra de automação?</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary">
            Tem certeza que deseja excluir a regra{' '}
            <strong style={{ color: theme.palette.text.primary }}>{regraParaExcluir?.nome}</strong>? Essa ação remove a regra permanentemente. Caso queira apenas pausá-la, use o botão de inativar.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.5 }}>
          <Button
            color="inherit"
            onClick={() => setRegraParaExcluir(null)}
            sx={{ borderRadius: '6px' }}
          >
            Cancelar
          </Button>
          <Button
            variant="contained"
            color="error"
            startIcon={<DeleteOutlinedIcon fontSize="small" />}
            onClick={() => {
              if (regraParaExcluir && onExcluirRegraRegua) {
                onExcluirRegraRegua(regraParaExcluir.id);
              }
              setRegraParaExcluir(null);
            }}
            sx={{ borderRadius: '6px' }}
          >
            Excluir Regra
          </Button>
        </DialogActions>
      </Dialog>

      {/* Modal: Nova Regra de Follow-up */}
      <Dialog
        open={openNovaRegra}
        onClose={() => setOpenNovaRegra(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>Nova Regra de Follow-up do Funil</DialogTitle>
        <DialogContent dividers>
          {erroNovaRegra && (
            <Alert severity="error" sx={{ mb: 2, borderRadius: '6px' }}>
              {erroNovaRegra}
            </Alert>
          )}
          <Grid container spacing={2} sx={{ mt: 0.25 }}>
            <Grid size={{ xs: 12 }}>
              <TextField
                size="small"
                fullWidth
                required
                label="Nome da Regra"
                placeholder="Ex: Follow-up Proposta parada 3 dias"
                value={novaNome}
                onChange={(e) => setNovaNome(e.target.value)}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <FormControl size="small" fullWidth>
                <InputLabel>Gatilho</InputLabel>
                <Select
                  label="Gatilho"
                  value={novaGatilho}
                  onChange={(e) => {
                    const g = e.target.value as CrmGatilhoRegua;
                    setNovaGatilho(g);
                    if (g === 'etapa_entrou') setNovaDelayDias(0);
                    if (g === 'etapa_parado_dias' && novaDelayDias === 0) setNovaDelayDias(2);
                    if (g === 'agendamento_lembrete') {
                      if (!novaAntecedenciaHoras || novaAntecedenciaHoras < 1) setNovaAntecedenciaHoras(24);
                    }
                  }}
                >
                  {GATILHOS_FUNIL.map((g) => (
                    <MenuItem key={g} value={g}>
                      {LABELS_GATILHO[g]}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <FormControl size="small" fullWidth>
                <InputLabel>Modo de Envio</InputLabel>
                <Select
                  label="Modo de Envio"
                  value={novaModoEnvio}
                  onChange={(e) => setNovaModoEnvio(e.target.value as CrmModoEnvioAutomacao)}
                >
                  <MenuItem value="manual">Aprovação em 1 clique</MenuItem>
                  <MenuItem value="automatico">100% Automático</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            {usaFaseEDelay(novaGatilho) && (
              <>
                <Grid size={{ xs: 12, sm: 8 }}>
                  <FormControl size="small" fullWidth>
                    <InputLabel>Fase do Funil</InputLabel>
                    <Select
                      label="Fase do Funil"
                      value={novaEtapaId}
                      onChange={(e) => setNovaEtapaId(e.target.value)}
                    >
                      <MenuItem value="">
                        <em>Qualquer etapa aberta</em>
                      </MenuItem>
                      {etapasAbertas.map((et) => (
                        <MenuItem key={et.id} value={et.id}>
                          {et.nome}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    size="small"
                    fullWidth
                    type="number"
                    label={novaGatilho === 'etapa_parado_dias' ? 'Dias parado' : 'Aguardar (dias)'}
                    value={novaDelayDias}
                    onChange={(e) => setNovaDelayDias(Math.max(0, Number(e.target.value)))}
                    slotProps={{ htmlInput: { min: 0, max: 60 } }}
                  />
                </Grid>
              </>
            )}

            {novaGatilho === 'agendamento_lembrete' && (
              <Grid size={{ xs: 12 }}>
                <TextField
                  size="small"
                  fullWidth
                  type="number"
                  label="Notificar quantas horas antes do horário agendado"
                  helperText="Define com quantas horas de antecedência o lembrete será enviado ao cliente."
                  value={novaAntecedenciaHoras}
                  onChange={(e) =>
                    setNovaAntecedenciaHoras(Math.max(1, Math.min(168, Number(e.target.value) || 1)))
                  }
                  slotProps={{ htmlInput: { min: 1, max: 168 } }}
                />
                <Stack direction="row" spacing={0.75} useFlexGap sx={{ mt: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                    Atalhos:
                  </Typography>
                  {[1, 2, 4, 6, 12, 24, 48].map((h) => (
                    <Chip
                      key={h}
                      label={`${h}h antes`}
                      size="small"
                      clickable
                      color={novaAntecedenciaHoras === h ? 'info' : 'default'}
                      variant={novaAntecedenciaHoras === h ? 'filled' : 'outlined'}
                      onClick={() => setNovaAntecedenciaHoras(h)}
                      sx={{ height: 22, fontSize: '0.7rem', borderRadius: '6px' }}
                    />
                  ))}
                </Stack>
              </Grid>
            )}

            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                multiline
                minRows={3}
                size="small"
                required
                label="Mensagem WhatsApp"
                value={novaTemplate}
                onChange={(e) => setNovaTemplate(e.target.value)}
                inputRef={novaTemplateRef}
              />
              <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Variáveis:
                </Typography>
                {VARIAVEIS_FUNIL.map((token) => (
                  <Chip
                    key={token}
                    label={token}
                    size="small"
                    variant="outlined"
                    clickable
                    onClick={() => handleInserirVariavelNova(token)}
                    sx={{
                      height: 22,
                      fontSize: '0.7rem',
                      fontFamily: 'monospace',
                      borderRadius: '6px',
                    }}
                  />
                ))}
              </Box>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.5 }}>
          <Button onClick={() => setOpenNovaRegra(false)}>Cancelar</Button>
          <Button variant="contained" onClick={handleCriarNovaRegra} sx={{ borderRadius: '6px' }}>
            Criar Regra
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
