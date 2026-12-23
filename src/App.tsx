import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ThemeProvider,
  CssBaseline,
  Box,
  Container,
  Typography,
  Tabs,
  Tab,
  Button,
  Alert,
  Snackbar,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import { ImportarRelatorioComissaoModal } from './components/ImportarRelatorioComissaoModal';
import { EmpresasCadastro } from './components/EmpresasCadastro';
import { RegrasFilha } from './components/RegrasFilha';
import { AdministradorasCadastro } from './components/AdministradorasCadastro';
import { NovaVendaDialog, type NovaVendaPreFill } from './components/NovaVenda';
import { Cliente360Drawer } from './components/Cliente360Drawer';
import { CrmPipeline } from './components/CrmPipeline';
import { CrmMeuDia } from './components/CrmMeuDia';
import { ConfiguracoesLayout, type SubAbaConfiguracoes } from './components/ConfiguracoesLayout';
import { createGeminiTheme } from './theme/geminiTheme';
import { AppSidebar } from './components/layout/AppSidebar';
import { AppHeader } from './components/layout/AppHeader';
import { GlobalSearchDialog } from './components/layout/GlobalSearchDialog';
import { TenantSuspensoScreen } from './components/TenantSuspensoScreen';
import {
  buildHashRoute,
  getDefaultView,
  getNavItem,
  isViewAllowed,
  parseHashRoute,
  type NavViewId,
} from './components/layout/navigationConfig';
import {
  aplicarRecalculoVenda,
  encontrarRegraMasterParaVenda,
  encontrarRegraVigenteVenda,
  resolverRegrasEfetivasParaEmpresa,
  type EscopoRecalculo,
} from './utils/recalculoRegra';

