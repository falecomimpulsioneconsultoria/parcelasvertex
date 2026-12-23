import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  Tabs,
  Tab,
  Grid,
  Button,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Autocomplete,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  ToggleButton,
  ToggleButtonGroup,
  InputAdornment,
  Divider,
  useTheme,
  alpha,
} from '@mui/material';
import ViewKanbanIcon from '@mui/icons-material/ViewKanban';
import ViewListIcon from '@mui/icons-material/ViewList';
import CalculateIcon from '@mui/icons-material/Calculate';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import WhatshotIcon from '@mui/icons-material/Whatshot';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import PersonIcon from '@mui/icons-material/Person';

import type {
  Administradora,
  Cliente,
  CrmEtapaFunil,
  CrmOportunidade,
  CrmStatusOportunidade,
  CrmTemperatura,
  RegraMaster,
  SegmentoType,
  Usuario,
  Vendedor,
} from '../types';
import { formatarData, formatarMoeda } from '../utils/formatters';
import type { NovaVendaPreFill } from './NovaVenda';

interface CrmPipelineProps {
  etapas: CrmEtapaFunil[];
  oportunidades: CrmOportunidade[];
  clientes: Cliente[];
  vendedores: Vendedor[];
  regras: RegraMaster[];
  administradoras: Administradora[];
  empresaAtivaId: string;
  usuarioLogado: Usuario;
  vendedorIdEfetivo?: string;
  podeVerFinanceiro: boolean;
  podeEditarVendas: boolean;
  usandoArmazenamentoLocal: boolean;
  abrirModalNovaSignal?: number;
  clienteInicialModalId?: string | null;
  onSalvarOportunidade: (op: CrmOportunidade) => void;
  onOportunidadeMudouEtapa?: (op: CrmOportunidade, etapaAnteriorId?: string) => void;
  onExcluirOportunidade: (id: string) => void;
  onAdicionarCliente?: (cliente: Cliente) => void;
  onAbrirCliente360: (clienteId: string) => void;
  onConverterEmVenda: (dados: NovaVendaPreFill) => void;
  onFeedback: (msg: string, severity?: 'success' | 'info' | 'warning' | 'error') => void;
  modoSomenteLeitura?: boolean;
}

const extrairValorCru = (valorFormatado: string): number => {
  const apenasNumeros = valorFormatado.replace(/\D/g, '');
  return Number(apenasNumeros) / 100;
};

const formatarMascaraDinheiro = (valor: string): string => {
  let v = valor.replace(/\D/g, '');
  if (v.length === 0) return '';
  if (v.length <= 2) {
    v = ('00' + v).slice(-3);
  }
  const parteInteira = v.substring(0, v.length - 2).replace(/^0+/, '') || '0';
  const parteDecimal = v.substring(v.length - 2);
  const inteiraFormatada = parteInteira.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `R$ ${inteiraFormatada},${parteDecimal}`;
};

const numeroParaMascara = (num?: number): string => {
  if (!num || num <= 0) return '';
  return formatarMascaraDinheiro(String(Math.round(num * 100)));
};

const ORIGENS_OPORTUNIDADE = [
  'WhatsApp IA',
  'Indicação',
  'Tráfego Pago',
  'Base Atual',
  'Prospecção Ativa',
  'Manual',
];

const MOTIVOS_PERDA = [
  'Preço / Valor da parcela',
  'Desistiu do consórcio',
  'Fechou com concorrente',
  'Sem resposta / Sumiu',
  'Crédito incompatível',
  'Outro',
];

const TEMPERATURA_LABEL: Record<CrmTemperatura, { label: string; color: 'error' | 'warning' | 'info' }> = {
  quente: { label: 'Quente', color: 'error' },
  morno: { label: 'Morno', color: 'warning' },
  frio: { label: 'Frio', color: 'info' },
};

