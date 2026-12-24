import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Dialog,
  Box,
  Typography,
  Button,
  IconButton,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Checkbox,
  Chip,
  TextField,
  Alert,
  Tooltip,
  Divider,
  CircularProgress,
  FormControlLabel,
  Switch,
  Autocomplete,
  Collapse,
  InputAdornment,
  Tabs,
  Tab,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  ToggleButton,
  ToggleButtonGroup,
  Popover,
  Stack,
  Grid,
  useTheme,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import CloseIcon from '@mui/icons-material/Close';
import SearchIcon from '@mui/icons-material/Search';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import ContentPasteIcon from '@mui/icons-material/ContentPaste';
import LinkIcon from '@mui/icons-material/Link';
import DownloadIcon from '@mui/icons-material/Download';
import LockIcon from '@mui/icons-material/Lock';
import DeleteIcon from '@mui/icons-material/Delete';
import BusinessIcon from '@mui/icons-material/Business';
import PersonIcon from '@mui/icons-material/Person';
import ViewListIcon from '@mui/icons-material/ViewList';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import TuneIcon from '@mui/icons-material/Tune';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CloudDoneIcon from '@mui/icons-material/CloudDone';
import CloudOffIcon from '@mui/icons-material/CloudOff';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight';
import ReplayIcon from '@mui/icons-material/Replay';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

import type {
  LancamentoVenda,
  StatusParcela,
  Empresa,
  Administradora,
  Usuario,
  RelatorioComissaoPdfRegistro,
  RelatorioComissaoPdfResumo,
  AjustesPendentesRelatorioPDF,
} from '../types';
import { calcularTotaisLinha } from '../data/initialData';
import { obterStatusEfetivo } from '../utils/formatters';
import {
  STORAGE_BUCKET_RELATORIOS_PDF,
  calcularHashArquivoPdf,
  uploadRelatorioPdfStorage,
  obterUrlDownloadRelatorioPdf,
  salvarVendaSupabase,
  obterRelatoriosPdfLocais,
  obterRelatoriosPdfSupabase,
  salvarRelatorioPdfSupabase,
  excluirRelatorioPdfSupabase,
} from '../utils/supabase';
import {
  extrairDadosRelatorioPDF,
  analisarTextoRelatorioPDF,
  type DadosRelatorioPDF,
  type ItemRelatorioPDF,
} from '../utils/pdfParser';
import {
  conciliarItensPdfComVendas,
  validarSelecaoConfirmacao,
  calcularStatusRelatorioConciliacao,
  round2,
  type AcaoConciliacao,
  type ClassificacaoCruzamento,
  type RegistroPaiCandidato,
  type RotuloStatusBaixaRelatorio,
} from '../utils/pdfReconciliation';
import {
  PdfClassificacaoBadge,
  PdfAcaoConfirmacaoLabel,
  PdfStatusRelatorioChip,
} from './PdfPreviewFilhasCell';
import {
  exportarRelatorioPagamentoEmpresaPDF,
  type ItemRelatorioPagamentoEmpresa,
} from '../utils/relatorioPagamentoEmpresaPdf';

// ──────────────────────────────────────────────────────────
// Helpers utilitários
// ──────────────────────────────────────────────────────────

const formatarMoeda = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

const formatarData = (iso?: string): string => {
  if (!iso || iso.includes('undefined')) return '—';
  const partes = iso.split('-');
  if (partes.length !== 3) return iso;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
};

const formatarCompetencia = (comp?: string): string => {
  if (!comp) return '—';
  const m = comp.match(/^(\d{4})-(\d{2})$/);
  if (!m) return comp;
  return `${m[2]}/${m[1]}`;
};

const formatarTamanhoArquivo = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const normalizarCodigoContrato = (codigo?: string): string => {
  if (!codigo) return '';
  const apenasDigitos = codigo.replace(/\D/g, '').replace(/^0+/, '');
  if (apenasDigitos.length > 0) return apenasDigitos;
  return codigo.trim().toLowerCase();
};

const normalizarTextoBusca = (texto?: string): string => {
  if (!texto) return '';
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
};

const obterMesAtualYM = (): string => new Date().toISOString().slice(0, 7);

// ──────────────────────────────────────────────────────────
// Tipos exportados (retrocompatíveis)
// ──────────────────────────────────────────────────────────

export type TipoDivergencia =
  | 'CONTRATO_NAO_ENCONTRADO'
  | 'PARCELA_NAO_ENCONTRADA'
  | 'VALOR_COMISSAO_DIVERGENTE'
  | 'VALOR_BASE_DIVERGENTE'
  | 'DATA_VENDA_DIVERGENTE'
  | 'CONTRATO_CANCELADO'
  | 'PARCELA_JA_RECEBIDA'
  | 'PARCELA_NAO_PAGA_CLIENTE';

export interface DivergenciaDetalhe {
  tipo: TipoDivergencia;
  severidade: 'error' | 'warning' | 'info';
  titulo: string;
  descricao: string;
  valorPdf?: string;
  valorSistema?: string;
  diferencaValor?: number;
}

export type BadgeStatusConciliacao = 'IDENTIFICADA' | 'DIVERGENTE' | 'NAO_ENCONTRADA';

export interface ItemConciliacao {
  itemPdf: ItemRelatorioPDF;
  vendaEncontrada: LancamentoVenda | null;
  vendaSugerida: LancamentoVenda | null;
  vinculoManual: boolean;
  mesChaveParcela: string | null;
  statusParcelaSistema?: StatusParcela;
  jaRecebidaSistema?: boolean;
  comissaoSistemaOriginal?: number;
  comissaoSistema?: number;
  comissaoFilhaSistema?: number;
  comissaoEspelhoSistema?: number;
  empresaMaeEspelhoId?: string;
  temEspelhoMae?: boolean;
  valorBaseSistemaOriginal?: number;
  valorBaseSistema?: number;
  dataVendaSistemaOriginal?: string;
  dataVendaSistema?: string;
  dataAjustadaPendente?: boolean;
  comissaoAjustadaPendente?: boolean;
  baseAjustadaPendente?: boolean;
  avisoDataDivergente?: boolean;
  divergencias: DivergenciaDetalhe[];
  statusConciliacao: 'OK' | 'DIVERGENTE' | 'NAO_ENCONTRADO' | 'JA_RECEBIDO';
  badgeStatus: BadgeStatusConciliacao;
  podeMarcarRecebido: boolean;
  // Campos do motor de cruzamento determinístico
  parentId: string | null;
  classificacao: ClassificacaoCruzamento;
  acaoRecomendada: AcaoConciliacao;
  parcelasExistentes: string[];
  parcelaLabel: string;
  motivoCruzamento: string;
  preSelecionar: boolean;
}

export interface ImportarRelatorioComissaoModalProps {
  open: boolean;
  onClose: () => void;
  vendas: LancamentoVenda[];
  empresas?: Empresa[];
  administradoras?: Administradora[];
  usuarioLogado?: Usuario | null;
  empresaAtivaId?: string;
  onAtualizarVenda: (venda: LancamentoVenda) => void;
  onSucesso?: (mensagem: string) => void;
  embedded?: boolean;
  asPage?: boolean;
}

type ModoVisualizacao = 'empresa_vendedor' | 'vendedor' | 'lista';
type FiltroBadge = 'TODOS' | BadgeStatusConciliacao;

interface StorageUploadState {
  status: 'idle' | 'uploading' | 'ok' | 'erro';
  bucket?: string;
  path?: string;
  hash?: string;
  tamanhoBytes?: number;
  erro?: string;
}

// ──────────────────────────────────────────────────────────
// Componente principal
// ──────────────────────────────────────────────────────────

