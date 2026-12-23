import React, { useState, useMemo, useEffect } from 'react';
import {
  Box,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Grid,
  useTheme,
  Collapse,
  Chip,
  InputAdornment,
  MenuItem,
  Select,
  Card,
  CardContent,
  Avatar,
  Tooltip
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import SearchIcon from '@mui/icons-material/Search';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import AssignmentIcon from '@mui/icons-material/Assignment';
import GroupIcon from '@mui/icons-material/Group';
import PaymentsIcon from '@mui/icons-material/Payments';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';

import type { Cliente, LancamentoVenda, Empresa, SegmentoType, StatusPosVenda, Vendedor } from '../types';
import { formatarMoeda, formatarChaveMesExibicao } from '../utils/formatters';
import {
  ClienteFormFields,
  construirPayloadCliente,
  criarClienteFormInicial,
  parseValorReais,
  validarClienteForm,
  type ClienteFormValues,
} from './ClienteFormFields';

export type StatusCicloComissao = 'Em andamento' | 'Finalizada' | 'Cancelada' | 'Estornada';

export interface InfoComissaoContrato {
  statusComissao: StatusCicloComissao;
  parcelasPagas: number;
  totalParcelas: number;
  mesInicio: string;
  mesFim: string;
}

export const obterStatusComissaoContrato = (venda: LancamentoVenda): InfoComissaoContrato => {
  const proj = venda.projecaoMensal || {};
  const mesesVigentes = Object.keys(proj)
    .filter(m => /^\d{4}-\d{2}$/.test(m) && (proj[m]?.valorVenda || 0) > 0)
    .sort();

  let parcelasPagas = 0;
  let temEstornada = false;
  let temCancelada = venda.statusCliente?.toLowerCase() === 'cancelado';

  mesesVigentes.forEach(m => {
    const st = proj[m]?.status as string;
    if (st === 'Paga') parcelasPagas++;
    if (st === 'Estornada') temEstornada = true;
    if (st === 'Cancelada') temCancelada = true;
  });

  const totalParcelas = mesesVigentes.length || venda.qtdParcelas || 0;
  const mesInicio = mesesVigentes[0] || venda.mesInicio || '';
  const mesFim = mesesVigentes[mesesVigentes.length - 1] || '';

  let statusComissao: StatusCicloComissao = 'Em andamento';
  if (temEstornada) {
    statusComissao = 'Estornada';
  } else if (temCancelada) {
    statusComissao = 'Cancelada';
  } else if (totalParcelas > 0 && parcelasPagas >= totalParcelas) {
    statusComissao = 'Finalizada';
  }

  return {
    statusComissao,
    parcelasPagas,
    totalParcelas,
    mesInicio,
    mesFim,
  };
};

const CONFIG_STATUS_COMISSAO: Record<StatusCicloComissao, { color: string; bgDark: string; bgLight: string; borderDark: string; borderLight: string }> = {
  'Em andamento': {
    color: '#3b82f6',
    bgDark: 'rgba(59, 130, 246, 0.14)',
    bgLight: '#eff6ff',
    borderDark: 'rgba(59, 130, 246, 0.35)',
    borderLight: '#bfdbfe',
  },
  'Finalizada': {
    color: '#10b981',
    bgDark: 'rgba(16, 185, 129, 0.14)',
    bgLight: '#ecfdf5',
    borderDark: 'rgba(16, 185, 129, 0.35)',
    borderLight: '#a7f3d0',
  },
  'Cancelada': {
    color: '#ef4444',
    bgDark: 'rgba(239, 68, 68, 0.14)',
    bgLight: '#fef2f2',
    borderDark: 'rgba(239, 68, 68, 0.35)',
    borderLight: '#fecaca',
  },
  'Estornada': {
    color: '#f59e0b',
    bgDark: 'rgba(245, 158, 11, 0.14)',
    bgLight: '#fffbeb',
    borderDark: 'rgba(245, 158, 11, 0.35)',
    borderLight: '#fde68a',
  },
};

interface ClientesCadastroProps {
  clientes: Cliente[];
  empresas: Empresa[];
  vendas: LancamentoVenda[];
  vendedores?: Vendedor[];
  onAdicionar: (cliente: Cliente) => void;
  onAtualizar: (cliente: Cliente) => void;
  onExcluir: (id: string) => void;
  onAtualizarVenda?: (venda: LancamentoVenda) => void;
  onAbrirCliente360?: (cliente: Cliente) => void;
  onNovaVendaParaCliente?: (cliente: Cliente) => void;
  onCriarOportunidadeRapida?: (dados: {
    cliente: Cliente;
    segmento: SegmentoType;
    valorCreditoEstimado: number;
  }) => void;
  onFeedback?: (msg: string, severity?: 'success' | 'info' | 'warning' | 'error') => void;
  abrirModalNovoSignal?: number;
  isSuperMaster?: boolean;
  podeExcluir?: boolean;
  isVendedor?: boolean;
  vendedorIdEfetivo?: string;
  empresaAtiva?: string;
  podeVerFinanceiro?: boolean;
  modoSomenteLeitura?: boolean;
  podeEditarVendas?: boolean;
}

export const ClientesCadastro: React.FC<ClientesCadastroProps> = ({
  clientes,
  empresas,
  vendas,
  vendedores = [],
  onAdicionar,
  onAtualizar,
  onExcluir,
  onAtualizarVenda,
  onAbrirCliente360,
  onNovaVendaParaCliente,
  onCriarOportunidadeRapida,
  onFeedback,
  abrirModalNovoSignal = 0,
  isSuperMaster,
  podeExcluir,
  isVendedor = false,
  vendedorIdEfetivo,
  empresaAtiva,
  podeVerFinanceiro,
  modoSomenteLeitura = false,
  podeEditarVendas = false,
}) => {
  const exibirFinanceiro = podeVerFinanceiro ?? !isVendedor;
  const theme = useTheme();
  
  const [openDialog, setOpenDialog] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dialogSessionKey, setDialogSessionKey] = useState(0);
  const [formValues, setFormValues] = useState<ClienteFormValues>(() =>
    criarClienteFormInicial(null, { isVendedor, vendedorIdEfetivo })
  );
  
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [termoBusca, setTermoBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<string>('Todos');
  const [filtroStatusComissao, setFiltroStatusComissao] = useState<string>('Todos');
  const [filtroAdministradora, setFiltroAdministradora] = useState<string>('Todas');
  const [filtroVendedor, setFiltroVendedor] = useState<string>('Todos');
  const [filtroPosVenda, setFiltroPosVenda] = useState<string>('Todos');

  const administradorasUnicas = useMemo(() => {
    const adms = vendas.map(v => v.administradoraNome).filter(Boolean);
    const unicas = Array.from(new Set(adms)) as string[];
    return ['Todas', ...unicas.sort()];
  }, [vendas]);

  const vendedoresPorId = useMemo(() => {
    const mapa = new Map<string, string>();
    vendedores.forEach((v) => {
      if (v.id && v.nome) mapa.set(v.id, v.nome);
    });
    return mapa;
  }, [vendedores]);

  const vendedoresUnicos = useMemo(() => {
    const nomes = [
      ...vendas.map(v => v.vendedorNome).filter(Boolean),
      ...vendedores.filter(v => v.ativo !== false).map(v => v.nome).filter(Boolean),
    ] as string[];
    const unicos = Array.from(new Set(nomes));
    return ['Todos', ...unicos.sort()];
  }, [vendas, vendedores]);

  const handleOpenDialog = (cliente?: Cliente) => {
    if (modoSomenteLeitura) return;
    if (cliente) {
      setEditingId(cliente.id);
      setFormValues(criarClienteFormInicial(cliente, { isVendedor, vendedorIdEfetivo }));
    } else {
      setEditingId(null);
      setFormValues(criarClienteFormInicial(null, { isVendedor, vendedorIdEfetivo }));
    }
    setErrors({});
    setDialogSessionKey((prev) => prev + 1);
    setOpenDialog(true);
  };

  useEffect(() => {
    if (!modoSomenteLeitura && abrirModalNovoSignal > 0) {
      handleOpenDialog();
    }
  }, [abrirModalNovoSignal, modoSomenteLeitura]);

  const handleCloseDialog = () => {
    setOpenDialog(false);
  };

  const handleSave = () => {
    if (modoSomenteLeitura) return;
    const tempErrors = validarClienteForm(formValues, { exigirTelefone: !editingId });

    if (Object.keys(tempErrors).length > 0) {
      setErrors(tempErrors);
      return;
    }

    const clienteAnterior = editingId ? clientes.find((c) => c.id === editingId) : undefined;
    const payload = construirPayloadCliente(formValues, {
      clienteAnterior,
      empresaAtiva,
      isVendedor,
      vendedorIdEfetivo,
    });

    if (editingId) {
      onAtualizar(payload);
      onFeedback?.('Cliente atualizado com sucesso.', 'success');
    } else {
      onAdicionar(payload);
      if (formValues.abrirOportunidade && onCriarOportunidadeRapida) {
        onCriarOportunidadeRapida({
          cliente: payload,
          segmento: (formValues.segmentoInteresse || 'Imóveis') as SegmentoType,
          valorCreditoEstimado: parseValorReais(formValues.creditoDesejado) || 0,
        });
        onFeedback?.('Cliente cadastrado e oportunidade aberta no funil!', 'success');
      } else {
        onFeedback?.('Cliente cadastrado com sucesso.', 'success');
      }
    }
    handleCloseDialog();
  };

  const clientesFiltrados = useMemo(() => {
    return clientes.filter(c => {
      // Filtro de texto
      const busca = termoBusca.toLowerCase();
      const bateuTexto = 
        c.nome.toLowerCase().includes(busca) ||
        (c.cpfCnpj && c.cpfCnpj.toLowerCase().includes(busca)) ||
        (c.telefone && c.telefone.toLowerCase().includes(busca)) ||
        (c.email && c.email.toLowerCase().includes(busca)) ||
        (c.origem && c.origem.toLowerCase().includes(busca));

      if (!bateuTexto) return false;

      // Obtém os contratos do cliente
      const contratos = vendas.filter(v => 
        v.clienteId === c.id || 
        (!v.clienteId && v.cliente && v.cliente.toLowerCase().trim() === c.nome.toLowerCase().trim())
      );

      // Status
      if (filtroStatus !== 'Todos') {
        let ativos = 0;
        contratos.forEach(v => {
          let mesCancelamento: string | null = null;
          const mesesProjecao = Object.keys(v.projecaoMensal || {}).sort();
          mesesProjecao.forEach(mes => {
            if (['Cancelada', 'Estornada'].includes(v.projecaoMensal[mes].status as string) && !mesCancelamento) {
              mesCancelamento = mes;
            }
          });
          const isCancelado = v.statusCliente?.toLowerCase() === 'cancelado' || mesCancelamento !== null;
          if (!isCancelado) ativos++;
        });
        const clienteAtivo = ativos > 0;
        
        if (filtroStatus === 'Ativos' && !clienteAtivo) return false;
        if (filtroStatus === 'Inativos' && clienteAtivo) return false;
      }

      // Administradora
      if (filtroAdministradora !== 'Todas') {
        const temAdministradora = contratos.some(v => v.administradoraNome === filtroAdministradora);
        if (!temAdministradora) return false;
      }

      // Vendedor
      if (filtroVendedor !== 'Todos') {
        const vendedorResponsavelNome = c.vendedorId ? vendedoresPorId.get(c.vendedorId) : undefined;
        const temVendedor =
          contratos.some(v => v.vendedorNome === filtroVendedor) ||
          vendedorResponsavelNome === filtroVendedor;
        if (!temVendedor) return false;
      }

      // Status Pós-Venda
      if (filtroPosVenda !== 'Todos') {
        const temPosVenda = contratos.some(v => (v.statusPosVenda || 'Em Dias') === filtroPosVenda);
        if (!temPosVenda) return false;
      }

      // Status da Comissão
      if (exibirFinanceiro && filtroStatusComissao !== 'Todos') {
        const temStatusComissao = contratos.some(v => obterStatusComissaoContrato(v).statusComissao === filtroStatusComissao);
        if (!temStatusComissao) return false;
      }

      return true;
    });
  }, [clientes, vendas, termoBusca, filtroStatus, filtroStatusComissao, filtroAdministradora, filtroVendedor, filtroPosVenda, vendedoresPorId, exibirFinanceiro]);

  // Métricas consolidadas para os cards totalizadores (respondem aos filtros)
  const metricas = useMemo(() => {
    let clientesAtivos = 0;
    let clientesInativos = 0;
    let totalContratos = 0;
    let contratosAtivos = 0;
    let contratosEmAndamento = 0;
    let contratosFinalizados = 0;
    let contratosCancelados = 0;
    let contratosEstornados = 0;
    let vgvTotal = 0;
    let vgvAtivo = 0;
    let lucroComissaoTotal = 0;

    clientesFiltrados.forEach(c => {
      // Contratos do cliente
      let contratos = vendas.filter(v => 
        v.clienteId === c.id || 
        (!v.clienteId && v.cliente && v.cliente.toLowerCase().trim() === c.nome.toLowerCase().trim())
      );

      // Se há filtro por administradora, vendedor, pós-venda ou status da comissão, aplicamos nas cotas
      if (filtroAdministradora !== 'Todas') {
        contratos = contratos.filter(v => v.administradoraNome === filtroAdministradora);
      }
      if (filtroVendedor !== 'Todos') {
        contratos = contratos.filter(v => v.vendedorNome === filtroVendedor);
      }
      if (filtroPosVenda !== 'Todos') {
        contratos = contratos.filter(v => (v.statusPosVenda || 'Em Dias') === filtroPosVenda);
      }
      if (exibirFinanceiro && filtroStatusComissao !== 'Todos') {
        contratos = contratos.filter(v => obterStatusComissaoContrato(v).statusComissao === filtroStatusComissao);
      }

      let temContratoAtivo = false;

      contratos.forEach(v => {
        totalContratos++;
        const valorVenda = Number(v.valorVenda) || 0;
        vgvTotal += valorVenda;

        Object.keys(v.projecaoMensal || {}).sort().forEach(mes => {
          const celula = v.projecaoMensal[mes];
          if (celula?.status === 'Paga') {
            lucroComissaoTotal += (celula.comissaoGerada || 0);
          }
        });

        const { statusComissao } = obterStatusComissaoContrato(v);
        if (statusComissao === 'Estornada') {
          contratosEstornados++;
          contratosCancelados++;
        } else if (statusComissao === 'Cancelada') {
          contratosCancelados++;
        } else {
          contratosAtivos++;
          vgvAtivo += valorVenda;
          temContratoAtivo = true;
          if (statusComissao === 'Finalizada') {
            contratosFinalizados++;
          } else {
            contratosEmAndamento++;
          }
        }
      });

      if (temContratoAtivo) {
        clientesAtivos++;
      } else {
        clientesInativos++;
      }
    });

    return {
      totalClientes: clientesFiltrados.length,
      clientesAtivos,
      clientesInativos,
      totalContratos,
      contratosAtivos,
      contratosEmAndamento,
      contratosFinalizados,
      contratosCancelados,
      contratosEstornados,
      vgvAtivo,
      vgvTotal,
      lucroComissaoTotal
    };
    }, [clientesFiltrados, vendas, filtroAdministradora, filtroVendedor, filtroPosVenda, filtroStatusComissao, exibirFinanceiro]);

  return (
    <Box sx={{ p: 1 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 3, gap: 2, flexWrap: 'wrap' }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
            <Typography variant="h5" sx={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700 }}>
              {isVendedor ? 'Meus Clientes' : 'Base de Clientes'}
            </Typography>
            {modoSomenteLeitura && (
              <Chip
                label={isVendedor ? 'Somente Consulta' : 'Consulta / Auditoria · Somente Leitura'}
                size="small"
                variant="outlined"
                sx={{ fontWeight: 600 }}
              />
            )}
          </Box>
          <Typography variant="caption" sx={{ color: '#94a3b8' }}>
            {modoSomenteLeitura
              ? isVendedor
                ? 'Consulte os clientes da sua carteira, contratos ativos e status de pós-venda.'
                : 'Consulta corporativa da carteira de clientes e histórico de contratos para auditoria.'
              : isVendedor
                ? 'Gerencie os clientes da sua carteira, visualize contratos e acompanhe o pós-venda.'
                : 'Gerencie sua base de clientes, visualize o histórico de contratos e o LTV gerado.'}
          </Typography>
        </Box>
        {!modoSomenteLeitura && (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => handleOpenDialog()}
            sx={{
              borderRadius: 2,
              textTransform: 'none',
              fontWeight: 600
            }}
          >
            Novo Cliente
          </Button>
        )}
      </Box>

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, md: 2.5 }}>
          <TextField
            fullWidth
            placeholder="Buscar por nome, CPF/CNPJ ou telefone..."
            value={termoBusca}
            onChange={(e) => setTermoBusca(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ color: 'text.secondary' }} />
                  </InputAdornment>
                ),
                sx: { borderRadius: 3 }
              }
            }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 1.7 }}>
          <TextField
            select
            fullWidth
            label="Status Cliente"
            value={filtroStatus}
            onChange={(e) => setFiltroStatus(e.target.value)}
            slotProps={{ input: { sx: { borderRadius: 3 } } }}
          >
            {['Todos', 'Ativos', 'Inativos'].map(opt => (
              <MenuItem key={opt} value={opt}>{opt}</MenuItem>
            ))}
          </TextField>
        </Grid>
        {exibirFinanceiro && (
          <Grid size={{ xs: 12, sm: 6, md: 2.1 }}>
            <TextField
              select
              fullWidth
              label="Status da Comissão"
              value={filtroStatusComissao}
              onChange={(e) => setFiltroStatusComissao(e.target.value)}
              slotProps={{ input: { sx: { borderRadius: 3 } } }}
            >
              <MenuItem value="Todos">Todos</MenuItem>
              <MenuItem value="Em andamento" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#3b82f6' }} />
                Em andamento
              </MenuItem>
              <MenuItem value="Finalizada" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#10b981' }} />
                Finalizada
              </MenuItem>
              <MenuItem value="Cancelada" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#ef4444' }} />
                Cancelada
              </MenuItem>
              <MenuItem value="Estornada" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#f59e0b' }} />
                Estornada
              </MenuItem>
            </TextField>
          </Grid>
        )}
        <Grid size={{ xs: 12, sm: 6, md: 1.9 }}>
          <TextField
            select
            fullWidth
            label="Pós-Venda"
            value={filtroPosVenda}
            onChange={(e) => setFiltroPosVenda(e.target.value)}
            slotProps={{ input: { sx: { borderRadius: 3 } } }}
          >
            <MenuItem value="Todos">Todos</MenuItem>
            <MenuItem value="Em Dias" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#10b981' }} />
              Em Dias
            </MenuItem>
            <MenuItem value="Vai Pagar" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#3b82f6' }} />
              Vai Pagar
            </MenuItem>
            <MenuItem value="Vai Atrasar" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#f59e0b' }} />
              Vai Atrasar
            </MenuItem>
            <MenuItem value="Vai Cancelar" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#ef4444' }} />
              Vai Cancelar
            </MenuItem>
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 1.9 }}>
          <TextField
            select
            fullWidth
            label="Administradora"
            value={filtroAdministradora}
            onChange={(e) => setFiltroAdministradora(e.target.value)}
            slotProps={{ input: { sx: { borderRadius: 3 } } }}
          >
            {administradorasUnicas.map(opt => (
              <MenuItem key={opt} value={opt}>{opt}</MenuItem>
            ))}
          </TextField>
        </Grid>
        {!isVendedor && (
          <Grid size={{ xs: 12, sm: 6, md: 1.9 }}>
            <TextField
              select
              fullWidth
              label="Vendedor"
              value={filtroVendedor}
              onChange={(e) => setFiltroVendedor(e.target.value)}
              slotProps={{ input: { sx: { borderRadius: 3 } } }}
            >
              {vendedoresUnicos.map(opt => (
                <MenuItem key={opt} value={opt}>{opt}</MenuItem>
              ))}
            </TextField>
          </Grid>
        )}
      </Grid>

      {/* Cards Totalizadores de Valores e Quantidades (Respondem aos Filtros) */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {/* 1. Quantidade de Clientes */}
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card
            elevation={0}
            sx={{
              borderRadius: 3,
              border: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e5e7eb'}`,
              background: theme.palette.mode === 'dark' ? '#111827' : '#ffffff',
              transition: 'transform 0.2s, box-shadow 0.2s',
              '&:hover': { 
                transform: 'translateY(-2px)',
                boxShadow: theme.palette.mode === 'dark' ? '0 4px 20px rgba(0,0,0,0.5)' : '0 4px 20px rgba(0,0,0,0.05)'
              }
            }}
          >
            <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Total de Clientes
                </Typography>
                <Avatar sx={{ bgcolor: 'rgba(99, 102, 241, 0.12)', color: 'primary.main', width: 34, height: 34 }}>
                  <GroupIcon sx={{ fontSize: 19 }} />
                </Avatar>
              </Box>
              <Typography variant="h6" sx={{ fontWeight: 800, color: 'text.primary', lineHeight: 1.2 }}>
                {metricas.totalClientes} {metricas.totalClientes === 1 ? 'cliente' : 'clientes'}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.5, fontSize: '0.73rem' }}>
                <Box component="span" sx={{ color: 'success.main', fontWeight: 600 }}>{metricas.clientesAtivos} ativos</Box>
                {' • '}
                <Box component="span" sx={{ color: theme.palette.mode === 'dark' ? '#fb923c' : '#ea580c', fontWeight: 600 }}>{metricas.clientesInativos} inativos</Box>
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* 2. Quantidade de Contratos (PACs) */}
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card
            elevation={0}
            sx={{
              borderRadius: 3,
              border: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e5e7eb'}`,
              background: theme.palette.mode === 'dark' ? '#111827' : '#ffffff',
              transition: 'transform 0.2s, box-shadow 0.2s',
              '&:hover': { 
                transform: 'translateY(-2px)',
                boxShadow: theme.palette.mode === 'dark' ? '0 4px 20px rgba(0,0,0,0.5)' : '0 4px 20px rgba(0,0,0,0.05)'
              }
            }}
          >
            <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Total de Contratos (PACs)
                </Typography>
                <Avatar sx={{ bgcolor: 'rgba(59, 130, 246, 0.12)', color: 'info.main', width: 34, height: 34 }}>
                  <AssignmentIcon sx={{ fontSize: 19 }} />
                </Avatar>
              </Box>
              <Typography variant="h6" sx={{ fontWeight: 800, color: 'text.primary', lineHeight: 1.2 }}>
                {metricas.totalContratos} {metricas.totalContratos === 1 ? 'cota' : 'cotas'}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.5, fontSize: '0.72rem' }}>
                <Box component="span" sx={{ color: '#3b82f6', fontWeight: 600 }}>{metricas.contratosEmAndamento} em andam.</Box>
                {' • '}
                <Box component="span" sx={{ color: '#10b981', fontWeight: 600 }}>{metricas.contratosFinalizados} finaliz.</Box>
                {' • '}
                <Box component="span" sx={{ color: 'error.main', fontWeight: 600 }}>{metricas.contratosCancelados} canc.</Box>
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* 3. Valor VGV Ativo em Carteira */}
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card
            elevation={0}
            sx={{
              borderRadius: 3,
              border: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e5e7eb'}`,
              background: theme.palette.mode === 'dark' ? '#111827' : '#ffffff',
              transition: 'transform 0.2s, box-shadow 0.2s',
              '&:hover': { 
                transform: 'translateY(-2px)',
                boxShadow: theme.palette.mode === 'dark' ? '0 4px 20px rgba(0,0,0,0.5)' : '0 4px 20px rgba(0,0,0,0.05)'
              }
            }}
          >
            <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  VGV Ativo em Carteira
                </Typography>
                <Avatar sx={{ bgcolor: 'rgba(245, 158, 11, 0.12)', color: 'warning.main', width: 34, height: 34 }}>
                  <AccountBalanceWalletIcon sx={{ fontSize: 19 }} />
                </Avatar>
              </Box>
              <Typography variant="h6" sx={{ fontWeight: 800, color: 'text.primary', lineHeight: 1.2 }}>
                {formatarMoeda(metricas.vgvAtivo)}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.5, fontSize: '0.73rem' }}>
                Crédito total em cotas ativas
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* 4. Valor Lucro Total da Comissão (LTV) ou Contratos Ativos (para Vendas) */}
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card
            elevation={0}
            sx={{
              borderRadius: 3,
              border: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e5e7eb'}`,
              background: theme.palette.mode === 'dark' ? '#111827' : '#ffffff',
              transition: 'transform 0.2s, box-shadow 0.2s',
              '&:hover': { 
                transform: 'translateY(-2px)',
                boxShadow: theme.palette.mode === 'dark' ? '0 4px 20px rgba(0,0,0,0.5)' : '0 4px 20px rgba(0,0,0,0.05)'
              }
            }}
          >
            <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
              {exibirFinanceiro ? (
                <>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      Lucro da Comissão (LTV)
                    </Typography>
                    <Avatar sx={{ bgcolor: 'rgba(16, 185, 129, 0.12)', color: 'success.main', width: 34, height: 34 }}>
                      <PaymentsIcon sx={{ fontSize: 19 }} />
                    </Avatar>
                  </Box>
                  <Typography variant="h6" sx={{ fontWeight: 800, color: 'success.main', lineHeight: 1.2 }}>
                    {formatarMoeda(metricas.lucroComissaoTotal)}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.5, fontSize: '0.73rem' }}>
                    Total de comissões recebidas
                  </Typography>
                </>
              ) : (
                <>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      Cotas Ativas na Carteira
                    </Typography>
                    <Avatar sx={{ bgcolor: 'rgba(16, 185, 129, 0.12)', color: 'success.main', width: 34, height: 34 }}>
                      <CheckCircleIcon sx={{ fontSize: 19 }} />
                    </Avatar>
                  </Box>
                  <Typography variant="h6" sx={{ fontWeight: 800, color: 'success.main', lineHeight: 1.2 }}>
                    {metricas.contratosAtivos} {metricas.contratosAtivos === 1 ? 'cota ativa' : 'cotas ativas'}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.5, fontSize: '0.73rem' }}>
                    {metricas.contratosEmAndamento} em andamento · {metricas.contratosFinalizados} finalizadas
                  </Typography>
                </>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <TableContainer 
        component={Paper} 
        elevation={0}
        sx={{ 
          borderRadius: 4, 
          border: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e5e7eb'}`,
          background: theme.palette.mode === 'dark' ? '#111827' : '#ffffff' 
        }}
      >
        <Table size="small">
          <TableHead>
            <TableRow sx={{ '& th': { py: 1, whiteSpace: 'nowrap', fontSize: '0.8rem' } }}>
              <TableCell width={40} sx={{ px: 1 }}></TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Nome do Cliente</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Contato</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
              {exibirFinanceiro && <TableCell sx={{ fontWeight: 600 }}>Status da Comissão</TableCell>}
              <TableCell sx={{ fontWeight: 600 }}>Vendedor</TableCell>
              <TableCell sx={{ fontWeight: 600 }} align="center">Total de Contratos</TableCell>
              {exibirFinanceiro && <TableCell sx={{ fontWeight: 600 }} align="right">Lucro Total (LTV)</TableCell>}
              <TableCell align="center" width={90} sx={{ fontWeight: 600, px: 1 }}>Ações</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {clientesFiltrados.length === 0 ? (
              <TableRow>
                <TableCell colSpan={exibirFinanceiro ? 9 : 7} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                  Nenhum cliente encontrado.
                </TableCell>
              </TableRow>
            ) : (
              clientesFiltrados.map((cliente) => (
                <RowCliente 
                  key={cliente.id} 
                  cliente={cliente} 
                  vendas={vendas}
                  empresas={empresas}
                  vendedoresPorId={vendedoresPorId}
                  onEdit={() => handleOpenDialog(cliente)}
                  onDelete={() => onExcluir(cliente.id)}
                  onAtualizarVenda={onAtualizarVenda}
                  onAbrirCliente360={onAbrirCliente360}
                  onNovaVendaParaCliente={podeEditarVendas ? onNovaVendaParaCliente : undefined}
                  onFeedback={onFeedback}
                  theme={theme}
                  isSuperMaster={isSuperMaster}
                  podeExcluir={podeExcluir}
                  exibirFinanceiro={exibirFinanceiro}
                  modoSomenteLeitura={modoSomenteLeitura}
                />
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog
        open={openDialog}
        onClose={handleCloseDialog}
        maxWidth="md"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: '10px' } } }}
      >
        <DialogTitle sx={{ pb: 1.25 }}>
          <Typography variant="h6" sx={{ fontWeight: 700, fontFamily: 'Outfit, sans-serif', lineHeight: 1.2 }}>
            {editingId ? 'Editar Cliente & Perfil CRM' : 'Novo Cliente'}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
            {editingId
              ? 'Atualize os dados essenciais, qualificação e perfil CRM do cliente.'
              : 'Preencha os 5 campos essenciais em 20 segundos ou expanda para o perfil CRM completo.'}
          </Typography>
        </DialogTitle>
        <DialogContent dividers sx={{ p: 2.25 }}>
          <ClienteFormFields
            key={`${editingId || 'novo'}_${dialogSessionKey}`}
            values={formValues}
            onChange={(next) => {
              setFormValues(next);
              if (Object.keys(errors).length > 0) setErrors({});
            }}
            errors={errors}
            vendedores={vendedores}
            isVendedor={isVendedor}
            telefoneObrigatorio={!editingId}
            showCriarOportunidade={!editingId && Boolean(onCriarOportunidadeRapida)}
            defaultExpandedDetalhes={Boolean(editingId)}
          />
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.75 }}>
          <Button onClick={handleCloseDialog} color="inherit" sx={{ borderRadius: '8px', textTransform: 'none' }}>
            Cancelar
          </Button>
          <Button
            onClick={handleSave}
            variant="contained"
            sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 700, px: 2.5 }}
          >
            {editingId
              ? 'Salvar Alterações'
              : formValues.abrirOportunidade && onCriarOportunidadeRapida
                ? 'Salvar e Abrir Oportunidade'
                : 'Salvar Cliente'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

const RowCliente = ({ cliente, vendas, empresas, vendedoresPorId, onEdit, onDelete, theme, isSuperMaster, podeExcluir, onAtualizarVenda, onAbrirCliente360, onNovaVendaParaCliente, onFeedback, exibirFinanceiro, modoSomenteLeitura }: any) => {
  const [open, setOpen] = useState(false);
  
  // Filtrar as vendas vinculadas a este cliente
  // Tentar pelo clienteId (novo padrão) ou pelo nome exato (legado compatível)
  const contratos = useMemo(() => {
    return vendas.filter((v: LancamentoVenda) => 
      v.clienteId === cliente.id || 
      (!v.clienteId && v.cliente && v.cliente.toLowerCase().trim() === cliente.nome.toLowerCase().trim())
    );
  }, [vendas, cliente]);

  const totais = useMemo(() => {
    let lucro = 0;
    let vgvAtivo = 0;
    let ativos = 0;
    let emAndamento = 0;
    let finalizadas = 0;
    let cancelados = 0;
    let estornadas = 0;
    const infosComissao: InfoComissaoContrato[] = [];

    contratos.forEach((v: LancamentoVenda) => {
      let lucroDesteContrato = 0;
      const mesesProjecao = Object.keys(v.projecaoMensal || {}).sort();
      mesesProjecao.forEach(mes => {
        const celula = v.projecaoMensal[mes];
        if (celula?.status === 'Paga') {
          lucroDesteContrato += (celula.comissaoGerada || 0);
        }
      });

      const info = obterStatusComissaoContrato(v);
      infosComissao.push(info);

      if (info.statusComissao === 'Estornada') {
        estornadas++;
        cancelados++;
      } else if (info.statusComissao === 'Cancelada') {
        cancelados++;
      } else {
        ativos++;
        vgvAtivo += Number(v.valorVenda) || 0;
        if (info.statusComissao === 'Finalizada') {
          finalizadas++;
        } else {
          emAndamento++;
        }
      }
      
      lucro += lucroDesteContrato;
    });

    return { lucro, vgvAtivo, ativos, emAndamento, finalizadas, cancelados, estornadas, totalContratos: contratos.length, infosComissao };
  }, [contratos]);

  const vendedoresDoCliente = useMemo(() => {
    const lista = contratos
      .map((v: LancamentoVenda) => v.vendedorNome?.trim())
      .filter(Boolean) as string[];
    const unicos = Array.from(new Set(lista));
    if (unicos.length === 0 && cliente.vendedorId && vendedoresPorId?.get(cliente.vendedorId)) {
      return [vendedoresPorId.get(cliente.vendedorId) as string];
    }
    return unicos;
  }, [contratos, cliente.vendedorId, vendedoresPorId]);

  const isDark = theme.palette.mode === 'dark';
  const temBadgesCrm = Boolean(cliente.qualificacaoLead || cliente.origem || cliente.temperatura);

  const estiloTemperatura =
    cliente.temperatura === 'quente'
      ? {
          label: 'Quente',
          color: isDark ? '#f87171' : '#dc2626',
          bg: isDark ? 'rgba(239, 68, 68, 0.16)' : '#fef2f2',
          border: isDark ? 'rgba(239, 68, 68, 0.35)' : '#fecaca',
        }
      : cliente.temperatura === 'morno'
        ? {
            label: 'Morno',
            color: isDark ? '#fbbf24' : '#b45309',
            bg: isDark ? 'rgba(245, 158, 11, 0.16)' : '#fffbeb',
            border: isDark ? 'rgba(245, 158, 11, 0.35)' : '#fde68a',
          }
        : cliente.temperatura === 'frio'
          ? {
              label: 'Frio',
              color: isDark ? '#60a5fa' : '#2563eb',
              bg: isDark ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff',
              border: isDark ? 'rgba(59, 130, 246, 0.35)' : '#bfdbfe',
            }
          : null;

  return (
    <React.Fragment>
      <TableRow 
        hover
        sx={{ 
          '& > *': { 
            borderBottom: 'unset',
            py: 0.75,
            whiteSpace: 'nowrap'
          },
          '&:hover': {
            bgcolor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)'
          }
        }}
      >
        <TableCell width={40} sx={{ py: 0.75, px: 1 }}>
          <IconButton
            aria-label="expand row"
            size="small"
            onClick={() => setOpen(!open)}
            sx={{ p: 0.5 }}
          >
            {open ? <KeyboardArrowUpIcon fontSize="small" /> : <KeyboardArrowDownIcon fontSize="small" />}
          </IconButton>
        </TableCell>
        <TableCell sx={{ py: 0.75, fontWeight: 500 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.45 }}>
            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
              {onAbrirCliente360 ? (
                <Button
                  variant="text"
                  size="small"
                  onClick={() => onAbrirCliente360(cliente)}
                  sx={{ p: 0, minWidth: 0, fontWeight: 700, fontSize: '0.85rem', textAlign: 'left', justifyContent: 'flex-start' }}
                >
                  {cliente.nome}
                </Button>
              ) : (
                <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.85rem' }}>{cliente.nome}</Typography>
              )}
              <Chip 
                label={empresas?.find((e: Empresa) => e.id === (cliente.empresaId || 'emp_vertex'))?.nome || 'Matriz'} 
                size="small" 
                sx={{ 
                  height: 18, 
                  fontSize: '0.65rem',
                  borderRadius: '6px',
                  bgcolor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
                  fontWeight: 500
                }} 
              />
            </Box>
            {temBadgesCrm && (
              <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
                {cliente.qualificacaoLead && (
                  <Chip
                    label={cliente.qualificacaoLead === 'parcelado' ? 'Parcelado' : 'Indefinido'}
                    size="small"
                    sx={{
                      height: 17,
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      borderRadius: '5px',
                      color:
                        cliente.qualificacaoLead === 'parcelado'
                          ? isDark
                            ? '#34d399'
                            : '#047857'
                          : isDark
                            ? '#cbd5e1'
                            : '#475569',
                      bgcolor:
                        cliente.qualificacaoLead === 'parcelado'
                          ? isDark
                            ? 'rgba(16, 185, 129, 0.15)'
                            : '#ecfdf5'
                          : isDark
                            ? 'rgba(148, 163, 184, 0.14)'
                            : '#f1f5f9',
                      border: `1px solid ${
                        cliente.qualificacaoLead === 'parcelado'
                          ? isDark
                            ? 'rgba(16, 185, 129, 0.35)'
                            : '#a7f3d0'
                          : isDark
                            ? 'rgba(148, 163, 184, 0.28)'
                            : '#cbd5e1'
                      }`,
                    }}
                  />
                )}
                {estiloTemperatura && (
                  <Chip
                    label={estiloTemperatura.label}
                    size="small"
                    sx={{
                      height: 17,
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      borderRadius: '5px',
                      color: estiloTemperatura.color,
                      bgcolor: estiloTemperatura.bg,
                      border: `1px solid ${estiloTemperatura.border}`,
                    }}
                  />
                )}
                {cliente.origem && (
                  <Chip
                    label={cliente.origem}
                    size="small"
                    variant="outlined"
                    sx={{
                      height: 17,
                      fontSize: '0.62rem',
                      fontWeight: 600,
                      borderRadius: '5px',
                      color: 'text.secondary',
                      borderColor: isDark ? 'rgba(255,255,255,0.14)' : '#cbd5e1',
                    }}
                  />
                )}
              </Box>
            )}
          </Box>
        </TableCell>
        <TableCell sx={{ py: 0.75 }}>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, fontSize: '0.82rem' }}>
            <span>{cliente.telefone || '-'}</span>
            {cliente.email && (
              <Typography component="span" variant="caption" color="text.secondary" sx={{ fontSize: '0.78rem' }}>
                • {cliente.email}
              </Typography>
            )}
          </Box>
        </TableCell>
        <TableCell sx={{ py: 0.75 }}>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
            {totais.ativos > 0 ? (
              <Chip label="Ativo" size="small" color="success" sx={{ height: 20, fontSize: '0.68rem', fontWeight: 600 }} />
            ) : (
              <Chip 
                label="Inativo" 
                size="small" 
                sx={{ 
                  height: 20, 
                  fontSize: '0.68rem', 
                  fontWeight: 600,
                  bgcolor: theme.palette.mode === 'dark' ? '#c2410c' : '#ea580c',
                  color: '#ffffff'
                }} 
              />
            )}
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
              ({totais.ativos} ativ. / {totais.cancelados} inat.)
            </Typography>
          </Box>
        </TableCell>
        {exibirFinanceiro && (
          <TableCell sx={{ py: 0.75 }}>
            {totais.totalContratos === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.8rem' }}>-</Typography>
            ) : totais.totalContratos === 1 ? (() => {
              const info = totais.infosComissao[0];
              const est = CONFIG_STATUS_COMISSAO[info.statusComissao];
              const isDark = theme.palette.mode === 'dark';
              const periodoLabel = info.mesInicio && info.mesFim
                ? `${formatarChaveMesExibicao(info.mesInicio)} → ${formatarChaveMesExibicao(info.mesFim)}`
                : '';
              return (
                <Tooltip title={periodoLabel ? `Período: ${periodoLabel} (${info.parcelasPagas}/${info.totalParcelas} pagas)` : `${info.parcelasPagas}/${info.totalParcelas} parcelas pagas`} arrow placement="top">
                  <Chip
                    label={`${info.statusComissao} (${info.parcelasPagas}/${info.totalParcelas})`}
                    size="small"
                    sx={{
                      height: 21,
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      color: est.color,
                      bgcolor: isDark ? est.bgDark : est.bgLight,
                      border: `1px solid ${isDark ? est.borderDark : est.borderLight}`,
                    }}
                  />
                </Tooltip>
              );
            })() : (
              <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
                {totais.emAndamento > 0 && (
                  <Chip
                    label={`${totais.emAndamento} Em andamento`}
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      color: CONFIG_STATUS_COMISSAO['Em andamento'].color,
                      bgcolor: theme.palette.mode === 'dark' ? CONFIG_STATUS_COMISSAO['Em andamento'].bgDark : CONFIG_STATUS_COMISSAO['Em andamento'].bgLight,
                      border: `1px solid ${theme.palette.mode === 'dark' ? CONFIG_STATUS_COMISSAO['Em andamento'].borderDark : CONFIG_STATUS_COMISSAO['Em andamento'].borderLight}`,
                    }}
                  />
                )}
                {totais.finalizadas > 0 && (
                  <Chip
                    label={`${totais.finalizadas} Finalizada${totais.finalizadas > 1 ? 's' : ''}`}
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      color: CONFIG_STATUS_COMISSAO['Finalizada'].color,
                      bgcolor: theme.palette.mode === 'dark' ? CONFIG_STATUS_COMISSAO['Finalizada'].bgDark : CONFIG_STATUS_COMISSAO['Finalizada'].bgLight,
                      border: `1px solid ${theme.palette.mode === 'dark' ? CONFIG_STATUS_COMISSAO['Finalizada'].borderDark : CONFIG_STATUS_COMISSAO['Finalizada'].borderLight}`,
                    }}
                  />
                )}
                {(totais.cancelados - totais.estornadas) > 0 && (
                  <Chip
                    label={`${totais.cancelados - totais.estornadas} Cancelada${(totais.cancelados - totais.estornadas) > 1 ? 's' : ''}`}
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      color: CONFIG_STATUS_COMISSAO['Cancelada'].color,
                      bgcolor: theme.palette.mode === 'dark' ? CONFIG_STATUS_COMISSAO['Cancelada'].bgDark : CONFIG_STATUS_COMISSAO['Cancelada'].bgLight,
                      border: `1px solid ${theme.palette.mode === 'dark' ? CONFIG_STATUS_COMISSAO['Cancelada'].borderDark : CONFIG_STATUS_COMISSAO['Cancelada'].borderLight}`,
                    }}
                  />
                )}
                {totais.estornadas > 0 && (
                  <Chip
                    label={`${totais.estornadas} Estornada${totais.estornadas > 1 ? 's' : ''}`}
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      color: CONFIG_STATUS_COMISSAO['Estornada'].color,
                      bgcolor: theme.palette.mode === 'dark' ? CONFIG_STATUS_COMISSAO['Estornada'].bgDark : CONFIG_STATUS_COMISSAO['Estornada'].bgLight,
                      border: `1px solid ${theme.palette.mode === 'dark' ? CONFIG_STATUS_COMISSAO['Estornada'].borderDark : CONFIG_STATUS_COMISSAO['Estornada'].borderLight}`,
                    }}
                  />
                )}
              </Box>
            )}
          </TableCell>
        )}
        <TableCell sx={{ py: 0.75 }}>
          {vendedoresDoCliente.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.82rem' }}>
              -
            </Typography>
          ) : (
            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, flexWrap: 'nowrap' }}>
              <Typography variant="body2" sx={{ fontSize: '0.82rem', fontWeight: 500, color: 'text.primary' }}>
                {vendedoresDoCliente[0]}
              </Typography>
              {vendedoresDoCliente.length > 1 && (
                <Tooltip title={vendedoresDoCliente.join(', ')} arrow placement="top">
                  <Chip 
                    label={`+${vendedoresDoCliente.length - 1}`} 
                    size="small" 
                    sx={{ 
                      height: 18, 
                      fontSize: '0.65rem', 
                      fontWeight: 600,
                      cursor: 'pointer',
                      bgcolor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' 
                    }} 
                  />
                </Tooltip>
              )}
            </Box>
          )}
        </TableCell>
        <TableCell align="center" sx={{ py: 0.75 }}>
          <Chip 
            label={`${totais.totalContratos} PAC(s)`} 
            size="small" 
            sx={{ 
              height: 20,
              fontSize: '0.72rem',
              fontWeight: 600, 
              bgcolor: totais.ativos > 0 ? 'rgba(59, 130, 246, 0.1)' : 'rgba(148, 163, 184, 0.1)',
              color: totais.ativos > 0 ? 'info.main' : 'text.secondary'
            }} 
          />
        </TableCell>
        {exibirFinanceiro && (
          <TableCell align="right" sx={{ py: 0.75, fontWeight: 700, color: 'success.main', fontSize: '0.85rem' }}>
            {formatarMoeda(totais.lucro)}
          </TableCell>
        )}
        <TableCell align="center" sx={{ py: 0.75, px: 1, whiteSpace: 'nowrap' }}>
          {onAbrirCliente360 && (
            <Tooltip title="Abrir Ficha 360°">
              <Button size="small" variant="outlined" onClick={() => onAbrirCliente360(cliente)} sx={{ mr: 0.5, py: 0.2, px: 1, minWidth: 0, fontSize: '0.7rem' }}>
                360°
              </Button>
            </Tooltip>
          )}
          {!modoSomenteLeitura && onNovaVendaParaCliente && (
            <Tooltip title="Nova Venda para este cliente">
              <IconButton size="small" onClick={() => onNovaVendaParaCliente(cliente)} color="success" sx={{ p: 0.5 }}>
                <AddIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {!modoSomenteLeitura && (
            <IconButton size="small" onClick={onEdit} color="primary" sx={{ p: 0.5 }}>
              <EditIcon fontSize="small" />
            </IconButton>
          )}
          {!modoSomenteLeitura && (podeExcluir ?? Boolean(isSuperMaster)) && (
            <IconButton size="small" onClick={onDelete} color="error" sx={{ p: 0.5, ml: 0.5 }}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          )}
        </TableCell>
      </TableRow>
      <TableRow>
        <TableCell style={{ paddingBottom: 0, paddingTop: 0 }} colSpan={exibirFinanceiro ? 9 : 7}>
          <Collapse in={open} timeout="auto" unmountOnExit>
            <Box sx={{ margin: 1.5, p: 2.5, bgcolor: theme.palette.mode === 'dark' ? 'rgba(15, 23, 42, 0.5)' : '#f8fafc', borderRadius: 3, border: `1px solid ${theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.05)' : '#e2e8f0'}` }}>
              
              {/* Resumo do Cliente com Lucro Totalizado */}
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 2.5, alignItems: 'center' }}>
                <Box sx={{ p: 1, px: 1.8, borderRadius: 2, bgcolor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.03)' : '#ffffff', border: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e2e8f0'}` }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <CheckCircleIcon sx={{ fontSize: 15, color: '#3b82f6' }} /> Em Andamento
                  </Typography>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{totais.emAndamento} cotas</Typography>
                </Box>
                <Box sx={{ p: 1, px: 1.8, borderRadius: 2, bgcolor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.03)' : '#ffffff', border: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e2e8f0'}` }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <CheckCircleIcon sx={{ fontSize: 15, color: 'success.main' }} /> Finalizadas
                  </Typography>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{totais.finalizadas} cotas</Typography>
                </Box>
                <Box sx={{ p: 1, px: 1.8, borderRadius: 2, bgcolor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.03)' : '#ffffff', border: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e2e8f0'}` }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <CancelIcon sx={{ fontSize: 15, color: 'error.main' }} /> Cancelados / Estorn.
                  </Typography>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{totais.cancelados} cotas</Typography>
                </Box>
                <Box sx={{ p: 1, px: 1.8, borderRadius: 2, bgcolor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.03)' : '#ffffff', border: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e2e8f0'}` }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <MonetizationOnIcon sx={{ fontSize: 15, color: 'primary.main' }} /> VGV Ativo
                  </Typography>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{formatarMoeda(totais.vgvAtivo)}</Typography>
                </Box>
                {exibirFinanceiro && (
                  <Box sx={{ p: 1, px: 2, borderRadius: 2, bgcolor: theme.palette.mode === 'dark' ? 'rgba(34, 197, 94, 0.1)' : '#f0fdf4', border: '1px solid', borderColor: theme.palette.mode === 'dark' ? 'rgba(34, 197, 94, 0.25)' : '#bbf7d0' }}>
                    <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: 'success.main', fontWeight: 600 }}>
                      <MonetizationOnIcon sx={{ fontSize: 15, color: 'success.main' }} /> Lucro Total da Comissão (LTV)
                    </Typography>
                    <Typography variant="subtitle2" sx={{ fontWeight: 800, color: 'success.main', fontSize: '0.95rem' }}>
                      {formatarMoeda(totais.lucro)}
                    </Typography>
                  </Box>
                )}
                {cliente.observacoes && (
                  <Box sx={{ ml: { xs: 0, sm: 'auto' }, maxWidth: 350, p: 1, px: 1.5, borderRadius: 2, bgcolor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.02)' : 'rgba(0, 0, 0, 0.02)' }}>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <AssignmentIcon sx={{ fontSize: 14 }} /> Observações:
                    </Typography>
                    <Typography variant="caption" sx={{ fontStyle: 'italic', display: 'block' }}>"{cliente.observacoes}"</Typography>
                  </Box>
                )}
              </Box>

              <Typography variant="subtitle2" gutterBottom component="div" sx={{ fontWeight: 600, fontSize: '0.85rem' }}>
                Histórico de Contratos (PACs)
              </Typography>
              <Table size="small" aria-label="contratos">
                <TableHead>
                  <TableRow sx={{ '& th': { py: 0.8, whiteSpace: 'nowrap', fontSize: '0.78rem' } }}>
                    <TableCell>PAC</TableCell>
                    <TableCell>Segmento</TableCell>
                    <TableCell>Vendedor</TableCell>
                    <TableCell>Data da Venda</TableCell>
                    <TableCell align="right">Valor (Crédito)</TableCell>
                    {exibirFinanceiro && <TableCell align="right">Lucro da Comissão</TableCell>}
                    <TableCell align="center">Status Cliente</TableCell>
                    {exibirFinanceiro && <TableCell align="center">Status da Comissão</TableCell>}
                    <TableCell align="center">Status Pós-Venda</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {contratos.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={exibirFinanceiro ? 9 : 7} align="center" sx={{ py: 2, color: 'text.secondary' }}>Nenhum contrato lançado</TableCell>
                    </TableRow>
                  ) : contratos.map((venda: LancamentoVenda) => {
                    let lucroDesteContrato = 0;
                    Object.keys(venda.projecaoMensal || {}).sort().forEach(mes => {
                      const celula = venda.projecaoMensal[mes];
                      if (celula?.status === 'Paga') {
                        lucroDesteContrato += (celula.comissaoGerada || 0);
                      }
                    });
                    const infoComissao = obterStatusComissaoContrato(venda);
                    const isCancelado = infoComissao.statusComissao === 'Cancelada' || infoComissao.statusComissao === 'Estornada';
                    const estiloComissao = CONFIG_STATUS_COMISSAO[infoComissao.statusComissao];
                    const isDark = theme.palette.mode === 'dark';
                    const periodoStr = infoComissao.mesInicio && infoComissao.mesFim
                      ? `${formatarChaveMesExibicao(infoComissao.mesInicio)} → ${formatarChaveMesExibicao(infoComissao.mesFim)}`
                      : '';
                    const statusPosVenda: StatusPosVenda = venda.statusPosVenda || 'Em Dias';

                    const configEstilo = {
                      'Em Dias': {
                        color: '#10b981',
                        bgColor: theme.palette.mode === 'dark' ? 'rgba(16, 185, 129, 0.12)' : '#ecfdf5',
                        borderColor: theme.palette.mode === 'dark' ? 'rgba(16, 185, 129, 0.3)' : '#a7f3d0'
                      },
                      'Vai Pagar': {
                        color: '#3b82f6',
                        bgColor: theme.palette.mode === 'dark' ? 'rgba(59, 130, 246, 0.12)' : '#eff6ff',
                        borderColor: theme.palette.mode === 'dark' ? 'rgba(59, 130, 246, 0.3)' : '#bfdbfe'
                      },
                      'Vai Atrasar': {
                        color: '#f59e0b',
                        bgColor: theme.palette.mode === 'dark' ? 'rgba(245, 158, 11, 0.12)' : '#fffbeb',
                        borderColor: theme.palette.mode === 'dark' ? 'rgba(245, 158, 11, 0.3)' : '#fde68a'
                      },
                      'Vai Cancelar': {
                        color: '#ef4444',
                        bgColor: theme.palette.mode === 'dark' ? 'rgba(239, 68, 68, 0.12)' : '#fef2f2',
                        borderColor: theme.palette.mode === 'dark' ? 'rgba(239, 68, 68, 0.3)' : '#fecaca'
                      }
                    }[statusPosVenda] || {
                      color: '#10b981',
                      bgColor: theme.palette.mode === 'dark' ? 'rgba(16, 185, 129, 0.12)' : '#ecfdf5',
                      borderColor: theme.palette.mode === 'dark' ? 'rgba(16, 185, 129, 0.3)' : '#a7f3d0'
                    };

                    return (
                      <TableRow key={venda.id} hover sx={{ '& td': { py: 0.6 } }}>
                        <TableCell component="th" scope="row" sx={{ fontWeight: 500 }}>
                          {venda.pac || '-'}
                        </TableCell>
                        <TableCell>{venda.segmento}</TableCell>
                        <TableCell sx={{ fontSize: '0.8rem' }}>{venda.vendedorNome || '-'}</TableCell>
                        <TableCell>{venda.dataVenda ? new Date(venda.dataVenda + 'T00:00:00').toLocaleDateString('pt-BR') : '-'}</TableCell>
                        <TableCell align="right">{formatarMoeda(venda.valorVenda)}</TableCell>
                        {exibirFinanceiro && (
                          <TableCell align="right" sx={{ fontWeight: 600, color: 'success.main' }}>
                            {formatarMoeda(lucroDesteContrato)}
                          </TableCell>
                        )}
                        <TableCell align="center">
                          <Chip 
                            label={isCancelado ? 'Cancelado' : 'Ativo'} 
                            size="small"
                            color={isCancelado ? 'error' : 'success'}
                            variant="outlined"
                            sx={{ height: 18, fontSize: '0.65rem' }}
                          />
                        </TableCell>
                        {exibirFinanceiro && (
                          <TableCell align="center">
                            <Tooltip
                              title={
                                periodoStr
                                  ? `Ciclo: ${periodoStr} (${infoComissao.parcelasPagas} de ${infoComissao.totalParcelas} parcelas pagas)`
                                  : `${infoComissao.parcelasPagas} de ${infoComissao.totalParcelas} parcelas pagas`
                              }
                              arrow
                              placement="top"
                            >
                              <Chip
                                label={`${infoComissao.statusComissao} (${infoComissao.parcelasPagas}/${infoComissao.totalParcelas})`}
                                size="small"
                                sx={{
                                  height: 20,
                                  fontSize: '0.66rem',
                                  fontWeight: 700,
                                  color: estiloComissao.color,
                                  bgcolor: isDark ? estiloComissao.bgDark : estiloComissao.bgLight,
                                  border: `1px solid ${isDark ? estiloComissao.borderDark : estiloComissao.borderLight}`,
                                }}
                              />
                            </Tooltip>
                          </TableCell>
                        )}
                        <TableCell align="center">
                          {modoSomenteLeitura ? (
                            <Chip
                              label={statusPosVenda}
                              size="small"
                              sx={{
                                height: 22,
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                border: '1px solid',
                                borderColor: configEstilo.borderColor,
                                bgcolor: configEstilo.bgColor,
                                color: configEstilo.color,
                              }}
                            />
                          ) : (
                            <Select
                              value={statusPosVenda}
                              size="small"
                              variant="standard"
                              disableUnderline
                              onChange={(e) => {
                                const novoStatus = e.target.value as StatusPosVenda;
                                if (onAtualizarVenda) {
                                  onAtualizarVenda({
                                    ...venda,
                                    statusPosVenda: novoStatus
                                  });
                                  onFeedback?.(`Pós-venda atualizado para "${novoStatus}".`, 'success');
                                }
                              }}
                              sx={{
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                borderRadius: '12px',
                                border: '1px solid',
                                borderColor: configEstilo.borderColor,
                                bgcolor: configEstilo.bgColor,
                                color: configEstilo.color,
                                transition: 'all 0.15s ease-in-out',
                                '&:hover': {
                                  filter: 'brightness(1.08)'
                                },
                                '& .MuiSelect-select': {
                                  py: 0.2,
                                  px: 1,
                                  pr: '20px !important',
                                  display: 'flex',
                                  alignItems: 'center'
                                },
                                '& .MuiSelect-icon': {
                                  color: configEstilo.color,
                                  fontSize: '0.95rem',
                                  right: 1
                                }
                              }}
                            >
                              <MenuItem value="Em Dias" sx={{ fontSize: '0.72rem', fontWeight: 600, color: '#10b981', display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#10b981' }} />
                                Em Dias
                              </MenuItem>
                              <MenuItem value="Vai Pagar" sx={{ fontSize: '0.72rem', fontWeight: 600, color: '#3b82f6', display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#3b82f6' }} />
                                Vai Pagar
                              </MenuItem>
                              <MenuItem value="Vai Atrasar" sx={{ fontSize: '0.72rem', fontWeight: 600, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#f59e0b' }} />
                                Vai Atrasar
                              </MenuItem>
                              <MenuItem value="Vai Cancelar" sx={{ fontSize: '0.72rem', fontWeight: 600, color: '#ef4444', display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#ef4444' }} />
                                Vai Cancelar
                              </MenuItem>
                            </Select>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Box>
          </Collapse>
        </TableCell>
      </TableRow>
    </React.Fragment>
  );
};