export const CrmPipeline: React.FC<CrmPipelineProps> = ({
  etapas,
  oportunidades,
  clientes,
  vendedores,
  regras,
  administradoras,
  empresaAtivaId,
  usuarioLogado,
  vendedorIdEfetivo,
  podeVerFinanceiro,
  podeEditarVendas,
  usandoArmazenamentoLocal,
  abrirModalNovaSignal = 0,
  clienteInicialModalId = null,
  onSalvarOportunidade,
  onOportunidadeMudouEtapa,
  onExcluirOportunidade,
  onAdicionarCliente,
  onAbrirCliente360,
  onConverterEmVenda,
  onFeedback,
  modoSomenteLeitura = false,
}) => {
  const theme = useTheme();
  const [aba, setAba] = useState<'funil' | 'simulador'>('funil');
  const [modoVisao, setModoVisao] = useState<'kanban' | 'lista'>('kanban');

  // Filtros do Funil
  const [busca, setBusca] = useState('');
  const [filtroVendedor, setFiltroVendedor] = useState<string>('Todos');
  const [filtroSegmento, setFiltroSegmento] = useState<string>('Todos');
  const [filtroTemperatura, setFiltroTemperatura] = useState<string>('Todas');
  const [filtroStatus, setFiltroStatus] = useState<'aberta' | 'todas' | 'ganha' | 'perdida'>('aberta');
  const [draggedOpId, setDraggedOpId] = useState<string | null>(null);

  // Modal Criar / Editar Oportunidade
  const [openOpDialog, setOpenOpDialog] = useState(false);
  const [editingOp, setEditingOp] = useState<CrmOportunidade | null>(null);
  const [clienteOp, setClienteOp] = useState<Cliente | null>(null);
  const [criandoClienteInline, setCriandoClienteInline] = useState(false);
  const [novoCliNome, setNovoCliNome] = useState('');
  const [novoCliTel, setNovoCliTel] = useState('');
  const [novoCliCpf, setNovoCliCpf] = useState('');
  const [tituloOp, setTituloOp] = useState('');
  const [vendedorIdOp, setVendedorIdOp] = useState('');
  const [etapaIdOp, setEtapaIdOp] = useState('');
  const [segmentoOp, setSegmentoOp] = useState<SegmentoType>('Imóveis');
  const [admIdOp, setAdmIdOp] = useState('');
  const [tabelaOp, setTabelaOp] = useState('');
  const [qtdParcelasOp, setQtdParcelasOp] = useState<number | ''>('');
  const [creditoMaskOp, setCreditoMaskOp] = useState('');
  const [parcelaMaskOp, setParcelaMaskOp] = useState('');
  const [origemOp, setOrigemOp] = useState('Manual');
  const [tempOp, setTempOp] = useState<CrmTemperatura>('morno');
  const [previsaoOp, setPrevisaoOp] = useState('');
  const [obsOp, setObsOp] = useState('');
  const [erroOp, setErroOp] = useState('');

  // Modal Perda
  const [opParaPerder, setOpParaPerder] = useState<CrmOportunidade | null>(null);
  const [motivoPerdaSelecionado, setMotivoPerdaSelecionado] = useState(MOTIVOS_PERDA[0]);
  const [motivoPerdaObs, setMotivoPerdaObs] = useState('');

  // Simulador Comercial (Aba 2)
  const [simCliente, setSimCliente] = useState<Cliente | null>(null);
  const [simSegmento, setSimSegmento] = useState<SegmentoType>('Imóveis');
  const [simAdmId, setSimAdmId] = useState('');
  const [simTabela, setSimTabela] = useState('');
  const [simQtdParcelas, setSimQtdParcelas] = useState<number | ''>('');
  const [simCreditoMask, setSimCreditoMask] = useState('R$ 300.000,00');
  const [simParcelaMask, setSimParcelaMask] = useState('');

  const empresaAlvo = empresaAtivaId || usuarioLogado.empresaId || 'emp_vertex';
  const isVendedor = usuarioLogado.role === 'vendedor';
  const vendedorPadraoOp = vendedorIdEfetivo || usuarioLogado.vendedorId || vendedores[0]?.id || '';

  const etapasOrdenadas = useMemo(() => {
    const daEmpresa = etapas.filter((e) => e.empresaId === empresaAlvo && e.ativo);
    const base = daEmpresa.length > 0 ? daEmpresa : etapas.filter((e) => e.ativo);
    return [...base].sort((a, b) => a.ordem - b.ordem);
  }, [etapas, empresaAlvo]);

  const etapasAbertas = useMemo(
    () => etapasOrdenadas.filter((e) => e.tipo === 'aberto'),
    [etapasOrdenadas]
  );

  const etapaGanho = useMemo(
    () => etapasOrdenadas.find((e) => e.tipo === 'ganho'),
    [etapasOrdenadas]
  );

  const etapaPerdido = useMemo(
    () => etapasOrdenadas.find((e) => e.tipo === 'perdido'),
    [etapasOrdenadas]
  );

  const abrirModalNovaOportunidade = (clientePresetId?: string | null) => {
    if (modoSomenteLeitura) return;
    setEditingOp(null);
    const preset = clientePresetId
      ? clientes.find((c) => c.id === clientePresetId) || null
      : null;
    setClienteOp(preset);
    setCriandoClienteInline(false);
    setNovoCliNome('');
    setNovoCliTel('');
    setNovoCliCpf('');
    setTituloOp(preset ? `Consórcio - ${preset.nome}` : '');
    setVendedorIdOp(vendedorPadraoOp);
    setEtapaIdOp(etapasAbertas[0]?.id || etapasOrdenadas[0]?.id || '');
    setSegmentoOp('Imóveis');
    setAdmIdOp('');
    setTabelaOp('');
    setQtdParcelasOp('');
    setCreditoMaskOp('');
    setParcelaMaskOp('');
    setOrigemOp('Manual');
    setTempOp('morno');
    setPrevisaoOp('');
    setObsOp('');
    setErroOp('');
    setOpenOpDialog(true);
  };

  useEffect(() => {
    if (!modoSomenteLeitura && abrirModalNovaSignal > 0) {
      setAba('funil');
      abrirModalNovaOportunidade(clienteInicialModalId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrirModalNovaSignal, modoSomenteLeitura]);

  const abrirModalEditar = (op: CrmOportunidade) => {
    if (modoSomenteLeitura) return;
    setEditingOp(op);
    setClienteOp(clientes.find((c) => c.id === op.clienteId) || null);
    setCriandoClienteInline(false);
    setTituloOp(op.titulo);
    setVendedorIdOp(op.vendedorId || '');
    setEtapaIdOp(op.etapaId);
    setSegmentoOp(op.segmento);
    setAdmIdOp(op.administradoraId || '');
    setTabelaOp(op.tabela || '');
    setQtdParcelasOp(op.qtdParcelas ?? '');
    setCreditoMaskOp(numeroParaMascara(op.valorCreditoEstimado));
    setParcelaMaskOp(numeroParaMascara(op.valorParcelaEstimado));
    setOrigemOp(op.origem || 'Manual');
    setTempOp(op.temperatura || 'morno');
    setPrevisaoOp(op.dataPrevisaoFechamento || '');
    setObsOp(op.observacoes || '');
    setErroOp('');
    setOpenOpDialog(true);
  };

  const handleCriarClienteInline = () => {
    if (modoSomenteLeitura || !onAdicionarCliente) return;
    if (!novoCliNome.trim()) {
      setErroOp('Informe o nome do novo cliente.');
      return;
    }
    const novo: Cliente = {
      id: `cli_${Date.now()}`,
      nome: novoCliNome.trim(),
      telefone: novoCliTel.trim() || undefined,
      cpfCnpj: novoCliCpf.trim() || undefined,
      empresaId: empresaAlvo,
      vendedorId: isVendedor ? (vendedorPadraoOp || undefined) : undefined,
      statusRelacionamento: 'lead',
      origem: origemOp,
      createdAt: new Date().toISOString(),
    };
    onAdicionarCliente(novo);
    setClienteOp(novo);
    if (!tituloOp.trim()) {
      setTituloOp(`Consórcio - ${novo.nome}`);
    }
    setCriandoClienteInline(false);
    setNovoCliNome('');
    setNovoCliTel('');
    setNovoCliCpf('');
    setErroOp('');
  };

  const tabelasParaModal = useMemo(
    () => Array.from(new Set(regras.filter((r) => r.segmento === segmentoOp).map((r) => r.tabela))),
    [regras, segmentoOp]
  );

  const parcelasParaModal = useMemo(
    () =>
      Array.from(
        new Set(
          regras
            .filter((r) => r.segmento === segmentoOp && r.tabela === tabelaOp)
            .map((r) => r.qtdParcelas)
        )
      ),
    [regras, segmentoOp, tabelaOp]
  );

  const handleSalvarModal = () => {
    if (modoSomenteLeitura) return;
    if (!clienteOp) {
      setErroOp('Selecione ou cadastre um cliente para a oportunidade.');
      return;
    }
    if (!tituloOp.trim()) {
      setErroOp('Informe um título para a oportunidade.');
      return;
    }
    const credito = extrairValorCru(creditoMaskOp);
    if (credito <= 0) {
      setErroOp('Informe o valor de crédito estimado.');
      return;
    }

    const etapaDestino = etapasOrdenadas.find((e) => e.id === etapaIdOp) || etapasAbertas[0];
    const etapaDestinoId = etapaDestino?.id || etapaIdOp;
    const etapaAnteriorId = editingOp?.etapaId;
    const mudouOuCriou = !editingOp || editingOp.etapaId !== etapaDestinoId;
    const agoraIso = new Date().toISOString();
    const statusDerivado: CrmStatusOportunidade =
      etapaDestino?.tipo === 'ganho'
        ? 'ganha'
        : etapaDestino?.tipo === 'perdido'
          ? 'perdida'
          : 'aberta';
    const vendedorObj = vendedores.find((v) => v.id === vendedorIdOp);
    const admObj = administradoras.find((a) => a.id === admIdOp);

    const payload: CrmOportunidade = {
      id: editingOp?.id || `opp_${Date.now()}`,
      empresaId: editingOp?.empresaId || empresaAlvo,
      clienteId: clienteOp.id,
      clienteNome: clienteOp.nome,
      vendedorId: vendedorIdOp || undefined,
      vendedorNome: vendedorObj?.nome || undefined,
      etapaId: etapaDestinoId,
      administradoraId: admIdOp || undefined,
      administradoraNome: admObj?.nome || undefined,
      tabela: tabelaOp || undefined,
      qtdParcelas: qtdParcelasOp !== '' ? Number(qtdParcelasOp) : undefined,
      titulo: tituloOp.trim(),
      segmento: segmentoOp,
      valorCreditoEstimado: credito,
      valorParcelaEstimado: extrairValorCru(parcelaMaskOp) || undefined,
      origem: origemOp,
      temperatura: tempOp,
      probabilidade:
        etapaDestino?.tipo === 'ganho'
          ? 100
          : etapaDestino?.tipo === 'perdido'
            ? 0
            : tempOp === 'quente'
              ? 75
              : tempOp === 'morno'
                ? 45
                : 20,
      dataPrevisaoFechamento: previsaoOp || undefined,
      status: statusDerivado,
      motivoPerda: editingOp?.motivoPerda,
      observacoes: obsOp.trim() || undefined,
      vendaGeradaId: editingOp?.vendaGeradaId,
      etapaAlteradaEm: mudouOuCriou
        ? agoraIso
        : editingOp?.etapaAlteradaEm || editingOp?.createdAt || agoraIso,
      createdAt: editingOp?.createdAt,
    };

    onSalvarOportunidade(payload);
    if (mudouOuCriou) {
      onOportunidadeMudouEtapa?.(payload, etapaAnteriorId);
    }
    onFeedback(editingOp ? 'Oportunidade atualizada.' : 'Oportunidade criada no funil.', 'success');
    setOpenOpDialog(false);
  };

  const moverParaEtapa = (op: CrmOportunidade, novaEtapaId: string) => {
    if (modoSomenteLeitura) return;
    const etapa = etapasOrdenadas.find((e) => e.id === novaEtapaId);
    if (!etapa) return;

    if (etapa.tipo === 'perdido') {
      setOpParaPerder(op);
      setMotivoPerdaSelecionado(MOTIVOS_PERDA[0]);
      setMotivoPerdaObs('');
      return;
    }

    if (etapa.tipo === 'ganho') {
      onConverterEmVenda({
        clienteId: op.clienteId,
        vendedorId: op.vendedorId,
        segmento: op.segmento,
        administradoraId: op.administradoraId,
        tabela: op.tabela,
        qtdParcelas: op.qtdParcelas,
        valorVenda: op.valorCreditoEstimado,
        valorParcela: op.valorParcelaEstimado,
        oportunidadeId: op.id,
      });
      return;
    }

    const etapaAnteriorId = op.etapaId;
    const mudouEtapa = etapaAnteriorId !== etapa.id;
    const opAtualizada: CrmOportunidade = {
      ...op,
      etapaId: etapa.id,
      status: 'aberta',
      motivoPerda: undefined,
      etapaAlteradaEm: mudouEtapa
        ? new Date().toISOString()
        : op.etapaAlteradaEm || new Date().toISOString(),
    };

    onSalvarOportunidade(opAtualizada);
    if (mudouEtapa) {
      onOportunidadeMudouEtapa?.(opAtualizada, etapaAnteriorId);
    }
    onFeedback(`Movido para "${etapa.nome}".`, 'info');
  };

  const confirmarPerda = () => {
    if (modoSomenteLeitura || !opParaPerder) return;
    const motivoFinal = motivoPerdaObs.trim()
      ? `${motivoPerdaSelecionado} — ${motivoPerdaObs.trim()}`
      : motivoPerdaSelecionado;

    const etapaAnteriorId = opParaPerder.etapaId;
    const novaEtapaId = etapaPerdido?.id || opParaPerder.etapaId;
    const opPerdida: CrmOportunidade = {
      ...opParaPerder,
      etapaId: novaEtapaId,
      status: 'perdida',
      probabilidade: 0,
      motivoPerda: motivoFinal,
      etapaAlteradaEm: new Date().toISOString(),
    };

    onSalvarOportunidade(opPerdida);
    if (etapaAnteriorId !== novaEtapaId) {
      onOportunidadeMudouEtapa?.(opPerdida, etapaAnteriorId);
    }
    setOpParaPerder(null);
    onFeedback('Oportunidade marcada como perdida.', 'warning');
  };

  const oportunidadesFiltradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return oportunidades.filter((op) => {
      if (filtroStatus !== 'todas' && op.status !== filtroStatus) return false;
      if (filtroVendedor !== 'Todos' && op.vendedorId !== filtroVendedor) return false;
      if (filtroSegmento !== 'Todos' && op.segmento !== filtroSegmento) return false;
      if (filtroTemperatura !== 'Todas' && op.temperatura !== filtroTemperatura) return false;
      if (t) {
        const cliNome = (op.clienteNome || clientes.find((c) => c.id === op.clienteId)?.nome || '').toLowerCase();
        const bateu =
          op.titulo.toLowerCase().includes(t) ||
          cliNome.includes(t) ||
          (op.vendedorNome || '').toLowerCase().includes(t) ||
          (op.administradoraNome || '').toLowerCase().includes(t);
        if (!bateu) return false;
      }
      return true;
    });
  }, [oportunidades, busca, filtroStatus, filtroVendedor, filtroSegmento, filtroTemperatura, clientes]);

  const kpisFunil = useMemo(() => {
    const abertas = oportunidades.filter((o) => o.status === 'aberta');
    const ganhas = oportunidades.filter((o) => o.status === 'ganha');
    const quentes = abertas.filter((o) => o.temperatura === 'quente');
    const vgvPipeline = abertas.reduce((acc, o) => acc + (o.valorCreditoEstimado || 0), 0);
    return {
      totalAbertas: abertas.length,
      vgvPipeline,
      totalQuentes: quentes.length,
      totalGanhas: ganhas.length,
    };
  }, [oportunidades]);

  // Cálculos do Simulador Comercial
  const simTabelas = useMemo(
    () => Array.from(new Set(regras.filter((r) => r.segmento === simSegmento).map((r) => r.tabela))),
    [regras, simSegmento]
  );

  const simParcelas = useMemo(
    () =>
      Array.from(
        new Set(
          regras
            .filter((r) => r.segmento === simSegmento && r.tabela === simTabela)
            .map((r) => r.qtdParcelas)
        )
      ),
    [regras, simSegmento, simTabela]
  );

  useEffect(() => {
    if (simTabelas.length > 0 && !simTabelas.includes(simTabela)) {
      setSimTabela(simTabelas[0]);
    } else if (simTabelas.length === 0) {
      setSimTabela('');
    }
  }, [simTabelas, simTabela]);

  useEffect(() => {
    if (simParcelas.length > 0 && (simQtdParcelas === '' || !simParcelas.includes(Number(simQtdParcelas)))) {
      setSimQtdParcelas(simParcelas[0]);
    } else if (simParcelas.length === 0) {
      setSimQtdParcelas('');
    }
  }, [simParcelas, simQtdParcelas]);

  const simRegra = useMemo(
    () =>
      regras.find(
        (r) =>
          r.segmento === simSegmento &&
          r.tabela === simTabela &&
          r.qtdParcelas === Number(simQtdParcelas)
      ) || null,
    [regras, simSegmento, simTabela, simQtdParcelas]
  );

  useEffect(() => {
    if (simRegra?.administradoraId) {
      setSimAdmId(simRegra.administradoraId);
    }
  }, [simRegra]);

  const simResultado = useMemo(() => {
    const credito = extrairValorCru(simCreditoMask);
    const parcelaInformada = extrairValorCru(simParcelaMask);
    const prazo = Number(simQtdParcelas || 0);
    // Estimativa de parcela caso o vendedor não informe (referência didática com taxa média de consórcio ~20% / 180m)
    const parcelaExibida =
      parcelaInformada > 0
        ? parcelaInformada
        : credito > 0
          ? Number(((credito * 1.18) / (simSegmento === 'Imóveis' ? 200 : 80)).toFixed(2))
          : 0;
    const pctTotal = simRegra?.percentualComissao || 0;
    const comissaoTotal = Number(((credito * pctTotal) / 100).toFixed(2));
    const admNome =
      administradoras.find((a) => a.id === simAdmId)?.nome ||
      simRegra?.administradoraNome ||
      'A definir';

    return {
      credito,
      parcelaExibida,
      parcelaFoiEstimada: parcelaInformada <= 0 && credito > 0,
      prazo,
      pctTotal,
      comissaoTotal,
      modalidade: simRegra?.tipoTabela || 'Linear',
      admNome,
    };
  }, [simCreditoMask, simParcelaMask, simQtdParcelas, simSegmento, simRegra, simAdmId, administradoras]);

  const handleCopiarPropostaWhatsApp = async () => {
    const texto = [
      `Olá${simCliente ? `, ${simCliente.nome}` : ''}! Segue sua simulação de consórcio:`,
      ``,
      `• Segmento: ${simSegmento}`,
      `• Administradora: ${simResultado.admNome}`,
      simTabela ? `• Plano/Tabela: ${simTabela}` : null,
      `• Valor do Crédito: ${formatarMoeda(simResultado.credito)}`,
      simResultado.parcelaExibida > 0
        ? `• Parcela mensal ${simResultado.parcelaFoiEstimada ? '(estimada)' : ''}: ${formatarMoeda(simResultado.parcelaExibida)}`
        : null,
      ``,
      `Me avise se quiser ajustar o valor do crédito ou agendar uma conversa!`,
    ]
      .filter((l) => l !== null)
      .join('\n');

    try {
      await navigator.clipboard.writeText(texto);
      onFeedback('Proposta copiada para enviar no WhatsApp!', 'success');
    } catch {
      onFeedback('Não foi possível acessar a área de transferência.', 'warning');
    }
  };

  const handleSalvarSimulacaoNoFunil = () => {
    if (modoSomenteLeitura) return;
    if (!simCliente) {
      onFeedback('Selecione um cliente na simulação para salvar no pipeline.', 'warning');
      return;
    }
    if (simResultado.credito <= 0) {
      onFeedback('Informe um valor de crédito válido.', 'warning');
      return;
    }
    const etapaSimulacao =
      etapasAbertas.find((e) => e.nome.toLowerCase().includes('simula')) ||
      etapasAbertas[0];

    const novaOp: CrmOportunidade = {
      id: `opp_${Date.now()}`,
      empresaId: empresaAlvo,
      clienteId: simCliente.id,
      clienteNome: simCliente.nome,
      vendedorId: usuarioLogado.vendedorId || vendedores[0]?.id,
      vendedorNome:
        vendedores.find((v) => v.id === (usuarioLogado.vendedorId || vendedores[0]?.id))?.nome,
      etapaId: etapaSimulacao?.id || 'etp_3',
      administradoraId: simAdmId || undefined,
      administradoraNome: simResultado.admNome !== 'A definir' ? simResultado.admNome : undefined,
      tabela: simTabela || undefined,
      qtdParcelas: simResultado.prazo || undefined,
      titulo: `Simulação ${simSegmento} - ${simCliente.nome}`,
      segmento: simSegmento,
      valorCreditoEstimado: simResultado.credito,
      valorParcelaEstimado: simResultado.parcelaExibida || undefined,
      origem: 'Simulador Comercial',
      temperatura: 'morno',
      probabilidade: 50,
      status: 'aberta',
      etapaAlteradaEm: new Date().toISOString(),
    };

    onSalvarOportunidade(novaOp);
    onOportunidadeMudouEtapa?.(novaOp, undefined);
    onFeedback('Simulação salva na etapa "Simulação Enviada" do Pipeline!', 'success');
    setAba('funil');
  };

  const resolverNomeCliente = (op: CrmOportunidade): string =>
    op.clienteNome || clientes.find((c) => c.id === op.clienteId)?.nome || 'Cliente';

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {usandoArmazenamentoLocal && (
        <Alert severity="info" variant="outlined" sx={{ borderRadius: 2.5 }}>
          Pipeline CRM operando em armazenamento local do navegador. Para sincronizar em equipe na nuvem, execute a migration{' '}
          <strong>supabase/migrations/20261208_crm_nucleo.sql</strong> no SQL Editor do Supabase.
        </Alert>
      )}

      {/* Cabeçalho com Abas Funil vs Simulador */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 2,
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          <Tabs value={aba} onChange={(_, val) => setAba(val)}>
            <Tab value="funil" icon={<ViewKanbanIcon fontSize="small" />} iconPosition="start" label="Funil de Oportunidades" />
            <Tab value="simulador" icon={<CalculateIcon fontSize="small" />} iconPosition="start" label="Simulador Comercial" />
          </Tabs>
          {modoSomenteLeitura && (
            <Chip label="Somente Leitura" size="small" variant="outlined" sx={{ fontWeight: 600 }} />
          )}
        </Box>

        {aba === 'funil' && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, pb: 1 }}>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={modoVisao}
              onChange={(_, val) => val && setModoVisao(val)}
            >
              <ToggleButton value="kanban" aria-label="Visão Kanban">
                <ViewKanbanIcon fontSize="small" sx={{ mr: 0.5 }} /> Kanban
              </ToggleButton>
              <ToggleButton value="lista" aria-label="Visão em Lista">
                <ViewListIcon fontSize="small" sx={{ mr: 0.5 }} /> Lista
              </ToggleButton>
            </ToggleButtonGroup>
            {!modoSomenteLeitura && (
              <Button
                variant="contained"
                size="small"
                startIcon={<AddIcon />}
                onClick={() => abrirModalNovaOportunidade()}
              >
                Nova Oportunidade
              </Button>
            )}
          </Box>
        )}
      </Box>

      {/* ABA 1: FUNIL DE OPORTUNIDADES */}
      {aba === 'funil' && (
        <>
          {/* KPIs compactos */}
          <Grid container spacing={2}>
            <Grid size={{ xs: 6, md: 3 }}>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                  OPORTUNIDADES ABERTAS
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.3 }}>
                  {kpisFunil.totalAbertas}
                </Typography>
              </Paper>
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                  VGV EM PIPELINE
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.3, color: 'primary.main' }}>
                  {formatarMoeda(kpisFunil.vgvPipeline)}
                </Typography>
              </Paper>
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                  NEGÓCIOS QUENTES
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.3, color: 'error.main' }}>
                  {kpisFunil.totalQuentes}
                </Typography>
              </Paper>
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                  CONVERTIDAS (GANHAS)
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.3, color: 'success.main' }}>
                  {kpisFunil.totalGanhas}
                </Typography>
              </Paper>
            </Grid>
          </Grid>

          {/* Barra de Filtros */}
          <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5 }}>
            <Grid container spacing={1.5} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 12, md: 4 }}>
                <TextField
                  size="small"
                  fullWidth
                  placeholder="Buscar por título, cliente ou corretor..."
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
              <Grid size={{ xs: 6, sm: 3, md: 2 }}>
                <FormControl size="small" fullWidth>
                  <InputLabel>Status</InputLabel>
                  <Select
                    label="Status"
                    value={filtroStatus}
                    onChange={(e) => setFiltroStatus(e.target.value as any)}
                  >
                    <MenuItem value="aberta">Abertas</MenuItem>
                    <MenuItem value="todas">Todas</MenuItem>
                    <MenuItem value="ganha">Ganhas</MenuItem>
                    <MenuItem value="perdida">Perdidas</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 6, sm: 3, md: 2 }}>
                <FormControl size="small" fullWidth>
                  <InputLabel>Segmento</InputLabel>
                  <Select
                    label="Segmento"
                    value={filtroSegmento}
                    onChange={(e) => setFiltroSegmento(e.target.value)}
                  >
                    <MenuItem value="Todos">Todos</MenuItem>
                    <MenuItem value="Imóveis">Imóveis</MenuItem>
                    <MenuItem value="Autos Leves">Autos Leves</MenuItem>
                    <MenuItem value="Pesados">Pesados</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 6, sm: 3, md: 2 }}>
                <FormControl size="small" fullWidth>
                  <InputLabel>Temperatura</InputLabel>
                  <Select
                    label="Temperatura"
                    value={filtroTemperatura}
                    onChange={(e) => setFiltroTemperatura(e.target.value)}
                  >
                    <MenuItem value="Todas">Todas</MenuItem>
                    <MenuItem value="quente">Quente</MenuItem>
                    <MenuItem value="morno">Morno</MenuItem>
                    <MenuItem value="frio">Frio</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              {!isVendedor && (
                <Grid size={{ xs: 6, sm: 3, md: 2 }}>
                  <FormControl size="small" fullWidth>
                    <InputLabel>Corretor</InputLabel>
                    <Select
                      label="Corretor"
                      value={filtroVendedor}
                      onChange={(e) => setFiltroVendedor(e.target.value)}
                    >
                      <MenuItem value="Todos">Todos</MenuItem>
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

          {/* MODO KANBAN */}
          {modoVisao === 'kanban' ? (
            <Box
              sx={{
                display: 'flex',
                gap: 2,
                overflowX: 'auto',
                pb: 2,
                alignItems: 'flex-start',
              }}
            >
              {(filtroStatus === 'aberta' ? etapasAbertas : etapasOrdenadas).map((etapa) => {
                const opsColuna = oportunidadesFiltradas.filter((o) => o.etapaId === etapa.id);
                const somaColuna = opsColuna.reduce((acc, o) => acc + (o.valorCreditoEstimado || 0), 0);

                return (
                  <Paper
                    key={etapa.id}
                    variant="outlined"
                    onDragOver={(e) => {
                      if (!modoSomenteLeitura) e.preventDefault();
                    }}
                    onDrop={() => {
                      if (modoSomenteLeitura || !draggedOpId) return;
                      const alvo = oportunidades.find((o) => o.id === draggedOpId);
                      setDraggedOpId(null);
                      if (alvo && alvo.etapaId !== etapa.id) {
                        moverParaEtapa(alvo, etapa.id);
                      }
                    }}
                    sx={{
                      minWidth: 290,
                      maxWidth: 320,
                      flex: '0 0 300px',
                      borderRadius: 2.5,
                      bgcolor: alpha(theme.palette.text.primary, 0.02),
                      borderTop: `3px solid ${etapa.cor || theme.palette.primary.main}`,
                      p: 1.5,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 1.25,
                    }}
                  >
                    {/* Header da Coluna */}
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 0.5 }}>
                      <Box>
                        <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                          {etapa.nome}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                          {opsColuna.length} negócio(s) · {formatarMoeda(somaColuna)}
                        </Typography>
                      </Box>
                      <Chip
                        label={opsColuna.length}
                        size="small"
                        sx={{ fontWeight: 700, height: 22 }}
                      />
                    </Box>

                    <Divider />

                    {/* Cards da Coluna */}
                    {opsColuna.length === 0 ? (
                      <Box sx={{ py: 4, textAlign: 'center' }}>
                        <Typography variant="caption" color="text.secondary">
                          {modoSomenteLeitura
                            ? 'Nenhuma oportunidade nesta etapa'
                            : 'Arraste ou crie oportunidades aqui'}
                        </Typography>
                      </Box>
                    ) : (
                      opsColuna.map((op) => {
                        const tempInfo = TEMPERATURA_LABEL[op.temperatura || 'morno'];
                        return (
                          <Paper
                            key={op.id}
                            elevation={0}
                            variant="outlined"
                            draggable={!modoSomenteLeitura && op.status === 'aberta'}
                            onDragStart={() => {
                              if (!modoSomenteLeitura) setDraggedOpId(op.id);
                            }}
                            sx={{
                              p: 1.5,
                              borderRadius: 2,
                              bgcolor: 'background.paper',
                              cursor: !modoSomenteLeitura && op.status === 'aberta' ? 'grab' : 'default',
                              '&:hover': {
                                borderColor: 'primary.main',
                              },
                            }}
                          >
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                              <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.25 }}>
                                {op.titulo}
                              </Typography>
                              <Chip
                                icon={op.temperatura === 'quente' ? <WhatshotIcon sx={{ fontSize: '13px !important' }} /> : undefined}
                                label={tempInfo.label}
                                size="small"
                                color={tempInfo.color}
                                variant="outlined"
                                sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700, flexShrink: 0 }}
                              />
                            </Box>

                            <Button
                              size="small"
                              variant="text"
                              startIcon={<PersonIcon sx={{ fontSize: '14px !important' }} />}
                              onClick={() => onAbrirCliente360(op.clienteId)}
                              sx={{ p: 0, mt: 0.75, minWidth: 0, fontSize: '0.78rem', fontWeight: 600 }}
                            >
                              {resolverNomeCliente(op)}
                            </Button>

                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                              {[op.segmento, op.administradoraNome, op.tabela, op.vendedorNome]
                                .filter(Boolean)
                                .join(' · ')}
                            </Typography>

                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mt: 1.25 }}>
                              <Typography variant="subtitle2" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                                {formatarMoeda(op.valorCreditoEstimado)}
                              </Typography>
                              {op.valorParcelaEstimado ? (
                                <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                                  Parc. {formatarMoeda(op.valorParcelaEstimado)}
                                </Typography>
                              ) : null}
                            </Box>

                            {op.motivoPerda && (
                              <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.75 }}>
                                Motivo: {op.motivoPerda}
                              </Typography>
                            )}

                            <Divider sx={{ my: 1.25 }} />

                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.75 }}>
                              {op.status === 'aberta' ? (
                                modoSomenteLeitura ? (
                                  <Chip
                                    label={etapa.nome}
                                    size="small"
                                    variant="outlined"
                                    sx={{ height: 22, fontWeight: 600, fontSize: '0.7rem' }}
                                  />
                                ) : (
                                  <Select
                                    size="small"
                                    value={op.etapaId}
                                    onChange={(e) => moverParaEtapa(op, e.target.value)}
                                    sx={{ fontSize: '0.72rem', height: 28, flex: 1 }}
                                  >
                                    {etapasOrdenadas.map((et) => (
                                      <MenuItem key={et.id} value={et.id} sx={{ fontSize: '0.76rem' }}>
                                        {et.nome}
                                      </MenuItem>
                                    ))}
                                  </Select>
                                )
                              ) : (
                                <Chip
                                  label={op.status === 'ganha' ? 'Convertida' : 'Perdida'}
                                  size="small"
                                  color={op.status === 'ganha' ? 'success' : 'error'}
                                  sx={{ height: 22, fontWeight: 700 }}
                                />
                              )}

                              {!modoSomenteLeitura && (
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                                  {op.status === 'aberta' && podeEditarVendas && (
                                    <Tooltip title="Converter em Venda">
                                      <IconButton
                                        size="small"
                                        color="success"
                                        onClick={() => moverParaEtapa(op, etapaGanho?.id || '')}
                                      >
                                        <CheckCircleIcon fontSize="small" />
                                      </IconButton>
                                    </Tooltip>
                                  )}
                                  <Tooltip title="Editar oportunidade">
                                    <IconButton size="small" onClick={() => abrirModalEditar(op)}>
                                      <EditIcon fontSize="small" />
                                    </IconButton>
                                  </Tooltip>
                                  {op.status === 'aberta' && (
                                    <Tooltip title="Marcar como perdida">
                                      <IconButton
                                        size="small"
                                        color="error"
                                        onClick={() => {
                                          setOpParaPerder(op);
                                          setMotivoPerdaSelecionado(MOTIVOS_PERDA[0]);
                                          setMotivoPerdaObs('');
                                        }}
                                      >
                                        <CancelIcon fontSize="small" />
                                      </IconButton>
                                    </Tooltip>
                                  )}
                                </Box>
                              )}
                            </Box>
                          </Paper>
                        );
                      })
                    )}
                  </Paper>
                );
              })}
            </Box>
          ) : (
            /* MODO LISTA */
            <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2.5 }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700 }}>Oportunidade</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Cliente</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Etapa</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Segmento / Plano</TableCell>
                    <TableCell sx={{ fontWeight: 700 }} align="right">Crédito Est.</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Corretor</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Previsão</TableCell>
                    {!modoSomenteLeitura && (
                      <TableCell sx={{ fontWeight: 700 }} align="center">Ações</TableCell>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {oportunidadesFiltradas.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={modoSomenteLeitura ? 7 : 8} align="center" sx={{ py: 5 }}>
                        <Typography variant="body2" color="text.secondary">
                          Nenhuma oportunidade encontrada para os filtros selecionados.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    oportunidadesFiltradas.map((op) => {
                      const etapa = etapasOrdenadas.find((e) => e.id === op.etapaId);
                      const tempInfo = TEMPERATURA_LABEL[op.temperatura || 'morno'];
                      return (
                        <TableRow key={op.id} hover>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                {op.titulo}
                              </Typography>
                              <Chip label={tempInfo.label} size="small" color={tempInfo.color} variant="outlined" sx={{ height: 20, fontSize: '0.68rem' }} />
                            </Box>
                          </TableCell>
                          <TableCell>
                            <Button size="small" variant="text" onClick={() => onAbrirCliente360(op.clienteId)} sx={{ p: 0, minWidth: 0, fontWeight: 600 }}>
                              {resolverNomeCliente(op)}
                            </Button>
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={etapa?.nome || 'Etapa'}
                              size="small"
                              sx={{
                                fontWeight: 700,
                                bgcolor: alpha(etapa?.cor || theme.palette.primary.main, 0.14),
                                color: etapa?.cor || theme.palette.primary.main,
                              }}
                            />
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2">{op.segmento}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {[op.administradoraNome, op.tabela].filter(Boolean).join(' · ') || '—'}
                            </Typography>
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                            {formatarMoeda(op.valorCreditoEstimado)}
                          </TableCell>
                          <TableCell>{op.vendedorNome || '—'}</TableCell>
                          <TableCell>{op.dataPrevisaoFechamento ? formatarData(op.dataPrevisaoFechamento) : '—'}</TableCell>
                          {!modoSomenteLeitura && (
                            <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                              {op.status === 'aberta' && podeEditarVendas && (
                                <Tooltip title="Converter em Venda">
                                  <IconButton size="small" color="success" onClick={() => moverParaEtapa(op, etapaGanho?.id || '')}>
                                    <CheckCircleIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              <IconButton size="small" onClick={() => abrirModalEditar(op)}>
                                <EditIcon fontSize="small" />
                              </IconButton>
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => onExcluirOportunidade(op.id)}
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </>
      )}

      {/* ABA 2: SIMULADOR COMERCIAL PRÉ-VENDA */}
      {aba === 'simulador' && (
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, lg: 7 }}>
            <Paper variant="outlined" sx={{ p: 3, borderRadius: 3 }}>
              <Typography variant="h6" sx={{ fontWeight: 700, fontFamily: 'Outfit, sans-serif', mb: 0.5 }}>
                Simulador Comercial de Consórcio
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                Monte uma proposta rápida para o cliente e converta direto em oportunidade ou venda sem redigitar os dados.
              </Typography>

              <Grid container spacing={2}>
                <Grid size={{ xs: 12 }}>
                  <Autocomplete
                    options={clientes}
                    getOptionLabel={(o) => o.nome}
                    value={simCliente}
                    onChange={(_, val) => setSimCliente(val)}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="Cliente (opcional para simular, obrigatório para salvar no funil)"
                        placeholder="Selecione um cliente..."
                      />
                    )}
                    isOptionEqualToValue={(a, b) => a.id === b?.id}
                  />
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth>
                    <InputLabel>Segmento</InputLabel>
                    <Select
                      label="Segmento"
                      value={simSegmento}
                      onChange={(e) => setSimSegmento(e.target.value as SegmentoType)}
                    >
                      <MenuItem value="Imóveis">Imóveis</MenuItem>
                      <MenuItem value="Autos Leves">Autos Leves</MenuItem>
                      <MenuItem value="Pesados">Pesados</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth>
                    <InputLabel>Administradora</InputLabel>
                    <Select
                      label="Administradora"
                      value={simAdmId}
                      onChange={(e) => setSimAdmId(e.target.value)}
                    >
                      <MenuItem value="">
                        <em>Qualquer / A definir</em>
                      </MenuItem>
                      {administradoras
                        .filter((a) => a.ativo)
                        .map((a) => (
                          <MenuItem key={a.id} value={a.id}>
                            {a.nome}
                          </MenuItem>
                        ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth disabled={simTabelas.length === 0}>
                    <InputLabel>Tabela de Consórcio</InputLabel>
                    <Select
                      label="Tabela de Consórcio"
                      value={simTabela}
                      onChange={(e) => setSimTabela(e.target.value)}
                    >
                      {simTabelas.map((t) => (
                        <MenuItem key={t} value={t}>
                          {t}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth disabled={simParcelas.length === 0}>
                    <InputLabel>Prazo de Comissão</InputLabel>
                    <Select
                      label="Prazo de Comissão"
                      value={simQtdParcelas}
                      onChange={(e) => setSimQtdParcelas(Number(e.target.value))}
                    >
                      {simParcelas.map((p) => (
                        <MenuItem key={p} value={p}>
                          {p}x
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    fullWidth
                    label="Valor do Crédito (Carta)"
                    value={simCreditoMask}
                    onChange={(e) => setSimCreditoMask(formatarMascaraDinheiro(e.target.value))}
                  />
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    fullWidth
                    label="Valor da Parcela Mensal (opcional)"
                    placeholder="Calcula estimativa se vazio"
                    value={simParcelaMask}
                    onChange={(e) => setSimParcelaMask(formatarMascaraDinheiro(e.target.value))}
                  />
                </Grid>
              </Grid>
            </Paper>
          </Grid>

          <Grid size={{ xs: 12, lg: 5 }}>
            <Paper variant="outlined" sx={{ p: 3, borderRadius: 3, height: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <TrendingUpIcon color="primary" />
                <Typography variant="h6" sx={{ fontWeight: 700, fontFamily: 'Outfit, sans-serif' }}>
                  Resumo da Proposta
                </Typography>
              </Box>

              <Divider />

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Segmento / Plano</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {simSegmento}{simTabela ? ` · ${simTabela}` : ''}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Administradora</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{simResultado.admNome}</Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Valor do Crédito</Typography>
                  <Typography variant="h6" sx={{ fontWeight: 800, color: 'primary.main', fontVariantNumeric: 'tabular-nums' }}>
                    {formatarMoeda(simResultado.credito)}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">
                    Parcela Mensal {simResultado.parcelaFoiEstimada ? '(estimada)' : ''}
                  </Typography>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                    {formatarMoeda(simResultado.parcelaExibida)}
                  </Typography>
                </Box>

                {podeVerFinanceiro && (
                  <>
                    <Divider />
                    <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: alpha(theme.palette.success.main, 0.08) }}>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block' }}>
                        PREVISÃO DE COMISSÃO ({simResultado.modalidade} · {simResultado.pctTotal.toFixed(2).replace('.', ',')}%)
                      </Typography>
                      <Typography variant="h6" sx={{ fontWeight: 800, color: 'success.main', fontVariantNumeric: 'tabular-nums' }}>
                        {formatarMoeda(simResultado.comissaoTotal)}
                        {simResultado.prazo > 0 ? ` em ${simResultado.prazo}x` : ''}
                      </Typography>
                    </Box>
                  </>
                )}
              </Box>

              <Box sx={{ mt: 'auto', display: 'flex', flexDirection: 'column', gap: 1.25, pt: 2 }}>
                <Button
                  variant="outlined"
                  startIcon={<ContentCopyIcon />}
                  onClick={handleCopiarPropostaWhatsApp}
                  disabled={simResultado.credito <= 0}
                >
                  Copiar Proposta p/ WhatsApp
                </Button>
                {!modoSomenteLeitura && (
                  <Button
                    variant="outlined"
                    color="primary"
                    startIcon={<AddIcon />}
                    onClick={handleSalvarSimulacaoNoFunil}
                    disabled={simResultado.credito <= 0}
                  >
                    Salvar no Pipeline (Simulação Enviada)
                  </Button>
                )}
                {!modoSomenteLeitura && podeEditarVendas && (
                  <Button
                    variant="contained"
                    color="success"
                    endIcon={<ArrowForwardIcon />}
                    disabled={simResultado.credito <= 0}
                    onClick={() =>
                      onConverterEmVenda({
                        clienteId: simCliente?.id,
                        segmento: simSegmento,
                        administradoraId: simAdmId || undefined,
                        tabela: simTabela || undefined,
                        qtdParcelas: simResultado.prazo || undefined,
                        valorVenda: simResultado.credito,
                        valorParcela: simResultado.parcelaExibida || undefined,
                      })
                    }
                  >
                    Converter em Venda
                  </Button>
                )}
              </Box>
            </Paper>
          </Grid>
        </Grid>
      )}

      {/* Dialog Nova / Editar Oportunidade */}
      {!modoSomenteLeitura && (
      <>
      <Dialog open={openOpDialog} onClose={() => setOpenOpDialog(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editingOp ? 'Editar Oportunidade' : 'Nova Oportunidade no Pipeline'}
        </DialogTitle>
        <DialogContent dividers>
          {erroOp && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {erroOp}
            </Alert>
          )}
          <Grid container spacing={2} sx={{ mt: 0.25 }}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <Autocomplete
                options={clientes}
                getOptionLabel={(o) => o.nome}
                value={clienteOp}
                onChange={(_, val) => {
                  setClienteOp(val);
                  if (val && !tituloOp) {
                    setTituloOp(`Consórcio - ${val.nome}`);
                  }
                }}
                renderInput={(params) => <TextField {...params} label="Cliente *" />}
                isOptionEqualToValue={(a, b) => a.id === b?.id}
              />
              {!modoSomenteLeitura && onAdicionarCliente && (
                <Button
                  size="small"
                  startIcon={<AddIcon />}
                  onClick={() => setCriandoClienteInline((v) => !v)}
                  sx={{ mt: 0.5, fontSize: '0.75rem' }}
                >
                  {criandoClienteInline ? 'Cancelar novo cliente' : 'Cadastrar novo lead/cliente aqui'}
                </Button>
              )}
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                required
                label="Título da Oportunidade"
                placeholder="Ex: Carta Imóvel 400k"
                value={tituloOp}
                onChange={(e) => setTituloOp(e.target.value)}
              />
            </Grid>

            {!modoSomenteLeitura && onAdicionarCliente && criandoClienteInline && (
              <Grid size={{ xs: 12 }}>
                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
                    Novo Lead / Cliente Rápido
                  </Typography>
                  <Grid container spacing={1.5}>
                    <Grid size={{ xs: 12, sm: 5 }}>
                      <TextField
                        size="small"
                        fullWidth
                        label="Nome *"
                        value={novoCliNome}
                        onChange={(e) => setNovoCliNome(e.target.value)}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 4 }}>
                      <TextField
                        size="small"
                        fullWidth
                        label="WhatsApp / Telefone"
                        value={novoCliTel}
                        onChange={(e) => setNovoCliTel(e.target.value)}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 3 }}>
                      <TextField
                        size="small"
                        fullWidth
                        label="CPF / CNPJ"
                        value={novoCliCpf}
                        onChange={(e) => setNovoCliCpf(e.target.value)}
                      />
                    </Grid>
                  </Grid>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1.5 }}>
                    <Button size="small" variant="contained" onClick={handleCriarClienteInline}>
                      Salvar e Vincular
                    </Button>
                  </Box>
                </Paper>
              </Grid>
            )}

            <Grid size={{ xs: 12, sm: 4 }}>
              <FormControl fullWidth>
                <InputLabel>Etapa do Funil</InputLabel>
                <Select label="Etapa do Funil" value={etapaIdOp} onChange={(e) => setEtapaIdOp(e.target.value)}>
                  {etapasOrdenadas.map((et) => (
                    <MenuItem key={et.id} value={et.id}>
                      {et.nome}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <FormControl fullWidth disabled={isVendedor}>
                <InputLabel>Corretor Responsável</InputLabel>
                <Select
                  label="Corretor Responsável"
                  value={isVendedor ? vendedorPadraoOp : vendedorIdOp}
                  onChange={(e) => setVendedorIdOp(e.target.value)}
                >
                  {!isVendedor && <MenuItem value=""><em>Não definido</em></MenuItem>}
                  {vendedores.map((v) => (
                    <MenuItem key={v.id} value={v.id}>
                      {v.nome}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <FormControl fullWidth>
                <InputLabel>Temperatura</InputLabel>
                <Select label="Temperatura" value={tempOp} onChange={(e) => setTempOp(e.target.value as CrmTemperatura)}>
                  <MenuItem value="quente">Quente</MenuItem>
                  <MenuItem value="morno">Morno</MenuItem>
                  <MenuItem value="frio">Frio</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <FormControl fullWidth>
                <InputLabel>Segmento</InputLabel>
                <Select
                  label="Segmento"
                  value={segmentoOp}
                  onChange={(e) => {
                    setSegmentoOp(e.target.value as SegmentoType);
                    setTabelaOp('');
                    setQtdParcelasOp('');
                  }}
                >
                  <MenuItem value="Imóveis">Imóveis</MenuItem>
                  <MenuItem value="Autos Leves">Autos Leves</MenuItem>
                  <MenuItem value="Pesados">Pesados</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <FormControl fullWidth>
                <InputLabel>Administradora</InputLabel>
                <Select label="Administradora" value={admIdOp} onChange={(e) => setAdmIdOp(e.target.value)}>
                  <MenuItem value=""><em>A definir</em></MenuItem>
                  {administradoras
                    .filter((a) => a.ativo)
                    .map((a) => (
                      <MenuItem key={a.id} value={a.id}>
                        {a.nome}
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <FormControl fullWidth disabled={tabelasParaModal.length === 0}>
                <InputLabel>Tabela de Consórcio</InputLabel>
                <Select
                  label="Tabela de Consórcio"
                  value={tabelaOp}
                  onChange={(e) => {
                    setTabelaOp(e.target.value);
                    setQtdParcelasOp('');
                  }}
                >
                  <MenuItem value=""><em>A definir</em></MenuItem>
                  {tabelasParaModal.map((t) => (
                    <MenuItem key={t} value={t}>
                      {t}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <FormControl fullWidth disabled={parcelasParaModal.length === 0}>
                <InputLabel>Prazo (Parcelas)</InputLabel>
                <Select
                  label="Prazo (Parcelas)"
                  value={qtdParcelasOp}
                  onChange={(e) => {
                    const raw = String(e.target.value);
                    setQtdParcelasOp(raw === '' ? '' : Number(raw));
                  }}
                >
                  <MenuItem value=""><em>A definir</em></MenuItem>
                  {parcelasParaModal.map((p) => (
                    <MenuItem key={p} value={p}>
                      {p}x
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                required
                label="Valor do Crédito Estimado"
                value={creditoMaskOp}
                onChange={(e) => setCreditoMaskOp(formatarMascaraDinheiro(e.target.value))}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                label="Parcela Estimada"
                value={parcelaMaskOp}
                onChange={(e) => setParcelaMaskOp(formatarMascaraDinheiro(e.target.value))}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <FormControl fullWidth>
                <InputLabel>Origem do Lead</InputLabel>
                <Select label="Origem do Lead" value={origemOp} onChange={(e) => setOrigemOp(e.target.value)}>
                  {ORIGENS_OPORTUNIDADE.map((orig) => (
                    <MenuItem key={orig} value={orig}>
                      {orig}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="Previsão de Fechamento"
                type="date"
                value={previsaoOp}
                onChange={(e) => setPrevisaoOp(e.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
              />
            </Grid>

            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                multiline
                rows={3}
                label="Observações da negociação"
                value={obsOp}
                onChange={(e) => setObsOp(e.target.value)}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenOpDialog(false)}>Cancelar</Button>
          <Button variant="contained" onClick={handleSalvarModal}>
            {editingOp ? 'Salvar Alterações' : 'Criar Oportunidade'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dialog Motivo de Perda */}
      <Dialog open={Boolean(opParaPerder)} onClose={() => setOpParaPerder(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Marcar Oportunidade como Perdida</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Motivo principal</InputLabel>
              <Select
                label="Motivo principal"
                value={motivoPerdaSelecionado}
                onChange={(e) => setMotivoPerdaSelecionado(e.target.value)}
              >
                {MOTIVOS_PERDA.map((m) => (
                  <MenuItem key={m} value={m}>
                    {m}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              size="small"
              fullWidth
              multiline
              rows={2}
              label="Detalhes adicionais (opcional)"
              value={motivoPerdaObs}
              onChange={(e) => setMotivoPerdaObs(e.target.value)}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpParaPerder(null)}>Cancelar</Button>
          <Button variant="contained" color="error" onClick={confirmarPerda}>
            Confirmar Perda
          </Button>
        </DialogActions>
      </Dialog>
      </>
      )}
    </Box>
  );
};
