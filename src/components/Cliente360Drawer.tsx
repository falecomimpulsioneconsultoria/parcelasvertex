import React, { useEffect, useMemo, useState } from 'react';
import {
  Drawer,
  Box,
  Typography,
  IconButton,
  Avatar,
  Chip,
  Button,
  Tabs,
  Tab,
  Paper,
  Grid,
  LinearProgress,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Divider,
  useTheme,
  alpha,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import PhoneIcon from '@mui/icons-material/Phone';
import EmailIcon from '@mui/icons-material/Email';
import AddIcon from '@mui/icons-material/Add';
import SaveIcon from '@mui/icons-material/Save';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import NotesIcon from '@mui/icons-material/Notes';
import EventIcon from '@mui/icons-material/Event';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import TodayIcon from '@mui/icons-material/Today';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';

import type {
  Cliente,
  CrmDirecaoInteracao,
  CrmEtapaFunil,
  CrmInteracao,
  CrmOportunidade,
  CrmTarefa,
  CrmTipoInteracao,
  CrmTipoTarefa,
  LancamentoVenda,
  StatusParcela,
  StatusPosVenda,
  Usuario,
  Vendedor,
} from '../types';
import {
  formatarMoeda,
  formatarData,
  formatarChaveMesExibicao,
  obterStatusEfetivo,
} from '../utils/formatters';
import {
  ClienteFormFields,
  construirPayloadCliente,
  criarClienteFormInicial,
  validarClienteForm,
  type ClienteFormValues,
} from './ClienteFormFields';

interface Cliente360DrawerProps {
  open: boolean;
  cliente: Cliente | null;
  vendas: LancamentoVenda[];
  oportunidades?: CrmOportunidade[];
  etapasFunil?: CrmEtapaFunil[];
  interacoes?: CrmInteracao[];
  tarefas?: CrmTarefa[];
  vendedores?: Vendedor[];
  usuarioLogado?: Usuario | null;
  podeVerFinanceiro: boolean;
  podeEditarVendas: boolean;
  modoSomenteLeitura?: boolean;
  onClose: () => void;
  onNovaVendaParaCliente: (cliente: Cliente) => void;
  onNovaOportunidadeParaCliente?: (cliente: Cliente) => void;
  onConverterOportunidade?: (op: CrmOportunidade) => void;
  onAdicionarInteracao?: (interacao: CrmInteracao) => void;
  onSalvarTarefa?: (tarefa: CrmTarefa) => void;
  onConcluirTarefa?: (tarefa: CrmTarefa) => void;
  onAtualizarCliente: (cliente: Cliente) => void;
  onAtualizarVenda: (venda: LancamentoVenda) => void;
  onFeedback?: (msg: string, severity?: 'success' | 'info' | 'warning' | 'error') => void;
}

interface ParcelaClienteItem {
  id: string;
  vendaId: string;
  pac: string;
  segmento: string;
  mesChave: string;
  numeroParcela: number;
  totalParcelas: number;
  dataVencimento: string;
  valorParcela: number;
  comissaoGerada: number;
  statusEfetivo: StatusParcela;
  recebida: boolean;
}

const getInitials = (nome: string): string => {
  const parts = (nome || 'C').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
};

const extrairDigitos = (valor?: string): string => (valor || '').replace(/\D/g, '');

const POS_VENDA_OPTIONS: StatusPosVenda[] = ['Em Dias', 'Vai Pagar', 'Vai Atrasar', 'Vai Cancelar'];

export const Cliente360Drawer: React.FC<Cliente360DrawerProps> = ({
  open,
  cliente,
  vendas,
  oportunidades = [],
  etapasFunil = [],
  interacoes = [],
  tarefas = [],
  vendedores = [],
  usuarioLogado = null,
  podeVerFinanceiro,
  podeEditarVendas,
  modoSomenteLeitura = false,
  onClose,
  onNovaVendaParaCliente,
  onNovaOportunidadeParaCliente,
  onConverterOportunidade,
  onAdicionarInteracao,
  onSalvarTarefa,
  onConcluirTarefa,
  onAtualizarCliente,
  onAtualizarVenda,
  onFeedback,
}) => {
  const theme = useTheme();
  const [aba, setAba] = useState<'contratos' | 'timeline' | 'parcelas' | 'dados'>('contratos');
  const [filtroParcelas, setFiltroParcelas] = useState<'todas' | 'atraso' | 'vencer' | 'pagas'>('todas');

  // Form unificado de edição cadastral / perfil CRM
  const isVendedorLogado = usuarioLogado?.role === 'vendedor';
  const [formValues, setFormValues] = useState<ClienteFormValues>(() =>
    criarClienteFormInicial(cliente, {
      isVendedor: isVendedorLogado,
      vendedorIdEfetivo: usuarioLogado?.vendedorId,
    })
  );
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Form de nova interação na Timeline
  const [intTipo, setIntTipo] = useState<CrmTipoInteracao>('whatsapp');
  const [intDirecao, setIntDirecao] = useState<CrmDirecaoInteracao>('saida');
  const [intResumo, setIntResumo] = useState('');
  const [intDetalhes, setIntDetalhes] = useState('');

  // Form rápido de nova tarefa / follow-up
  const [tskTitulo, setTskTitulo] = useState('');
  const [tskTipo, setTskTipo] = useState<CrmTipoTarefa>('follow_up');
  const [tskData, setTskData] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    if (cliente) {
      setFormValues(
        criarClienteFormInicial(cliente, {
          isVendedor: isVendedorLogado,
          vendedorIdEfetivo: usuarioLogado?.vendedorId,
        })
      );
      setFormErrors({});
    }
  }, [cliente, isVendedorLogado, usuarioLogado?.vendedorId]);

  useEffect(() => {
    if (open) {
      setAba('contratos');
      setFiltroParcelas('todas');
      setIntResumo('');
      setIntDetalhes('');
    }
  }, [open, cliente?.id]);

  const oportunidadesCliente = useMemo(() => {
    if (!cliente) return [];
    return oportunidades.filter((o) => o.clienteId === cliente.id);
  }, [cliente, oportunidades]);

  const interacoesCliente = useMemo(() => {
    if (!cliente) return [];
    return [...interacoes]
      .filter((i) => i.clienteId === cliente.id)
      .sort((a, b) => b.ocorridoEm.localeCompare(a.ocorridoEm));
  }, [cliente, interacoes]);

  const tarefasCliente = useMemo(() => {
    if (!cliente) return [];
    return [...tarefas]
      .filter((t) => t.clienteId === cliente.id && t.status !== 'cancelada')
      .sort((a, b) => {
        if (a.status === 'concluida' && b.status !== 'concluida') return 1;
        if (a.status !== 'concluida' && b.status === 'concluida') return -1;
        return a.dataVencimento.localeCompare(b.dataVencimento);
      });
  }, [cliente, tarefas]);

  const contratosCliente = useMemo(() => {
    if (!cliente) return [];
    const nomeNorm = cliente.nome.trim().toLowerCase();
    return vendas.filter(
      (v) =>
        !v.isVendaEspelho &&
        (v.clienteId === cliente.id ||
          (!v.clienteId && v.cliente.trim().toLowerCase() === nomeNorm))
    );
  }, [cliente, vendas]);

  const parcelasCliente = useMemo<ParcelaClienteItem[]>(() => {
    const lista: ParcelaClienteItem[] = [];
    contratosCliente.forEach((v) => {
      const proj = v.projecaoMensal || {};
      const chaves = Object.keys(proj)
        .filter((k) => proj[k] && proj[k].valorVenda > 0)
        .sort();
      chaves.forEach((mesChave, idx) => {
        const cel = proj[mesChave];
        const dataVencimento = cel.dataVencimento || `${mesChave}-15`;
        const statusEfetivo = obterStatusEfetivo(cel.status, dataVencimento);
        lista.push({
          id: `${v.id}_${mesChave}`,
          vendaId: v.id,
          pac: v.pac || 'Sem PAC',
          segmento: v.segmento,
          mesChave,
          numeroParcela: idx + 1,
          totalParcelas: chaves.length,
          dataVencimento,
          valorParcela: cel.valorParcela || v.valorParcela || 0,
          comissaoGerada: cel.comissaoGerada || 0,
          statusEfetivo,
          recebida: Boolean(cel.recebida || (cel.status as string) === 'Recebida'),
        });
      });
    });
    return lista.sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento));
  }, [contratosCliente]);

  const resumo = useMemo(() => {
    let vgvAtivo = 0;
    let cotasAtivas = 0;
    let totalPagas = 0;
    let totalEmAtraso = 0;

    contratosCliente.forEach((v) => {
      const cancelada =
        v.statusCliente === 'Cancelado' ||
        Object.values(v.projecaoMensal || {}).every((p) =>
          ['Cancelada', 'Estornada'].includes(p.status)
        );
      if (!cancelada) {
        cotasAtivas += 1;
        vgvAtivo += v.valorVenda || 0;
      }
    });

    parcelasCliente.forEach((p) => {
      if (p.statusEfetivo === 'Paga') totalPagas += 1;
      if (p.statusEfetivo === 'Vencida') totalEmAtraso += 1;
    });

    const saude: { label: string; color: 'success' | 'warning' | 'error' | 'default' } =
      totalEmAtraso > 0
        ? { label: `${totalEmAtraso} em atraso`, color: 'error' }
        : cotasAtivas > 0
          ? { label: 'Em dia', color: 'success' }
          : contratosCliente.length > 0
            ? { label: 'Cancelado / Inativo', color: 'default' }
            : { label: 'Sem contratos', color: 'default' };

    return {
      vgvAtivo,
      cotasAtivas,
      totalPagas,
      totalParcelas: parcelasCliente.length,
      totalEmAtraso,
      saude,
    };
  }, [contratosCliente, parcelasCliente]);

  const parcelasFiltradas = useMemo(() => {
    if (filtroParcelas === 'todas') return parcelasCliente;
    if (filtroParcelas === 'atraso') return parcelasCliente.filter((p) => p.statusEfetivo === 'Vencida');
    if (filtroParcelas === 'vencer') return parcelasCliente.filter((p) => p.statusEfetivo === 'A vencer');
    return parcelasCliente.filter((p) => p.statusEfetivo === 'Paga');
  }, [parcelasCliente, filtroParcelas]);

  if (!cliente) {
    return <Drawer anchor="right" open={false} onClose={onClose} />;
  }

  const digitosTel = extrairDigitos(cliente.telefone);
  const whatsappUrl = digitosTel
    ? `https://wa.me/${digitosTel.startsWith('55') ? digitosTel : `55${digitosTel}`}`
    : '';

  const handleAlterarPosVenda = (venda: LancamentoVenda, novoStatus: StatusPosVenda) => {
    if (modoSomenteLeitura) return;
    onAtualizarVenda({ ...venda, statusPosVenda: novoStatus });
    onFeedback?.(`Pós-venda atualizado para "${novoStatus}".`, 'success');
  };

  const handleSalvarDados = (e: React.FormEvent) => {
    e.preventDefault();
    if (modoSomenteLeitura) return;
    const errs = validarClienteForm(formValues, { exigirTelefone: false });
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      onFeedback?.(Object.values(errs)[0], 'warning');
      return;
    }
    const payload = construirPayloadCliente(formValues, {
      clienteAnterior: cliente,
      empresaAtiva: cliente.empresaId || usuarioLogado?.empresaId,
      isVendedor: isVendedorLogado,
      vendedorIdEfetivo: usuarioLogado?.vendedorId,
    });
    onAtualizarCliente(payload);
    onFeedback?.('Dados do cliente salvos com sucesso.', 'success');
  };

  const handleRegistrarInteracao = (e: React.FormEvent) => {
    e.preventDefault();
    if (modoSomenteLeitura) return;
    if (!intResumo.trim()) {
      onFeedback?.('Informe um resumo do atendimento ou anotação.', 'warning');
      return;
    }
    if (!onAdicionarInteracao) return;
    onAdicionarInteracao({
      id: `int_${Date.now()}`,
      empresaId: cliente.empresaId || usuarioLogado?.empresaId || 'emp_vertex',
      clienteId: cliente.id,
      usuarioId: usuarioLogado?.id,
      usuarioNome: usuarioLogado?.nome || 'Usuário',
      tipo: intTipo,
      direcao: intDirecao,
      resumo: intResumo.trim(),
      detalhes: intDetalhes.trim() || undefined,
      ocorridoEm: new Date().toISOString(),
    });
    setIntResumo('');
    setIntDetalhes('');
    onFeedback?.('Interação registrada na timeline.', 'success');
  };

  const handleAgendarTarefaRapida = (e: React.FormEvent) => {
    e.preventDefault();
    if (modoSomenteLeitura) return;
    if (!tskTitulo.trim()) {
      onFeedback?.('Informe o assunto do follow-up.', 'warning');
      return;
    }
    if (!onSalvarTarefa) return;
    onSalvarTarefa({
      id: `tsk_${Date.now()}`,
      empresaId: cliente.empresaId || usuarioLogado?.empresaId || 'emp_vertex',
      clienteId: cliente.id,
      clienteNome: cliente.nome,
      responsavelId: cliente.vendedorId || usuarioLogado?.vendedorId || usuarioLogado?.id,
      responsavelNome:
        vendedores.find((v) => v.id === cliente.vendedorId)?.nome || usuarioLogado?.nome,
      tipo: tskTipo,
      titulo: tskTitulo.trim(),
      prioridade: 'media',
      status: 'pendente',
      dataVencimento: tskData || new Date().toISOString().slice(0, 10),
    });
    setTskTitulo('');
    onFeedback?.('Follow-up agendado no Meu Dia!', 'success');
  };

  const renderChipStatusParcela = (status: StatusParcela) => {
    switch (status) {
      case 'Paga':
        return <Chip label="Paga" size="small" color="success" variant="outlined" sx={{ fontWeight: 700 }} />;
      case 'Vencida':
        return <Chip label="Em atraso" size="small" color="error" sx={{ fontWeight: 700 }} />;
      case 'A vencer':
        return <Chip label="A vencer" size="small" color="info" variant="outlined" sx={{ fontWeight: 700 }} />;
      case 'Estornada':
        return <Chip label="Estornada" size="small" color="warning" variant="outlined" sx={{ fontWeight: 700 }} />;
      default:
        return <Chip label="Cancelada" size="small" variant="outlined" sx={{ fontWeight: 700 }} />;
    }
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: {
            width: { xs: '100%', sm: 600, md: 760 },
            display: 'flex',
            flexDirection: 'column',
            bgcolor: 'background.default',
          },
        },
      }}
    >
      {/* Cabeçalho fixo da Ficha 360° */}
      <Box
        sx={{
          p: 2.5,
          bgcolor: 'background.paper',
          borderBottom: `1px solid ${theme.palette.divider}`,
        }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.75, minWidth: 0 }}>
            <Avatar
              sx={{
                width: 48,
                height: 48,
                bgcolor: 'primary.main',
                color: 'primary.contrastText',
                fontWeight: 800,
                fontFamily: 'Outfit, sans-serif',
              }}
            >
              {getInitials(cliente.nome)}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Typography variant="h6" noWrap sx={{ fontWeight: 800, fontFamily: 'Outfit, sans-serif' }}>
                  {cliente.nome}
                </Typography>
                <Chip
                  label={resumo.saude.label}
                  size="small"
                  color={resumo.saude.color}
                  sx={{ fontWeight: 700, height: 22 }}
                />
                {modoSomenteLeitura && (
                  <Chip
                    label="Somente Consulta"
                    size="small"
                    variant="outlined"
                    sx={{ fontWeight: 600, height: 22 }}
                  />
                )}
              </Box>
              <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.25 }}>
                {[cliente.cpfCnpj, cliente.telefone, cliente.email].filter(Boolean).join(' · ') ||
                  'Sem documento ou contato cadastrado'}
              </Typography>
            </Box>
          </Box>
          <IconButton onClick={onClose} aria-label="Fechar Ficha 360">
            <CloseIcon />
          </IconButton>
        </Box>

        {/* Barra de ações rápidas 1-clique */}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2 }}>
          <Tooltip title={whatsappUrl ? 'Abrir conversa no WhatsApp' : 'Cadastre um telefone para usar WhatsApp'}>
            <span>
              <Button
                size="small"
                variant="outlined"
                color="success"
                startIcon={<WhatsAppIcon />}
                disabled={!whatsappUrl}
                component="a"
                href={whatsappUrl || undefined}
                target="_blank"
                rel="noopener noreferrer"
              >
                WhatsApp
              </Button>
            </span>
          </Tooltip>
          <Tooltip title={digitosTel ? `Ligar para ${cliente.telefone}` : 'Telefone não informado'}>
            <span>
              <Button
                size="small"
                variant="outlined"
                startIcon={<PhoneIcon />}
                disabled={!digitosTel}
                component="a"
                href={digitosTel ? `tel:${digitosTel}` : undefined}
              >
                Ligar
              </Button>
            </span>
          </Tooltip>
          <Tooltip title={cliente.email ? `Enviar e-mail para ${cliente.email}` : 'E-mail não informado'}>
            <span>
              <Button
                size="small"
                variant="outlined"
                startIcon={<EmailIcon />}
                disabled={!cliente.email}
                component="a"
                href={cliente.email ? `mailto:${cliente.email}` : undefined}
              >
                E-mail
              </Button>
            </span>
          </Tooltip>
          {!modoSomenteLeitura && onSalvarTarefa && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<TodayIcon />}
              onClick={() => setAba('timeline')}
            >
              Agendar
            </Button>
          )}
          {!modoSomenteLeitura && onNovaOportunidadeParaCliente && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={() => onNovaOportunidadeParaCliente(cliente)}
              sx={{ ml: podeEditarVendas ? 'auto' : undefined }}
            >
              Oportunidade
            </Button>
          )}
          {!modoSomenteLeitura && podeEditarVendas && (
            <Button
              size="small"
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => onNovaVendaParaCliente(cliente)}
              sx={{ ml: onNovaOportunidadeParaCliente ? undefined : 'auto' }}
            >
              Nova Venda
            </Button>
          )}
        </Box>
      </Box>

      {/* Abas */}
      <Box sx={{ bgcolor: 'background.paper', borderBottom: `1px solid ${theme.palette.divider}`, px: 2 }}>
        <Tabs value={aba} onChange={(_, val) => setAba(val)} variant="scrollable" scrollButtons="auto">
          <Tab value="contratos" label={`Contratos & Negócios (${contratosCliente.length})`} />
          <Tab value="timeline" label={`Timeline (${interacoesCliente.length})`} />
          <Tab value="parcelas" label={`Parcelas (${parcelasCliente.length})`} />
          <Tab value="dados" label="Perfil & Dados" />
        </Tabs>
      </Box>

      {/* Conteúdo */}
      <Box sx={{ flex: 1, overflowY: 'auto', p: 2.5 }}>
        {aba === 'contratos' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
            {/* Mini-KPIs */}
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                    VGV ATIVO
                  </Typography>
                  <Typography variant="h6" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.25 }}>
                    {formatarMoeda(resumo.vgvAtivo)}
                  </Typography>
                </Paper>
              </Grid>
              <Grid size={{ xs: 6, sm: 4 }}>
                <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                    COTAS ATIVAS
                  </Typography>
                  <Typography variant="h6" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.25 }}>
                    {resumo.cotasAtivas} / {contratosCliente.length}
                  </Typography>
                </Paper>
              </Grid>
              <Grid size={{ xs: 6, sm: 4 }}>
                <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                    PARCELAS PAGAS
                  </Typography>
                  <Typography variant="h6" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.25 }}>
                    {resumo.totalPagas} / {resumo.totalParcelas}
                  </Typography>
                </Paper>
              </Grid>
            </Grid>

            {/* Oportunidades no Pipeline */}
            {oportunidadesCliente.length > 0 && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.6px' }}>
                  Oportunidades no Pipeline ({oportunidadesCliente.length})
                </Typography>
                {oportunidadesCliente.map((op) => {
                  const etapa = etapasFunil.find((e) => e.id === op.etapaId);
                  return (
                    <Paper key={op.id} variant="outlined" sx={{ p: 1.75, borderRadius: 2.5 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                        <Box>
                          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            {op.titulo}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {[op.segmento, op.administradoraNome, op.tabela, formatarMoeda(op.valorCreditoEstimado)]
                              .filter(Boolean)
                              .join(' · ')}
                          </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Chip
                            label={etapa?.nome || op.status}
                            size="small"
                            color={op.status === 'ganha' ? 'success' : op.status === 'perdida' ? 'error' : 'primary'}
                            variant="outlined"
                            sx={{ fontWeight: 700 }}
                          />
                          {!modoSomenteLeitura && op.status === 'aberta' && podeEditarVendas && onConverterOportunidade && (
                            <Button
                              size="small"
                              variant="contained"
                              color="success"
                              onClick={() => onConverterOportunidade(op)}
                            >
                              Converter em Venda
                            </Button>
                          )}
                        </Box>
                      </Box>
                    </Paper>
                  );
                })}
              </Box>
            )}

            {/* Lista de contratos */}
            {contratosCliente.length === 0 ? (
              <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', borderRadius: 2.5 }}>
                <Typography variant="body2" color="text.secondary">
                  Este cliente ainda não possui cotas ou contratos vinculados.
                </Typography>
              </Paper>
            ) : (
              contratosCliente.map((venda) => {
                const parcelasDoContrato = parcelasCliente.filter((p) => p.vendaId === venda.id);
                const pagasContrato = parcelasDoContrato.filter((p) => p.statusEfetivo === 'Paga').length;
                const atrasoContrato = parcelasDoContrato.filter((p) => p.statusEfetivo === 'Vencida').length;
                const progresso =
                  parcelasDoContrato.length > 0
                    ? Math.round((pagasContrato / parcelasDoContrato.length) * 100)
                    : 0;

                return (
                  <Paper key={venda.id} variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
                    <Box
                      sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                        gap: 1.5,
                      }}
                    >
                      <Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                            {venda.pac ? `PAC ${venda.pac}` : 'Contrato sem PAC'}
                          </Typography>
                          <Chip label={venda.segmento} size="small" variant="outlined" />
                          {venda.contemplado && (
                            <Chip
                              icon={<EmojiEventsIcon />}
                              label="Contemplado"
                              size="small"
                              color="secondary"
                            />
                          )}
                          {atrasoContrato > 0 && (
                            <Chip
                              label={`${atrasoContrato} em atraso`}
                              size="small"
                              color="error"
                            />
                          )}
                        </Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                          {[
                            venda.administradoraNome || 'Sem administradora',
                            venda.tabela,
                            venda.vendedorNome ? `Corretor: ${venda.vendedorNome}` : null,
                            venda.dataVenda ? `Venda: ${formatarData(venda.dataVenda)}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Typography>
                      </Box>

                      <Box sx={{ textAlign: { xs: 'left', sm: 'right' } }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                          {formatarMoeda(venda.valorVenda)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Parcela: {formatarMoeda(venda.valorParcela)}
                        </Typography>
                      </Box>
                    </Box>

                    <Box sx={{ mt: 2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                          Progresso de parcelas pagas
                        </Typography>
                        <Typography variant="caption" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                          {pagasContrato}/{parcelasDoContrato.length} ({progresso}%)
                        </Typography>
                      </Box>
                      <LinearProgress
                        variant="determinate"
                        value={progresso}
                        sx={{ height: 7, borderRadius: 4 }}
                      />
                    </Box>

                    <Divider sx={{ my: 1.75 }} />

                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                      {modoSomenteLeitura ? (
                        <Chip
                          label={`Pós-Venda: ${venda.statusPosVenda || 'Em Dias'}`}
                          size="small"
                          variant="outlined"
                          sx={{ fontWeight: 600 }}
                        />
                      ) : (
                        <FormControl size="small" sx={{ minWidth: 210 }}>
                          <InputLabel id={`pos-venda-${venda.id}`}>Acompanhamento Pós-Venda</InputLabel>
                          <Select
                            labelId={`pos-venda-${venda.id}`}
                            label="Acompanhamento Pós-Venda"
                            value={venda.statusPosVenda || 'Em Dias'}
                            onChange={(e) =>
                              handleAlterarPosVenda(venda, e.target.value as StatusPosVenda)
                            }
                          >
                            {POS_VENDA_OPTIONS.map((st) => (
                              <MenuItem key={st} value={st}>
                                {st}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      )}

                      <Button
                        size="small"
                        variant="text"
                        onClick={() => setAba('parcelas')}
                      >
                        Ver parcelas deste cliente
                      </Button>
                    </Box>
                  </Paper>
                );
              })
            )}
          </Box>
        )}

        {aba === 'timeline' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
            {!modoSomenteLeitura && onSalvarTarefa && (
              <Paper component="form" onSubmit={handleAgendarTarefaRapida} variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Próximas Tarefas / Follow-ups ({tarefasCliente.filter((t) => t.status !== 'concluida').length})
                  </Typography>
                </Box>

                {tarefasCliente.length > 0 && (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, mb: 1.75 }}>
                    {tarefasCliente.slice(0, 5).map((t) => {
                      const conc = t.status === 'concluida';
                      return (
                        <Box
                          key={t.id}
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1,
                            p: 1,
                            borderRadius: 1.5,
                            bgcolor: alpha(theme.palette.text.primary, 0.03),
                          }}
                        >
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                            {onConcluirTarefa && (
                              <IconButton
                                size="small"
                                color={conc ? 'success' : 'primary'}
                                onClick={() => onConcluirTarefa(t)}
                              >
                                {conc ? <TaskAltIcon fontSize="small" /> : <RadioButtonUncheckedIcon fontSize="small" />}
                              </IconButton>
                            )}
                            <Typography
                              variant="body2"
                              noWrap
                              sx={{
                                fontWeight: 600,
                                textDecoration: conc ? 'line-through' : 'none',
                                color: conc ? 'text.secondary' : 'text.primary',
                              }}
                            >
                              {t.titulo}
                            </Typography>
                          </Box>
                          <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                            {formatarData(t.dataVencimento)}
                          </Typography>
                        </Box>
                      );
                    })}
                  </Box>
                )}

                <Grid container spacing={1} sx={{ alignItems: 'center' }}>
                  <Grid size={{ xs: 12, sm: 5 }}>
                    <TextField
                      size="small"
                      fullWidth
                      placeholder="Novo follow-up (ex: Retornar proposta)"
                      value={tskTitulo}
                      onChange={(e) => setTskTitulo(e.target.value)}
                    />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <FormControl size="small" fullWidth>
                      <Select
                        value={tskTipo}
                        onChange={(e) => setTskTipo(e.target.value as CrmTipoTarefa)}
                      >
                        <MenuItem value="follow_up">Follow-up</MenuItem>
                        <MenuItem value="whatsapp">WhatsApp</MenuItem>
                        <MenuItem value="ligacao">Ligação</MenuItem>
                        <MenuItem value="cobranca">Cobrança</MenuItem>
                        <MenuItem value="pos_venda">Pós-Venda</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 2.5 }}>
                    <TextField
                      size="small"
                      type="date"
                      fullWidth
                      value={tskData}
                      onChange={(e) => setTskData(e.target.value)}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 1.5 }}>
                    <Button type="submit" size="small" variant="outlined" fullWidth sx={{ height: 40 }}>
                      Agendar
                    </Button>
                  </Grid>
                </Grid>
              </Paper>
            )}

            {!modoSomenteLeitura && onAdicionarInteracao && (
              <Paper component="form" onSubmit={handleRegistrarInteracao} variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
                  Registrar Contato / Follow-up
                </Typography>
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 6 }}>
                    <FormControl size="small" fullWidth>
                      <InputLabel>Canal / Tipo</InputLabel>
                      <Select
                        label="Canal / Tipo"
                        value={intTipo}
                        onChange={(e) => setIntTipo(e.target.value as CrmTipoInteracao)}
                      >
                        <MenuItem value="whatsapp">WhatsApp</MenuItem>
                        <MenuItem value="ligacao">Ligação</MenuItem>
                        <MenuItem value="email">E-mail</MenuItem>
                        <MenuItem value="reuniao">Reunião</MenuItem>
                        <MenuItem value="nota">Nota Interna</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid size={{ xs: 6 }}>
                    <FormControl size="small" fullWidth>
                      <InputLabel>Direção</InputLabel>
                      <Select
                        label="Direção"
                        value={intDirecao}
                        onChange={(e) => setIntDirecao(e.target.value as CrmDirecaoInteracao)}
                      >
                        <MenuItem value="saida">Saída (Nós contatamos)</MenuItem>
                        <MenuItem value="entrada">Entrada (Cliente procurou)</MenuItem>
                        <MenuItem value="interno">Interno</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      size="small"
                      fullWidth
                      required
                      label="Resumo"
                      placeholder="Ex: Enviada simulação 300k, cliente vai responder sexta"
                      value={intResumo}
                      onChange={(e) => setIntResumo(e.target.value)}
                    />
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      size="small"
                      fullWidth
                      multiline
                      rows={2}
                      label="Detalhes (opcional)"
                      value={intDetalhes}
                      onChange={(e) => setIntDetalhes(e.target.value)}
                    />
                  </Grid>
                </Grid>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1.5 }}>
                  <Button type="submit" size="small" variant="contained" startIcon={<AddIcon />}>
                    Registrar na Timeline
                  </Button>
                </Box>
              </Paper>
            )}

            {interacoesCliente.length === 0 ? (
              <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', borderRadius: 2.5 }}>
                <Typography variant="body2" color="text.secondary">
                  Nenhuma interação registrada ainda para este cliente.
                </Typography>
              </Paper>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {interacoesCliente.map((item) => {
                  const icon =
                    item.tipo === 'whatsapp' ? (
                      <WhatsAppIcon fontSize="small" color="success" />
                    ) : item.tipo === 'ligacao' ? (
                      <PhoneIcon fontSize="small" color="primary" />
                    ) : item.tipo === 'email' ? (
                      <EmailIcon fontSize="small" color="info" />
                    ) : item.tipo === 'reuniao' ? (
                      <EventIcon fontSize="small" color="secondary" />
                    ) : item.tipo === 'status_pos_venda' || item.tipo === 'sistema' ? (
                      <CheckCircleIcon fontSize="small" color="warning" />
                    ) : (
                      <NotesIcon fontSize="small" color="action" />
                    );
                  const dataFormatada = new Date(item.ocorridoEm).toLocaleString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <Paper key={item.id} variant="outlined" sx={{ p: 1.75, borderRadius: 2.5 }}>
                      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
                        <Box sx={{ mt: 0.25 }}>{icon}</Box>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                                {item.resumo}
                              </Typography>
                              <Chip label={item.tipo.replace('_', ' ')} size="small" variant="outlined" sx={{ height: 20, fontSize: '0.68rem' }} />
                            </Box>
                            <Typography variant="caption" color="text.secondary">
                              {dataFormatada}
                            </Typography>
                          </Box>
                          {item.detalhes && (
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, whiteSpace: 'pre-line' }}>
                              {item.detalhes}
                            </Typography>
                          )}
                          {item.usuarioNome && (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                              Por: {item.usuarioNome}
                            </Typography>
                          )}
                        </Box>
                      </Box>
                    </Paper>
                  );
                })}
              </Box>
            )}
          </Box>
        )}

        {aba === 'parcelas' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'todas', label: `Todas (${parcelasCliente.length})` },
                  { id: 'atraso', label: `Em atraso (${resumo.totalEmAtraso})` },
                  {
                    id: 'vencer',
                    label: `A vencer (${parcelasCliente.filter((p) => p.statusEfetivo === 'A vencer').length})`,
                  },
                  { id: 'pagas', label: `Pagas (${resumo.totalPagas})` },
                ] as const
              ).map((f) => (
                <Chip
                  key={f.id}
                  label={f.label}
                  size="small"
                  clickable
                  color={filtroParcelas === f.id ? 'primary' : 'default'}
                  variant={filtroParcelas === f.id ? 'filled' : 'outlined'}
                  onClick={() => setFiltroParcelas(f.id)}
                />
              ))}
            </Box>

            <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2.5 }}>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: alpha(theme.palette.text.primary, 0.03) }}>
                    <TableCell sx={{ fontWeight: 700 }}>PAC / Parc.</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Vencimento</TableCell>
                    <TableCell sx={{ fontWeight: 700 }} align="right">
                      Valor Parcela
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Parcela (Cliente → ADM)</TableCell>
                    {podeVerFinanceiro && (
                      <TableCell sx={{ fontWeight: 700 }}>Repasse ADM</TableCell>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {parcelasFiltradas.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={podeVerFinanceiro ? 5 : 4} align="center" sx={{ py: 4 }}>
                        <Typography variant="body2" color="text.secondary">
                          Nenhuma parcela encontrada para este filtro.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    parcelasFiltradas.map((p) => (
                      <TableRow key={p.id} hover>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {p.pac} · {p.numeroParcela}/{p.totalParcelas}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {formatarChaveMesExibicao(p.mesChave)} · {p.segmento}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>
                          {formatarData(p.dataVencimento)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                          {formatarMoeda(p.valorParcela)}
                        </TableCell>
                        <TableCell>{renderChipStatusParcela(p.statusEfetivo)}</TableCell>
                        {podeVerFinanceiro && (
                          <TableCell>
                            <Chip
                              label={
                                p.recebida
                                  ? `Recebida (${formatarMoeda(p.comissaoGerada)})`
                                  : p.statusEfetivo === 'Paga'
                                    ? 'Aguardando ADM'
                                    : 'Prevista'
                              }
                              size="small"
                              color={p.recebida ? 'info' : p.statusEfetivo === 'Paga' ? 'warning' : 'default'}
                              variant={p.recebida ? 'filled' : 'outlined'}
                              sx={{ fontWeight: 600 }}
                            />
                          </TableCell>
                        )}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}

        {aba === 'dados' && (
          <Paper
            component="form"
            onSubmit={modoSomenteLeitura ? (e: React.FormEvent) => e.preventDefault() : handleSalvarDados}
            variant="outlined"
            sx={{ p: 2.25, borderRadius: '10px' }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                  Perfil CRM e Dados Cadastrais
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {modoSomenteLeitura
                    ? 'Visualização somente consulta dos dados cadastrais do cliente.'
                    : 'Dados completos sincronizados entre cadastro de clientes e pipeline comercial.'}
                </Typography>
              </Box>
            </Box>

            <Box sx={modoSomenteLeitura ? { pointerEvents: 'none', opacity: 0.85 } : undefined}>
              <ClienteFormFields
                key={cliente.id}
                values={formValues}
                onChange={(next) => {
                  if (modoSomenteLeitura) return;
                  setFormValues(next);
                  if (Object.keys(formErrors).length > 0) setFormErrors({});
                }}
                errors={formErrors}
                vendedores={vendedores}
                isVendedor={isVendedorLogado}
                vendedorLabel="Corretor Responsável"
                telefoneObrigatorio={false}
                showCriarOportunidade={false}
                defaultExpandedDetalhes={true}
              />
            </Box>

            {!modoSomenteLeitura && (
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2.25 }}>
                <Button
                  type="submit"
                  variant="contained"
                  startIcon={<SaveIcon />}
                  sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 700 }}
                >
                  Salvar Alterações
                </Button>
              </Box>
            )}
          </Paper>
        )}
      </Box>
    </Drawer>
  );
};
