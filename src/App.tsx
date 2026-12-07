import { useState, useEffect, useMemo } from 'react';
import {
  ThemeProvider,
  createTheme,
  CssBaseline,
  Box,
  Container,
  Typography,
  Tabs,
  Tab,
  Button,
  IconButton,
  Tooltip,
  TextField,
  Divider,
  Chip
} from '@mui/material';
import StorageIcon from '@mui/icons-material/Storage';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import AssessmentIcon from '@mui/icons-material/Assessment';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import FilterAltIcon from '@mui/icons-material/FilterAlt';
import DashboardIcon from '@mui/icons-material/Dashboard';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import GroupIcon from '@mui/icons-material/Group';
import BusinessIcon from '@mui/icons-material/Business';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import AddIcon from '@mui/icons-material/Add';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { ImportarRelatorioComissaoModal } from './components/ImportarRelatorioComissaoModal';
import { EmpresasCadastro } from './components/EmpresasCadastro';
import { RegrasFilha } from './components/RegrasFilha';
import { AdministradorasCadastro } from './components/AdministradorasCadastro';
import { NovaVendaDialog } from './components/NovaVenda';
import { formatarData } from './utils/formatters';
import { aplicarRecalculoVenda, type EscopoRecalculo } from './utils/recalculoRegra';

import { type RegraMaster, type RegraFilha, type LancamentoVenda, type Vendedor, type Usuario, type StatusComissao, type Empresa, type Administradora, type Cliente } from './types';
import { INITIAL_VENDEDORES, calcularTotaisLinha } from './data/initialData';
import { KPISection } from './components/KPISection';
import { SimuladorVendas } from './components/SimuladorVendas';
import { RegrasMaster } from './components/RegrasMaster';
import { AnalyticsCharts } from './components/AnalyticsCharts';
import { Login } from './components/Login';
import { UsuariosCadastro } from './components/UsuariosCadastro';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ClientesCadastro } from './components/ClientesCadastro';
import { RelatorioRetencaoLTV } from './components/RelatorioRetencaoLTV';
import { ComissoesVendedores } from './components/ComissoesVendedores';
import { RelatorioRecebimentos } from './components/RelatorioRecebimentos';
import { RelatorioComissoes } from './components/RelatorioComissoes';
import { RepasseEmpresas } from './components/RepasseEmpresas';
import { DashboardVendedores } from './components/DashboardVendedores';
import {
  obterVendedoresSupabase,
  obterRegrasSupabase,
  obterVendasSupabase,
  salvarVendedorSupabase,
  salvarRegraSupabase,
  excluirRegraSupabase,
  salvarVendaSupabase,
  excluirVendaSupabase,
  excluirVendasEspelhoSupabase,
  obterRegrasFilhaSupabase,
  obterRegrasFilhaLocal,
  inicializarUsuarioMaster,
  inicializarEmpresasPadrao,
  obterAdministradorasLocais,
  obterAdministradorasSupabase,
  inicializarAdministradorasPadrao,
  migrarTabelaClientes,
  obterClientesSupabase,
  salvarClienteSupabase,
  excluirClienteSupabase
} from './utils/supabase';
import CloudQueueIcon from '@mui/icons-material/CloudQueue';
import CloudDoneIcon from '@mui/icons-material/CloudDone';
import CloudOffIcon from '@mui/icons-material/CloudOff';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import LogoutIcon from '@mui/icons-material/Logout';
import SettingsIcon from '@mui/icons-material/Settings';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import PaymentsIcon from '@mui/icons-material/Payments';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { ConectarIAModal } from './components/ConectarIAModal';
import { APP_VERSION } from './version';
const migrarDadosStatusRecebida = async (
  vendasOriginais: LancamentoVenda[],
  salvarNoSupabase: boolean = false
): Promise<{ novasVendas: LancamentoVenda[]; alterou: boolean }> => {
  let alterouAlguma = false;
  const novasVendas = await Promise.all(
    vendasOriginais.map(async (venda) => {
      let vendaAlterada = false;
      const projecaoAtualizada = { ...venda.projecaoMensal };

      Object.keys(projecaoAtualizada).forEach((mesKey) => {
        const parcela = projecaoAtualizada[mesKey];
        if (parcela && (parcela.status as string) === 'Recebida') {
          projecaoAtualizada[mesKey] = {
            ...parcela,
            status: 'Paga',
            recebida: true
          };
          vendaAlterada = true;
          alterouAlguma = true;
        }
      });

      if (vendaAlterada) {
        const { totalVendas, totalComissoes } = calcularTotaisLinha(
          projecaoAtualizada,
          venda.percentualComissao,
          venda.qtdParcelas,
          venda.tipoTabela,
          venda.percentualAdesao,
          venda.percentualMensal,
          venda.percentuaisParcelas,
          venda.valorParcela
        );
        const vendaNova = {
          ...venda,
          projecaoMensal: projecaoAtualizada,
          totalVendas,
          totalComissoes
        };
        if (salvarNoSupabase) {
          try {
            await salvarVendaSupabase(vendaNova);
            console.log(`[MIGRAÇÃO] Venda ${venda.id} migrada no Supabase.`);
          } catch (err) {
            console.error(`[MIGRAÇÃO] Erro ao migrar venda ${venda.id}:`, err);
          }
        }
        return vendaNova;
      }
      return venda;
    })
  );
  return { novasVendas, alterou: alterouAlguma };
};

