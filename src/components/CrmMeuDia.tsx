import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  Grid,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CloseIcon from '@mui/icons-material/Close';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import FlagIcon from '@mui/icons-material/Flag';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import ScheduleIcon from '@mui/icons-material/Schedule';
import SearchIcon from '@mui/icons-material/Search';
import SendIcon from '@mui/icons-material/Send';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';

import type {
  Cliente,
  CrmAgendamento,
  CrmAutomacaoFilaItem,
  CrmGatilhoRegua,
  CrmIntegracaoAtendeCon,
  CrmInteracao,
  CrmOportunidade,
  CrmPrioridadeTarefa,
  CrmRegraAutomacao,
  CrmReguaDisparo,
  CrmStatusTarefa,
  CrmTarefa,
  CrmTipoTarefa,
  LancamentoVenda,
  Usuario,
  Vendedor,
} from '../types';
import { formatarChaveMesExibicao, formatarData, formatarMoeda } from '../utils/formatters';
import {
  calcularFilaReguaCarteira,
  dispararWebhookReguaN8n,
  estaDentroHorarioComercial,
  type ItemFilaRegua,
} from '../services/crmService';
import { AgendamentosPanel } from './AgendamentosPanel';

export interface CrmMeuDiaProps {
  tarefas: CrmTarefa[];
  regrasRegua: CrmRegraAutomacao[];
  disparosRegua: CrmReguaDisparo[];
  vendas: LancamentoVenda[];
  clientes: Cliente[];
  oportunidades: CrmOportunidade[];
  vendedores: Vendedor[];
  empresaAtivaId: string;
  usuarioLogado: Usuario | null;
  podeConfigurarRegua?: boolean;
  vendedorIdEfetivo?: string;
  usandoArmazenamentoLocal?: boolean;
  abaInicial?: 'agendamentos' | 'agenda' | 'regua' | 'tarefas';
  abrirModalNovaSignal?: number;
  clienteInicialModalId?: string | null;
  onSalvarTarefa: (tarefa: CrmTarefa) => void;
  onConcluirTarefa: (tarefa: CrmTarefa) => void;
  onExcluirTarefa: (id: string) => void;
  onSalvarRegraRegua?: (regra: CrmRegraAutomacao) => void;
  onRegistrarDisparoRegua: (disparo: CrmReguaDisparo) => void;
  onAdicionarInteracao: (interacao: CrmInteracao) => void;
  onAbrirCliente360: (clienteId?: string, clienteNome?: string) => void;
  onFeedback?: (msg: string, severity?: 'success' | 'info' | 'warning' | 'error') => void;
  // Props novas opcionais retrocompatíveis (Fase 2 — Agendamentos + Fila AtendeCon)
  agendamentos?: CrmAgendamento[];
  onSalvarAgendamento?: (ag: CrmAgendamento) => void;
  onExcluirAgendamento?: (id: string) => void;
  onRegistrarComparecimento?: (ag: CrmAgendamento) => void;
  onRegistrarNaoComparecimento?: (ag: CrmAgendamento) => void;
  filaAutomacao?: CrmAutomacaoFilaItem[];
  integracaoAtendeCon?: CrmIntegracaoAtendeCon | null;
  onAprovarEnviarFila?: (item: CrmAutomacaoFilaItem) => void;
  onDescartarItemFila?: (id: string) => void;
  onAbrirConfiguracoesAtendeCon?: () => void;
  modoSomenteLeitura?: boolean;
}

type AbaInterna = 'agendamentos' | 'tarefas';

const normalizarAbaInicial = (
  aba?: 'agendamentos' | 'agenda' | 'regua' | 'tarefas'
): AbaInterna => {
  if (aba === 'tarefas' || aba === 'regua') return 'tarefas';
  return 'agendamentos';
};

const TIPO_TAREFA_LABELS: Record<CrmTipoTarefa, string> = {
  follow_up: 'Follow-up',
  cobranca: 'Cobrança',
  pos_venda: 'Pós-Venda',
  reuniao: 'Reunião',
  ligacao: 'Ligação',
  whatsapp: 'WhatsApp',
  outro: 'Outro',
};

const PRIORIDADE_LABELS: Record<
  CrmPrioridadeTarefa,
  { label: string; color: 'default' | 'info' | 'warning' | 'error' }
> = {
  baixa: { label: 'Baixa', color: 'default' },
  media: { label: 'Média', color: 'info' },
  alta: { label: 'Alta', color: 'warning' },
  urgente: { label: 'Urgente', color: 'error' },
};

const GATILHO_LABELS: Record<CrmGatilhoRegua, string> = {
  parcela_vencer_3d: 'A vencer (D-3)',
  parcela_vencida_1d: 'Vencida (D+1 a D+6)',
  parcela_vencida_7d: 'Vencida Crítica (D+7+)',
  status_vai_atrasar: 'Pós-Venda: Vai Atrasar',
  status_vai_cancelar: 'Pós-Venda: Vai Cancelar',
  etapa_entrou: 'Funil: Entrada em Etapa',
  etapa_parado_dias: 'Funil: Parado na Etapa',
  agendamento_lembrete: 'Lembrete de Reunião',
  agendamento_nao_compareceu: 'Resgate Não-Comparecimento',
};

const GATILHOS_POS_VENDA: CrmGatilhoRegua[] = [
  'parcela_vencer_3d',
  'parcela_vencida_1d',
  'parcela_vencida_7d',
  'status_vai_atrasar',
  'status_vai_cancelar',
];