import {
  type RegraMaster,
  type RegraFilha,
  type LancamentoVenda,
  type Vendedor,
  type Usuario,
  type StatusComissao,
  type Empresa,
  type Administradora,
  type Cliente,
  type CrmEtapaFunil,
  type CrmOportunidade,
  type CrmInteracao,
  type CrmTarefa,
  type CrmRegraAutomacao,
  type CrmReguaDisparo,
  type CrmAgendamento,
  type CrmIntegracaoAtendeCon,
  type CrmAutomacaoFilaItem,
} from './types';
import {
  avaliarGatilhosFunilParaFila,
  construirEtapasPadraoLocal,
  construirRegrasReguaPadraoLocal,
  dispararMensagemAtendeCon,
  estaDentroHorarioComercial,
  excluirAgendamentoCrm,
  excluirItemFilaAutomacaoCrm,
  excluirOportunidadeCrm,
  excluirTarefaCrm,
  garantirEtapasPadraoEmpresa,
  garantirRegrasReguaEmpresa,
  obterAgendamentosCrm,
  obterDisparosReguaCrm,
  obterFilaAutomacaoCrm,
  obterIntegracaoAtendeCon,
  obterInteracoesCrm,
  obterOportunidadesCrm,
  obterTarefasCrm,
  salvarAgendamentoCrm,
  salvarDisparoReguaCrm,
  salvarIntegracaoAtendeCon,
  salvarInteracaoCrm,
  excluirRegraReguaCrm,
  salvarItemFilaAutomacaoCrm,
  salvarOportunidadeCrm,
  salvarRegraReguaCrm,
  salvarTarefaCrm,
} from './services/crmService';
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
import { DashboardComercial } from './components/DashboardComercial';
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
  obterEmpresasSupabase,
  obterAdministradorasLocais,
  obterAdministradorasSupabase,
  inicializarAdministradorasPadrao,
  migrarTabelaClientes,
  obterClientesSupabase,
  salvarClienteSupabase,
  excluirClienteSupabase
} from './utils/supabase';
import { ConectarIAModal } from './components/ConectarIAModal';
import { SeletorPeriodoBarra } from './components/SeletorPeriodoBarra';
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

  // Tema Clean inspirado no Gemini (Material Design 3 — Claro e Escuro)
  const theme = useMemo(() => createGeminiTheme(darkMode), [darkMode]);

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

  // Núcleo CRM (Etapas, Oportunidades, Interações)
  const [etapasFunil, setEtapasFunil] = useState<CrmEtapaFunil[]>(() => {
    const saved = localStorage.getItem('apex_crm_etapas');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch { /* ignore */ }
    }
    return construirEtapasPadraoLocal('emp_vertex');
  });
  const [oportunidadesCrm, setOportunidadesCrm] = useState<CrmOportunidade[]>(() => {
    const saved = localStorage.getItem('apex_crm_oportunidades');
    try { return saved ? JSON.parse(saved) : []; } catch { return []; }
  });
  const [interacoesCrm, setInteracoesCrm] = useState<CrmInteracao[]>(() => {
    const saved = localStorage.getItem('apex_crm_interacoes');
    try { return saved ? JSON.parse(saved) : []; } catch { return []; }
  });
  const [tarefasCrm, setTarefasCrm] = useState<CrmTarefa[]>(() => {
    const saved = localStorage.getItem('apex_crm_tarefas');
    try { return saved ? JSON.parse(saved) : []; } catch { return []; }
  });
  const [regrasRegua, setRegrasRegua] = useState<CrmRegraAutomacao[]>(() => {
    const saved = localStorage.getItem('apex_crm_regua_regras');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch { /* ignore */ }
    }
    return construirRegrasReguaPadraoLocal('emp_vertex');
  });
  const [disparosRegua, setDisparosRegua] = useState<CrmReguaDisparo[]>(() => {
    const saved = localStorage.getItem('apex_crm_regua_disparos');
    try { return saved ? JSON.parse(saved) : []; } catch { return []; }
  });
  const [agendamentosCrm, setAgendamentosCrm] = useState<CrmAgendamento[]>(() => {
    const saved = localStorage.getItem('apex_crm_agendamentos');
    try { return saved ? JSON.parse(saved) : []; } catch { return []; }
  });
  const [integracaoAtendeCon, setIntegracaoAtendeCon] = useState<CrmIntegracaoAtendeCon | null>(() => {
    const saved = localStorage.getItem('apex_crm_integracao_atendecon');
    try {
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const sessao = localStorage.getItem('apex_usuario_sessao');
        const empId = sessao ? JSON.parse(sessao)?.empresaId || 'emp_vertex' : 'emp_vertex';
        return parsed.find((c: CrmIntegracaoAtendeCon) => c.empresaId === empId) || null;
      }
      return null;
    } catch {
      return null;
    }
  });
  const [filaAutomacaoCrm, setFilaAutomacaoCrm] = useState<CrmAutomacaoFilaItem[]>(() => {
    const saved = localStorage.getItem('apex_crm_automacao_fila');
    try { return saved ? JSON.parse(saved) : []; } catch { return []; }
  });
  const [crmModoLocal, setCrmModoLocal] = useState<boolean>(false);
  const [reguaModoLocal, setReguaModoLocal] = useState<boolean>(false);

  const [abaAtiva, setAbaAtiva] = useState<NavViewId>(() => parseHashRoute(window.location.hash).view);
  const [subAbaAtiva, setSubAbaAtiva] = useState<SubAbaConfiguracoes>('regras');
  const [dashboardSubAba, setDashboardSubAba] = useState<'executivo' | 'comercial' | 'vendedores'>('executivo');
  const [comissoesSubAba, setComissoesSubAba] = useState<'extrato' | 'corretor'>('extrato');

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [cliente360Id, setCliente360Id] = useState<string | null>(() => {
    const parsed = parseHashRoute(window.location.hash);
    return parsed.clienteId ?? null;
  });
  const [clientePreSelecionadoVenda, setClientePreSelecionadoVenda] = useState<string | null>(null);
  const [dadosPrePreenchidosVenda, setDadosPrePreenchidosVenda] = useState<NovaVendaPreFill | null>(null);
  const [abrirModalNovoClienteSignal, setAbrirModalNovoClienteSignal] = useState(0);
  const [abrirNovaOpSignal, setAbrirNovaOpSignal] = useState(0);
  const [clienteNovaOpId, setClienteNovaOpId] = useState<string | null>(null);
  const [abrirNovaTarefaSignal, setAbrirNovaTarefaSignal] = useState(0);
  const [clienteNovaTarefaId, setClienteNovaTarefaId] = useState<string | null>(null);
  const [abaInicialMeuDia, setAbaInicialMeuDia] = useState<'agenda' | 'regua'>('agenda');
  const [confirmRecalcularOpen, setConfirmRecalcularOpen] = useState(false);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'warning' | 'error' }>({
    open: false,
    message: '',
    severity: 'success',
  });

  const mostrarSnackbar = useCallback((message: string, severity: 'success' | 'info' | 'warning' | 'error' = 'success') => {
    setSnackbar({ open: true, message, severity });
  }, []);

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

  const isSuperMaster = usuarioLogado?.role === 'super_master';
  const isMaster = usuarioLogado?.role === 'master';
  const isEditor = usuarioLogado?.role === 'editor';
  const isRepresentante = usuarioLogado?.role === 'representante';
  const isFinanceiro = usuarioLogado?.role === 'financeiro';
  const isFinanceiroMaster = usuarioLogado?.role === 'financeiro_master';
  const isVendedor = usuarioLogado?.role === 'vendedor';

  // Empresa fixa à qual o usuário logado pertence (não muda com o filtro de visualização)
  const empresaUsuario = useMemo(() => {
    if (isSuperMaster) return undefined;
    return empresas.find((e) => e.id === (usuarioLogado?.empresaId || 'emp_vertex'));
  }, [empresas, isSuperMaster, usuarioLogado?.empresaId]);

  const empresaMaeUsuario = useMemo(
    () => (empresaUsuario?.empresaMaeId ? empresas.find((e) => e.id === empresaUsuario.empresaMaeId) : undefined),
    [empresas, empresaUsuario?.empresaMaeId]
  );

  // Verifica se a empresa do usuário logado é uma filha (usado para permissões estruturais)
  const empresaUsuarioEhFilha = useMemo(() => !!empresaUsuario?.empresaMaeId, [empresaUsuario]);

  // Empresas filhas vinculadas à empresa matriz do usuário logado
  const empresasFilhasDoUsuario = useMemo(() => {
    if (isSuperMaster || !usuarioLogado?.empresaId || empresaUsuarioEhFilha) return [];
    return empresas.filter((e) => e.empresaMaeId === usuarioLogado.empresaId);
  }, [empresas, isSuperMaster, usuarioLogado?.empresaId, empresaUsuarioEhFilha]);

  // Master ou Financeiro Master de empresa matriz com filhas pode alternar o contexto pelo seletor do topo
  const isMasterComFilhas = Boolean(
    !isSuperMaster &&
      (isMaster || isFinanceiroMaster) &&
      !empresaUsuarioEhFilha &&
      usuarioLogado?.empresaId &&
      empresasFilhasDoUsuario.length > 0
  );

  const canFilterCompany = isSuperMaster || isMasterComFilhas;

  // Empresas visíveis no seletor do topo (Super Admin: todas; Master/Fin. Master: matriz + suas filhas)
  const empresasParaSeletor = useMemo(() => {
    if (isSuperMaster) return empresas;
    if (isMasterComFilhas && usuarioLogado?.empresaId) {
      return empresas.filter(
        (e) => e.id === usuarioLogado.empresaId || e.empresaMaeId === usuarioLogado.empresaId
      );
    }
    return [];
  }, [isSuperMaster, isMasterComFilhas, empresas, usuarioLogado?.empresaId]);

  const idsEmpresasPermitidasSeletor = useMemo(
    () => new Set(empresasParaSeletor.map((e) => e.id)),
    [empresasParaSeletor]
  );

  // Garante que o filtro selecionado pertence ao escopo permitido do usuário
  const empresaFiltroValido = useMemo(() => {
    if (!empresaFiltroMaster) return '';
    if (isSuperMaster) return empresaFiltroMaster;
    if (isMasterComFilhas && idsEmpresasPermitidasSeletor.has(empresaFiltroMaster)) {
      return empresaFiltroMaster;
    }
    return '';
  }, [empresaFiltroMaster, isSuperMaster, isMasterComFilhas, idsEmpresasPermitidasSeletor]);

  const empresaAtivaId = isSuperMaster
    ? empresaFiltroValido
    : isMasterComFilhas
      ? (isFinanceiroMaster ? empresaFiltroValido : (empresaFiltroValido || usuarioLogado?.empresaId || ''))
      : (usuarioLogado?.empresaId || '');

  const empresaAtivaIdEfetiva = isSuperMaster
    ? empresaFiltroValido
    : isFinanceiroMaster && !empresaFiltroValido
      ? (usuarioLogado?.empresaId || 'emp_vertex')
      : (empresaAtivaId || 'emp_vertex');
  const podeVerFinanceiro = isSuperMaster || isMaster || isFinanceiro || isFinanceiroMaster || isRepresentante;
  const podeVerRecebimentos = podeVerFinanceiro || isEditor;
  const podeVerComissoesVendedores = podeVerFinanceiro || isEditor;
  const podeEditarFinanceiro = isSuperMaster || isMaster || isFinanceiro || isFinanceiroMaster;
  const podeGerenciarComissoesVendedores = podeEditarFinanceiro || isEditor;
  const podeReceberParcelas = Boolean(
    podeEditarFinanceiro &&
      (isSuperMaster || isMaster || isFinanceiro || isFinanceiroMaster || usuarioLogado?.permissoes?.receberParcelas)
  );
  const podeVerDashboardVendedores = Boolean(
    isSuperMaster || isMaster || usuarioLogado?.permissoes?.visualizarDashboardVendedores
  );
  const isSuperMasterComTenant = isSuperMaster && Boolean(empresaFiltroValido);
  const podeAcessarCliente360 = !isSuperMaster || isSuperMasterComTenant;
  // Lançamento e edição de vendas/clientes permitidos para ADM (editor / master) e Super Master com tenant selecionado
  const podeEditarVendas = isEditor || isMaster || isSuperMasterComTenant;
  const podeEditarClientes = isEditor || isMaster || isSuperMasterComTenant;
  const podeUsarMcp = !isVendedor;
  const podeVerRegrasConfig = Boolean(
    isSuperMaster || isMaster || (isEditor && usuarioLogado?.permissoes?.cadastrarRegras)
  );
  const podeVerAdministradorasConfig = Boolean(
    isSuperMaster || isMaster || (isEditor && usuarioLogado?.permissoes?.cadastrarRegras)
  );
  const podeVerAcessosConfig = isSuperMaster || isMaster || isEditor;
  const podeGerenciarIntegracoes = isSuperMaster || isMaster;
  const podeVerConfiguracoes = Boolean(
    isSuperMaster || isMaster || (isEditor && (podeVerRegrasConfig || podeVerAcessosConfig))
  );
  const [modalNovaVendaGlobal, setModalNovaVendaGlobal] = useState(false);

  // Empresa selecionada no contexto atual de visualização (Super Admin ou Master com filhas: empresa do seletor; demais: empresa do usuário)
  const empresaAtual = useMemo(() => {
    if (isSuperMaster) {
      return empresaFiltroValido
        ? empresas.find((e) => e.id === empresaFiltroValido)
        : undefined;
    }
    if (isMasterComFilhas) {
      if (isFinanceiroMaster && !empresaFiltroValido) {
        return empresaUsuario;
      }
      return empresas.find((e) => e.id === empresaAtivaIdEfetiva) || empresaUsuario;
    }
    return empresaUsuario;
  }, [empresas, isSuperMaster, isMasterComFilhas, isFinanceiroMaster, empresaFiltroValido, empresaAtivaIdEfetiva, empresaUsuario]);

  const empresasEscopoFinanceiroMaster = useMemo(() => {
    if (!isFinanceiroMaster || !usuarioLogado?.empresaId) return new Set<string>();
    const ids = new Set<string>([usuarioLogado.empresaId]);
    empresas.forEach((e) => {
      if (e.empresaMaeId === usuarioLogado.empresaId) {
        ids.add(e.id);
      }
    });
    return ids;
  }, [isFinanceiroMaster, usuarioLogado?.empresaId, empresas]);

  const empresaAtivaObj = useMemo(
    () => empresas.find((e) => e.id === empresaAtivaIdEfetiva),
    [empresas, empresaAtivaIdEfetiva]
  );

  // Indica se a empresa atualmente visualizada (via seletor ou fixa) é uma empresa filha
  const empresaAtivaEhFilha = useMemo(() => !!empresaAtivaObj?.empresaMaeId, [empresaAtivaObj]);

  // Revalida status das empresas quando a janela volta a ter foco (throttle mínimo de 15s)
  const ultimaRevalidacaoEmpresasRef = useRef<number>(0);
  useEffect(() => {
    if (!usuarioLogado) return;
    const revalidarEmpresas = async () => {
      const agora = Date.now();
      if (agora - ultimaRevalidacaoEmpresasRef.current < 15000) return;
      ultimaRevalidacaoEmpresasRef.current = agora;
      try {
        const emps = await obterEmpresasSupabase();
        if (Array.isArray(emps) && emps.length > 0) {
          setEmpresas(emps);
        }
      } catch {
        // Ignora erro transitório de rede durante revalidação por focus
      }
    };
    const handleFocus = () => {
      void revalidarEmpresas();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [usuarioLogado]);

  // Verifica se a empresa do usuário é uma filha (mantém permissões da matriz mesmo quando o master visualiza uma filha)
  const empresaAtualEhFilha = empresaUsuarioEhFilha;

  const podeGerenciarFilhas = Boolean(
    !isSuperMaster &&
    usuarioLogado?.role === 'master' &&
    !empresaAtualEhFilha &&
    usuarioLogado?.empresaId
  );

  // Controle de acesso à aba de Repasse às Empresas (representante é somente leitura)
  const podeGerenciarRepasse = useMemo(() => {
    if (!usuarioLogado) return false;
    if (isSuperMaster) return true;
    return !empresaAtualEhFilha && (usuarioLogado.role === 'master' || usuarioLogado.role === 'financeiro' || usuarioLogado.role === 'financeiro_master');
  }, [usuarioLogado, isSuperMaster, empresaAtualEhFilha]);

  const podeVerConciliacaoPdf = useMemo(() => {
    if (!usuarioLogado) return false;
    if (isSuperMaster) return true;
    return !empresaAtualEhFilha && (usuarioLogado.role === 'master' || usuarioLogado.role === 'financeiro' || usuarioLogado.role === 'financeiro_master');
  }, [usuarioLogado, isSuperMaster, empresaAtualEhFilha]);

  const podeVerAbaRepasse = useMemo(() => {
    if (!usuarioLogado || usuarioLogado.role === 'vendedor') return false;
    if (isSuperMaster) return true;
    if (empresaAtualEhFilha) return true;
    if (usuarioLogado.role === 'representante') {
      return empresas.some((e) => e.empresaMaeId === usuarioLogado.empresaId);
    }
    // Master/Financeiro/Financeiro Master de empresa mãe vê se tiver filhas vinculadas (ou financeiro_master sempre vê na matriz)
    return podeGerenciarRepasse && (
      usuarioLogado.role === 'financeiro_master' ||
      empresas.some(e => e.empresaMaeId === usuarioLogado.empresaId)
    );
  }, [usuarioLogado, isSuperMaster, empresaAtualEhFilha, podeGerenciarRepasse, empresas]);

  // Regras efetivas para exibição no SimuladorVendas:
  // Se for uma empresa filha (ou se o master estiver visualizando uma filha), usa as regrasMaster da mãe mas sobrescreve % com os da filha.
  const regrasEfetivasParaEmpresaAtual = useMemo((): RegraMaster[] => {
    return resolverRegrasEfetivasParaEmpresa(
      empresaAtivaIdEfetiva || 'emp_vertex',
      regras,
      regrasFilha,
      empresas
    );
  }, [regras, regrasFilha, empresas, empresaAtivaIdEfetiva]);

  // Para o super_master sem tenant vê tudo (filtro interno); com tenant ou master/filial vê regras efetivas da empresa ativa; financeiro_master sem filtro vê matriz + suas filhas
  const regrasParaExibicao = useMemo((): RegraMaster[] => {
    if (isSuperMaster && !isSuperMasterComTenant) return regras;
    if (isFinanceiroMaster && !empresaFiltroValido) {
      return regras.filter((r) => !r.empresaId || empresasEscopoFinanceiroMaster.has(r.empresaId));
    }
    return regrasEfetivasParaEmpresaAtual;
  }, [
    isSuperMaster,
    isSuperMasterComTenant,
    isFinanceiroMaster,
    empresaFiltroValido,
    empresasEscopoFinanceiroMaster,
    regras,
    regrasEfetivasParaEmpresaAtual,
  ]);

  // Resolve o vendedor efetivo apenas quando o usuário logado tem perfil 'vendedor'
  const vendedorEfetivo = useMemo(() => {
    if (usuarioLogado?.role !== 'vendedor') {
      return {
        vendedorIdEfetivo: undefined,
        vendedorNomeEfetivo: '',
      };
    }
    const empId = usuarioLogado.empresaId || 'emp_vertex';
    const vendEncontrado =
      vendedores.find(
        (v) => v.id === usuarioLogado.vendedorId && (v.empresaId || 'emp_vertex') === empId
      ) ||
      vendedores.find(
        (v) =>
          (v.empresaId || 'emp_vertex') === empId &&
          (v.email.toLowerCase() === usuarioLogado.email.toLowerCase() ||
            v.nome.trim().toLowerCase() === usuarioLogado.nome.trim().toLowerCase())
      );
    return {
      vendedorIdEfetivo: usuarioLogado.vendedorId || vendEncontrado?.id,
      vendedorNomeEfetivo: vendEncontrado?.nome || usuarioLogado.nome,
    };
  }, [usuarioLogado, vendedores]);

  const { vendedorIdEfetivo, vendedorNomeEfetivo } = vendedorEfetivo;

  // Vendas e Vendedores filtrados por empresa e por vendedor
  const vendasFiltradas = useMemo(() => {
    if (!usuarioLogado) return vendas;
    let base = vendas;
    if (isSuperMaster) {
      if (empresaAtivaId) {
        base = base.filter(v => (v.empresaId || 'emp_vertex') === empresaAtivaId);
        if (empresaAtivaEhFilha) {
          base = base.filter(v => !v.isVendaEspelho);
        }
      }
    } else if (isFinanceiroMaster) {
      if (empresaAtivaId) {
        base = base.filter(v => (v.empresaId || 'emp_vertex') === empresaAtivaId);
        if (empresaAtivaEhFilha) {
          base = base.filter(v => !v.isVendaEspelho);
        }
      } else {
        base = base.filter(v => empresasEscopoFinanceiroMaster.has(v.empresaId || 'emp_vertex'));
        if (empresaUsuarioEhFilha) {
          base = base.filter(v => !v.isVendaEspelho);
        }
      }
    } else {
      const empId = empresaAtivaIdEfetiva || 'emp_vertex';
      base = base.filter(v => (v.empresaId || 'emp_vertex') === empId);
      // Empresas filhas NÃO enxergam vendas espelho (geradas para a mãe)
      if (empresaAtivaEhFilha) {
        base = base.filter(v => !v.isVendaEspelho);
      }
    }
    // Se o usuário logado for um Vendedor, filtra estritamente as suas próprias vendas
    if (usuarioLogado.role === 'vendedor') {
      const vNome = vendedorNomeEfetivo.trim().toLowerCase();
      base = base.filter(
        (v) =>
          !v.isVendaEspelho &&
          ((vendedorIdEfetivo && v.vendedorId === vendedorIdEfetivo) ||
            (v.vendedorNome && v.vendedorNome.trim().toLowerCase() === vNome))
      );
    }
    return base;
  }, [vendas, usuarioLogado, isSuperMaster, empresaAtivaId, empresaAtivaIdEfetiva, isFinanceiroMaster, empresasEscopoFinanceiroMaster, empresaAtivaEhFilha, empresaUsuarioEhFilha, vendedorIdEfetivo, vendedorNomeEfetivo]);

  const oportunidadesFiltradas = useMemo(() => {
    if (!usuarioLogado) return oportunidadesCrm;
    let base = oportunidadesCrm;
    if (isSuperMaster) {
      if (empresaAtivaId) {
        base = base.filter((o) => (o.empresaId || 'emp_vertex') === empresaAtivaId);
      }
    } else if (isFinanceiroMaster && !empresaAtivaId) {
      base = base.filter((o) => empresasEscopoFinanceiroMaster.has(o.empresaId || 'emp_vertex'));
    } else {
      const empId = empresaAtivaIdEfetiva || 'emp_vertex';
      base = base.filter((o) => (o.empresaId || 'emp_vertex') === empId);
    }
    if (usuarioLogado.role === 'vendedor') {
      const vNome = vendedorNomeEfetivo.trim().toLowerCase();
      base = base.filter(
        (o) =>
          (vendedorIdEfetivo && o.vendedorId === vendedorIdEfetivo) ||
          (o.vendedorNome && o.vendedorNome.trim().toLowerCase() === vNome)
      );
    }
    return base;
  }, [oportunidadesCrm, usuarioLogado, isSuperMaster, empresaAtivaId, empresaAtivaIdEfetiva, isFinanceiroMaster, empresasEscopoFinanceiroMaster, vendedorIdEfetivo, vendedorNomeEfetivo]);

  const tarefasFiltradas = useMemo(() => {
    if (!usuarioLogado) return tarefasCrm;
    let base = tarefasCrm;
    if (isSuperMaster) {
      if (empresaAtivaId) {
        base = base.filter((t) => (t.empresaId || 'emp_vertex') === empresaAtivaId);
      }
    } else if (isFinanceiroMaster && !empresaAtivaId) {
      base = base.filter((t) => empresasEscopoFinanceiroMaster.has(t.empresaId || 'emp_vertex'));
    } else {
      const empId = empresaAtivaIdEfetiva || 'emp_vertex';
      base = base.filter((t) => (t.empresaId || 'emp_vertex') === empId);
    }
    if (usuarioLogado.role === 'vendedor') {
      const uId = usuarioLogado.id;
      const vNome = vendedorNomeEfetivo.trim().toLowerCase();
      base = base.filter(
        (t) =>
          (vendedorIdEfetivo && t.responsavelId === vendedorIdEfetivo) ||
          (uId && t.responsavelId === uId) ||
          (t.responsavelNome && t.responsavelNome.trim().toLowerCase() === vNome)
      );
    }
    return base;
  }, [tarefasCrm, usuarioLogado, isSuperMaster, empresaAtivaId, empresaAtivaIdEfetiva, isFinanceiroMaster, empresasEscopoFinanceiroMaster, vendedorIdEfetivo, vendedorNomeEfetivo]);

  // Clientes filtrados por empresa e estritamente pela carteira do vendedor
  const clientesFiltrados = useMemo(() => {
    if (!usuarioLogado) return clientes;
    let base = clientes;
    if (isSuperMaster) {
      if (empresaAtivaId) {
        base = base.filter(c => (c.empresaId || 'emp_vertex') === empresaAtivaId);
      }
    } else if (isFinanceiroMaster && !empresaAtivaId) {
      base = base.filter(c => empresasEscopoFinanceiroMaster.has(c.empresaId || 'emp_vertex'));
    } else {
      const empId = empresaAtivaIdEfetiva || 'emp_vertex';
      base = base.filter(c => (c.empresaId || 'emp_vertex') === empId);
    }
    if (usuarioLogado.role === 'vendedor') {
      const idsNaCarteira = new Set<string>();
      const nomesSemIdNaCarteira = new Set<string>();
      vendasFiltradas.forEach((v) => {
        if (v.clienteId) idsNaCarteira.add(v.clienteId);
        else if (v.cliente) nomesSemIdNaCarteira.add(v.cliente.trim().toLowerCase());
      });
      oportunidadesFiltradas.forEach((o) => {
        if (o.clienteId) idsNaCarteira.add(o.clienteId);
      });
      tarefasFiltradas.forEach((t) => {
        if (t.clienteId) idsNaCarteira.add(t.clienteId);
      });
      base = base.filter(
        (c) =>
          (vendedorIdEfetivo && c.vendedorId === vendedorIdEfetivo) ||
          idsNaCarteira.has(c.id) ||
          nomesSemIdNaCarteira.has(c.nome.trim().toLowerCase())
      );
    }
    return base;
  }, [clientes, usuarioLogado, isSuperMaster, empresaAtivaId, empresaAtivaIdEfetiva, isFinanceiroMaster, empresasEscopoFinanceiroMaster, vendedorIdEfetivo, vendasFiltradas, oportunidadesFiltradas, tarefasFiltradas]);

  const interacoesFiltradas = useMemo(() => {
    if (!usuarioLogado) return interacoesCrm;
    let base = interacoesCrm;
    if (isSuperMaster) {
      if (empresaAtivaId) {
        base = base.filter((i) => (i.empresaId || 'emp_vertex') === empresaAtivaId);
      }
    } else if (isFinanceiroMaster && !empresaAtivaId) {
      base = base.filter((i) => empresasEscopoFinanceiroMaster.has(i.empresaId || 'emp_vertex'));
    } else {
      const empId = empresaAtivaIdEfetiva || 'emp_vertex';
      base = base.filter((i) => (i.empresaId || 'emp_vertex') === empId);
    }
    if (usuarioLogado.role === 'vendedor') {
      const cliIds = new Set(clientesFiltrados.map((c) => c.id));
      base = base.filter(
        (i) => cliIds.has(i.clienteId) || i.usuarioId === usuarioLogado.id
      );
    }
    return base;
  }, [interacoesCrm, usuarioLogado, isSuperMaster, empresaAtivaId, empresaAtivaIdEfetiva, isFinanceiroMaster, empresasEscopoFinanceiroMaster, clientesFiltrados]);

  const regrasReguaFiltradas = useMemo(() => {
    if (!usuarioLogado) return regrasRegua;
    if (isSuperMaster) {
      if (empresaAtivaId) {
        return regrasRegua.filter((r) => r.empresaId === empresaAtivaId);
      }
      return regrasRegua;
    }
    if (isFinanceiroMaster && !empresaAtivaId) {
      return regrasRegua.filter((r) => empresasEscopoFinanceiroMaster.has(r.empresaId));
    }
    const empId = empresaAtivaIdEfetiva || 'emp_vertex';
    return regrasRegua.filter((r) => r.empresaId === empId);
  }, [regrasRegua, usuarioLogado, isSuperMaster, empresaAtivaId, empresaAtivaIdEfetiva, isFinanceiroMaster, empresasEscopoFinanceiroMaster]);

  const disparosReguaFiltrados = useMemo(() => {
    if (!usuarioLogado) return disparosRegua;
    let base = disparosRegua;
    if (isSuperMaster) {
      if (empresaAtivaId) {
        base = base.filter((d) => d.empresaId === empresaAtivaId);
      }
    } else if (isFinanceiroMaster && !empresaAtivaId) {
      base = base.filter((d) => empresasEscopoFinanceiroMaster.has(d.empresaId));
    } else {
      const empId = empresaAtivaIdEfetiva || 'emp_vertex';
      base = base.filter((d) => d.empresaId === empId);
    }
    if (usuarioLogado.role === 'vendedor') {
      const cliIds = new Set(clientesFiltrados.map((c) => c.id));
      const vendaIds = new Set(vendasFiltradas.map((v) => v.id));
      const vNome = vendedorNomeEfetivo.trim().toLowerCase();
      base = base.filter(
        (d) =>
          (d.clienteId && cliIds.has(d.clienteId)) ||
          (d.vendaId && vendaIds.has(d.vendaId)) ||
          (d.usuarioNome && d.usuarioNome.trim().toLowerCase() === vNome)
      );
    }
    return base;
  }, [disparosRegua, usuarioLogado, isSuperMaster, empresaAtivaId, empresaAtivaIdEfetiva, isFinanceiroMaster, empresasEscopoFinanceiroMaster, clientesFiltrados, vendasFiltradas, vendedorNomeEfetivo]);

  const agendamentosFiltrados = useMemo(() => {
    if (!usuarioLogado) return agendamentosCrm;
    let base = agendamentosCrm;
    if (isSuperMaster) {
      if (empresaAtivaId) {
        base = base.filter((a) => (a.empresaId || 'emp_vertex') === empresaAtivaId);
      }
    } else if (isFinanceiroMaster && !empresaAtivaId) {
      base = base.filter((a) => empresasEscopoFinanceiroMaster.has(a.empresaId || 'emp_vertex'));
    } else {
      const empId = empresaAtivaIdEfetiva || 'emp_vertex';
      base = base.filter((a) => (a.empresaId || 'emp_vertex') === empId);
    }
    if (usuarioLogado.role === 'vendedor') {
      const cliIds = new Set(clientesFiltrados.map((c) => c.id));
      const vNome = vendedorNomeEfetivo.trim().toLowerCase();
      base = base.filter(
        (a) =>
          (vendedorIdEfetivo && a.vendedorId === vendedorIdEfetivo) ||
          (a.vendedorNome && a.vendedorNome.trim().toLowerCase() === vNome) ||
          (a.clienteId && cliIds.has(a.clienteId))
      );
    }
    return base;
  }, [
    agendamentosCrm,
    usuarioLogado,
    isSuperMaster,
    empresaAtivaId,
    empresaAtivaIdEfetiva,
    isFinanceiroMaster,
    empresasEscopoFinanceiroMaster,
    clientesFiltrados,
    vendedorIdEfetivo,
    vendedorNomeEfetivo,
  ]);

  const filaAutomacaoFiltrada = useMemo(() => {
    if (!usuarioLogado) return filaAutomacaoCrm;
    let base = filaAutomacaoCrm;
    if (isSuperMaster) {
      if (empresaAtivaId) {
        base = base.filter((f) => (f.empresaId || 'emp_vertex') === empresaAtivaId);
      }
    } else if (isFinanceiroMaster && !empresaAtivaId) {
      base = base.filter((f) => empresasEscopoFinanceiroMaster.has(f.empresaId || 'emp_vertex'));
    } else {
      const empId = empresaAtivaIdEfetiva || 'emp_vertex';
      base = base.filter((f) => (f.empresaId || 'emp_vertex') === empId);
    }
    if (usuarioLogado.role === 'vendedor') {
      const cliIds = new Set(clientesFiltrados.map((c) => c.id));
      const oppIds = new Set(oportunidadesFiltradas.map((o) => o.id));
      const agdIds = new Set(agendamentosFiltrados.map((a) => a.id));
      base = base.filter(
        (f) =>
          (f.clienteId && cliIds.has(f.clienteId)) ||
          (f.oportunidadeId && oppIds.has(f.oportunidadeId)) ||
          (f.agendamentoId && agdIds.has(f.agendamentoId))
      );
    }
    return base;
  }, [
    filaAutomacaoCrm,
    usuarioLogado,
    isSuperMaster,
    empresaAtivaId,
    empresaAtivaIdEfetiva,
    isFinanceiroMaster,
    empresasEscopoFinanceiroMaster,
    clientesFiltrados,
    oportunidadesFiltradas,
    agendamentosFiltrados,
  ]);

  const badgeMeuDia = useMemo(() => {
    const d = new Date();
    const hojeStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    let totalUrgentes = 0;
    let temAtrasadas = false;
    tarefasFiltradas.forEach((t) => {
      if (t.status === 'pendente' || t.status === 'em_andamento') {
        if (t.dataVencimento < hojeStr) {
          totalUrgentes += 1;
          temAtrasadas = true;
        } else if (t.dataVencimento === hojeStr) {
          totalUrgentes += 1;
        }
      }
    });
    return { totalUrgentes, temAtrasadas };
  }, [tarefasFiltradas]);

  const vendedoresFiltrados = useMemo(() => {
    if (!usuarioLogado) return vendedores;
    let base = vendedores;
    if (isSuperMaster) {
      if (empresaAtivaId) {
        base = base.filter(v => (v.empresaId || 'emp_vertex') === empresaAtivaId);
      }
    } else if (isFinanceiroMaster && !empresaAtivaId) {
      base = base.filter(v => empresasEscopoFinanceiroMaster.has(v.empresaId || 'emp_vertex'));
    } else {
      const empId = empresaAtivaIdEfetiva || 'emp_vertex';
      base = base.filter(v => (v.empresaId || 'emp_vertex') === empId);
    }
    if (usuarioLogado.role === 'vendedor') {
      const vNome = vendedorNomeEfetivo.trim().toLowerCase();
      base = base.filter(
        (v) =>
          (vendedorIdEfetivo && v.id === vendedorIdEfetivo) ||
          (v.nome && v.nome.trim().toLowerCase() === vNome)
      );
    }
    return base;
  }, [vendedores, usuarioLogado, isSuperMaster, empresaAtivaId, empresaAtivaIdEfetiva, isFinanceiroMaster, empresasEscopoFinanceiroMaster, vendedorIdEfetivo, vendedorNomeEfetivo]);

  const administradorasFiltradas = useMemo(() => {
    if (!usuarioLogado) return administradoras;
    if (isSuperMaster) {
      if (!empresaAtivaId) return administradoras;
      const empSel = empresas.find((e) => e.id === empresaAtivaId);
      return administradoras.filter(
        (a) =>
          a.empresaId === empresaAtivaId ||
          !a.empresaId ||
          Boolean(empSel?.empresaMaeId && a.empresaId === empSel.empresaMaeId)
      );
    }
    if (isFinanceiroMaster && !empresaAtivaId) {
      return administradoras.filter(
        (a) =>
          !a.empresaId ||
          empresasEscopoFinanceiroMaster.has(a.empresaId) ||
          Boolean(empresaUsuario?.empresaMaeId && a.empresaId === empresaUsuario.empresaMaeId)
      );
    }
    const empId = empresaAtivaIdEfetiva || 'emp_vertex';
    const empObj = empresas.find((e) => e.id === empId);
    return administradoras.filter(
      (a) =>
        a.empresaId === empId ||
        !a.empresaId ||
        Boolean(empObj?.empresaMaeId && a.empresaId === empObj.empresaMaeId)
    );
  }, [administradoras, usuarioLogado, isSuperMaster, empresaAtivaId, empresaAtivaIdEfetiva, isFinanceiroMaster, empresasEscopoFinanceiroMaster, empresaUsuario?.empresaMaeId, empresas]);

  const etapasFunilFiltradas = useMemo(() => {
    if (isSuperMaster && !empresaAtivaId) {
      return etapasFunil;
    }
    if (isFinanceiroMaster && !empresaAtivaId) {
      return etapasFunil.filter((e) => empresasEscopoFinanceiroMaster.has(e.empresaId || 'emp_vertex'));
    }
    return etapasFunil.filter(
      (e) => (e.empresaId || 'emp_vertex') === (empresaAtivaIdEfetiva || 'emp_vertex')
    );
  }, [etapasFunil, isSuperMaster, isFinanceiroMaster, empresaAtivaId, empresaAtivaIdEfetiva, empresasEscopoFinanceiroMaster]);

  const metricasPorEmpresa = useMemo(() => {
    const mapa: Record<string, { regras: number; administradoras: number; vendas: number; vendedores: number }> = {};
    const garantir = (empId: string) => {
      if (!mapa[empId]) {
        mapa[empId] = { regras: 0, administradoras: 0, vendas: 0, vendedores: 0 };
      }
      return mapa[empId];
    };
    empresas.forEach((emp) => {
      garantir(emp.id);
    });
    regras.forEach((r) => {
      garantir(r.empresaId || 'emp_vertex').regras += 1;
    });
    administradoras.forEach((a) => {
      if (a.empresaId) {
        garantir(a.empresaId).administradoras += 1;
      } else if (empresas.length > 0) {
        empresas.forEach((emp) => {
          garantir(emp.id).administradoras += 1;
        });
      }
    });
    vendas.forEach((v) => {
      garantir(v.empresaId || 'emp_vertex').vendas += 1;
    });
    vendedores.forEach((v) => {
      garantir(v.empresaId || 'emp_vertex').vendedores += 1;
    });
    return mapa;
  }, [empresas, regras, administradoras, vendas, vendedores]);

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
  const [ciclos] = useState<Record<string, [number, number]>>(() => {
    const saved = localStorage.getItem('apex_ciclos_faturamento');
    return saved ? JSON.parse(saved) : {
      'padrao': [10, 25]
    };
  });

  const handleAlterarPeriodoBarra = (ini: string, fim: string) => {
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

        // Carrega dados do Núcleo CRM (etapas, oportunidades, interações)
        let empInicial = 'emp_vertex';
        try {
          const sessao = localStorage.getItem('apex_usuario_sessao');
          if (sessao) {
            empInicial = JSON.parse(sessao)?.empresaId || 'emp_vertex';
          }
        } catch { /* ignore */ }

        const [
          etapasRes,
          oppsRes,
          intsRes,
          tarefasRes,
          regrasReguaRes,
          disparosRes,
          agendamentosRes,
          atendeconRes,
          filaRes,
        ] = await Promise.all([
          garantirEtapasPadraoEmpresa(empInicial),
          obterOportunidadesCrm(),
          obterInteracoesCrm(),
          obterTarefasCrm(),
          garantirRegrasReguaEmpresa(empInicial),
          obterDisparosReguaCrm(),
          obterAgendamentosCrm(),
          obterIntegracaoAtendeCon(empInicial),
          obterFilaAutomacaoCrm(),
        ]);
        setEtapasFunil(etapasRes.etapas);
        setOportunidadesCrm(oppsRes.oportunidades);
        setInteracoesCrm(intsRes.interacoes);
        setCrmModoLocal(
          etapasRes.usandoLocal ||
            oppsRes.usandoLocal ||
            intsRes.usandoLocal ||
            agendamentosRes.usandoLocal
        );
        setTarefasCrm(tarefasRes.tarefas);
        setRegrasRegua(regrasReguaRes.regras);
        setDisparosRegua(disparosRes.disparos);
        setAgendamentosCrm(agendamentosRes.agendamentos);
        setIntegracaoAtendeCon(atendeconRes.config);
        setFilaAutomacaoCrm(filaRes.fila);
        setReguaModoLocal(
          tarefasRes.usandoLocal ||
            regrasReguaRes.usandoLocal ||
            disparosRes.usandoLocal ||
            atendeconRes.usandoLocal ||
            filaRes.usandoLocal
        );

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

  // Sincroniza configuração AtendeCon, regras (pós-venda + funil), etapas, agendamentos e fila ao trocar usuário/empresa ativa
  const usuarioLogadoId = usuarioLogado?.id;
  useEffect(() => {
    if (!usuarioLogadoId || !empresaAtivaIdEfetiva) return;
    let cancelado = false;
    const sincronizarEmpresaAtivaCrm = async () => {
      try {
        const [etapasRes, regrasRes, atendeconRes, agendamentosRes, filaRes] = await Promise.all([
          garantirEtapasPadraoEmpresa(empresaAtivaIdEfetiva),
          garantirRegrasReguaEmpresa(empresaAtivaIdEfetiva),
          obterIntegracaoAtendeCon(empresaAtivaIdEfetiva),
          obterAgendamentosCrm(),
          obterFilaAutomacaoCrm(),
        ]);
        if (cancelado) return;
        setEtapasFunil(etapasRes.etapas);
        setRegrasRegua(regrasRes.regras);
        setIntegracaoAtendeCon(atendeconRes.config);
        setAgendamentosCrm(agendamentosRes.agendamentos);
        setFilaAutomacaoCrm(filaRes.fila);
      } catch (err) {
        console.warn('Aviso ao sincronizar CRM da empresa ativa:', err);
      }
    };
    sincronizarEmpresaAtivaCrm();
    return () => {
      cancelado = true;
    };
  }, [usuarioLogadoId, empresaAtivaIdEfetiva]);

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
    document.body.classList.toggle('dark-mode-active', darkMode);
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('apex_ciclos_faturamento', JSON.stringify(ciclos));
  }, [ciclos]);

  const navPermissions = useMemo(
    () => ({
      role: usuarioLogado?.role,
      podeVerFinanceiro,
      podeVerRecebimentos,
      podeVerComissoesVendedores,
      podeVerAbaRepasse,
      podeVerConciliacaoPdf,
      podeVerConfiguracoes,
      superMasterComTenant: isSuperMasterComTenant,
    }),
    [
      usuarioLogado?.role,
      podeVerFinanceiro,
      podeVerRecebimentos,
      podeVerComissoesVendedores,
      podeVerAbaRepasse,
      podeVerConciliacaoPdf,
      podeVerConfiguracoes,
      isSuperMasterComTenant,
    ]
  );

  const navegarPara = useCallback(
    (view: NavViewId, clienteId?: string | null) => {
      const destino = isViewAllowed(view, navPermissions)
        ? view
        : getDefaultView(usuarioLogado?.role, isSuperMasterComTenant);
      setAbaAtiva(destino);
      if (clienteId !== undefined && podeAcessarCliente360 && isViewAllowed('clientes', navPermissions)) {
        setCliente360Id(clienteId);
      } else if (destino !== 'clientes') {
        setCliente360Id(null);
      }
      const nextHash = buildHashRoute(destino, clienteId || undefined);
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
    },
    [navPermissions, usuarioLogado?.role, isSuperMasterComTenant, podeAcessarCliente360]
  );

  // Sincroniza hashchange (botão Voltar / deep-link) e garante guarda de permissão ao logar
  useEffect(() => {
    const syncFromHash = () => {
      const parsed = parseHashRoute(window.location.hash);
      const permitida = isViewAllowed(parsed.view, navPermissions)
        ? parsed.view
        : getDefaultView(usuarioLogado?.role, isSuperMasterComTenant);
      setAbaAtiva(permitida);
      setCliente360Id(
        podeAcessarCliente360 && isViewAllowed('clientes', navPermissions)
          ? (parsed.clienteId ?? null)
          : null
      );
    };

    if (usuarioLogado) {
      syncFromHash();
    }
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [usuarioLogado, navPermissions, isSuperMasterComTenant, podeAcessarCliente360]);

  // Quando Super Admin entra no sistema (login ou restauração de sessão), direciona para Configurações > Tenants (Empresas)
  const prevSuperMasterUserRef = useRef<string | null>(null);
  useEffect(() => {
    if (isSuperMaster && usuarioLogado?.id) {
      if (prevSuperMasterUserRef.current !== usuarioLogado.id) {
        prevSuperMasterUserRef.current = usuarioLogado.id;
        setAbaAtiva('configuracoes');
        setSubAbaAtiva('empresas');
        const targetHash = buildHashRoute('configuracoes');
        if (window.location.hash !== targetHash) {
          window.location.hash = targetHash;
        }
      }
    } else {
      prevSuperMasterUserRef.current = null;
    }
  }, [isSuperMaster, usuarioLogado?.id]);

  const abrirCliente360PorIdOuNome = useCallback(
    (clienteId?: string, clienteNome?: string) => {
      if (!podeAcessarCliente360) return;
      let alvo: Cliente | undefined;
      if (clienteId) {
        alvo = clientesFiltrados.find((c) => c.id === clienteId);
      }
      if (!alvo && clienteNome) {
        const nomeNorm = clienteNome.trim().toLowerCase();
        alvo = clientesFiltrados.find((c) => c.nome.trim().toLowerCase() === nomeNorm);
      }
      if (alvo) {
        setCliente360Id(alvo.id);
      } else {
        mostrarSnackbar('Cliente não localizado na base filtrada desta empresa.', 'warning');
      }
    },
    [podeAcessarCliente360, clientesFiltrados, mostrarSnackbar]
  );

  const cliente360Selecionado = useMemo(
    () => (cliente360Id ? clientesFiltrados.find((c) => c.id === cliente360Id) || null : null),
    [cliente360Id, clientesFiltrados]
  );



  // Ações de Clientes
  const handleAdicionarCliente = (cliente: Cliente) => {
    if (!podeEditarClientes) return;
    const empId = canFilterCompany
      ? (cliente.empresaId || empresaFiltroValido || usuarioLogado?.empresaId || 'emp_vertex')
      : (usuarioLogado?.empresaId || 'emp_vertex');
    const clienteAjustado: Cliente = {
      ...cliente,
      empresaId: empId,
      vendedorId:
        usuarioLogado?.role === 'vendedor'
          ? (vendedorIdEfetivo || cliente.vendedorId)
          : cliente.vendedorId,
    };
    setClientes(prev => [...prev, clienteAjustado]);
    salvarClienteSupabase(clienteAjustado).catch(err => console.error('Erro ao salvar cliente:', err));
  };

  const handleAtualizarCliente = (cliente: Cliente) => {
    if (!podeEditarClientes) return;
    const empId = canFilterCompany
      ? (cliente.empresaId || empresaFiltroValido || usuarioLogado?.empresaId || 'emp_vertex')
      : (usuarioLogado?.empresaId || 'emp_vertex');
    const clienteAjustado: Cliente = {
      ...cliente,
      empresaId: empId,
      vendedorId:
        usuarioLogado?.role === 'vendedor'
          ? (vendedorIdEfetivo || cliente.vendedorId)
          : cliente.vendedorId,
    };
    setClientes(prev => prev.map(c => c.id === clienteAjustado.id ? clienteAjustado : c));
    salvarClienteSupabase(clienteAjustado).catch(err => console.error('Erro ao atualizar cliente:', err));
    
    // Propagar mudança de nome para as vendas
    setVendas(prev => {
      const novasVendas = prev.map(v => {
        if (v.clienteId === clienteAjustado.id && v.cliente !== clienteAjustado.nome) {
          const vendaAtualizada = { ...v, cliente: clienteAjustado.nome };
          salvarVendaSupabase(vendaAtualizada).catch(err => console.error('Erro atualizar venda:', err));
          return vendaAtualizada;
        }
        return v;
      });
      return novasVendas;
    });
  };

  const handleExcluirCliente = (id: string) => {
    if (!podeEditarClientes) return;
    setClientes(prev => prev.filter(c => c.id !== id));
    excluirClienteSupabase(id).catch(err => console.error('Erro ao excluir cliente:', err));
  };

  // Ações de Regras
  const handleAdicionarRegra = (novaRegra: Omit<RegraMaster, 'id'>) => {
    const regra: RegraMaster = {
      ...novaRegra,
      id: `r_${Date.now()}`,
      empresaId: isSuperMaster ? novaRegra.empresaId : (usuarioLogado?.empresaId || 'emp_vertex'),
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

    const podeRecalcularEspelhosMae =
      isSuperMaster || (!empresaUsuarioEhFilha && podeEditarFinanceiro);
    if (!vendaAlvo.isVendaEspelho && podeRecalcularEspelhosMae) {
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
    setConfirmRecalcularOpen(false);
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
      mostrarSnackbar('Comissões recalculadas com sucesso!', 'success');
    } catch (err) {
      console.error(err);
      mostrarSnackbar('Erro ao recalcular comissões.', 'error');
    }
  };

  const handleExcluirRegra = (id: string) => {
    setRegras((prev) => prev.filter((r) => r.id !== id));
    excluirRegraSupabase(id).catch((err) => console.error('Erro Supabase Regras (Exclusão):', err));
  };

  // Ações CRM (Oportunidades e Interações)
  const handleSalvarOportunidade = useCallback(
    (op: CrmOportunidade) => {
      if (isVendedor || !podeEditarClientes) return;
      const agora = new Date().toISOString();
      const empId = canFilterCompany
        ? (op.empresaId || empresaFiltroValido || usuarioLogado?.empresaId || 'emp_vertex')
        : (usuarioLogado?.empresaId || 'emp_vertex');
      const ehVendedor = usuarioLogado?.role === 'vendedor';
      const opComTimestamp: CrmOportunidade = {
        ...op,
        empresaId: empId,
        vendedorId: ehVendedor ? (vendedorIdEfetivo || op.vendedorId) : op.vendedorId,
        vendedorNome: ehVendedor ? (vendedorNomeEfetivo || op.vendedorNome) : op.vendedorNome,
        etapaAlteradaEm: op.etapaAlteradaEm || agora,
        createdAt: op.createdAt || agora,
        updatedAt: agora,
      };
      setOportunidadesCrm((prev) => {
        const idx = prev.findIndex((o) => o.id === opComTimestamp.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = opComTimestamp;
          return copy;
        }
        return [opComTimestamp, ...prev];
      });
      salvarOportunidadeCrm(opComTimestamp).catch((err) =>
        console.error('Erro ao salvar oportunidade CRM:', err)
      );
    },
    [
      isVendedor,
      podeEditarClientes,
      canFilterCompany,
      empresaFiltroValido,
      usuarioLogado?.empresaId,
      usuarioLogado?.role,
      vendedorIdEfetivo,
      vendedorNomeEfetivo,
    ]
  );

  const handleExcluirOportunidade = useCallback(
    (id: string) => {
      if (isVendedor || !podeEditarClientes) return;
      setOportunidadesCrm((prev) => prev.filter((o) => o.id !== id));
      excluirOportunidadeCrm(id).catch((err) =>
        console.error('Erro ao excluir oportunidade CRM:', err)
      );
      mostrarSnackbar('Oportunidade removida do pipeline.', 'info');
    },
    [isVendedor, podeEditarClientes, mostrarSnackbar]
  );

  const handleAdicionarInteracao = useCallback(
    (interacao: CrmInteracao) => {
      if (isVendedor || (!podeEditarClientes && !podeEditarFinanceiro)) return;
      const agora = new Date().toISOString();
      const registro: CrmInteracao = {
        ...interacao,
        ocorridoEm: interacao.ocorridoEm || agora,
        createdAt: interacao.createdAt || agora,
      };
      setInteracoesCrm((prev) => [registro, ...prev]);
      salvarInteracaoCrm(registro).catch((err) =>
        console.error('Erro ao salvar interação CRM:', err)
      );
    },
    [isVendedor, podeEditarClientes, podeEditarFinanceiro]
  );

  // Ações Fase 3 (Tarefas / Meu Dia e Régua Pós-Venda)
  const handleSalvarTarefa = useCallback(
    (tarefa: CrmTarefa) => {
      if (isVendedor || (!podeEditarClientes && !podeEditarFinanceiro)) return;
      const agora = new Date().toISOString();
      const empId = canFilterCompany
        ? (tarefa.empresaId || empresaFiltroValido || usuarioLogado?.empresaId || 'emp_vertex')
        : (usuarioLogado?.empresaId || 'emp_vertex');
      const ehVendedor = usuarioLogado?.role === 'vendedor';
      const registro: CrmTarefa = {
        ...tarefa,
        empresaId: empId,
        responsavelId: ehVendedor
          ? (vendedorIdEfetivo || usuarioLogado?.id || tarefa.responsavelId)
          : tarefa.responsavelId,
        responsavelNome: ehVendedor
          ? (vendedorNomeEfetivo || tarefa.responsavelNome)
          : tarefa.responsavelNome,
        createdAt: tarefa.createdAt || agora,
        updatedAt: agora,
      };
      setTarefasCrm((prev) => {
        if (registro.chaveDeduplicacao && (registro.status === 'pendente' || registro.status === 'em_andamento')) {
          const dup = prev.find(
            (t) =>
              t.id !== registro.id &&
              t.empresaId === registro.empresaId &&
              t.chaveDeduplicacao === registro.chaveDeduplicacao &&
              (t.status === 'pendente' || t.status === 'em_andamento')
          );
          if (dup) return prev;
        }
        const idx = prev.findIndex((t) => t.id === registro.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = registro;
          return copy;
        }
        return [registro, ...prev];
      });
      salvarTarefaCrm(registro).catch((err) =>
        console.error('Erro ao salvar tarefa CRM:', err)
      );
    },
    [
      isVendedor,
      podeEditarClientes,
      podeEditarFinanceiro,
      canFilterCompany,
      empresaFiltroValido,
      usuarioLogado?.empresaId,
      usuarioLogado?.role,
      usuarioLogado?.id,
      vendedorIdEfetivo,
      vendedorNomeEfetivo,
    ]
  );

  const handleConcluirTarefa = useCallback(
    (tarefa: CrmTarefa) => {
      if (isVendedor || !podeEditarClientes) return;
      const vaiConcluir = tarefa.status !== 'concluida';
      const agora = new Date().toISOString();
      const atualizada: CrmTarefa = {
        ...tarefa,
        status: vaiConcluir ? 'concluida' : 'pendente',
        concluidaEm: vaiConcluir ? agora : undefined,
        updatedAt: agora,
      };
      setTarefasCrm((prev) => prev.map((t) => (t.id === atualizada.id ? atualizada : t)));
      salvarTarefaCrm(atualizada).catch((err) =>
        console.error('Erro ao concluir tarefa CRM:', err)
      );

      if (vaiConcluir && atualizada.clienteId) {
        handleAdicionarInteracao({
          id: `int_tsk_${Date.now()}`,
          empresaId: atualizada.empresaId,
          clienteId: atualizada.clienteId,
          oportunidadeId: atualizada.oportunidadeId,
          vendaId: atualizada.vendaId,
          usuarioId: usuarioLogado?.id,
          usuarioNome: usuarioLogado?.nome || atualizada.responsavelNome,
          tipo: atualizada.tipo === 'whatsapp' ? 'whatsapp' : atualizada.tipo === 'ligacao' ? 'ligacao' : 'nota',
          direcao: 'saida',
          resumo: `Tarefa concluída: ${atualizada.titulo}`,
          detalhes: atualizada.descricao,
          ocorridoEm: agora,
        });
      }
      mostrarSnackbar(
        vaiConcluir ? 'Tarefa concluída e registrada na timeline!' : 'Tarefa reaberta.',
        vaiConcluir ? 'success' : 'info'
      );
    },
    [isVendedor, podeEditarClientes, handleAdicionarInteracao, mostrarSnackbar, usuarioLogado?.id, usuarioLogado?.nome]
  );

  const handleExcluirTarefa = useCallback(
    (id: string) => {
      if (isVendedor || !podeEditarClientes) return;
      setTarefasCrm((prev) => prev.filter((t) => t.id !== id));
      excluirTarefaCrm(id).catch((err) =>
        console.error('Erro ao excluir tarefa CRM:', err)
      );
    },
    [isVendedor, podeEditarClientes]
  );

  const handleSalvarRegraRegua = useCallback((regra: CrmRegraAutomacao) => {
    const agora = new Date().toISOString();
    const registro: CrmRegraAutomacao = { ...regra, updatedAt: agora };
    setRegrasRegua((prev) => {
      const idx = prev.findIndex((r) => r.id === registro.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = registro;
        return copy;
      }
      return [...prev, registro];
    });
    salvarRegraReguaCrm(registro).catch((err) =>
      console.error('Erro ao salvar regra da régua:', err)
    );
  }, []);

  const handleExcluirRegraRegua = useCallback((id: string) => {
    setRegrasRegua((prev) => prev.filter((r) => r.id !== id));
    excluirRegraReguaCrm(id).catch((err) =>
      console.error('Erro ao excluir regra da régua:', err)
    );
    mostrarSnackbar('Regra de automação excluída.', 'info');
  }, [mostrarSnackbar]);

  const handleRegistrarDisparoRegua = useCallback(
    (disparo: CrmReguaDisparo) => {
      if (isVendedor || !podeEditarClientes) return;
      setDisparosRegua((prev) => [disparo, ...prev].slice(0, 200));
      salvarDisparoReguaCrm(disparo).catch((err) =>
        console.error('Erro ao salvar disparo da régua:', err)
      );
    },
    [isVendedor, podeEditarClientes]
  );

  // Ações Fase 2 & 3 (Agendamentos, Integração AtendeCon e Automação do Funil)
  const handleSalvarAgendamento = useCallback(
    (ag: CrmAgendamento) => {
      if (isVendedor || !podeEditarClientes) return;
      const agora = new Date().toISOString();
      const empId = canFilterCompany
        ? (empresaFiltroValido || ag.empresaId || usuarioLogado?.empresaId || 'emp_vertex')
        : (usuarioLogado?.empresaId || 'emp_vertex');
      const ehVendedor = usuarioLogado?.role === 'vendedor';
      const registro: CrmAgendamento = {
        ...ag,
        empresaId: empId,
        vendedorId: ehVendedor ? (vendedorIdEfetivo || ag.vendedorId) : ag.vendedorId,
        vendedorNome: ehVendedor ? (vendedorNomeEfetivo || ag.vendedorNome) : ag.vendedorNome,
        createdAt: ag.createdAt || agora,
        updatedAt: agora,
      };
      setAgendamentosCrm((prev) => {
        const idx = prev.findIndex((a) => a.id === registro.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = registro;
          return copy;
        }
        return [registro, ...prev];
      });
      salvarAgendamentoCrm(registro).catch((err) =>
        console.error('Erro ao salvar agendamento CRM:', err)
      );
    },
    [
      isVendedor,
      podeEditarClientes,
      canFilterCompany,
      empresaFiltroValido,
      usuarioLogado?.empresaId,
      usuarioLogado?.role,
      vendedorIdEfetivo,
      vendedorNomeEfetivo,
    ]
  );

  const handleExcluirAgendamento = useCallback(
    (id: string) => {
      if (isVendedor || !podeEditarClientes) return;
      setAgendamentosCrm((prev) => prev.filter((a) => a.id !== id));
      excluirAgendamentoCrm(id).catch((err) =>
        console.error('Erro ao excluir agendamento CRM:', err)
      );
    },
    [isVendedor, podeEditarClientes]
  );

  const handleSalvarIntegracaoAtendeCon = useCallback(
    (config: CrmIntegracaoAtendeCon) => {
      const registro: CrmIntegracaoAtendeCon = {
        ...config,
        empresaId: config.empresaId || empresaAtivaIdEfetiva,
        updatedAt: new Date().toISOString(),
      };
      setIntegracaoAtendeCon(registro);
      salvarIntegracaoAtendeCon(registro).catch((err) =>
        console.error('Erro ao salvar integração AtendeCon:', err)
      );
      mostrarSnackbar('Configuração WhatsApp / AtendeCon salva com sucesso!', 'success');
    },
    [empresaAtivaIdEfetiva, mostrarSnackbar]
  );

  const processarNovosItensFilaAutomacao = useCallback(
    async (novosItens: CrmAutomacaoFilaItem[]): Promise<{ enviados: number; enfileirados: number; erros: number }> => {
      if (empresaAtivaObj?.ativo === false) return { enviados: 0, enfileirados: 0, erros: 0 };
      if (novosItens.length === 0) return { enviados: 0, enfileirados: 0, erros: 0 };

      let enviados = 0;
      let enfileirados = 0;
      let erros = 0;

      for (const item of novosItens) {
        const empresaItemObj = empresas.find((e) => e.id === (item.empresaId || empresaAtivaIdEfetiva));
        if (empresaItemObj?.ativo === false) continue;

        const digitosFone = (item.telefone || '').replace(/\D/g, '');
        const podeAutoDisparar =
          item.modoEnvio === 'automatico' &&
          Boolean(integracaoAtendeCon?.ativo) &&
          estaDentroHorarioComercial(integracaoAtendeCon) &&
          digitosFone.length >= 10;

        if (podeAutoDisparar && integracaoAtendeCon) {
          const res = await dispararMensagemAtendeCon(integracaoAtendeCon, {
            telefone: item.telefone || '',
            mensagem: item.mensagem,
            clienteNome: item.clienteNome,
            metadata: {
              regraCodigo: item.regraCodigo,
              oportunidadeId: item.oportunidadeId,
              agendamentoId: item.agendamentoId,
              clienteId: item.clienteId,
              escopo: item.escopo,
            },
          });
          const agora = new Date().toISOString();
          const itemFinal: CrmAutomacaoFilaItem = {
            ...item,
            status: res.ok ? 'enviado' : 'erro',
            enviadoEm: res.ok ? agora : undefined,
            erroDetalhe: res.ok ? undefined : res.resposta,
          };

          setFilaAutomacaoCrm((prev) => {
            const idx = prev.findIndex(
              (f) =>
                f.id === itemFinal.id ||
                (itemFinal.chaveDeduplicacao && f.chaveDeduplicacao === itemFinal.chaveDeduplicacao)
            );
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = itemFinal;
              return copy;
            }
            return [itemFinal, ...prev].slice(0, 300);
          });
          salvarItemFilaAutomacaoCrm(itemFinal).catch((err) =>
            console.error('Erro ao salvar item fila automação:', err)
          );

          handleRegistrarDisparoRegua({
            id: `dsp_auto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            empresaId: item.empresaId,
            regraCodigo: item.regraCodigo,
            clienteId: item.clienteId,
            clienteNome: item.clienteNome,
            oportunidadeId: item.oportunidadeId,
            telefone: item.telefone,
            canal: integracaoAtendeCon.provedor === 'n8n' ? 'n8n_webhook' : 'whatsapp_web',
            provedor: integracaoAtendeCon.provedor,
            externalMessageId: res.externalMessageId,
            mensagem: item.mensagem,
            status: res.ok ? 'enviado' : 'erro',
            respostaWebhook: res.resposta,
            usuarioNome: usuarioLogado?.nome || 'Automação AtendeCon',
            disparadoEm: agora,
          });

          if (res.ok) {
            enviados += 1;
            if (item.clienteId) {
              handleAdicionarInteracao({
                id: `int_atendecon_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                empresaId: item.empresaId,
                clienteId: item.clienteId,
                oportunidadeId: item.oportunidadeId,
                usuarioId: usuarioLogado?.id,
                usuarioNome: usuarioLogado?.nome || 'Automação AtendeCon',
                tipo: 'whatsapp',
                direcao: 'saida',
                resumo: `Automação WhatsApp (${item.regraCodigo}) enviada via ${integracaoAtendeCon.provedor.toUpperCase()}`,
                detalhes: item.mensagem,
                ocorridoEm: agora,
              });
            }
          } else {
            erros += 1;
          }
        } else {
          const itemPendente: CrmAutomacaoFilaItem = {
            ...item,
            status: 'pendente',
          };
          setFilaAutomacaoCrm((prev) => {
            const dup = prev.some(
              (f) =>
                f.id === itemPendente.id ||
                (itemPendente.chaveDeduplicacao && f.chaveDeduplicacao === itemPendente.chaveDeduplicacao)
            );
            if (dup) return prev;
            return [itemPendente, ...prev].slice(0, 300);
          });
          salvarItemFilaAutomacaoCrm(itemPendente).catch((err) =>
            console.error('Erro ao salvar item pendente fila automação:', err)
          );
          enfileirados += 1;
        }
      }

      return { enviados, enfileirados, erros };
    },
    [
      empresaAtivaObj?.ativo,
      empresas,
      empresaAtivaIdEfetiva,
      integracaoAtendeCon,
      handleRegistrarDisparoRegua,
      handleAdicionarInteracao,
      usuarioLogado?.id,
      usuarioLogado?.nome,
    ]
  );

  const dispararAutomacaoEntradaEtapa = useCallback(
    async (op: CrmOportunidade, etapaAnteriorId?: string, clienteExtra?: Cliente) => {
      if (etapaAnteriorId && etapaAnteriorId === op.etapaId) return;
      if (op.status !== 'aberta') return;

      const empId = op.empresaId || empresaAtivaIdEfetiva;
      const empresaAlvoObj = empresas.find((e) => e.id === empId);
      if (empresaAtivaObj?.ativo === false || empresaAlvoObj?.ativo === false) return;
      const opAvaliada: CrmOportunidade = {
        ...op,
        empresaId: empId,
        etapaAlteradaEm: op.etapaAlteradaEm || new Date().toISOString(),
      };
      const listaClientes =
        clienteExtra && !clientes.some((c) => c.id === clienteExtra.id)
          ? [clienteExtra, ...clientes]
          : clientes;

      const novosItens = avaliarGatilhosFunilParaFila({
        empresaId: empId,
        regras: regrasRegua.filter((r) => r.gatilho === 'etapa_entrou'),
        oportunidades: [opAvaliada],
        etapas: etapasFunil,
        clientes: listaClientes,
        agendamentos: [],
        filaExistente: filaAutomacaoCrm,
        configAtendeCon: integracaoAtendeCon,
      });

      if (novosItens.length === 0) return;

      const { enviados, enfileirados, erros } = await processarNovosItensFilaAutomacao(novosItens);
      if (enviados > 0) {
        mostrarSnackbar(
          `${enviados} mensagem(ns) de automação disparada(s) automaticamente via WhatsApp!`,
          'success'
        );
      } else if (enfileirados > 0) {
        mostrarSnackbar(
          `${enfileirados} follow-up(s) aguardando aprovação em Tarefas & Follow-ups.`,
          'info'
        );
      } else if (erros > 0) {
        mostrarSnackbar(
          `Erro no envio automático de ${erros} mensagem(ns). Revise na fila em Tarefas & Follow-ups.`,
          'warning'
        );
      }
    },
    [
      empresaAtivaIdEfetiva,
      empresaAtivaObj?.ativo,
      empresas,
      clientes,
      regrasRegua,
      etapasFunil,
      filaAutomacaoCrm,
      integracaoAtendeCon,
      processarNovosItensFilaAutomacao,
      mostrarSnackbar,
    ]
  );

  const handleOportunidadeMudouEtapa = useCallback(
    (op: CrmOportunidade, etapaAnteriorId?: string) => {
      void dispararAutomacaoEntradaEtapa(op, etapaAnteriorId);
    },
    [dispararAutomacaoEntradaEtapa]
  );

  const handleRegistrarComparecimento = useCallback(
    (ag: CrmAgendamento) => {
      if (isVendedor || !podeEditarClientes) return;
      const agora = ag.realizadoEm || new Date().toISOString();
      if (ag.clienteId) {
        handleAdicionarInteracao({
          id: `int_cmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          empresaId: ag.empresaId || empresaAtivaIdEfetiva,
          clienteId: ag.clienteId,
          oportunidadeId: ag.oportunidadeId,
          usuarioId: usuarioLogado?.id,
          usuarioNome: usuarioLogado?.nome || ag.vendedorNome,
          tipo: 'reuniao',
          direcao: 'interno',
          resumo: `Compareceu ao atendimento: ${ag.titulo}`,
          detalhes: `${ag.modalidade === 'presencial' ? 'Presencial' : 'Online'}${ag.primeiroAtendimento ? ' · 1º Atendimento' : ''}${ag.localOuObs ? ` · ${ag.localOuObs}` : ''}`,
          modalidadeAtendimento: ag.modalidade,
          primeiroAtendimento: Boolean(ag.primeiroAtendimento),
          statusComparecimento: 'compareceu',
          ocorridoEm: agora,
        });
      }
      mostrarSnackbar(
        `Comparecimento registrado para ${ag.clienteNome || ag.titulo} na Timeline 360°!`,
        'success'
      );
    },
    [
      isVendedor,
      podeEditarClientes,
      handleAdicionarInteracao,
      empresaAtivaIdEfetiva,
      usuarioLogado?.id,
      usuarioLogado?.nome,
      mostrarSnackbar,
    ]
  );

  const handleRegistrarNaoComparecimento = useCallback(
    (ag: CrmAgendamento) => {
      if (isVendedor || !podeEditarClientes) return;
      const agora = new Date().toISOString();
      const empId = ag.empresaId || empresaAtivaIdEfetiva;
      if (ag.clienteId) {
        handleAdicionarInteracao({
          id: `int_nocmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          empresaId: empId,
          clienteId: ag.clienteId,
          oportunidadeId: ag.oportunidadeId,
          usuarioId: usuarioLogado?.id,
          usuarioNome: usuarioLogado?.nome || ag.vendedorNome,
          tipo: 'reuniao',
          direcao: 'interno',
          resumo: `Não compareceu ao atendimento: ${ag.titulo}`,
          detalhes: `${ag.modalidade === 'presencial' ? 'Presencial' : 'Online'}${ag.primeiroAtendimento ? ' · 1º Atendimento' : ''}${ag.localOuObs ? ` · ${ag.localOuObs}` : ''}`,
          modalidadeAtendimento: ag.modalidade,
          primeiroAtendimento: Boolean(ag.primeiroAtendimento),
          statusComparecimento: 'nao_compareceu',
          ocorridoEm: agora,
        });
      }

      const empresaAlvoObj = empresas.find((e) => e.id === empId);
      if (empresaAtivaObj?.ativo === false || empresaAlvoObj?.ativo === false) {
        mostrarSnackbar(
          `Não comparecimento registrado para ${ag.clienteNome || ag.titulo} na Timeline 360°.`,
          'warning'
        );
        return;
      }

      const agNoShow: CrmAgendamento = {
        ...ag,
        empresaId: empId,
        status: 'nao_compareceu',
        updatedAt: agora,
      };
      const novosItens = avaliarGatilhosFunilParaFila({
        empresaId: empId,
        regras: regrasRegua.filter((r) => r.gatilho === 'agendamento_nao_compareceu'),
        oportunidades: [],
        etapas: etapasFunil,
        clientes,
        agendamentos: [agNoShow],
        filaExistente: filaAutomacaoCrm,
        configAtendeCon: integracaoAtendeCon,
      });

      if (novosItens.length > 0) {
        void processarNovosItensFilaAutomacao(novosItens).then(({ enviados, enfileirados, erros }) => {
          if (enviados > 0) {
            mostrarSnackbar(
              `No-show registrado e mensagem de remarcação enviada automaticamente para ${ag.clienteNome || ag.titulo}!`,
              'success'
            );
          } else if (enfileirados > 0) {
            mostrarSnackbar(
              `No-show registrado! Follow-up de remarcação adicionado à fila em Tarefas & Follow-ups.`,
              'warning'
            );
          } else if (erros > 0) {
            mostrarSnackbar(
              `No-show registrado, mas houve falha no envio automático. Revise a fila em Tarefas & Follow-ups.`,
              'warning'
            );
          }
        });
      } else {
        mostrarSnackbar(
          `Não comparecimento registrado para ${ag.clienteNome || ag.titulo} na Timeline 360°.`,
          'warning'
        );
      }
    },
    [
      isVendedor,
      podeEditarClientes,
      empresaAtivaIdEfetiva,
      empresaAtivaObj?.ativo,
      empresas,
      handleAdicionarInteracao,
      usuarioLogado?.id,
      usuarioLogado?.nome,
      regrasRegua,
      etapasFunil,
      clientes,
      filaAutomacaoCrm,
      integracaoAtendeCon,
      processarNovosItensFilaAutomacao,
      mostrarSnackbar,
    ]
  );

  const handleAprovarEnviarFila = useCallback(
    async (item: CrmAutomacaoFilaItem) => {
      if (isVendedor || !podeEditarClientes) return;
      const empresaItemObj = empresas.find((e) => e.id === (item.empresaId || empresaAtivaIdEfetiva));
      if (empresaAtivaObj?.ativo === false || empresaItemObj?.ativo === false) {
        mostrarSnackbar('Disparo bloqueado: a empresa selecionada está desativada.', 'warning');
        return;
      }

      const agora = new Date().toISOString();
      const digitos = (item.telefone || '').replace(/\D/g, '');

      if (integracaoAtendeCon?.ativo) {
        if (digitos.length < 10) {
          mostrarSnackbar('Cliente sem telefone válido cadastrado para disparo via AtendeCon.', 'warning');
          return;
        }
        const res = await dispararMensagemAtendeCon(integracaoAtendeCon, {
          telefone: item.telefone || '',
          mensagem: item.mensagem,
          clienteNome: item.clienteNome,
          metadata: {
            regraCodigo: item.regraCodigo,
            oportunidadeId: item.oportunidadeId,
            agendamentoId: item.agendamentoId,
            clienteId: item.clienteId,
            aprovadoPor: usuarioLogado?.nome,
          },
        });

        const atualizado: CrmAutomacaoFilaItem = {
          ...item,
          status: res.ok ? 'enviado' : 'erro',
          enviadoEm: res.ok ? agora : undefined,
          erroDetalhe: res.ok ? undefined : res.resposta,
        };
        setFilaAutomacaoCrm((prev) => prev.map((f) => (f.id === atualizado.id ? atualizado : f)));
        salvarItemFilaAutomacaoCrm(atualizado).catch((err) =>
          console.error('Erro ao atualizar item da fila:', err)
        );

        handleRegistrarDisparoRegua({
          id: `dsp_fila_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          empresaId: item.empresaId,
          regraCodigo: item.regraCodigo,
          clienteId: item.clienteId,
          clienteNome: item.clienteNome,
          oportunidadeId: item.oportunidadeId,
          telefone: item.telefone,
          canal: integracaoAtendeCon.provedor === 'n8n' ? 'n8n_webhook' : 'whatsapp_web',
          provedor: integracaoAtendeCon.provedor,
          externalMessageId: res.externalMessageId,
          mensagem: item.mensagem,
          status: res.ok ? 'enviado' : 'erro',
          respostaWebhook: res.resposta,
          usuarioNome: usuarioLogado?.nome || 'Operador',
          disparadoEm: agora,
        });

        if (res.ok && item.clienteId) {
          handleAdicionarInteracao({
            id: `int_fila_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            empresaId: item.empresaId,
            clienteId: item.clienteId,
            oportunidadeId: item.oportunidadeId,
            usuarioId: usuarioLogado?.id,
            usuarioNome: usuarioLogado?.nome || 'Operador',
            tipo: 'whatsapp',
            direcao: 'saida',
            resumo: `Follow-up (${item.regraCodigo}) enviado via ${integracaoAtendeCon.provedor.toUpperCase()}`,
            detalhes: item.mensagem,
            ocorridoEm: agora,
          });
        }

        mostrarSnackbar(
          res.ok
            ? `Mensagem enviada via ${integracaoAtendeCon.provedor.toUpperCase()} para ${item.clienteNome || 'o cliente'}!`
            : `Erro no disparo: ${res.resposta}`,
          res.ok ? 'success' : 'error'
        );
        return;
      }

      // Fallback WhatsApp Web quando AtendeCon não estiver ativa
      if (digitos.length >= 10) {
        const fone = digitos.startsWith('55') ? digitos : `55${digitos}`;
        const url = `https://wa.me/${fone}?text=${encodeURIComponent(item.mensagem)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        navigator.clipboard?.writeText(item.mensagem);
      }

      const atualizado: CrmAutomacaoFilaItem = {
        ...item,
        status: 'enviado',
        enviadoEm: agora,
        erroDetalhe: undefined,
      };
      setFilaAutomacaoCrm((prev) => prev.map((f) => (f.id === atualizado.id ? atualizado : f)));
      salvarItemFilaAutomacaoCrm(atualizado).catch((err) =>
        console.error('Erro ao marcar item da fila como enviado:', err)
      );

      handleRegistrarDisparoRegua({
        id: `dsp_wa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        empresaId: item.empresaId,
        regraCodigo: item.regraCodigo,
        clienteId: item.clienteId,
        clienteNome: item.clienteNome,
        oportunidadeId: item.oportunidadeId,
        telefone: item.telefone,
        canal: 'whatsapp_web',
        provedor: 'whatsapp_link',
        mensagem: item.mensagem,
        status: 'enviado',
        respostaWebhook: digitos.length >= 10 ? 'Aberto no WhatsApp Web pelo operador' : 'Mensagem copiada (sem telefone)',
        usuarioNome: usuarioLogado?.nome || 'Operador',
        disparadoEm: agora,
      });

      if (item.clienteId) {
        handleAdicionarInteracao({
          id: `int_wa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          empresaId: item.empresaId,
          clienteId: item.clienteId,
          oportunidadeId: item.oportunidadeId,
          usuarioId: usuarioLogado?.id,
          usuarioNome: usuarioLogado?.nome || 'Operador',
          tipo: 'whatsapp',
          direcao: 'saida',
          resumo: `Follow-up (${item.regraCodigo}) enviado via WhatsApp`,
          detalhes: item.mensagem,
          ocorridoEm: agora,
        });
      }

      mostrarSnackbar(
        digitos.length >= 10
          ? `WhatsApp aberto e envio registrado para ${item.clienteNome || 'o cliente'}!`
          : 'Cliente sem telefone — mensagem copiada e marcada como enviada.',
        digitos.length >= 10 ? 'success' : 'info'
      );
    },
    [
      isVendedor,
      podeEditarClientes,
      empresaAtivaIdEfetiva,
      empresaAtivaObj?.ativo,
      empresas,
      integracaoAtendeCon,
      handleRegistrarDisparoRegua,
      handleAdicionarInteracao,
      mostrarSnackbar,
      usuarioLogado?.id,
      usuarioLogado?.nome,
    ]
  );

  const handleDescartarItemFila = useCallback(
    (id: string) => {
      if (isVendedor || !podeEditarClientes) return;
      setFilaAutomacaoCrm((prev) => prev.filter((f) => f.id !== id));
      excluirItemFilaAutomacaoCrm(id).catch((err) =>
        console.error('Erro ao descartar item da fila de automação:', err)
      );
    },
    [isVendedor, podeEditarClientes]
  );

  // Ações de Vendas
  const handleAdicionarVenda = (novaVenda: LancamentoVenda) => {
    if (!podeEditarVendas) return;
    // Injeta a empresa: super_master e financeiro_master usam a do filtro ou a selecionada no modal; masters de empresa usam a sua empresa
    const empId = canFilterCompany
      ? (empresaFiltroValido || novaVenda.empresaId || usuarioLogado?.empresaId || 'emp_vertex')
      : (usuarioLogado?.empresaId || 'emp_vertex');
    const ehVendedor = usuarioLogado?.role === 'vendedor';
    const vendaComEmpresa: LancamentoVenda = {
      ...novaVenda,
      empresaId: empId,
      vendedorId: ehVendedor ? (vendedorIdEfetivo || novaVenda.vendedorId) : novaVenda.vendedorId,
      vendedorNome: ehVendedor ? (vendedorNomeEfetivo || novaVenda.vendedorNome) : novaVenda.vendedorNome,
    };
    const empresaFilhaObj = empresas.find((e) => e.id === empId);
    let vendaAjustada: LancamentoVenda = vendaComEmpresa;
    let regraFilhaVigente = null as ReturnType<typeof encontrarRegraVigenteVenda>;
    if (empresaFilhaObj?.empresaMaeId && !vendaAjustada.isVendaEspelho) {
      regraFilhaVigente = encontrarRegraVigenteVenda(
        vendaAjustada,
        regras,
        regrasFilha,
        empresas
      );
      if (regraFilhaVigente?.origem === 'filha') {
        const recalculada = aplicarRecalculoVenda(
          vendaAjustada,
          '',
          'cota',
          regras,
          regrasFilha,
          empresas
        );
        if (recalculada) {
          vendaAjustada = recalculada;
        }
      }
    }

    setVendas((prev) => [...prev, vendaAjustada]);
    salvarVendaSupabase(vendaAjustada).catch((err) => console.error('Erro Supabase Vendas:', err));

    // Se a venda veio da conversão de uma oportunidade do Pipeline CRM, marca como Ganha + loga timeline
    if (vendaAjustada.oportunidadeId) {
      const opOrigem = oportunidadesCrm.find((o) => o.id === vendaAjustada.oportunidadeId);
      if (opOrigem) {
        const etapaGanho = etapasFunil.find(
          (e) => e.empresaId === (opOrigem.empresaId || empId) && e.tipo === 'ganho'
        ) || etapasFunil.find((e) => e.tipo === 'ganho');

        handleSalvarOportunidade({
          ...opOrigem,
          etapaId: etapaGanho?.id || opOrigem.etapaId,
          status: 'ganha',
          probabilidade: 100,
          vendaGeradaId: vendaAjustada.id,
        });

        if (vendaAjustada.clienteId) {
          handleAdicionarInteracao({
            id: `int_conv_${Date.now()}`,
            empresaId: empId,
            clienteId: vendaAjustada.clienteId,
            oportunidadeId: opOrigem.id,
            vendaId: vendaAjustada.id,
            usuarioId: usuarioLogado?.id,
            usuarioNome: usuarioLogado?.nome,
            tipo: 'sistema',
            direcao: 'interno',
            resumo: `Oportunidade "${opOrigem.titulo}" convertida em venda`,
            detalhes: vendaAjustada.pac ? `PAC ${vendaAjustada.pac} · ${vendaAjustada.segmento}` : vendaAjustada.segmento,
            ocorridoEm: new Date().toISOString(),
          });
        }
      }
    }

    // ===== Lógica de geração de venda espelho para a empresa mãe =====
    if (empresaFilhaObj?.empresaMaeId && !vendaAjustada.isVendaEspelho) {
      const maeId = empresaFilhaObj.empresaMaeId;

      // Encontrar a regra mestre correspondente (da empresa mãe) considerando administradora e empresa
      const regraMae = encontrarRegraMasterParaVenda(vendaAjustada, regras, maeId);

      // Encontrar a regra filha correspondente
      const regraFilhaCorrespondente = regrasFilha.find(rf =>
        rf.empresaFilhaId === empId &&
        rf.regraMasterId === regraMae?.id
      );

      if (regraMae && regraFilhaCorrespondente) {
        const qtd = vendaAjustada.qtdParcelas;
        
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

        // Obter grade completa de parcelas da filha (usa estritamente regraFilhaCorrespondente)
        let gradeFilha = regraFilhaCorrespondente.percentuaisParcelas;
        if (!gradeFilha || gradeFilha.length !== qtd) {
          if ((regraFilhaCorrespondente.tipoTabela || regraMae.tipoTabela) === 'Adesão') {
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
          const projecaoEspelho = { ...vendaAjustada.projecaoMensal };
          const difAdesao = gradeDiferencial[0] || 0;
          const difMensal = Number(gradeDiferencial.slice(1).reduce((a, b) => a + b, 0).toFixed(2));

          const { totalVendas: tvEsp, totalComissoes: tcEsp, projecaoAtualizada: projEsp } =
            calcularTotaisLinha(
              projecaoEspelho,
              percDifTotal,
              vendaAjustada.qtdParcelas,
              regraMae.tipoTabela || 'Linear',
              difAdesao,
              difMensal,
              gradeDiferencial,
              vendaAjustada.valorParcela
            );

          // A empresa mãe deve ver apenas as parcelas geradas pelas diferenças de tabelas (onde comissão > 0)
          Object.keys(projEsp).forEach(mes => {
            if (projEsp[mes].comissaoGerada === 0) {
              projEsp[mes].valorVenda = 0;
              projEsp[mes].valorParcela = 0;
            }
          });

          const vendaEspelho: LancamentoVenda = {
            ...vendaAjustada,
            id: `esp_${vendaAjustada.id}_${Date.now()}`,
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
            vendaOrigemId: vendaAjustada.id,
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
          if (percDifContempl > 0 && vendaAjustada.contemplado && vendaAjustada.comissaoContemplacao != null) {
            const comissaoContemplEspelho = (vendaAjustada.comissaoContemplacao / regraFilhaCorrespondente.percentualComissaoContemplacao) * percDifContempl;
            console.log('[ESPELHO] Diferencial de contemplação:', comissaoContemplEspelho);
          }
        }
      }
    }
  };

  const handleAtualizarVenda = (vendaAtualizada: LancamentoVenda) => {
    if (isVendedor || (!podeEditarVendas && !podeEditarFinanceiro)) return;
    const vendaAnterior = vendas.find((v) => v.id === vendaAtualizada.id);
    if (
      vendaAnterior &&
      vendaAtualizada.clienteId &&
      vendaAtualizada.statusPosVenda &&
      vendaAnterior.statusPosVenda !== vendaAtualizada.statusPosVenda
    ) {
      handleAdicionarInteracao({
        id: `int_pv_${Date.now()}`,
        empresaId: vendaAtualizada.empresaId || usuarioLogado?.empresaId || 'emp_vertex',
        clienteId: vendaAtualizada.clienteId,
        vendaId: vendaAtualizada.id,
        usuarioId: usuarioLogado?.id,
        usuarioNome: usuarioLogado?.nome,
        tipo: 'status_pos_venda',
        direcao: 'interno',
        resumo: `Pós-venda alterado para "${vendaAtualizada.statusPosVenda}"`,
        detalhes: vendaAtualizada.pac ? `Contrato PAC ${vendaAtualizada.pac}` : undefined,
        ocorridoEm: new Date().toISOString(),
      });

      if (
        vendaAtualizada.statusPosVenda === 'Vai Atrasar' ||
        vendaAtualizada.statusPosVenda === 'Vai Cancelar'
      ) {
        const hoje = new Date();
        const hojeISO = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
        const mesYM = hojeISO.slice(0, 7);
        const ehCancelar = vendaAtualizada.statusPosVenda === 'Vai Cancelar';
        handleSalvarTarefa({
          id: `tsk_pv_${Date.now()}`,
          empresaId: vendaAtualizada.empresaId || usuarioLogado?.empresaId || 'emp_vertex',
          clienteId: vendaAtualizada.clienteId,
          clienteNome: vendaAtualizada.cliente,
          vendaId: vendaAtualizada.id,
          responsavelId: vendaAtualizada.vendedorId || usuarioLogado?.vendedorId || usuarioLogado?.id,
          responsavelNome: vendaAtualizada.vendedorNome || usuarioLogado?.nome,
          tipo: 'pos_venda',
          titulo: ehCancelar
            ? `Retenção urgente: ${vendaAtualizada.cliente} (Vai Cancelar)`
            : `Acompanhar risco: ${vendaAtualizada.cliente} (Vai Atrasar)`,
          descricao: `Gerada automaticamente ao atualizar pós-venda do contrato ${vendaAtualizada.pac ? `PAC ${vendaAtualizada.pac}` : vendaAtualizada.segmento}.`,
          prioridade: ehCancelar ? 'urgente' : 'alta',
          status: 'pendente',
          dataVencimento: hojeISO,
          origemRegra: ehCancelar ? 'alerta_vai_cancelar' : 'alerta_vai_atrasar',
          chaveDeduplicacao: `posvenda_${vendaAtualizada.id}_${vendaAtualizada.statusPosVenda}_${mesYM}`,
        });
      }
    }

    setVendas((prev) => {
      // 1. Atualiza a venda principal
      let nextVendas = prev.map((v) => (v.id === vendaAtualizada.id ? vendaAtualizada : v));
      
      // 2. Atualiza as vendas espelho
      nextVendas = nextVendas.map((v) => {
        if (v.vendaOrigemId !== vendaAtualizada.id || !v.isVendaEspelho) return v;

        const espelhoAtualizadoBase: LancamentoVenda = {
          ...v,
          cliente: vendaAtualizada.cliente,
          pac: vendaAtualizada.pac,
          segmento: vendaAtualizada.segmento,
          tabela: vendaAtualizada.tabela,
          qtdParcelas: vendaAtualizada.qtdParcelas,
          administradoraId: vendaAtualizada.administradoraId,
          administradoraNome: vendaAtualizada.administradoraNome,
          valorVenda: vendaAtualizada.valorVenda,
          valorParcela: vendaAtualizada.valorParcela,
          dataVenda: vendaAtualizada.dataVenda,
          statusCliente: vendaAtualizada.statusCliente,
          statusPosVenda: vendaAtualizada.statusPosVenda,
        };
        const regraEspelho = encontrarRegraVigenteVenda(
          espelhoAtualizadoBase,
          regras,
          regrasFilha,
          empresas
        );
        const tipoTabelaEsp =
          regraEspelho?.origem === 'espelho' ? regraEspelho.tipoTabela : (v.tipoTabela || 'Linear');
        const percComissaoEsp =
          regraEspelho?.origem === 'espelho' ? regraEspelho.percentualComissao : v.percentualComissao;
        const percAdesaoEsp =
          regraEspelho?.origem === 'espelho' ? regraEspelho.percentualAdesao : v.percentualAdesao;
        const percMensalEsp =
          regraEspelho?.origem === 'espelho' ? regraEspelho.percentualMensal : v.percentualMensal;
        const percParcelasEsp =
          regraEspelho?.origem === 'espelho' ? regraEspelho.percentuaisParcelas : v.percentuaisParcelas;

        const projecaoEspelho: Record<string, any> = {};
        Object.keys(vendaAtualizada.projecaoMensal).forEach((mes) => {
          const celVenda = vendaAtualizada.projecaoMensal[mes];
          const celEspAnterior = v.projecaoMensal?.[mes];
          projecaoEspelho[mes] = {
            ...celVenda,
            // Preserva dados financeiros de recebimento/repasse do espelho (independentes da filha)
            recebida: celEspAnterior?.recebida ?? false,
            dataRecebimento: celEspAnterior?.dataRecebimento,
            dataPrevisaoRecebimento: celEspAnterior?.dataPrevisaoRecebimento ?? celVenda.dataPrevisaoRecebimento,
            dataPagamentoCliente: celEspAnterior?.dataPagamentoCliente,
            numeroRelatorioRecebimento: celEspAnterior?.numeroRelatorioRecebimento,
            dataRelatorioRecebimento: celEspAnterior?.dataRelatorioRecebimento,
            notaFiscalRecebimento: celEspAnterior?.notaFiscalRecebimento,
            repasseEmpresaPago: celEspAnterior?.repasseEmpresaPago,
            dataRepasseEmpresa: celEspAnterior?.dataRepasseEmpresa,
            comprovanteRepasseEmpresa: celEspAnterior?.comprovanteRepasseEmpresa,
            observacaoRepasseEmpresa: celEspAnterior?.observacaoRepasseEmpresa,
            // Preserva comissão manual do espelho (caso tenha sido recalculado parcialmente)
            comissaoGerada: celEspAnterior?.comissaoManual ? celEspAnterior.comissaoGerada : celVenda.comissaoGerada,
            comissaoManual: celEspAnterior?.comissaoManual ? true : false,
          };
        });
        const { totalVendas: tvEsp, totalComissoes: tcEsp, projecaoAtualizada: projEsp } =
          calcularTotaisLinha(
            projecaoEspelho,
            percComissaoEsp,
            vendaAtualizada.qtdParcelas,
            tipoTabelaEsp,
            percAdesaoEsp,
            percMensalEsp,
            percParcelasEsp,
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
          ...espelhoAtualizadoBase,
          tipoTabela: tipoTabelaEsp,
          percentualComissao: percComissaoEsp,
          percentualAdesao: percAdesaoEsp,
          percentualMensal: percMensalEsp,
          percentuaisParcelas: percParcelasEsp,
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
    if (!podeEditarVendas) return;
    // Determinar o ID real (caso a exclusão parta de uma visualização de espelho)
    const vendaAlvo = vendas.find((v) => v.id === vendaId);
    const idReal = vendaAlvo?.isVendaEspelho && vendaAlvo.vendaOrigemId ? vendaAlvo.vendaOrigemId : vendaId;

    // Excluir a venda original e todas as suas vendas espelho vinculadas do estado
    setVendas((prev) => prev.filter((v) => v.id !== idReal && v.vendaOrigemId !== idReal));
    
    excluirVendaSupabase(idReal).catch((err) => console.error('Erro Supabase Excluir Vendas:', err));
    excluirVendasEspelhoSupabase(idReal).catch((err) => console.warn('Erro ao excluir espelhos:', err));
  };

  const vendasRef = useRef(vendas);
  useEffect(() => {
    vendasRef.current = vendas;
  }, [vendas]);

  // Alterar status de comissão em lote (agrupando por vendaId e persistindo fora do updater)
  const handleAlterarStatusComissaoLote = (
    itens: Array<{ vendaId: string; mesChave: string }>,
    novoStatus: StatusComissao
  ) => {
    if (isVendedor || !podeGerenciarComissoesVendedores || itens.length === 0) return;
    const vendaPertenceAoEscopo = (venda: LancamentoVenda) => {
      if (venda.isVendaEspelho) return false;
      const empVenda = venda.empresaId || 'emp_vertex';
      if (isSuperMaster) {
        return empresaFiltroValido ? empVenda === empresaFiltroValido : true;
      }
      if (isFinanceiroMaster) {
        return empresaAtivaId ? empVenda === empresaAtivaId : empresasEscopoFinanceiroMaster.has(empVenda);
      }
      return empVenda === (empresaAtivaIdEfetiva || 'emp_vertex');
    };

    const mapaPorVenda = new Map<string, Set<string>>();
    itens.forEach(({ vendaId, mesChave }) => {
      if (!vendaId || !mesChave) return;
      const set = mapaPorVenda.get(vendaId) ?? new Set<string>();
      set.add(mesChave);
      mapaPorVenda.set(vendaId, set);
    });
    if (mapaPorVenda.size === 0) return;

    const aplicarAlteracoes = (lista: LancamentoVenda[]) => {
      const modificadas: LancamentoVenda[] = [];
      let houveMudanca = false;
      const proximaLista = lista.map((v) => {
        const meses = mapaPorVenda.get(v.id);
        if (!meses || !vendaPertenceAoEscopo(v)) return v;
        let novaProjecao: LancamentoVenda['projecaoMensal'] | null = null;
        meses.forEach((mesChave) => {
          const celulaAtual = v.projecaoMensal[mesChave];
          if (!celulaAtual || celulaAtual.statusComissao === novoStatus) return;
          if (!novaProjecao) {
            novaProjecao = { ...v.projecaoMensal };
          }
          novaProjecao[mesChave] = { ...celulaAtual, statusComissao: novoStatus };
        });
        if (!novaProjecao) return v;
        houveMudanca = true;
        const vendaAtualizada = { ...v, projecaoMensal: novaProjecao };
        modificadas.push(vendaAtualizada);
        return vendaAtualizada;
      });
      return { proximaLista, modificadas, houveMudanca };
    };

    const { proximaLista, modificadas, houveMudanca } = aplicarAlteracoes(vendasRef.current);
    if (!houveMudanca) return;
    vendasRef.current = proximaLista;
    setVendas((prev) => {
      const res = aplicarAlteracoes(prev);
      return res.houveMudanca ? res.proximaLista : prev;
    });

    modificadas.forEach((vendaAtualizada) => {
      salvarVendaSupabase(vendaAtualizada).catch((err) =>
        console.error('Erro Supabase StatusComissao:', err)
      );
    });
  };

  // Alterar status de comissão de uma parcela específica (independente do status da venda)
  const handleAlterarStatusComissao = (vendaId: string, mesChave: string, novoStatus: StatusComissao) => {
    handleAlterarStatusComissaoLote([{ vendaId, mesChave }], novoStatus);
  };

  // Ações de Vendedores
  const handleAdicionarVendedor = (novoVendedor: Vendedor) => {
    if (isVendedor || !podeGerenciarComissoesVendedores) return;
    const empIdPadrao = empresaFiltroValido || empresaAtivaIdEfetiva || usuarioLogado?.empresaId || 'emp_vertex';
    let empId = empIdPadrao;
    if (isSuperMaster) {
      empId = novoVendedor.empresaId || empIdPadrao;
    } else if (isMasterComFilhas) {
      empId =
        novoVendedor.empresaId && idsEmpresasPermitidasSeletor.has(novoVendedor.empresaId)
          ? novoVendedor.empresaId
          : empIdPadrao;
    } else {
      empId = usuarioLogado?.empresaId || empresaAtivaIdEfetiva || 'emp_vertex';
    }
    const vendedorComEmpresa = { ...novoVendedor, empresaId: empId };
    setVendedores((prev) => {
      const index = prev.findIndex((v) => v.id === vendedorComEmpresa.id);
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
    mostrarSnackbar('Backup JSON exportado com sucesso.', 'success');
  };

  if (usuarioLogado === null) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Login
          onLoginSuccess={(u) => {
            setEmpresaFiltroMaster('');
            setUsuarioLogado(u);
            if (u.role === 'super_master') {
              setAbaAtiva('configuracoes');
              setSubAbaAtiva('empresas');
            } else {
              setAbaAtiva(getDefaultView(u.role));
            }
          }}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        />
      </ThemeProvider>
    );
  }

  if (
    usuarioLogado &&
    !isSuperMaster &&
    ((empresaUsuario && empresaUsuario.ativo === false) || (empresaMaeUsuario && empresaMaeUsuario.ativo === false))
  ) {
    const empresaSuspensaExibir =
      empresaUsuario && empresaUsuario.ativo === false ? empresaUsuario : (empresaMaeUsuario as Empresa);
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <TenantSuspensoScreen
          empresa={empresaSuspensaExibir}
          onLogout={() => {
            setUsuarioLogado(null);
            setEmpresaFiltroMaster('');
            localStorage.removeItem('apex_usuario_sessao');
            window.location.hash = '';
          }}
        />
      </ThemeProvider>
    );
  }

  const navConfigAtual = getNavItem(abaAtiva);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />

      <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
        <AppSidebar
          activeView={abaAtiva}
          onSelectView={(view) => navegarPara(view)}
          collapsed={sidebarContraida}
          onToggleCollapse={() => setSidebarContraida((prev) => !prev)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          permissions={navPermissions}
          empresaNome={empresaAtual?.nome || (isSuperMaster ? 'Plataforma SaaS' : undefined)}
          badgeMeuDiaCount={badgeMeuDia.totalUrgentes}
          badgeMeuDiaAtrasadas={badgeMeuDia.temAtrasadas}
        />

        {/* Área de Conteúdo Principal */}
        <Box
          sx={{
            flexGrow: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            pb: abaAtiva === 'conciliacao_pdf' ? 0 : 6,
          }}
        >
          <AppHeader
            activeView={abaAtiva}
            usuarioLogado={usuarioLogado}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((prev) => !prev)}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
            canFilterCompany={canFilterCompany}
            empresas={empresasParaSeletor}
            empresaAtual={empresaAtual}
            empresaFiltroMaster={isSuperMaster || isFinanceiroMaster ? empresaAtivaId : empresaAtivaIdEfetiva}
            onChangeEmpresaFiltro={(id) => {
              setEmpresaFiltroMaster(id);
              setCliente360Id(null);
              if (isSuperMaster) {
                if (!id) {
                  setSubAbaAtiva('empresas');
                  setAbaAtiva('configuracoes');
                  const targetHash = buildHashRoute('configuracoes');
                  if (window.location.hash !== targetHash) {
                    window.history.pushState(null, '', targetHash);
                  }
                } else if (abaAtiva === 'configuracoes' && subAbaAtiva === 'empresas') {
                  setAbaAtiva('dashboard');
                  const targetHash = buildHashRoute('dashboard');
                  if (window.location.hash !== targetHash) {
                    window.history.pushState(null, '', targetHash);
                  }
                }
              }
            }}
            statusSincronizacao={statusSincronizacao}
            podeEditarVendas={podeEditarVendas}
            podeEditarClientes={podeEditarClientes}
            podeUsarMcp={podeUsarMcp}
            onNovaVenda={() => {
              if (!podeEditarVendas) return;
              setClientePreSelecionadoVenda(null);
              setDadosPrePreenchidosVenda(null);
              setModalNovaVendaGlobal(true);
            }}
            onNovoCliente={() => {
              if (!podeEditarClientes) return;
              navegarPara('clientes');
              setAbrirModalNovoClienteSignal((s) => s + 1);
            }}
            onNovaOportunidade={() => {
              if (isVendedor || !podeEditarClientes) return;
              setClienteNovaOpId(null);
              navegarPara('pipeline');
              setAbrirNovaOpSignal((s) => s + 1);
            }}
            onNovaTarefa={() => {
              if (isVendedor || !podeEditarClientes) return;
              setClienteNovaTarefaId(null);
              setAbaInicialMeuDia('agenda');
              navegarPara('meu_dia');
              setAbrirNovaTarefaSignal((s) => s + 1);
            }}
            onOpenConectarIA={() => {
              if (podeUsarMcp) setModalConectarIA(true);
            }}
            onLogout={() => {
              setUsuarioLogado(null);
              setEmpresaFiltroMaster('');
              localStorage.removeItem('apex_usuario_sessao');
              window.location.hash = '';
            }}
          />

          {/* Barra de Seleção de Período (apenas nas telas temporais) */}
          {navConfigAtual.showPeriodBar && (
            <SeletorPeriodoBarra
              dataInicio={dataInicio}
              dataFim={dataFim}
              onChangePeriodo={handleAlterarPeriodoBarra}
            />
          )}

          {/* Container de Views protegido por ErrorBoundary */}
          <Container
            maxWidth={false}
            disableGutters={abaAtiva === 'conciliacao_pdf'}
            sx={{
              mt: abaAtiva === 'conciliacao_pdf' ? 0 : 3,
              px: abaAtiva === 'conciliacao_pdf' ? 0 : { xs: 2, md: 4 },
            }}
          >
            <ErrorBoundary key={abaAtiva}>
              {abaAtiva === 'dashboard' && isViewAllowed('dashboard', navPermissions) && (() => {
                const subAbaDashboardEfetiva =
                  dashboardSubAba === 'vendedores' && !podeVerDashboardVendedores
                    ? 'executivo'
                    : dashboardSubAba;
                return (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
                      <Tabs
                        value={subAbaDashboardEfetiva}
                        onChange={(_, val) => setDashboardSubAba(val)}
                        variant="scrollable"
                        scrollButtons="auto"
                      >
                        <Tab value="executivo" label="Visão Executiva" />
                        <Tab value="comercial" label="Dashboard Comercial" />
                        {podeVerDashboardVendedores && (
                          <Tab value="vendedores" label="Desempenho de Vendedores" />
                        )}
                      </Tabs>
                    </Box>

                    {subAbaDashboardEfetiva === 'executivo' && (
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <KPISection
                          vendas={vendasFiltradas}
                          dataInicio={dataInicio}
                          dataFim={dataFim}
                          podeVerFinanceiro={podeVerFinanceiro}
                          onVerRecebimentos={podeVerRecebimentos ? () => navegarPara('relatorio') : undefined}
                          onVerClientes={() => navegarPara('clientes')}
                        />
                        <AnalyticsCharts
                          vendas={vendasFiltradas}
                          dataInicio={dataInicio}
                          dataFim={dataFim}
                          podeVerFinanceiro={podeVerFinanceiro}
                        />
                      </Box>
                    )}

                    {subAbaDashboardEfetiva === 'comercial' && (
                      <DashboardComercial
                        vendas={vendasFiltradas}
                        clientes={clientesFiltrados}
                        oportunidades={oportunidadesFiltradas}
                        interacoes={interacoesFiltradas}
                        tarefas={tarefasFiltradas}
                        agendamentos={agendamentosFiltrados}
                        etapas={etapasFunilFiltradas}
                        dataInicio={dataInicio}
                        dataFim={dataFim}
                        onChangePeriodo={handleAlterarPeriodoBarra}
                        onNavegarPara={navegarPara}
                        mostrarAtalhosOperacionais={false}
                        onAbrirCliente360={(cid) => {
                          if (podeAcessarCliente360) setCliente360Id(cid);
                        }}
                      />
                    )}

                    {subAbaDashboardEfetiva === 'vendedores' && podeVerDashboardVendedores && (
                      <DashboardVendedores
                        vendas={vendasFiltradas}
                        vendedores={vendedoresFiltrados}
                        dataInicio={dataInicio}
                        dataFim={dataFim}
                        podeVerFinanceiro={podeVerComissoesVendedores}
                        regrasMasterBase={regras}
                        regrasFilha={regrasFilha}
                        empresas={empresas}
                      />
                    )}
                  </Box>
                );
              })()}

              {abaAtiva === 'meu_dia' && isViewAllowed('meu_dia', navPermissions) && (
                <CrmMeuDia
                  tarefas={tarefasFiltradas}
                  regrasRegua={regrasReguaFiltradas}
                  disparosRegua={disparosReguaFiltrados}
                  vendas={vendasFiltradas}
                  clientes={clientesFiltrados}
                  oportunidades={oportunidadesFiltradas}
                  vendedores={vendedoresFiltrados}
                  empresaAtivaId={empresaAtivaIdEfetiva}
                  usuarioLogado={usuarioLogado}
                  podeConfigurarRegua={false}
                  modoSomenteLeitura={isVendedor}
                  vendedorIdEfetivo={vendedorIdEfetivo}
                  usandoArmazenamentoLocal={reguaModoLocal}
                  abaInicial={abaInicialMeuDia}
                  abrirModalNovaSignal={abrirNovaTarefaSignal}
                  clienteInicialModalId={clienteNovaTarefaId}
                  agendamentos={agendamentosFiltrados}
                  onSalvarAgendamento={handleSalvarAgendamento}
                  onExcluirAgendamento={handleExcluirAgendamento}
                  onRegistrarComparecimento={handleRegistrarComparecimento}
                  onRegistrarNaoComparecimento={handleRegistrarNaoComparecimento}
                  filaAutomacao={filaAutomacaoFiltrada}
                  integracaoAtendeCon={integracaoAtendeCon}
                  onAprovarEnviarFila={handleAprovarEnviarFila}
                  onDescartarItemFila={handleDescartarItemFila}
                  onSalvarTarefa={handleSalvarTarefa}
                  onConcluirTarefa={handleConcluirTarefa}
                  onExcluirTarefa={handleExcluirTarefa}
                  onSalvarRegraRegua={handleSalvarRegraRegua}
                  onRegistrarDisparoRegua={handleRegistrarDisparoRegua}
                  onAdicionarInteracao={handleAdicionarInteracao}
                  onAbrirCliente360={abrirCliente360PorIdOuNome}
                  onFeedback={mostrarSnackbar}
                />
              )}

              {abaAtiva === 'pipeline' && isViewAllowed('pipeline', navPermissions) && (
                <CrmPipeline
                  etapas={etapasFunilFiltradas}
                  oportunidades={oportunidadesFiltradas}
                  clientes={clientesFiltrados}
                  vendedores={vendedoresFiltrados}
                  regras={regrasParaExibicao}
                  administradoras={administradorasFiltradas}
                  empresaAtivaId={empresaAtivaIdEfetiva}
                  usuarioLogado={usuarioLogado}
                  vendedorIdEfetivo={vendedorIdEfetivo}
                  podeVerFinanceiro={false}
                  podeEditarVendas={podeEditarVendas}
                  modoSomenteLeitura={isVendedor}
                  usandoArmazenamentoLocal={crmModoLocal}
                  abrirModalNovaSignal={abrirNovaOpSignal}
                  clienteInicialModalId={clienteNovaOpId}
                  onSalvarOportunidade={handleSalvarOportunidade}
                  onOportunidadeMudouEtapa={handleOportunidadeMudouEtapa}
                  onExcluirOportunidade={handleExcluirOportunidade}
                  onAdicionarCliente={
                    podeEditarClientes
                      ? (cli) => {
                          handleAdicionarCliente(cli);
                          mostrarSnackbar(`Cliente "${cli.nome}" cadastrado!`, 'success');
                        }
                      : undefined
                  }
                  onAbrirCliente360={(cliId) => setCliente360Id(cliId)}
                  onConverterEmVenda={(dados) => {
                    if (!podeEditarVendas) return;
                    setDadosPrePreenchidosVenda(dados);
                    setClientePreSelecionadoVenda(dados.clienteId || null);
                    setModalNovaVendaGlobal(true);
                  }}
                  onFeedback={mostrarSnackbar}
                />
              )}

              {abaAtiva === 'clientes' && isViewAllowed('clientes', navPermissions) && (
                <ClientesCadastro
                  clientes={clientesFiltrados}
                  vendas={vendasFiltradas}
                  vendedores={vendedoresFiltrados}
                  empresas={empresas}
                  onAdicionar={handleAdicionarCliente}
                  onAtualizar={handleAtualizarCliente}
                  onExcluir={handleExcluirCliente}
                  onAtualizarVenda={handleAtualizarVenda}
                  onAbrirCliente360={(cli) => setCliente360Id(cli.id)}
                  onNovaVendaParaCliente={
                    podeEditarVendas
                      ? (cli) => {
                          setClientePreSelecionadoVenda(cli.id);
                          setModalNovaVendaGlobal(true);
                        }
                      : undefined
                  }
                  onCriarOportunidadeRapida={undefined}
                  onFeedback={mostrarSnackbar}
                  abrirModalNovoSignal={podeEditarClientes ? abrirModalNovoClienteSignal : 0}
                  isSuperMaster={isSuperMaster}
                  isVendedor={isVendedor}
                  vendedorIdEfetivo={vendedorIdEfetivo}
                  empresaAtiva={empresaAtivaIdEfetiva}
                  podeVerFinanceiro={podeVerFinanceiro}
                  modoSomenteLeitura={!podeEditarClientes}
                  podeEditarVendas={podeEditarVendas}
                  podeExcluir={podeEditarClientes}
                />
              )}

              {abaAtiva === 'vendas' && isViewAllowed('vendas', navPermissions) && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <SimuladorVendas
                    vendas={vendasFiltradas}
                    regras={regrasParaExibicao}
                    vendedores={vendedoresFiltrados}
                    clientes={clientesFiltrados}
                    onAdicionarVenda={handleAdicionarVenda}
                    onAtualizarVenda={handleAtualizarVenda}
                    onExcluirVenda={handleExcluirVenda}
                    onAdicionarCliente={
                      podeEditarClientes
                        ? (novoCliente) => {
                            handleAdicionarCliente(novoCliente);
                            mostrarSnackbar(`Cliente "${novoCliente.nome}" cadastrado!`, 'success');
                          }
                        : undefined
                    }
                    empresas={empresas}
                    canFilterCompany={canFilterCompany}
                    empresaAtivaId={empresaAtivaId}
                    permissoes={{
                      visualizar: true,
                      editarVendas: podeEditarVendas,
                      cadastrarVendedores: false,
                      cadastrarRegras: false,
                      receberParcelas: podeReceberParcelas,
                      editarParcelas: podeEditarFinanceiro,
                    }}
                    dataInicio={dataInicio}
                    dataFim={dataFim}
                    ciclos={ciclos}
                    administradoras={administradorasFiltradas}
                    isMaster={podeEditarVendas}
                    podeVerFinanceiro={podeVerFinanceiro}
                    modoVendas={isVendedor}
                    modoSomenteLeitura={!podeEditarVendas}
                    podeImportarPdf={false}
                    vendedorIdTravado={isVendedor ? vendedorIdEfetivo : undefined}
                  />
                </Box>
              )}

              {abaAtiva === 'minhas_comissoes' && isViewAllowed('minhas_comissoes', navPermissions) && (
                <ComissoesVendedores
                  vendas={vendasFiltradas}
                  vendedores={vendedoresFiltrados}
                  dataInicio={dataInicio}
                  dataFim={dataFim}
                  podeVerFinanceiro={false}
                  podeVerComissaoEmpresa={false}
                  podeVerComissaoVendedor={true}
                  vendedorIdTravado={vendedorIdEfetivo}
                  empresaAtivaId={empresaAtivaIdEfetiva}
                  regrasMasterBase={regras}
                  regrasFilha={regrasFilha}
                  empresas={empresas}
                />
              )}

              {abaAtiva === 'retencao_ltv' && isViewAllowed('retencao_ltv', navPermissions) && (
                <RelatorioRetencaoLTV
                  vendas={vendasFiltradas}
                  vendedores={vendedoresFiltrados}
                  clientes={clientesFiltrados}
                  dataInicio={dataInicio}
                  dataFim={dataFim}
                  podeVerFinanceiro={podeVerFinanceiro}
                  mostrarAcoesComerciais={false}
                  onAbrirCliente360={abrirCliente360PorIdOuNome}
                  onAgendarFollowUp={undefined}
                />
              )}

              {abaAtiva === 'relatorio' && isViewAllowed('relatorio', navPermissions) && podeVerRecebimentos && (
                <RelatorioRecebimentos
                  vendas={vendasFiltradas}
                  vendedores={vendedoresFiltrados}
                  clientes={clientesFiltrados}
                  regras={regrasParaExibicao}
                  regrasMasterBase={regras}
                  regrasFilha={regrasFilha}
                  empresas={empresas}
                  empresaAtivaId={isFinanceiroMaster && !empresaFiltroValido ? undefined : (empresaAtivaId || empresaAtivaIdEfetiva)}
                  empresaAtual={empresaAtual}
                  isEmpresaFilha={empresaAtivaEhFilha}
                  dataInicio={dataInicio}
                  dataFim={dataFim}
                  ciclos={ciclos}
                  onAtualizarVenda={handleAtualizarVenda}
                  onRecalcularComissaoVenda={podeEditarFinanceiro ? handleRecalcularComissaoVenda : undefined}
                  onAbrirConciliacaoPdf={podeVerConciliacaoPdf ? () => navegarPara('conciliacao_pdf') : undefined}
                  administradoras={administradorasFiltradas}
                  permissoes={{
                    ...(usuarioLogado?.permissoes || {
                      visualizar: true,
                      editarVendas: false,
                      cadastrarVendedores: false,
                      cadastrarRegras: false,
                    }),
                    editarVendas: false,
                    receberParcelas: podeReceberParcelas,
                    editarParcelas: podeEditarFinanceiro,
                  }}
                  isMaster={isMaster || isSuperMaster}
                  podeVerFinanceiro={podeVerRecebimentos}
                  podeEditarFinanceiro={podeEditarFinanceiro}
                  podeReceberParcelas={podeReceberParcelas}
                />
              )}

              {abaAtiva === 'conciliacao_pdf' && isViewAllowed('conciliacao_pdf', navPermissions) && podeVerFinanceiro && podeVerConciliacaoPdf && (
                <ImportarRelatorioComissaoModal
                  open={true}
                  embedded={true}
                  asPage={true}
                  onClose={() => navegarPara('dashboard')}
                  vendas={
                    isSuperMasterComTenant
                      ? vendas.filter((v) => {
                          const empId = v.empresaId || 'emp_vertex';
                          return (
                            empId === empresaAtivaId ||
                            empresas.some((e) => e.id === empId && e.empresaMaeId === empresaAtivaId)
                          );
                        })
                      : isSuperMaster
                        ? vendas
                        : (isFinanceiroMaster ||
                              ((usuarioLogado?.role === 'master' || usuarioLogado?.role === 'financeiro') &&
                                !empresaAtualEhFilha))
                          ? vendas.filter((v) => {
                              const empId = v.empresaId || 'emp_vertex';
                              return (
                                empId === usuarioLogado?.empresaId ||
                                empresas.some((e) => e.id === empId && e.empresaMaeId === usuarioLogado?.empresaId)
                              );
                            })
                          : vendasFiltradas
                  }
                  empresas={
                    isSuperMasterComTenant
                      ? empresas.filter(
                          (e) =>
                            e.id === empresaAtivaId ||
                            e.empresaMaeId === empresaAtivaId
                        )
                      : isSuperMaster
                        ? empresas
                        : empresas.filter(
                            (e) =>
                              e.id === usuarioLogado?.empresaId ||
                              e.empresaMaeId === usuarioLogado?.empresaId
                          )
                  }
                  administradoras={administradorasFiltradas}
                  usuarioLogado={usuarioLogado}
                  empresaAtivaId={empresaAtivaIdEfetiva}
                  onAtualizarVenda={handleAtualizarVenda}
                  onSucesso={(msg) => mostrarSnackbar(msg, 'success')}
                />
              )}

              {abaAtiva === 'relatorio_comissoes' && isViewAllowed('relatorio_comissoes', navPermissions) && podeVerComissoesVendedores && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
                    <Tabs
                      value={comissoesSubAba}
                      onChange={(_, val) => setComissoesSubAba(val)}
                    >
                      <Tab value="extrato" label="Extrato & Pagamentos" />
                      <Tab value="corretor" label="Visão por Corretor" />
                    </Tabs>
                  </Box>

                  {comissoesSubAba === 'extrato' ? (
                    <RelatorioComissoes
                      vendas={vendasFiltradas}
                      vendedores={vendedoresFiltrados}
                      dataInicio={dataInicio}
                      dataFim={dataFim}
                      ciclos={ciclos}
                      onAlterarStatusComissao={handleAlterarStatusComissao}
                      onAlterarStatusComissaoLote={handleAlterarStatusComissaoLote}
                      onAtualizarVenda={handleAtualizarVenda}
                      podeEditarComissao={podeGerenciarComissoesVendedores}
                      podeVerFinanceiro={podeVerComissoesVendedores}
                      podeImportarPdf={false}
                      empresaAtivaId={isFinanceiroMaster && !empresaFiltroValido ? undefined : (empresaAtivaId || empresaAtivaIdEfetiva)}
                      empresaAtual={empresaAtual}
                      regrasMasterBase={regras}
                      regrasFilha={regrasFilha}
                      empresas={empresas}
                      onSalvarVendedor={podeGerenciarComissoesVendedores ? handleAdicionarVendedor : undefined}
                    />
                  ) : (
                    <ComissoesVendedores
                      vendas={vendasFiltradas}
                      vendedores={vendedoresFiltrados}
                      dataInicio={dataInicio}
                      dataFim={dataFim}
                      podeVerFinanceiro={podeVerComissoesVendedores}
                      podeVerComissaoEmpresa={podeVerFinanceiro}
                      podeVerComissaoVendedor={podeVerComissoesVendedores}
                      empresaAtivaId={isFinanceiroMaster && !empresaFiltroValido ? undefined : (empresaAtivaId || empresaAtivaIdEfetiva)}
                      regrasMasterBase={regras}
                      regrasFilha={regrasFilha}
                      empresas={empresas}
                    />
                  )}
                </Box>
              )}

              {abaAtiva === 'repasse_empresas' && isViewAllowed('repasse_empresas', navPermissions) && podeVerFinanceiro && podeVerAbaRepasse && (
                <RepasseEmpresas
                  vendas={
                    isSuperMasterComTenant
                      ? vendas.filter((v) => {
                          const empId = v.empresaId || 'emp_vertex';
                          if (empresaAtivaEhFilha) {
                            return (
                              empId === empresaAtivaId ||
                              (v.isVendaEspelho && v.empresaFilhaOrigemId === empresaAtivaId)
                            );
                          }
                          return (
                            empId === empresaAtivaId ||
                            empresas.some((e) => e.id === empId && e.empresaMaeId === empresaAtivaId)
                          );
                        })
                      : isSuperMaster
                        ? vendas
                        : vendas.filter((v) => {
                            const empId = v.empresaId || 'emp_vertex';
                            return (
                              empId === usuarioLogado?.empresaId ||
                              empresas.some((e) => e.id === empId && e.empresaMaeId === usuarioLogado?.empresaId)
                            );
                          })
                  }
                  empresas={
                    isSuperMasterComTenant
                      ? empresas.filter((e) =>
                          empresaAtivaEhFilha
                            ? e.id === empresaAtivaId || e.id === empresaAtivaObj?.empresaMaeId
                            : e.id === empresaAtivaId || e.empresaMaeId === empresaAtivaId
                        )
                      : isSuperMaster
                        ? empresas
                        : empresas.filter(
                            (e) =>
                              e.id === usuarioLogado?.empresaId ||
                              e.empresaMaeId === usuarioLogado?.empresaId
                          )
                  }
                  dataInicio={dataInicio}
                  dataFim={dataFim}
                  podeGerenciar={podeGerenciarRepasse}
                  isSuperOuFinanceiroMaster={isSuperMaster || isFinanceiroMaster}
                  empresaAtualId={usuarioLogado?.empresaId}
                  empresaFiltroHeader={canFilterCompany ? empresaAtivaId : ''}
                  onAtualizarVenda={handleAtualizarVenda}
                />
              )}

              {abaAtiva === 'configuracoes' && isViewAllowed('configuracoes', navPermissions) && podeVerConfiguracoes && (
                <ConfiguracoesLayout
                  subAbaAtiva={subAbaAtiva}
                  onChangeSubAba={setSubAbaAtiva}
                  usuarioLogado={usuarioLogado}
                  empresaAtual={empresaAtual}
                  isSuperMaster={isSuperMaster}
                  empresaAtualEhFilha={empresaAtualEhFilha}
                  podeGerenciarFilhas={podeGerenciarFilhas}
                  podeVerRegras={podeVerRegrasConfig}
                  podeVerAdministradoras={podeVerAdministradorasConfig}
                  podeGerenciarIntegracoes={podeGerenciarIntegracoes}
                  podeAbrirRegua={false}
                  podeUsarMcp={podeUsarMcp}
                  podeVerRegrasFilha={
                    isSuperMaster
                      ? empresas.some((e) => !!e.empresaMaeId)
                      : Boolean(
                          usuarioLogado?.role === 'master' &&
                            !empresaAtualEhFilha &&
                            empresas.some((e) => e.empresaMaeId === usuarioLogado?.empresaId)
                        )
                  }
                  podeVerAcessos={podeVerAcessosConfig}
                  darkMode={darkMode}
                  onToggleDarkMode={() => setDarkMode((prev) => !prev)}
                  statusSincronizacao={statusSincronizacao}
                  contadores={{
                    regras: regrasParaExibicao.length,
                    filhas: isSuperMaster
                      ? empresas.filter((e) => !!e.empresaMaeId).length
                      : empresas.filter((e) => e.empresaMaeId === usuarioLogado?.empresaId).length,
                    administradoras: administradorasFiltradas.filter((a) => a.ativo).length,
                    vendedores: vendedoresFiltrados.length,
                    empresas: empresas.filter((e) => e.ativo).length,
                  }}
                  onOpenConectarIA={() => {
                    if (podeUsarMcp) setModalConectarIA(true);
                  }}
                  onAbrirRegua={() => {}}
                  onExportarBackup={handleExportarDados}
                  onAbrirConfirmRecalcular={() => setConfirmRecalcularOpen(true)}
                  integracaoAtendeCon={integracaoAtendeCon}
                  onSalvarIntegracaoAtendeCon={handleSalvarIntegracaoAtendeCon}
                  regrasRegua={regrasReguaFiltradas}
                  etapasFunil={etapasFunilFiltradas}
                  onSalvarRegraRegua={handleSalvarRegraRegua}
                  onExcluirRegraRegua={handleExcluirRegraRegua}
                  empresaAtivaId={empresaAtivaIdEfetiva}
                  onFeedback={mostrarSnackbar}
                  renderRegras={() => (
                    <RegrasMaster
                      regras={isSuperMaster ? regras : regrasParaExibicao}
                      onAdicionarRegra={handleAdicionarRegra}
                      onEditarRegra={handleEditarRegra}
                      onExcluirRegra={handleExcluirRegra}
                      permissoes={{
                        ...(usuarioLogado?.permissoes || {
                          visualizar: true,
                          editarVendas: false,
                          cadastrarVendedores: false,
                          cadastrarRegras: false,
                        }),
                        cadastrarRegras: Boolean(
                          isSuperMaster ||
                            usuarioLogado?.role === 'master' ||
                            usuarioLogado?.permissoes?.cadastrarRegras
                        ),
                      }}
                      empresas={empresas}
                      empresaAtualId={isSuperMaster ? (empresaAtivaId || undefined) : empresaAtivaIdEfetiva}
                      empresaFiltroExterno={isSuperMaster ? empresaAtivaId : undefined}
                      isSuperMaster={isSuperMaster}
                      administradoras={administradorasFiltradas}
                    />
                  )}
                  renderRegrasFilha={() => (
                    <RegrasFilha
                      empresas={empresas}
                      regrasMaster={regras}
                      administradoras={administradorasFiltradas}
                      onRegrasFilhaSalvas={handleRecarregarRegrasFilha}
                      isSuperMaster={isSuperMaster}
                      empresaAtualId={usuarioLogado?.empresaId}
                    />
                  )}
                  renderAdministradoras={() => (
                    <AdministradorasCadastro
                      regras={regrasParaExibicao}
                      vendas={vendasFiltradas}
                      empresaAtivaId={empresaAtivaIdEfetiva}
                      empresaMaeId={empresaAtual?.empresaMaeId}
                      isSuperMaster={isSuperMaster}
                      empresas={empresas}
                      onAdministradorasChange={(novas) => setAdministradoras(novas)}
                    />
                  )}
                  renderAcessos={() => (
                    <UsuariosCadastro
                      usuarioLogado={usuarioLogado}
                      vendedores={
                        isSuperMaster
                          ? vendedores
                          : isMasterComFilhas
                            ? vendedores.filter((v) => idsEmpresasPermitidasSeletor.has(v.empresaId || 'emp_vertex'))
                            : vendedoresFiltrados
                      }
                      onSalvarVendedor={handleAdicionarVendedor}
                      podeVerFinanceiro={podeVerFinanceiro}
                      podeGerenciarComissaoVendedor={podeGerenciarComissoesVendedores}
                      empresaAtivaId={isSuperMaster ? (empresaAtivaId || undefined) : empresaAtivaIdEfetiva}
                    />
                  )}
                  renderEmpresas={() => (
                    <EmpresasCadastro
                      onEmpresasChange={(novas) => setEmpresas(novas)}
                      empresaSelecionadaId={isSuperMaster ? empresaFiltroMaster : undefined}
                      metricasPorEmpresa={metricasPorEmpresa}
                      isSuperMaster={isSuperMaster}
                      empresaMasterId={usuarioLogado?.empresaId}
                      empresaMasterNome={empresaUsuario?.nome}
                      onSelecionarTenant={
                        isSuperMaster
                          ? (id) => {
                              setEmpresaFiltroMaster(id);
                              setAbaAtiva('dashboard');
                              const targetHash = buildHashRoute('dashboard');
                              if (window.location.hash !== targetHash) {
                                window.history.pushState(null, '', targetHash);
                              }
                              mostrarSnackbar(
                                'Contexto alterado para o tenant selecionado.',
                                'info'
                              );
                            }
                          : undefined
                      }
                    />
                  )}
                />
              )}
            </ErrorBoundary>
          </Container>
        </Box>
      </Box>

      {/* Ficha 360° do Cliente */}
      {podeAcessarCliente360 && (
        <Cliente360Drawer
          open={Boolean(cliente360Selecionado)}
          cliente={cliente360Selecionado}
          vendas={vendasFiltradas}
          oportunidades={oportunidadesFiltradas}
          etapasFunil={etapasFunilFiltradas}
          interacoes={interacoesFiltradas}
          tarefas={tarefasFiltradas}
          vendedores={vendedoresFiltrados}
          usuarioLogado={usuarioLogado}
          podeVerFinanceiro={podeVerFinanceiro}
          podeEditarVendas={podeEditarVendas}
          modoSomenteLeitura={!podeEditarClientes}
          onClose={() => setCliente360Id(null)}
          onNovaVendaParaCliente={(cli) => {
            if (!podeEditarVendas) return;
            setDadosPrePreenchidosVenda(null);
            setClientePreSelecionadoVenda(cli.id);
            setModalNovaVendaGlobal(true);
          }}
          onNovaOportunidadeParaCliente={undefined}
          onConverterOportunidade={
            podeEditarVendas
              ? (op) => {
                  setDadosPrePreenchidosVenda({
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
                  setClientePreSelecionadoVenda(op.clienteId);
                  setModalNovaVendaGlobal(true);
                }
              : undefined
          }
          onAdicionarInteracao={handleAdicionarInteracao}
          onSalvarTarefa={handleSalvarTarefa}
          onConcluirTarefa={handleConcluirTarefa}
          onAtualizarCliente={handleAtualizarCliente}
          onAtualizarVenda={handleAtualizarVenda}
          onFeedback={mostrarSnackbar}
        />
      )}

      {/* Busca Global (Ctrl+K) */}
      <GlobalSearchDialog
        open={globalSearchOpen}
        onOpenChange={setGlobalSearchOpen}
        clientes={clientesFiltrados}
        vendas={vendasFiltradas}
        oportunidades={isVendedor || podeEditarClientes ? oportunidadesFiltradas : []}
        permissions={navPermissions}
        podeEditarVendas={podeEditarVendas}
        podeEditarClientes={podeEditarClientes}
        onSelectView={(view) => navegarPara(view)}
        onAbrirCliente360={(cliId) => {
          if (podeAcessarCliente360) setCliente360Id(cliId);
        }}
        onNovaVenda={() => {
          if (!podeEditarVendas) return;
          setDadosPrePreenchidosVenda(null);
          setClientePreSelecionadoVenda(null);
          setModalNovaVendaGlobal(true);
        }}
        onNovoCliente={() => {
          if (!podeEditarClientes) return;
          navegarPara('clientes');
          setAbrirModalNovoClienteSignal((s) => s + 1);
        }}
        onNovaOportunidade={undefined}
        onNovaTarefa={undefined}
      />

      {/* Dialog Global de Nova Venda */}
      {podeEditarVendas && (
        <NovaVendaDialog
          open={modalNovaVendaGlobal}
          onClose={() => {
            setModalNovaVendaGlobal(false);
            setClientePreSelecionadoVenda(null);
            setDadosPrePreenchidosVenda(null);
          }}
          onSave={(novaVenda) => {
            handleAdicionarVenda(novaVenda);
            setModalNovaVendaGlobal(false);
            setClientePreSelecionadoVenda(null);
            setDadosPrePreenchidosVenda(null);
            mostrarSnackbar('Venda lançada com sucesso!', 'success');
          }}
          vendedores={vendedoresFiltrados}
          regras={regras}
          regrasFilha={regrasFilha}
          ciclos={ciclos}
          administradoras={administradorasFiltradas}
          clientes={clientesFiltrados}
          clientePreSelecionadoId={clientePreSelecionadoVenda}
          dadosPrePreenchidos={dadosPrePreenchidosVenda}
          onAdicionarCliente={
            podeEditarClientes
              ? (novoCliente) => {
                  handleAdicionarCliente(novoCliente);
                  mostrarSnackbar(`Cliente "${novoCliente.nome}" cadastrado!`, 'success');
                }
              : undefined
          }
          empresas={empresas}
          canFilterCompany={canFilterCompany}
          empresaAtivaId={empresaAtivaId}
          isVendedor={isVendedor}
          vendedorIdTravado={isVendedor ? vendedorIdEfetivo : undefined}
          podeVerFinanceiro={podeVerFinanceiro}
        />
      )}

      {/* Dialog Individual de Conexão IA / Servidor MCP por Usuário (oculto para Vendas) */}
      {podeUsarMcp && (
        <ConectarIAModal
          open={modalConectarIA}
          onClose={() => setModalConectarIA(false)}
          usuarioLogado={usuarioLogado}
          empresas={empresas}
        />
      )}

      {/* Confirmação MUI de Recálculo Global */}
      <Dialog
        open={confirmRecalcularOpen}
        onClose={() => setConfirmRecalcularOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>Recalcular Todas as Comissões</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Deseja recalcular os totais e projeções de todas as vendas e salvar no banco de dados? Esta operação pode levar alguns segundos.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmRecalcularOpen(false)}>Cancelar</Button>
          <Button variant="contained" color="warning" onClick={handleRecalcularTudo}>
            Confirmar Recálculo
          </Button>
        </DialogActions>
      </Dialog>

      {/* Feedback Global */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
          severity={snackbar.severity}
          variant="filled"
          sx={{ borderRadius: 2 }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </ThemeProvider>
  );
}

export default App;