export const ImportarRelatorioComissaoModal: React.FC<ImportarRelatorioComissaoModalProps> = ({
  open,
  onClose,
  vendas,
  empresas = [],
  administradoras = [],
  usuarioLogado = null,
  empresaAtivaId,
  onAtualizarVenda,
  onSucesso,
  embedded = false,
  asPage = false,
}) => {
  const theme = useTheme();
  const isPageMode = Boolean(embedded || asPage);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  // Abas principais e passos guiados
  const [abaPrincipal, setAbaPrincipal] = useState<'conferencia' | 'arquivados'>('conferencia');
  const [passoAtivo, setPassoAtivo] = useState<1 | 2 | 3>(1);

  // Estados de leitura / persistência
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [baixandoPdfId, setBaixandoPdfId] = useState<string | null>(null);
  const [erroLeitura, setErroLeitura] = useState<string>('');
  const [mensagemSucessoLocal, setMensagemSucessoLocal] = useState<string>('');
  const [alertaDuplicado, setAlertaDuplicado] = useState<RelatorioComissaoPdfRegistro | null>(null);

  // Dados do relatório ativo
  const [nomeArquivo, setNomeArquivo] = useState<string>('');
  const [dadosPdf, setDadosPdf] = useState<DadosRelatorioPDF | null>(null);
  const [relatorioAtivoId, setRelatorioAtivoId] = useState<string | null>(null);
  const [storageUpload, setStorageUpload] = useState<StorageUploadState>({ status: 'idle' });

  // Cadastro persistente de relatórios arquivados
  const [relatoriosSalvos, setRelatoriosSalvos] = useState<RelatorioComissaoPdfRegistro[]>(() =>
    obterRelatoriosPdfLocais()
  );
  const [vendasAtualizadasSessao, setVendasAtualizadasSessao] = useState<
    Record<string, LancamentoVenda>
  >({});
  const [avisoColisaoParentId, setAvisoColisaoParentId] = useState<string>('');

  // Metadados compactos do lote
  const [administradoraIdInput, setAdministradoraIdInput] = useState<string>('');
  const [competenciaInput, setCompetenciaInput] = useState<string>(obterMesAtualYM());
  const [numeroRelatorioInput, setNumeroRelatorioInput] = useState<string>('');
  const [dataRelatorioInput, setDataRelatorioInput] = useState<string>('');
  const [notaFiscalInput, setNotaFiscalInput] = useState<string>('');

  // Opções avançadas (movidas para Popover)
  const [anchorOpcoesAvancadas, setAnchorOpcoesAvancadas] = useState<HTMLElement | null>(null);
  const [marcarParcelaPagaAutomaticamente, setMarcarParcelaPagaAutomaticamente] =
    useState<boolean>(true);
  const [atualizarComissaoParaValorPdf, setAtualizarComissaoParaValorPdf] =
    useState<boolean>(false);
  const [corrigirDatasDivergentesAutomaticamente, setCorrigirDatasDivergentesAutomaticamente] =
    useState<boolean>(false);

  // Rascunho de ajustes e vínculos
  const [ajustesPendentes, setAjustesPendentes] = useState<AjustesPendentesRelatorioPDF>({
    datasAjustadas: {},
    comissoesAjustadas: {},
    valoresBaseAjustados: {},
    divergenciasAceitas: {},
  });
  const [vinculosManuais, setVinculosManuais] = useState<Record<string, string>>({});
  const [itensSelecionados, setItensSelecionados] = useState<string[]>([]);

  // Visualização e filtros do Passo 2
  const [modoVisualizacao, setModoVisualizacao] = useState<ModoVisualizacao>('empresa_vendedor');
  const [filtroBadge, setFiltroBadge] = useState<FiltroBadge>('TODOS');
  const [filtroEmpresa, setFiltroEmpresa] = useState<string>('TODAS');
  const [buscaDentroPdf, setBuscaDentroPdf] = useState<string>('');
  const [gruposRecolhidos, setGruposRecolhidos] = useState<Record<string, boolean>>({});
  const [itemDestacadoId, setItemDestacadoId] = useState<string | null>(null);

  // Fallback de colar texto
  const [mostrarColarTexto, setMostrarColarTexto] = useState(false);
  const [textoManualInput, setTextoManualInput] = useState('');

  // Filtros da Aba 2 (PDFs Arquivados)
  const [buscaArquivados, setBuscaArquivados] = useState('');
  const [filtroStatusArquivados, setFiltroStatusArquivados] = useState<
    'TODOS' | 'CONCLUIDO' | 'PARCIAL' | 'PENDENTE'
  >('TODOS');
  const [filtroAdmArquivados, setFiltroAdmArquivados] = useState<string>('TODAS');

  const administradorasAtivas = useMemo(
    () => administradoras.filter((a) => a.ativo !== false),
    [administradoras]
  );

  // Isolamento multi-tenant dos PDFs arquivados: apenas empresas master (e super_master) acessam,
  // e cada matriz enxerga apenas relatórios do próprio escopo (matriz + suas filhas).
  const relatoriosSalvosVisiveis = useMemo(() => {
    const isSuperMaster = usuarioLogado?.role === 'super_master';
    const empEscopoId = empresaAtivaId || usuarioLogado?.empresaId;
    if (isSuperMaster && !empEscopoId) {
      return relatoriosSalvos;
    }

    const empObj = empEscopoId ? empresas.find((e) => e.id === empEscopoId) : undefined;
    if (empObj?.empresaMaeId) {
      // Empresas filhas não possuem acesso à conciliação/PDFs arquivados
      return [];
    }

    if (!empEscopoId) {
      return isSuperMaster ? relatoriosSalvos : [];
    }

    const idsPermitidos = new Set<string>([empEscopoId]);
    empresas.forEach((e) => {
      if (e.empresaMaeId === empEscopoId) {
        idsPermitidos.add(e.id);
      }
    });

    return relatoriosSalvos.filter((rel) => {
      if (rel.empresaId) {
        return idsPermitidos.has(rel.empresaId);
      }
      // Registros legados sem empresaId ficam restritos ao usuário que importou
      return Boolean(usuarioLogado?.id && rel.usuarioId === usuarioLogado.id);
    });
  }, [relatoriosSalvos, empresas, empresaAtivaId, usuarioLogado]);

  const obterNomeEmpresa = useCallback(
    (empresaId?: string): string => {
      const id = empresaId || 'emp_vertex';
      const encontrada = empresas.find((e) => e.id === id);
      if (encontrada) return encontrada.nome;
      if (id === 'emp_vertex') return 'Vertex';
      if (id === 'emp_winvest') return 'Winvest';
      if (id === 'emp_shazam') return 'Shazam';
      if (id.includes('vetex_master') || id.includes('vertex_master')) return 'Vertex Master';
      return id.replace(/^emp_/, '');
    },
    [empresas]
  );

  const obterCorEmpresa = useCallback(
    (empresaId?: string): string => {
      const id = empresaId || 'emp_vertex';
      if (id === 'emp_vertex') return theme.palette.primary.main;
      if (id === 'emp_winvest') return theme.palette.info.main;
      if (id === 'emp_shazam') return theme.palette.secondary.main;
      return theme.palette.success.main;
    },
    [theme.palette]
  );

  const obterNomeAdministradora = useCallback(
    (admId?: string, fallback?: string): string => {
      if (admId) {
        const encontrada = administradoras.find((a) => a.id === admId);
        if (encontrada) return encontrada.nome;
      }
      return fallback || 'Não informada';
    },
    [administradoras]
  );

  // Vendas reais (não espelho) para conciliação direta
  const vendasPrincipais = useMemo(() => {
    const mapa = new Map<string, LancamentoVenda>();
    for (const v of vendas) {
      if (v && v.id && !v.isVendaEspelho) {
        mapa.set(v.id, vendasAtualizadasSessao[v.id] || v);
      }
    }
    try {
      const salvas = localStorage.getItem('apex_lancamentos_vendas');
      if (salvas) {
        const todas: LancamentoVenda[] = JSON.parse(salvas);
        for (const v of todas) {
          if (v && v.id && !v.isVendaEspelho && !mapa.has(v.id)) {
            mapa.set(v.id, vendasAtualizadasSessao[v.id] || v);
          }
        }
      }
    } catch {
      // Ignora erro de leitura localStorage
    }
    for (const [idSessao, vSessao] of Object.entries(vendasAtualizadasSessao)) {
      if (!vSessao.isVendaEspelho) {
        mapa.set(idSessao, vSessao);
      }
    }
    return Array.from(mapa.values());
  }, [vendas, vendasAtualizadasSessao]);

  // Mapa de vendas espelho (diferencial da empresa mãe) indexado por vendaOrigemId
  const vendasEspelhoPorOrigemId = useMemo(() => {
    const mapaPorId = new Map<string, LancamentoVenda>();
    for (const v of vendas) {
      if (v && v.id && v.isVendaEspelho && v.vendaOrigemId) {
        mapaPorId.set(v.id, vendasAtualizadasSessao[v.id] || v);
      }
    }
    try {
      const salvas = localStorage.getItem('apex_lancamentos_vendas');
      if (salvas) {
        const todas: LancamentoVenda[] = JSON.parse(salvas);
        for (const v of todas) {
          if (v && v.id && v.isVendaEspelho && v.vendaOrigemId && !mapaPorId.has(v.id)) {
            mapaPorId.set(v.id, vendasAtualizadasSessao[v.id] || v);
          }
        }
      }
    } catch {
      // Ignora erro localStorage
    }
    for (const [idSessao, vSessao] of Object.entries(vendasAtualizadasSessao)) {
      if (vSessao.isVendaEspelho && vSessao.vendaOrigemId) {
        mapaPorId.set(idSessao, vSessao);
      }
    }

    const porOrigem = new Map<string, LancamentoVenda[]>();
    for (const esp of mapaPorId.values()) {
      if (!esp.vendaOrigemId) continue;
      const lista = porOrigem.get(esp.vendaOrigemId) || [];
      lista.push(esp);
      porOrigem.set(esp.vendaOrigemId, lista);
    }
    return porOrigem;
  }, [vendas, vendasAtualizadasSessao]);

  // Verifica status (Baixa Completa vs Baixa Parcial vs Pendente) de um relatório arquivado
  const obterStatusRelatorioSalvo = useCallback(
    (rel: RelatorioComissaoPdfRegistro) => {
      const itensRel: ItemRelatorioPDF[] = rel.dadosPdf?.itens || [];
      const vinculosRel = rel.vinculosManuais || {};
      const resultadoRel = conciliarItensPdfComVendas(itensRel, vendasPrincipais, {
        vinculosManuais: vinculosRel,
        vendasEspelhoPorOrigemId,
      });
      const statusCalc = calcularStatusRelatorioConciliacao(resultadoRel.itens);
      const recebidosCount = statusCalc.conciliados;

      const statusRaw = String(rel.statusConciliacao || '').toLowerCase();
      const isProcessado =
        !!rel.processado ||
        statusRaw === 'conciliado' ||
        statusRaw === 'concluido' ||
        statusCalc.processado;
      const isParcial =
        !isProcessado &&
        (statusRaw === 'parcial' || statusCalc.statusConciliacao === 'parcial');
      const rotuloStatus: RotuloStatusBaixaRelatorio = isProcessado
        ? 'Baixa Completa'
        : isParcial
          ? 'Baixa Parcial'
          : 'Pendente';

      return {
        isProcessado,
        isParcial,
        rotuloStatus,
        recebidosCount,
        totalItens: itensRel.length,
      };
    },
    [vendasPrincipais, vendasEspelhoPorOrigemId]
  );

  // Carrega relatórios arquivados ao abrir
  useEffect(() => {
    if (!open) return;
    setMensagemSucessoLocal('');
    setAvisoColisaoParentId('');
    const locais = obterRelatoriosPdfLocais();
    setRelatoriosSalvos(locais);
    obterRelatoriosPdfSupabase().then((remotos) => {
      setRelatoriosSalvos(remotos);
    });
  }, [open]);

  const relatorioAtivoObj = useMemo(
    () => relatoriosSalvos.find((r) => r.id === relatorioAtivoId) || null,
    [relatoriosSalvos, relatorioAtivoId]
  );

  const atualizarCadastroRelatorioAtivo = useCallback(
    (camposParciais: Partial<RelatorioComissaoPdfRegistro>) => {
      if (!relatorioAtivoId || !dadosPdf) return;
      const atual = relatoriosSalvos.find((r) => r.id === relatorioAtivoId);
      if (!atual) return;
      const atualizado: RelatorioComissaoPdfRegistro = {
        ...atual,
        ...camposParciais,
        updatedAt: new Date().toISOString(),
      };
      salvarRelatorioPdfSupabase(atualizado).then((lista) => setRelatoriosSalvos(lista));
    },
    [relatorioAtivoId, dadosPdf, relatoriosSalvos]
  );

  // Carrega um relatório arquivado para conferência (Aba 1 -> Passo 2)
  const reabrirRelatorioSalvo = useCallback(
    (rel: RelatorioComissaoPdfRegistro) => {
      if (!rel || !rel.dadosPdf) return;
      setErroLeitura('');
      setMensagemSucessoLocal('');
      setAlertaDuplicado(null);
      setRelatorioAtivoId(rel.id);
      setDadosPdf(rel.dadosPdf);
      setNomeArquivo(rel.nomeArquivo);
      const rawDataRec =
        rel.dataRecebimentoInput ||
        rel.dadosPdf.itens?.[0]?.dataRelatorioISO ||
        rel.dataGeracaoISO ||
        '';
      const dataRec = /^\d{4}-\d{2}-\d{2}$/.test(rawDataRec)
        ? rawDataRec
        : new Date().toISOString().split('T')[0];
      setNumeroRelatorioInput(
        (
          rel.numeroDocumento ||
          rel.dadosPdf.numeroDocumento ||
          rel.dadosPdf.itens?.[0]?.numDoc ||
          ''
        ).trim() ||
          rel.nomeArquivo?.replace(/\.pdf$/i, '') ||
          'S/N'
      );
      setDataRelatorioInput(dataRec);
      setCompetenciaInput(rel.competencia || dataRec.slice(0, 7) || obterMesAtualYM());
      setAdministradoraIdInput(rel.administradoraId || '');
      setNotaFiscalInput(rel.notaFiscalInput || '');
      setStorageUpload({
        status: rel.storagePath ? 'ok' : 'idle',
        bucket: rel.storageBucket || STORAGE_BUCKET_RELATORIOS_PDF,
        path: rel.storagePath,
        hash: rel.arquivoHash,
        tamanhoBytes: rel.arquivoTamanhoBytes,
      });
      const vinculos = rel.vinculosManuais || {};
      setVinculosManuais(vinculos);
      setAjustesPendentes(
        rel.ajustesPendentes || {
          datasAjustadas: {},
          comissoesAjustadas: {},
          valoresBaseAjustados: {},
          divergenciasAceitas: {},
        }
      );
      setFiltroBadge('TODOS');
      setFiltroEmpresa('TODAS');
      setBuscaDentroPdf('');
      setMostrarColarTexto(false);
      setAbaPrincipal('conferencia');
      setPassoAtivo(2);
    },
    []
  );

  const iniciarNovaConferencia = () => {
    setErroLeitura('');
    setMensagemSucessoLocal('');
    setAlertaDuplicado(null);
    setRelatorioAtivoId(null);
    setDadosPdf(null);
    setNomeArquivo('');
    setNumeroRelatorioInput('');
    setDataRelatorioInput(new Date().toISOString().split('T')[0]);
    setCompetenciaInput(obterMesAtualYM());
    setNotaFiscalInput('');
    setStorageUpload({ status: 'idle' });
    setVinculosManuais({});
    setAjustesPendentes({
      datasAjustadas: {},
      comissoesAjustadas: {},
      valoresBaseAjustados: {},
      divergenciasAceitas: {},
    });
    setItensSelecionados([]);
    setFiltroBadge('TODOS');
    setFiltroEmpresa('TODAS');
    setBuscaDentroPdf('');
    setAbaPrincipal('conferencia');
    setPassoAtivo(1);
  };

  // ──────────────────────────────────────────────────────────
  // Motor de Conciliação (Regra rígida 2/4 vs 3/4 + Atribuição 1-para-1 + Divergências)
  // ──────────────────────────────────────────────────────────

  const resultadoReconciliacao = useMemo(() => {
    if (!dadosPdf) return null;
    return conciliarItensPdfComVendas(dadosPdf.itens, vendasPrincipais, {
      vinculosManuais,
      vendasEspelhoPorOrigemId,
      evitarColisaoNaSelecaoPadrao: true,
    });
  }, [dadosPdf, vendasPrincipais, vinculosManuais, vendasEspelhoPorOrigemId]);

  const candidatosRegistroPai = useMemo<RegistroPaiCandidato[]>(() => {
    return resultadoReconciliacao?.candidatos || [];
  }, [resultadoReconciliacao]);

  const itensConciliados = useMemo<ItemConciliacao[]>(() => {
    if (!dadosPdf || !resultadoReconciliacao) return [];

    return resultadoReconciliacao.itens.map((res) => {
      const item = res.itemPdf as ItemRelatorioPDF;
      const vendaEncontrada = res.vendaEncontrada;
      const vendaSugerida = res.vendaSugerida;
      const vinculoManual = res.vinculoManual;
      const mesChaveParcela = res.mesChave;
      const parcelaLabelFinal =
        res.parcelaLabel ||
        (item.installmentCurrent && item.installmentTotal
          ? `${item.installmentCurrent}/${item.installmentTotal}`
          : vendaEncontrada
            ? `${item.parcela}/${vendaEncontrada.qtdParcelas}`
            : `Parcela ${item.parcela}`);

      const divergencias: DivergenciaDetalhe[] = [];

      if (res.classificacao === 'SEM_VINCULO' || !vendaEncontrada) {
        divergencias.push({
          tipo: 'CONTRATO_NAO_ENCONTRADO',
          severidade: 'error',
          titulo: 'Contrato não encontrado',
          descricao: vendaSugerida
            ? `PAC ${item.contrato} não localizado. Sugestão: ${vendaSugerida.cliente} (${obterNomeEmpresa(vendaSugerida.empresaId)} · ${formatarMoeda(vendaSugerida.valorVenda)}).`
            : res.motivo || `Nenhum registro pai compatível para "${item.contrato}". Vincule manualmente.`,
          valorPdf: item.contrato,
          valorSistema: 'Não cadastrado',
        });

        return {
          itemPdf: item,
          vendaEncontrada: null,
          vendaSugerida,
          vinculoManual: false,
          mesChaveParcela: null,
          divergencias,
          statusConciliacao: 'NAO_ENCONTRADO',
          badgeStatus: 'NAO_ENCONTRADA',
          podeMarcarRecebido: false,
          parentId: null,
          classificacao: res.classificacao,
          acaoRecomendada: res.acaoRecomendada,
          parcelasExistentes: res.parcelasExistentes,
          parcelaLabel: parcelaLabelFinal,
          motivoCruzamento: res.motivo,
          preSelecionar: false,
        };
      }

      if (res.classificacao === 'CONFLITO_PARCELA' || !mesChaveParcela) {
        divergencias.push({
          tipo: 'PARCELA_NAO_ENCONTRADA',
          severidade: 'warning',
          titulo: `Conflito de parcela (${parcelaLabelFinal})`,
          descricao:
            res.motivo ||
            `Contrato localizado, mas ${parcelaLabelFinal} não existe no banco. Parcelas existentes: ${res.parcelasExistentes.join(', ')}.`,
          valorPdf: parcelaLabelFinal,
          valorSistema:
            res.parcelasExistentes.length > 0
              ? res.parcelasExistentes.join(', ')
              : 'Não encontrada',
        });

        return {
          itemPdf: item,
          vendaEncontrada,
          vendaSugerida: null,
          vinculoManual,
          mesChaveParcela: null,
          divergencias,
          statusConciliacao: 'DIVERGENTE',
          badgeStatus: 'DIVERGENTE',
          podeMarcarRecebido: false,
          parentId: null,
          classificacao: 'CONFLITO_PARCELA',
          acaoRecomendada: 'NENHUMA',
          parcelasExistentes: res.parcelasExistentes,
          parcelaLabel: parcelaLabelFinal,
          motivoCruzamento: res.motivo,
          preSelecionar: false,
        };
      }

      const celula = vendaEncontrada.projecaoMensal?.[mesChaveParcela];
      const statusEfetivo = obterStatusEfetivo(
        celula?.status || 'A vencer',
        celula?.dataVencimento || `${mesChaveParcela}-15`
      );
      const espelhosVinculados = vendasEspelhoPorOrigemId.get(vendaEncontrada.id) || [];
      const comissaoFilhaSistema =
        res.candidato?.comissaoFilhaSistema ?? round2(celula?.comissaoGerada || 0);
      const comissaoEspelhoSistema =
        res.candidato?.comissaoEspelhoSistema ??
        round2(
          espelhosVinculados.reduce(
            (acc, esp) => acc + (esp.projecaoMensal?.[mesChaveParcela]?.comissaoGerada || 0),
            0
          )
        );
      const empresaMaeEspelhoId =
        res.candidato?.empresaMaeEspelhoId || espelhosVinculados[0]?.empresaId;
      const temEspelhoMae =
        res.candidato?.temEspelhoMae ??
        (espelhosVinculados.length > 0 && comissaoEspelhoSistema > 0);

      const comissaoSistemaOriginal = round2(comissaoFilhaSistema + comissaoEspelhoSistema);
      const valorBaseSistemaOriginal = round2(vendaEncontrada.valorVenda || 0);
      const dataVendaSistemaOriginal = vendaEncontrada.dataVenda || '';
      const jaLiquidado = res.classificacao === 'JA_LIQUIDADO';

      const dataAjustadaISO = corrigirDatasDivergentesAutomaticamente
        ? item.dataVendaISO
        : ajustesPendentes.datasAjustadas?.[item.id];
      const dataVendaSistema = dataAjustadaISO || dataVendaSistemaOriginal;
      const dataAjustadaPendente =
        !jaLiquidado && !!dataAjustadaISO && dataAjustadaISO !== dataVendaSistemaOriginal;

      const comissaoAjustadaVal = atualizarComissaoParaValorPdf
        ? item.valorComissao
        : ajustesPendentes.comissoesAjustadas?.[item.id];
      const comissaoSistema =
        comissaoAjustadaVal !== undefined ? comissaoAjustadaVal : comissaoSistemaOriginal;
      const comissaoAjustadaPendente =
        !jaLiquidado &&
        comissaoAjustadaVal !== undefined &&
        Math.abs(comissaoAjustadaVal - comissaoSistemaOriginal) > 0.05;

      const baseAjustadaVal = ajustesPendentes.valoresBaseAjustados?.[item.id];
      const valorBaseSistema =
        baseAjustadaVal !== undefined ? baseAjustadaVal : valorBaseSistemaOriginal;
      const baseAjustadaPendente =
        !jaLiquidado &&
        baseAjustadaVal !== undefined &&
        Math.abs(baseAjustadaVal - valorBaseSistemaOriginal) > 0.05;

      if (jaLiquidado) {
        divergencias.push({
          tipo: 'PARCELA_JA_RECEBIDA',
          severidade: 'info',
          titulo: 'Parcela já recebida',
          descricao: res.motivo,
          valorPdf: formatarMoeda(res.valorPdf),
          valorSistema: celula?.numeroRelatorioRecebimento
            ? `Doc ${celula.numeroRelatorioRecebimento}`
            : 'Recebida',
        });

        return {
          itemPdf: item,
          vendaEncontrada,
          vendaSugerida: null,
          vinculoManual,
          mesChaveParcela,
          statusParcelaSistema: statusEfetivo,
          jaRecebidaSistema: true,
          comissaoSistemaOriginal,
          comissaoSistema: comissaoSistemaOriginal,
          comissaoFilhaSistema,
          comissaoEspelhoSistema,
          empresaMaeEspelhoId,
          temEspelhoMae,
          valorBaseSistemaOriginal,
          valorBaseSistema: valorBaseSistemaOriginal,
          dataVendaSistemaOriginal,
          dataVendaSistema: dataVendaSistemaOriginal,
          divergencias,
          statusConciliacao: 'JA_RECEBIDO',
          badgeStatus: 'IDENTIFICADA',
          podeMarcarRecebido: false,
          parentId: res.parentId,
          classificacao: res.classificacao,
          acaoRecomendada: res.acaoRecomendada,
          parcelasExistentes: res.parcelasExistentes,
          parcelaLabel: parcelaLabelFinal,
          motivoCruzamento: res.motivo,
          preSelecionar: false,
        };
      }

      // 1. Divergência de Valor da Comissão (bloqueia apenas esta linha até "Usar valor PDF" ou "Manter sistema")
      const difComissao = round2(item.valorComissao - comissaoSistema);
      const comissaoAceita = !!ajustesPendentes.divergenciasAceitas?.[`${item.id}_COMISSAO`];
      if (Math.abs(difComissao) > 0.05 && !comissaoAceita) {
        const detalheComposicao = temEspelhoMae
          ? ` (${obterNomeEmpresa(vendaEncontrada.empresaId)}: ${formatarMoeda(comissaoFilhaSistema)} + Dif. ${obterNomeEmpresa(empresaMaeEspelhoId)}: ${formatarMoeda(comissaoEspelhoSistema)})`
          : '';
        divergencias.push({
          tipo: 'VALOR_COMISSAO_DIVERGENTE',
          severidade: 'warning',
          titulo: 'Valor de comissão divergente',
          descricao: `PDF: ${formatarMoeda(item.valorComissao)} vs Sistema: ${formatarMoeda(comissaoSistemaOriginal)}${detalheComposicao} (${difComissao > 0 ? '+' : ''}${formatarMoeda(difComissao)}).`,
          valorPdf: formatarMoeda(item.valorComissao),
          valorSistema: formatarMoeda(comissaoSistemaOriginal),
          diferencaValor: difComissao,
        });
      }

      // 2. Divergência de Valor Base (Crédito)
      const difBase = round2(item.valorBase - valorBaseSistema);
      const baseAceita = !!ajustesPendentes.divergenciasAceitas?.[`${item.id}_BASE`];
      if (item.valorBase > 0 && valorBaseSistema > 0 && Math.abs(difBase) > 0.05 && !baseAceita) {
        divergencias.push({
          tipo: 'VALOR_BASE_DIVERGENTE',
          severidade: 'warning',
          titulo: 'Crédito (Valor Base) divergente',
          descricao: `PDF: ${formatarMoeda(item.valorBase)} vs Sistema: ${formatarMoeda(valorBaseSistemaOriginal)} (${difBase > 0 ? '+' : ''}${formatarMoeda(difBase)}).`,
          valorPdf: formatarMoeda(item.valorBase),
          valorSistema: formatarMoeda(valorBaseSistemaOriginal),
          diferencaValor: difBase,
        });
      }

      // 3. Diferença de Data da Venda — APENAS AVISO VISUAL NÃO BLOQUEANTE
      const dataAceita = !!ajustesPendentes.divergenciasAceitas?.[`${item.id}_DATA`];
      const avisoDataDivergente = Boolean(
        dataVendaSistema &&
          item.dataVendaISO &&
          dataVendaSistema !== item.dataVendaISO &&
          !dataAceita
      );
      if (avisoDataDivergente) {
        divergencias.push({
          tipo: 'DATA_VENDA_DIVERGENTE',
          severidade: 'info',
          titulo: 'Data de venda diferente (aviso)',
          descricao: `PDF: ${item.dataVendaBr} vs Sistema: ${formatarData(dataVendaSistemaOriginal)}. Aviso informativo — não bloqueia a baixa.`,
          valorPdf: item.dataVendaBr,
          valorSistema: formatarData(dataVendaSistemaOriginal),
        });
      }

      // 4. Contrato ou parcela cancelada/estornada
      const isCancelado =
        vendaEncontrada.statusCliente === 'Cancelado' ||
        statusEfetivo === 'Cancelada' ||
        statusEfetivo === 'Estornada';
      const canceladoAceito = !!ajustesPendentes.divergenciasAceitas?.[`${item.id}_CANCELADO`];
      if (isCancelado && !canceladoAceito) {
        divergencias.push({
          tipo: 'CONTRATO_CANCELADO',
          severidade: 'error',
          titulo: 'Contrato/Parcela cancelada',
          descricao: `No sistema consta como "${statusEfetivo}" (Cliente: ${vendaEncontrada.statusCliente}), mas há comissão no PDF.`,
          valorPdf: 'Comissão Ativa',
          valorSistema: statusEfetivo,
        });
      }

      const temDivergenciaBloqueante = divergencias.some(
        (d) =>
          d.tipo === 'VALOR_COMISSAO_DIVERGENTE' ||
          d.tipo === 'VALOR_BASE_DIVERGENTE' ||
          d.tipo === 'CONTRATO_CANCELADO'
      );

      const elegivelConfirmacao =
        res.classificacao === 'BAIXA_TOTAL' &&
        Boolean(res.parentId) &&
        !temDivergenciaBloqueante &&
        (!isCancelado || canceladoAceito);

      return {
        itemPdf: item,
        vendaEncontrada,
        vendaSugerida: null,
        vinculoManual,
        mesChaveParcela,
        statusParcelaSistema: statusEfetivo,
        jaRecebidaSistema: false,
        comissaoSistemaOriginal,
        comissaoSistema,
        comissaoFilhaSistema,
        comissaoEspelhoSistema,
        empresaMaeEspelhoId,
        temEspelhoMae,
        valorBaseSistemaOriginal,
        valorBaseSistema,
        dataVendaSistemaOriginal,
        dataVendaSistema,
        dataAjustadaPendente,
        comissaoAjustadaPendente,
        baseAjustadaPendente,
        avisoDataDivergente,
        divergencias,
        statusConciliacao: temDivergenciaBloqueante ? 'DIVERGENTE' : 'OK',
        badgeStatus: temDivergenciaBloqueante ? 'DIVERGENTE' : 'IDENTIFICADA',
        podeMarcarRecebido: elegivelConfirmacao,
        parentId: res.parentId,
        classificacao: res.classificacao,
        acaoRecomendada: res.acaoRecomendada,
        parcelasExistentes: res.parcelasExistentes,
        parcelaLabel: parcelaLabelFinal,
        motivoCruzamento: res.motivo,
        preSelecionar: elegivelConfirmacao,
      };
    });
  }, [
    dadosPdf,
    resultadoReconciliacao,
    vendasEspelhoPorOrigemId,
    ajustesPendentes,
    corrigirDatasDivergentesAutomaticamente,
    atualizarComissaoParaValorPdf,
    obterNomeEmpresa,
  ]);

  // Pré-seleciona automaticamente as parcelas prontas (Identificadas e sem divergência pendente), sem colisão de parentId
  const idsElegiveisPadrao = useMemo(() => {
    const parentIdsUsados = new Set<string>();
    const selecionados: string[] = [];
    for (const ic of itensConciliados) {
      if (!ic.podeMarcarRecebido || ic.jaRecebidaSistema || !ic.parentId) continue;
      if (parentIdsUsados.has(ic.parentId)) continue;
      parentIdsUsados.add(ic.parentId);
      selecionados.push(ic.itemPdf.id);
    }
    return selecionados;
  }, [itensConciliados]);

  useEffect(() => {
    if (!dadosPdf) return;
    setItensSelecionados(idsElegiveisPadrao);
  }, [dadosPdf, idsElegiveisPadrao]);

  // Validação de colisão de parentId no mesmo clique
  const validacaoSelecao = useMemo(() => {
    const selecionadosAtuais = itensConciliados.filter((i) =>
      itensSelecionados.includes(i.itemPdf.id)
    );
    return validarSelecaoConfirmacao(selecionadosAtuais);
  }, [itensConciliados, itensSelecionados]);

  // ──────────────────────────────────────────────────────────
  // Resumo consolidado (Empresa + Vendedor + Pendências)
  // ──────────────────────────────────────────────────────────

  const resumo = useMemo(() => {
    const totalItens = itensConciliados.length;
    const totalValorPdf = itensConciliados.reduce((acc, i) => acc + i.itemPdf.valorComissao, 0);
    const totalBasePdf = itensConciliados.reduce((acc, i) => acc + i.itemPdf.valorBase, 0);

    const qtdIdentificada = itensConciliados.filter((i) => i.badgeStatus === 'IDENTIFICADA').length;
    const qtdDivergente = itensConciliados.filter((i) => i.badgeStatus === 'DIVERGENTE').length;
    const qtdNaoEncontrada = itensConciliados.filter(
      (i) => i.badgeStatus === 'NAO_ENCONTRADA'
    ).length;
    const qtdJaRecebido = itensConciliados.filter((i) => i.jaRecebidaSistema).length;
    const totalPendencias = qtdDivergente + qtdNaoEncontrada;

    const selecionadosValidos = itensConciliados.filter(
      (i) =>
        itensSelecionados.includes(i.itemPdf.id) &&
        i.podeMarcarRecebido &&
        !i.jaRecebidaSistema
    );
    const valorSelecionado = selecionadosValidos.reduce(
      (acc, i) => acc + i.itemPdf.valorComissao,
      0
    );

    const mapaEmpresas = new Map<
      string,
      {
        id: string;
        nome: string;
        cor: string;
        qtd: number;
        qtdRecebidos: number;
        valorComissaoFilha: number;
        valorDiferencialMae: number;
        valorDiferencialRecebidoMae: number;
        valorComissaoPdfBruto: number;
        valorBase: number;
      }
    >();

    const obterOuCriarEmp = (empId: string) => {
      let item = mapaEmpresas.get(empId);
      if (!item) {
        item = {
          id: empId,
          nome: obterNomeEmpresa(empId),
          cor: obterCorEmpresa(empId),
          qtd: 0,
          qtdRecebidos: 0,
          valorComissaoFilha: 0,
          valorDiferencialMae: 0,
          valorDiferencialRecebidoMae: 0,
          valorComissaoPdfBruto: 0,
          valorBase: 0,
        };
        mapaEmpresas.set(empId, item);
      }
      return item;
    };

    const mapaVendedores = new Map<
      string,
      {
        chave: string;
        vendedorNome: string;
        empresaId: string;
        empresaNome: string;
        qtd: number;
        comissaoFilha: number;
        diferencialMae: number;
        totalPdf: number;
      }
    >();

    for (const ic of itensConciliados) {
      const vendaRef = ic.vendaEncontrada || ic.vendaSugerida;
      if (!vendaRef) continue;

      const empId = vendaRef.empresaId || 'emp_vertex';
      const empNome = obterNomeEmpresa(empId);
      const empResumo = obterOuCriarEmp(empId);
      const difMae =
        ic.temEspelhoMae && ic.comissaoEspelhoSistema && ic.comissaoEspelhoSistema > 0
          ? ic.comissaoEspelhoSistema
          : 0;
      const parteFilha = Number(Math.max(0, ic.itemPdf.valorComissao - difMae).toFixed(2));

      empResumo.qtd += 1;
      if (ic.jaRecebidaSistema) empResumo.qtdRecebidos += 1;
      empResumo.valorComissaoFilha = Number((empResumo.valorComissaoFilha + parteFilha).toFixed(2));
      empResumo.valorDiferencialMae = Number((empResumo.valorDiferencialMae + difMae).toFixed(2));
      empResumo.valorComissaoPdfBruto = Number(
        (empResumo.valorComissaoPdfBruto + ic.itemPdf.valorComissao).toFixed(2)
      );
      empResumo.valorBase = Number((empResumo.valorBase + ic.itemPdf.valorBase).toFixed(2));

      if (difMae > 0 && ic.empresaMaeEspelhoId && ic.empresaMaeEspelhoId !== empId) {
        const mae = obterOuCriarEmp(ic.empresaMaeEspelhoId);
        mae.valorDiferencialRecebidoMae = Number(
          (mae.valorDiferencialRecebidoMae + difMae).toFixed(2)
        );
      }

      if (ic.vendaEncontrada) {
        const vendNome = ic.vendaEncontrada.vendedorNome?.trim() || 'Sem vendedor';
        const chaveVend = `${empId}__${vendNome}`;
        const vAtual = mapaVendedores.get(chaveVend) || {
          chave: chaveVend,
          vendedorNome: vendNome,
          empresaId: empId,
          empresaNome: empNome,
          qtd: 0,
          comissaoFilha: 0,
          diferencialMae: 0,
          totalPdf: 0,
        };
        vAtual.qtd += 1;
        vAtual.comissaoFilha = Number((vAtual.comissaoFilha + parteFilha).toFixed(2));
        vAtual.diferencialMae = Number((vAtual.diferencialMae + difMae).toFixed(2));
        vAtual.totalPdf = Number((vAtual.totalPdf + ic.itemPdf.valorComissao).toFixed(2));
        mapaVendedores.set(chaveVend, vAtual);
      }
    }

    const porEmpresa = Array.from(mapaEmpresas.values()).sort(
      (a, b) =>
        b.valorComissaoFilha +
        b.valorDiferencialRecebidoMae -
        (a.valorComissaoFilha + a.valorDiferencialRecebidoMae)
    );
    const porVendedor = Array.from(mapaVendedores.values()).sort(
      (a, b) => b.totalPdf - a.totalPdf
    );

    const isRelatorioProcessado =
      !!relatorioAtivoObj?.processado || (totalItens > 0 && qtdJaRecebido === totalItens);
    const isRelatorioBaixaParcial =
      !isRelatorioProcessado &&
      (qtdJaRecebido > 0 || relatorioAtivoObj?.statusConciliacao === 'parcial');
    const rotuloStatusRelatorio: RotuloStatusBaixaRelatorio = isRelatorioProcessado
      ? 'Baixa Completa'
      : isRelatorioBaixaParcial
        ? 'Baixa Parcial'
        : 'Pendente';

    return {
      totalItens,
      totalValorPdf,
      totalBasePdf,
      qtdIdentificada,
      qtdDivergente,
      qtdNaoEncontrada,
      qtdJaRecebido,
      totalPendencias,
      qtdSelecionados: selecionadosValidos.length,
      valorSelecionado,
      porEmpresa,
      porVendedor,
      isRelatorioProcessado,
      isRelatorioBaixaParcial,
      rotuloStatusRelatorio,
    };
  }, [
    itensConciliados,
    itensSelecionados,
    obterNomeEmpresa,
    obterCorEmpresa,
    relatorioAtivoObj,
  ]);

  // ──────────────────────────────────────────────────────────
  // Filtros e agrupamentos do Passo 2
  // ──────────────────────────────────────────────────────────

  const itensFiltrados = useMemo(() => {
    const termoNorm = normalizarTextoBusca(buscaDentroPdf);
    const termoDigitos = buscaDentroPdf.replace(/\D/g, '').replace(/^0+/, '');
    const termoEhApenasCodigo = /^[\d.\-/\s]+$/.test(buscaDentroPdf.trim());

    return itensConciliados.filter((i) => {
      if (filtroBadge !== 'TODOS' && i.badgeStatus !== filtroBadge) return false;
      if (filtroEmpresa !== 'TODAS') {
        const vendaRef = i.vendaEncontrada || i.vendaSugerida;
        const empId = vendaRef ? vendaRef.empresaId || 'emp_vertex' : 'SEM_EMPRESA';
        if (empId !== filtroEmpresa) return false;
      }
      if (termoNorm) {
        const vendaVinculada = i.vendaEncontrada;
        const contratoNorm = normalizarCodigoContrato(i.itemPdf.contrato);
        const pacVendaNorm = normalizarCodigoContrato(vendaVinculada?.pac);

        const camposTexto = normalizarTextoBusca(
          [
            i.itemPdf.contrato,
            vendaVinculada?.pac,
            vendaVinculada?.cliente,
            vendaVinculada?.vendedorNome,
            vendaVinculada?.tabela,
            vendaVinculada?.administradoraNome,
            i.itemPdf.grupo,
            i.itemPdf.cota,
            i.itemPdf.grupo && i.itemPdf.cota ? `${i.itemPdf.grupo}/${i.itemPdf.cota}` : '',
            i.itemPdf.descricao,
            i.itemPdf.numDoc,
            `p${i.itemPdf.parcela}`,
          ]
            .filter(Boolean)
            .join(' ')
        );

        const bateTexto = camposTexto.includes(termoNorm);
        const bateDigitos =
          termoEhApenasCodigo &&
          termoDigitos.length >= 3 &&
          (contratoNorm.includes(termoDigitos) || pacVendaNorm.includes(termoDigitos));
        if (!bateTexto && !bateDigitos) return false;
      }
      return true;
    });
  }, [itensConciliados, filtroBadge, filtroEmpresa, buscaDentroPdf]);

  // Agrupamento hierárquico: Empresa -> Vendedor (PADRÃO)
  const gruposEmpresaVendedor = useMemo(() => {
    const naoEncontrados: ItemConciliacao[] = [];
    const mapaEmp = new Map<
      string,
      {
        empresaId: string;
        empresaNome: string;
        cor: string;
        qtd: number;
        qtdPendencias: number;
        comissaoFilha: number;
        diferencialMae: number;
        totalPdf: number;
        vendedoresMap: Map<
          string,
          {
            vendedorNome: string;
            qtd: number;
            qtdPendencias: number;
            comissaoFilha: number;
            diferencialMae: number;
            totalPdf: number;
            itens: ItemConciliacao[];
          }
        >;
      }
    >();

    for (const ic of itensFiltrados) {
      if (!ic.vendaEncontrada) {
        naoEncontrados.push(ic);
        continue;
      }
      const empId = ic.vendaEncontrada.empresaId || 'emp_vertex';
      const vendNome = ic.vendaEncontrada.vendedorNome?.trim() || 'Sem vendedor';
      const difMae =
        ic.temEspelhoMae && ic.comissaoEspelhoSistema && ic.comissaoEspelhoSistema > 0
          ? ic.comissaoEspelhoSistema
          : 0;
      const parteFilha = Number(Math.max(0, ic.itemPdf.valorComissao - difMae).toFixed(2));
      const isPend = ic.badgeStatus !== 'IDENTIFICADA';

      let empGrupo = mapaEmp.get(empId);
      if (!empGrupo) {
        empGrupo = {
          empresaId: empId,
          empresaNome: obterNomeEmpresa(empId),
          cor: obterCorEmpresa(empId),
          qtd: 0,
          qtdPendencias: 0,
          comissaoFilha: 0,
          diferencialMae: 0,
          totalPdf: 0,
          vendedoresMap: new Map(),
        };
        mapaEmp.set(empId, empGrupo);
      }

      empGrupo.qtd += 1;
      if (isPend) empGrupo.qtdPendencias += 1;
      empGrupo.comissaoFilha = Number((empGrupo.comissaoFilha + parteFilha).toFixed(2));
      empGrupo.diferencialMae = Number((empGrupo.diferencialMae + difMae).toFixed(2));
      empGrupo.totalPdf = Number((empGrupo.totalPdf + ic.itemPdf.valorComissao).toFixed(2));

      let vendGrupo = empGrupo.vendedoresMap.get(vendNome);
      if (!vendGrupo) {
        vendGrupo = {
          vendedorNome: vendNome,
          qtd: 0,
          qtdPendencias: 0,
          comissaoFilha: 0,
          diferencialMae: 0,
          totalPdf: 0,
          itens: [],
        };
        empGrupo.vendedoresMap.set(vendNome, vendGrupo);
      }
      vendGrupo.qtd += 1;
      if (isPend) vendGrupo.qtdPendencias += 1;
      vendGrupo.comissaoFilha = Number((vendGrupo.comissaoFilha + parteFilha).toFixed(2));
      vendGrupo.diferencialMae = Number((vendGrupo.diferencialMae + difMae).toFixed(2));
      vendGrupo.totalPdf = Number((vendGrupo.totalPdf + ic.itemPdf.valorComissao).toFixed(2));
      vendGrupo.itens.push(ic);
    }

    const empresasList = Array.from(mapaEmp.values())
      .map((emp) => ({
        ...emp,
        vendedores: Array.from(emp.vendedoresMap.values()).sort((a, b) => b.totalPdf - a.totalPdf),
      }))
      .sort((a, b) => b.totalPdf - a.totalPdf);

    return { naoEncontrados, empresasList };
  }, [itensFiltrados, obterNomeEmpresa, obterCorEmpresa]);

  // Agrupamento: Por Vendedor
  const gruposPorVendedor = useMemo(() => {
    const naoEncontrados: ItemConciliacao[] = [];
    const mapaVend = new Map<
      string,
      {
        vendedorNome: string;
        empresasNomes: Set<string>;
        qtd: number;
        qtdPendencias: number;
        comissaoFilha: number;
        diferencialMae: number;
        totalPdf: number;
        itens: ItemConciliacao[];
      }
    >();

    for (const ic of itensFiltrados) {
      if (!ic.vendaEncontrada) {
        naoEncontrados.push(ic);
        continue;
      }
      const vendNome = ic.vendaEncontrada.vendedorNome?.trim() || 'Sem vendedor';
      const empNome = obterNomeEmpresa(ic.vendaEncontrada.empresaId);
      const difMae =
        ic.temEspelhoMae && ic.comissaoEspelhoSistema && ic.comissaoEspelhoSistema > 0
          ? ic.comissaoEspelhoSistema
          : 0;
      const parteFilha = Number(Math.max(0, ic.itemPdf.valorComissao - difMae).toFixed(2));
      const isPend = ic.badgeStatus !== 'IDENTIFICADA';

      let g = mapaVend.get(vendNome);
      if (!g) {
        g = {
          vendedorNome: vendNome,
          empresasNomes: new Set<string>(),
          qtd: 0,
          qtdPendencias: 0,
          comissaoFilha: 0,
          diferencialMae: 0,
          totalPdf: 0,
          itens: [],
        };
        mapaVend.set(vendNome, g);
      }
      g.empresasNomes.add(empNome);
      g.qtd += 1;
      if (isPend) g.qtdPendencias += 1;
      g.comissaoFilha = Number((g.comissaoFilha + parteFilha).toFixed(2));
      g.diferencialMae = Number((g.diferencialMae + difMae).toFixed(2));
      g.totalPdf = Number((g.totalPdf + ic.itemPdf.valorComissao).toFixed(2));
      g.itens.push(ic);
    }

    const lista = Array.from(mapaVend.values())
      .map((g) => ({ ...g, empresasLista: Array.from(g.empresasNomes) }))
      .sort((a, b) => b.totalPdf - a.totalPdf);

    return { naoEncontrados, lista };
  }, [itensFiltrados, obterNomeEmpresa]);

  // ──────────────────────────────────────────────────────────
  // Upload de PDF, SHA-256 e Supabase Storage
  // ──────────────────────────────────────────────────────────

  const detectarAdministradoraPorNome = useCallback(
    (nomePN?: string): string => {
      if (!nomePN || administradorasAtivas.length === 0) return '';
      const norm = normalizarTextoBusca(nomePN);
      const match = administradorasAtivas.find((a) => {
        const admNorm = normalizarTextoBusca(a.nome);
        return admNorm && (norm.includes(admNorm) || admNorm.includes(norm));
      });
      return match?.id || '';
    },
    [administradorasAtivas]
  );

  const aplicarDadosExtraidos = async (
    dados: DadosRelatorioPDF,
    origemNome: string,
    arquivoMeta?: {
      hash?: string;
      tamanhoBytes?: number;
      storageBucket?: string;
      storagePath?: string;
    }
  ) => {
    const numDoc =
      (dados.numeroDocumento || dados.itens[0]?.numDoc || '').trim() ||
      (origemNome && origemNome !== 'Texto Colado Manualmente'
        ? origemNome.replace(/\.pdf$/i, '').trim()
        : '') ||
      'S/N';
    const rawDataRec =
      dados.itens[0]?.dataRelatorioISO ||
      dados.dataGeracaoISO ||
      '';
    const dataRec = /^\d{4}-\d{2}-\d{2}$/.test(rawDataRec)
      ? rawDataRec
      : new Date().toISOString().split('T')[0];
    const compDetectada = dataRec.slice(0, 7) || obterMesAtualYM();

    const existente = relatoriosSalvosVisiveis.find(
      (r) =>
        (arquivoMeta?.hash && r.arquivoHash === arquivoMeta.hash) ||
        (numDoc !== 'S/N' && r.numeroDocumento === numDoc) ||
        (r.nomeArquivo === origemNome && Math.abs(r.totalLiquido - (dados.totalLiquido ?? 0)) < 0.05)
    );

    const vinculosIniciais = existente?.vinculosManuais || {};
    const ajustesIniciais: AjustesPendentesRelatorioPDF = existente?.ajustesPendentes || {
      datasAjustadas: {},
      comissoesAjustadas: {},
      valoresBaseAjustados: {},
      divergenciasAceitas: {},
    };
    const nfInicial = existente?.notaFiscalInput || '';
    const admIdInicial =
      administradoraIdInput ||
      existente?.administradoraId ||
      detectarAdministradoraPorNome(dados.nomePN);
    const admNomeInicial = obterNomeAdministradora(
      admIdInicial,
      existente?.administradoraNome || dados.nomePN
    );
    const idRelatorio =
      existente?.id ||
      (numDoc !== 'S/N' ? `rel_pdf_${numDoc.replace(/\D/g, '')}` : `rel_pdf_${Date.now()}`);

    setRelatorioAtivoId(idRelatorio);
    setDadosPdf(dados);
    setNomeArquivo(origemNome);
    setNumeroRelatorioInput(numDoc);
    setDataRelatorioInput(existente?.dataRecebimentoInput || dataRec);
    setCompetenciaInput(existente?.competencia || compDetectada);
    setAdministradoraIdInput(admIdInicial);
    setNotaFiscalInput(nfInicial);
    setVinculosManuais(vinculosIniciais);
    setAjustesPendentes(ajustesIniciais);
    setFiltroBadge('TODOS');
    setFiltroEmpresa('TODAS');
    setBuscaDentroPdf('');
    setMensagemSucessoLocal('');

    const novoCadastro: RelatorioComissaoPdfRegistro = {
      id: idRelatorio,
      nomeArquivo: origemNome,
      numeroDocumento: numDoc,
      codigoPN: dados.codigoPN,
      nomePN: dados.nomePN,
      cnpj: dados.cnpj,
      dataGeracaoISO: dados.dataGeracaoISO,
      dataGeracaoBr: dados.dataGeracaoBr,
      dataRecebimentoInput: existente?.dataRecebimentoInput || dataRec,
      notaFiscalInput: nfInicial,
      totalValorBase:
        dados.totalValorBase || dados.itens.reduce((acc, i) => acc + i.valorBase, 0),
      totalLiquido:
        dados.totalLiquido || dados.itens.reduce((acc, i) => acc + i.valorComissao, 0),
      qtdItens: dados.itens.length,
      dadosPdf: dados,
      vinculosManuais: vinculosIniciais,
      ajustesPendentes: ajustesIniciais,
      processado: existente?.processado || false,
      dataProcessamento: existente?.dataProcessamento,
      empresaId: empresaAtivaId || usuarioLogado?.empresaId || existente?.empresaId,
      administradoraId: admIdInicial || undefined,
      administradoraNome: admNomeInicial !== 'Não informada' ? admNomeInicial : undefined,
      competencia: existente?.competencia || compDetectada,
      usuarioId: usuarioLogado?.id || existente?.usuarioId,
      usuarioNome: usuarioLogado?.nome || existente?.usuarioNome,
      arquivoHash: arquivoMeta?.hash || existente?.arquivoHash,
      arquivoTamanhoBytes: arquivoMeta?.tamanhoBytes ?? existente?.arquivoTamanhoBytes,
      storageBucket:
        arquivoMeta?.storageBucket || existente?.storageBucket || STORAGE_BUCKET_RELATORIOS_PDF,
      storagePath: arquivoMeta?.storagePath || existente?.storagePath,
      statusConciliacao: existente?.processado
        ? 'conciliado'
        : existente?.statusConciliacao || 'pendente',
      createdAt: existente?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const listaAtualizada = await salvarRelatorioPdfSupabase(novoCadastro);
    setRelatoriosSalvos(listaAtualizada);
    setPassoAtivo(2);
  };

  const handleUploadArquivo = async (file: File) => {
    setErroLeitura('');
    setMensagemSucessoLocal('');
    setAlertaDuplicado(null);
    setCarregando(true);
    setStorageUpload({ status: 'uploading', tamanhoBytes: file.size });

    try {
      // 1. Calcula SHA-256 e alerta se já existe relatório com o mesmo hash
      const hash = await calcularHashArquivoPdf(file);
      const duplicado = relatoriosSalvosVisiveis.find((r) => r.arquivoHash && r.arquivoHash === hash);
      if (duplicado) {
        setAlertaDuplicado(duplicado);
      }

      // 2. Extrai os itens do PDF
      const dados = await extrairDadosRelatorioPDF(file);
      if (dados.itens.length === 0) {
        setStorageUpload({ status: 'idle', hash, tamanhoBytes: file.size });
        setErroLeitura(
          'Não foi possível identificar linhas de contratos automaticamente neste PDF. Você pode usar a opção "Colar texto do relatório" abaixo.'
        );
        setMostrarColarTexto(true);
        return;
      }

      // 3. Envia o arquivo PDF original para o Supabase Storage
      const dataRec =
        dados.itens[0]?.dataRelatorioISO ||
        dados.dataGeracaoISO ||
        new Date().toISOString().split('T')[0];
      const compUpload = competenciaInput || dataRec.slice(0, 7) || obterMesAtualYM();
      const admIdUpload = administradoraIdInput || detectarAdministradoraPorNome(dados.nomePN);

      const uploadRes = await uploadRelatorioPdfStorage(file, {
        empresaId: empresaAtivaId || usuarioLogado?.empresaId || 'geral',
        competencia: compUpload,
        administradoraId: admIdUpload || undefined,
        numeroDocumento: dados.numeroDocumento || dados.itens[0]?.numDoc,
        hash,
      });

      setStorageUpload({
        status: uploadRes.ok ? 'ok' : 'erro',
        bucket: uploadRes.bucket,
        path: uploadRes.ok ? uploadRes.path : undefined,
        hash,
        tamanhoBytes: file.size,
        erro: uploadRes.ok ? undefined : uploadRes.erro,
      });

      await aplicarDadosExtraidos(dados, file.name, {
        hash,
        tamanhoBytes: file.size,
        storageBucket: uploadRes.bucket,
        storagePath: uploadRes.ok ? uploadRes.path : undefined,
      });
      setMostrarColarTexto(false);
    } catch (err: any) {
      console.error('Erro ao processar PDF:', err);
      setStorageUpload({ status: 'erro', erro: err?.message });
      setErroLeitura('Erro ao ler o arquivo PDF. Tente novamente ou use "Colar texto do relatório".');
      setMostrarColarTexto(true);
    } finally {
      setCarregando(false);
    }
  };

  const handleProcessarTextoManual = async () => {
    if (!textoManualInput.trim()) return;
    setErroLeitura('');
    setMensagemSucessoLocal('');
    setAlertaDuplicado(null);
    const dados = analisarTextoRelatorioPDF(textoManualInput);
    if (dados.itens.length === 0) {
      setErroLeitura(
        'Nenhuma linha no padrão do Relatório de Comissão foi encontrada no texto informado.'
      );
      return;
    }
    setStorageUpload({ status: 'idle' });
    await aplicarDadosExtraidos(dados, 'Texto Colado Manualmente');
    setMostrarColarTexto(false);
  };

  // ──────────────────────────────────────────────────────────
  // Ações de conciliação (vínculo, ajuste 1-clique, próxima pendência)
  // ──────────────────────────────────────────────────────────

  const handleVincularContratoManual = (itemId: string, venda: LancamentoVenda | null) => {
    const itemAtual = itensConciliados.find((i) => i.itemPdf.id === itemId);
    if (itemAtual?.jaRecebidaSistema) return;

    setAvisoColisaoParentId('');
    setVinculosManuais((prev) => {
      const copia = { ...prev };
      if (venda) copia[itemId] = venda.id;
      else delete copia[itemId];
      atualizarCadastroRelatorioAtivo({ vinculosManuais: copia });
      return copia;
    });
  };

  const handleVincularRegistroPaiManual = (
    itemId: string,
    candidato: RegistroPaiCandidato | null
  ) => {
    setAvisoColisaoParentId('');
    setVinculosManuais((prev) => {
      const copia = { ...prev };
      if (candidato) copia[itemId] = candidato.parentId;
      else delete copia[itemId];
      atualizarCadastroRelatorioAtivo({ vinculosManuais: copia });
      return copia;
    });
  };

  const handleUsarValorPdfItem = (ic: ItemConciliacao) => {
    if (ic.jaRecebidaSistema || resumo.isRelatorioProcessado) return;
    const id = ic.itemPdf.id;
    const temDivComissao = ic.divergencias.some((d) => d.tipo === 'VALOR_COMISSAO_DIVERGENTE');
    const temDivBase = ic.divergencias.some((d) => d.tipo === 'VALOR_BASE_DIVERGENTE');

    setAjustesPendentes((prev) => {
      const novo: AjustesPendentesRelatorioPDF = {
        ...prev,
        comissoesAjustadas: temDivComissao
          ? { ...(prev.comissoesAjustadas || {}), [id]: ic.itemPdf.valorComissao }
          : prev.comissoesAjustadas,
        valoresBaseAjustados: temDivBase
          ? { ...(prev.valoresBaseAjustados || {}), [id]: ic.itemPdf.valorBase }
          : prev.valoresBaseAjustados,
      };
      atualizarCadastroRelatorioAtivo({ ajustesPendentes: novo });
      return novo;
    });
  };

  const handleManterSistemaItem = (ic: ItemConciliacao) => {
    if (ic.jaRecebidaSistema || resumo.isRelatorioProcessado) return;
    const id = ic.itemPdf.id;
    const novosAceites = { ...(ajustesPendentes.divergenciasAceitas || {}) };
    for (const d of ic.divergencias) {
      if (d.tipo === 'VALOR_COMISSAO_DIVERGENTE') novosAceites[`${id}_COMISSAO`] = true;
      if (d.tipo === 'VALOR_BASE_DIVERGENTE') novosAceites[`${id}_BASE`] = true;
      if (d.tipo === 'CONTRATO_CANCELADO') novosAceites[`${id}_CANCELADO`] = true;
    }
    setAjustesPendentes((prev) => {
      const novo: AjustesPendentesRelatorioPDF = {
        ...prev,
        divergenciasAceitas: novosAceites,
      };
      atualizarCadastroRelatorioAtivo({ ajustesPendentes: novo });
      return novo;
    });
  };

  const handleAjustarDataRascunho = (itemId: string, novaDataISO: string, jaRecebida?: boolean) => {
    if (jaRecebida || !novaDataISO || resumo.isRelatorioProcessado) return;
    setAjustesPendentes((prev) => {
      const novo: AjustesPendentesRelatorioPDF = {
        ...prev,
        datasAjustadas: { ...(prev.datasAjustadas || {}), [itemId]: novaDataISO },
      };
      atualizarCadastroRelatorioAtivo({ ajustesPendentes: novo });
      return novo;
    });
  };

  const handleResolverTodasDivergenciasValor = () => {
    const novasComissoes = { ...(ajustesPendentes.comissoesAjustadas || {}) };
    const novasBases = { ...(ajustesPendentes.valoresBaseAjustados || {}) };
    const novosAceites = { ...(ajustesPendentes.divergenciasAceitas || {}) };
    const novosVinculos = { ...vinculosManuais };

    for (const ic of itensConciliados) {
      if (ic.jaRecebidaSistema) continue;
      const id = ic.itemPdf.id;
      if (!ic.vendaEncontrada && ic.vendaSugerida) {
        novosVinculos[id] = ic.vendaSugerida.id;
      }
      for (const div of ic.divergencias) {
        if (div.tipo === 'VALOR_COMISSAO_DIVERGENTE') {
          novasComissoes[id] = ic.itemPdf.valorComissao;
        } else if (div.tipo === 'VALOR_BASE_DIVERGENTE') {
          novasBases[id] = ic.itemPdf.valorBase;
        } else if (div.tipo === 'CONTRATO_CANCELADO') {
          novosAceites[`${id}_CANCELADO`] = true;
        }
      }
    }

    const novoAjustes: AjustesPendentesRelatorioPDF = {
      ...ajustesPendentes,
      comissoesAjustadas: novasComissoes,
      valoresBaseAjustados: novasBases,
      divergenciasAceitas: novosAceites,
    };

    setVinculosManuais(novosVinculos);
    setAjustesPendentes(novoAjustes);
    atualizarCadastroRelatorioAtivo({
      vinculosManuais: novosVinculos,
      ajustesPendentes: novoAjustes,
    });
    setAnchorOpcoesAvancadas(null);
  };

  const handleIrParaProximaPendencia = () => {
    const primeiraPendencia =
      itensConciliados.find((i) => i.badgeStatus === 'NAO_ENCONTRADA') ||
      itensConciliados.find((i) => i.badgeStatus === 'DIVERGENTE');
    if (!primeiraPendencia) return;

    setAbaPrincipal('conferencia');
    setPassoAtivo(2);
    setBuscaDentroPdf('');
    setFiltroEmpresa('TODAS');
    setFiltroBadge(primeiraPendencia.badgeStatus);
    setGruposRecolhidos({});

    const targetId = primeiraPendencia.itemPdf.id;
    setItemDestacadoId(targetId);

    setTimeout(() => {
      const el = rowRefs.current[targetId];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);

    setTimeout(() => {
      setItemDestacadoId((prev) => (prev === targetId ? null : prev));
    }, 2600);
  };

  const handleToggleItem = (id: string) => {
    const item = itensConciliados.find((i) => i.itemPdf.id === id);
    if (!item || !item.podeMarcarRecebido || item.jaRecebidaSistema) return;

    setItensSelecionados((prev) => {
      if (prev.includes(id)) {
        setAvisoColisaoParentId('');
        return prev.filter((x) => x !== id);
      }

      // Bloqueia marcar duas linhas apontando para o mesmo parentId no mesmo clique
      if (item.parentId) {
        const conflito = itensConciliados.find(
          (outro) =>
            outro.itemPdf.id !== id &&
            prev.includes(outro.itemPdf.id) &&
            outro.parentId === item.parentId
        );
        if (conflito) {
          setAvisoColisaoParentId(
            `Conflito de parent_id (${item.parentId}): não é permitido confirmar duas linhas da mesma parcela no mesmo clique. Confirme uma por vez para recalcular o saldo da tabela filha.`
          );
          return prev;
        }
      }

      setAvisoColisaoParentId('');
      return [...prev, id];
    });
  };

  const handleToggleTodosGrupo = (itensGrupo: ItemConciliacao[], marcar: boolean) => {
    const idsValidos = itensGrupo
      .filter((i) => i.podeMarcarRecebido && !i.jaRecebidaSistema)
      .map((i) => i.itemPdf.id);
    if (marcar) {
      setItensSelecionados((prev) => {
        const proxima = [...prev];
        const parentIdsUsados = new Set<string>(
          itensConciliados
            .filter((i) => prev.includes(i.itemPdf.id) && i.parentId)
            .map((i) => i.parentId!)
        );
        let ignorouColisao = false;
        for (const ic of itensGrupo) {
          if (!ic.podeMarcarRecebido || ic.jaRecebidaSistema) continue;
          if (proxima.includes(ic.itemPdf.id)) continue;
          if (ic.parentId && parentIdsUsados.has(ic.parentId)) {
            ignorouColisao = true;
            continue;
          }
          if (ic.parentId) parentIdsUsados.add(ic.parentId);
          proxima.push(ic.itemPdf.id);
        }
        if (ignorouColisao) {
          setAvisoColisaoParentId(
            'Algumas linhas apontando para o mesmo parent_id não foram marcadas juntas. Confirme uma linha por parcela de cada vez.'
          );
        } else {
          setAvisoColisaoParentId('');
        }
        return proxima;
      });
    } else {
      setAvisoColisaoParentId('');
      setItensSelecionados((prev) => prev.filter((id) => !idsValidos.includes(id)));
    }
  };

  // ──────────────────────────────────────────────────────────
  // Confirmação de Baixa em Lote (Baixa Parcial ou Baixa Completa do Relatório + Espelho Mãe-Filha)
  // ──────────────────────────────────────────────────────────

  const handleConfirmarBaixaEmLote = async () => {
    const selecionados = itensConciliados.filter(
      (i) =>
        itensSelecionados.includes(i.itemPdf.id) &&
        i.podeMarcarRecebido &&
        !i.jaRecebidaSistema &&
        i.vendaEncontrada &&
        i.mesChaveParcela &&
        i.parentId
    );

    if (selecionados.length === 0) return;

    // Bloqueia confirmação simultânea de duas linhas apontando para o mesmo parentId no mesmo clique
    const validacao = validarSelecaoConfirmacao(selecionados);
    if (!validacao.valido) {
      const msgColisao =
        validacao.mensagemErro ||
        'Conflito de parent_id: duas linhas selecionadas apontam para a mesma parcela.';
      setAvisoColisaoParentId(msgColisao);
      setErroLeitura(msgColisao);
      return;
    }

    setSalvando(true);
    setErroLeitura('');
    setAvisoColisaoParentId('');
    try {
      const mapaPrincipais = new Map<string, LancamentoVenda>();
      const mapaEspelhos = new Map<string, LancamentoVenda>();
      let qtdParcelasBaixadas = 0;

      const numRelatorioFinal =
        numeroRelatorioInput.trim() || dadosPdf?.numeroDocumento || 'S/N';
      const dataRelatorioFinal =
        dataRelatorioInput ||
        dadosPdf?.itens?.[0]?.dataRelatorioISO ||
        new Date().toISOString().split('T')[0];

      for (const itemConc of selecionados) {
        const vendaBase =
          mapaPrincipais.get(itemConc.vendaEncontrada!.id) || itemConc.vendaEncontrada!;

        const mesChave = itemConc.mesChaveParcela!;
        const celulaAtual = vendaBase.projecaoMensal[mesChave];
        if (!celulaAtual || celulaAtual.recebida) continue;

        const idItem = itemConc.itemPdf.id;
        const comissaoAjustadaItem = ajustesPendentes.comissoesAjustadas?.[idItem];
        const difEspelhoItem =
          itemConc.temEspelhoMae && itemConc.comissaoEspelhoSistema
            ? itemConc.comissaoEspelhoSistema
            : 0;
        const valorAlvoTotal =
          comissaoAjustadaItem !== undefined
            ? comissaoAjustadaItem
            : atualizarComissaoParaValorPdf
            ? itemConc.itemPdf.valorComissao
            : undefined;
        const novaComissao =
          valorAlvoTotal !== undefined
            ? round2(Math.max(0, valorAlvoTotal - difEspelhoItem))
            : celulaAtual.comissaoGerada;

        const baseAjustadaItem = ajustesPendentes.valoresBaseAjustados?.[idItem];
        const novoValorVenda =
          baseAjustadaItem !== undefined ? baseAjustadaItem : vendaBase.valorVenda;

        const novoStatusParcela: StatusParcela =
          marcarParcelaPagaAutomaticamente &&
          (celulaAtual.status === 'A vencer' || celulaAtual.status === 'Vencida')
            ? 'Paga'
            : celulaAtual.status;

        const novaCelula = {
          ...celulaAtual,
          valorVenda: novoValorVenda,
          status: novoStatusParcela,
          recebida: true,
          dataRecebimento: dataRelatorioFinal,
          comissaoGerada: novaComissao,
          numeroRelatorioRecebimento: numRelatorioFinal,
          dataRelatorioRecebimento: dataRelatorioFinal,
          notaFiscalRecebimento: notaFiscalInput.trim() || celulaAtual.notaFiscalRecebimento,
          dataPagamentoCliente:
            celulaAtual.dataPagamentoCliente ||
            (novoStatusParcela === 'Paga' ? dataRelatorioFinal : undefined),
        };

        const novaProjecao = {
          ...vendaBase.projecaoMensal,
          [mesChave]: novaCelula,
        };

        let totalComissoes = vendaBase.totalComissoes;
        let totalVendas = novoValorVenda;
        const teveAjusteComissao =
          comissaoAjustadaItem !== undefined || atualizarComissaoParaValorPdf;

        if (teveAjusteComissao) {
          totalComissoes = Number(
            Object.values(novaProjecao)
              .filter(
                (c) =>
                  c &&
                  c.status !== 'Cancelada' &&
                  c.status !== 'Estornada' &&
                  c.valorVenda > 0
              )
              .reduce((acc, c) => acc + (c.comissaoGerada || 0), 0)
              .toFixed(2)
          );
        } else {
          const calc = calcularTotaisLinha(
            novaProjecao,
            vendaBase.percentualComissao,
            vendaBase.qtdParcelas,
            vendaBase.tipoTabela || 'Linear',
            vendaBase.percentualAdesao,
            vendaBase.percentualMensal,
            vendaBase.percentuaisParcelas,
            vendaBase.valorParcela
          );
          totalVendas = calc.totalVendas;
          totalComissoes = calc.totalComissoes;
        }

        const novoPac = itemConc.vinculoManual ? itemConc.itemPdf.contrato : vendaBase.pac;
        const dataAjustadaItem = ajustesPendentes.datasAjustadas?.[idItem];
        const novaDataVenda =
          dataAjustadaItem ||
          (corrigirDatasDivergentesAutomaticamente && itemConc.itemPdf.dataVendaISO
            ? itemConc.itemPdf.dataVendaISO
            : vendaBase.dataVenda);

        const vendaAtualizada: LancamentoVenda = {
          ...vendaBase,
          pac: novoPac,
          dataVenda: novaDataVenda,
          valorVenda: novoValorVenda,
          numeroRelatorio: numRelatorioFinal,
          dataRelatorio: dataRelatorioFinal,
          projecaoMensal: novaProjecao,
          totalVendas,
          totalComissoes,
        };

        mapaPrincipais.set(vendaAtualizada.id, vendaAtualizada);
        qtdParcelasBaixadas += 1;

        // Sincroniza também a parcela correspondente na venda espelho da empresa mãe
        const espelhosDaVenda = vendasEspelhoPorOrigemId.get(vendaBase.id) || [];
        for (const espelhoOriginal of espelhosDaVenda) {
          const espelhoBase = mapaEspelhos.get(espelhoOriginal.id) || espelhoOriginal;
          const celEspAtual = espelhoBase.projecaoMensal?.[mesChave];
          if (!celEspAtual || celEspAtual.recebida) continue;

          const novaCelulaEspelho = {
            ...celEspAtual,
            status: novoStatusParcela,
            recebida: true,
            dataRecebimento: dataRelatorioFinal,
            numeroRelatorioRecebimento: numRelatorioFinal,
            dataRelatorioRecebimento: dataRelatorioFinal,
            notaFiscalRecebimento: notaFiscalInput.trim() || celEspAtual.notaFiscalRecebimento,
            dataPagamentoCliente:
              celEspAtual.dataPagamentoCliente ||
              (novoStatusParcela === 'Paga' ? dataRelatorioFinal : undefined),
          };

          const espelhoAtualizado: LancamentoVenda = {
            ...espelhoBase,
            pac: novoPac,
            dataVenda: novaDataVenda,
            valorVenda: novoValorVenda,
            numeroRelatorio: numRelatorioFinal,
            dataRelatorio: dataRelatorioFinal,
            projecaoMensal: {
              ...espelhoBase.projecaoMensal,
              [mesChave]: novaCelulaEspelho,
            },
          };

          mapaEspelhos.set(espelhoAtualizado.id, espelhoAtualizado);
        }
      }

      // Persiste vendas principais e vendas espelho correspondentes
      const principaisLista = Array.from(mapaPrincipais.values());
      const espelhosLista = Array.from(mapaEspelhos.values());
      const novoMapaSessao: Record<string, LancamentoVenda> = {};

      for (const vendaUpd of principaisLista) {
        novoMapaSessao[vendaUpd.id] = vendaUpd;
        await salvarVendaSupabase(vendaUpd);
        onAtualizarVenda(vendaUpd);
      }

      for (const espelhoUpd of espelhosLista) {
        novoMapaSessao[espelhoUpd.id] = espelhoUpd;
        await salvarVendaSupabase(espelhoUpd);
        onAtualizarVenda(espelhoUpd);
      }

      setVendasAtualizadasSessao((prev) => ({ ...prev, ...novoMapaSessao }));
      setItensSelecionados([]);

      const idsQuitadosAgora = new Set(selecionados.map((s) => s.itemPdf.id));
      const statusRelatorioPos = calcularStatusRelatorioConciliacao(
        resultadoReconciliacao?.itens || [],
        idsQuitadosAgora
      );

      const conciliadosCount = statusRelatorioPos.conciliados;
      const pendentesRestantes = statusRelatorioPos.emAberto;
      const divergentesRestantes = itensConciliados.filter(
        (ic) =>
          !idsQuitadosAgora.has(ic.itemPdf.id) &&
          (ic.badgeStatus === 'DIVERGENTE' || ic.badgeStatus === 'NAO_ENCONTRADA')
      ).length;
      const valorConciliadoReal = round2(
        itensConciliados
          .filter((ic) => ic.jaRecebidaSistema || idsQuitadosAgora.has(ic.itemPdf.id))
          .reduce((acc, ic) => acc + ic.itemPdf.valorComissao, 0)
      );
      const valorDivergenteReal = round2(
        itensConciliados
          .filter(
            (ic) =>
              !idsQuitadosAgora.has(ic.itemPdf.id) &&
              (ic.badgeStatus === 'DIVERGENTE' || ic.badgeStatus === 'NAO_ENCONTRADA')
          )
          .reduce((acc, ic) => acc + ic.itemPdf.valorComissao, 0)
      );
      const isBaixaCompleta = statusRelatorioPos.processado && divergentesRestantes === 0;

      // Monta resumo estruturado (por empresa e por vendedor) e arquiva no Supabase
      const resumoConciliacaoPayload: RelatorioComissaoPdfResumo = {
        totalItens: resumo.totalItens,
        conciliados: conciliadosCount,
        pendentes: pendentesRestantes,
        divergentes: divergentesRestantes,
        valorConciliado: valorConciliadoReal,
        valorDivergente: valorDivergenteReal,
        porEmpresa: resumo.porEmpresa.map((e) => ({
          id: e.id,
          nome: e.nome,
          qtd: e.qtd,
          comissaoFilha: e.valorComissaoFilha,
          diferencialMae: e.valorDiferencialMae,
          diferencialRecebidoMae: e.valorDiferencialRecebidoMae,
          totalPdf: e.valorComissaoPdfBruto,
        })),
        porVendedor: resumo.porVendedor.map((v) => ({
          vendedor: v.vendedorNome,
          empresaId: v.empresaId,
          empresaNome: v.empresaNome,
          qtd: v.qtd,
          comissaoFilha: v.comissaoFilha,
          diferencialMae: v.diferencialMae,
          totalPdf: v.totalPdf,
        })),
      };

      const admNomeFinal = obterNomeAdministradora(
        administradoraIdInput,
        dadosPdf?.nomePN
      );

      const registroFinal: RelatorioComissaoPdfRegistro = {
        ...(relatorioAtivoObj || {
          id: relatorioAtivoId || `rel_pdf_${Date.now()}`,
          nomeArquivo: nomeArquivo || `Relatorio_${numRelatorioFinal}.pdf`,
          numeroDocumento: numRelatorioFinal,
          totalValorBase: resumo.totalBasePdf,
          totalLiquido: resumo.totalValorPdf,
          qtdItens: resumo.totalItens,
          dadosPdf,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }),
        numeroDocumento: numRelatorioFinal,
        dataRecebimentoInput: dataRelatorioFinal,
        notaFiscalInput: notaFiscalInput.trim(),
        vinculosManuais,
        ajustesPendentes,
        processado: isBaixaCompleta,
        dataProcessamento: new Date().toISOString(),
        empresaId: empresaAtivaId || usuarioLogado?.empresaId || relatorioAtivoObj?.empresaId,
        administradoraId: administradoraIdInput || undefined,
        administradoraNome: admNomeFinal !== 'Não informada' ? admNomeFinal : undefined,
        competencia: competenciaInput || dataRelatorioFinal.slice(0, 7),
        usuarioId: usuarioLogado?.id || relatorioAtivoObj?.usuarioId,
        usuarioNome: usuarioLogado?.nome || relatorioAtivoObj?.usuarioNome,
        storageBucket:
          storageUpload.bucket ||
          relatorioAtivoObj?.storageBucket ||
          STORAGE_BUCKET_RELATORIOS_PDF,
        storagePath: storageUpload.path || relatorioAtivoObj?.storagePath,
        arquivoHash: storageUpload.hash || relatorioAtivoObj?.arquivoHash,
        arquivoTamanhoBytes: storageUpload.tamanhoBytes ?? relatorioAtivoObj?.arquivoTamanhoBytes,
        statusConciliacao: isBaixaCompleta ? 'conciliado' : 'parcial',
        resumoConciliacao: resumoConciliacaoPayload,
        updatedAt: new Date().toISOString(),
      };

      const listaAtualizada = await salvarRelatorioPdfSupabase(registroFinal);
      setRelatoriosSalvos(listaAtualizada);
      setRelatorioAtivoId(registroFinal.id);

      const sufixoEspelhos =
        espelhosLista.length > 0
          ? ` (+ ${espelhosLista.length} espelho(s) da empresa mãe sincronizado(s))`
          : '';
      const msg = isBaixaCompleta
        ? `Baixa Completa concluída no Relatório nº ${numRelatorioFinal}! ${qtdParcelasBaixadas} parcela(s) recebida(s) em ${principaisLista.length} contrato(s)${sufixoEspelhos} (100% conciliado).`
        : `Baixa Parcial registrada no Relatório nº ${numRelatorioFinal}! ${qtdParcelasBaixadas} parcela(s) marcada(s) como recebida(s) (${conciliadosCount}/${resumo.totalItens} conciliadas; restam ${pendentesRestantes} em aberto).`;
      setMensagemSucessoLocal(msg);
      onSucesso?.(msg);
    } catch (err: any) {
      console.error('Erro ao baixar parcelas do relatório PDF:', err);
      setErroLeitura(
        `Erro ao salvar recebimentos: ${err?.message || 'Verifique sua conexão e tente novamente.'}`
      );
    } finally {
      setSalvando(false);
    }
  };

  // ──────────────────────────────────────────────────────────
  // Ações da Aba 2 (Download PDF original + Excluir + Exportar Auditoria)
  // ──────────────────────────────────────────────────────────

  const handleBaixarPdfOriginal = async (rel: RelatorioComissaoPdfRegistro) => {
    if (!rel.storagePath) return;
    setBaixandoPdfId(rel.id);
    setErroLeitura('');
    try {
      const url = await obterUrlDownloadRelatorioPdf(
        rel.storageBucket || STORAGE_BUCKET_RELATORIOS_PDF,
        rel.storagePath
      );
      if (!url) {
        setErroLeitura(
          'Não foi possível gerar o link de download do PDF original. Verifique se o bucket "relatorios-adm-pdfs" está configurado no Supabase.'
        );
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      setErroLeitura('Erro ao obter link de download do PDF original.');
    } finally {
      setBaixandoPdfId(null);
    }
  };

  const handleExcluirRelatorioSalvo = async (rel: RelatorioComissaoPdfRegistro) => {
    if (
      !window.confirm(
        `Remover o relatório nº ${rel.numeroDocumento || 'S/N'} (${rel.nomeArquivo}) da biblioteca de PDFs arquivados?`
      )
    ) {
      return;
    }
    const novaLista = await excluirRelatorioPdfSupabase(rel.id);
    setRelatoriosSalvos(novaLista);
    if (relatorioAtivoId === rel.id) {
      iniciarNovaConferencia();
    }
  };

  const handleExportarAuditoriaPDF = () => {
    if (!dadosPdf) return;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(37, 99, 235);
    doc.text(
      `APEX - Conferência de Relatório de Comissão (Doc nº ${numeroRelatorioInput || dadosPdf.numeroDocumento || '—'})`,
      14,
      15
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Administradora: ${obterNomeAdministradora(administradoraIdInput, dadosPdf.nomePN)} | Competência: ${formatarCompetencia(competenciaInput)} | Data: ${formatarData(dataRelatorioInput)} | Total PDF: ${formatarMoeda(resumo.totalValorPdf)}`,
      14,
      21.5
    );

    const headers = [
      'Contrato (PAC)',
      'Empresa',
      'Vendedor',
      'Cliente',
      'Parc.',
      'Comissão PDF',
      'Filha / Dif. Mãe',
      'Status',
    ];

    const rows = itensConciliados.map((ic) => {
      const difMae = ic.temEspelhoMae ? ic.comissaoEspelhoSistema || 0 : 0;
      const filha = ic.comissaoFilhaSistema ?? ic.comissaoSistema ?? 0;
      return [
        ic.itemPdf.contrato,
        ic.vendaEncontrada ? obterNomeEmpresa(ic.vendaEncontrada.empresaId) : '—',
        ic.vendaEncontrada?.vendedorNome || '—',
        ic.vendaEncontrada ? ic.vendaEncontrada.cliente : 'Não encontrado',
        `${ic.itemPdf.parcela}${ic.vendaEncontrada ? `/${ic.vendaEncontrada.qtdParcelas}` : ''}`,
        formatarMoeda(ic.itemPdf.valorComissao),
        ic.vendaEncontrada
          ? difMae > 0
            ? `${formatarMoeda(filha)} + Dif: ${formatarMoeda(difMae)}`
            : formatarMoeda(filha)
          : '—',
        ic.badgeStatus === 'IDENTIFICADA'
          ? ic.jaRecebidaSistema
            ? 'Identificada (Já recebida)'
            : 'Identificada'
          : ic.badgeStatus === 'DIVERGENTE'
          ? 'Divergente'
          : 'Não encontrada',
      ];
    });

    autoTable(doc, {
      startY: 27,
      head: [headers],
      body: rows,
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255], fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      margin: { left: 14, right: 14 },
    });
    doc.save(`conferencia_pdf_${numeroRelatorioInput || 'comissao'}.pdf`);
    setAnchorOpcoesAvancadas(null);
  };

  const handleExportarRelatorioPagamentoEmpresaPDF = (
    emp: (typeof gruposEmpresaVendedor.empresasList)[number]
  ) => {
    const empObj = empresas.find((e) => e.id === emp.empresaId);
    const percentualImposto =
      empObj && empObj.empresaMaeId && Number(empObj.percentualImposto || 0) > 0
        ? Number(empObj.percentualImposto)
        : 0;

    const admNomeResolvido = administradoraIdInput
      ? obterNomeAdministradora(administradoraIdInput, dadosPdf?.nomePN)
      : undefined;
    const administradoraNome =
      admNomeResolvido && admNomeResolvido !== 'Não informada'
        ? admNomeResolvido
        : dadosPdf?.nomePN && dadosPdf.nomePN !== 'Não informada'
          ? dadosPdf.nomePN
          : undefined;

    const numeroRelatorioPadrao =
      numeroRelatorioInput.trim() || dadosPdf?.numeroDocumento?.trim() || undefined;
    const dataRelatorioPadrao = dataRelatorioInput.trim() || undefined;

    const itensEmpresa: ItemRelatorioPagamentoEmpresa[] = emp.vendedores.flatMap((vend) =>
      vend.itens.map((ic: ItemConciliacao): ItemRelatorioPagamentoEmpresa => {
        const parcelaProjecao =
          ic.vendaEncontrada && ic.mesChaveParcela
            ? ic.vendaEncontrada.projecaoMensal?.[ic.mesChaveParcela]
            : undefined;
        const difMae =
          ic.temEspelhoMae && (ic.comissaoEspelhoSistema || 0) > 0
            ? ic.comissaoEspelhoSistema || 0
            : 0;
        const valorComissaoEmpresa = Number(
          Math.max(0, (ic.itemPdf.valorComissao || 0) - difMae).toFixed(2)
        );
        const valorCota =
          ic.vendaEncontrada?.valorVenda ?? ic.valorBaseSistema ?? ic.itemPdf.valorBase ?? 0;
        const pctTotalVenda = Number(ic.vendaEncontrada?.percentualComissao || 0);
        const totalComissoesVenda = Number(ic.vendaEncontrada?.totalComissoes || 0);
        const valorBaseVenda = Number(ic.vendaEncontrada?.valorVenda || valorCota || 0);
        const percentualEfetivo = !ic.vendaEncontrada
          ? undefined
          : pctTotalVenda > 0
            ? Number(pctTotalVenda.toFixed(4))
            : totalComissoesVenda > 0 && valorBaseVenda > 0
              ? Number(((totalComissoesVenda / valorBaseVenda) * 100).toFixed(4))
              : undefined;
        const parcelaMatch = ic.parcelaLabel?.match(/\d+/);
        const parcelaIndexParsed = parcelaMatch ? parseInt(parcelaMatch[0], 10) : NaN;
        const parcelaIndex =
          ic.itemPdf.installmentCurrent && ic.itemPdf.installmentCurrent > 0
            ? ic.itemPdf.installmentCurrent
            : ic.itemPdf.parcela && ic.itemPdf.parcela > 0
              ? ic.itemPdf.parcela
              : Number.isFinite(parcelaIndexParsed) && parcelaIndexParsed > 0
                ? parcelaIndexParsed
                : undefined;
        const qtdParcelas =
          ic.vendaEncontrada?.qtdParcelas || ic.itemPdf.installmentTotal || 0;
        const parcelaLabel =
          parcelaIndex && parcelaIndex > 0 && qtdParcelas > 0
            ? `${parcelaIndex}/${qtdParcelas}`
            : ic.parcelaLabel || (ic.itemPdf.parcela ? String(ic.itemPdf.parcela) : '—');

        return {
          vendedorNome: ic.vendaEncontrada?.vendedorNome || vend.vendedorNome || '—',
          cliente: ic.vendaEncontrada?.cliente || ic.itemPdf.descricao || 'Não identificado',
          pac: ic.vendaEncontrada?.pac || undefined,
          administradoraNome: ic.vendaEncontrada?.administradoraNome || administradoraNome || '—',
          dataVenda:
            ic.vendaEncontrada?.dataVenda ||
            ic.dataVendaSistema ||
            ic.itemPdf.dataVendaISO ||
            ic.itemPdf.dataVendaBr ||
            undefined,
          dataVencimento:
            parcelaProjecao?.dataVencimento ||
            ic.itemPdf.paymentDate ||
            ic.itemPdf.dataRelatorioISO ||
            ic.itemPdf.dataRelatorioBr ||
            undefined,
          valorCota,
          valorParcela:
            parcelaProjecao?.valorParcela ??
            ic.vendaEncontrada?.valorParcela ??
            ic.itemPdf.valorBase ??
            0,
          tabela: ic.vendaEncontrada?.tabela || '—',
          percentualEfetivo,
          statusParcela: parcelaProjecao?.status || ic.statusParcelaSistema || 'Paga',
          situacaoRecebimento:
            parcelaProjecao?.status === 'Estornada' || ic.statusParcelaSistema === 'Estornada'
              ? 'Estornada'
              : 'Recebida',
          numeroRelatorio: numeroRelatorioPadrao || ic.itemPdf.numDoc || undefined,
          dataRelatorio:
            dataRelatorioPadrao ||
            ic.itemPdf.dataRelatorioISO ||
            ic.itemPdf.dataRelatorioBr ||
            undefined,
          parcelaLabel,
          parcelaIndex,
          valorComissaoEmpresa,
        };
      })
    );

    const competenciaLimpa = competenciaInput.trim();
    const compBase =
      competenciaLimpa ||
      (dataRelatorioPadrao ? dataRelatorioPadrao.slice(0, 7) : '') ||
      obterMesAtualYM();
    const periodoReferencia = formatarCompetencia(compBase);

    exportarRelatorioPagamentoEmpresaPDF(itensEmpresa, {
      empresaNome: emp.empresaNome,
      competencia: competenciaLimpa || undefined,
      periodoReferencia,
      percentualImposto,
    });
  };

  // Relatórios filtrados na Aba 2 (PDFs Arquivados)
  const relatoriosArquivadosFiltrados = useMemo(() => {
    const termoNorm = normalizarTextoBusca(buscaArquivados);
    return relatoriosSalvosVisiveis.filter((rel) => {
      const statusInfo = obterStatusRelatorioSalvo(rel);
      if (filtroStatusArquivados === 'CONCLUIDO' && !statusInfo.isProcessado) return false;
      if (filtroStatusArquivados === 'PARCIAL' && !statusInfo.isParcial) return false;
      if (
        filtroStatusArquivados === 'PENDENTE' &&
        (statusInfo.isProcessado || statusInfo.isParcial)
      ) {
        return false;
      }
      if (filtroAdmArquivados !== 'TODAS' && (rel.administradoraId || '') !== filtroAdmArquivados) {
        return false;
      }
      if (!termoNorm) return true;

      const textoBusca = normalizarTextoBusca(
        [
          rel.numeroDocumento,
          rel.nomeArquivo,
          rel.administradoraNome,
          rel.nomePN,
          rel.competencia,
          formatarCompetencia(rel.competencia),
          rel.notaFiscalInput,
          rel.usuarioNome,
          rel.dataRecebimentoInput,
          rel.dataGeracaoBr,
        ]
          .filter(Boolean)
          .join(' ')
      );
      if (textoBusca.includes(termoNorm)) return true;

      // Também busca por PAC dentro dos itens do PDF
      const itens: ItemRelatorioPDF[] = rel.dadosPdf?.itens || [];
      return itens.some((it) => normalizarTextoBusca(it.contrato).includes(termoNorm));
    });
  }, [
    relatoriosSalvosVisiveis,
    buscaArquivados,
    filtroStatusArquivados,
    filtroAdmArquivados,
    obterStatusRelatorioSalvo,
  ]);

  // ──────────────────────────────────────────────────────────
  // Renderização de tabela de parcelas reutilizável (todos os 3 modos)
  // ──────────────────────────────────────────────────────────

  const toggleGrupo = (chave: string) => {
    setGruposRecolhidos((prev) => ({ ...prev, [chave]: !prev[chave] }));
  };

  const renderBadgeStatus = (ic: ItemConciliacao) => {
    const temDivValor = ic.divergencias.some(
      (d) => d.tipo === 'VALOR_COMISSAO_DIVERGENTE' || d.tipo === 'VALOR_BASE_DIVERGENTE'
    );
    const temCancelado = ic.divergencias.some((d) => d.tipo === 'CONTRATO_CANCELADO');
    const temDivergenciaBloqueante = ic.badgeStatus === 'DIVERGENTE';
    const descricaoDivergencia = ic.divergencias
      .filter((d) => d.tipo !== 'DATA_VENDA_DIVERGENTE')
      .map((d) => `${d.titulo}: ${d.descricao}`)
      .join(' | ');

    return (
      <Stack spacing={0.55} sx={{ alignItems: 'flex-start' }}>
        <PdfClassificacaoBadge
          classificacao={ic.classificacao}
          temDivergenciaBloqueante={temDivergenciaBloqueante}
          parcelasExistentes={ic.parcelasExistentes}
          motivo={descricaoDivergencia || ic.motivoCruzamento}
        />

        <PdfAcaoConfirmacaoLabel
          acaoRecomendada={ic.acaoRecomendada}
          classificacao={ic.classificacao}
          temDivergenciaBloqueante={temDivergenciaBloqueante}
        />

        {ic.badgeStatus === 'DIVERGENTE' &&
          ic.classificacao !== 'CONFLITO_PARCELA' &&
          !ic.jaRecebidaSistema &&
          !resumo.isRelatorioProcessado && (
            <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }}>
              {temDivValor && (
                <Button
                  size="small"
                  variant="contained"
                  color="warning"
                  onClick={() => handleUsarValorPdfItem(ic)}
                  sx={{
                    borderRadius: '6px',
                    py: 0.2,
                    px: 1,
                    minHeight: 22,
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    textTransform: 'none',
                  }}
                >
                  Usar valor PDF
                </Button>
              )}
              {(temDivValor || temCancelado) && (
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  onClick={() => handleManterSistemaItem(ic)}
                  sx={{
                    borderRadius: '6px',
                    py: 0.2,
                    px: 1,
                    minHeight: 22,
                    fontSize: '0.66rem',
                    fontWeight: 600,
                    textTransform: 'none',
                    borderColor: theme.palette.divider,
                  }}
                >
                  Manter sistema
                </Button>
              )}
            </Stack>
          )}

        {ic.classificacao === 'SEM_VINCULO' &&
          ic.vendaSugerida &&
          !resumo.isRelatorioProcessado && (
            <Button
              size="small"
              variant="contained"
              color="primary"
              startIcon={<LinkIcon sx={{ fontSize: '13px !important' }} />}
              onClick={() => handleVincularContratoManual(ic.itemPdf.id, ic.vendaSugerida)}
              sx={{
                borderRadius: '6px',
                py: 0.2,
                px: 1,
                minHeight: 22,
                fontSize: '0.66rem',
                fontWeight: 700,
                textTransform: 'none',
              }}
            >
              Vincular sugestão
            </Button>
          )}
      </Stack>
    );
  };

  const renderTabelaParcelas = (
    itensTabela: ItemConciliacao[],
    mostrarColunaEmpresaVendedor: boolean
  ) => {
    const elegiveis = itensTabela.filter((i) => i.podeMarcarRecebido && !i.jaRecebidaSistema);
    const todosMarcados =
      elegiveis.length > 0 && elegiveis.every((i) => itensSelecionados.includes(i.itemPdf.id));
    const algumMarcado =
      elegiveis.some((i) => itensSelecionados.includes(i.itemPdf.id)) && !todosMarcados;

    return (
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell
                padding="checkbox"
                sx={{ bgcolor: alpha(theme.palette.action.hover, 0.45), width: 42 }}
              >
                <Checkbox
                  size="small"
                  disabled={resumo.isRelatorioProcessado || elegiveis.length === 0}
                  checked={todosMarcados}
                  indeterminate={algumMarcado}
                  onChange={(e) => handleToggleTodosGrupo(itensTabela, e.target.checked)}
                />
              </TableCell>
              <TableCell
                sx={{
                  bgcolor: alpha(theme.palette.action.hover, 0.45),
                  fontWeight: 700,
                  fontSize: '0.7rem',
                  textTransform: 'uppercase',
                  color: 'text.secondary',
                }}
              >
                Contrato / Cota
              </TableCell>
              {mostrarColunaEmpresaVendedor && (
                <TableCell
                  sx={{
                    bgcolor: alpha(theme.palette.action.hover, 0.45),
                    fontWeight: 700,
                    fontSize: '0.7rem',
                    textTransform: 'uppercase',
                    color: 'text.secondary',
                  }}
                >
                  Empresa / Vendedor
                </TableCell>
              )}
              <TableCell
                sx={{
                  bgcolor: alpha(theme.palette.action.hover, 0.45),
                  fontWeight: 700,
                  fontSize: '0.7rem',
                  textTransform: 'uppercase',
                  color: 'text.secondary',
                }}
              >
                Cliente no Sistema
              </TableCell>
              <TableCell
                align="center"
                sx={{
                  bgcolor: alpha(theme.palette.action.hover, 0.45),
                  fontWeight: 700,
                  fontSize: '0.7rem',
                  textTransform: 'uppercase',
                  color: 'text.secondary',
                }}
              >
                Parcela / Data
              </TableCell>
              <TableCell
                align="right"
                sx={{
                  bgcolor: alpha(theme.palette.action.hover, 0.45),
                  fontWeight: 700,
                  fontSize: '0.7rem',
                  textTransform: 'uppercase',
                  color: 'text.secondary',
                }}
              >
                Comissão PDF
              </TableCell>
              <TableCell
                align="right"
                sx={{
                  bgcolor: alpha(theme.palette.action.hover, 0.45),
                  fontWeight: 700,
                  fontSize: '0.7rem',
                  textTransform: 'uppercase',
                  color: 'text.secondary',
                }}
              >
                Sistema (Filha + Mãe)
              </TableCell>
              <TableCell
                sx={{
                  bgcolor: alpha(theme.palette.action.hover, 0.45),
                  fontWeight: 700,
                  fontSize: '0.7rem',
                  textTransform: 'uppercase',
                  color: 'text.secondary',
                  minWidth: 210,
                }}
              >
                Status & Ação
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {itensTabela.map((ic) => {
              const { itemPdf, vendaEncontrada, vendaSugerida } = ic;
              const isChecked = itensSelecionados.includes(itemPdf.id);
              const destacado = itemDestacadoId === itemPdf.id;
              const temDifBase = ic.divergencias.some((d) => d.tipo === 'VALOR_BASE_DIVERGENTE');

              const bgRow = destacado
                ? alpha(theme.palette.warning.main, 0.22)
                : ic.badgeStatus === 'NAO_ENCONTRADA'
                ? alpha(theme.palette.error.main, 0.05)
                : ic.badgeStatus === 'DIVERGENTE'
                ? alpha(theme.palette.warning.main, 0.05)
                : ic.jaRecebidaSistema
                ? alpha(theme.palette.success.main, 0.04)
                : 'transparent';

              return (
                <TableRow
                  key={itemPdf.id}
                  ref={(el) => {
                    rowRefs.current[itemPdf.id] = el;
                  }}
                  hover
                  sx={{
                    bgcolor: bgRow,
                    transition: 'background-color 0.25s ease',
                  }}
                >
                  <TableCell padding="checkbox">
                    {ic.jaRecebidaSistema ? (
                      <Tooltip title="Parcela já recebida">
                        <Box sx={{ display: 'inline-flex', p: 0.75, color: 'success.main' }}>
                          <LockIcon sx={{ fontSize: 16 }} />
                        </Box>
                      </Tooltip>
                    ) : (
                      <Checkbox
                        size="small"
                        disabled={!ic.podeMarcarRecebido || resumo.isRelatorioProcessado}
                        checked={isChecked}
                        onChange={() => handleToggleItem(itemPdf.id)}
                      />
                    )}
                  </TableCell>

                  {/* Contrato / Cota */}
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    <Typography variant="body2" sx={{ fontWeight: 700, fontSize: '0.8rem' }}>
                      {itemPdf.contrato}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      Gr {itemPdf.grupo || '—'} · Cota {itemPdf.cota || '—'}
                    </Typography>
                  </TableCell>

                  {/* Empresa / Vendedor (apenas quando pedido) */}
                  {mostrarColunaEmpresaVendedor && (
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {vendaEncontrada ? (
                        <Box>
                          <Chip
                            size="small"
                            label={obterNomeEmpresa(vendaEncontrada.empresaId)}
                            sx={{
                              borderRadius: '6px',
                              height: 20,
                              fontWeight: 700,
                              fontSize: '0.68rem',
                              bgcolor: alpha(obterCorEmpresa(vendaEncontrada.empresaId), 0.14),
                              color: obterCorEmpresa(vendaEncontrada.empresaId),
                            }}
                          />
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', mt: 0.25 }}
                          >
                            {vendaEncontrada.vendedorNome || 'Sem vendedor'}
                          </Typography>
                        </Box>
                      ) : (
                        <Typography variant="caption" color="text.disabled">
                          Não vinculada
                        </Typography>
                      )}
                    </TableCell>
                  )}

                  {/* Registro Pai (Venda + Parcela) com Autocomplete manual */}
                  <TableCell sx={{ minWidth: 255 }}>
                    <Stack spacing={0.5}>
                      {vendaEncontrada && (
                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 700, fontSize: '0.8rem' }}>
                            {vendaEncontrada.cliente}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            {vendaEncontrada.tabela} · Crédito{' '}
                            {formatarMoeda(ic.valorBaseSistema ?? vendaEncontrada.valorVenda)}
                            {ic.parentId ? ` · Comp. ${formatarCompetencia(ic.mesChaveParcela || '')}` : ''}
                          </Typography>
                          {ic.temEspelhoMae && (ic.comissaoEspelhoSistema || 0) > 0 && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: 'block', fontSize: '0.65rem' }}
                            >
                              Filha {formatarMoeda(ic.comissaoFilhaSistema || 0)} + Dif. Mãe{' '}
                              {formatarMoeda(ic.comissaoEspelhoSistema || 0)}
                            </Typography>
                          )}
                          {temDifBase && (
                            <Typography
                              variant="caption"
                              sx={{ display: 'block', color: 'warning.main', fontWeight: 700 }}
                            >
                              Crédito PDF: {formatarMoeda(itemPdf.valorBase)}
                            </Typography>
                          )}
                        </Box>
                      )}

                      {!ic.jaRecebidaSistema && !resumo.isRelatorioProcessado && (
                        <Autocomplete<RegistroPaiCandidato, false, false, false>
                          size="small"
                          options={candidatosRegistroPai}
                          value={
                            ic.parentId
                              ? candidatosRegistroPai.find((c) => c.parentId === ic.parentId) || null
                              : null
                          }
                          isOptionEqualToValue={(opt, val) => opt.parentId === val.parentId}
                          getOptionLabel={(opt) => {
                            const parcTxt = opt.parcelaTotal
                              ? `Parcela ${opt.parcelaAtual}/${opt.parcelaTotal}`
                              : opt.parcelaAtual
                                ? `Parcela ${opt.parcelaAtual}`
                                : formatarCompetencia(opt.mesChave);
                            return `[${obterNomeEmpresa(opt.empresaId)}] ${opt.cliente}${opt.contratoRef ? ` (PAC ${opt.contratoRef})` : ''} · ${parcTxt} · ${formatarMoeda(opt.valorPrevisto)}`;
                          }}
                          onChange={(_, novoCandidato) =>
                            handleVincularRegistroPaiManual(itemPdf.id, novoCandidato)
                          }
                          renderInput={(params) => (
                            <TextField
                              {...params}
                              placeholder={
                                vendaEncontrada
                                  ? 'Trocar registro pai (venda + parcela)...'
                                  : 'Selecionar registro pai (venda + parcela)...'
                              }
                              size="small"
                              sx={{
                                '& .MuiInputBase-root': {
                                  fontSize: '0.7rem',
                                  borderRadius: '6px',
                                  py: '1px !important',
                                },
                              }}
                            />
                          )}
                        />
                      )}

                      {!vendaEncontrada && vendaSugerida && (
                        <Typography variant="caption" color="primary.main" sx={{ fontWeight: 600 }}>
                          Sugestão: {vendaSugerida.cliente} ({obterNomeEmpresa(vendaSugerida.empresaId)} ·{' '}
                          {formatarMoeda(vendaSugerida.valorVenda)})
                        </Typography>
                      )}
                    </Stack>
                  </TableCell>

                  {/* Parcela & Aviso visual não bloqueante de Data */}
                  <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                    <Chip
                      size="small"
                      label={
                        ic.parcelaLabel.startsWith('Parcela')
                          ? ic.parcelaLabel
                          : `Parcela ${ic.parcelaLabel}`
                      }
                      sx={{
                        borderRadius: '6px',
                        height: 22,
                        fontWeight: 700,
                        fontSize: '0.7rem',
                        bgcolor: alpha(theme.palette.primary.main, 0.12),
                        color: theme.palette.primary.main,
                      }}
                    />
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: 'block', mt: 0.25 }}
                    >
                      {formatarData(itemPdf.paymentDate || itemPdf.dataRelatorioISO) !== '—'
                        ? formatarData(itemPdf.paymentDate || itemPdf.dataRelatorioISO)
                        : itemPdf.dataVendaBr}
                    </Typography>
                    {ic.avisoDataDivergente && (
                      <Tooltip
                        title={`Aviso informativo (não bloqueante): data da venda no sistema é ${formatarData(ic.dataVendaSistemaOriginal)} e no PDF é ${itemPdf.dataVendaBr}. Clique para alinhar se desejar.`}
                        arrow
                      >
                        <Box
                          onClick={() =>
                            handleAjustarDataRascunho(
                              itemPdf.id,
                              itemPdf.dataVendaISO,
                              ic.jaRecebidaSistema
                            )
                          }
                          sx={{
                            mt: 0.3,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.3,
                            px: 0.6,
                            py: 0.1,
                            borderRadius: '6px',
                            cursor: 'pointer',
                            bgcolor: alpha(theme.palette.info.main, 0.12),
                            color: theme.palette.info.main,
                            fontSize: '0.64rem',
                            fontWeight: 600,
                          }}
                        >
                          <InfoOutlinedIcon sx={{ fontSize: 12 }} />
                          Sist: {formatarData(ic.dataVendaSistemaOriginal)}
                        </Box>
                      </Tooltip>
                    )}
                  </TableCell>

                  {/* Comissão PDF */}
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 800, fontSize: '0.82rem', color: 'primary.main', fontVariantNumeric: 'tabular-nums' }}
                    >
                      {formatarMoeda(itemPdf.valorComissao)}
                    </Typography>
                  </TableCell>

                  {/* Comissão Sistema (Filha vs Diferencial Mãe) */}
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {ic.comissaoSistema !== undefined ? (
                      <Box>
                        <Typography
                          variant="body2"
                          sx={{
                            fontWeight: 800,
                            fontSize: '0.82rem',
                            fontVariantNumeric: 'tabular-nums',
                            color:
                              ic.badgeStatus === 'DIVERGENTE' &&
                              Math.abs(itemPdf.valorComissao - ic.comissaoSistema) > 0.05
                                ? 'warning.main'
                                : 'success.main',
                          }}
                        >
                          {formatarMoeda(ic.comissaoSistema)}
                        </Typography>
                        {ic.temEspelhoMae && (ic.comissaoEspelhoSistema || 0) > 0 && vendaEncontrada && (
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', fontSize: '0.66rem' }}
                          >
                            Filha {formatarMoeda(ic.comissaoFilhaSistema || 0)} + Mãe{' '}
                            {formatarMoeda(ic.comissaoEspelhoSistema || 0)}
                          </Typography>
                        )}
                        {ic.badgeStatus === 'DIVERGENTE' &&
                          Math.abs(itemPdf.valorComissao - ic.comissaoSistema) > 0.05 && (
                            <Typography
                              variant="caption"
                              sx={{ display: 'block', color: 'error.main', fontWeight: 700 }}
                            >
                              Dif: {itemPdf.valorComissao - ic.comissaoSistema > 0 ? '+' : ''}
                              {formatarMoeda(round2(itemPdf.valorComissao - ic.comissaoSistema))}
                            </Typography>
                          )}
                        {ic.comissaoAjustadaPendente && (
                          <Typography
                            variant="caption"
                            sx={{ display: 'block', color: 'success.main', fontWeight: 700 }}
                          >
                            Ajustado p/ PDF
                          </Typography>
                        )}
                      </Box>
                    ) : (
                      <Typography variant="caption" color="text.disabled">
                        —
                      </Typography>
                    )}
                  </TableCell>

                  {/* Status & Ações */}
                  <TableCell>{renderBadgeStatus(ic)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    );
  };

  // ──────────────────────────────────────────────────────────
  // Metadados compactos (usado no Passo 1 após selecionar e no topo do Passo 2)
  // ──────────────────────────────────────────────────────────

  const renderBarraMetadados = () => (
    <Paper
      elevation={0}
      sx={{
        p: 1.75,
        borderRadius: '10px',
        border: `1px solid ${theme.palette.divider}`,
        bgcolor: theme.palette.background.paper,
      }}
    >
      <Grid container spacing={1.5} sx={{ alignItems: 'center' }}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <FormControl fullWidth size="small" disabled={resumo.isRelatorioProcessado}>
            <InputLabel>Administradora</InputLabel>
            <Select
              label="Administradora"
              value={administradoraIdInput}
              onChange={(e) => {
                const admId = e.target.value;
                setAdministradoraIdInput(admId);
                const admNome = obterNomeAdministradora(admId, dadosPdf?.nomePN);
                atualizarCadastroRelatorioAtivo({
                  administradoraId: admId || undefined,
                  administradoraNome: admNome !== 'Não informada' ? admNome : undefined,
                });
              }}
              sx={{ borderRadius: '8px' }}
            >
              <MenuItem value="">
                <em>Não informada</em>
              </MenuItem>
              {administradorasAtivas.map((adm) => (
                <MenuItem key={adm.id} value={adm.id}>
                  {adm.nome}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>

        <Grid size={{ xs: 6, sm: 3, md: 2 }}>
          <TextField
            label="Competência"
            type="month"
            size="small"
            fullWidth
            disabled={resumo.isRelatorioProcessado}
            value={competenciaInput}
            onChange={(e) => {
              setCompetenciaInput(e.target.value);
              atualizarCadastroRelatorioAtivo({ competencia: e.target.value });
            }}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
          />
        </Grid>

        <Grid size={{ xs: 6, sm: 3, md: 2.5 }}>
          <TextField
            label="Nº Relatório"
            size="small"
            fullWidth
            required
            disabled={resumo.isRelatorioProcessado}
            value={numeroRelatorioInput}
            onChange={(e) => {
              setNumeroRelatorioInput(e.target.value);
              atualizarCadastroRelatorioAtivo({ numeroDocumento: e.target.value });
            }}
            sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
          />
        </Grid>

        <Grid size={{ xs: 6, sm: 6, md: 2.25 }}>
          <TextField
            label="Data Relatório"
            type="date"
            size="small"
            fullWidth
            required
            disabled={resumo.isRelatorioProcessado}
            value={dataRelatorioInput}
            onChange={(e) => {
              setDataRelatorioInput(e.target.value);
              atualizarCadastroRelatorioAtivo({ dataRecebimentoInput: e.target.value });
            }}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
          />
        </Grid>

        <Grid size={{ xs: 6, sm: 6, md: 2.25 }}>
          <TextField
            label="NF (opcional)"
            size="small"
            fullWidth
            placeholder="Ex: NF 1042"
            disabled={resumo.isRelatorioProcessado}
            value={notaFiscalInput}
            onChange={(e) => {
              setNotaFiscalInput(e.target.value);
              atualizarCadastroRelatorioAtivo({ notaFiscalInput: e.target.value });
            }}
            sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
          />
        </Grid>
      </Grid>

      {dadosPdf && (
        <Stack
          direction="row"
          spacing={1}
          useFlexGap
          sx={{ mt: 1.25, pt: 1.25, borderTop: `1px solid ${theme.palette.divider}`, alignItems: 'center', flexWrap: 'wrap' }}
        >
          <Chip
            size="small"
            icon={<PictureAsPdfIcon sx={{ fontSize: '15px !important' }} />}
            label={nomeArquivo || `Relatório ${numeroRelatorioInput}`}
            variant="outlined"
            sx={{ borderRadius: '6px', fontWeight: 600 }}
          />
          <PdfStatusRelatorioChip
            rotuloStatus={resumo.rotuloStatusRelatorio}
            conciliados={resumo.qtdJaRecebido}
            totalItens={resumo.totalItens}
          />
          {storageUpload.status === 'ok' && (
            <Chip
              size="small"
              icon={<CloudDoneIcon sx={{ fontSize: '14px !important' }} />}
              label="PDF original arquivado no Storage"
              sx={{
                borderRadius: '6px',
                fontWeight: 600,
                fontSize: '0.72rem',
                bgcolor: alpha(theme.palette.success.main, 0.12),
                color: theme.palette.success.main,
              }}
            />
          )}
          {storageUpload.status === 'erro' && (
            <Tooltip title={storageUpload.erro || 'Não foi possível enviar ao Storage'}>
              <Chip
                size="small"
                icon={<CloudOffIcon sx={{ fontSize: '14px !important' }} />}
                label="Storage indisponível (salvo localmente)"
                sx={{
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '0.72rem',
                  bgcolor: alpha(theme.palette.warning.main, 0.14),
                  color: theme.palette.warning.dark,
                }}
              />
            </Tooltip>
          )}
          {dadosPdf.nomePN && (
            <Typography variant="caption" color="text.secondary">
              PN: <strong>{dadosPdf.nomePN}</strong>
              {dadosPdf.cnpj ? ` · CNPJ ${dadosPdf.cnpj}` : ''}
            </Typography>
          )}
          <Box sx={{ flex: 1 }} />
          <Button
            size="small"
            variant="text"
            startIcon={<UploadFileIcon />}
            onClick={() => fileInputRef.current?.click()}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '6px' }}
          >
            Trocar PDF
          </Button>
        </Stack>
      )}
    </Paper>
  );

  // ──────────────────────────────────────────────────────────
  // Conteúdo Principal (2 Abas)
  // ──────────────────────────────────────────────────────────

  const conteudoPrincipal = (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
        bgcolor: theme.palette.background.default,
      }}
    >
      {/* Input oculto para seleção de PDF */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadArquivo(f);
          e.target.value = '';
        }}
      />

      {/* Cabeçalho + Navegação de 2 Abas */}
      <Box
        sx={{
          px: { xs: 2, md: 3 },
          pt: 2,
          pb: 0,
          bgcolor: theme.palette.background.paper,
          borderBottom: `1px solid ${theme.palette.divider}`,
          flexShrink: 0,
        }}
      >
        <Stack
          direction="row"
          spacing={2}
          sx={{ mb: 1.5, alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: alpha(theme.palette.primary.main, 0.12),
                color: theme.palette.primary.main,
              }}
            >
              <FactCheckIcon />
            </Box>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
                Conciliação de Relatórios PDF
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Confira de quem são as parcelas, valide divergências e arquive o PDF original da administradora
              </Typography>
            </Box>
          </Stack>

          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {abaPrincipal === 'conferencia' && dadosPdf && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<UploadFileIcon />}
                onClick={iniciarNovaConferencia}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 700 }}
              >
                Novo PDF
              </Button>
            )}
            {isPageMode ? (
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                onClick={onClose}
                disabled={salvando}
                sx={{
                  borderRadius: '8px',
                  textTransform: 'none',
                  fontWeight: 600,
                  borderColor: theme.palette.divider,
                }}
              >
                Voltar
              </Button>
            ) : (
              <IconButton onClick={onClose} disabled={salvando} size="small">
                <CloseIcon />
              </IconButton>
            )}
          </Stack>
        </Stack>

        <Tabs
          value={abaPrincipal}
          onChange={(_, v) => setAbaPrincipal(v)}
          sx={{
            minHeight: 42,
            '& .MuiTab-root': {
              minHeight: 42,
              textTransform: 'none',
              fontWeight: 700,
              fontSize: '0.86rem',
            },
          }}
        >
          <Tab
            value="conferencia"
            icon={<FactCheckIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label={
              dadosPdf
                ? `Nova Conferência (Doc ${numeroRelatorioInput || 'S/N'})`
                : 'Nova Conferência'
            }
          />
          <Tab
            value="arquivados"
            icon={<FolderOpenIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label={`PDFs Arquivados (${relatoriosSalvosVisiveis.length})`}
          />
        </Tabs>
      </Box>

      {/* Corpo com scroll */}
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          p: { xs: 2, md: 3 },
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
        }}
      >
        {/* Alertas globais */}
        {alertaDuplicado && (
          <Alert
            severity="warning"
            onClose={() => setAlertaDuplicado(null)}
            action={
              <Button
                color="inherit"
                size="small"
                sx={{ fontWeight: 700, textTransform: 'none' }}
                onClick={() => reabrirRelatorioSalvo(alertaDuplicado)}
              >
                Abrir existente
              </Button>
            }
            sx={{ borderRadius: '8px' }}
          >
            Este arquivo PDF (mesmo SHA-256) já foi importado anteriormente como{' '}
            <strong>Doc nº {alertaDuplicado.numeroDocumento}</strong> (
            {alertaDuplicado.nomeArquivo}) — Status:{' '}
            <strong>
              {obterStatusRelatorioSalvo(alertaDuplicado).rotuloStatus}
            </strong>
            .
          </Alert>
        )}

        {(avisoColisaoParentId || !validacaoSelecao.valido) && (
          <Alert
            severity="error"
            onClose={() => setAvisoColisaoParentId('')}
            sx={{ borderRadius: '8px', fontWeight: 600 }}
          >
            {validacaoSelecao.mensagemErro || avisoColisaoParentId}
          </Alert>
        )}

        {erroLeitura && (
          <Alert severity="error" onClose={() => setErroLeitura('')} sx={{ borderRadius: '8px' }}>
            {erroLeitura}
          </Alert>
        )}

        {mensagemSucessoLocal && (
          <Alert
            severity="success"
            onClose={() => setMensagemSucessoLocal('')}
            action={
              <Button
                color="inherit"
                size="small"
                sx={{ fontWeight: 700, textTransform: 'none' }}
                onClick={() => setAbaPrincipal('arquivados')}
              >
                Ver PDFs Arquivados
              </Button>
            }
            sx={{ borderRadius: '8px', fontWeight: 600 }}
          >
            {mensagemSucessoLocal}
          </Alert>
        )}

        {/* ================================================================ */}
        {/* ABA 1: NOVA CONFERÊNCIA (Fluxo guiado em 3 Passos)               */}
        {/* ================================================================ */}
        {abaPrincipal === 'conferencia' && (
          <>
            {/* Barra de 3 Passos */}
            <Paper
              elevation={0}
              sx={{
                p: 1,
                borderRadius: '10px',
                border: `1px solid ${theme.palette.divider}`,
                bgcolor: theme.palette.background.paper,
              }}
            >
              <Grid container spacing={1}>
                {(
                  [
                    {
                      num: 1 as const,
                      titulo: '1. Enviar PDF',
                      sub: dadosPdf ? nomeArquivo || 'PDF carregado' : 'Selecione o arquivo da ADM',
                      habilitado: true,
                    },
                    {
                      num: 2 as const,
                      titulo: '2. Conferir Parcelas',
                      sub: dadosPdf
                        ? resumo.totalPendencias > 0
                          ? `${resumo.totalPendencias} pendência(s)`
                          : '100% vinculadas'
                        : 'De quem são as parcelas',
                      habilitado: Boolean(dadosPdf),
                    },
                    {
                      num: 3 as const,
                      titulo: '3. Confirmar Baixa & Arquivar',
                      sub: dadosPdf
                        ? resumo.isRelatorioProcessado
                          ? 'Baixa Completa'
                          : resumo.isRelatorioBaixaParcial
                            ? `Baixa Parcial (${resumo.qtdJaRecebido}/${resumo.totalItens}) · +${resumo.qtdSelecionados}`
                            : `${resumo.qtdSelecionados} parcela(s) · ${formatarMoeda(resumo.valorSelecionado)}`
                        : 'Baixar e salvar no Storage',
                      habilitado: Boolean(dadosPdf),
                    },
                  ] as const
                ).map((step) => {
                  const ativo = passoAtivo === step.num;
                  const concluido =
                    (step.num === 1 && Boolean(dadosPdf)) ||
                    (step.num === 2 && Boolean(dadosPdf) && resumo.totalPendencias === 0) ||
                    (step.num === 3 && resumo.isRelatorioProcessado);

                  return (
                    <Grid key={step.num} size={{ xs: 12, md: 4 }}>
                      <Box
                        onClick={() => step.habilitado && setPassoAtivo(step.num)}
                        sx={{
                          p: 1.25,
                          borderRadius: '8px',
                          cursor: step.habilitado ? 'pointer' : 'not-allowed',
                          opacity: step.habilitado ? 1 : 0.55,
                          border: ativo
                            ? `1.5px solid ${theme.palette.primary.main}`
                            : `1px solid transparent`,
                          bgcolor: ativo
                            ? alpha(theme.palette.primary.main, 0.08)
                            : 'transparent',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1.25,
                          transition: 'all 0.15s ease',
                          '&:hover': step.habilitado
                            ? { bgcolor: alpha(theme.palette.primary.main, 0.06) }
                            : undefined,
                        }}
                      >
                        <Box
                          sx={{
                            width: 28,
                            height: 28,
                            borderRadius: '8px',
                            flexShrink: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 800,
                            fontSize: '0.78rem',
                            bgcolor: concluido
                              ? alpha(theme.palette.success.main, 0.16)
                              : ativo
                              ? theme.palette.primary.main
                              : alpha(theme.palette.text.secondary, 0.12),
                            color: concluido
                              ? theme.palette.success.main
                              : ativo
                              ? theme.palette.primary.contrastText
                              : theme.palette.text.secondary,
                          }}
                        >
                          {concluido ? <CheckCircleIcon sx={{ fontSize: 16 }} /> : step.num}
                        </Box>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            variant="body2"
                            noWrap
                            sx={{
                              fontWeight: ativo ? 800 : 700,
                              color: ativo ? 'primary.main' : 'text.primary',
                              fontSize: '0.82rem',
                            }}
                          >
                            {step.titulo}
                          </Typography>
                          <Typography
                            variant="caption"
                            noWrap
                            sx={{ display: 'block', color: 'text.secondary' }}
                          >
                            {step.sub}
                          </Typography>
                        </Box>
                      </Box>
                    </Grid>
                  );
                })}
              </Grid>
            </Paper>

            {/* ── PASSO 1: ENVIAR PDF ── */}
            {passoAtivo === 1 && (
              <Stack spacing={2}>
                {renderBarraMetadados()}

                <Paper
                  elevation={0}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f) handleUploadArquivo(f);
                  }}
                  onClick={() => !carregando && fileInputRef.current?.click()}
                  sx={{
                    p: { xs: 4, md: 6 },
                    borderRadius: '10px',
                    border: `2px dashed ${alpha(theme.palette.primary.main, 0.4)}`,
                    bgcolor: alpha(theme.palette.primary.main, 0.03),
                    textAlign: 'center',
                    cursor: carregando ? 'wait' : 'pointer',
                    transition: 'all 0.2s ease',
                    '&:hover': {
                      borderColor: theme.palette.primary.main,
                      bgcolor: alpha(theme.palette.primary.main, 0.06),
                    },
                  }}
                >
                  {carregando ? (
                    <Stack spacing={1.5} sx={{ alignItems: 'center' }}>
                      <CircularProgress size={40} />
                      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                        Calculando hash SHA-256, lendo parcelas e enviando ao Storage...
                      </Typography>
                    </Stack>
                  ) : (
                    <Stack spacing={1.5} sx={{ alignItems: 'center' }}>
                      <Box
                        sx={{
                          width: 56,
                          height: 56,
                          borderRadius: '10px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          bgcolor: alpha(theme.palette.primary.main, 0.12),
                          color: theme.palette.primary.main,
                        }}
                      >
                        <PictureAsPdfIcon sx={{ fontSize: 32 }} />
                      </Box>
                      <Typography variant="h6" sx={{ fontWeight: 800 }}>
                        Arraste o relatório PDF da administradora ou clique para selecionar
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 520 }}>
                        O arquivo original é verificado contra duplicidades (SHA-256), arquivado com
                        segurança no Supabase Storage e cruzado automaticamente com suas vendas.
                      </Typography>
                      <Stack direction="row" spacing={1.5} sx={{ pt: 1, justifyContent: 'center', flexWrap: 'wrap' }}>
                        <Button
                          variant="contained"
                          startIcon={<UploadFileIcon />}
                          onClick={(e) => {
                            e.stopPropagation();
                            fileInputRef.current?.click();
                          }}
                          sx={{ borderRadius: '8px', fontWeight: 700, textTransform: 'none', px: 2.5 }}
                        >
                          Selecionar PDF
                        </Button>
                        <Button
                          variant="outlined"
                          color="inherit"
                          startIcon={<ContentPasteIcon />}
                          onClick={(e) => {
                            e.stopPropagation();
                            setMostrarColarTexto((prev) => !prev);
                          }}
                          sx={{
                            borderRadius: '8px',
                            fontWeight: 600,
                            textTransform: 'none',
                            borderColor: theme.palette.divider,
                          }}
                        >
                          Colar texto (fallback)
                        </Button>
                      </Stack>
                    </Stack>
                  )}
                </Paper>

                <Collapse in={mostrarColarTexto}>
                  <Paper
                    elevation={0}
                    sx={{
                      p: 2,
                      borderRadius: '10px',
                      border: `1px solid ${theme.palette.divider}`,
                      bgcolor: theme.palette.background.paper,
                    }}
                  >
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                      Colar conteúdo textual do relatório
                    </Typography>
                    <TextField
                      multiline
                      minRows={4}
                      maxRows={8}
                      fullWidth
                      placeholder="Cole aqui o texto copiado do PDF da administradora..."
                      value={textoManualInput}
                      onChange={(e) => setTextoManualInput(e.target.value)}
                      sx={{ '& .MuiInputBase-input': { fontSize: '0.8rem', fontFamily: 'monospace' } }}
                    />
                    <Stack direction="row" spacing={1} sx={{ mt: 1.5, justifyContent: 'flex-end' }}>
                      <Button
                        size="small"
                        onClick={() => setMostrarColarTexto(false)}
                        sx={{ textTransform: 'none' }}
                      >
                        Fechar
                      </Button>
                      <Button
                        size="small"
                        variant="contained"
                        disabled={!textoManualInput.trim()}
                        onClick={handleProcessarTextoManual}
                        sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 700 }}
                      >
                        Analisar texto
                      </Button>
                    </Stack>
                  </Paper>
                </Collapse>

                {dadosPdf && (
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Button
                      variant="contained"
                      endIcon={<ArrowForwardIcon />}
                      onClick={() => setPassoAtivo(2)}
                      sx={{ borderRadius: '8px', fontWeight: 700, textTransform: 'none' }}
                    >
                      Ir para Passo 2 — Conferir Parcelas
                    </Button>
                  </Box>
                )}
              </Stack>
            )}

            {/* ── PASSO 2: CONFERIR "DE QUEM SÃO AS PARCELAS" ── */}
            {passoAtivo === 2 && dadosPdf && (
              <Stack spacing={2}>
                {renderBarraMetadados()}

                {/* Banner objetivo de status / próxima pendência */}
                {resumo.isRelatorioProcessado ? (
                  <Alert
                    severity="success"
                    icon={<LockIcon />}
                    sx={{ borderRadius: '8px', fontWeight: 600 }}
                  >
                    <strong>Baixa Completa</strong> concluída e arquivada ({resumo.qtdJaRecebido}/
                    {resumo.totalItens} parcelas conciliadas e recebidas).
                  </Alert>
                ) : resumo.totalPendencias > 0 ? (
                  <Alert
                    severity="warning"
                    sx={{ borderRadius: '8px' }}
                    action={
                      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
                        <Button
                          size="small"
                          variant="outlined"
                          color="warning"
                          endIcon={<NavigateNextIcon />}
                          onClick={handleIrParaProximaPendencia}
                          sx={{ borderRadius: '6px', fontWeight: 700, textTransform: 'none' }}
                        >
                          Ir para próxima pendência
                        </Button>
                        {resumo.qtdSelecionados > 0 && validacaoSelecao.valido && (
                          <Button
                            size="small"
                            variant="contained"
                            color="success"
                            endIcon={<ArrowForwardIcon />}
                            onClick={() => setPassoAtivo(3)}
                            sx={{ borderRadius: '6px', fontWeight: 700, textTransform: 'none' }}
                          >
                            Avançar ({resumo.qtdSelecionados})
                          </Button>
                        )}
                      </Stack>
                    }
                  >
                    Existem <strong>{resumo.totalPendencias} pendência(s)</strong> (
                    {resumo.qtdNaoEncontrada} não encontrada(s) · {resumo.qtdDivergente}{' '}
                    divergente(s)), mas elas <strong>não bloqueiam</strong> as parcelas prontas:
                    você pode baixar as <strong>{resumo.qtdSelecionados}</strong> selecionada(s)
                    agora (marcando-as como recebidas) e o relatório ficará com status de{' '}
                    <strong>Baixa Parcial</strong> até 100% conciliado.
                  </Alert>
                ) : (
                  <Alert
                    severity="success"
                    sx={{ borderRadius: '8px' }}
                    action={
                      <Button
                        size="small"
                        variant="contained"
                        color="success"
                        endIcon={<ArrowForwardIcon />}
                        onClick={() => setPassoAtivo(3)}
                        sx={{ borderRadius: '6px', fontWeight: 700, textTransform: 'none' }}
                      >
                        Avançar para Confirmação
                      </Button>
                    }
                  >
                    <strong>100% dos contratos vinculados e validados!</strong>{' '}
                    {resumo.qtdSelecionados} parcela(s) pronta(s) para baixa ({formatarMoeda(resumo.valorSelecionado)}).
                  </Alert>
                )}

                {/* Cards de resumo por empresa (Comissão Filha vs Diferencial Mãe) */}
                {resumo.porEmpresa.length > 0 && (
                  <Grid container spacing={1.5}>
                    {resumo.porEmpresa.map((emp) => {
                      const ativo = filtroEmpresa === emp.id;
                      const totalEmpresaComMae = Number(
                        (emp.valorComissaoFilha + emp.valorDiferencialRecebidoMae).toFixed(2)
                      );
                      return (
                        <Grid key={emp.id} size={{ xs: 12, sm: 6, md: 3 }}>
                          <Paper
                            elevation={0}
                            onClick={() => setFiltroEmpresa(ativo ? 'TODAS' : emp.id)}
                            sx={{
                              p: 1.5,
                              borderRadius: '10px',
                              cursor: 'pointer',
                              border: ativo
                                ? `2px solid ${emp.cor}`
                                : `1px solid ${theme.palette.divider}`,
                              bgcolor: ativo
                                ? alpha(emp.cor, 0.08)
                                : theme.palette.background.paper,
                              transition: 'all 0.15s ease',
                              '&:hover': { borderColor: emp.cor },
                            }}
                          >
                            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                              <Chip
                                size="small"
                                label={emp.nome}
                                sx={{
                                  borderRadius: '6px',
                                  height: 22,
                                  fontWeight: 800,
                                  fontSize: '0.72rem',
                                  bgcolor: alpha(emp.cor, 0.14),
                                  color: emp.cor,
                                }}
                              />
                              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                                {emp.qtd} parc.
                              </Typography>
                            </Stack>
                            <Typography
                              variant="h6"
                              sx={{ fontWeight: 800, color: emp.cor, mt: 0.75, lineHeight: 1.2 }}
                            >
                              {formatarMoeda(totalEmpresaComMae)}
                            </Typography>
                            {emp.valorDiferencialMae > 0 && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: 'block', mt: 0.25 }}
                              >
                                Filha: <strong>{formatarMoeda(emp.valorComissaoFilha)}</strong> · Dif. Mãe:{' '}
                                <strong>{formatarMoeda(emp.valorDiferencialMae)}</strong>
                              </Typography>
                            )}
                            {emp.valorDiferencialRecebidoMae > 0 && (
                              <Typography
                                variant="caption"
                                sx={{ display: 'block', mt: 0.25, color: 'success.main', fontWeight: 700 }}
                              >
                                Inclui +{formatarMoeda(emp.valorDiferencialRecebidoMae)} dif. filhas
                              </Typography>
                            )}
                          </Paper>
                        </Grid>
                      );
                    })}

                    {/* Total Geral do PDF */}
                    <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                      <Paper
                        elevation={0}
                        onClick={() => setFiltroEmpresa('TODAS')}
                        sx={{
                          p: 1.5,
                          borderRadius: '10px',
                          cursor: 'pointer',
                          border: `1px dashed ${theme.palette.divider}`,
                          bgcolor: theme.palette.background.paper,
                        }}
                      >
                        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                          <Typography
                            variant="caption"
                            sx={{ fontWeight: 800, textTransform: 'uppercase', color: 'text.secondary' }}
                          >
                            Total Geral PDF
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                            {resumo.totalItens} parc.
                          </Typography>
                        </Stack>
                        <Typography
                          variant="h6"
                          sx={{ fontWeight: 800, color: 'success.main', mt: 0.75, lineHeight: 1.2 }}
                        >
                          {formatarMoeda(resumo.totalValorPdf)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                          Crédito base: {formatarMoeda(resumo.totalBasePdf)}
                        </Typography>
                      </Paper>
                    </Grid>
                  </Grid>
                )}

                {/* Toolbar: Seletor de visualização + Busca + 3 Badges + Opções Avançadas */}
                <Paper
                  elevation={0}
                  sx={{
                    p: 1.5,
                    borderRadius: '10px',
                    border: `1px solid ${theme.palette.divider}`,
                    bgcolor: theme.palette.background.paper,
                  }}
                >
                  <Stack
                    direction={{ xs: 'column', lg: 'row' }}
                    spacing={1.5}
                   sx={{ alignItems: { xs: 'stretch', lg: 'center' }, justifyContent: 'space-between' }}>
                    {/* Seletor de visualização */}
                    <ToggleButtonGroup
                      size="small"
                      exclusive
                      value={modoVisualizacao}
                      onChange={(_, val) => val && setModoVisualizacao(val)}
                      sx={{
                        '& .MuiToggleButton-root': {
                          textTransform: 'none',
                          fontWeight: 700,
                          fontSize: '0.76rem',
                          borderRadius: '8px',
                          px: 1.5,
                          gap: 0.6,
                        },
                      }}
                    >
                      <ToggleButton value="empresa_vendedor">
                        <AccountTreeIcon sx={{ fontSize: 16 }} />
                        Por Empresa → Vendedor
                      </ToggleButton>
                      <ToggleButton value="vendedor">
                        <PersonIcon sx={{ fontSize: 16 }} />
                        Por Vendedor
                      </ToggleButton>
                      <ToggleButton value="lista">
                        <ViewListIcon sx={{ fontSize: 16 }} />
                        Lista Plana
                      </ToggleButton>
                    </ToggleButtonGroup>

                    {/* Busca + 3 badges objetivos + Opções avançadas */}
                    <Stack
                      direction="row"
                      spacing={1}
                      useFlexGap
                     sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                      <TextField
                        size="small"
                        value={buscaDentroPdf}
                        onChange={(e) => setBuscaDentroPdf(e.target.value)}
                        placeholder="Buscar cliente, PAC, vendedor..."
                        sx={{
                          minWidth: 220,
                          '& .MuiOutlinedInput-root': { borderRadius: '8px', fontSize: '0.8rem' },
                        }}
                        slotProps={{
                          input: {
                            startAdornment: (
                              <InputAdornment position="start">
                                <SearchIcon sx={{ fontSize: 17, color: 'text.secondary' }} />
                              </InputAdornment>
                            ),
                            endAdornment: buscaDentroPdf ? (
                              <InputAdornment position="end">
                                <IconButton size="small" onClick={() => setBuscaDentroPdf('')}>
                                  <CloseIcon sx={{ fontSize: 14 }} />
                                </IconButton>
                              </InputAdornment>
                            ) : undefined,
                          },
                        }}
                      />

                      {/* Apenas 3 badges objetivos + Todos */}
                      {(
                        [
                          {
                            id: 'TODOS' as const,
                            label: `Todos (${resumo.totalItens})`,
                            color: theme.palette.primary.main,
                          },
                          {
                            id: 'IDENTIFICADA' as const,
                            label: `Identificada (${resumo.qtdIdentificada})`,
                            color: theme.palette.success.main,
                          },
                          {
                            id: 'DIVERGENTE' as const,
                            label: `Divergente (${resumo.qtdDivergente})`,
                            color: theme.palette.warning.main,
                          },
                          {
                            id: 'NAO_ENCONTRADA' as const,
                            label: `Não encontrada (${resumo.qtdNaoEncontrada})`,
                            color: theme.palette.error.main,
                          },
                        ] as const
                      ).map((b) => {
                        const ativo = filtroBadge === b.id;
                        return (
                          <Chip
                            key={b.id}
                            size="small"
                            label={b.label}
                            onClick={() => setFiltroBadge(b.id)}
                            variant={ativo ? 'filled' : 'outlined'}
                            sx={{
                              borderRadius: '6px',
                              fontWeight: 700,
                              fontSize: '0.73rem',
                              cursor: 'pointer',
                              bgcolor: ativo ? b.color : 'transparent',
                              color: ativo ? '#fff' : b.color,
                              borderColor: ativo ? b.color : alpha(b.color, 0.45),
                            }}
                          />
                        );
                      })}

                      <Button
                        size="small"
                        variant="outlined"
                        color="inherit"
                        startIcon={<TuneIcon sx={{ fontSize: 16 }} />}
                        onClick={(e) => setAnchorOpcoesAvancadas(e.currentTarget)}
                        sx={{
                          borderRadius: '8px',
                          textTransform: 'none',
                          fontWeight: 700,
                          fontSize: '0.76rem',
                          borderColor: theme.palette.divider,
                        }}
                      >
                        Opções avançadas
                      </Button>
                    </Stack>
                  </Stack>
                </Paper>

                {/* Popover de Opções Avançadas (3 switches movidos da área principal) */}
                <Popover
                  open={Boolean(anchorOpcoesAvancadas)}
                  anchorEl={anchorOpcoesAvancadas}
                  onClose={() => setAnchorOpcoesAvancadas(null)}
                  anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                  transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                  slotProps={{
                    paper: {
                      sx: {
                        p: 2,
                        width: 320,
                        borderRadius: '10px',
                        border: `1px solid ${theme.palette.divider}`,
                      },
                    },
                  }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1 }}>
                    Opções avançadas da baixa
                  </Typography>
                  <Stack spacing={0.5}>
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          disabled={resumo.isRelatorioProcessado}
                          checked={marcarParcelaPagaAutomaticamente}
                          onChange={(e) => setMarcarParcelaPagaAutomaticamente(e.target.checked)}
                        />
                      }
                      label={
                        <Typography variant="caption" sx={{ fontWeight: 600 }}>
                          Marcar parcela como &quot;Paga&quot; automaticamente
                        </Typography>
                      }
                    />
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          color="warning"
                          disabled={resumo.isRelatorioProcessado}
                          checked={atualizarComissaoParaValorPdf}
                          onChange={(e) => setAtualizarComissaoParaValorPdf(e.target.checked)}
                        />
                      }
                      label={
                        <Typography variant="caption" sx={{ fontWeight: 600 }}>
                          Usar valor do PDF em todas as comissões
                        </Typography>
                      }
                    />
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          color="info"
                          disabled={resumo.isRelatorioProcessado}
                          checked={corrigirDatasDivergentesAutomaticamente}
                          onChange={(e) =>
                            setCorrigirDatasDivergentesAutomaticamente(e.target.checked)
                          }
                        />
                      }
                      label={
                        <Typography variant="caption" sx={{ fontWeight: 600 }}>
                          Alinhar datas de venda divergentes p/ PDF
                        </Typography>
                      }
                    />
                  </Stack>

                  <Divider sx={{ my: 1.5 }} />

                  <Stack spacing={1}>
                    {resumo.totalPendencias > 0 && !resumo.isRelatorioProcessado && (
                      <Button
                        size="small"
                        fullWidth
                        variant="outlined"
                        color="warning"
                        startIcon={<AutoFixHighIcon />}
                        onClick={handleResolverTodasDivergenciasValor}
                        sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 700 }}
                      >
                        Aplicar valores do PDF nas divergências
                      </Button>
                    )}
                    <Button
                      size="small"
                      fullWidth
                      variant="outlined"
                      startIcon={<DownloadIcon />}
                      onClick={handleExportarAuditoriaPDF}
                      sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 700 }}
                    >
                      Exportar auditoria em PDF
                    </Button>
                  </Stack>
                </Popover>

                {/* ── CONTEÚDO PRINCIPAL DO PASSO 2 CONFORME VISUALIZAÇÃO ── */}
                {itensFiltrados.length === 0 ? (
                  <Paper
                    elevation={0}
                    sx={{
                      p: 4,
                      borderRadius: '10px',
                      border: `1px solid ${theme.palette.divider}`,
                      textAlign: 'center',
                    }}
                  >
                    <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                      Nenhuma parcela encontrada com os filtros atuais.
                    </Typography>
                    <Button
                      size="small"
                      sx={{ mt: 1, textTransform: 'none', fontWeight: 700 }}
                      onClick={() => {
                        setFiltroBadge('TODOS');
                        setFiltroEmpresa('TODAS');
                        setBuscaDentroPdf('');
                      }}
                    >
                      Limpar filtros
                    </Button>
                  </Paper>
                ) : modoVisualizacao === 'empresa_vendedor' ? (
                  <Stack spacing={2}>
                    {/* Bloco destacado para Contratos Não Encontrados */}
                    {gruposEmpresaVendedor.naoEncontrados.length > 0 && (
                      <Paper
                        elevation={0}
                        sx={{
                          borderRadius: '10px',
                          overflow: 'hidden',
                          border: `1.5px solid ${alpha(theme.palette.error.main, 0.45)}`,
                          bgcolor: theme.palette.background.paper,
                        }}
                      >
                        <Box
                          sx={{
                            px: 2,
                            py: 1.25,
                            bgcolor: alpha(theme.palette.error.main, 0.08),
                            borderBottom: `1px solid ${alpha(theme.palette.error.main, 0.2)}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 1,
                          }}
                        >
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                            <CancelIcon sx={{ color: 'error.main', fontSize: 20 }} />
                            <Typography variant="subtitle2" sx={{ fontWeight: 800, color: 'error.main' }}>
                              Contratos Não Encontrados ({gruposEmpresaVendedor.naoEncontrados.length})
                            </Typography>
                          </Stack>
                          <Typography variant="caption" color="error.main" sx={{ fontWeight: 700 }}>
                            Ficarão pendentes se não vinculadas (não bloqueiam as demais)
                          </Typography>
                        </Box>
                        {renderTabelaParcelas(gruposEmpresaVendedor.naoEncontrados, false)}
                      </Paper>
                    )}

                    {/* Grupos por Empresa -> Vendedor aninhado */}
                    {gruposEmpresaVendedor.empresasList.map((emp) => {
                      const chaveEmp = `emp_${emp.empresaId}`;
                      const recolhidoEmp = !!gruposRecolhidos[chaveEmp];
                      return (
                        <Paper
                          key={emp.empresaId}
                          elevation={0}
                          sx={{
                            borderRadius: '10px',
                            overflow: 'hidden',
                            border: `1px solid ${theme.palette.divider}`,
                            bgcolor: theme.palette.background.paper,
                          }}
                        >
                          {/* Cabeçalho da Empresa */}
                          <Box
                            onClick={() => toggleGrupo(chaveEmp)}
                            sx={{
                              px: 2,
                              py: 1.4,
                              cursor: 'pointer',
                              bgcolor: alpha(emp.cor, 0.08),
                              borderBottom: recolhidoEmp
                                ? 'none'
                                : `1px solid ${theme.palette.divider}`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: 1.5,
                            }}
                          >
                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                              <IconButton size="small" sx={{ p: 0.25 }}>
                                {recolhidoEmp ? (
                                  <KeyboardArrowRightIcon fontSize="small" />
                                ) : (
                                  <KeyboardArrowDownIcon fontSize="small" />
                                )}
                              </IconButton>
                              <BusinessIcon sx={{ color: emp.cor, fontSize: 20 }} />
                              <Typography variant="subtitle1" sx={{ fontWeight: 800, color: emp.cor }}>
                                {emp.empresaNome}
                              </Typography>
                              <Chip
                                size="small"
                                label={`${emp.qtd} parcela(s) · ${emp.vendedores.length} vendedor(es)`}
                                sx={{
                                  borderRadius: '6px',
                                  height: 22,
                                  fontWeight: 700,
                                  fontSize: '0.7rem',
                                  bgcolor: alpha(emp.cor, 0.14),
                                  color: emp.cor,
                                }}
                              />
                              {emp.qtdPendencias > 0 && (
                                <Chip
                                  size="small"
                                  label={`${emp.qtdPendencias} divergente(s)`}
                                  sx={{
                                    borderRadius: '6px',
                                    height: 22,
                                    fontWeight: 700,
                                    fontSize: '0.7rem',
                                    bgcolor: alpha(theme.palette.warning.main, 0.16),
                                    color: theme.palette.warning.dark,
                                  }}
                                />
                              )}
                            </Stack>

                            <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                              <Box sx={{ textAlign: 'right' }}>
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.1 }}>
                                  Comissão {emp.diferencialMae > 0 ? 'Filha' : 'Empresa'}
                                </Typography>
                                <Typography variant="body2" sx={{ fontWeight: 800, color: 'success.main' }}>
                                  {formatarMoeda(emp.comissaoFilha)}
                                </Typography>
                              </Box>
                              {emp.diferencialMae > 0 && (
                                <Box sx={{ textAlign: 'right' }}>
                                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.1 }}>
                                    Diferencial Mãe
                                  </Typography>
                                  <Typography variant="body2" sx={{ fontWeight: 800, color: 'primary.main' }}>
                                    {formatarMoeda(emp.diferencialMae)}
                                  </Typography>
                                </Box>
                              )}
                              <Box sx={{ textAlign: 'right' }}>
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.1 }}>
                                  Total PDF
                                </Typography>
                                <Typography variant="body2" sx={{ fontWeight: 800 }}>
                                  {formatarMoeda(emp.totalPdf)}
                                </Typography>
                              </Box>
                              <Tooltip title="Gerar PDF do Relatório de Pagamento desta empresa">
                                <Button
                                  size="small"
                                  variant="outlined"
                                  startIcon={<PictureAsPdfIcon sx={{ fontSize: '16px !important' }} />}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleExportarRelatorioPagamentoEmpresaPDF(emp);
                                  }}
                                  sx={{
                                    borderRadius: '8px',
                                    textTransform: 'none',
                                    fontWeight: 700,
                                    fontSize: '0.75rem',
                                    minWidth: 'auto',
                                    px: 1.25,
                                    py: 0.4,
                                    color: theme.palette.mode === 'dark' ? '#fbbf24' : '#b45309',
                                    borderColor: alpha('#f59e0b', 0.45),
                                    bgcolor: alpha('#f59e0b', 0.08),
                                    '&:hover': {
                                      borderColor: '#f59e0b',
                                      bgcolor: alpha('#f59e0b', 0.16),
                                    },
                                  }}
                                >
                                  PDF
                                </Button>
                              </Tooltip>
                            </Stack>
                          </Box>

                          {/* Vendedores aninhados */}
                          <Collapse in={!recolhidoEmp} unmountOnExit>
                            <Stack divider={<Divider />}>
                              {emp.vendedores.map((vend) => {
                                const chaveVend = `emp_${emp.empresaId}_vend_${vend.vendedorNome}`;
                                const recolhidoVend = !!gruposRecolhidos[chaveVend];
                                return (
                                  <Box key={chaveVend}>
                                    <Box
                                      onClick={() => toggleGrupo(chaveVend)}
                                      sx={{
                                        px: 2.5,
                                        py: 1,
                                        cursor: 'pointer',
                                        bgcolor: alpha(theme.palette.action.hover, 0.35),
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        flexWrap: 'wrap',
                                        gap: 1,
                                      }}
                                    >
                                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                        <IconButton size="small" sx={{ p: 0.2 }}>
                                          {recolhidoVend ? (
                                            <KeyboardArrowRightIcon sx={{ fontSize: 16 }} />
                                          ) : (
                                            <KeyboardArrowDownIcon sx={{ fontSize: 16 }} />
                                          )}
                                        </IconButton>
                                        <PersonIcon sx={{ fontSize: 17, color: 'text.secondary' }} />
                                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                          {vend.vendedorNome}
                                        </Typography>
                                        <Chip
                                          size="small"
                                          label={`${vend.qtd} parc.`}
                                          variant="outlined"
                                          sx={{ borderRadius: '6px', height: 20, fontSize: '0.68rem', fontWeight: 700 }}
                                        />
                                        {vend.qtdPendencias > 0 && (
                                          <Chip
                                            size="small"
                                            label={`${vend.qtdPendencias} pend.`}
                                            sx={{
                                              borderRadius: '6px',
                                              height: 20,
                                              fontSize: '0.68rem',
                                              fontWeight: 700,
                                              bgcolor: alpha(theme.palette.warning.main, 0.16),
                                              color: theme.palette.warning.dark,
                                            }}
                                          />
                                        )}
                                      </Stack>

                                      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                                        <Typography variant="caption" color="text.secondary">
                                          {vend.diferencialMae > 0 ? 'Filha: ' : 'Comissão: '}
                                          <strong style={{ color: theme.palette.success.main }}>
                                            {formatarMoeda(vend.comissaoFilha)}
                                          </strong>
                                        </Typography>
                                        {vend.diferencialMae > 0 && (
                                          <Typography variant="caption" color="text.secondary">
                                            Dif. Mãe:{' '}
                                            <strong style={{ color: theme.palette.primary.main }}>
                                              {formatarMoeda(vend.diferencialMae)}
                                            </strong>
                                          </Typography>
                                        )}
                                        <Typography variant="caption" sx={{ fontWeight: 800 }}>
                                          PDF: {formatarMoeda(vend.totalPdf)}
                                        </Typography>
                                      </Stack>
                                    </Box>
                                    <Collapse in={!recolhidoVend} unmountOnExit>
                                      {renderTabelaParcelas(vend.itens, false)}
                                    </Collapse>
                                  </Box>
                                );
                              })}
                            </Stack>
                          </Collapse>
                        </Paper>
                      );
                    })}
                  </Stack>
                ) : modoVisualizacao === 'vendedor' ? (
                  <Stack spacing={2}>
                    {gruposPorVendedor.naoEncontrados.length > 0 && (
                      <Paper
                        elevation={0}
                        sx={{
                          borderRadius: '10px',
                          overflow: 'hidden',
                          border: `1.5px solid ${alpha(theme.palette.error.main, 0.45)}`,
                          bgcolor: theme.palette.background.paper,
                        }}
                      >
                        <Box
                          sx={{
                            px: 2,
                            py: 1.25,
                            bgcolor: alpha(theme.palette.error.main, 0.08),
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                          }}
                        >
                          <CancelIcon sx={{ color: 'error.main', fontSize: 20 }} />
                          <Typography variant="subtitle2" sx={{ fontWeight: 800, color: 'error.main' }}>
                            Contratos Não Encontrados ({gruposPorVendedor.naoEncontrados.length})
                          </Typography>
                        </Box>
                        {renderTabelaParcelas(gruposPorVendedor.naoEncontrados, false)}
                      </Paper>
                    )}

                    {gruposPorVendedor.lista.map((vend) => {
                      const chave = `flat_vend_${vend.vendedorNome}`;
                      const recolhido = !!gruposRecolhidos[chave];
                      return (
                        <Paper
                          key={chave}
                          elevation={0}
                          sx={{
                            borderRadius: '10px',
                            overflow: 'hidden',
                            border: `1px solid ${theme.palette.divider}`,
                            bgcolor: theme.palette.background.paper,
                          }}
                        >
                          <Box
                            onClick={() => toggleGrupo(chave)}
                            sx={{
                              px: 2,
                              py: 1.25,
                              cursor: 'pointer',
                              bgcolor: alpha(theme.palette.primary.main, 0.06),
                              borderBottom: recolhido ? 'none' : `1px solid ${theme.palette.divider}`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: 1,
                            }}
                          >
                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                              <IconButton size="small" sx={{ p: 0.25 }}>
                                {recolhido ? (
                                  <KeyboardArrowRightIcon fontSize="small" />
                                ) : (
                                  <KeyboardArrowDownIcon fontSize="small" />
                                )}
                              </IconButton>
                              <PersonIcon sx={{ color: 'primary.main', fontSize: 20 }} />
                              <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                                {vend.vendedorNome}
                              </Typography>
                              {vend.empresasLista.map((empN) => (
                                <Chip
                                  key={empN}
                                  size="small"
                                  label={empN}
                                  variant="outlined"
                                  sx={{ borderRadius: '6px', height: 20, fontSize: '0.68rem', fontWeight: 700 }}
                                />
                              ))}
                              <Chip
                                size="small"
                                label={`${vend.qtd} parcela(s)`}
                                sx={{ borderRadius: '6px', height: 20, fontSize: '0.68rem', fontWeight: 700 }}
                              />
                            </Stack>

                            <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                              <Typography variant="caption" color="text.secondary">
                                {vend.diferencialMae > 0 ? 'Filha: ' : 'Comissão: '}
                                <strong style={{ color: theme.palette.success.main }}>
                                  {formatarMoeda(vend.comissaoFilha)}
                                </strong>
                              </Typography>
                              {vend.diferencialMae > 0 && (
                                <Typography variant="caption" color="text.secondary">
                                  Dif. Mãe:{' '}
                                  <strong style={{ color: theme.palette.primary.main }}>
                                    {formatarMoeda(vend.diferencialMae)}
                                  </strong>
                                </Typography>
                              )}
                              <Typography variant="body2" sx={{ fontWeight: 800 }}>
                                {formatarMoeda(vend.totalPdf)}
                              </Typography>
                            </Stack>
                          </Box>
                          <Collapse in={!recolhido} unmountOnExit>
                            {renderTabelaParcelas(vend.itens, true)}
                          </Collapse>
                        </Paper>
                      );
                    })}
                  </Stack>
                ) : (
                  <Paper
                    elevation={0}
                    sx={{
                      borderRadius: '10px',
                      overflow: 'hidden',
                      border: `1px solid ${theme.palette.divider}`,
                      bgcolor: theme.palette.background.paper,
                    }}
                  >
                    {renderTabelaParcelas(itensFiltrados, true)}
                  </Paper>
                )}
              </Stack>
            )}

            {/* ── PASSO 3: CONFIRMAR BAIXA & ARQUIVAR ── */}
            {passoAtivo === 3 && dadosPdf && (
              <Stack spacing={2}>
                {(resumo.totalPendencias > 0 ||
                  resumo.qtdJaRecebido + resumo.qtdSelecionados < resumo.totalItens) &&
                  !resumo.isRelatorioProcessado && (
                    <Alert
                      severity="info"
                      sx={{ borderRadius: '10px' }}
                      action={
                        resumo.totalPendencias > 0 ? (
                          <Button
                            size="small"
                            variant="outlined"
                            color="info"
                            endIcon={<NavigateNextIcon />}
                            onClick={handleIrParaProximaPendencia}
                            sx={{ borderRadius: '6px', fontWeight: 700, textTransform: 'none' }}
                          >
                            Revisar pendências
                          </Button>
                        ) : undefined
                      }
                    >
                      <strong>Baixa Parcial do Relatório:</strong> ao confirmar agora, as{' '}
                      <strong>{resumo.qtdSelecionados}</strong> parcela(s) selecionada(s) serão
                      marcadas imediatamente como <strong>recebidas</strong>. Enquanto restarem
                      parcelas em aberto ({resumo.totalItens - (resumo.qtdJaRecebido + resumo.qtdSelecionados)}{' '}
                      restante(s)), o relatório ficará arquivado como <strong>Baixa Parcial</strong>{' '}
                      e só passará para <strong>Baixa Completa</strong> quando 100% das parcelas
                      forem conciliadas.
                    </Alert>
                  )}

                {/* KPIs finais */}
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                    <Paper
                      elevation={0}
                      sx={{
                        p: 2,
                        borderRadius: '10px',
                        border: `1px solid ${theme.palette.divider}`,
                        bgcolor: theme.palette.background.paper,
                      }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                        PARCELAS A BAIXAR AGORA
                      </Typography>
                      <Typography variant="h5" sx={{ fontWeight: 800, color: 'primary.main', mt: 0.5 }}>
                        {resumo.qtdSelecionados} / {resumo.totalItens}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {resumo.qtdJaRecebido} já recebida(s) antes
                      </Typography>
                    </Paper>
                  </Grid>

                  <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                    <Paper
                      elevation={0}
                      sx={{
                        p: 2,
                        borderRadius: '10px',
                        border: `1px solid ${theme.palette.divider}`,
                        bgcolor: theme.palette.background.paper,
                      }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                        VALOR DA BAIXA
                      </Typography>
                      <Typography variant="h5" sx={{ fontWeight: 800, color: 'success.main', mt: 0.5 }}>
                        {formatarMoeda(resumo.valorSelecionado)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Total PDF: {formatarMoeda(resumo.totalValorPdf)}
                      </Typography>
                    </Paper>
                  </Grid>

                  <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                    <Paper
                      elevation={0}
                      sx={{
                        p: 2,
                        borderRadius: '10px',
                        border: `1px solid ${theme.palette.divider}`,
                        bgcolor: theme.palette.background.paper,
                      }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                        METADADOS DO ARQUIVO
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 800, mt: 0.6 }} noWrap>
                        Doc nº {numeroRelatorioInput || 'S/N'} · {formatarCompetencia(competenciaInput)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                        {obterNomeAdministradora(administradoraIdInput, dadosPdf.nomePN)} ·{' '}
                        {formatarData(dataRelatorioInput)}
                      </Typography>
                    </Paper>
                  </Grid>

                  <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                    <Paper
                      elevation={0}
                      sx={{
                        p: 2,
                        borderRadius: '10px',
                        border: `1px solid ${theme.palette.divider}`,
                        bgcolor: theme.palette.background.paper,
                      }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                        ARQUIVAMENTO STORAGE
                      </Typography>
                      <Stack direction="row" spacing={0.75} sx={{ mt: 0.75, alignItems: 'center' }}>
                        {storageUpload.status === 'ok' ? (
                          <CloudDoneIcon sx={{ color: 'success.main', fontSize: 20 }} />
                        ) : (
                          <CloudOffIcon sx={{ color: 'warning.main', fontSize: 20 }} />
                        )}
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {storageUpload.status === 'ok'
                            ? 'PDF original salvo'
                            : 'Somente dados/local'}
                        </Typography>
                      </Stack>
                      <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                        {usuarioLogado?.nome ? `Por ${usuarioLogado.nome}` : nomeArquivo}
                      </Typography>
                    </Paper>
                  </Grid>
                </Grid>

                {/* Tabelas resumo: Por Empresa e Por Vendedor */}
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, lg: 6 }}>
                    <Paper
                      elevation={0}
                      sx={{
                        borderRadius: '10px',
                        overflow: 'hidden',
                        border: `1px solid ${theme.palette.divider}`,
                        bgcolor: theme.palette.background.paper,
                      }}
                    >
                      <Box sx={{ px: 2, py: 1.25, borderBottom: `1px solid ${theme.palette.divider}` }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                          Rateio por Empresa (Filha vs Diferencial Mãe)
                        </Typography>
                      </Box>
                      <TableContainer>
                        <Table size="small">
                          <TableHead>
                            <TableRow>
                              <TableCell sx={{ fontWeight: 700, fontSize: '0.72rem' }}>Empresa</TableCell>
                              <TableCell align="center" sx={{ fontWeight: 700, fontSize: '0.72rem' }}>
                                Parc.
                              </TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700, fontSize: '0.72rem' }}>
                                Comissão Filha
                              </TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700, fontSize: '0.72rem' }}>
                                Dif. Mãe
                              </TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700, fontSize: '0.72rem' }}>
                                Total PDF
                              </TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {resumo.porEmpresa.map((e) => (
                              <TableRow key={e.id}>
                                <TableCell sx={{ fontWeight: 700 }}>{e.nome}</TableCell>
                                <TableCell align="center">{e.qtd}</TableCell>
                                <TableCell align="right" sx={{ fontWeight: 700, color: 'success.main' }}>
                                  {formatarMoeda(e.valorComissaoFilha)}
                                </TableCell>
                                <TableCell align="right" sx={{ fontWeight: 700, color: 'primary.main' }}>
                                  {e.valorDiferencialMae > 0
                                    ? formatarMoeda(e.valorDiferencialMae)
                                    : e.valorDiferencialRecebidoMae > 0
                                    ? `+${formatarMoeda(e.valorDiferencialRecebidoMae)}`
                                    : '—'}
                                </TableCell>
                                <TableCell align="right" sx={{ fontWeight: 800 }}>
                                  {formatarMoeda(e.valorComissaoPdfBruto)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </TableContainer>
                    </Paper>
                  </Grid>

                  <Grid size={{ xs: 12, lg: 6 }}>
                    <Paper
                      elevation={0}
                      sx={{
                        borderRadius: '10px',
                        overflow: 'hidden',
                        border: `1px solid ${theme.palette.divider}`,
                        bgcolor: theme.palette.background.paper,
                      }}
                    >
                      <Box sx={{ px: 2, py: 1.25, borderBottom: `1px solid ${theme.palette.divider}` }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                          Rateio por Vendedor
                        </Typography>
                      </Box>
                      <TableContainer sx={{ maxHeight: 320 }}>
                        <Table size="small" stickyHeader>
                          <TableHead>
                            <TableRow>
                              <TableCell sx={{ fontWeight: 700, fontSize: '0.72rem' }}>Vendedor</TableCell>
                              <TableCell sx={{ fontWeight: 700, fontSize: '0.72rem' }}>Empresa</TableCell>
                              <TableCell align="center" sx={{ fontWeight: 700, fontSize: '0.72rem' }}>
                                Parc.
                              </TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700, fontSize: '0.72rem' }}>
                                Total PDF
                              </TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {resumo.porVendedor.map((v) => (
                              <TableRow key={v.chave}>
                                <TableCell sx={{ fontWeight: 700 }}>{v.vendedorNome}</TableCell>
                                <TableCell>{v.empresaNome}</TableCell>
                                <TableCell align="center">{v.qtd}</TableCell>
                                <TableCell align="right" sx={{ fontWeight: 800 }}>
                                  {formatarMoeda(v.totalPdf)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </TableContainer>
                    </Paper>
                  </Grid>
                </Grid>
              </Stack>
            )}
          </>
        )}

        {/* ================================================================ */}
        {/* ABA 2: PDFs ARQUIVADOS                                           */}
        {/* ================================================================ */}
        {abaPrincipal === 'arquivados' && (
          <Stack spacing={2}>
            {/* Filtros da biblioteca */}
            <Paper
              elevation={0}
              sx={{
                p: 1.75,
                borderRadius: '10px',
                border: `1px solid ${theme.palette.divider}`,
                bgcolor: theme.palette.background.paper,
              }}
            >
              <Grid container spacing={1.5} sx={{ alignItems: 'center' }}>
                <Grid size={{ xs: 12, md: 5 }}>
                  <TextField
                    fullWidth
                    size="small"
                    value={buscaArquivados}
                    onChange={(e) => setBuscaArquivados(e.target.value)}
                    placeholder="Buscar por competência, administradora, nº relatório, arquivo ou PAC..."
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <InputAdornment position="start">
                            <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                          </InputAdornment>
                        ),
                        endAdornment: buscaArquivados ? (
                          <InputAdornment position="end">
                            <IconButton size="small" onClick={() => setBuscaArquivados('')}>
                              <CloseIcon sx={{ fontSize: 15 }} />
                            </IconButton>
                          </InputAdornment>
                        ) : undefined,
                      },
                    }}
                  />
                </Grid>

                <Grid size={{ xs: 6, md: 3 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Administradora</InputLabel>
                    <Select
                      label="Administradora"
                      value={filtroAdmArquivados}
                      onChange={(e) => setFiltroAdmArquivados(e.target.value)}
                      sx={{ borderRadius: '8px' }}
                    >
                      <MenuItem value="TODAS">Todas</MenuItem>
                      {administradorasAtivas.map((adm) => (
                        <MenuItem key={adm.id} value={adm.id}>
                          {adm.nome}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid size={{ xs: 6, md: 4 }}>
                  <Stack direction="row" spacing={0.75} sx={{ justifyContent: { xs: 'flex-start', md: 'flex-end' }, flexWrap: 'wrap' }}>
                    {(
                      [
                        { id: 'TODOS' as const, label: 'Todos' },
                        { id: 'CONCLUIDO' as const, label: 'Baixa Completa' },
                        { id: 'PARCIAL' as const, label: 'Baixa Parcial' },
                        { id: 'PENDENTE' as const, label: 'Pendentes' },
                      ] as const
                    ).map((st) => (
                      <Chip
                        key={st.id}
                        size="small"
                        label={st.label}
                        onClick={() => setFiltroStatusArquivados(st.id)}
                        variant={filtroStatusArquivados === st.id ? 'filled' : 'outlined'}
                        color={
                          filtroStatusArquivados === st.id
                            ? st.id === 'CONCLUIDO'
                              ? 'success'
                              : st.id === 'PARCIAL'
                                ? 'info'
                                : st.id === 'PENDENTE'
                                  ? 'warning'
                                  : 'primary'
                            : 'default'
                        }
                        sx={{ borderRadius: '6px', fontWeight: 700, cursor: 'pointer' }}
                      />
                    ))}
                  </Stack>
                </Grid>
              </Grid>
            </Paper>

            {/* Tabela de PDFs Arquivados */}
            {relatoriosArquivadosFiltrados.length === 0 ? (
              <Paper
                elevation={0}
                sx={{
                  p: 5,
                  borderRadius: '10px',
                  border: `1px solid ${theme.palette.divider}`,
                  bgcolor: theme.palette.background.paper,
                  textAlign: 'center',
                }}
              >
                <PictureAsPdfIcon sx={{ fontSize: 44, color: 'text.disabled', mb: 1 }} />
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  Nenhum relatório PDF encontrado
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Importe um relatório na aba &quot;Nova Conferência&quot; para arquivá-lo aqui.
                </Typography>
                <Button
                  variant="contained"
                  startIcon={<UploadFileIcon />}
                  onClick={iniciarNovaConferencia}
                  sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 700 }}
                >
                  Iniciar Nova Conferência
                </Button>
              </Paper>
            ) : (
              <TableContainer
                component={Paper}
                elevation={0}
                sx={{
                  borderRadius: '10px',
                  border: `1px solid ${theme.palette.divider}`,
                  bgcolor: theme.palette.background.paper,
                }}
              >
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      {[
                        'Relatório / Arquivo',
                        'Administradora',
                        'Competência',
                        'Status',
                        'Parcelas & Valor Total',
                        'Ações',
                      ].map((h, i) => (
                        <TableCell
                          key={h}
                          align={i === 4 ? 'right' : i === 5 ? 'right' : 'left'}
                          sx={{
                            bgcolor: alpha(theme.palette.action.hover, 0.45),
                            fontWeight: 700,
                            fontSize: '0.7rem',
                            textTransform: 'uppercase',
                            color: 'text.secondary',
                          }}
                        >
                          {h}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {relatoriosArquivadosFiltrados.map((rel) => {
                      const statusInfo = obterStatusRelatorioSalvo(rel);
                      const temPdfStorage = Boolean(rel.storagePath);
                      const admLabel = obterNomeAdministradora(
                        rel.administradoraId,
                        rel.administradoraNome || rel.nomePN
                      );

                      return (
                        <TableRow key={rel.id} hover>
                          <TableCell>
                            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                              <PictureAsPdfIcon
                                sx={{
                                  fontSize: 22,
                                  color: statusInfo.isProcessado ? 'success.main' : 'primary.main',
                                }}
                              />
                              <Box sx={{ minWidth: 0 }}>
                                <Typography variant="body2" sx={{ fontWeight: 800 }}>
                                  Doc nº {rel.numeroDocumento || 'S/N'}
                                </Typography>
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  noWrap
                                  sx={{ display: 'block', maxWidth: 260 }}
                                >
                                  {rel.nomeArquivo}
                                  {rel.arquivoTamanhoBytes
                                    ? ` · ${formatarTamanhoArquivo(rel.arquivoTamanhoBytes)}`
                                    : ''}
                                </Typography>
                                {rel.usuarioNome && (
                                  <Typography variant="caption" color="text.disabled">
                                    Conferido por {rel.usuarioNome}
                                  </Typography>
                                )}
                              </Box>
                            </Stack>
                          </TableCell>

                          <TableCell>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {admLabel}
                            </Typography>
                            {rel.notaFiscalInput && (
                              <Typography variant="caption" color="text.secondary">
                                NF: {rel.notaFiscalInput}
                              </Typography>
                            )}
                          </TableCell>

                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <Chip
                              size="small"
                              label={formatarCompetencia(
                                rel.competencia || rel.dataRecebimentoInput?.slice(0, 7)
                              )}
                              variant="outlined"
                              sx={{ borderRadius: '6px', fontWeight: 700, fontSize: '0.74rem' }}
                            />
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: 'block', mt: 0.3 }}
                            >
                              {rel.dataGeracaoBr || formatarData(rel.dataRecebimentoInput)}
                            </Typography>
                          </TableCell>

                          <TableCell>
                            <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                              <PdfStatusRelatorioChip
                                rotuloStatus={statusInfo.rotuloStatus}
                              />
                              {temPdfStorage && (
                                <Typography
                                  variant="caption"
                                  sx={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 0.4,
                                    color: 'success.main',
                                    fontWeight: 600,
                                    fontSize: '0.68rem',
                                  }}
                                >
                                  <CloudDoneIcon sx={{ fontSize: 13 }} /> PDF original salvo
                                </Typography>
                              )}
                            </Stack>
                          </TableCell>

                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Typography variant="body2" sx={{ fontWeight: 800, color: 'primary.main' }}>
                              {formatarMoeda(rel.totalLiquido)}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {statusInfo.recebidosCount}/{statusInfo.totalItens} parcela(s) recebida(s)
                            </Typography>
                          </TableCell>

                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Stack direction="row" spacing={0.75} sx={{ justifyContent: 'flex-end' }}>
                              <Tooltip
                                title={
                                  temPdfStorage
                                    ? 'Abrir PDF original arquivado no Supabase Storage'
                                    : 'PDF original não disponível no Storage (importação anterior ou texto colado)'
                                }
                              >
                                <span>
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    disabled={!temPdfStorage || baixandoPdfId === rel.id}
                                    startIcon={
                                      baixandoPdfId === rel.id ? (
                                        <CircularProgress size={14} />
                                      ) : (
                                        <DownloadIcon sx={{ fontSize: 16 }} />
                                      )
                                    }
                                    onClick={() => handleBaixarPdfOriginal(rel)}
                                    sx={{
                                      borderRadius: '8px',
                                      textTransform: 'none',
                                      fontWeight: 700,
                                      fontSize: '0.74rem',
                                    }}
                                  >
                                    Baixar PDF Original
                                  </Button>
                                </span>
                              </Tooltip>

                              <Button
                                size="small"
                                variant="contained"
                                color={statusInfo.isParcial ? 'info' : 'primary'}
                                startIcon={<ReplayIcon sx={{ fontSize: 16 }} />}
                                onClick={() => reabrirRelatorioSalvo(rel)}
                                sx={{
                                  borderRadius: '8px',
                                  textTransform: 'none',
                                  fontWeight: 700,
                                  fontSize: '0.74rem',
                                }}
                              >
                                {statusInfo.isParcial ? 'Continuar baixa' : 'Reabrir conferência'}
                              </Button>

                              <Tooltip title="Excluir relatório arquivado">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => handleExcluirRelatorioSalvo(rel)}
                                >
                                  <DeleteIcon sx={{ fontSize: 18 }} />
                                </IconButton>
                              </Tooltip>
                            </Stack>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Stack>
        )}
      </Box>

      {/* Rodapé de navegação e confirmação (visível na Aba 1 quando há PDF carregado) */}
      {abaPrincipal === 'conferencia' && dadosPdf && (
        <Box
          sx={{
            px: { xs: 2, md: 3 },
            py: 1.5,
            bgcolor: theme.palette.background.paper,
            borderTop: `1px solid ${theme.palette.divider}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1.5,
            flexShrink: 0,
          }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <PdfStatusRelatorioChip
              rotuloStatus={resumo.rotuloStatusRelatorio}
              conciliados={resumo.qtdJaRecebido}
              totalItens={resumo.totalItens}
            />
            {resumo.isRelatorioProcessado ? (
              <Typography variant="caption" sx={{ color: 'success.main', fontWeight: 700 }}>
                Baixa Completa concluída (100% das parcelas conciliadas e recebidas).
              </Typography>
            ) : resumo.qtdJaRecebido + resumo.qtdSelecionados < resumo.totalItens ||
              resumo.totalPendencias > 0 ? (
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                Baixar <strong>{resumo.qtdSelecionados}</strong> selecionada(s) agora (
                <strong style={{ color: theme.palette.success.main }}>
                  {formatarMoeda(resumo.valorSelecionado)}
                </strong>
                ) · Relatório ficará em{' '}
                <strong style={{ color: theme.palette.info.main }}>Baixa Parcial</strong> até 100%
                conciliado.
              </Typography>
            ) : (
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                Pronto para <strong>Baixa Completa</strong> de{' '}
                <strong>{resumo.qtdSelecionados}</strong> parcela(s) · Total:{' '}
                <strong style={{ color: theme.palette.success.main }}>
                  {formatarMoeda(resumo.valorSelecionado)}
                </strong>
              </Typography>
            )}
          </Stack>

          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
            {passoAtivo > 1 && (
              <Button
                variant="outlined"
                color="inherit"
                startIcon={<ArrowBackIcon />}
                disabled={salvando}
                onClick={() => setPassoAtivo((p) => (p === 3 ? 2 : 1))}
                sx={{
                  borderRadius: '8px',
                  textTransform: 'none',
                  fontWeight: 600,
                  borderColor: theme.palette.divider,
                }}
              >
                Voltar passo
              </Button>
            )}

            {passoAtivo === 2 && (
              <Button
                variant="contained"
                endIcon={<ArrowForwardIcon />}
                onClick={() => setPassoAtivo(3)}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 700 }}
              >
                Revisar e Confirmar
              </Button>
            )}

            {passoAtivo === 3 && (() => {
              const vaiFicarBaixaParcial =
                resumo.totalPendencias > 0 ||
                resumo.qtdJaRecebido + resumo.qtdSelecionados < resumo.totalItens;
              const motivoBotaoDesabilitado = resumo.isRelatorioProcessado
                ? 'Este relatório já atingiu Baixa Completa (100% conciliado)'
                : !validacaoSelecao.valido
                ? validacaoSelecao.mensagemErro || 'Conflito de parent_id na seleção'
                : resumo.qtdSelecionados === 0
                ? 'Selecione ao menos 1 parcela identificada para baixar'
                : !numeroRelatorioInput.trim()
                ? 'Informe o nº do relatório na barra de metadados'
                : !dataRelatorioInput
                ? 'Informe a data do relatório na barra de metadados'
                : '';

              return (
                <Tooltip title={motivoBotaoDesabilitado}>
                  <span>
                    <Button
                      variant="contained"
                      color={vaiFicarBaixaParcial ? 'info' : 'success'}
                      disabled={
                        salvando ||
                        resumo.isRelatorioProcessado ||
                        !validacaoSelecao.valido ||
                        resumo.qtdSelecionados === 0 ||
                        !numeroRelatorioInput.trim() ||
                        !dataRelatorioInput
                      }
                      startIcon={
                        salvando ? (
                          <CircularProgress size={16} color="inherit" />
                        ) : resumo.isRelatorioProcessado ? (
                          <LockIcon />
                        ) : (
                          <CheckCircleIcon />
                        )
                      }
                      onClick={handleConfirmarBaixaEmLote}
                      sx={{
                        borderRadius: '8px',
                        textTransform: 'none',
                        fontWeight: 800,
                        px: 2.5,
                      }}
                    >
                      {salvando
                        ? 'Confirmando baixa...'
                        : resumo.isRelatorioProcessado
                        ? 'Baixa Completa'
                        : !validacaoSelecao.valido
                        ? 'Conflito de parent_id'
                        : vaiFicarBaixaParcial
                        ? `Confirmar Baixa Parcial (${resumo.qtdSelecionados})`
                        : `Confirmar Baixa Completa (${resumo.qtdSelecionados})`}
                    </Button>
                  </span>
                </Tooltip>
              );
            })()}
          </Stack>
        </Box>
      )}
    </Box>
  );

  if (isPageMode) {
    return (
      <Paper
        elevation={0}
        sx={{
          width: '100%',
          height: { xs: 'auto', md: 'calc(100vh - 76px)' },
          minHeight: { xs: 620, md: 'calc(100vh - 76px)' },
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '10px',
          border: `1px solid ${theme.palette.divider}`,
          overflow: 'hidden',
        }}
      >
        {conteudoPrincipal}
      </Paper>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={salvando ? undefined : onClose}
      fullScreen
      slotProps={{
        paper: {
          sx: {
            bgcolor: theme.palette.background.default,
            backgroundImage: 'none',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          },
        },
      }}
    >
      {conteudoPrincipal}
    </Dialog>
  );
};
