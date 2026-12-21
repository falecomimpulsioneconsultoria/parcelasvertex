import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
  Chip,
  useTheme,
  alpha,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  InputAdornment,
  Alert,
  CircularProgress,
  Tooltip,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  ToggleButton,
  ToggleButtonGroup
} from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import HomeIcon from '@mui/icons-material/Home';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import LocalShippingIcon from '@mui/icons-material/LocalShipping';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import CloseIcon from '@mui/icons-material/Close';
import EditIcon from '@mui/icons-material/Edit';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import type { Empresa, RegraMaster, RegraFilha, SegmentoType, TipoTabela, Administradora } from '../types';
import { obterRegrasFilhaSupabase, salvarRegraFilhaSupabase } from '../utils/supabase';

interface RegrasFilhaProps {
  empresas: Empresa[];
  regrasMaster: RegraMaster[]; // Regras da empresa mãe
  administradoras?: Administradora[]; // Lista de administradoras de consórcio
  onRegrasFilhaSalvas?: () => void | Promise<void>;
  isSuperMaster?: boolean;
  empresaAtualId?: string;
}

/** Mapa local de edições (regraMasterId -> campos editados) */
type EditMap = Record<string, {
  percentual: number | '';
  percentualAdesao: number | '';
  percentualMensal: number | '';
  percentuaisParcelas?: number[];
  percentualContempl: number | '';
}>;

const SEGMENTO_ICONS: Record<SegmentoType, React.ReactNode> = {
  'Imóveis': <HomeIcon sx={{ fontSize: 16 }} />,
  'Autos Leves': <DirectionsCarIcon sx={{ fontSize: 16 }} />,
  'Pesados': <LocalShippingIcon sx={{ fontSize: 16 }} />,
};

const SEGMENTO_COLORS: Record<SegmentoType, { bg: string; text: string }> = {
  'Imóveis': { bg: 'rgba(99,102,241,0.12)', text: '#818cf8' },
  'Autos Leves': { bg: 'rgba(16,185,129,0.12)', text: '#34d399' },
  'Pesados': { bg: 'rgba(245,158,11,0.12)', text: '#fbbf24' },
};

// Helper para gerar a grade padrão de uma regra
const gerarGradePadrao = (
  qtd: number,
  tipo: TipoTabela = 'Linear',
  pTotal: number = 0,
  pAdesao: number = 0,
  pMensal: number = 0
): number[] => {
  if (!qtd || qtd <= 0) return [];
  if (tipo === 'Adesão') {
    const rest = Math.max(1, qtd - 1);
    const vMensal = Number((pMensal / rest).toFixed(3));
    const arr = [pAdesao];
    for (let i = 1; i < qtd; i++) arr.push(vMensal);
    return arr;
  } else {
    const vLinear = Number((pTotal / qtd).toFixed(3));
    return Array(qtd).fill(vLinear);
  }
};

const round2 = (n: number): number => Number(n.toFixed(2));
const round3 = (n: number): number => Number(n.toFixed(3));

type ModoDescontoAdesao = 'mensal' | 'adesao' | 'proporcional';

const obterGradeMae = (rm: RegraMaster): number[] => {
  if (rm.percentuaisParcelas && rm.percentuaisParcelas.length === rm.qtdParcelas) {
    return rm.percentuaisParcelas;
  }
  return gerarGradePadrao(
    rm.qtdParcelas,
    rm.tipoTabela || 'Linear',
    rm.percentualComissao,
    rm.percentualAdesao || 0,
    rm.percentualMensal || 0
  );
};

const calcularGradeFilhaLinear = (rm: RegraMaster, percFilha: number): number[] => {
  const gradeMae = obterGradeMae(rm);
  const somaMae = gradeMae.reduce((acc, v) => acc + (Number(v) || 0), 0);
  if (somaMae <= 0 || percFilha <= 0) {
    return Array(rm.qtdParcelas).fill(0);
  }
  const fator = Math.min(1, percFilha / somaMae);
  return gradeMae.map((v) => round3((Number(v) || 0) * fator));
};

const calcularGradeFilhaAdesao = (
  rm: RegraMaster,
  pAdesaoFilha: number,
  pMensalFilha: number
): number[] => {
  const qtd = rm.qtdParcelas || 1;
  const gradeMae = obterGradeMae(rm);
  const maxAdesao = gradeMae[0] ?? (rm.percentualAdesao ?? pAdesaoFilha);
  const adesaoClamp = round3(Math.min(Math.max(0, pAdesaoFilha), maxAdesao));
  if (qtd === 1) return [adesaoClamp];

  const parcelasMensaisMae = gradeMae.slice(1);
  const somaMensalMae = parcelasMensaisMae.reduce((acc, v) => acc + (Number(v) || 0), 0);
  if (pMensalFilha <= 0) {
    return [adesaoClamp, ...Array(qtd - 1).fill(0)];
  }
  if (somaMensalMae <= 0) {
    const cada = round3(pMensalFilha / Math.max(1, qtd - 1));
    return [adesaoClamp, ...Array(qtd - 1).fill(cada)];
  }
  const fator = Math.min(1, pMensalFilha / somaMensalMae);
  return [adesaoClamp, ...parcelasMensaisMae.map((v) => round3((Number(v) || 0) * fator))];
};

const calcularDescontoAdesao = (
  rm: RegraMaster,
  retencaoTotal: number,
  modo: ModoDescontoAdesao
): { pAdesaoFilha: number; pMensalFilha: number } => {
  const baseAdesao = Number(rm.percentualAdesao || 0);
  const baseMensal = Number(rm.percentualMensal || 0);
  const totalBase = baseAdesao + baseMensal;
  const retLimitada = Math.min(Math.max(0, retencaoTotal), totalBase);

  if (modo === 'mensal') {
    const descMensal = Math.min(baseMensal, retLimitada);
    const restante = Math.max(0, retLimitada - descMensal);
    const descAdesao = Math.min(baseAdesao, restante);
    return {
      pAdesaoFilha: round2(Math.max(0, baseAdesao - descAdesao)),
      pMensalFilha: round2(Math.max(0, baseMensal - descMensal)),
    };
  }
  if (modo === 'adesao') {
    const descAdesao = Math.min(baseAdesao, retLimitada);
    const restante = Math.max(0, retLimitada - descAdesao);
    const descMensal = Math.min(baseMensal, restante);
    return {
      pAdesaoFilha: round2(Math.max(0, baseAdesao - descAdesao)),
      pMensalFilha: round2(Math.max(0, baseMensal - descMensal)),
    };
  }
  if (totalBase <= 0) {
    return { pAdesaoFilha: 0, pMensalFilha: 0 };
  }
  const descAdesao = retLimitada * (baseAdesao / totalBase);
  const descMensal = retLimitada - descAdesao;
  return {
    pAdesaoFilha: round2(Math.max(0, baseAdesao - descAdesao)),
    pMensalFilha: round2(Math.max(0, baseMensal - descMensal)),
  };
};