function App() {
  // Estado do tema (Claro/Escuro) - Padrão escuro por ser premium e financeiro
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('apex_dark_mode');
    return saved ? saved === 'true' : true;
  });

  const [sidebarContraida, setSidebarContraida] = useState<boolean>(() => {
    const saved = localStorage.getItem('apex_sidebar_collapsed');
    return saved ? saved === 'true' : false;
  });

  useEffect(() => {
    localStorage.setItem('apex_sidebar_collapsed', String(sidebarContraida));
  }, [sidebarContraida]);

  // Tema Customizado Material UI v6
  const theme = useMemo(() => createTheme({
    palette: {
      mode: darkMode ? 'dark' : 'light',
      primary: {
        main: '#6366f1', // Indigo elegante
        dark: '#4f46e5',
        light: '#818cf8',
      },
      secondary: {
        main: '#f59e0b', // Âmbar / Ouro comercial
      },
      success: {
        main: '#10b981', // Verde esmeralda para comissão
        dark: '#059669',
      },
      background: {
        default: darkMode ? '#0b0f19' : '#f8fafc', // Fundo azul profundo moderno ou cinza claro
        paper: darkMode ? '#111827' : '#ffffff',
      },
      text: {
        primary: darkMode ? '#f9fafb' : '#0f172a',
        secondary: darkMode ? '#9ca3af' : '#475569',
      },
    },
    typography: {
      fontFamily: 'Inter, sans-serif',
      h1: { fontFamily: 'Outfit, sans-serif' },
      h2: { fontFamily: 'Outfit, sans-serif' },
      h3: { fontFamily: 'Outfit, sans-serif' },
      h4: { fontFamily: 'Outfit, sans-serif' },
      h5: { fontFamily: 'Outfit, sans-serif' },
      h6: { fontFamily: 'Outfit, sans-serif' },
    },
    components: {
      MuiButton: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            borderRadius: 8,
            fontWeight: 600,
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderColor: darkMode ? '#1f2937' : '#e5e7eb',
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
          },
        },
      },
    },
  }), [darkMode]);

  // Estado do Usuário Autenticado (Sessão)
  const [usuarioLogado, setUsuarioLogado] = useState<Usuario | null>(() => {
    const saved = localStorage.getItem('apex_usuario_sessao');
    return saved ? JSON.parse(saved) : null;
  });
  const [modalConectarIA, setModalConectarIA] = useState(false);

  useEffect(() => {
    if (usuarioLogado) {
      localStorage.setItem('apex_usuario_sessao', JSON.stringify(usuarioLogado));
    } else {
      localStorage.removeItem('apex_usuario_sessao');
    }
  }, [usuarioLogado]);

  // Estados do Banco de Dados Master e Simulações
  const [regras, setRegras] = useState<RegraMaster[]>(() => {
    const saved = localStorage.getItem('apex_regras_master');
    let lista = saved ? JSON.parse(saved) : [];
    // Remove as referências de tabelas hardcoded (r1 a r9) do cache local
    lista = lista.filter((r: RegraMaster) => !['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9'].includes(r.id));
    return lista;
  });

  const [vendas, setVendas] = useState<LancamentoVenda[]>(() => {
    const saved = localStorage.getItem('apex_lancamentos_vendas');
    let lista: LancamentoVenda[] = saved ? JSON.parse(saved) : [];
    // Remove vendas hardcoded (v1 a v3)
    lista = lista.filter(v => !['v1', 'v2', 'v3'].includes(v.id));
    return lista.map(v => ({ ...v, empresaId: v.empresaId || 'emp_vertex' }));
  });

  const [vendedores, setVendedores] = useState<Vendedor[]>(() => {
    const saved = localStorage.getItem('apex_vendedores');
    const lista: Vendedor[] = saved ? JSON.parse(saved) : INITIAL_VENDEDORES;
    return lista.map(v => ({ ...v, empresaId: v.empresaId || 'emp_vertex' }));
  });

  const [clientes, setClientes] = useState<Cliente[]>(() => {
    const saved = localStorage.getItem('apex_clientes');
    return saved ? JSON.parse(saved) : [];
  });

  const [abaAtiva, setAbaAtiva] = useState<'dashboard' | 'dashboard_vendedores' | 'vendas' | 'clientes' | 'comissoes' | 'relatorio' | 'relatorio_comissoes' | 'repasse_empresas' | 'configuracoes' | 'retencao_ltv' | 'conciliacao_pdf'>('dashboard');
  const [subAbaAtiva, setSubAbaAtiva] = useState<'regras' | 'regras_filha' | 'vendedores' | 'acessos' | 'empresas' | 'administradoras'>('regras');

  // Multi-tenant: empresas
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [empresaFiltroMaster, setEmpresaFiltroMaster] = useState<string>(''); // '' = todas

  // Administradoras de Consórcio
  const [administradoras, setAdministradoras] = useState<Administradora[]>(() => {
    try { return obterAdministradorasLocais(); } catch { return []; }
  });

  // Regras Filha (percentuais customizados das empresas filhas)
  const [regrasFilha, setRegrasFilha] = useState<RegraFilha[]>(() => {
    try { return obterRegrasFilhaLocal(); } catch { return []; }
  });

  const isSuperMaster = usuarioLogado?.role === 'super_master' || usuarioLogado?.email?.toLowerCase() === 'master@apex.com';
  const isAdminOuMaster = isSuperMaster || usuarioLogado?.role === 'master' || usuarioLogado?.role === 'editor' || usuarioLogado?.role === 'representante' || (usuarioLogado?.role as string) === 'admin';
  const canFilterCompany = isSuperMaster || usuarioLogado?.role === 'financeiro_master';
  const podeVerFinanceiro = isSuperMaster || usuarioLogado?.role === 'master' || usuarioLogado?.role === 'financeiro' || usuarioLogado?.role === 'financeiro_master' || usuarioLogado?.role === 'representante';
  const [modalNovaVendaGlobal, setModalNovaVendaGlobal] = useState(false);
  const [modalImportarPdfGlobal, setModalImportarPdfGlobal] = useState(false);

  // Empresa do usuário logado
  const empresaAtual = useMemo(() =>
    empresas.find(e => e.id === (usuarioLogado?.empresaId || 'emp_vertex')),
    [empresas, usuarioLogado]
  );

  // Verifica se a empresa do usuário é uma filha
  const empresaAtualEhFilha = useMemo(() => !!empresaAtual?.empresaMaeId, [empresaAtual]);

  // Controle de acesso à aba de Repasse às Empresas
  const podeGerenciarRepasse = useMemo(() => {
    if (!usuarioLogado) return false;
    if (isSuperMaster || usuarioLogado.role === 'financeiro_master') return true;
    return !empresaAtualEhFilha && (usuarioLogado.role === 'master' || usuarioLogado.role === 'financeiro');
  }, [usuarioLogado, isSuperMaster, empresaAtualEhFilha]);

  const podeVerAbaRepasse = useMemo(() => {
    if (!usuarioLogado || usuarioLogado.role === 'vendedor') return false;
    if (isSuperMaster || usuarioLogado.role === 'financeiro_master') return true;
    if (empresaAtualEhFilha) return true;
    // Master/Financeiro de empresa mãe vê se tiver filhas vinculadas
    return podeGerenciarRepasse && empresas.some(e => e.empresaMaeId === usuarioLogado.empresaId);
  }, [usuarioLogado, isSuperMaster, empresaAtualEhFilha, podeGerenciarRepasse, empresas]);

  // Regras efetivas para exibição no SimuladorVendas:
  // Se for uma empresa filha, usa as regrasMaster da mãe mas sobrescreve % com os da filha.
  const regrasEfetivasParaEmpresaAtual = useMemo((): RegraMaster[] => {
    const empId = usuarioLogado?.empresaId || 'emp_vertex';
    const empObj = empresas.find(e => e.id === empId);

    if (!empObj?.empresaMaeId) {
      // Empresa mãe ou standalone: vê apenas as regras da sua empresa (ou globais)
      return regras.filter(r => !r.empresaId || r.empresaId === empId);
    }

    // Empresa filha: mostra as regras da empresa mãe com os %s da filha sobrepostos, MAIS as regras próprias da filha
    const regrasDaMae = regras.filter(r => !r.empresaId || r.empresaId === empObj.empresaMaeId);
    const regrasDaFilha = regras.filter(r => r.empresaId === empId);

    const regrasMaeEfetivas = regrasDaMae.map(rm => {
      const rFilha = regrasFilha.find(
        rf => rf.regraMasterId === rm.id && rf.empresaFilhaId === empId
      );
      if (rFilha) {
        return {
          ...rm,
          tipoTabela: rFilha.tipoTabela || rm.tipoTabela || 'Linear',
          percentualComissao: rFilha.percentualComissao,
          percentualAdesao: rFilha.percentualAdesao ?? rm.percentualAdesao,
          percentualMensal: rFilha.percentualMensal ?? rm.percentualMensal,
          percentuaisParcelas: rFilha.percentuaisParcelas ?? rm.percentuaisParcelas,
          percentualComissaoContemplacao: rFilha.percentualComissaoContemplacao ?? rm.percentualComissaoContemplacao,
        };
      }
      return rm; // Sem regra filha: usa o % da mãe
    });
    
    return [...regrasMaeEfetivas, ...regrasDaFilha];
  }, [regras, regrasFilha, empresas, usuarioLogado]);

  // Para o super_master e financeiro_master que está filtrando por empresa, também precisa de regras filtradas
  const regrasParaExibicao = useMemo((): RegraMaster[] => {
    if (canFilterCompany) return regras; // Super/Financeiro master vê tudo (filtro interno)
    return regrasEfetivasParaEmpresaAtual;
  }, [canFilterCompany, regras, regrasEfetivasParaEmpresaAtual]);

  // Vendas e Vendedores filtrados por empresa e por vendedor
  const vendasFiltradas = useMemo(() => {
    if (!usuarioLogado) return vendas;
    let base = vendas;
    if (canFilterCompany) {
      if (empresaFiltroMaster) {
        base = base.filter(v => (v.empresaId || 'emp_vertex') === empresaFiltroMaster);
      }
    } else {
      const empId = usuarioLogado.empresaId || 'emp_vertex';
      base = base.filter(v => (v.empresaId || 'emp_vertex') === empId);
      // Empresas filhas NÃO enxergam vendas espelho (geradas para a mãe)
      if (empresaAtualEhFilha) {
        base = base.filter(v => !v.isVendaEspelho);
      }
    }
    // Se o usuário logado for um Vendedor, filtra estritamente as suas próprias vendas
    if (usuarioLogado.role === 'vendedor' || usuarioLogado.vendedorId) {
      const vId = usuarioLogado.vendedorId;
      const vNome = usuarioLogado.nome.toLowerCase();
      base = base.filter(v => !v.isVendaEspelho && ((vId && v.vendedorId === vId) || v.vendedorNome?.toLowerCase() === vNome));
    }
    return base;
  }, [vendas, usuarioLogado, empresaFiltroMaster, canFilterCompany, empresaAtualEhFilha]);

  // Clientes filtrados por empresa
  const clientesFiltrados = useMemo(() => {
    if (!usuarioLogado) return clientes;
    let base = clientes;
    if (canFilterCompany) {
      if (empresaFiltroMaster) {
        base = base.filter(c => (c.empresaId || 'emp_vertex') === empresaFiltroMaster);
      }
    } else {
      const empId = usuarioLogado.empresaId || 'emp_vertex';
      base = base.filter(c => (c.empresaId || 'emp_vertex') === empId);
    }
    return base;
  }, [clientes, usuarioLogado, empresaFiltroMaster, canFilterCompany]);

  const vendedoresFiltrados = useMemo(() => {
    if (!usuarioLogado) return vendedores;
    let base = vendedores;
    if (canFilterCompany) {
      if (empresaFiltroMaster) {
        base = base.filter(v => (v.empresaId || 'emp_vertex') === empresaFiltroMaster);
      }
    } else {
      const empId = usuarioLogado.empresaId || 'emp_vertex';
      base = base.filter(v => (v.empresaId || 'emp_vertex') === empId);
    }
    if (usuarioLogado.role === 'vendedor' || usuarioLogado.vendedorId) {
      const vId = usuarioLogado.vendedorId;
      const vNome = usuarioLogado.nome.toLowerCase();
      base = base.filter(v => (vId && v.id === vId) || v.nome?.toLowerCase() === vNome);
    }
    return base;
  }, [vendedores, usuarioLogado, empresaFiltroMaster, canFilterCompany]);

  // Helper para formatar data ISO YYYY-MM-DD
  const formatarDataISO = (d: Date) => {
    const a = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${a}-${m}-${dia}`;
  };

  // Filtro de data global compartilhado e persistido no LocalStorage
  const [dataInicio, setDataInicio] = useState<string>(() => {
    const salvo = localStorage.getItem('apex_filtro_data_inicio');
    if (salvo && salvo.length >= 10 && !salvo.includes('d')) return salvo;
    const d = new Date();
    return formatarDataISO(new Date(d.getFullYear(), d.getMonth(), 1));
  });

  const [dataFim, setDataFim] = useState<string>(() => {
    const salvo = localStorage.getItem('apex_filtro_data_fim');
    if (salvo && salvo.length >= 10 && !salvo.includes('d')) return salvo;
    const d = new Date();
    return formatarDataISO(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  });

  // Ciclos de faturamento (mês a mês)
  const [ciclos, setCiclos] = useState<Record<string, [number, number]>>(() => {
    const saved = localStorage.getItem('apex_ciclos_faturamento');
    return saved ? JSON.parse(saved) : {
      'padrao': [10, 25]
    };
  });

  // Estados temporários para os inputs de data antes do clique no botão Filtrar
  const [tempDataInicio, setTempDataInicio] = useState<string>(() => {
    const salvo = localStorage.getItem('apex_filtro_data_inicio');
    if (salvo && salvo.length >= 10 && !salvo.includes('d')) return salvo;
    const d = new Date();
    return formatarDataISO(new Date(d.getFullYear(), d.getMonth(), 1));
  });

  const [tempDataFim, setTempDataFim] = useState<string>(() => {
    const salvo = localStorage.getItem('apex_filtro_data_fim');
    if (salvo && salvo.length >= 10 && !salvo.includes('d')) return salvo;
    const d = new Date();
    return formatarDataISO(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  });

  const handleFiltrar = () => {
    const ini = (tempDataInicio && tempDataInicio.length >= 10 && !tempDataInicio.includes('d')) ? tempDataInicio : '2026-08-01';
    const fim = (tempDataFim && tempDataFim.length >= 10 && !tempDataFim.includes('d')) ? tempDataFim : '2026-08-31';
    setDataInicio(ini);
    setDataFim(fim);
    setTempDataInicio(ini);
    setTempDataFim(fim);
    localStorage.setItem('apex_filtro_data_inicio', ini);
    localStorage.setItem('apex_filtro_data_fim', fim);
  };

  const aplicarAtalhoPeriodo = (tipo: 'mes_atual' | 'mes_passado' | 'proximo_mes' | 'ultimos_3_meses' | 'proximos_3_meses' | 'ano_atual' | 'tudo') => {
    const hoje = new Date();
    const anoAtual = hoje.getFullYear();
    const mesAtual = hoje.getMonth();

    let ini = '';
    let fim = '';

    switch (tipo) {
      case 'mes_atual': {
        ini = formatarDataISO(new Date(anoAtual, mesAtual, 1));
        fim = formatarDataISO(new Date(anoAtual, mesAtual + 1, 0));
        break;
      }
      case 'mes_passado': {
        ini = formatarDataISO(new Date(anoAtual, mesAtual - 1, 1));
        fim = formatarDataISO(new Date(anoAtual, mesAtual, 0));
        break;
      }
      case 'proximo_mes': {
        ini = formatarDataISO(new Date(anoAtual, mesAtual + 1, 1));
        fim = formatarDataISO(new Date(anoAtual, mesAtual + 2, 0));
        break;
      }
      case 'ultimos_3_meses': {
        ini = formatarDataISO(new Date(anoAtual, mesAtual - 2, 1));
        fim = formatarDataISO(new Date(anoAtual, mesAtual + 1, 0));
        break;
      }
      case 'proximos_3_meses': {
        ini = formatarDataISO(new Date(anoAtual, mesAtual, 1));
        fim = formatarDataISO(new Date(anoAtual, mesAtual + 3, 0));
        break;
      }
      case 'ano_atual': {
        ini = `${anoAtual}-01-01`;
        fim = `${anoAtual}-12-31`;
        break;
      }
      case 'tudo': {
        ini = `${anoAtual}-01-01`;
        fim = `${anoAtual + 3}-12-31`;
        break;
      }
    }

    setTempDataInicio(ini);
    setTempDataFim(fim);
    setDataInicio(ini);
    setDataFim(fim);
    localStorage.setItem('apex_filtro_data_inicio', ini);
    localStorage.setItem('apex_filtro_data_fim', fim);
  };

  // Estado de sincronização com o Supabase
  const [statusSincronizacao, setStatusSincronizacao] = useState<'sincronizando' | 'sincronizado' | 'erro'>('sincronizando');

  // Carga inicial do Supabase
  useEffect(() => {
    const carregarDadosSupabase = async () => {
      setStatusSincronizacao('sincronizando');
      try {
        // Inicializa o Master padrão se a tabela de usuários estiver vazia
        await inicializarUsuarioMaster();

        // Inicializa as empresas padrão (Vertex, Winvest, Shazam)
        const emps = await inicializarEmpresasPadrao();
        setEmpresas(emps);

        // Migração da tabela clientes
        await migrarTabelaClientes();

        // Inicializa e carrega as administradoras de consórcio
        try {
          const adms = await inicializarAdministradorasPadrao();
          setAdministradoras(adms);
        } catch {
          const admsLocais = await obterAdministradorasSupabase();
          setAdministradoras(admsLocais);
        }

        const [vend, reg, vendasData, clientesData] = await Promise.all([
          obterVendedoresSupabase(),
          obterRegrasSupabase(),
          obterVendasSupabase(),
          obterClientesSupabase()
        ]);
        
        setVendedores(vend.map(v => ({ ...v, empresaId: v.empresaId || 'emp_vertex' })));
        setRegras(reg);

        // --- MIGRAÇÃO AUTOMÁTICA DE CLIENTES ---
        // Se houver vendas sem clienteId, cria o cadastro de cliente agrupando pelo nome normalizado
        const vendasSemClienteId = vendasData.filter(v => !v.clienteId && v.cliente);
        let clientesAtualizados = [...clientesData];
        let precisaAtualizarVendas = false;

        if (vendasSemClienteId.length > 0) {
          const mapNomes = new Map<string, Cliente>(); // Chave = nome normalizado + '_' + empresaId
          
          clientesAtualizados.forEach(c => {
            const normalized = c.nome.toLowerCase().trim();
            const empresaKey = c.empresaId || 'emp_vertex';
            mapNomes.set(`${normalized}_${empresaKey}`, c);
          });

          const vendasParaSalvar: LancamentoVenda[] = [];

          for (const venda of vendasSemClienteId) {
            const rawName = venda.cliente || 'Cliente Desconhecido';
            const normalized = rawName.toLowerCase().trim();
            const empresaKey = venda.empresaId || 'emp_vertex';
            
            let clienteAlvo = mapNomes.get(`${normalized}_${empresaKey}`);
            
            if (!clienteAlvo) {
              // Cria novo cliente
              clienteAlvo = {
                id: `cli_mig_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
                nome: rawName,
                empresaId: empresaKey,
                createdAt: new Date().toISOString()
              };
              mapNomes.set(`${normalized}_${empresaKey}`, clienteAlvo);
              clientesAtualizados.push(clienteAlvo);
              
              // Salva no banco (não aguarda cada um pra ser rápido, salva em background)
              salvarClienteSupabase(clienteAlvo).catch(e => console.warn('Erro na migração de cliente:', e));
            }
            
            // Vincula a venda ao cliente encontrado/criado
            venda.clienteId = clienteAlvo.id;
            vendasParaSalvar.push(venda);
            precisaAtualizarVendas = true;
          }

          if (precisaAtualizarVendas) {
            // Salva as vendas atualizadas no banco em background
            vendasParaSalvar.forEach(v => {
              salvarVendaSupabase(v).catch(e => console.warn('Erro vinculando venda ao cliente na migração:', e));
            });
          }
        }

        setClientes(clientesAtualizados);

        // Carregar regras filha
        try {
          const rFilha = await obterRegrasFilhaSupabase();
          setRegrasFilha(rFilha);
          localStorage.setItem('apex_regras_filha', JSON.stringify(rFilha));
        } catch {
          console.warn('regras_filha indisponível, usando local');
        }

        // Roda a migração de status nos dados vindos do Supabase e atribui Vertex se não tiver empresa
        const vendasComEmpresa = vendasData.map(v => ({ ...v, empresaId: v.empresaId || 'emp_vertex' }));
        const { novasVendas } = await migrarDadosStatusRecebida(vendasComEmpresa, true);
        setVendas(novasVendas.map(v => ({ ...v, empresaId: v.empresaId || 'emp_vertex' })));
        
        setStatusSincronizacao('sincronizado');
      } catch (err) {
        console.error('Erro ao conectar ao Supabase, mantendo dados locais:', err);
        setStatusSincronizacao('erro');

        // Roda a migração de status também nos dados locais salvos se houver falha
        const savedVendas = localStorage.getItem('apex_lancamentos_vendas');
        if (savedVendas) {
          try {
            const parsed = JSON.parse(savedVendas);
            migrarDadosStatusRecebida(parsed, false).then(({ novasVendas }) => {
              setVendas(prev => {
                const migrados = novasVendas.map(v => ({ ...v, empresaId: v.empresaId || 'emp_vertex' }));
                return prev.map(p => migrados.find(m => m.id === p.id) || p);
              });
            });
          } catch (e) {
            console.error('Erro ao ler vendas locais do localStorage:', e);
          }
        }
      }
    };

    carregarDadosSupabase();
  }, []);

  // Persistência local
  useEffect(() => {
    localStorage.setItem('apex_regras_master', JSON.stringify(regras));
  }, [regras]);

  useEffect(() => {
    localStorage.setItem('apex_lancamentos_vendas', JSON.stringify(vendas));
  }, [vendas]);

  useEffect(() => {
    localStorage.setItem('apex_vendedores', JSON.stringify(vendedores));
  }, [vendedores]);

  useEffect(() => {
    localStorage.setItem('apex_clientes', JSON.stringify(clientes));
  }, [clientes]);

  useEffect(() => {
    localStorage.setItem('apex_dark_mode', String(darkMode));
    localStorage.setItem('apex_ciclos_faturamento', JSON.stringify(ciclos));
  }, [ciclos]);

  // Redireciona automaticamente o vendedor para a aba de vendas ao logar
  useEffect(() => {
    if (usuarioLogado?.role === 'vendedor') {
      setAbaAtiva('vendas');
    }
  }, [usuarioLogado]);



  // Ações de Clientes
  const handleAdicionarCliente = (cliente: Cliente) => {
    setClientes(prev => [...prev, cliente]);
    salvarClienteSupabase(cliente).catch(err => console.error('Erro ao salvar cliente:', err));
  };

  const handleAtualizarCliente = (cliente: Cliente) => {
    setClientes(prev => prev.map(c => c.id === cliente.id ? cliente : c));
    salvarClienteSupabase(cliente).catch(err => console.error('Erro ao atualizar cliente:', err));
    
    // Propagar mudança de nome para as vendas
    setVendas(prev => {
      const novasVendas = prev.map(v => {
        if (v.clienteId === cliente.id && v.cliente !== cliente.nome) {
          const vendaAtualizada = { ...v, cliente: cliente.nome };
          salvarVendaSupabase(vendaAtualizada).catch(err => console.error('Erro atualizar venda:', err));
          return vendaAtualizada;
        }
        return v;
      });
      return novasVendas;
    });
  };

  const handleExcluirCliente = (id: string) => {
    setClientes(prev => prev.filter(c => c.id !== id));
    excluirClienteSupabase(id).catch(err => console.error('Erro ao excluir cliente:', err));
  };

  // Ações de Regras
  const handleAdicionarRegra = (novaRegra: Omit<RegraMaster, 'id'>) => {
    const regra: RegraMaster = {
      ...novaRegra,
      id: `r_${Date.now()}`
    };
    setRegras((prev) => [...prev, regra]);
    salvarRegraSupabase(regra).catch((err) => console.error('Erro Supabase Regras:', err));
  };

  const handleEditarRegra = (regraEditada: RegraMaster) => {
    setRegras((prev) =>
      prev.map((r) => (r.id === regraEditada.id ? regraEditada : r))
    );
    salvarRegraSupabase(regraEditada).catch((err) => console.error('Erro Supabase Regras:', err));
    // As cotas existentes NÃO são sobrescritas automaticamente:
    // parcelas com comissão divergente exibirão o botão de recálculo (parcela / adiante / cota).
  };

  const handleRecarregarRegrasFilha = async () => {
    try {
      const atualizadas = await obterRegrasFilhaSupabase();
      setRegrasFilha(atualizadas);
    } catch (err) {
      console.error('Erro ao recarregar regras filhas:', err);
    }
  };

  const handleRecalcularComissaoVenda = async (
    vendaId: string,
    mesChave: string,
    escopo: EscopoRecalculo
  ): Promise<boolean> => {
    const vendaAlvo = vendas.find((v) => v.id === vendaId);
    if (!vendaAlvo) return false;

    const vendaRecalculada = aplicarRecalculoVenda(
      vendaAlvo,
      mesChave,
      escopo,
      regras,
      regrasFilha,
      empresas
    );
    if (!vendaRecalculada) return false;

    // Também recalcula eventuais vendas espelho vinculadas no mesmo escopo
    const espelhosParaSalvar: LancamentoVenda[] = [];
    const espelhosMap = new Map<string, LancamentoVenda>();

    if (!vendaAlvo.isVendaEspelho) {
      vendas.forEach((v) => {
        if (v.vendaOrigemId === vendaAlvo.id && v.isVendaEspelho) {
          const espRecalc = aplicarRecalculoVenda(v, mesChave, escopo, regras, regrasFilha, empresas);
          if (espRecalc) {
            espelhosParaSalvar.push(espRecalc);
            espelhosMap.set(espRecalc.id, espRecalc);
          }
        }
      });
    }

    await salvarVendaSupabase(vendaRecalculada);
    await Promise.all(espelhosParaSalvar.map((esp) => salvarVendaSupabase(esp)));

    setVendas((prev) =>
      prev.map((v) => {
        if (v.id === vendaRecalculada.id) return vendaRecalculada;
        const espAtualizado = espelhosMap.get(v.id);
        return espAtualizado || v;
      })
    );

    return true;
  };

  const handleRecalcularTudo = async () => {
    if (!window.confirm("Deseja recalcular TODAS as comissões de todas as vendas e salvar no banco?")) return;
    try {
      const novasVendas = await Promise.all(
        vendas.map(async (venda) => {
          const { totalVendas, totalComissoes, projecaoAtualizada } = calcularTotaisLinha(
            venda.projecaoMensal,
            venda.percentualComissao,
            venda.qtdParcelas,
            venda.tipoTabela || 'Linear',
            venda.percentualAdesao,
            venda.percentualMensal,
            venda.percentuaisParcelas,
            venda.valorParcela
          );
          const vendaAtualizada = {
            ...venda,
            projecaoMensal: projecaoAtualizada,
            totalVendas,
            totalComissoes
          };
          await salvarVendaSupabase(vendaAtualizada);
          return vendaAtualizada;
        })
      );
      setVendas(novasVendas);
      alert("Comissões recalculadas com sucesso!");
    } catch (err) {
      console.error(err);
      alert("Erro ao recalcular.");
    }
  };

  const handleExcluirRegra = (id: string) => {
    setRegras((prev) => prev.filter((r) => r.id !== id));
    excluirRegraSupabase(id).catch((err) => console.error('Erro Supabase Regras (Exclusão):', err));
  };

  // Ações de Vendas
  const handleAdicionarVenda = (novaVenda: LancamentoVenda) => {
    // Injeta a empresa: super_master e financeiro_master usam a do filtro; masters de empresa usam a sua empresa
    const empId = canFilterCompany
      ? (empresaFiltroMaster || usuarioLogado?.empresaId || 'emp_vertex')
      : (usuarioLogado?.empresaId || 'emp_vertex');
    const vendaComEmpresa: LancamentoVenda = { ...novaVenda, empresaId: empId };
    setVendas((prev) => [...prev, vendaComEmpresa]);
    salvarVendaSupabase(vendaComEmpresa).catch((err) => console.error('Erro Supabase Vendas:', err));

    // ===== Lógica de geração de venda espelho para a empresa mãe =====
    const empresaFilhaObj = empresas.find(e => e.id === empId);
    if (empresaFilhaObj?.empresaMaeId) {
      const maeId = empresaFilhaObj.empresaMaeId;

      // Encontrar a regra mestre correspondente (da empresa mãe)
      const regraMae = regras.find(r =>
        r.segmento === novaVenda.segmento &&
        r.tabela === novaVenda.tabela &&
        r.qtdParcelas === novaVenda.qtdParcelas &&
        (!r.empresaId || r.empresaId === maeId)
      );

      // Encontrar a regra filha correspondente
      const regraFilhaCorrespondente = regrasFilha.find(rf =>
        rf.empresaFilhaId === empId &&
        rf.regraMasterId === regraMae?.id
      );

      if (regraMae && regraFilhaCorrespondente) {
        const qtd = novaVenda.qtdParcelas;
        
        // Obter grade completa de parcelas da mãe
        let gradeMae = regraMae.percentuaisParcelas;
        if (!gradeMae || gradeMae.length !== qtd) {
          if (regraMae.tipoTabela === 'Adesão') {
            const rest = Math.max(1, qtd - 1);
            const vM = Number(((regraMae.percentualMensal || 0) / rest).toFixed(3));
            gradeMae = [regraMae.percentualAdesao || 0];
            for (let i = 1; i < qtd; i++) gradeMae.push(vM);
          } else {
            const vL = Number((regraMae.percentualComissao / qtd).toFixed(3));
            gradeMae = Array(qtd).fill(vL);
          }
        }

        // Obter grade completa de parcelas da filha
        let gradeFilha = novaVenda.percentuaisParcelas || regraFilhaCorrespondente.percentuaisParcelas;
        if (!gradeFilha || gradeFilha.length !== qtd) {
          if (regraFilhaCorrespondente.tipoTabela === 'Adesão') {
            const rest = Math.max(1, qtd - 1);
            const vM = Number(((regraFilhaCorrespondente.percentualMensal || 0) / rest).toFixed(3));
            gradeFilha = [regraFilhaCorrespondente.percentualAdesao || 0];
            for (let i = 1; i < qtd; i++) gradeFilha.push(vM);
          } else {
            const vL = Number((regraFilhaCorrespondente.percentualComissao / qtd).toFixed(3));
            gradeFilha = Array(qtd).fill(vL);
          }
        }

        // Calcular grade diferencial exata [difP1, difP2, ..., difPn]
        const gradeDiferencial = gradeMae.map((pMae, i) =>
          Math.max(0, Number((pMae - (gradeFilha![i] || 0)).toFixed(2)))
        );

        const percDifTotal = Number(gradeDiferencial.reduce((a, b) => a + b, 0).toFixed(2));
        const temDiferencialPositivo = gradeDiferencial.some(d => d > 0);

        if (temDiferencialPositivo) {
          const projecaoEspelho = { ...novaVenda.projecaoMensal };
          const difAdesao = gradeDiferencial[0] || 0;
          const difMensal = Number(gradeDiferencial.slice(1).reduce((a, b) => a + b, 0).toFixed(2));

          const { totalVendas: tvEsp, totalComissoes: tcEsp, projecaoAtualizada: projEsp } =
            calcularTotaisLinha(
              projecaoEspelho,
              percDifTotal,
              novaVenda.qtdParcelas,
              regraMae.tipoTabela || 'Linear',
              difAdesao,
              difMensal,
              gradeDiferencial,
              novaVenda.valorParcela
            );

          // A empresa mãe deve ver apenas as parcelas geradas pelas diferenças de tabelas (onde comissão > 0)
          Object.keys(projEsp).forEach(mes => {
            if (projEsp[mes].comissaoGerada === 0) {
              projEsp[mes].valorVenda = 0;
              projEsp[mes].valorParcela = 0;
            }
          });

          const vendaEspelho: LancamentoVenda = {
            ...vendaComEmpresa,
            id: `esp_${vendaComEmpresa.id}_${Date.now()}`,
            empresaId: maeId,
            vendedorId: undefined,
            vendedorNome: undefined,
            tipoTabela: regraMae.tipoTabela || 'Linear',
            percentualComissao: percDifTotal,
            percentualAdesao: difAdesao,
            percentualMensal: difMensal,
            percentuaisParcelas: gradeDiferencial,
            projecaoMensal: projEsp,
            totalVendas: tvEsp,
            totalComissoes: tcEsp,
            isVendaEspelho: true,
            vendaOrigemId: vendaComEmpresa.id,
            empresaFilhaOrigemId: empId,
          };

          setVendas(prev => [...prev, vendaEspelho]);
          salvarVendaSupabase(vendaEspelho).catch(err => console.error('Erro ao salvar venda espelho:', err));
        }

        // Contemplação: também gera espelho se houver diferencial
        if (
          regraMae.percentualComissaoContemplacao != null &&
          regraFilhaCorrespondente.percentualComissaoContemplacao != null
        ) {
          const percDifContempl = regraMae.percentualComissaoContemplacao - regraFilhaCorrespondente.percentualComissaoContemplacao;
          if (percDifContempl > 0 && novaVenda.contemplado && novaVenda.comissaoContemplacao != null) {
            const comissaoContemplEspelho = (novaVenda.comissaoContemplacao / regraFilhaCorrespondente.percentualComissaoContemplacao) * percDifContempl;
            console.log('[ESPELHO] Diferencial de contemplação:', comissaoContemplEspelho);
          }
        }
      }
    }
  };

  const handleAtualizarVenda = (vendaAtualizada: LancamentoVenda) => {
    setVendas((prev) => {
      // 1. Atualiza a venda principal
      let nextVendas = prev.map((v) => (v.id === vendaAtualizada.id ? vendaAtualizada : v));
      
      // 2. Atualiza as vendas espelho
      nextVendas = nextVendas.map((v) => {
        if (v.vendaOrigemId !== vendaAtualizada.id || !v.isVendaEspelho) return v;
        
        const projecaoEspelho: Record<string, any> = {};
        Object.keys(vendaAtualizada.projecaoMensal).forEach((mes) => {
          const celVenda = vendaAtualizada.projecaoMensal[mes];
          const celEspAnterior = v.projecaoMensal?.[mes];
          projecaoEspelho[mes] = {
            ...celVenda,
            // Preserva comissão manual do espelho (caso tenha sido recalculado parcialmente)
            comissaoGerada: celEspAnterior?.comissaoManual ? celEspAnterior.comissaoGerada : celVenda.comissaoGerada,
            comissaoManual: celEspAnterior?.comissaoManual ? true : false,
          };
        });
        const { totalVendas: tvEsp, totalComissoes: tcEsp, projecaoAtualizada: projEsp } =
          calcularTotaisLinha(
            projecaoEspelho,
            v.percentualComissao,
            vendaAtualizada.qtdParcelas,
            v.tipoTabela || 'Linear',
            v.percentualAdesao,
            v.percentualMensal,
            v.percentuaisParcelas,
            vendaAtualizada.valorParcela
          );

        // A empresa mãe deve ver apenas as parcelas geradas pelas diferenças de tabelas (onde comissão > 0)
        Object.keys(projEsp).forEach(mes => {
          if (projEsp[mes].comissaoGerada === 0) {
            projEsp[mes].valorVenda = 0;
            projEsp[mes].valorParcela = 0;
          }
        });

        const espelhoAtualizado: LancamentoVenda = {
          ...v,
          cliente: vendaAtualizada.cliente,
          pac: vendaAtualizada.pac,
          segmento: vendaAtualizada.segmento,
          tabela: vendaAtualizada.tabela,
          qtdParcelas: vendaAtualizada.qtdParcelas,
          tipoTabela: v.tipoTabela || 'Linear',
          valorVenda: vendaAtualizada.valorVenda,
          valorParcela: vendaAtualizada.valorParcela,
          dataVenda: vendaAtualizada.dataVenda,
          statusCliente: vendaAtualizada.statusCliente,
          statusPosVenda: vendaAtualizada.statusPosVenda,
          projecaoMensal: projEsp,
          totalVendas: tvEsp,
          totalComissoes: tcEsp,
        };
        salvarVendaSupabase(espelhoAtualizado).catch(err => console.error('Erro ao atualizar espelho:', err));
        return espelhoAtualizado;
      });

      // 3. Se a venda editada for uma venda espelho, propaga statusPosVenda para a venda original
      if (vendaAtualizada.isVendaEspelho && vendaAtualizada.vendaOrigemId) {
        nextVendas = nextVendas.map((v) => {
          if (v.id === vendaAtualizada.vendaOrigemId) {
            const origemAtualizada = {
              ...v,
              statusPosVenda: vendaAtualizada.statusPosVenda,
              statusCliente: vendaAtualizada.statusCliente
            };
            salvarVendaSupabase(origemAtualizada).catch(err => console.error('Erro ao atualizar origem a partir do espelho:', err));
            return origemAtualizada;
          }
          return v;
        });
      }
      
      return nextVendas;
    });

    salvarVendaSupabase(vendaAtualizada).catch((err) => console.error('Erro Supabase Vendas (Edição):', err));
  };

  const handleExcluirVenda = (vendaId: string) => {
    // Determinar o ID real (caso a exclusão parta de uma visualização de espelho)
    const vendaAlvo = vendas.find((v) => v.id === vendaId);
    const idReal = vendaAlvo?.isVendaEspelho && vendaAlvo.vendaOrigemId ? vendaAlvo.vendaOrigemId : vendaId;

    // Excluir a venda original e todas as suas vendas espelho vinculadas do estado
    setVendas((prev) => prev.filter((v) => v.id !== idReal && v.vendaOrigemId !== idReal));
    
    excluirVendaSupabase(idReal).catch((err) => console.error('Erro Supabase Excluir Vendas:', err));
    excluirVendasEspelhoSupabase(idReal).catch((err) => console.warn('Erro ao excluir espelhos:', err));
  };

  // Alterar status de comissão de uma parcela específica (independente do status da venda)
  const handleAlterarStatusComissao = (vendaId: string, mesChave: string, novoStatus: StatusComissao) => {
    setVendas((prev) => {
      const atualizadas = prev.map((v) => {
        if (v.id !== vendaId) return v;
        const celulaAtual = v.projecaoMensal[mesChave];
        if (!celulaAtual) return v;
        const projecaoAtualizada = { ...celulaAtual, statusComissao: novoStatus };
        const vendaAtualizada = {
          ...v,
          projecaoMensal: { ...v.projecaoMensal, [mesChave]: projecaoAtualizada },
        };
        salvarVendaSupabase(vendaAtualizada).catch((err) => console.error('Erro Supabase StatusComissao:', err));
        return vendaAtualizada;
      });
      return atualizadas;
    });
  };

  // Ações de Vendedores
  const handleAdicionarVendedor = (novoVendedor: Vendedor) => {
    const empId = novoVendedor.empresaId || (
      canFilterCompany
        ? (empresaFiltroMaster || usuarioLogado?.empresaId || 'emp_vertex')
        : (usuarioLogado?.empresaId || 'emp_vertex')
    );
    const vendedorComEmpresa = { ...novoVendedor, empresaId: empId };
    setVendedores((prev) => {
      const index = prev.findIndex(v => v.id === vendedorComEmpresa.id);
      if (index >= 0) {
        const cop = [...prev];
        cop[index] = vendedorComEmpresa;
        return cop;
      }
      return [...prev, vendedorComEmpresa];
    });
    salvarVendedorSupabase(vendedorComEmpresa).catch((err) => console.error('Erro Supabase Vendedores:', err));
  };

  // Exportar dados como JSON para fins de backup
  const handleExportarDados = () => {
    const dados = { regras, vendas, vendedores };
    const blob = new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `apex_comissoes_backup_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (usuarioLogado === null) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Login onLoginSuccess={(u) => setUsuarioLogado(u)} />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      
      <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
        {/* Sidebar Lateral Fixa */}
        <Box
          sx={{
            width: sidebarContraida ? 80 : 280,
            flexShrink: 0,
            borderRight: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e5e7eb'}`,
            bgcolor: theme.palette.mode === 'dark' ? '#111827' : '#ffffff',
            display: 'flex',
            flexDirection: 'column',
            position: 'fixed',
            top: 0,
            bottom: 0,
            left: 0,
            zIndex: 1200,
            transition: 'width 0.2s ease-in-out'
          }}
        >
          {/* Logo */}
          <Box sx={{ 
            p: sidebarContraida ? 2 : 3, 
            display: 'flex', 
            flexDirection: sidebarContraida ? 'column' : 'row',
            alignItems: 'center', 
            justifyContent: sidebarContraida ? 'center' : 'space-between',
            gap: sidebarContraida ? 1.5 : 1.5, 
            borderBottom: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e5e7eb'}`,
            transition: 'all 0.2s'
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Box
                sx={{
                  p: 1,
                  borderRadius: 2,
                  background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                  color: '#ffffff',
                  boxShadow: '0 4px 10px rgba(99, 102, 241, 0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <AssessmentIcon />
              </Box>
              {!sidebarContraida && (
                <Box>
                  <Typography
                    variant="h6"
                    sx={{
                      fontWeight: 800,
                      fontFamily: 'Outfit, sans-serif',
                      color: theme.palette.mode === 'dark' ? '#f3f4f6' : '#0f172a',
                      lineHeight: 1.1,
                      letterSpacing: '-0.5px'
                    }}
                  >
                    APEX
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 600,
                      color: theme.palette.primary.main,
                      fontSize: '0.65rem',
                      letterSpacing: '1px',
                      textTransform: 'uppercase'
                    }}
                  >
                    Comissão & Projeção
                  </Typography>
                  <Tooltip
                    title={`Versão ${APP_VERSION.version} (${APP_VERSION.releaseDate}) - Build ${APP_VERSION.buildNumber}`}
                    arrow
                  >
                    <Chip
                      label={`v${APP_VERSION.version}`}
                      size="small"
                      sx={{
                        height: 18,
                        fontSize: '0.62rem',
                        fontWeight: 800,
                        fontFamily: 'monospace',
                        color: theme.palette.primary.main,
                        bgcolor: theme.palette.mode === 'dark' ? 'rgba(99, 102, 241, 0.15)' : 'rgba(99, 102, 241, 0.1)',
                        border: `1px solid ${theme.palette.mode === 'dark' ? 'rgba(99, 102, 241, 0.3)' : 'rgba(99, 102, 241, 0.2)'}`,
                        mt: 0.3,
                        cursor: 'default'
                      }}
                    />
                  </Tooltip>
                </Box>
              )}
            </Box>

            <IconButton 
              size="small" 
              onClick={() => setSidebarContraida(!sidebarContraida)}
              sx={{ 
                color: 'text.secondary',
              }}
            >
              {sidebarContraida ? <ChevronRightIcon /> : <ChevronLeftIcon />}
            </IconButton>
          </Box>

          {/* Menu de Navegação da Sidebar */}
          <Box sx={{ flexGrow: 1, px: sidebarContraida ? 1 : 2, py: 3, display: 'flex', flexDirection: 'column', gap: 1, overflowX: 'hidden', overflowY: 'auto', transition: 'all 0.2s' }}>
            {usuarioLogado?.role === 'vendedor' && (
              <Box sx={{ px: sidebarContraida ? 0 : 2, py: 1, bgcolor: 'rgba(245,158,11,0.1)', borderRadius: 2, mb: 1, display: 'flex', justifyContent: 'center' }}>
                <Typography variant="caption" sx={{ color: '#f59e0b', fontWeight: 700, textAlign: 'center' }}>
                  {sidebarContraida ? '👤' : '👤 Visão: Suas vendas apenas'}
                </Typography>
              </Box>
            )}

            {usuarioLogado?.role !== 'vendedor' && (
              <Tooltip title="Dashboard" placement="right" disableHoverListener={!sidebarContraida}>
                <Button
                  variant={abaAtiva === 'dashboard' ? 'contained' : 'text'}
                  startIcon={!sidebarContraida ? <DashboardIcon /> : undefined}
                  onClick={() => setAbaAtiva('dashboard')}
                  fullWidth
                  sx={{
                    justifyContent: sidebarContraida ? 'center' : 'flex-start',
                    py: 1.25,
                    px: sidebarContraida ? 0 : 2,
                    minWidth: sidebarContraida ? 48 : undefined,
                    borderRadius: 2,
                    fontWeight: 600,
                    fontFamily: 'Outfit, sans-serif',
                    fontSize: '0.9rem',
                    color: abaAtiva === 'dashboard' ? '#ffffff' : 'text.secondary',
                    background: abaAtiva === 'dashboard' ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'transparent',
                    boxShadow: abaAtiva === 'dashboard' ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
                    '&:hover': {
                      background: abaAtiva === 'dashboard' ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'rgba(99, 102, 241, 0.08)',
                      color: abaAtiva === 'dashboard' ? '#ffffff' : 'primary.main'
                    }
                  }}
                >
                  {sidebarContraida ? <DashboardIcon /> : 'Dashboard'}
                </Button>
              </Tooltip>
            )}

            {(!usuarioLogado || isSuperMaster || usuarioLogado.role === 'master' || usuarioLogado.permissoes?.visualizarDashboardVendedores) && (
              <Tooltip title="Dashboard Vendedores" placement="right" disableHoverListener={!sidebarContraida}>
                <Button
                  variant={abaAtiva === 'dashboard_vendedores' ? 'contained' : 'text'}
                  startIcon={!sidebarContraida ? <GroupIcon /> : undefined}
                  onClick={() => setAbaAtiva('dashboard_vendedores')}
                  fullWidth
                  sx={{
                    justifyContent: sidebarContraida ? 'center' : 'flex-start',
                    py: 1.25,
                    px: sidebarContraida ? 0 : 2,
                    minWidth: sidebarContraida ? 48 : undefined,
                    borderRadius: 2,
                    fontWeight: 600,
                    fontFamily: 'Outfit, sans-serif',
                    fontSize: '0.9rem',
                    color: abaAtiva === 'dashboard_vendedores' ? '#ffffff' : 'text.secondary',
                    background: abaAtiva === 'dashboard_vendedores' ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'transparent',
                    boxShadow: abaAtiva === 'dashboard_vendedores' ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
                    '&:hover': {
                      background: abaAtiva === 'dashboard_vendedores' ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'rgba(99, 102, 241, 0.08)',
                      color: abaAtiva === 'dashboard_vendedores' ? '#ffffff' : 'primary.main'
                    }
                  }}
                >
                  {sidebarContraida ? <GroupIcon /> : 'Dashboard Vendedores'}
                </Button>
              </Tooltip>
            )}

            <Tooltip title="Painel de Vendas" placement="right" disableHoverListener={!sidebarContraida}>
              <Button
                variant={abaAtiva === 'vendas' ? 'contained' : 'text'}
                startIcon={!sidebarContraida ? <ReceiptLongIcon /> : undefined}
                onClick={() => setAbaAtiva('vendas')}
                fullWidth
                sx={{
                  justifyContent: sidebarContraida ? 'center' : 'flex-start',
                  py: 1.25,
                  px: sidebarContraida ? 0 : 2,
                  minWidth: sidebarContraida ? 48 : undefined,
                  borderRadius: 2,
                  fontWeight: 600,
                  fontFamily: 'Outfit, sans-serif',
                  fontSize: '0.9rem',
                  color: abaAtiva === 'vendas' ? '#ffffff' : 'text.secondary',
                  background: abaAtiva === 'vendas' ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'transparent',
                  boxShadow: abaAtiva === 'vendas' ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
                  '&:hover': {
                    background: abaAtiva === 'vendas' ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'rgba(99, 102, 241, 0.08)',
                    color: abaAtiva === 'vendas' ? '#ffffff' : 'primary.main'
                  }
                }}
              >
                {sidebarContraida ? <ReceiptLongIcon /> : 'Painel de Vendas'}
              </Button>
            </Tooltip>

            <Tooltip title="Clientes" placement="right" disableHoverListener={!sidebarContraida}>
              <Button
                variant={abaAtiva === 'clientes' ? 'contained' : 'text'}
                startIcon={!sidebarContraida ? <GroupIcon /> : undefined}
                onClick={() => setAbaAtiva('clientes')}
                fullWidth
                sx={{
                  justifyContent: sidebarContraida ? 'center' : 'flex-start',
                  py: 1.25,
                  px: sidebarContraida ? 0 : 2,
                  minWidth: sidebarContraida ? 48 : undefined,
                  borderRadius: 2,
                  fontWeight: 600,
                  fontFamily: 'Outfit, sans-serif',
                  fontSize: '0.9rem',
                  color: abaAtiva === 'clientes' ? '#ffffff' : 'text.secondary',
                  background: abaAtiva === 'clientes' ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'transparent',
                  boxShadow: abaAtiva === 'clientes' ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
                  '&:hover': {
                    background: abaAtiva === 'clientes' ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'rgba(99, 102, 241, 0.08)',
                    color: abaAtiva === 'clientes' ? '#ffffff' : 'primary.main'
                  }
                }}
              >
                {sidebarContraida ? <GroupIcon /> : 'Clientes'}
              </Button>
            </Tooltip>

            {usuarioLogado?.role !== 'vendedor' && (
              <Tooltip title="Comissões Vendedores" placement="right" disableHoverListener={!sidebarContraida}>
                <Button
                  variant={abaAtiva === 'comissoes' ? 'contained' : 'text'}
                  startIcon={!sidebarContraida ? <AccountBalanceWalletIcon /> : undefined}
                  onClick={() => setAbaAtiva('comissoes')}
                  fullWidth
                  sx={{
                    justifyContent: sidebarContraida ? 'center' : 'flex-start',
                    py: 1.25,
                    px: sidebarContraida ? 0 : 2,
                    minWidth: sidebarContraida ? 48 : undefined,
                    borderRadius: 2,
                    fontWeight: 600,
                    fontFamily: 'Outfit, sans-serif',
                    fontSize: '0.9rem',
                    color: abaAtiva === 'comissoes' ? '#ffffff' : 'text.secondary',
                    background: abaAtiva === 'comissoes' ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'transparent',
                    boxShadow: abaAtiva === 'comissoes' ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
                    '&:hover': {
                      background: abaAtiva === 'comissoes' ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'rgba(99, 102, 241, 0.08)',
                      color: abaAtiva === 'comissoes' ? '#ffffff' : 'primary.main'
                    }
                  }}
                >
                  {sidebarContraida ? <AccountBalanceWalletIcon /> : 'Comissões Vendedores'}
                </Button>
              </Tooltip>
            )}

            {usuarioLogado?.role !== 'vendedor' && (
              <Tooltip title="Previsão de Recebimentos" placement="right" disableHoverListener={!sidebarContraida}>
                <Button
                  variant={abaAtiva === 'relatorio' ? 'contained' : 'text'}
                  startIcon={!sidebarContraida ? <AssessmentIcon /> : undefined}
                  onClick={() => setAbaAtiva('relatorio')}
                  fullWidth
                  sx={{
                    justifyContent: sidebarContraida ? 'center' : 'flex-start',
                    py: 1.25,
                    px: sidebarContraida ? 0 : 2,
                    minWidth: sidebarContraida ? 48 : undefined,
                    borderRadius: 2,
                    fontWeight: 600,
                    fontFamily: 'Outfit, sans-serif',
                    fontSize: '0.9rem',
                    color: abaAtiva === 'relatorio' ? '#ffffff' : 'text.secondary',
                    background: abaAtiva === 'relatorio' ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'transparent',
                    boxShadow: abaAtiva === 'relatorio' ? '0 4px 12px rgba(16, 185, 129, 0.25)' : 'none',
                    '&:hover': {
                      background: abaAtiva === 'relatorio' ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'rgba(16, 185, 129, 0.08)',
                      color: abaAtiva === 'relatorio' ? '#ffffff' : '#10b981'
                    }
                  }}
                >
                  {sidebarContraida ? <AssessmentIcon /> : 'Previsão de Recebimentos'}
                </Button>
              </Tooltip>
            )}

            {usuarioLogado?.role !== 'vendedor' && (
              <Tooltip title="Relatório de Comissões" placement="right" disableHoverListener={!sidebarContraida}>
                <Button
                  variant={abaAtiva === 'relatorio_comissoes' ? 'contained' : 'text'}
                  startIcon={!sidebarContraida ? <AccountBalanceWalletIcon /> : undefined}
                  onClick={() => setAbaAtiva('relatorio_comissoes')}
                  fullWidth
                  sx={{
                    justifyContent: sidebarContraida ? 'center' : 'flex-start',
                    py: 1.25,
                    px: sidebarContraida ? 0 : 2,
                    minWidth: sidebarContraida ? 48 : undefined,
                    borderRadius: 2,
                    fontWeight: 600,
                    fontFamily: 'Outfit, sans-serif',
                    fontSize: '0.9rem',
                    color: abaAtiva === 'relatorio_comissoes' ? '#ffffff' : 'text.secondary',
                    background: abaAtiva === 'relatorio_comissoes' ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)' : 'transparent',
                    boxShadow: abaAtiva === 'relatorio_comissoes' ? '0 4px 12px rgba(245, 158, 11, 0.25)' : 'none',
                    '&:hover': {
                      background: abaAtiva === 'relatorio_comissoes' ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)' : 'rgba(245, 158, 11, 0.08)',
                      color: abaAtiva === 'relatorio_comissoes' ? '#ffffff' : '#f59e0b'
                    }
                  }}
                >
                  {sidebarContraida ? <AccountBalanceWalletIcon /> : 'Relatório de Comissões'}
                </Button>
              </Tooltip>
            )}

            {podeVerAbaRepasse && (
              <Tooltip title="Repasse às Empresas" placement="right" disableHoverListener={!sidebarContraida}>
                <Button
                  variant={abaAtiva === 'repasse_empresas' ? 'contained' : 'text'}
                  startIcon={!sidebarContraida ? <PaymentsIcon /> : undefined}
                  onClick={() => setAbaAtiva('repasse_empresas')}
                  fullWidth
                  sx={{
                    justifyContent: sidebarContraida ? 'center' : 'flex-start',
                    py: 1.25,
                    px: sidebarContraida ? 0 : 2,
                    minWidth: sidebarContraida ? 48 : undefined,
                    borderRadius: 2,
                    fontWeight: 600,
                    fontFamily: 'Outfit, sans-serif',
                    fontSize: '0.9rem',
                    color: abaAtiva === 'repasse_empresas' ? '#ffffff' : 'text.secondary',
                    background: abaAtiva === 'repasse_empresas' ? 'linear-gradient(135deg, #14b8a6 0%, #0d9488 100%)' : 'transparent',
                    boxShadow: abaAtiva === 'repasse_empresas' ? '0 4px 12px rgba(20, 184, 166, 0.25)' : 'none',
                    '&:hover': {
                      background: abaAtiva === 'repasse_empresas' ? 'linear-gradient(135deg, #14b8a6 0%, #0d9488 100%)' : 'rgba(20, 184, 166, 0.08)',
                      color: abaAtiva === 'repasse_empresas' ? '#ffffff' : '#14b8a6'
                    }
                  }}
                >
                  {sidebarContraida ? <PaymentsIcon /> : 'Repasse às Empresas'}
                </Button>
              </Tooltip>
            )}

            {usuarioLogado?.role !== 'vendedor' && (
              <Tooltip title="Importar Relatório de Comissão (PDF)" placement="right" disableHoverListener={!sidebarContraida}>
                <Button
                  variant={abaAtiva === 'conciliacao_pdf' ? 'contained' : 'text'}
                  startIcon={!sidebarContraida ? <UploadFileIcon /> : undefined}
                  onClick={() => setAbaAtiva('conciliacao_pdf')}
                  fullWidth
                  sx={{
                    justifyContent: sidebarContraida ? 'center' : 'flex-start',
                    py: 1.25,
                    px: sidebarContraida ? 0 : 2,
                    minWidth: sidebarContraida ? 48 : undefined,
                    borderRadius: 2,
                    mb: 1,
                    fontWeight: 700,
                    fontFamily: 'Outfit, sans-serif',
                    fontSize: '0.9rem',
                    color: abaAtiva === 'conciliacao_pdf' ? '#ffffff' : 'text.secondary',
                    background: abaAtiva === 'conciliacao_pdf' ? 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)' : 'transparent',
                    boxShadow: abaAtiva === 'conciliacao_pdf' ? '0 4px 12px rgba(14, 165, 233, 0.25)' : 'none',
                    '&:hover': {
                      background: abaAtiva === 'conciliacao_pdf' ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' : 'rgba(14, 165, 233, 0.08)',
                      color: abaAtiva === 'conciliacao_pdf' ? '#ffffff' : '#0ea5e9'
                    }
                  }}
                >
                  {sidebarContraida ? <UploadFileIcon /> : 'Importar Relatório PDF'}
                </Button>
              </Tooltip>
            )}
            {usuarioLogado?.role !== 'vendedor' && (
              <Tooltip title="Retenção e LTV" placement="right" disableHoverListener={!sidebarContraida}>
                <Button
                  variant={abaAtiva === 'retencao_ltv' ? 'contained' : 'text'}
                  startIcon={!sidebarContraida ? <TrendingDownIcon /> : undefined}
                  onClick={() => setAbaAtiva('retencao_ltv')}
                  fullWidth
                  sx={{
                    justifyContent: sidebarContraida ? 'center' : 'flex-start',
                    py: 1.25,
                    px: sidebarContraida ? 0 : 2,
                    minWidth: sidebarContraida ? 48 : undefined,
                    borderRadius: 2,
                    fontWeight: 600,
                    fontFamily: 'Outfit, sans-serif',
                    fontSize: '0.9rem',
                    color: abaAtiva === 'retencao_ltv' ? '#ffffff' : 'text.secondary',
                    background: abaAtiva === 'retencao_ltv' ? 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)' : 'transparent',
                    boxShadow: abaAtiva === 'retencao_ltv' ? '0 4px 12px rgba(236, 72, 153, 0.25)' : 'none',
                    '&:hover': {
                      background: abaAtiva === 'retencao_ltv' ? 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)' : 'rgba(236, 72, 153, 0.08)',
                      color: abaAtiva === 'retencao_ltv' ? '#ffffff' : '#ec4899'
                    }
                  }}
                >
                  {sidebarContraida ? <TrendingDownIcon /> : 'Retenção e LTV'}
                </Button>
              </Tooltip>
            )}

            {(isSuperMaster || usuarioLogado?.role === 'master' || usuarioLogado?.role === 'editor' || usuarioLogado?.role === 'representante') && (
              <Tooltip title="Configurações" placement="right" disableHoverListener={!sidebarContraida}>
                <Button
                  variant={abaAtiva === 'configuracoes' ? 'contained' : 'text'}
                  startIcon={!sidebarContraida ? <SettingsIcon /> : undefined}
                  onClick={() => {
                    setAbaAtiva('configuracoes');
                    setSubAbaAtiva('regras');
                  }}
                  fullWidth
                  sx={{
                    justifyContent: sidebarContraida ? 'center' : 'flex-start',
                    py: 1.25,
                    px: sidebarContraida ? 0 : 2,
                    minWidth: sidebarContraida ? 48 : undefined,
                    borderRadius: 2,
                    fontWeight: 600,
                    fontFamily: 'Outfit, sans-serif',
                    fontSize: '0.9rem',
                    color: abaAtiva === 'configuracoes' ? '#ffffff' : 'text.secondary',
                    background: abaAtiva === 'configuracoes' ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'transparent',
                    boxShadow: abaAtiva === 'configuracoes' ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
                    '&:hover': {
                      background: abaAtiva === 'configuracoes' ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'rgba(99, 102, 241, 0.08)',
                      color: abaAtiva === 'configuracoes' ? '#ffffff' : 'primary.main'
                    }
                  }}
                >
                  {sidebarContraida ? <SettingsIcon /> : 'Configurações'}
                </Button>
              </Tooltip>
            )}
          </Box>

          {/* Rodapé da Sidebar - Configurações e Perfil do Usuário */}
          <Box sx={{ p: sidebarContraida ? 1 : 2, borderTop: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e5e7eb'}`, transition: 'all 0.2s' }}>
            {/* Versionador no rodapé da barra lateral */}
            <Tooltip
              arrow
              placement="right"
              title={
                <Box sx={{ p: 0.5 }}>
                  <Typography variant="caption" sx={{ fontWeight: 800, display: 'block', mb: 0.5 }}>
                    APEX v{APP_VERSION.version} (Build {APP_VERSION.buildNumber})
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.8 }}>
                    Atualizado em {APP_VERSION.releaseDate}
                  </Typography>
                  {APP_VERSION.notes.map((nota, i) => (
                    <Typography key={i} variant="caption" sx={{ display: 'block', fontSize: '0.68rem', mb: 0.3 }}>
                      • {nota}
                    </Typography>
                  ))}
                </Box>
              }
            >
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: sidebarContraida ? 'center' : 'space-between',
                  px: sidebarContraida ? 0 : 1,
                  py: 0.5,
                  mb: 1.2,
                  borderRadius: 1.5,
                  bgcolor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.02)',
                  border: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e5e7eb'}`,
                  cursor: 'pointer'
                }}
              >
                {!sidebarContraida ? (
                  <>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                      <InfoOutlinedIcon sx={{ fontSize: 13, color: 'text.secondary' }} />
                      <Typography variant="caption" sx={{ fontWeight: 700, fontSize: '0.68rem', color: 'text.secondary' }}>
                        Versão do Sistema
                      </Typography>
                    </Box>
                    <Chip
                      size="small"
                      label={`v${APP_VERSION.version}`}
                      sx={{
                        height: 18,
                        fontSize: '0.62rem',
                        fontWeight: 800,
                        fontFamily: 'monospace',
                        color: '#6366f1',
                        bgcolor: 'rgba(99, 102, 241, 0.12)'
                      }}
                    />
                  </>
                ) : (
                  <Chip
                    size="small"
                    label={`v${APP_VERSION.version}`}
                    sx={{
                      height: 16,
                      fontSize: '0.58rem',
                      fontWeight: 800,
                      fontFamily: 'monospace',
                      color: '#6366f1',
                      bgcolor: 'rgba(99, 102, 241, 0.12)',
                      px: 0
                    }}
                  />
                )}
              </Box>
            </Tooltip>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: sidebarContraida ? 'center' : 'space-between', mb: 2, px: sidebarContraida ? 0 : 1 }}>
              {!sidebarContraida && (
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.72rem' }}>
                  Modo {darkMode ? 'Escuro' : 'Claro'}
                </Typography>
              )}
              <Tooltip title={`Alternar para modo ${darkMode ? 'Claro' : 'Escuro'}`} placement="right" disableHoverListener={!sidebarContraida}>
                <IconButton onClick={() => setDarkMode(!darkMode)} size="small" sx={{ bgcolor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }}>
                  {darkMode ? <LightModeIcon sx={{ fontSize: 16 }} /> : <DarkModeIcon sx={{ fontSize: 16 }} />}
                </IconButton>
              </Tooltip>
            </Box>

            {!sidebarContraida ? (
              <Button
                fullWidth
                size="small"
                variant="outlined"
                startIcon={<AutoAwesomeIcon sx={{ fontSize: 16 }} />}
                onClick={() => setModalConectarIA(true)}
                sx={{
                  mb: 1.5,
                  borderRadius: 2,
                  textTransform: 'none',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  py: 0.75,
                  borderColor: theme.palette.mode === 'dark' ? 'rgba(99, 102, 241, 0.45)' : 'rgba(99, 102, 241, 0.35)',
                  color: 'primary.main',
                  bgcolor: theme.palette.mode === 'dark' ? 'rgba(99, 102, 241, 0.08)' : 'rgba(99, 102, 241, 0.05)',
                  '&:hover': {
                    bgcolor: theme.palette.mode === 'dark' ? 'rgba(99, 102, 241, 0.16)' : 'rgba(99, 102, 241, 0.1)',
                    borderColor: 'primary.main',
                  },
                }}
              >
                Conectar IA (MCP)
              </Button>
            ) : (
              <Box sx={{ display: 'flex', justifyContent: 'center', mb: 1.25 }}>
                <Tooltip title="Conectar IA (MCP)" placement="right">
                  <IconButton
                    size="small"
                    color="primary"
                    onClick={() => setModalConectarIA(true)}
                    sx={{
                      bgcolor: theme.palette.mode === 'dark' ? 'rgba(99, 102, 241, 0.12)' : 'rgba(99, 102, 241, 0.08)',
                      '&:hover': {
                        bgcolor: theme.palette.mode === 'dark' ? 'rgba(99, 102, 241, 0.22)' : 'rgba(99, 102, 241, 0.16)',
                      },
                    }}
                  >
                    <AutoAwesomeIcon sx={{ fontSize: 17 }} />
                  </IconButton>
                </Tooltip>
              </Box>
            )}

            <Box
              sx={{
                display: 'flex',
                flexDirection: sidebarContraida ? 'column' : 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: sidebarContraida ? 1.5 : 1,
                bgcolor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)',
                p: sidebarContraida ? 1 : 1.5,
                borderRadius: 2.5,
                transition: 'all 0.2s'
              }}
            >
              {!sidebarContraida ? (
                <>
                  <Box sx={{ display: 'flex', flexDirection: 'column', flexGrow: 1, minWidth: 0 }}>
                    <Typography variant="body2" noWrap sx={{ fontWeight: 700, color: 'text.primary', fontSize: '0.82rem' }}>
                      {usuarioLogado.nome}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.68rem', fontWeight: 600 }}>
                      {usuarioLogado.role.toUpperCase()}
                    </Typography>
                  </Box>
                  <Tooltip title="Sair do Sistema">
                    <IconButton
                      onClick={() => setUsuarioLogado(null)}
                      color="error"
                      size="small"
                      sx={{
                        bgcolor: 'rgba(239, 68, 68, 0.05)',
                        '&:hover': { bgcolor: 'rgba(239, 68, 68, 0.15)' }
                      }}
                    >
                      <LogoutIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Tooltip>
                </>
              ) : (
                <Tooltip title={`${usuarioLogado.nome} (${usuarioLogado.role.toUpperCase()}) - Sair`} placement="right">
                  <IconButton
                    onClick={() => setUsuarioLogado(null)}
                    color="error"
                    size="small"
                    sx={{
                      bgcolor: 'rgba(239, 68, 68, 0.05)',
                      p: 1,
                      '&:hover': { bgcolor: 'rgba(239, 68, 68, 0.15)' }
                    }}
                  >
                    <LogoutIcon sx={{ fontSize: 18 }} />
                  </IconButton>
                </Tooltip>
              )}
            </Box>
          </Box>
        </Box>

        {/* Área de Conteúdo Principal (Direita) */}
        <Box sx={{ 
          flexGrow: 1, 
          ml: sidebarContraida ? '80px' : '280px', 
          minWidth: 0, 
          display: 'flex', 
          flexDirection: 'column', 
          pb: abaAtiva === 'conciliacao_pdf' ? 0 : 6,
          transition: 'margin-left 0.2s ease-in-out'
        }}>
          {/* Header Superior da Área de Conteúdo */}
          <Box
            sx={{
              height: 70,
              px: 4,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e5e7eb'}`,
              bgcolor: theme.palette.mode === 'dark' ? 'rgba(11, 15, 25, 0.8)' : 'rgba(255, 255, 255, 0.8)',
              backdropFilter: 'blur(12px)',
              position: 'sticky',
              top: 0,
              zIndex: 1100
            }}
          >
            <Typography variant="h6" sx={{ fontFamily: 'Outfit, sans-serif', fontWeight: 750, color: 'text.primary' }}>
              {abaAtiva === 'dashboard' && 'Dashboard de Performance'}
              {abaAtiva === 'dashboard_vendedores' && 'Dashboard de Vendedores'}
              {abaAtiva === 'vendas' && 'Painel de Vendas / Simulador'}
              {abaAtiva === 'clientes' && 'Cadastro de Clientes'}
              {abaAtiva === 'comissoes' && 'Comissões de Corretores'}
              {abaAtiva === 'relatorio' && 'Relatório de Previsão de Recebimentos'}
              {abaAtiva === 'relatorio_comissoes' && 'Relatório de Comissões'}
              {abaAtiva === 'repasse_empresas' && 'Repasse de Comissões às Empresas'}
              {abaAtiva === 'retencao_ltv' && 'Retenção de Clientes e LTV'}
              {abaAtiva === 'conciliacao_pdf' && 'Importação e Conciliação de Relatórios PDF'}
              {abaAtiva === 'configuracoes' && 'Configurações Administrativas'}
            </Typography>

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              {abaAtiva !== 'configuracoes' && abaAtiva !== 'conciliacao_pdf' && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, mr: 1 }}>
                  <TextField
                    label="De"
                    type="date"
                    size="small"
                    value={tempDataInicio}
                    onChange={(e: any) => setTempDataInicio(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{
                      width: 160,
                      '& .MuiInputBase-input': {
                        fontSize: '0.85rem',
                        py: 1
                      }
                    }}
                  />
                  <TextField
                    label="Até"
                    type="date"
                    size="small"
                    value={tempDataFim}
                    onChange={(e: any) => setTempDataFim(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{
                      width: 160,
                      '& .MuiInputBase-input': {
                        fontSize: '0.85rem',
                        py: 1
                      }
                    }}
                  />
                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<FilterAltIcon />}
                    onClick={handleFiltrar}
                    sx={{
                      borderRadius: 2,
                      textTransform: 'none',
                      fontWeight: 600,
                      fontFamily: 'Outfit, sans-serif',
                      py: 1,
                      px: 2,
                      height: 40,
                      background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.dark} 100%)`,
                      boxShadow: '0 4px 12px rgba(99, 102, 241, 0.15)',
                    }}
                  >
                    Filtrar
                  </Button>

                  {podeVerFinanceiro && (
                    <Button
                      variant="contained"
                      size="small"
                      startIcon={<UploadFileIcon />}
                      onClick={() => setAbaAtiva('conciliacao_pdf')}
                      sx={{
                        borderRadius: 2,
                        textTransform: 'none',
                        fontWeight: 700,
                        fontFamily: 'Outfit, sans-serif',
                        py: 1,
                        px: 2,
                        height: 40,
                        background: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)',
                        boxShadow: '0 4px 12px rgba(14, 165, 233, 0.25)',
                        '&:hover': {
                          background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                          boxShadow: '0 6px 16px rgba(14, 165, 233, 0.35)',
                        }
                      }}
                    >
                      Importar Relatório PDF
                    </Button>
                  )}
                  {(isAdminOuMaster || usuarioLogado?.permissoes?.editarVendas !== false) && (
                    <Button
                      variant="contained"
                      size="small"
                      startIcon={<AddIcon />}
                      onClick={() => setModalNovaVendaGlobal(true)}
                      sx={{
                        borderRadius: 2,
                        textTransform: 'none',
                        fontWeight: 700,
                        fontFamily: 'Outfit, sans-serif',
                        py: 1,
                        px: 2,
                        height: 40,
                        background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                        boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)',
                        '&:hover': {
                          background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                          boxShadow: '0 6px 16px rgba(16, 185, 129, 0.35)',
                        }
                      }}
                    >
                      Nova Venda
                    </Button>
                  )}
                </Box>
              )}

              {/* Filtro de Empresa — visível para super_master e financeiro_master */}
              {canFilterCompany && empresas.length > 0 && (() => {
                // Ordenação: empresas mãe primeiro, depois suas filhas logo abaixo
                const empresasMae = empresas.filter(e => !e.empresaMaeId);
                const empresasFilha = empresas.filter(e => !!e.empresaMaeId);

                // Monta lista ordenada: para cada mãe, injeta as filhas logo abaixo
                const listaOrdenada: Array<{ emp: typeof empresas[0]; isFilha: boolean }> = [];
                empresasMae.forEach(mae => {
                  listaOrdenada.push({ emp: mae, isFilha: false });
                  empresasFilha
                    .filter(f => f.empresaMaeId === mae.id)
                    .forEach(filha => listaOrdenada.push({ emp: filha, isFilha: true }));
                });
                // Empresas filhas cujas mães não existem na lista (edge case)
                empresasFilha
                  .filter(f => !empresasMae.some(m => m.id === f.empresaMaeId))
                  .forEach(filha => listaOrdenada.push({ emp: filha, isFilha: true }));

                return (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mr: 1 }}>
                    <BusinessIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                    <select
                      value={empresaFiltroMaster}
                      onChange={(e) => setEmpresaFiltroMaster(e.target.value)}
                      style={{
                        background: theme.palette.mode === 'dark' ? '#1f2937' : '#f8fafc',
                        color: theme.palette.mode === 'dark' ? '#f9fafb' : '#0f172a',
                        border: `1px solid ${theme.palette.mode === 'dark' ? '#374151' : '#d1d5db'}`,
                        borderRadius: 8,
                        padding: '7px 12px',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        fontFamily: 'Inter, sans-serif',
                        outline: 'none',
                        cursor: 'pointer',
                        minWidth: 160
                      }}
                    >
                      <option value="">Todas as empresas</option>
                      {listaOrdenada.map(({ emp, isFilha }) => (
                        <option
                          key={emp.id}
                          value={emp.id}
                          style={{
                            paddingLeft: isFilha ? 20 : 0,
                            fontWeight: isFilha ? 400 : 700,
                            color: isFilha
                              ? (theme.palette.mode === 'dark' ? '#9ca3af' : '#6b7280')
                              : (theme.palette.mode === 'dark' ? '#f9fafb' : '#0f172a'),
                          }}
                        >
                          {isFilha ? `  ↳ ${emp.nome}` : emp.nome}
                        </option>
                      ))}
                    </select>
                  </Box>
                );
              })()}

              {/* Indicador de Sincronização Supabase — visível exclusivamente para Super Master */}
              {isSuperMaster && (
                <Tooltip
                  title={
                    statusSincronizacao === 'sincronizado'
                      ? 'Conectado ao Supabase (Banco na Nuvem)'
                      : statusSincronizacao === 'sincronizando'
                      ? 'Sincronizando dados com a nuvem...'
                      : 'Modo Offline (Usando Local Storage)'
                  }
                >
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 0.5,
                      bgcolor:
                        statusSincronizacao === 'sincronizado'
                          ? 'rgba(16, 185, 129, 0.1)'
                          : statusSincronizacao === 'sincronizando'
                          ? 'rgba(99, 102, 241, 0.1)'
                          : 'rgba(239, 68, 68, 0.1)',
                      color:
                        statusSincronizacao === 'sincronizado'
                          ? '#10b981'
                          : statusSincronizacao === 'sincronizando'
                          ? '#6366f1'
                          : '#ef4444',
                      borderRadius: 2,
                      py: 0.5,
                      px: 1.2,
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px'
                    }}
                  >
                    {statusSincronizacao === 'sincronizado' ? (
                      <>
                        <CloudDoneIcon sx={{ fontSize: 14 }} />
                        <span>Sincronizado</span>
                      </>
                    ) : statusSincronizacao === 'sincronizando' ? (
                      <>
                        <CloudQueueIcon sx={{ fontSize: 14 }} />
                        <span>Sincronizando</span>
                      </>
                    ) : (
                      <>
                        <CloudOffIcon sx={{ fontSize: 14 }} />
                        <span>Offline</span>
                      </>
                    )}
                  </Box>
                </Tooltip>
              )}

              {isSuperMaster && (
                <Button
                  variant="outlined"
                  color="warning"
                  size="small"
                  onClick={handleRecalcularTudo}
                  sx={{ fontWeight: 'bold', fontSize: '0.7rem' }}
                >
                  RECALCULAR TUDO
                </Button>
              )}

              {/* Botão de Backup */}
              {isSuperMaster && (
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<FileDownloadIcon />}
                  onClick={handleExportarDados}
                  sx={{
                    borderColor: theme.palette.mode === 'dark' ? '#374151' : '#d1d5db',
                    color: theme.palette.mode === 'dark' ? '#cbd5e1' : '#475569',
                    borderRadius: 2,
                    textTransform: 'none',
                    fontWeight: 600,
                    fontSize: '0.8rem',
                    py: 0.6,
                    px: 1.5,
                    '&:hover': {
                      borderColor: theme.palette.primary.main,
                      color: theme.palette.primary.main
                    }
                  }}
                >
                  Backup dos Dados
                </Button>
              )}
            </Box>
          </Box>

          {/* Barra de Atalhos Rápidos de Período */}
          {abaAtiva !== 'configuracoes' && abaAtiva !== 'conciliacao_pdf' && (
            <Box
              sx={{
                px: 4,
                py: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 1.5,
                bgcolor: theme.palette.mode === 'dark' ? 'rgba(15, 23, 42, 0.75)' : 'rgba(248, 250, 252, 0.9)',
                borderBottom: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e5e7eb'}`,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8, flexWrap: 'wrap' }}>
                <Typography variant="caption" sx={{ fontWeight: 800, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.4px', fontSize: '0.68rem', mr: 0.5 }}>
                  Atalhos Rápidos:
                </Typography>
                {[
                  { label: '⚡ Mês Atual', tipo: 'mes_atual' as const },
                  { label: '⏪ Mês Passado', tipo: 'mes_passado' as const },
                  { label: '⏩ Próximo Mês', tipo: 'proximo_mes' as const },
                  { label: '📅 Últimos 3 Meses', tipo: 'ultimos_3_meses' as const },
                  { label: '📈 Próximos 3 Meses', tipo: 'proximos_3_meses' as const },
                  { label: '🗓️ Ano 2026', tipo: 'ano_atual' as const },
                  { label: '🌐 Todo o Período', tipo: 'tudo' as const },
                ].map((item) => (
                  <Chip
                    key={item.tipo}
                    label={item.label}
                    size="small"
                    onClick={() => aplicarAtalhoPeriodo(item.tipo)}
                    sx={{
                      cursor: 'pointer',
                      fontWeight: 750,
                      fontSize: '0.72rem',
                      fontFamily: 'Outfit, sans-serif',
                      borderRadius: 1.5,
                      height: 24,
                      bgcolor: theme.palette.mode === 'dark' ? '#1e293b' : '#ffffff',
                      border: `1px solid ${theme.palette.mode === 'dark' ? '#334155' : '#cbd5e1'}`,
                      color: 'text.primary',
                      transition: 'all 0.15s ease-in-out',
                      '&:hover': {
                        bgcolor: theme.palette.primary.main,
                        color: '#ffffff',
                        borderColor: theme.palette.primary.main,
                        transform: 'translateY(-1px)'
                      }
                    }}
                  />
                ))}
              </Box>

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '0.72rem' }}>
                  Período Vigente:
                </Typography>
                <Chip
                  label={`${formatarData(dataInicio)} até ${formatarData(dataFim)}`}
                  size="small"
                  color="primary"
                  variant="outlined"
                  sx={{ fontWeight: 800, fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', height: 24 }}
                />
              </Box>
            </Box>
          )}

          {/* Container de Informações e Views */}
          <Container
            maxWidth={false}
            disableGutters={abaAtiva === 'conciliacao_pdf'}
            sx={{
              mt: abaAtiva === 'conciliacao_pdf' ? 0 : 4,
              px: abaAtiva === 'conciliacao_pdf' ? 0 : { xs: 2, md: 4 },
            }}
          >
               {abaAtiva === 'dashboard' && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {/* KPI Section */}
                <KPISection vendas={vendasFiltradas} dataInicio={dataInicio} dataFim={dataFim} podeVerFinanceiro={podeVerFinanceiro} />
                
                {/* Gráficos Analíticos */}
                <AnalyticsCharts vendas={vendasFiltradas} dataInicio={dataInicio} dataFim={dataFim} />
              </Box>
            )}

            {abaAtiva === 'dashboard_vendedores' && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <DashboardVendedores vendas={vendasFiltradas} vendedores={vendedoresFiltrados} dataInicio={dataInicio} dataFim={dataFim} podeVerFinanceiro={podeVerFinanceiro} />
              </Box>
            )}

            {abaAtiva === 'clientes' && (
              <ClientesCadastro
                clientes={clientesFiltrados}
                vendas={vendasFiltradas}
                empresas={empresas}
                onAdicionar={handleAdicionarCliente}
                onAtualizar={handleAtualizarCliente}
                onExcluir={handleExcluirCliente}
                onAtualizarVenda={handleAtualizarVenda}
                isSuperMaster={usuarioLogado?.role === 'super_master'}
                empresaAtiva={canFilterCompany && empresaFiltroMaster ? empresaFiltroMaster : (usuarioLogado?.empresaId || 'emp_vertex')}
              />
            )}

            {abaAtiva === 'vendas' && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {/* Tabela Timeline Principal */}
                <SimuladorVendas
                  vendas={vendasFiltradas}
                  regras={regrasParaExibicao}
                  vendedores={vendedoresFiltrados}
                  clientes={clientesFiltrados}
                  onAdicionarVenda={handleAdicionarVenda}
                  onAtualizarVenda={handleAtualizarVenda}
                  onExcluirVenda={handleExcluirVenda}
                  permissoes={usuarioLogado?.permissoes ?? { visualizar: true, editarVendas: isAdminOuMaster, cadastrarVendedores: isAdminOuMaster, cadastrarRegras: false }} dataInicio={dataInicio}
                  dataFim={dataFim}
                  ciclos={ciclos}
                  administradoras={administradoras}
                  isMaster={isAdminOuMaster}
                  podeVerFinanceiro={podeVerFinanceiro}
                />
              </Box>
            )}

            {abaAtiva === 'comissoes' && (
              <ComissoesVendedores vendas={vendasFiltradas} vendedores={vendedoresFiltrados} dataInicio={dataInicio} dataFim={dataFim} podeVerFinanceiro={podeVerFinanceiro} />
            )}

            {abaAtiva === 'relatorio' && (
              <RelatorioRecebimentos
                vendas={vendasFiltradas}
                vendedores={vendedoresFiltrados}
                regras={regrasParaExibicao}
                regrasMasterBase={regras}
                regrasFilha={regrasFilha}
                empresas={empresas}
                dataInicio={dataInicio}
                dataFim={dataFim}
                ciclos={ciclos}
                onAtualizarVenda={handleAtualizarVenda}
                onAdicionarVenda={handleAdicionarVenda}
                onRecalcularComissaoVenda={handleRecalcularComissaoVenda}
                administradoras={administradoras}
                permissoes={usuarioLogado?.permissoes ?? { visualizar: true, editarVendas: isAdminOuMaster, cadastrarVendedores: isAdminOuMaster, cadastrarRegras: false }} isMaster={isAdminOuMaster}
                podeVerFinanceiro={podeVerFinanceiro}
              />
            )}

            {abaAtiva === 'relatorio_comissoes' && (
              <RelatorioComissoes
                vendas={vendasFiltradas}
                vendedores={vendedoresFiltrados}
                dataInicio={dataInicio}
                dataFim={dataFim}
                ciclos={ciclos}
                onAlterarStatusComissao={handleAlterarStatusComissao}
                onAtualizarVenda={handleAtualizarVenda}
                podeEditarComissao={isSuperMaster || usuarioLogado?.role === 'master' || usuarioLogado?.role === 'financeiro' || usuarioLogado?.role === 'financeiro_master' || usuarioLogado?.role === 'representante'}
                podeVerFinanceiro={podeVerFinanceiro}
              />
            )}

            {abaAtiva === 'repasse_empresas' && podeVerAbaRepasse && (
              <RepasseEmpresas
                vendas={vendas}
                empresas={empresas}
                dataInicio={dataInicio}
                dataFim={dataFim}
                podeGerenciar={podeGerenciarRepasse}
                isSuperOuFinanceiroMaster={canFilterCompany}
                empresaAtualId={usuarioLogado?.empresaId}
                empresaFiltroHeader={empresaFiltroMaster}
                onAtualizarVenda={handleAtualizarVenda}
              />
            )}

            {abaAtiva === 'retencao_ltv' && (
              <RelatorioRetencaoLTV
                vendas={vendasFiltradas}
                vendedores={vendedoresFiltrados}
                dataInicio={dataInicio}
                dataFim={dataFim}
              />
            )}

            {abaAtiva === 'conciliacao_pdf' && (
              <ImportarRelatorioComissaoModal
                open={true}
                embedded={true}
                onClose={() => setAbaAtiva('dashboard')}
                vendas={vendas}
                empresas={empresas}
                onAtualizarVenda={handleAtualizarVenda}
              />
            )}

            {abaAtiva === 'configuracoes' && (isSuperMaster || usuarioLogado?.role === 'master' || usuarioLogado?.role === 'editor' || usuarioLogado?.role === 'representante') && (
              <ErrorBoundary>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {/* Header das Configurações */}
                  <Box>
                    <Typography
                      variant="h5"
                      sx={{
                        fontWeight: 800,
                        fontFamily: 'Outfit, sans-serif',
                        color: theme.palette.mode === 'dark' ? '#f8fafc' : '#0f172a'
                      }}
                    >
                      Configurações do Sistema
                    </Typography>
                    <Typography variant="body2" sx={{ color: theme.palette.mode === 'dark' ? '#94a3b8' : '#64748b', mt: 0.5 }}>
                      Gerencie tabelas de comissões, administradoras, corretores de vendas e privilégios de acesso.
                    </Typography>
                  </Box>

                  {/* Barra de Sub-Abas */}
                  <Box
                    sx={{
                      borderBottom: 1,
                      borderColor: theme.palette.mode === 'dark' ? '#1f2937' : '#e5e7eb',
                      mb: 1
                    }}
                  >
                    <Tabs
                      value={subAbaAtiva}
                      onChange={(_, val) => setSubAbaAtiva(val)}
                      textColor="secondary"
                      indicatorColor="secondary"
                      sx={{
                        '& .MuiTab-root': {
                          fontFamily: 'Outfit, sans-serif',
                          fontWeight: 600,
                          fontSize: '0.9rem',
                          textTransform: 'none',
                          minWidth: 120,
                          pb: 1
                        }
                      }}
                    >
                      <Tab value="regras" icon={<StorageIcon sx={{ fontSize: 18 }} />} iconPosition="start" label="Banco de Regras (BD Master)" />
                      {/* Tab de Tabelas das Filhas — visível para super_master e masters de empresa mãe */}
                      {(isSuperMaster || (usuarioLogado?.role === 'master' && !empresaAtualEhFilha)) && empresas.some(e => !!e.empresaMaeId) && (
                        <Tab value="regras_filha" icon={<AccountTreeIcon sx={{ fontSize: 18 }} />} iconPosition="start" label="Tabelas das Filhas" />
                      )}
                      {/* Tab de Administradoras — visível para super_master */}
                      {isSuperMaster && (
                        <Tab value="administradoras" icon={<AccountBalanceIcon sx={{ fontSize: 18 }} />} iconPosition="start" label="Administradoras" />
                      )}
                      {(isSuperMaster || usuarioLogado?.role === 'master') && (
                        <Tab value="acessos" icon={<AdminPanelSettingsIcon sx={{ fontSize: 18 }} />} iconPosition="start" label="Gestão de Acessos e Vendedores" />
                      )}
                      {isSuperMaster && (
                        <Tab value="empresas" icon={<BusinessIcon sx={{ fontSize: 18 }} />} iconPosition="start" label="Empresas" />
                      )}
                    </Tabs>
                  </Box>

                  {/* Renderização das Sub-Abas */}
                  {subAbaAtiva === 'regras' && (
                    <RegrasMaster
                      regras={regrasParaExibicao}
                      onAdicionarRegra={handleAdicionarRegra}
                      onEditarRegra={handleEditarRegra}
                      onExcluirRegra={handleExcluirRegra}
                      permissoes={usuarioLogado?.permissoes || { visualizar: true, editarVendas: false, cadastrarVendedores: false, cadastrarRegras: false }}
                      empresas={empresas}
                      empresaAtualId={usuarioLogado?.empresaId}
                      isSuperMaster={isSuperMaster}
                      administradoras={administradoras}
          
        />
                  )}

                  {/* Tabelas das Filhas */}
                  {subAbaAtiva === 'regras_filha' && (isSuperMaster || (usuarioLogado?.role === 'master' && !empresaAtualEhFilha)) && (
                    <RegrasFilha
                      empresas={empresas}
                      regrasMaster={regras}
                      administradoras={administradoras}
                      onRegrasFilhaSalvas={handleRecarregarRegrasFilha}
                    />
                  )}

                  {/* Módulo de Cadastro de Administradoras (Super Master) */}
                  {subAbaAtiva === 'administradoras' && isSuperMaster && (
                    <AdministradorasCadastro
                      regras={regras}
                      vendas={vendas}
                      onAdministradorasChange={(novas) => setAdministradoras(novas)}
                    />
                  )}

                  {(isSuperMaster || usuarioLogado?.role === 'master') && subAbaAtiva === 'acessos' && (
                    <UsuariosCadastro
                      usuarioLogado={usuarioLogado}
                      vendedores={vendedoresFiltrados}
                      onSalvarVendedor={handleAdicionarVendedor}
                      podeVerFinanceiro={podeVerFinanceiro}
                    />
                  )}

                  {subAbaAtiva === 'empresas' && isSuperMaster && (
                    <EmpresasCadastro onEmpresasChange={(novas) => setEmpresas(novas)} />
                  )}

                  {/* Ciclos de Faturamento — oculto visualmente, lógica preservada */}
                  {false && <Box
                    sx={{
                      mt: 4,
                      p: 3,
                      borderRadius: 3,
                      border: `1px solid ${theme.palette.mode === 'dark' ? '#1f2937' : '#e5e7eb'}`,
                      background: theme.palette.mode === 'dark' ? '#111827' : '#ffffff'
                    }}
                  >
                    <Typography
                      variant="subtitle1"
                      sx={{ fontWeight: 700, fontFamily: 'Outfit, sans-serif', mb: 0.5 }}
                    >
                      💰 Financeiro — Ciclos de Faturamento
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2.5 }}>
                      Configure os ciclos de fechamento. O Padrão será usado caso um mês específico não tenha sido alterado manualmente.
                    </Typography>
                    
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      {/* Configuração Padrão */}
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: 2, border: `2px solid ${theme.palette.primary.main}`, borderRadius: 2, bgcolor: theme.palette.mode === 'dark' ? 'rgba(99,102,241,0.05)' : 'rgba(99,102,241,0.02)' }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: theme.palette.primary.main }}>
                          Cortes Padrão (Usado em meses não configurados)
                        </Typography>
                        <Box sx={{ display: 'flex', gap: 2 }}>
                          <TextField
                            label="1º Ciclo (Início do mês)"
                            type="number"
                            size="small"
                            value={(ciclos['padrao'] || [10,25])[0]}
                            onChange={(e) => {
                              const v = Math.max(1, Math.min(28, Number(e.target.value)));
                              setCiclos(prev => ({ ...prev, 'padrao': [v, (prev['padrao'] || [10,25])[1]] }));
                            }}
                            slotProps={{ htmlInput: { min: 1, max: 28 } }}
                            sx={{ width: 180 }}
                          />
                          <TextField
                            label="2º Ciclo (Fim do mês)"
                            type="number"
                            size="small"
                            value={(ciclos['padrao'] || [10,25])[1]}
                            onChange={(e) => {
                              const v = Math.max(1, Math.min(28, Number(e.target.value)));
                              setCiclos(prev => ({ ...prev, 'padrao': [(prev['padrao'] || [10,25])[0], v] }));
                            }}
                            slotProps={{ htmlInput: { min: 1, max: 28 } }}
                            sx={{ width: 180 }}
                          />
                        </Box>
                      </Box>

                      <Divider sx={{ my: 1 }} />

                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        Exceções Específicas por Mês
                      </Typography>
                      
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: '1fr 1fr 1fr' }, gap: 2 }}>
                        {['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map((mesStr, index) => {
                          const ano = new Date().getFullYear();
                          const mesKey = `${ano}-${mesStr}`;
                          const mesesNomes = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
                          
                          // Pega o valor específico do mês, ou o padrão apenas para exibir no placeholder
                          const valorEspecifico = ciclos[mesKey];
                          const valorPadrao = ciclos['padrao'] || [10, 25];
                          
                          return (
                            <Box key={mesKey} sx={{ p: 2, border: `1px solid ${theme.palette.divider}`, borderRadius: 2 }}>
                              <Typography variant="caption" sx={{ fontWeight: 700, display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                                <span>{mesesNomes[index]} {ano}</span>
                                {valorEspecifico && <span style={{ color: theme.palette.warning.main }}>Personalizado</span>}
                              </Typography>
                              <Box sx={{ display: 'flex', gap: 1 }}>
                                <TextField
                                  label="1º Ciclo"
                                  type="number"
                                  size="small"
                                  placeholder={String(valorPadrao[0])}
                                  value={valorEspecifico ? valorEspecifico[0] : ''}
                                  onChange={(e) => {
                                    const valStr = e.target.value;
                                    if (!valStr) {
                                      // Se apagar, volta pro padrão e remove a chave (opcional, ou apenas reseta se apagar ambos)
                                      setCiclos(prev => {
                                        const novo = { ...prev };
                                        const cur = novo[mesKey];
                                        if (cur) {
                                          novo[mesKey] = [Number(valStr), cur[1]];
                                        }
                                        return novo;
                                      });
                                    } else {
                                      const v = Math.max(1, Math.min(28, Number(valStr)));
                                      setCiclos(prev => {
                                        const cur = prev[mesKey] || [...valorPadrao];
                                        return { ...prev, [mesKey]: [v, cur[1]] };
                                      });
                                    }
                                  }}
                                  slotProps={{ htmlInput: { min: 1, max: 28 } }}
                                />
                                <TextField
                                  label="2º Ciclo"
                                  type="number"
                                  size="small"
                                  placeholder={String(valorPadrao[1])}
                                  value={valorEspecifico ? valorEspecifico[1] : ''}
                                  onChange={(e) => {
                                    const valStr = e.target.value;
                                    if (!valStr) {
                                      setCiclos(prev => {
                                        const novo = { ...prev };
                                        const cur = novo[mesKey];
                                        if (cur) {
                                          novo[mesKey] = [cur[0], Number(valStr)];
                                        }
                                        return novo;
                                      });
                                    } else {
                                      const v = Math.max(1, Math.min(28, Number(valStr)));
                                      setCiclos(prev => {
                                        const cur = prev[mesKey] || [...valorPadrao];
                                        return { ...prev, [mesKey]: [cur[0], v] };
                                      });
                                    }
                                  }}
                                  slotProps={{ htmlInput: { min: 1, max: 28 } }}
                                />
                              </Box>
                              {valorEspecifico && (
                                <Button 
                                  size="small" 
                                  color="error" 
                                  sx={{ mt: 1, textTransform: 'none', fontSize: '0.7rem' }}
                                  onClick={() => {
                                    setCiclos(prev => {
                                      const novo = { ...prev };
                                      delete novo[mesKey];
                                      return novo;
                                    });
                                  }}
                                >
                                  Remover Exceção
                                </Button>
                              )}
                            </Box>
                          );
                        })}
                      </Box>
                    </Box>
                  </Box>}

                </Box>
              </ErrorBoundary>
            )}
          </Container>
        </Box>
      </Box>

      {/* Dialog Global de Importação e Conciliação de Relatório PDF */}
      <ImportarRelatorioComissaoModal
        open={modalImportarPdfGlobal}
        onClose={() => setModalImportarPdfGlobal(false)}
        vendas={vendas}
        empresas={empresas}
        onAtualizarVenda={handleAtualizarVenda}
      />

      {/* Dialog Global de Nova Venda */}
      <NovaVendaDialog
        open={modalNovaVendaGlobal}
        onClose={() => setModalNovaVendaGlobal(false)}
        onSave={(novaVenda) => {
          handleAdicionarVenda(novaVenda);
          setModalNovaVendaGlobal(false);
        }}
        vendedores={vendedoresFiltrados}
        regras={regrasParaExibicao}
        ciclos={ciclos}
        administradoras={administradoras}
          clientes={clientesFiltrados}
        />

      {/* Dialog Individual de Conexão IA / Servidor MCP por Usuário */}
      <ConectarIAModal
        open={modalConectarIA}
        onClose={() => setModalConectarIA(false)}
        usuarioLogado={usuarioLogado}
        empresas={empresas}
      />
    </ThemeProvider>
  );
}

export default App;