const getHojeISO = (): string => {
  const d = new Date();
  const a = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${a}-${m}-${dia}`;
};

const extrairDigitos = (tel?: string): string => (tel || '').replace(/\D/g, '');

export const CrmMeuDia: React.FC<CrmMeuDiaProps> = ({
  tarefas,
  regrasRegua,
  disparosRegua,
  vendas,
  clientes,
  oportunidades,
  vendedores,
  empresaAtivaId,
  usuarioLogado,
  podeConfigurarRegua = false,
  vendedorIdEfetivo,
  usandoArmazenamentoLocal = false,
  abaInicial = 'agendamentos',
  abrirModalNovaSignal = 0,
  clienteInicialModalId = null,
  onSalvarTarefa,
  onConcluirTarefa,
  onExcluirTarefa,
  onRegistrarDisparoRegua,
  onAdicionarInteracao,
  onAbrirCliente360,
  onFeedback,
  agendamentos = [],
  onSalvarAgendamento,
  onExcluirAgendamento,
  onRegistrarComparecimento,
  onRegistrarNaoComparecimento,
  filaAutomacao = [],
  integracaoAtendeCon = null,
  onAprovarEnviarFila,
  onDescartarItemFila,
  onAbrirConfiguracoesAtendeCon,
  modoSomenteLeitura = false,
}) => {
  const theme = useTheme();
  const hojeISO = getHojeISO();
  const isVendedor = usuarioLogado?.role === 'vendedor';
  const responsavelPadraoId = vendedorIdEfetivo || usuarioLogado?.vendedorId || usuarioLogado?.id || '';

  const [aba, setAba] = useState<AbaInterna>(() => normalizarAbaInicial(abaInicial));
  useEffect(() => {
    setAba(normalizarAbaInicial(abaInicial));
  }, [abaInicial]);

  // Filtros de Tarefas
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<'abertas' | 'concluidas' | 'todas'>('abertas');
  const [filtroTipo, setFiltroTipo] = useState<string>('todos');
  const [filtroResponsavel, setFiltroResponsavel] = useState<string>('todos');

  // Filtros e expansões de Follow-ups / Pós-venda
  const [filtroGatilhoRegua, setFiltroGatilhoRegua] = useState<'todos' | CrmGatilhoRegua>('todos');
  const [disparandoKey, setDisparandoKey] = useState<string | null>(null);
  const [mostrarFilaPosVenda, setMostrarFilaPosVenda] = useState<boolean>(true);
  const [mostrarHistoricoDisparos, setMostrarHistoricoDisparos] = useState<boolean>(false);

  // Modal de Criar / Editar Tarefa
  const [modalOpen, setModalOpen] = useState(false);
  const [tarefaEditando, setTarefaEditando] = useState<CrmTarefa | null>(null);
  const [formTitulo, setFormTitulo] = useState('');
  const [formDescricao, setFormDescricao] = useState('');
  const [formTipo, setFormTipo] = useState<CrmTipoTarefa>('follow_up');
  const [formPrioridade, setFormPrioridade] = useState<CrmPrioridadeTarefa>('media');
  const [formDataVenc, setFormDataVenc] = useState(hojeISO);
  const [formHoraVenc, setFormHoraVenc] = useState('');
  const [formClienteId, setFormClienteId] = useState('');
  const [formOportunidadeId, setFormOportunidadeId] = useState('');
  const [formVendaId, setFormVendaId] = useState('');
  const [formResponsavelId, setFormResponsavelId] = useState('');

  const abrirModalNovaTarefa = (clienteIdPre?: string | null) => {
    if (modoSomenteLeitura) return;
    setTarefaEditando(null);
    setFormTitulo('');
    setFormDescricao('');
    setFormTipo('follow_up');
    setFormPrioridade('media');
    setFormDataVenc(hojeISO);
    setFormHoraVenc('');
    setFormClienteId(clienteIdPre || '');
    setFormOportunidadeId('');
    setFormVendaId('');
    setFormResponsavelId(responsavelPadraoId);
    setModalOpen(true);
  };

  const abrirModalEditarTarefa = (t: CrmTarefa) => {
    if (modoSomenteLeitura) return;
    setTarefaEditando(t);
    setFormTitulo(t.titulo);
    setFormDescricao(t.descricao || '');
    setFormTipo(t.tipo);
    setFormPrioridade(t.prioridade);
    setFormDataVenc(t.dataVencimento || hojeISO);
    setFormHoraVenc(t.horaVencimento || '');
    setFormClienteId(t.clienteId || '');
    setFormOportunidadeId(t.oportunidadeId || '');
    setFormVendaId(t.vendaId || '');
    setFormResponsavelId(t.responsavelId || '');
    setModalOpen(true);
  };

  useEffect(() => {
    if (!modoSomenteLeitura && abrirModalNovaSignal > 0) {
      setAba('tarefas');
      abrirModalNovaTarefa(clienteInicialModalId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrirModalNovaSignal, modoSomenteLeitura]);

  // Agendamentos de hoje (para badge da Aba 1)
  const qtdAgendamentosHoje = useMemo(() => {
    return agendamentos.filter((ag) => {
      if (ag.status === 'cancelado' || ag.status === 'remarcado') return false;
      if (vendedorIdEfetivo && ag.vendedorId && ag.vendedorId !== vendedorIdEfetivo) return false;
      const d = new Date(ag.inicioEm);
      if (Number.isNaN(d.getTime())) return ag.inicioEm.slice(0, 10) === hojeISO;
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return iso === hojeISO;
    }).length;
  }, [agendamentos, hojeISO, vendedorIdEfetivo]);

  // Fila de aprovação AtendeCon / WhatsApp pendente
  const filaAtendeConPendente = useMemo(
    () =>
      filaAutomacao.filter(
        (item) => item.status === 'pendente' || item.status === 'erro'
      ),
    [filaAutomacao]
  );

  const dentroHorarioComercial = useMemo(
    () => estaDentroHorarioComercial(integracaoAtendeCon),
    [integracaoAtendeCon]
  );

  // Fila de ação pós-venda calculada em tempo real da carteira
  const filaRegua = useMemo(
    () =>
      calcularFilaReguaCarteira({
        vendas,
        clientes,
        regras: regrasRegua,
        disparos: disparosRegua,
        tarefas,
        empresaAtivaId,
      }),
    [vendas, clientes, regrasRegua, disparosRegua, tarefas, empresaAtivaId]
  );

  const filaReguaFiltrada = useMemo(() => {
    if (filtroGatilhoRegua === 'todos') return filaRegua;
    return filaRegua.filter((item) => item.regra.gatilho === filtroGatilhoRegua);
  }, [filaRegua, filtroGatilhoRegua]);

  // KPIs de Tarefas
  const kpisAgenda = useMemo(() => {
    const d7 = new Date(`${hojeISO}T00:00:00`);
    d7.setDate(d7.getDate() + 7);
    const d7ISO = d7.toISOString().slice(0, 10);

    const d30Atras = new Date(`${hojeISO}T00:00:00`);
    d30Atras.setDate(d30Atras.getDate() - 30);
    const d30ISO = d30Atras.toISOString().slice(0, 10);

    let atrasadas = 0;
    let paraHoje = 0;
    let proximos7 = 0;
    let concluidas30d = 0;

    tarefas.forEach((t) => {
      if (t.status === 'concluida') {
        const dtConc = (t.concluidaEm || t.updatedAt || '').slice(0, 10);
        if (!dtConc || dtConc >= d30ISO) concluidas30d += 1;
        return;
      }
      if (t.status === 'cancelada') return;

      if (t.dataVencimento < hojeISO) atrasadas += 1;
      else if (t.dataVencimento === hojeISO) paraHoje += 1;
      else if (t.dataVencimento <= d7ISO) proximos7 += 1;
    });

    return { atrasadas, paraHoje, proximos7, concluidas30d };
  }, [tarefas, hojeISO]);

  // Tarefas filtradas
  const tarefasFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return tarefas
      .filter((t) => {
        if (filtroStatus === 'abertas' && (t.status === 'concluida' || t.status === 'cancelada')) {
          return false;
        }
        if (filtroStatus === 'concluidas' && t.status !== 'concluida') {
          return false;
        }
        if (filtroTipo !== 'todos' && t.tipo !== filtroTipo) return false;
        if (filtroResponsavel !== 'todos' && (t.responsavelId || '') !== filtroResponsavel) {
          return false;
        }
        if (termo) {
          const hit =
            t.titulo.toLowerCase().includes(termo) ||
            (t.clienteNome && t.clienteNome.toLowerCase().includes(termo)) ||
            (t.descricao && t.descricao.toLowerCase().includes(termo)) ||
            (t.responsavelNome && t.responsavelNome.toLowerCase().includes(termo));
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento));
  }, [tarefas, busca, filtroStatus, filtroTipo, filtroResponsavel]);

  const gruposAgenda = useMemo(() => {
    const atrasadas: CrmTarefa[] = [];
    const hoje: CrmTarefa[] = [];
    const futuras: CrmTarefa[] = [];
    tarefasFiltradas.forEach((t) => {
      if (t.dataVencimento < hojeISO) atrasadas.push(t);
      else if (t.dataVencimento === hojeISO) hoje.push(t);
      else futuras.push(t);
    });
    return { atrasadas, hoje, futuras };
  }, [tarefasFiltradas, hojeISO]);

  const handleSubmitTarefa = (e: React.FormEvent) => {
    e.preventDefault();
    if (modoSomenteLeitura) return;
    if (!formTitulo.trim()) {
      onFeedback?.('Informe o título da tarefa.', 'warning');
      return;
    }

    const clienteSel = clientes.find((c) => c.id === formClienteId);
    const vendSel = vendedores.find((v) => v.id === formResponsavelId);
    const responsavelNome =
      vendSel?.nome ||
      (usuarioLogado && (usuarioLogado.id === formResponsavelId || usuarioLogado.vendedorId === formResponsavelId)
        ? usuarioLogado.nome
        : tarefaEditando?.responsavelNome || usuarioLogado?.nome);

    const statusFinal: CrmStatusTarefa = tarefaEditando?.status || 'pendente';

    const tarefaSalva: CrmTarefa = {
      id: tarefaEditando?.id || `tsk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      empresaId: tarefaEditando?.empresaId || empresaAtivaId,
      clienteId: formClienteId || undefined,
      clienteNome: clienteSel?.nome || tarefaEditando?.clienteNome,
      oportunidadeId: formOportunidadeId || undefined,
      vendaId: formVendaId || undefined,
      responsavelId: formResponsavelId || usuarioLogado?.vendedorId || usuarioLogado?.id,
      responsavelNome,
      tipo: formTipo,
      titulo: formTitulo.trim(),
      descricao: formDescricao.trim() || undefined,
      prioridade: formPrioridade,
      status: statusFinal,
      dataVencimento: formDataVenc || hojeISO,
      horaVencimento: formHoraVenc.trim() || undefined,
      origemRegra: tarefaEditando?.origemRegra,
      chaveDeduplicacao: tarefaEditando?.chaveDeduplicacao,
      concluidaEm: tarefaEditando?.concluidaEm,
      createdAt: tarefaEditando?.createdAt,
    };

    onSalvarTarefa(tarefaSalva);
    setModalOpen(false);
    onFeedback?.(tarefaEditando ? 'Tarefa atualizada!' : 'Tarefa agendada no Meu Dia!', 'success');
  };

  const handleGerarTarefasDaCarteira = () => {
    if (modoSomenteLeitura) return;
    const elegiveis = filaRegua.filter(
      (item) =>
        !item.jaTemTarefaAberta &&
        (item.regra.canal === 'tarefa' || item.regra.canal === 'ambos')
    );

    if (elegiveis.length === 0) {
      onFeedback?.('Nenhuma nova tarefa pendente para gerar a partir da carteira.', 'info');
      return;
    }

    elegiveis.forEach((item) => {
      const cliNome = item.cliente?.nome || item.venda.cliente;
      const vendObj = vendedores.find(
        (v) => v.id === item.venda.vendedorId || v.nome === item.venda.vendedorNome
      );
      const tipo: CrmTipoTarefa =
        item.regra.gatilho === 'status_vai_atrasar' || item.regra.gatilho === 'status_vai_cancelar'
          ? 'pos_venda'
          : 'cobranca';
      const titulo =
        item.regra.gatilho === 'parcela_vencida_7d'
          ? `Resgate D+${item.diasAtraso || 7}: ${cliNome} (${item.venda.pac || 'S/ PAC'})`
          : item.regra.gatilho === 'parcela_vencida_1d'
            ? `Cobrança D+${item.diasAtraso || 1}: ${cliNome} (${item.venda.pac || 'S/ PAC'})`
            : item.regra.gatilho === 'status_vai_cancelar'
              ? `Retenção urgente: ${cliNome} (Vai Cancelar)`
              : `Acompanhar pós-venda: ${cliNome} (Vai Atrasar)`;

      onSalvarTarefa({
        id: `tsk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        empresaId: item.venda.empresaId || empresaAtivaId,
        clienteId: item.cliente?.id || item.venda.clienteId,
        clienteNome: cliNome,
        vendaId: item.venda.id,
        responsavelId: item.venda.vendedorId || vendObj?.id || usuarioLogado?.vendedorId,
        responsavelNome: item.venda.vendedorNome || vendObj?.nome || usuarioLogado?.nome,
        tipo,
        titulo,
        descricao: item.mensagemPronta,
        prioridade: item.prioridadeSugerida,
        status: 'pendente',
        dataVencimento: hojeISO,
        origemRegra: item.regra.codigo,
        chaveDeduplicacao: item.chaveDeduplicacao,
      });
    });

    onFeedback?.(`${elegiveis.length} tarefa(s) gerada(s) a partir da carteira!`, 'success');
  };

  const registrarEnvioManualWhatsApp = (item: ItemFilaRegua) => {
    const cliNome = item.cliente?.nome || item.venda.cliente;
    onRegistrarDisparoRegua({
      id: `dsp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      empresaId: item.venda.empresaId || empresaAtivaId,
      regraCodigo: item.regra.codigo,
      clienteId: item.cliente?.id || item.venda.clienteId,
      clienteNome: cliNome,
      vendaId: item.venda.id,
      mesChave: item.mesChave,
      telefone: item.telefone,
      canal: 'whatsapp_web',
      mensagem: item.mensagemPronta,
      status: 'enviado',
      provedor: 'whatsapp_link',
      respostaWebhook: 'Aberto no WhatsApp Web pelo operador',
      usuarioNome: usuarioLogado?.nome || 'Operador',
      disparadoEm: new Date().toISOString(),
    });

    const clienteIdReal = item.cliente?.id || item.venda.clienteId;
    if (clienteIdReal) {
      onAdicionarInteracao({
        id: `int_regua_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        empresaId: item.venda.empresaId || empresaAtivaId,
        clienteId: clienteIdReal,
        vendaId: item.venda.id,
        usuarioId: usuarioLogado?.id,
        usuarioNome: usuarioLogado?.nome || 'Operador',
        tipo: 'whatsapp',
        direcao: 'saida',
        resumo: `Régua (${item.regra.nome}) enviada via WhatsApp`,
        detalhes: item.mensagemPronta,
        ocorridoEm: new Date().toISOString(),
      });
    }
    onFeedback?.(`Disparo registrado na timeline de ${cliNome}.`, 'success');
  };

  const handleDispararN8nItem = async (item: ItemFilaRegua) => {
    if (modoSomenteLeitura) return;
    const webhookUrl = item.regra.webhookN8nUrl?.trim();
    if (!webhookUrl) {
      onFeedback?.('Configure a URL do Webhook n8n nesta regra antes de disparar.', 'warning');
      return;
    }
    if (!item.telefone) {
      onFeedback?.('Cliente sem telefone cadastrado para envio via n8n.', 'warning');
      return;
    }

    setDisparandoKey(item.chaveDeduplicacao);
    const cliNome = item.cliente?.nome || item.venda.cliente;
    const resultado = await dispararWebhookReguaN8n(webhookUrl, {
      regraCodigo: item.regra.codigo,
      gatilho: item.regra.gatilho,
      empresaId: item.venda.empresaId || empresaAtivaId,
      clienteId: item.cliente?.id || item.venda.clienteId,
      clienteNome: cliNome,
      telefone: extrairDigitos(item.telefone),
      vendaId: item.venda.id,
      pac: item.venda.pac || '',
      mesChave: item.mesChave || '',
      valorParcela: item.valorParcela,
      dataVencimento: item.dataVencimento || '',
      mensagem: item.mensagemPronta,
      operador: usuarioLogado?.nome || 'Sistema',
    });
    setDisparandoKey(null);

    onRegistrarDisparoRegua({
      id: `dsp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      empresaId: item.venda.empresaId || empresaAtivaId,
      regraCodigo: item.regra.codigo,
      clienteId: item.cliente?.id || item.venda.clienteId,
      clienteNome: cliNome,
      vendaId: item.venda.id,
      mesChave: item.mesChave,
      telefone: item.telefone,
      canal: 'n8n_webhook',
      mensagem: item.mensagemPronta,
      status: resultado.ok ? 'enviado' : 'erro',
      provedor: 'n8n',
      respostaWebhook: resultado.mensagem,
      usuarioNome: usuarioLogado?.nome || 'Sistema',
      disparadoEm: new Date().toISOString(),
    });

    const clienteIdReal = item.cliente?.id || item.venda.clienteId;
    if (resultado.ok && clienteIdReal) {
      onAdicionarInteracao({
        id: `int_n8n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        empresaId: item.venda.empresaId || empresaAtivaId,
        clienteId: clienteIdReal,
        vendaId: item.venda.id,
        usuarioId: usuarioLogado?.id,
        usuarioNome: usuarioLogado?.nome || 'Automação n8n',
        tipo: 'whatsapp',
        direcao: 'saida',
        resumo: `Régua automática "${item.regra.nome}" enviada via n8n`,
        detalhes: item.mensagemPronta,
        ocorridoEm: new Date().toISOString(),
      });
    }

    onFeedback?.(
      resultado.ok
        ? `Webhook n8n acionado para ${cliNome}!`
        : `Erro ao acionar n8n: ${resultado.mensagem}`,
      resultado.ok ? 'success' : 'error'
    );
  };

  const handleCriarTarefaItemRegua = (item: ItemFilaRegua) => {
    if (modoSomenteLeitura) return;
    const cliNome = item.cliente?.nome || item.venda.cliente;
    onSalvarTarefa({
      id: `tsk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      empresaId: item.venda.empresaId || empresaAtivaId,
      clienteId: item.cliente?.id || item.venda.clienteId,
      clienteNome: cliNome,
      vendaId: item.venda.id,
      responsavelId: item.venda.vendedorId || usuarioLogado?.vendedorId || usuarioLogado?.id,
      responsavelNome: item.venda.vendedorNome || usuarioLogado?.nome,
      tipo:
        item.regra.gatilho === 'status_vai_atrasar' || item.regra.gatilho === 'status_vai_cancelar'
          ? 'pos_venda'
          : 'cobranca',
      titulo: `${GATILHO_LABELS[item.regra.gatilho]}: ${cliNome} (${item.venda.pac || 'S/ PAC'})`,
      descricao: item.mensagemPronta,
      prioridade: item.prioridadeSugerida,
      status: 'pendente',
      dataVencimento: hojeISO,
      origemRegra: item.regra.codigo,
      chaveDeduplicacao: item.chaveDeduplicacao,
    });
    onFeedback?.(`Tarefa criada na agenda para ${cliNome}.`, 'success');
  };

  const handleAprovarItemFilaAtendeCon = (item: CrmAutomacaoFilaItem) => {
    if (modoSomenteLeitura) return;
    if (onAprovarEnviarFila) {
      onAprovarEnviarFila(item);
      return;
    }
    const digitos = extrairDigitos(item.telefone);
    if (digitos) {
      const fone = digitos.startsWith('55') ? digitos : `55${digitos}`;
      const url = `https://wa.me/${fone}?text=${encodeURIComponent(item.mensagem)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
      onFeedback?.(`WhatsApp aberto para ${item.clienteNome || 'o cliente'}.`, 'info');
    } else {
      navigator.clipboard?.writeText(item.mensagem);
      onFeedback?.('Cliente sem telefone; mensagem copiada para a área de transferência.', 'warning');
    }
  };

  const renderCardTarefa = (t: CrmTarefa) => {
    const concluida = t.status === 'concluida';
    const atrasada = !concluida && t.dataVencimento < hojeISO;
    const cliObj = clientes.find((c) => c.id === t.clienteId);
    const digitos = extrairDigitos(cliObj?.telefone);
    const whatsUrl = digitos
      ? `https://wa.me/${digitos.startsWith('55') ? digitos : `55${digitos}`}`
      : '';
    const prioCfg = PRIORIDADE_LABELS[t.prioridade] || PRIORIDADE_LABELS.media;

    return (
      <Paper
        key={t.id}
        variant="outlined"
        sx={{
          p: 1.75,
          borderRadius: '8px',
          borderColor: atrasada ? alpha(theme.palette.error.main, 0.5) : 'divider',
          bgcolor: concluida ? alpha(theme.palette.action.disabledBackground, 0.25) : 'background.paper',
          opacity: concluida ? 0.78 : 1,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
          <Tooltip title={modoSomenteLeitura ? (concluida ? 'Tarefa concluída' : 'Tarefa pendente') : (concluida ? 'Reabrir tarefa' : 'Marcar como concluída')}>
            <span>
              <IconButton
                size="small"
                color={concluida ? 'success' : atrasada ? 'error' : 'primary'}
                disabled={modoSomenteLeitura}
                onClick={() => {
                  if (!modoSomenteLeitura) onConcluirTarefa(t);
                }}
                sx={{ mt: -0.25 }}
              >
                {concluida ? <TaskAltIcon /> : <RadioButtonUncheckedIcon />}
              </IconButton>
            </span>
          </Tooltip>

          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography
                variant="subtitle2"
                sx={{
                  fontWeight: 700,
                  textDecoration: concluida ? 'line-through' : 'none',
                }}
              >
                {t.titulo}
              </Typography>
              <Chip
                label={TIPO_TAREFA_LABELS[t.tipo] || t.tipo}
                size="small"
                variant="outlined"
                sx={{ height: 20, fontSize: '0.68rem', fontWeight: 600, borderRadius: '6px' }}
              />
              <Chip
                icon={<FlagIcon sx={{ fontSize: '0.85rem !important' }} />}
                label={prioCfg.label}
                size="small"
                color={prioCfg.color}
                variant={t.prioridade === 'urgente' ? 'filled' : 'outlined'}
                sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700, borderRadius: '6px' }}
              />
              {t.origemRegra && (
                <Chip
                  label="Automática"
                  size="small"
                  color="secondary"
                  variant="outlined"
                  sx={{ height: 20, fontSize: '0.66rem', fontWeight: 700, borderRadius: '6px' }}
                />
              )}
            </Box>

            {t.descricao && (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mt: 0.5, whiteSpace: 'pre-line', fontSize: '0.82rem' }}
              >
                {t.descricao}
              </Typography>
            )}

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mt: 1 }}>
              <Typography
                variant="caption"
                sx={{
                  fontWeight: 700,
                  color: atrasada ? 'error.main' : 'text.secondary',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                Venc.: {formatarData(t.dataVencimento)}
                {t.horaVencimento ? ` às ${t.horaVencimento}` : ''}
                {atrasada ? ' · Atrasada' : t.dataVencimento === hojeISO && !concluida ? ' · Hoje' : ''}
              </Typography>

              {(t.clienteId || t.clienteNome) && (
                <Button
                  size="small"
                  variant="text"
                  onClick={() => onAbrirCliente360(t.clienteId, t.clienteNome)}
                  sx={{ p: 0, minWidth: 0, fontSize: '0.75rem', fontWeight: 700, textTransform: 'none' }}
                >
                  Cliente: {t.clienteNome || 'Abrir 360°'}
                </Button>
              )}

              {t.responsavelNome && (
                <Typography variant="caption" color="text.secondary">
                  Resp.: {t.responsavelNome}
                </Typography>
              )}
            </Box>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
            {whatsUrl && (
              <Tooltip title="Abrir WhatsApp do cliente">
                <IconButton
                  size="small"
                  color="success"
                  component="a"
                  href={whatsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <WhatsAppIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {!modoSomenteLeitura && (
              <>
                <Tooltip title="Editar tarefa">
                  <IconButton size="small" onClick={() => abrirModalEditarTarefa(t)}>
                    <EditIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Excluir tarefa">
                  <IconButton
                    size="small"
                    color="error"
                    onClick={() => {
                      onExcluirTarefa(t.id);
                      onFeedback?.('Tarefa excluída.', 'info');
                    }}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </>
            )}
          </Box>
        </Box>
      </Paper>
    );
  };

  const renderGrupoAgenda = (titulo: string, lista: CrmTarefa[], destaque?: 'error' | 'primary') => {
    if (lista.length === 0) return null;
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography
            variant="overline"
            sx={{
              fontWeight: 800,
              letterSpacing: '0.6px',
              color:
                destaque === 'error'
                  ? 'error.main'
                  : destaque === 'primary'
                    ? 'primary.main'
                    : 'text.secondary',
            }}
          >
            {titulo}
          </Typography>
          <Chip
            label={lista.length}
            size="small"
            color={destaque || 'default'}
            sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700, borderRadius: '6px' }}
          />
        </Box>
        {lista.map(renderCardTarefa)}
      </Box>
    );
  };

  const oportunidadesAbertasCliente = useMemo(
    () => oportunidades.filter((o) => !formClienteId || o.clienteId === formClienteId),
    [oportunidades, formClienteId]
  );

  const contratosCliente = useMemo(
    () =>
      vendas.filter(
        (v) => !v.isVendaEspelho && (!formClienteId || v.clienteId === formClienteId)
      ),
    [vendas, formClienteId]
  );

  const badgeTarefasFollowups =
    kpisAgenda.atrasadas + kpisAgenda.paraHoje + filaAtendeConPendente.length;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, pb: 4 }}>
      {usandoArmazenamentoLocal && (
        <Alert severity="info" sx={{ borderRadius: '8px' }}>
          <strong>Modo local temporário para Agenda & Follow-ups:</strong> execute a migration{' '}
          <code>supabase/migrations/20261211_crm_evolucao_completa.sql</code> no SQL Editor do
          Supabase para sincronizar agendamentos, fila AtendeCon e tarefas na nuvem.
        </Alert>
      )}

      {/* Abas superiores limpas + Link discreto de Configuração AtendeCon & Regras */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 1.5,
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          <Tabs value={aba} onChange={(_, val) => setAba(val)}>
            <Tab
              value="agendamentos"
              icon={<CalendarMonthIcon fontSize="small" />}
              iconPosition="start"
              label={`Agendamentos (${qtdAgendamentosHoje} hoje)`}
              sx={{ textTransform: 'none', fontWeight: 700 }}
            />
            <Tab
              value="tarefas"
              icon={<TaskAltIcon fontSize="small" />}
              iconPosition="start"
              label={`Tarefas & Follow-ups (${badgeTarefasFollowups})`}
              sx={{ textTransform: 'none', fontWeight: 700 }}
            />
          </Tabs>
          {modoSomenteLeitura && (
            <Chip label="Somente Leitura" size="small" variant="outlined" sx={{ fontWeight: 600 }} />
          )}
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pb: { xs: 1, sm: 0.5 } }}>
          {!modoSomenteLeitura && podeConfigurarRegua && onAbrirConfiguracoesAtendeCon && (
            <Button
              size="small"
              variant="text"
              color="inherit"
              startIcon={<SettingsOutlinedIcon sx={{ fontSize: 16 }} />}
              onClick={onAbrirConfiguracoesAtendeCon}
              sx={{
                color: 'text.secondary',
                fontSize: '0.78rem',
                fontWeight: 600,
                textTransform: 'none',
                borderRadius: '6px',
                '&:hover': { color: 'primary.main' },
              }}
            >
              Configurar AtendeCon & Regras
            </Button>
          )}
          {!modoSomenteLeitura && aba === 'tarefas' && (
            <>
              <Button
                size="small"
                variant="outlined"
                startIcon={<AutoFixHighIcon />}
                onClick={handleGerarTarefasDaCarteira}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
              >
                Gerar Tarefas da Carteira
              </Button>
              <Button
                size="small"
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => abrirModalNovaTarefa(null)}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 700 }}
              >
                Nova Tarefa
              </Button>
            </>
          )}
        </Box>
      </Box>

      {/* ABA 1 (PADRÃO): AGENDAMENTOS */}
      {aba === 'agendamentos' && (
        <AgendamentosPanel
          agendamentos={agendamentos}
          clientes={clientes}
          oportunidades={oportunidades}
          vendedores={vendedores}
          empresaAtivaId={empresaAtivaId}
          usuarioLogado={usuarioLogado}
          vendedorIdEfetivo={vendedorIdEfetivo}
          modoSomenteLeitura={modoSomenteLeitura}
          onSalvarAgendamento={modoSomenteLeitura ? undefined : onSalvarAgendamento}
          onExcluirAgendamento={modoSomenteLeitura ? undefined : onExcluirAgendamento}
          onRegistrarComparecimento={modoSomenteLeitura ? undefined : onRegistrarComparecimento}
          onRegistrarNaoComparecimento={modoSomenteLeitura ? undefined : onRegistrarNaoComparecimento}
          onAbrirCliente360={onAbrirCliente360}
          onFeedback={onFeedback}
        />
      )}

      {/* ABA 2: TAREFAS & FOLLOW-UPS (UNIFICADO: FILA AtendeCon + TAREFAS + PÓS-VENDA) */}
      {aba === 'tarefas' && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          {/* KPIs */}
          <Grid container spacing={1.5}>
            <Grid size={{ xs: 6, md: 3 }}>
              <Card variant="outlined" sx={{ borderRadius: '8px' }}>
                <CardContent sx={{ py: 1.75, '&:last-child': { pb: 1.75 } }}>
                  <Typography variant="caption" color="error.main" sx={{ fontWeight: 700 }}>
                    ATRASADAS
                  </Typography>
                  <Typography
                    variant="h4"
                    sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: 'error.main', mt: 0.25 }}
                  >
                    {kpisAgenda.atrasadas}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Card variant="outlined" sx={{ borderRadius: '8px' }}>
                <CardContent sx={{ py: 1.75, '&:last-child': { pb: 1.75 } }}>
                  <Typography variant="caption" color="primary.main" sx={{ fontWeight: 700 }}>
                    TAREFAS HOJE
                  </Typography>
                  <Typography
                    variant="h4"
                    sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: 'primary.main', mt: 0.25 }}
                  >
                    {kpisAgenda.paraHoje}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Card variant="outlined" sx={{ borderRadius: '8px' }}>
                <CardContent sx={{ py: 1.75, '&:last-child': { pb: 1.75 } }}>
                  <Typography variant="caption" color="success.main" sx={{ fontWeight: 700 }}>
                    FILA WHATSAPP / AtendeCon
                  </Typography>
                  <Typography
                    variant="h4"
                    sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: 'success.main', mt: 0.25 }}
                  >
                    {filaAtendeConPendente.length}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Card variant="outlined" sx={{ borderRadius: '8px' }}>
                <CardContent sx={{ py: 1.75, '&:last-child': { pb: 1.75 } }}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                    CONCLUÍDAS (30D)
                  </Typography>
                  <Typography
                    variant="h4"
                    sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.25 }}
                  >
                    {kpisAgenda.concluidas30d}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* BLOCO 1: FILA DE APROVAÇÃO EM 1 CLIQUE (FOLLOW-UPS AtendeCon / WHATSAPP) */}
          <Paper
            variant="outlined"
            sx={{
              borderRadius: '10px',
              overflow: 'hidden',
              borderColor:
                filaAtendeConPendente.length > 0
                  ? alpha(theme.palette.success.main, 0.45)
                  : 'divider',
            }}
          >
            <Box
              sx={{
                px: 2,
                py: 1.5,
                borderBottom: 1,
                borderColor: 'divider',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 1,
                bgcolor:
                  filaAtendeConPendente.length > 0
                    ? alpha(theme.palette.success.main, 0.05)
                    : 'transparent',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <WhatsAppIcon sx={{ fontSize: 20, color: 'success.main' }} />
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  Fila de Follow-ups WhatsApp / AtendeCon
                </Typography>
                <Chip
                  size="small"
                  label={`${filaAtendeConPendente.length} pendente${filaAtendeConPendente.length === 1 ? '' : 's'}`}
                  color={filaAtendeConPendente.length > 0 ? 'success' : 'default'}
                  sx={{ height: 21, fontSize: '0.7rem', fontWeight: 700, borderRadius: '6px' }}
                />
                {integracaoAtendeCon?.ativo ? (
                  <Chip
                    size="small"
                    variant="outlined"
                    color={dentroHorarioComercial ? 'success' : 'warning'}
                    label={
                      dentroHorarioComercial
                        ? `${integracaoAtendeCon.provedor.toUpperCase()} ativo · Horário comercial`
                        : `Fora do horário (${integracaoAtendeCon.horarioInicio || '08:00'}–${integracaoAtendeCon.horarioFim || '19:00'})`
                    }
                    sx={{ height: 21, fontSize: '0.68rem', fontWeight: 600, borderRadius: '6px' }}
                  />
                ) : (
                  <Chip
                    size="small"
                    variant="outlined"
                    label="Envio assistido (WhatsApp Web)"
                    sx={{ height: 21, fontSize: '0.68rem', fontWeight: 600, borderRadius: '6px' }}
                  />
                )}
              </Box>
              <Typography variant="caption" color="text.secondary">
                Mensagens sugeridas automaticamente pelo funil e agendamentos para aprovação em 1 clique.
              </Typography>
            </Box>

            {filaAtendeConPendente.length === 0 ? (
              <Box sx={{ px: 2.5, py: 2.25 }}>
                <Typography variant="body2" color="text.secondary">
                  Nenhuma mensagem pendente de aprovação na fila AtendeCon/WhatsApp no momento.
                </Typography>
              </Box>
            ) : (
              <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                {filaAtendeConPendente.map((item) => (
                  <Paper
                    key={item.id}
                    variant="outlined"
                    sx={{
                      p: 1.5,
                      borderRadius: '8px',
                      borderColor:
                        item.status === 'erro'
                          ? alpha(theme.palette.error.main, 0.5)
                          : 'divider',
                      display: 'flex',
                      flexDirection: { xs: 'column', md: 'row' },
                      alignItems: { xs: 'stretch', md: 'center' },
                      justifyContent: 'space-between',
                      gap: 1.5,
                    }}
                  >
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        {item.clienteId ? (
                          <Button
                            size="small"
                            variant="text"
                            onClick={() => onAbrirCliente360(item.clienteId, item.clienteNome)}
                            sx={{ p: 0, minWidth: 0, fontWeight: 700, textTransform: 'none' }}
                          >
                            {item.clienteNome || 'Cliente'}
                          </Button>
                        ) : (
                          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            {item.clienteNome || 'Cliente'}
                          </Typography>
                        )}
                        <Chip
                          size="small"
                          variant="outlined"
                          label={item.regraCodigo}
                          sx={{ height: 20, fontSize: '0.67rem', fontWeight: 600, borderRadius: '6px' }}
                        />
                        {item.telefone ? (
                          <Typography variant="caption" color="text.secondary">
                            {item.telefone}
                          </Typography>
                        ) : (
                          <Chip
                            size="small"
                            color="warning"
                            variant="outlined"
                            label="Sem telefone"
                            sx={{ height: 20, fontSize: '0.66rem', borderRadius: '6px' }}
                          />
                        )}
                        {item.status === 'erro' && (
                          <Chip
                            size="small"
                            color="error"
                            label={`Erro: ${item.erroDetalhe || 'Falha no disparo'}`}
                            sx={{ height: 20, fontSize: '0.66rem', borderRadius: '6px' }}
                          />
                        )}
                      </Box>
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ mt: 0.65, fontSize: '0.82rem', whiteSpace: 'pre-line' }}
                      >
                        {item.mensagem}
                      </Typography>
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
                      <Tooltip title="Copiar texto">
                        <IconButton
                          size="small"
                          onClick={() => {
                            navigator.clipboard?.writeText(item.mensagem);
                            onFeedback?.('Mensagem copiada!', 'success');
                          }}
                        >
                          <ContentCopyIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      {!modoSomenteLeitura && (
                        <>
                          <Button
                            size="small"
                            variant="contained"
                            color="success"
                            startIcon={<SendIcon sx={{ fontSize: '15px !important' }} />}
                            onClick={() => handleAprovarItemFilaAtendeCon(item)}
                            sx={{
                              borderRadius: '6px',
                              fontWeight: 700,
                              fontSize: '0.76rem',
                              textTransform: 'none',
                            }}
                          >
                            Aprovar & Enviar
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            color="inherit"
                            startIcon={<CloseIcon sx={{ fontSize: '15px !important' }} />}
                            onClick={() => {
                              onDescartarItemFila?.(item.id);
                              onFeedback?.('Item descartado da fila.', 'info');
                            }}
                            sx={{
                              borderRadius: '6px',
                              borderColor: 'divider',
                              fontWeight: 600,
                              fontSize: '0.76rem',
                              textTransform: 'none',
                            }}
                          >
                            Descartar
                          </Button>
                        </>
                      )}
                    </Box>
                  </Paper>
                ))}
              </Box>
            )}
          </Paper>

          {/* BLOCO 2: LISTA DE TAREFAS DIÁRIAS */}
          <Paper variant="outlined" sx={{ p: 2, borderRadius: '10px' }}>
            <Grid container spacing={1.5} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 12, md: 4 }}>
                <TextField
                  size="small"
                  fullWidth
                  placeholder="Buscar tarefa, cliente ou responsável..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon fontSize="small" color="action" />
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4, md: 2.5 }}>
                <FormControl size="small" fullWidth>
                  <InputLabel>Status</InputLabel>
                  <Select
                    label="Status"
                    value={filtroStatus}
                    onChange={(e) => setFiltroStatus(e.target.value as 'abertas' | 'concluidas' | 'todas')}
                  >
                    <MenuItem value="abertas">Abertas</MenuItem>
                    <MenuItem value="concluidas">Concluídas</MenuItem>
                    <MenuItem value="todas">Todas</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 6, sm: 4, md: 2.5 }}>
                <FormControl size="small" fullWidth>
                  <InputLabel>Tipo</InputLabel>
                  <Select
                    label="Tipo"
                    value={filtroTipo}
                    onChange={(e) => setFiltroTipo(e.target.value)}
                  >
                    <MenuItem value="todos">Todos os tipos</MenuItem>
                    {Object.entries(TIPO_TAREFA_LABELS).map(([k, label]) => (
                      <MenuItem key={k} value={k}>
                        {label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              {!isVendedor && !vendedorIdEfetivo && (
                <Grid size={{ xs: 6, sm: 4, md: 3 }}>
                  <FormControl size="small" fullWidth>
                    <InputLabel>Responsável</InputLabel>
                    <Select
                      label="Responsável"
                      value={filtroResponsavel}
                      onChange={(e) => setFiltroResponsavel(e.target.value)}
                    >
                      <MenuItem value="todos">Toda a equipe</MenuItem>
                      {vendedores.map((v) => (
                        <MenuItem key={v.id} value={v.id}>
                          {v.nome}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
              )}
            </Grid>
          </Paper>

          {tarefasFiltradas.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', borderRadius: '10px' }}>
              <ScheduleIcon sx={{ fontSize: 38, color: 'text.disabled', mb: 1 }} />
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Nenhuma tarefa para este filtro
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: modoSomenteLeitura ? 0 : 2 }}>
                {modoSomenteLeitura
                  ? 'Nenhuma tarefa registrada para os filtros selecionados.'
                  : 'Crie um follow-up manual ou clique em “Gerar Tarefas da Carteira” para puxar cobranças e alertas de pós-venda automaticamente.'}
              </Typography>
              {!modoSomenteLeitura && (
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => abrirModalNovaTarefa(null)}
                  sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 700 }}
                >
                  Agendar Primeira Tarefa
                </Button>
              )}
            </Paper>
          ) : filtroStatus === 'abertas' ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              {renderGrupoAgenda('Atrasadas', gruposAgenda.atrasadas, 'error')}
              {renderGrupoAgenda('Para Hoje', gruposAgenda.hoje, 'primary')}
              {renderGrupoAgenda('Próximos Dias', gruposAgenda.futuras)}
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
              {tarefasFiltradas.map(renderCardTarefa)}
            </Box>
          )}

          {/* BLOCO 3: FILA DE COBRANÇA & PÓS-VENDA (CARTEIRA) */}
          <Paper variant="outlined" sx={{ borderRadius: '10px', overflow: 'hidden' }}>
            <Box
              sx={{
                p: 2,
                borderBottom: mostrarFilaPosVenda ? 1 : 0,
                borderColor: 'divider',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 1.5,
              }}
            >
              <Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    Fila de Cobrança & Pós-Venda (Carteira)
                  </Typography>
                  <Chip
                    size="small"
                    label={filaRegua.length}
                    color={filaRegua.length > 0 ? 'warning' : 'default'}
                    sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700, borderRadius: '6px' }}
                  />
                </Box>
                <Typography variant="caption" color="text.secondary">
                  Clientes detectados automaticamente por vencimento, atraso ou risco de cancelamento.
                </Typography>
              </Box>
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                endIcon={mostrarFilaPosVenda ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                onClick={() => setMostrarFilaPosVenda((prev) => !prev)}
                sx={{ borderRadius: '6px', borderColor: 'divider', textTransform: 'none', fontWeight: 600 }}
              >
                {mostrarFilaPosVenda ? 'Recolher fila' : 'Ver fila pós-venda'}
              </Button>
            </Box>

            <Collapse in={mostrarFilaPosVenda}>
              <Box
                sx={{
                  px: 2,
                  py: 1.25,
                  borderBottom: 1,
                  borderColor: 'divider',
                  display: 'flex',
                  gap: 0.75,
                  flexWrap: 'wrap',
                }}
              >
                <Chip
                  label={`Todos (${filaRegua.length})`}
                  size="small"
                  clickable
                  color={filtroGatilhoRegua === 'todos' ? 'primary' : 'default'}
                  variant={filtroGatilhoRegua === 'todos' ? 'filled' : 'outlined'}
                  onClick={() => setFiltroGatilhoRegua('todos')}
                  sx={{ borderRadius: '6px' }}
                />
                {GATILHOS_POS_VENDA.map((g) => {
                  const qtd = filaRegua.filter((f) => f.regra.gatilho === g).length;
                  return (
                    <Chip
                      key={g}
                      label={`${GATILHO_LABELS[g]} (${qtd})`}
                      size="small"
                      clickable
                      color={filtroGatilhoRegua === g ? 'primary' : 'default'}
                      variant={filtroGatilhoRegua === g ? 'filled' : 'outlined'}
                      onClick={() => setFiltroGatilhoRegua(g)}
                      sx={{ borderRadius: '6px' }}
                    />
                  );
                })}
              </Box>

              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ bgcolor: alpha(theme.palette.text.primary, 0.03) }}>
                      <TableCell sx={{ fontWeight: 700 }}>Cliente / PAC</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Gatilho / Regra</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Vencimento / Atraso</TableCell>
                      <TableCell sx={{ fontWeight: 700 }} align="right">
                        Parcela
                      </TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Último Disparo</TableCell>
                      <TableCell sx={{ fontWeight: 700 }} align="right">
                        Ações 1-Clique
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filaReguaFiltrada.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} align="center" sx={{ py: 3.5 }}>
                          <Typography variant="body2" color="text.secondary">
                            Nenhum cliente enquadrado neste gatilho no momento.
                          </Typography>
                        </TableCell>
                      </TableRow>
                    ) : (
                      filaReguaFiltrada.map((item) => {
                        const cliNome = item.cliente?.nome || item.venda.cliente;
                        const prio = PRIORIDADE_LABELS[item.prioridadeSugerida];
                        return (
                          <TableRow key={item.chaveDeduplicacao} hover>
                            <TableCell>
                              <Button
                                size="small"
                                variant="text"
                                onClick={() => onAbrirCliente360(item.cliente?.id || item.venda.clienteId, cliNome)}
                                sx={{ p: 0, minWidth: 0, fontWeight: 700, textAlign: 'left', textTransform: 'none' }}
                              >
                                {cliNome}
                              </Button>
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                {item.venda.pac ? `PAC ${item.venda.pac}` : 'Sem PAC'}
                                {item.telefone ? ` · ${item.telefone}` : ' · Sem telefone'}
                              </Typography>
                            </TableCell>
                            <TableCell>
                              <Chip
                                label={GATILHO_LABELS[item.regra.gatilho]}
                                size="small"
                                color={prio.color}
                                variant={item.prioridadeSugerida === 'urgente' ? 'filled' : 'outlined'}
                                sx={{ fontWeight: 700, fontSize: '0.7rem', borderRadius: '6px' }}
                              />
                            </TableCell>
                            <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>
                              {item.dataVencimento ? formatarData(item.dataVencimento) : 'Pós-Venda'}
                              {item.mesChave && (
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                  {item.numeroParcela ? `${item.numeroParcela}ª parc. · ` : ''}
                                  {formatarChaveMesExibicao(item.mesChave)}
                                  {item.diasAtraso && item.diasAtraso > 0 ? ` (${item.diasAtraso}d atraso)` : ''}
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                              {formatarMoeda(item.valorParcela)}
                            </TableCell>
                            <TableCell>
                              {item.ultimoDisparo ? (
                                <Chip
                                  icon={<CheckCircleIcon />}
                                  label={`${new Date(item.ultimoDisparo.disparadoEm).toLocaleDateString('pt-BR')} (${item.ultimoDisparo.canal})`}
                                  size="small"
                                  color={item.ultimoDisparo.status === 'enviado' ? 'success' : 'error'}
                                  variant="outlined"
                                  sx={{ fontSize: '0.68rem', borderRadius: '6px' }}
                                />
                              ) : (
                                <Typography variant="caption" color="text.secondary">
                                  Nunca enviado
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell align="right">
                              <Box sx={{ display: 'inline-flex', gap: 0.5, alignItems: 'center' }}>
                                {!modoSomenteLeitura && (
                                  <Tooltip
                                    title={
                                      item.whatsappUrl
                                        ? 'Abrir WhatsApp Web com mensagem pronta e registrar'
                                        : 'Cadastre um telefone no cliente para abrir o WhatsApp'
                                    }
                                  >
                                    <span>
                                      <IconButton
                                        size="small"
                                        color="success"
                                        disabled={!item.whatsappUrl}
                                        component="a"
                                        href={item.whatsappUrl || undefined}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={() => registrarEnvioManualWhatsApp(item)}
                                      >
                                        <WhatsAppIcon fontSize="small" />
                                      </IconButton>
                                    </span>
                                  </Tooltip>
                                )}
                                <Tooltip title="Copiar mensagem pronta">
                                  <IconButton
                                    size="small"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(item.mensagemPronta);
                                      onFeedback?.('Mensagem copiada!', 'success');
                                    }}
                                  >
                                    <ContentCopyIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                                {!modoSomenteLeitura && item.regra.webhookN8nUrl && (
                                  <Tooltip title="Disparar automação via Webhook n8n">
                                    <span>
                                      <IconButton
                                        size="small"
                                        color="primary"
                                        disabled={disparandoKey === item.chaveDeduplicacao || !item.telefone}
                                        onClick={() => handleDispararN8nItem(item)}
                                      >
                                        <SendIcon fontSize="small" />
                                      </IconButton>
                                    </span>
                                  </Tooltip>
                                )}
                                {!modoSomenteLeitura && (
                                  <Tooltip title={item.jaTemTarefaAberta ? 'Tarefa já aberta na agenda' : 'Criar tarefa no Meu Dia'}>
                                    <span>
                                      <IconButton
                                        size="small"
                                        disabled={item.jaTemTarefaAberta}
                                        onClick={() => handleCriarTarefaItemRegua(item)}
                                      >
                                        <AddIcon fontSize="small" />
                                      </IconButton>
                                    </span>
                                  </Tooltip>
                                )}
                              </Box>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </Collapse>
          </Paper>

          {/* Histórico recente de disparos (recolhível e discreto) */}
          {disparosRegua.length > 0 && (
            <Paper variant="outlined" sx={{ borderRadius: '10px', overflow: 'hidden' }}>
              <Box
                sx={{
                  px: 2,
                  py: 1.25,
                  borderBottom: mostrarHistoricoDisparos ? 1 : 0,
                  borderColor: 'divider',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  Histórico de Disparos Recentes ({disparosRegua.length})
                </Typography>
                <Button
                  size="small"
                  variant="text"
                  color="inherit"
                  endIcon={mostrarHistoricoDisparos ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                  onClick={() => setMostrarHistoricoDisparos((prev) => !prev)}
                  sx={{ textTransform: 'none', fontSize: '0.76rem', color: 'text.secondary' }}
                >
                  {mostrarHistoricoDisparos ? 'Ocultar' : 'Exibir'}
                </Button>
              </Box>
              <Collapse in={mostrarHistoricoDisparos}>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow sx={{ bgcolor: alpha(theme.palette.text.primary, 0.03) }}>
                        <TableCell sx={{ fontWeight: 700 }}>Data / Hora</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Cliente</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Regra / Canal</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Detalhe</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {disparosRegua.slice(0, 15).map((d) => (
                        <TableRow key={d.id} hover>
                          <TableCell sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                            {new Date(d.disparadoEm).toLocaleString('pt-BR', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>{d.clienteNome || '—'}</TableCell>
                          <TableCell>
                            <Typography variant="caption" sx={{ fontWeight: 600 }}>
                              {d.regraCodigo}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                              {d.canal} {d.usuarioNome ? `· ${d.usuarioNome}` : ''}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={d.status}
                              size="small"
                              color={d.status === 'enviado' ? 'success' : d.status === 'erro' ? 'error' : 'warning'}
                              variant="outlined"
                              sx={{ fontWeight: 700, borderRadius: '6px' }}
                            />
                          </TableCell>
                          <TableCell>
                            <Typography variant="caption" color="text.secondary">
                              {d.respostaWebhook || d.mensagem.slice(0, 80)}
                            </Typography>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Collapse>
            </Paper>
          )}
        </Box>
      )}

      {/* Dialog Criar / Editar Tarefa */}
      {!modoSomenteLeitura && (
      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        fullWidth
        maxWidth="sm"
        slotProps={{ paper: { sx: { borderRadius: '10px' } } }}
      >
        <Box component="form" onSubmit={handleSubmitTarefa}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {tarefaEditando ? 'Editar Tarefa / Follow-up' : 'Nova Tarefa no Meu Dia'}
          </DialogTitle>
          <Divider />
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
            <TextField
              label="Título da tarefa"
              placeholder="Ex: Retornar simulação 300k ou cobrar 2ª parcela"
              fullWidth
              required
              autoFocus
              value={formTitulo}
              onChange={(e) => setFormTitulo(e.target.value)}
            />

            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>Tipo</InputLabel>
                  <Select
                    label="Tipo"
                    value={formTipo}
                    onChange={(e) => setFormTipo(e.target.value as CrmTipoTarefa)}
                  >
                    {Object.entries(TIPO_TAREFA_LABELS).map(([k, label]) => (
                      <MenuItem key={k} value={k}>
                        {label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>Prioridade</InputLabel>
                  <Select
                    label="Prioridade"
                    value={formPrioridade}
                    onChange={(e) => setFormPrioridade(e.target.value as CrmPrioridadeTarefa)}
                  >
                    {Object.entries(PRIORIDADE_LABELS).map(([k, cfg]) => (
                      <MenuItem key={k} value={k}>
                        {cfg.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 7 }}>
                <TextField
                  size="small"
                  label="Data de Vencimento"
                  type="date"
                  fullWidth
                  required
                  value={formDataVenc}
                  onChange={(e) => setFormDataVenc(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Grid>
              <Grid size={{ xs: 5 }}>
                <TextField
                  size="small"
                  label="Horário (opcional)"
                  type="time"
                  fullWidth
                  value={formHoraVenc}
                  onChange={(e) => setFormHoraVenc(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Grid>
            </Grid>

            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>Cliente vinculado (opcional)</InputLabel>
                  <Select
                    label="Cliente vinculado (opcional)"
                    value={formClienteId}
                    onChange={(e) => {
                      setFormClienteId(e.target.value);
                      setFormOportunidadeId('');
                      setFormVendaId('');
                    }}
                  >
                    <MenuItem value="">
                      <em>Nenhum</em>
                    </MenuItem>
                    {clientes.map((c) => (
                      <MenuItem key={c.id} value={c.id}>
                        {c.nome}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <FormControl fullWidth size="small" disabled={isVendedor || Boolean(vendedorIdEfetivo)}>
                  <InputLabel>Responsável</InputLabel>
                  <Select
                    label="Responsável"
                    value={isVendedor || vendedorIdEfetivo ? responsavelPadraoId : formResponsavelId}
                    onChange={(e) => setFormResponsavelId(e.target.value)}
                  >
                    {!isVendedor && !vendedorIdEfetivo && (
                      <MenuItem value="">
                        <em>Eu mesmo ({usuarioLogado?.nome || 'Usuário'})</em>
                      </MenuItem>
                    )}
                    {vendedores.map((v) => (
                      <MenuItem key={v.id} value={v.id}>
                        {v.nome}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              {oportunidadesAbertasCliente.length > 0 && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Oportunidade (opcional)</InputLabel>
                    <Select
                      label="Oportunidade (opcional)"
                      value={formOportunidadeId}
                      onChange={(e) => setFormOportunidadeId(e.target.value)}
                    >
                      <MenuItem value="">
                        <em>Nenhuma</em>
                      </MenuItem>
                      {oportunidadesAbertasCliente.map((o) => (
                        <MenuItem key={o.id} value={o.id}>
                          {o.titulo}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
              )}

              {contratosCliente.length > 0 && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Contrato / PAC (opcional)</InputLabel>
                    <Select
                      label="Contrato / PAC (opcional)"
                      value={formVendaId}
                      onChange={(e) => setFormVendaId(e.target.value)}
                    >
                      <MenuItem value="">
                        <em>Nenhum</em>
                      </MenuItem>
                      {contratosCliente.map((v) => (
                        <MenuItem key={v.id} value={v.id}>
                          {v.pac ? `PAC ${v.pac}` : v.segmento} · {v.cliente}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
              )}
            </Grid>

            <TextField
              label="Observações / Script do contato"
              multiline
              rows={3}
              fullWidth
              value={formDescricao}
              onChange={(e) => setFormDescricao(e.target.value)}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="contained" sx={{ borderRadius: '8px', fontWeight: 700 }}>
              {tarefaEditando ? 'Salvar Alterações' : 'Agendar Tarefa'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
      )}
    </Box>
  );
};