export const RegrasFilha: React.FC<RegrasFilhaProps> = ({
  empresas,
  regrasMaster,
  administradoras = [],
  onRegrasFilhaSalvas,
  isSuperMaster = false,
  empresaAtualId,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  // Empresas filhas disponíveis respeitando isolamento multi-tenant
  const empresasFilhas = useMemo(() => {
    if (isSuperMaster) {
      return empresas.filter(e => e.ativo && !!e.empresaMaeId);
    }
    return empresas.filter(e => e.ativo && Boolean(empresaAtualId) && e.empresaMaeId === empresaAtualId);
  }, [empresas, isSuperMaster, empresaAtualId]);

  const [empresaFilhaSelecionada, setEmpresaFilhaSelecionada] = useState<string>(
    empresasFilhas[0]?.id || ''
  );

  useEffect(() => {
    if (empresasFilhas.length === 0) {
      if (empresaFilhaSelecionada !== '') {
        setEmpresaFilhaSelecionada('');
      }
      return;
    }
    const selecionadaExiste = empresasFilhas.some(ef => ef.id === empresaFilhaSelecionada);
    if (!selecionadaExiste) {
      setEmpresaFilhaSelecionada(empresasFilhas[0].id);
    }
  }, [empresasFilhas, empresaFilhaSelecionada]);
  const [regrasFilha, setRegrasFilha] = useState<RegraFilha[]>([]);
  const [editMap, setEditMap] = useState<EditMap>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [buscaTexto, setBuscaTexto] = useState('');

  // Dialog de personalização de parcelas da filha
  const [modalGradeRegra, setModalGradeRegra] = useState<RegraMaster | null>(null);
  const [gradeFilhaTemp, setGradeFilhaTemp] = useState<number[]>([]);
  const [modoModalGrade, setModoModalGrade] = useState<'filha' | 'mae'>('filha');
  const [retencaoModalTotal, setRetencaoModalTotal] = useState<string>('');
  const [gradeModalRetencaoDraft, setGradeModalRetencaoDraft] = useState<Record<number, string>>({});

  // Retenção da Mãe (em lote e rascunho de digitação por linha)
  const [retencaoLoteMae, setRetencaoLoteMae] = useState<string>('');
  const [modoDescontoAdesaoLote, setModoDescontoAdesaoLote] = useState<ModoDescontoAdesao>('mensal');
  const [retencaoLoteContempl, setRetencaoLoteContempl] = useState<string>('');
  const [retencaoDraft, setRetencaoDraft] = useState<Record<string, string>>({});

  // Empresa mãe da filha selecionada
  const empresaFilhaObj = useMemo(() => empresas.find(e => e.id === empresaFilhaSelecionada), [empresas, empresaFilhaSelecionada]);
  const empresaMaeId = empresaFilhaObj?.empresaMaeId;
  const empresaMaeObj = useMemo(() => empresas.find(e => e.id === empresaMaeId), [empresas, empresaMaeId]);

  // Regras da empresa mãe (estabilizadas com useMemo)
  const regrasDaMae = useMemo(() => {
    return regrasMaster.filter(r => !r.empresaId || r.empresaId === empresaMaeId);
  }, [regrasMaster, empresaMaeId]);

  // Regras filtradas pelo termo de busca
  const regrasExibidas = useMemo(() => {
    if (!buscaTexto.trim()) return regrasDaMae;
    const termo = buscaTexto.toLowerCase().trim();
    return regrasDaMae.filter(r => {
      const matchTabela = r.tabela.toLowerCase().includes(termo);
      const matchSegmento = r.segmento.toLowerCase().includes(termo);
      const matchParcelas = `${r.qtdParcelas}x`.includes(termo) || String(r.qtdParcelas).includes(termo);
      const matchTipo = (r.tipoTabela || 'Linear').toLowerCase().includes(termo);
      const matchComissao = String(r.percentualComissao).includes(termo);
      const matchAdm = (r.administradoraNome || '').toLowerCase().includes(termo);
      return matchTabela || matchSegmento || matchParcelas || matchTipo || matchComissao || matchAdm;
    });
  }, [regrasDaMae, buscaTexto]);

  const carregarRegrasFilha = useCallback(async () => {
    if (!empresaFilhaSelecionada) return;
    setLoading(true);
    try {
      const data = await obterRegrasFilhaSupabase(empresaFilhaSelecionada);
      setRegrasFilha(data);

      // Montar mapa de edições a partir do que foi carregado
      const mapa: EditMap = {};
      regrasDaMae.forEach(rm => {
        const rFilha = data.find(rf => rf.regraMasterId === rm.id);
        const pComissao = rFilha ? rFilha.percentualComissao : '';
        const pAdesao = rFilha?.percentualAdesao ?? (rm.tipoTabela === 'Adesão' ? rm.percentualAdesao ?? '' : '');
        const pMensal = rFilha?.percentualMensal ?? (rm.tipoTabela === 'Adesão' ? rm.percentualMensal ?? '' : '');
        
        let grade = rFilha?.percentuaisParcelas;
        if (!grade || grade.length !== rm.qtdParcelas) {
          grade = gerarGradePadrao(
            rm.qtdParcelas,
            rm.tipoTabela || 'Linear',
            Number(pComissao || 0),
            Number(pAdesao || 0),
            Number(pMensal || 0)
          );
        }

        mapa[rm.id] = {
          percentual: pComissao,
          percentualAdesao: pAdesao,
          percentualMensal: pMensal,
          percentuaisParcelas: grade,
          percentualContempl: rFilha?.percentualComissaoContemplacao ?? '',
        };
      });
      setEditMap(mapa);
      setRetencaoDraft({});
    } catch {
      setErrorMsg('Erro ao carregar regras da empresa filha.');
    } finally {
      setLoading(false);
    }
  }, [empresaFilhaSelecionada, regrasDaMae]);

  useEffect(() => {
    if (empresaFilhaSelecionada) {
      carregarRegrasFilha();
    }
  }, [empresaFilhaSelecionada, empresaMaeId]);

  const limparDraftKeys = (keys: string[]) => {
    setRetencaoDraft(prev => {
      const hasAny = keys.some(k => k in prev);
      if (!hasAny) return prev;
      const next = { ...prev };
      keys.forEach(k => delete next[k]);
      return next;
    });
  };

  const handleChangePercentual = (regraMasterId: string, valor: string) => {
    limparDraftKeys([`${regraMasterId}:linear`]);
    const num = valor === '' ? '' : Math.max(0, parseFloat(valor));
    const rm = regrasDaMae.find(r => r.id === regraMasterId);
    const grade = num !== ''
      ? (rm ? calcularGradeFilhaLinear(rm, Number(num)) : gerarGradePadrao(1, 'Linear', Number(num), 0, 0))
      : [];
    setEditMap(prev => ({
      ...prev,
      [regraMasterId]: {
        ...prev[regraMasterId],
        percentual: num,
        percentuaisParcelas: grade
      }
    }));
  };

  const handleChangeAdesao = (regraMasterId: string, valor: string) => {
    limparDraftKeys([`${regraMasterId}:adesao`]);
    const num = valor === '' ? '' : Math.max(0, parseFloat(valor));
    const rm = regrasDaMae.find(r => r.id === regraMasterId);
    const mensalAtual = editMap[regraMasterId]?.percentualMensal || 0;
    const grade = rm
      ? calcularGradeFilhaAdesao(rm, Number(num || 0), Number(mensalAtual))
      : gerarGradePadrao(1, 'Adesão', 0, Number(num || 0), Number(mensalAtual));
    setEditMap(prev => ({
      ...prev,
      [regraMasterId]: {
        ...prev[regraMasterId],
        percentualAdesao: num,
        percentual: round2(Number(num || 0) + Number(mensalAtual)),
        percentuaisParcelas: grade
      }
    }));
  };

  const handleChangeMensal = (regraMasterId: string, valor: string) => {
    limparDraftKeys([`${regraMasterId}:mensal`]);
    const num = valor === '' ? '' : Math.max(0, parseFloat(valor));
    const rm = regrasDaMae.find(r => r.id === regraMasterId);
    const adesaoAtual = editMap[regraMasterId]?.percentualAdesao || 0;
    const grade = rm
      ? calcularGradeFilhaAdesao(rm, Number(adesaoAtual), Number(num || 0))
      : gerarGradePadrao(1, 'Adesão', 0, Number(adesaoAtual), Number(num || 0));
    setEditMap(prev => ({
      ...prev,
      [regraMasterId]: {
        ...prev[regraMasterId],
        percentualMensal: num,
        percentual: round2(Number(adesaoAtual) + Number(num || 0)),
        percentuaisParcelas: grade
      }
    }));
  };

  const handleChangeContempl = (regraMasterId: string, valor: string) => {
    limparDraftKeys([`${regraMasterId}:contempl`]);
    const num = valor === '' ? '' : Math.max(0, parseFloat(valor));
    setEditMap(prev => ({
      ...prev,
      [regraMasterId]: { ...prev[regraMasterId], percentualContempl: num }
    }));
  };

  const handleChangeRetencaoLinear = (rm: RegraMaster, valor: string) => {
    const key = `${rm.id}:linear`;
    setRetencaoDraft(prev => ({ ...prev, [key]: valor }));
    if (valor.trim() === '') {
      setEditMap(prev => ({
        ...prev,
        [rm.id]: { ...prev[rm.id], percentual: '', percentuaisParcelas: [] }
      }));
      return;
    }
    const parsed = parseFloat(valor);
    if (Number.isNaN(parsed)) return;
    const ret = Math.max(0, parsed);
    const percFilha = round2(Math.max(0, rm.percentualComissao - ret));
    const grade = calcularGradeFilhaLinear(rm, percFilha);
    setEditMap(prev => ({
      ...prev,
      [rm.id]: {
        ...prev[rm.id],
        percentual: percFilha,
        percentuaisParcelas: grade
      }
    }));
  };

  const handleChangeRetencaoAdesao = (rm: RegraMaster, valor: string) => {
    const key = `${rm.id}:adesao`;
    setRetencaoDraft(prev => ({ ...prev, [key]: valor }));
    if (valor.trim() === '') {
      setEditMap(prev => ({
        ...prev,
        [rm.id]: { ...prev[rm.id], percentualAdesao: '' }
      }));
      return;
    }
    const parsed = parseFloat(valor);
    if (Number.isNaN(parsed)) return;
    const ret = Math.max(0, parsed);
    const baseAdesao = Number(rm.percentualAdesao || 0);
    const pAdesaoFilha = round2(Math.max(0, baseAdesao - ret));
    const mensalAtual = editMap[rm.id]?.percentualMensal || 0;
    const grade = calcularGradeFilhaAdesao(rm, pAdesaoFilha, Number(mensalAtual));
    setEditMap(prev => ({
      ...prev,
      [rm.id]: {
        ...prev[rm.id],
        percentualAdesao: pAdesaoFilha,
        percentual: round2(pAdesaoFilha + Number(mensalAtual)),
        percentuaisParcelas: grade
      }
    }));
  };

  const handleChangeRetencaoMensal = (rm: RegraMaster, valor: string) => {
    const key = `${rm.id}:mensal`;
    setRetencaoDraft(prev => ({ ...prev, [key]: valor }));
    if (valor.trim() === '') {
      setEditMap(prev => ({
        ...prev,
        [rm.id]: { ...prev[rm.id], percentualMensal: '' }
      }));
      return;
    }
    const parsed = parseFloat(valor);
    if (Number.isNaN(parsed)) return;
    const ret = Math.max(0, parsed);
    const baseMensal = Number(rm.percentualMensal || 0);
    const pMensalFilha = round2(Math.max(0, baseMensal - ret));
    const adesaoAtual = editMap[rm.id]?.percentualAdesao || 0;
    const grade = calcularGradeFilhaAdesao(rm, Number(adesaoAtual), pMensalFilha);
    setEditMap(prev => ({
      ...prev,
      [rm.id]: {
        ...prev[rm.id],
        percentualMensal: pMensalFilha,
        percentual: round2(Number(adesaoAtual) + pMensalFilha),
        percentuaisParcelas: grade
      }
    }));
  };

  const handleChangeRetencaoContempl = (rm: RegraMaster, valor: string) => {
    const key = `${rm.id}:contempl`;
    setRetencaoDraft(prev => ({ ...prev, [key]: valor }));
    if (valor.trim() === '') {
      setEditMap(prev => ({
        ...prev,
        [rm.id]: { ...prev[rm.id], percentualContempl: '' }
      }));
      return;
    }
    const parsed = parseFloat(valor);
    if (Number.isNaN(parsed)) return;
    const ret = Math.max(0, parsed);
    const baseContempl = Number(rm.percentualComissaoContemplacao || 0);
    const pContemplFilha = round2(Math.max(0, baseContempl - ret));
    setEditMap(prev => ({
      ...prev,
      [rm.id]: { ...prev[rm.id], percentualContempl: pContemplFilha }
    }));
  };

  const handleAplicarRetencaoLote = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const temRetMae = retencaoLoteMae.trim() !== '';
    const temRetContempl = retencaoLoteContempl.trim() !== '';
    if (!temRetMae && !temRetContempl) {
      setErrorMsg('Informe ao menos um percentual de retenção para a empresa Mãe aplicar em lote.');
      return;
    }

    const retMae = temRetMae ? Math.max(0, parseFloat(retencaoLoteMae)) : null;
    const retContempl = temRetContempl ? Math.max(0, parseFloat(retencaoLoteContempl)) : null;
    if ((retMae !== null && Number.isNaN(retMae)) || (retContempl !== null && Number.isNaN(retContempl))) {
      setErrorMsg('Valor de percentual inválido.');
      return;
    }

    setEditMap(prev => {
      const next = { ...prev };
      regrasExibidas.forEach(rm => {
        const atual = next[rm.id] || {
          percentual: '',
          percentualAdesao: '',
          percentualMensal: '',
          percentuaisParcelas: [],
          percentualContempl: '',
        };
        const atualizado = { ...atual };

        if (retMae !== null) {
          if (rm.tipoTabela === 'Adesão') {
            const { pAdesaoFilha, pMensalFilha } = calcularDescontoAdesao(rm, retMae, modoDescontoAdesaoLote);
            atualizado.percentualAdesao = pAdesaoFilha;
            atualizado.percentualMensal = pMensalFilha;
            atualizado.percentual = round2(pAdesaoFilha + pMensalFilha);
            atualizado.percentuaisParcelas = calcularGradeFilhaAdesao(rm, pAdesaoFilha, pMensalFilha);
          } else {
            const percFilha = round2(Math.max(0, rm.percentualComissao - retMae));
            atualizado.percentual = percFilha;
            atualizado.percentuaisParcelas = calcularGradeFilhaLinear(rm, percFilha);
          }
        }

        if (retContempl !== null && rm.percentualComissaoContemplacao != null) {
          atualizado.percentualContempl = round2(Math.max(0, rm.percentualComissaoContemplacao - retContempl));
        }

        next[rm.id] = atualizado;
      });
      return next;
    });

    setRetencaoDraft({});
    setSuccessMsg(
      `Retenção aplicada automaticamente em ${regrasExibidas.length} regra(s). Revise os valores da filha e clique em "Salvar Tabela" para gravar.`
    );
  };

  const handleAbrirModalGrade = (rm: RegraMaster) => {
    setModalGradeRegra(rm);
    setModoModalGrade('filha');
    setRetencaoModalTotal('');
    setGradeModalRetencaoDraft({});
    const gradeAtual = editMap[rm.id]?.percentuaisParcelas;
    if (gradeAtual && gradeAtual.length === rm.qtdParcelas) {
      setGradeFilhaTemp([...gradeAtual]);
    } else {
      setGradeFilhaTemp(
        gerarGradePadrao(
          rm.qtdParcelas,
          rm.tipoTabela || 'Linear',
          Number(editMap[rm.id]?.percentual || 0),
          Number(editMap[rm.id]?.percentualAdesao || 0),
          Number(editMap[rm.id]?.percentualMensal || 0)
        )
      );
    }
  };

  const handleAplicarRetencaoModal = () => {
    if (!modalGradeRegra || retencaoModalTotal.trim() === '') return;
    const ret = parseFloat(retencaoModalTotal);
    if (Number.isNaN(ret) || ret < 0) return;

    if (modalGradeRegra.tipoTabela === 'Adesão') {
      const { pAdesaoFilha, pMensalFilha } = calcularDescontoAdesao(
        modalGradeRegra,
        ret,
        modoDescontoAdesaoLote
      );
      setGradeFilhaTemp(calcularGradeFilhaAdesao(modalGradeRegra, pAdesaoFilha, pMensalFilha));
    } else {
      const percFilha = round2(Math.max(0, modalGradeRegra.percentualComissao - ret));
      setGradeFilhaTemp(calcularGradeFilhaLinear(modalGradeRegra, percFilha));
    }
    setGradeModalRetencaoDraft({});
  };

  const handleSalvarModalGrade = () => {
    if (!modalGradeRegra) return;
    const somaTotal = round2(gradeFilhaTemp.reduce((a, b) => a + (Number(b) || 0), 0));
    limparDraftKeys([
      `${modalGradeRegra.id}:linear`,
      `${modalGradeRegra.id}:adesao`,
      `${modalGradeRegra.id}:mensal`,
    ]);

    setEditMap(prev => ({
      ...prev,
      [modalGradeRegra.id]: {
        ...prev[modalGradeRegra.id],
        percentual: somaTotal,
        percentualAdesao: gradeFilhaTemp[0] || 0,
        percentualMensal: round2(gradeFilhaTemp.slice(1).reduce((a, b) => a + (Number(b) || 0), 0)),
        percentuaisParcelas: [...gradeFilhaTemp]
      }
    }));
    setModalGradeRegra(null);
  };

  const handleSalvar = async () => {
    setSaving(true);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const promises: Promise<void>[] = [];

      for (const rm of regrasDaMae) {
        const edit = editMap[rm.id];
        if (!edit) continue;

        const isAdesao = rm.tipoTabela === 'Adesão';
        const gradeFinal = (edit.percentuaisParcelas && edit.percentuaisParcelas.length === rm.qtdParcelas)
          ? edit.percentuaisParcelas
          : gerarGradePadrao(
              rm.qtdParcelas,
              rm.tipoTabela || 'Linear',
              Number(edit.percentual || 0),
              Number(edit.percentualAdesao || 0),
              Number(edit.percentualMensal || 0)
            );

        if (rm.percentualComissaoContemplacao != null && edit.percentualContempl !== '') {
          const pContempl = Number(edit.percentualContempl);
          if (pContempl > rm.percentualComissaoContemplacao) {
            setErrorMsg(`"${rm.tabela} / ${rm.qtdParcelas}x": o % de Contemplação da filha (${pContempl}%) não pode ser maior que o da mãe (${rm.percentualComissaoContemplacao}%).`);
            setSaving(false);
            return;
          }
        }

        if (isAdesao) {
          if (edit.percentualAdesao === '' && edit.percentualMensal === '') continue;
          const pAdesao = Number(edit.percentualAdesao || 0);
          const pMensal = Number(edit.percentualMensal || 0);

          if (rm.percentualAdesao != null && pAdesao > rm.percentualAdesao) {
            setErrorMsg(`"${rm.tabela} / ${rm.qtdParcelas}x": o % Adesão da filha (${pAdesao}%) não pode ser maior que o da mãe (${rm.percentualAdesao}%).`);
            setSaving(false);
            return;
          }
          if (rm.percentualMensal != null && pMensal > rm.percentualMensal) {
            setErrorMsg(`"${rm.tabela} / ${rm.qtdParcelas}x": o % Mensal da filha (${pMensal}%) não pode ser maior que o da mãe (${rm.percentualMensal}%).`);
            setSaving(false);
            return;
          }

          const existente = regrasFilha.find(rf => rf.regraMasterId === rm.id);
          const regra: RegraFilha = {
            id: existente?.id || `rf_${empresaFilhaSelecionada}_${rm.id}_${Date.now()}`,
            empresaFilhaId: empresaFilhaSelecionada,
            regraMasterId: rm.id,
            tipoTabela: 'Adesão',
            percentualComissao: Number((pAdesao + pMensal).toFixed(2)),
            percentualAdesao: pAdesao,
            percentualMensal: pMensal,
            percentuaisParcelas: gradeFinal,
            percentualComissaoContemplacao: edit.percentualContempl !== '' ? Number(edit.percentualContempl) : undefined,
          };
          promises.push(salvarRegraFilhaSupabase(regra));
        } else {
          // Linear
          if (edit.percentual === '') continue;
          const percentual = Number(edit.percentual);
          if (percentual > rm.percentualComissao) {
            setErrorMsg(`"${rm.tabela} / ${rm.qtdParcelas}x": o % da filha (${percentual}%) não pode ser maior que o % da mãe (${rm.percentualComissao}%).`);
            setSaving(false);
            return;
          }

          const existente = regrasFilha.find(rf => rf.regraMasterId === rm.id);
          const regra: RegraFilha = {
            id: existente?.id || `rf_${empresaFilhaSelecionada}_${rm.id}_${Date.now()}`,
            empresaFilhaId: empresaFilhaSelecionada,
            regraMasterId: rm.id,
            tipoTabela: 'Linear',
            percentualComissao: percentual,
            percentuaisParcelas: gradeFinal,
            percentualComissaoContemplacao: edit.percentualContempl !== '' ? Number(edit.percentualContempl) : undefined,
          };
          promises.push(salvarRegraFilhaSupabase(regra));
        }
      }

      await Promise.all(promises);
      await carregarRegrasFilha();
      if (onRegrasFilhaSalvas) {
        await onRegrasFilhaSalvas();
      }
      setSuccessMsg('Tabela da empresa filha salva com sucesso! Cotas com valores divergentes exibirão o botão de recálculo.');
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch {
      setErrorMsg('Erro ao salvar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const getDiferencaLinear = (rm: RegraMaster): number | null => {
    const edit = editMap[rm.id];
    if (!edit || edit.percentual === '') return null;
    return Number((rm.percentualComissao - Number(edit.percentual)).toFixed(2));
  };

  const getDiferencaAdesao = (rm: RegraMaster): number | null => {
    const edit = editMap[rm.id];
    if (!edit || edit.percentualAdesao === '' || rm.percentualAdesao == null) return null;
    return Number((rm.percentualAdesao - Number(edit.percentualAdesao)).toFixed(2));
  };

  const getDiferencaMensal = (rm: RegraMaster): number | null => {
    const edit = editMap[rm.id];
    if (!edit || edit.percentualMensal === '' || rm.percentualMensal == null) return null;
    return Number((rm.percentualMensal - Number(edit.percentualMensal)).toFixed(2));
  };

  const getDiferencaContempl = (rm: RegraMaster): number | null => {
    const edit = editMap[rm.id];
    if (!rm.percentualComissaoContemplacao || !edit || edit.percentualContempl === '') return null;
    return Number((rm.percentualComissaoContemplacao - Number(edit.percentualContempl)).toFixed(2));
  };

  const temAdesaoExibida = regrasExibidas.some(r => r.tipoTabela === 'Adesão');
  const temContemplExibida = regrasExibidas.some(r => r.percentualComissaoContemplacao != null);

  const borderColor = theme.palette.divider;
  const hCellSx = {
    fontWeight: 700,
    fontSize: '0.75rem',
    color: 'text.secondary',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.5px',
    borderBottom: `1px solid ${borderColor}`,
    py: 1.5,
    fontFamily: 'Outfit, sans-serif',
  };

  if (empresasFilhas.length === 0) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <AccountTreeIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h6" sx={{ fontWeight: 700, color: 'text.secondary', mb: 1 }}>
          Nenhuma empresa filha cadastrada
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.disabled' }}>
          Vá em <strong>Empresas</strong> e vincule uma empresa a uma empresa mãe para habilitar o controle de diferencial de comissão.
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 700, fontFamily: 'Outfit, sans-serif' }}>
            Tabelas de Comissão por Empresa Filha
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
            Configure os percentuais das empresas filhas (com ajuste fino parcela a parcela). A diferença para a tabela da mãe gera repasses automáticos de comissão.
          </Typography>
        </Box>

        <Button
          variant="contained"
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
          onClick={handleSalvar}
          disabled={saving || !empresaFilhaSelecionada}
          sx={{
            borderRadius: 2,
            fontWeight: 600,
            textTransform: 'none',
            minWidth: 160,
          }}
        >
          {saving ? 'Salvando...' : 'Salvar Tabela'}
        </Button>
      </Box>

      {successMsg && <Alert severity="success" onClose={() => setSuccessMsg(null)} sx={{ borderRadius: 2 }}>{successMsg}</Alert>}
      {errorMsg && <Alert severity="error" onClose={() => setErrorMsg(null)} sx={{ borderRadius: 2 }}>{errorMsg}</Alert>}

      {/* Seletor de empresa filha + Campo de Busca */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <FormControl sx={{ minWidth: 260 }} size="small">
            <InputLabel>Empresa Filha</InputLabel>
            <Select
              value={empresaFilhaSelecionada}
              label="Empresa Filha"
              onChange={e => setEmpresaFilhaSelecionada(e.target.value)}
            >
              {empresasFilhas.map(ef => (
                <MenuItem key={ef.id} value={ef.id}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <AccountTreeIcon sx={{ fontSize: 16, color: '#f59e0b' }} />
                    {ef.nome}
                  </Box>
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {empresaMaeObj && (
            <Chip
              icon={<AccountTreeIcon sx={{ fontSize: 15 }} />}
              label={`Empresa Mãe: ${empresaMaeObj.nome}`}
              sx={{
                fontWeight: 700,
                bgcolor: 'rgba(99,102,241,0.12)',
                color: '#818cf8',
                borderRadius: 2,
                fontSize: '0.8rem',
              }}
            />
          )}
        </Box>

        {/* Campo de Busca Rápida de Regras da Filha */}
        <TextField
          size="small"
          placeholder="Buscar regra por tabela, parcelas..."
          value={buscaTexto}
          onChange={e => setBuscaTexto(e.target.value)}
          sx={{ minWidth: { xs: '100%', sm: 280 } }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                </InputAdornment>
              ),
              endAdornment: buscaTexto ? (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setBuscaTexto('')} edge="end">
                    <ClearIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </InputAdornment>
              ) : null
            }
          }}
        />
      </Box>

      {/* Info Box */}
      <Box sx={{
        p: 2,
        borderRadius: 2.5,
        border: `1px solid ${isDark ? '#1e3a5f' : '#bfdbfe'}`,
        bgcolor: isDark ? 'rgba(30,58,95,0.3)' : 'rgba(239,246,255,0.8)',
        display: 'flex',
        gap: 1.5,
        alignItems: 'flex-start',
      }}>
        <InfoOutlinedIcon sx={{ fontSize: 20, color: '#60a5fa', mt: 0.2, flexShrink: 0 }} />
        <Typography variant="body2" sx={{ color: isDark ? '#93c5fd' : '#1d4ed8', lineHeight: 1.6 }}>
          <strong>Como funciona:</strong> você pode preencher diretamente o <strong>% da Filha</strong> ou informar na coluna <strong>"Fica p/ Mãe (%)"</strong> (ou em lote abaixo) quanto a empresa Mãe irá reter — o sistema calcula e preenche automaticamente o % da Filha descontando esse valor. Você também pode clicar em <strong>"Ajustar Parcelas"</strong> para editar parcela a parcela.
        </Typography>
      </Box>

      {/* Barra de Preenchimento Automático por Retenção da Mãe */}
      {!loading && regrasDaMae.length > 0 && (
        <Paper
          variant="outlined"
          sx={{
            p: 2,
            borderRadius: 2.5,
            borderColor: isDark ? alpha('#10b981', 0.35) : alpha('#10b981', 0.4),
            bgcolor: isDark ? 'rgba(16, 185, 129, 0.05)' : 'rgba(236, 253, 245, 0.7)',
          }}
        >
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <AutoFixHighIcon sx={{ fontSize: 19, color: 'success.main' }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 700, fontFamily: 'Outfit, sans-serif' }}>
                Preenchimento automático por retenção da Mãe
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                Defina quanto fica para a empresa Mãe e preencha automaticamente as regras visíveis ({regrasExibidas.length}).
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
              <TextField
                size="small"
                type="number"
                label="Fica p/ Mãe (%)"
                placeholder="Ex: 0.50"
                value={retencaoLoteMae}
                onChange={e => setRetencaoLoteMae(e.target.value)}
                sx={{ width: 170, bgcolor: 'background.paper', borderRadius: 1 }}
                slotProps={{
                  input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
                  htmlInput: { step: '0.01', min: '0', max: '100' },
                }}
              />

              {temAdesaoExibida && (
                <FormControl size="small" sx={{ minWidth: 235, bgcolor: 'background.paper', borderRadius: 1 }}>
                  <InputLabel>Em tabelas Adesão, descontar</InputLabel>
                  <Select
                    value={modoDescontoAdesaoLote}
                    label="Em tabelas Adesão, descontar"
                    onChange={e => setModoDescontoAdesaoLote(e.target.value as ModoDescontoAdesao)}
                  >
                    <MenuItem value="mensal">Primeiro da Mensal (depois Adesão)</MenuItem>
                    <MenuItem value="adesao">Primeiro da Adesão (depois Mensal)</MenuItem>
                    <MenuItem value="proporcional">Proporcional (Adesão e Mensal)</MenuItem>
                  </Select>
                </FormControl>
              )}

              {temContemplExibida && (
                <TextField
                  size="small"
                  type="number"
                  label="Fica p/ Mãe Contempl. (%)"
                  placeholder="Opcional"
                  value={retencaoLoteContempl}
                  onChange={e => setRetencaoLoteContempl(e.target.value)}
                  sx={{ width: 205, bgcolor: 'background.paper', borderRadius: 1 }}
                  slotProps={{
                    input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
                    htmlInput: { step: '0.01', min: '0', max: '100' },
                  }}
                />
              )}

              <Button
                variant="contained"
                color="success"
                size="small"
                startIcon={<AutoFixHighIcon />}
                onClick={handleAplicarRetencaoLote}
                disabled={
                  regrasExibidas.length === 0 ||
                  (retencaoLoteMae.trim() === '' && retencaoLoteContempl.trim() === '')
                }
                sx={{
                  textTransform: 'none',
                  fontWeight: 700,
                  borderRadius: 2,
                  px: 2,
                  height: 40,
                }}
              >
                Aplicar em {regrasExibidas.length} {regrasExibidas.length === 1 ? 'regra' : 'regras'}
              </Button>
            </Box>
          </Box>
        </Paper>
      )}

      <Divider />

      {/* Tabela de Regras */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : regrasDaMae.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 6 }}>
          <Typography variant="body1" sx={{ color: 'text.secondary' }}>
            A empresa mãe ainda não possui regras de comissão cadastradas.
          </Typography>
        </Box>
      ) : regrasExibidas.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 6 }}>
          <Typography variant="body1" sx={{ color: 'text.secondary' }}>
            Nenhuma regra encontrada com o termo "{buscaTexto}".
          </Typography>
        </Box>
      ) : (
        <TableContainer
          component={Paper}
          variant="outlined"
          sx={{
            borderRadius: 2.5,
            bgcolor: 'background.paper',
            overflow: 'visible',
          }}
        >
          <Table size="small" sx={{ minWidth: 850 }}>
            <TableHead sx={{ bgcolor: alpha(theme.palette.text.primary, 0.03) }}>
              <TableRow>
                <TableCell sx={hCellSx}>Segmento</TableCell>
                <TableCell sx={hCellSx}>Tabela</TableCell>
                <TableCell sx={{ ...hCellSx, textAlign: 'center' }}>Tipo</TableCell>
                <TableCell sx={{ ...hCellSx, textAlign: 'center' }}>Parcelas</TableCell>
                <TableCell sx={{ ...hCellSx, textAlign: 'right' }}>% Mãe (Base)</TableCell>
                <TableCell sx={{ ...hCellSx, textAlign: 'center' }}>% Filha Configurado</TableCell>
                <TableCell sx={{ ...hCellSx, textAlign: 'center' }}>Grade de Parcelas</TableCell>
                <TableCell sx={{ ...hCellSx, textAlign: 'center' }}>Fica p/ Mãe (%)</TableCell>
                <TableCell sx={{ ...hCellSx, textAlign: 'center' }}>% Contempl. Mãe</TableCell>
                <TableCell sx={{ ...hCellSx, textAlign: 'center' }}>% Contempl. Filha</TableCell>
                <TableCell sx={{ ...hCellSx, textAlign: 'center' }}>Fica p/ Mãe (Contempl.)</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {regrasExibidas.map(rm => {
                const isAdesao = rm.tipoTabela === 'Adesão';
                const chipColor = SEGMENTO_COLORS[rm.segmento] || { bg: 'rgba(100,116,139,0.12)', text: '#94a3b8' };
                const edit = editMap[rm.id] || { percentual: '', percentualAdesao: '', percentualMensal: '', percentualContempl: '' };
                const diferencaContempl = getDiferencaContempl(rm);

                // Validações
                let isInvalido = false;
                if (isAdesao) {
                  const pA = edit.percentualAdesao !== '' ? Number(edit.percentualAdesao) : null;
                  const pM = edit.percentualMensal !== '' ? Number(edit.percentualMensal) : null;
                  if ((pA !== null && rm.percentualAdesao != null && pA > rm.percentualAdesao) ||
                      (pM !== null && rm.percentualMensal != null && pM > rm.percentualMensal)) {
                    isInvalido = true;
                  }
                } else {
                  const pL = edit.percentual !== '' ? Number(edit.percentual) : null;
                  if (pL !== null && pL > rm.percentualComissao) isInvalido = true;
                }
                if (
                  rm.percentualComissaoContemplacao != null &&
                  edit.percentualContempl !== '' &&
                  Number(edit.percentualContempl) > rm.percentualComissaoContemplacao
                ) {
                  isInvalido = true;
                }

                return (
                  <TableRow key={rm.id} sx={{
                    '&:hover': { bgcolor: isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)' },
                    '&:last-child td': { border: 0 },
                    bgcolor: isInvalido ? (isDark ? 'rgba(239,68,68,0.06)' : 'rgba(254,226,226,0.5)') : 'transparent',
                    transition: 'background 0.2s',
                  }}>
                    {/* Segmento */}
                    <TableCell>
                      <Chip
                        icon={SEGMENTO_ICONS[rm.segmento] as React.ReactElement}
                        label={rm.segmento}
                        size="small"
                        sx={{ bgcolor: chipColor.bg, color: chipColor.text, fontWeight: 700, fontSize: '0.73rem', borderRadius: 1.5 }}
                      />
                    </TableCell>
                    {/* Tabela */}
                    <TableCell sx={{ fontWeight: 500 }}>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.4 }}>
                        <span>{rm.tabela}</span>
                        {(rm.administradoraNome || rm.administradoraId) && (
                          <Chip
                            icon={<AccountBalanceIcon sx={{ fontSize: 12 }} />}
                            label={rm.administradoraNome || administradoras.find(a => a.id === rm.administradoraId)?.nome || rm.administradoraId}
                            size="small"
                            sx={{
                              width: 'fit-content',
                              height: 19,
                              fontSize: '0.65rem',
                              fontWeight: 600,
                              bgcolor: 'rgba(99, 102, 241, 0.08)',
                              color: '#818cf8',
                              borderRadius: 1.2
                            }}
                          />
                        )}
                      </Box>
                    </TableCell>
                    {/* Tipo */}
                    <TableCell align="center">
                      <Chip
                        label={rm.tipoTabela || 'Linear'}
                        size="small"
                        sx={{
                          fontWeight: 700,
                          fontSize: '0.7rem',
                          borderRadius: 1.5,
                          bgcolor: isAdesao ? 'rgba(245,158,11,0.12)' : 'rgba(99,102,241,0.12)',
                          color: isAdesao ? '#f59e0b' : '#818cf8',
                        }}
                      />
                    </TableCell>
                    {/* Parcelas */}
                    <TableCell align="center">
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{rm.qtdParcelas}x</Typography>
                    </TableCell>
                    {/* % Mãe */}
                    <TableCell align="right">
                      {isAdesao ? (
                        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 0.2 }}>
                          <Typography variant="caption" sx={{ fontWeight: 700, color: '#f59e0b' }}>
                            Adesão: {Number(rm.percentualAdesao || 0).toFixed(2).replace('.', ',')}%
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            Mensal: {Number(rm.percentualMensal || 0).toFixed(2).replace('.', ',')}%
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 700, color: 'success.main' }}>
                            Total: {Number(rm.percentualComissao || 0).toFixed(2).replace('.', ',')}%
                          </Typography>
                        </Box>
                      ) : (
                        <Typography variant="body2" sx={{ fontWeight: 700, color: 'success.main' }}>
                          {rm.percentualComissao.toFixed(2).replace('.', ',')}%
                        </Typography>
                      )}
                    </TableCell>
                    {/* % Filha Configurado */}
                    <TableCell align="center" sx={{ minWidth: 160 }}>
                      {isAdesao ? (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, alignItems: 'center' }}>
                          <TextField
                            size="small"
                            type="number"
                            label="Adesão"
                            value={edit.percentualAdesao}
                            onChange={e => handleChangeAdesao(rm.id, e.target.value)}
                            placeholder={`≤ ${rm.percentualAdesao || 0}`}
                            sx={{ width: 120 }}
                            slotProps={{
                              input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
                              htmlInput: { step: '0.01', min: '0', max: String(rm.percentualAdesao || 100) }
                            }}
                          />
                          <TextField
                            size="small"
                            type="number"
                            label="Mensal"
                            value={edit.percentualMensal}
                            onChange={e => handleChangeMensal(rm.id, e.target.value)}
                            placeholder={`≤ ${rm.percentualMensal || 0}`}
                            sx={{ width: 120 }}
                            slotProps={{
                              input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
                              htmlInput: { step: '0.01', min: '0', max: String(rm.percentualMensal || 100) }
                            }}
                          />
                        </Box>
                      ) : (
                        <TextField
                          size="small"
                          type="number"
                          value={edit.percentual}
                          onChange={e => handleChangePercentual(rm.id, e.target.value)}
                          placeholder={`≤ ${rm.percentualComissao}`}
                          sx={{ width: 120 }}
                          slotProps={{
                            input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
                            htmlInput: { step: '0.01', min: '0', max: String(rm.percentualComissao) }
                          }}
                        />
                      )}
                    </TableCell>
                    {/* Grade de Parcelas (Botão para ajuste fino) */}
                    <TableCell align="center">
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<EditIcon sx={{ fontSize: 13 }} />}
                        onClick={() => handleAbrirModalGrade(rm)}
                        sx={{
                          fontSize: '0.72rem',
                          textTransform: 'none',
                          borderRadius: 2,
                          py: 0.4,
                          px: 1.2
                        }}
                      >
                        Ajustar Parcelas
                      </Button>
                    </TableCell>
                    {/* Fica p/ Mãe (%) — entrada bidirecional que preenche automaticamente a Filha */}
                    <TableCell align="center" sx={{ minWidth: 155 }}>
                      {isAdesao ? (() => {
                        const difAdesao = getDiferencaAdesao(rm);
                        const difMensal = getDiferencaMensal(rm);
                        const draftAdesao = retencaoDraft[`${rm.id}:adesao`];
                        const draftMensal = retencaoDraft[`${rm.id}:mensal`];
                        const valAdesaoInput = draftAdesao !== undefined ? draftAdesao : (difAdesao !== null ? difAdesao : '');
                        const valMensalInput = draftMensal !== undefined ? draftMensal : (difMensal !== null ? difMensal : '');
                        const totalMaeAdesao =
                          difAdesao !== null || difMensal !== null
                            ? round2((difAdesao ?? 0) + (difMensal ?? 0))
                            : null;
                        return (
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.85, alignItems: 'center' }}>
                            <TextField
                              size="small"
                              type="number"
                              label="Mãe Adesão"
                              value={valAdesaoInput}
                              onChange={e => handleChangeRetencaoAdesao(rm, e.target.value)}
                              onBlur={() => limparDraftKeys([`${rm.id}:adesao`])}
                              placeholder={`≤ ${rm.percentualAdesao || 0}`}
                              error={draftAdesao !== undefined && draftAdesao !== '' && Number(draftAdesao) > Number(rm.percentualAdesao || 0)}
                              sx={{ width: 125 }}
                              slotProps={{
                                input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
                                htmlInput: { step: '0.01', min: '0', max: String(rm.percentualAdesao || 100) }
                              }}
                            />
                            <TextField
                              size="small"
                              type="number"
                              label="Mãe Mensal"
                              value={valMensalInput}
                              onChange={e => handleChangeRetencaoMensal(rm, e.target.value)}
                              onBlur={() => limparDraftKeys([`${rm.id}:mensal`])}
                              placeholder={`≤ ${rm.percentualMensal || 0}`}
                              error={draftMensal !== undefined && draftMensal !== '' && Number(draftMensal) > Number(rm.percentualMensal || 0)}
                              sx={{ width: 125 }}
                              slotProps={{
                                input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
                                htmlInput: { step: '0.01', min: '0', max: String(rm.percentualMensal || 100) }
                              }}
                            />
                            {totalMaeAdesao !== null && (
                              <Typography variant="caption" sx={{ fontWeight: 700, color: totalMaeAdesao > 0 ? 'success.main' : 'text.secondary' }}>
                                Total Mãe: {totalMaeAdesao >= 0 ? '+' : ''}{totalMaeAdesao.toFixed(2).replace('.', ',')}%
                              </Typography>
                            )}
                          </Box>
                        );
                      })() : (() => {
                        const difLinear = getDiferencaLinear(rm);
                        const draftLinear = retencaoDraft[`${rm.id}:linear`];
                        const valLinearInput = draftLinear !== undefined ? draftLinear : (difLinear !== null ? difLinear : '');
                        const erroRetLinear =
                          (draftLinear !== undefined && draftLinear !== '' && Number(draftLinear) > rm.percentualComissao) ||
                          (difLinear !== null && difLinear < 0);
                        return (
                          <TextField
                            size="small"
                            type="number"
                            value={valLinearInput}
                            onChange={e => handleChangeRetencaoLinear(rm, e.target.value)}
                            onBlur={() => limparDraftKeys([`${rm.id}:linear`])}
                            placeholder={`≤ ${rm.percentualComissao}`}
                            error={erroRetLinear}
                            sx={{
                              width: 125,
                              '& .MuiOutlinedInput-root': difLinear !== null && difLinear > 0 ? {
                                '& fieldset': { borderColor: alpha('#10b981', 0.55) },
                              } : undefined,
                            }}
                            slotProps={{
                              input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
                              htmlInput: { step: '0.01', min: '0', max: String(rm.percentualComissao) }
                            }}
                          />
                        );
                      })()}
                    </TableCell>
                    {/* % Contempl. Mãe */}
                    <TableCell align="center">
                      {rm.percentualComissaoContemplacao != null ? (
                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#f59e0b' }}>
                          {rm.percentualComissaoContemplacao.toFixed(2).replace('.', ',')}%
                        </Typography>
                      ) : (
                        <Typography variant="caption" sx={{ color: 'text.disabled' }}>—</Typography>
                      )}
                    </TableCell>
                    {/* % Contempl. Filha */}
                    <TableCell align="center" sx={{ width: 130 }}>
                      {rm.percentualComissaoContemplacao != null ? (
                        <TextField
                          size="small"
                          type="number"
                          value={edit.percentualContempl}
                          onChange={e => handleChangeContempl(rm.id, e.target.value)}
                          placeholder={`≤ ${rm.percentualComissaoContemplacao}`}
                          sx={{ width: 110 }}
                          slotProps={{
                            input: {
                              endAdornment: <InputAdornment position="end">%</InputAdornment>,
                            },
                            htmlInput: { step: '0.01', min: '0', max: String(rm.percentualComissaoContemplacao) }
                          }}
                        />
                      ) : (
                        <Typography variant="caption" sx={{ color: 'text.disabled' }}>—</Typography>
                      )}
                    </TableCell>
                    {/* Fica p/ Mãe (Contempl.) */}
                    <TableCell align="center" sx={{ width: 140 }}>
                      {rm.percentualComissaoContemplacao != null ? (() => {
                        const draftContempl = retencaoDraft[`${rm.id}:contempl`];
                        const valContemplInput =
                          draftContempl !== undefined
                            ? draftContempl
                            : (diferencaContempl !== null ? diferencaContempl : '');
                        const erroContempl =
                          (draftContempl !== undefined && draftContempl !== '' && Number(draftContempl) > rm.percentualComissaoContemplacao) ||
                          (diferencaContempl !== null && diferencaContempl < 0);
                        return (
                          <TextField
                            size="small"
                            type="number"
                            value={valContemplInput}
                            onChange={e => handleChangeRetencaoContempl(rm, e.target.value)}
                            onBlur={() => limparDraftKeys([`${rm.id}:contempl`])}
                            placeholder={`≤ ${rm.percentualComissaoContemplacao}`}
                            error={erroContempl}
                            sx={{ width: 115 }}
                            slotProps={{
                              input: {
                                endAdornment: <InputAdornment position="end">%</InputAdornment>,
                              },
                              htmlInput: { step: '0.01', min: '0', max: String(rm.percentualComissaoContemplacao) }
                            }}
                          />
                        );
                      })() : (
                        <Typography variant="caption" sx={{ color: 'text.disabled' }}>—</Typography>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Modal de Ajuste Fino de Grade de Parcelas da Filha */}
      {modalGradeRegra && (
        <Dialog
          open={!!modalGradeRegra}
          onClose={() => setModalGradeRegra(null)}
          maxWidth="sm"
          fullWidth
          slotProps={{
            paper: {
              sx: {
                borderRadius: 4,
                bgcolor: isDark ? '#1e293b' : '#ffffff',
                border: `1px solid ${borderColor}`,
                p: 1
              }
            }
          }}
        >
          <DialogTitle sx={{
            fontFamily: 'Outfit, sans-serif',
            fontWeight: 700,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            Ajustar Parcelas da Filha ({modalGradeRegra.tabela} - {modalGradeRegra.qtdParcelas}x)
            <IconButton onClick={() => setModalGradeRegra(null)} size="small">
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            <Box sx={{ mb: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                Alterne entre informar o percentual que a <strong>Filha</strong> recebe ou o percentual que <strong>fica para a Mãe</strong> em cada parcela.
              </Typography>

              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={modoModalGrade}
                  onChange={(_, novoModo) => {
                    if (novoModo) {
                      setModoModalGrade(novoModo);
                      setGradeModalRetencaoDraft({});
                    }
                  }}
                >
                  <ToggleButton value="filha" sx={{ textTransform: 'none', fontWeight: 600 }}>
                    Informar % da Filha
                  </ToggleButton>
                  <ToggleButton value="mae" sx={{ textTransform: 'none', fontWeight: 600 }}>
                    Informar % que fica p/ Mãe
                  </ToggleButton>
                </ToggleButtonGroup>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <TextField
                    size="small"
                    type="number"
                    label="Descontar total p/ Mãe (%)"
                    placeholder="Ex: 0.50"
                    value={retencaoModalTotal}
                    onChange={e => setRetencaoModalTotal(e.target.value)}
                    sx={{ width: 185 }}
                    slotProps={{
                      input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
                      htmlInput: { step: '0.01', min: '0', max: String(modalGradeRegra.percentualComissao) },
                    }}
                  />
                  <Button
                    size="small"
                    variant="outlined"
                    color="success"
                    startIcon={<AutoFixHighIcon />}
                    onClick={handleAplicarRetencaoModal}
                    disabled={retencaoModalTotal.trim() === ''}
                    sx={{ textTransform: 'none', fontWeight: 700, height: 40 }}
                  >
                    Aplicar na Grade
                  </Button>
                </Box>
              </Box>
            </Box>

            <Box sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)' },
              gap: 1.5,
              maxHeight: 300,
              overflowY: 'auto',
              p: 0.5
            }}>
              {(() => {
                const gradeMae = obterGradeMae(modalGradeRegra);
                return Array.from({ length: modalGradeRegra.qtdParcelas }).map((_, i) => {
                  const maxMae = gradeMae[i] !== undefined ? gradeMae[i] : 100;
                  const valFilha = gradeFilhaTemp[i] !== undefined ? gradeFilhaTemp[i] : 0;
                  const difParcela = round3(Math.max(0, maxMae - valFilha));
                  const draftModal = gradeModalRetencaoDraft[i];
                  const valInputModal =
                    modoModalGrade === 'filha'
                      ? valFilha
                      : (draftModal !== undefined ? draftModal : difParcela);

                  return (
                    <Box key={i} sx={{
                      p: 1.5,
                      border: `1px solid ${valFilha > maxMae ? theme.palette.error.main : borderColor}`,
                      borderRadius: 2,
                      bgcolor: isDark ? 'rgba(15,23,42,0.4)' : '#f8fafc'
                    }}>
                      <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Parcela {i + 1} (Mãe: {maxMae}%)
                      </Typography>
                      <TextField
                        size="small"
                        type="number"
                        label={modoModalGrade === 'mae' ? 'Fica p/ Mãe' : '% Filha'}
                        value={valInputModal}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (modoModalGrade === 'filha') {
                            const num = raw === '' ? 0 : Math.max(0, parseFloat(raw));
                            const novo = [...gradeFilhaTemp];
                            novo[i] = Number.isNaN(num) ? 0 : num;
                            setGradeFilhaTemp(novo);
                          } else {
                            setGradeModalRetencaoDraft(prev => ({ ...prev, [i]: raw }));
                            if (raw.trim() === '') {
                              const novo = [...gradeFilhaTemp];
                              novo[i] = maxMae;
                              setGradeFilhaTemp(novo);
                              return;
                            }
                            const ret = parseFloat(raw);
                            if (Number.isNaN(ret)) return;
                            const novo = [...gradeFilhaTemp];
                            novo[i] = round3(Math.max(0, maxMae - Math.max(0, ret)));
                            setGradeFilhaTemp(novo);
                          }
                        }}
                        onBlur={() => {
                          if (modoModalGrade === 'mae') {
                            setGradeModalRetencaoDraft(prev => {
                              if (!(i in prev)) return prev;
                              const next = { ...prev };
                              delete next[i];
                              return next;
                            });
                          }
                        }}
                        error={
                          modoModalGrade === 'filha'
                            ? valFilha > maxMae
                            : draftModal !== undefined && draftModal !== '' && Number(draftModal) > maxMae
                        }
                        slotProps={{
                          input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
                          htmlInput: { step: '0.01', min: '0', max: String(maxMae) }
                        }}
                      />
                      <Typography variant="caption" sx={{ color: 'success.main', fontWeight: 700, mt: 0.5, display: 'block' }}>
                        {modoModalGrade === 'filha'
                          ? `Fica p/ Mãe: +${difParcela.toFixed(2).replace('.', ',')}%`
                          : `Filha recebe: ${valFilha.toFixed(2).replace('.', ',')}%`}
                      </Typography>
                    </Box>
                  );
                });
              })()}
            </Box>

            {(() => {
              const totalFilhaModal = round2(gradeFilhaTemp.reduce((a, b) => a + (Number(b) || 0), 0));
              const totalMaeBaseModal = round2(obterGradeMae(modalGradeRegra).reduce((a, b) => a + (Number(b) || 0), 0));
              const totalRetidoModal = round2(Math.max(0, totalMaeBaseModal - totalFilhaModal));
              return (
                <Box sx={{ mt: 2, p: 1.5, borderRadius: 2, bgcolor: isDark ? 'rgba(99,102,241,0.1)' : 'rgba(99,102,241,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    Total da Filha: {totalFilhaModal.toFixed(2).replace('.', ',')}%
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700, color: 'success.main' }}>
                    Total retido p/ Mãe: +{totalRetidoModal.toFixed(2).replace('.', ',')}%
                  </Typography>
                </Box>
              );
            })()}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setModalGradeRegra(null)} sx={{ textTransform: 'none' }}>
              Cancelar
            </Button>
            <Button variant="contained" onClick={handleSalvarModalGrade} sx={{ textTransform: 'none', fontWeight: 700 }}>
              Aplicar Grade
            </Button>
          </DialogActions>
        </Dialog>
      )}

      {regrasDaMae.length > 0 && (
        <Tooltip title="Preencha os percentuais para cada regra e clique em Salvar Tabela">
          <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button
              variant="contained"
              startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
              onClick={handleSalvar}
              disabled={saving}
              sx={{
                background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                borderRadius: 2,
                fontWeight: 700,
                textTransform: 'none',
                boxShadow: '0 4px 12px rgba(99,102,241,0.25)',
                minWidth: 160,
              }}
            >
              {saving ? 'Salvando...' : 'Salvar Tabela'}
            </Button>
          </Box>
        </Tooltip>
      )}
    </Box>
  );
};
