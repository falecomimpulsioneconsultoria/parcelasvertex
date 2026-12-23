import React, { useState, useEffect, useMemo } from 'react';
import { useTheme } from '@mui/material/styles';
import {
  Box, Typography, Button, IconButton, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, Select, MenuItem, FormControl, InputLabel, Alert, Autocomplete
} from '@mui/material';
import Grid from '@mui/material/Grid';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import PercentIcon from '@mui/icons-material/Percent';

import { gerarProjecaoVazia, getStatusInicial, calcularTotaisLinha } from '../data/initialData';
import { normalizarDataISO, validarDataISO, formatarData } from '../utils/formatters';
import { resolverRegrasEfetivasParaEmpresa } from '../utils/recalculoRegra';

import type { LancamentoVenda, Vendedor, RegraMaster, RegraFilha, TipoTabela, SegmentoType, ProjecaoMensalType, Administradora, Cliente, StatusPosVenda, Empresa } from '../types';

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

const calcularDataPrevisaoRecebimento = (dataVencimentoParcela: string, _ciclos?: Record<string, [number, number]>): string => {
  if (!dataVencimentoParcela) return '';
  const dt = new Date(dataVencimentoParcela + 'T00:00:00');
  if (isNaN(dt.getTime())) return '';
  const ultimoDia = new Date(dt.getFullYear(), dt.getMonth() + 1, 0);
  const ano = ultimoDia.getFullYear();
  const mes = String(ultimoDia.getMonth() + 1).padStart(2, '0');
  const dia = String(ultimoDia.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
};

export const BotaoNovaVendaWrapper = ({ theme, permissoes, onAdicionarVenda, vendedores, regras, ciclos, administradoras, clientes, mostrarSnackbar }: any) => {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      {permissoes.editarVendas && (
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setOpen(true)}
          sx={{
            borderRadius: 2.5,
            textTransform: 'none',
            fontWeight: 600,
            fontFamily: 'Outfit, sans-serif',
            boxShadow: '0 4px 12px rgba(99, 102, 241, 0.25)',
            background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.dark} 100%)`
          }}
        >
          Nova Venda
        </Button>
      )}
      <NovaVendaDialog
        open={open}
        onClose={() => setOpen(false)}
        onSave={(novaVenda) => {
          onAdicionarVenda(novaVenda);
          setOpen(false);
          mostrarSnackbar('✨ Venda lançada com sucesso!');
        }}
        vendedores={vendedores}
        regras={regras}
        ciclos={ciclos}
        administradoras={administradoras}
        clientes={clientes}
      />
    </>
  );
};


export interface NovaVendaPreFill {
  clienteId?: string;
  vendedorId?: string;
  segmento?: SegmentoType;
  administradoraId?: string;
  tabela?: string;
  qtdParcelas?: number;
  valorVenda?: number;
  valorParcela?: number;
  oportunidadeId?: string;
}

export interface NovaVendaDialogProps {
  open: boolean;
  onClose: () => void;
  onSave: (venda: LancamentoVenda) => void;
  vendedores: Vendedor[];
  regras: RegraMaster[];
  regrasFilha?: RegraFilha[];
  ciclos: Record<string, [number, number]>;
  administradoras?: Administradora[];
  clientes: Cliente[];
  clientePreSelecionadoId?: string | null;
  dadosPrePreenchidos?: NovaVendaPreFill | null;
  onAdicionarCliente?: (cliente: Cliente) => void;
  empresas?: Empresa[];
  canFilterCompany?: boolean;
  empresaAtivaId?: string;
  isVendedor?: boolean;
  vendedorIdTravado?: string;
  podeVerFinanceiro?: boolean;
}

export const NovaVendaDialog: React.FC<NovaVendaDialogProps> = ({
  open,
  onClose,
  onSave,
  vendedores,
  regras,
  regrasFilha = [],
  ciclos,
  administradoras = [],
  clientes = [],
  clientePreSelecionadoId = null,
  dadosPrePreenchidos = null,
  onAdicionarCliente,
  empresas = [],
  canFilterCompany = false,
  empresaAtivaId = '',
  isVendedor = false,
  vendedorIdTravado,
  podeVerFinanceiro = true,
}) => {
  const theme = useTheme();
  const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
  const [criandoClienteInline, setCriandoClienteInline] = useState(false);
  const [novoClienteNome, setNovoClienteNome] = useState('');
  const [novoClienteCpf, setNovoClienteCpf] = useState('');
  const [novoClienteTelefone, setNovoClienteTelefone] = useState('');
  const [novoClienteEmail, setNovoClienteEmail] = useState('');
  const [erroNovoCliente, setErroNovoCliente] = useState('');
  const [empresaSelecionadaId, setEmpresaSelecionadaId] = useState<string>(empresaAtivaId || '');
  const [pac, setPac] = useState('');
  const [vendedorId, setVendedorId] = useState('');
  const [administradoraIdInput, setAdministradoraIdInput] = useState('');
  const [administradoraNomeInput, setAdministradoraNomeInput] = useState('');
  const [segmento, setSegmento] = useState<SegmentoType | ''>('');
  const [tabela, setTabela] = useState('');
  const [qtdParcelas, setQtdParcelas] = useState<number | ''>('');
  const [percentualComissao, setPercentualComissao] = useState<number>(0);

  const [valorVendaExibicao, setValorVendaExibicao] = useState('');
  const [valorParcelaExibicao, setValorParcelaExibicao] = useState('');
  const [dataVendaInput, setDataVendaInput] = useState<string>('');
  const [dataVencimentoClienteInput, setDataVencimentoClienteInput] = useState<string>('');
  const [dataAssembleiaInput, setDataAssembleiaInput] = useState<string>('');
  const [statusPosVenda, setStatusPosVenda] = useState<StatusPosVenda>('Em Dias');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [tabelasDisponiveis, setTabelasDisponiveis] = useState<string[]>([]);
  const [parcelasDisponiveis, setParcelasDisponiveis] = useState<number[]>([]);

  const exigeSelecaoEmpresa = Boolean(canFilterCompany && !empresaAtivaId && empresas.length > 0);
  const empresaIdEfetivaModal = empresaSelecionadaId || empresaAtivaId;

  const regrasEfetivasModal = useMemo(() => {
    if (empresaIdEfetivaModal && empresas.length > 0) {
      return resolverRegrasEfetivasParaEmpresa(empresaIdEfetivaModal, regras, regrasFilha, empresas);
    }
    return regras;
  }, [empresaIdEfetivaModal, empresas, regrasFilha, regras]);

  useEffect(() => {
    if (!open) return;
    setEmpresaSelecionadaId(empresaAtivaId || '');
    const idCliente = dadosPrePreenchidos?.clienteId || clientePreSelecionadoId;
    if (idCliente) {
      const encontrado = clientes.find((c) => c.id === idCliente) || null;
      setClienteSelecionado(encontrado);
    }
    if (isVendedor && vendedorIdTravado) {
      setVendedorId(vendedorIdTravado);
    }
    if (dadosPrePreenchidos) {
      if (!(isVendedor && vendedorIdTravado)) {
        if (dadosPrePreenchidos.vendedorId) setVendedorId(dadosPrePreenchidos.vendedorId);
        else if (vendedores.length === 1) setVendedorId(vendedores[0].id);
      }
      if (dadosPrePreenchidos.segmento) setSegmento(dadosPrePreenchidos.segmento);
      if (dadosPrePreenchidos.administradoraId) {
        setAdministradoraIdInput(dadosPrePreenchidos.administradoraId);
        const adm = administradoras.find((a) => a.id === dadosPrePreenchidos.administradoraId);
        setAdministradoraNomeInput(adm?.nome || '');
      }
      if (dadosPrePreenchidos.tabela) setTabela(dadosPrePreenchidos.tabela);
      if (dadosPrePreenchidos.qtdParcelas != null) setQtdParcelas(dadosPrePreenchidos.qtdParcelas);
      if (dadosPrePreenchidos.valorVenda != null && dadosPrePreenchidos.valorVenda > 0) {
        const centavos = String(Math.round(dadosPrePreenchidos.valorVenda * 100));
        setValorVendaExibicao(formatarMascaraDinheiro(centavos));
      }
      if (dadosPrePreenchidos.valorParcela != null && dadosPrePreenchidos.valorParcela > 0) {
        const centavosParc = String(Math.round(dadosPrePreenchidos.valorParcela * 100));
        setValorParcelaExibicao(formatarMascaraDinheiro(centavosParc));
      }
    } else if (!(isVendedor && vendedorIdTravado) && vendedores.length === 1) {
      setVendedorId(vendedores[0].id);
    }
    setCriandoClienteInline(false);
    setErroNovoCliente('');
  }, [open, clientePreSelecionadoId, dadosPrePreenchidos, clientes, empresaAtivaId, administradoras, vendedores, isVendedor, vendedorIdTravado]);

  const previaCronograma = useMemo(() => {
    if (!validarDataISO(dataVencimentoClienteInput) || !validarDataISO(dataVendaInput) || qtdParcelas === '') {
      return null;
    }
    const total = Number(qtdParcelas);
    if (total <= 0) return null;

    const base = new Date(dataVencimentoClienteInput + 'T00:00:00');
    const diaVenc = base.getDate();
    const mesVenda = dataVendaInput.substring(0, 7);
    const mesVenc = dataVencimentoClienteInput.substring(0, 7);
    const offset = mesVenc > mesVenda ? -1 : 0;

    const calcData = (idx: number) => {
      const dt = new Date(base.getFullYear(), base.getMonth() + idx + offset, 1);
      const ultimoDia = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
      dt.setDate(Math.min(diaVenc, ultimoDia));
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    };

    return {
      primeira: calcData(0),
      segunda: total > 1 ? calcData(1) : null,
      ultima: calcData(total - 1),
      total,
    };
  }, [dataVencimentoClienteInput, dataVendaInput, qtdParcelas]);

  const handleSalvarClienteInline = () => {
    if (!novoClienteNome.trim()) {
      setErroNovoCliente('Informe o nome do cliente.');
      return;
    }
    if (!onAdicionarCliente) return;
    const novoCliente: Cliente = {
      id: `cli_${Date.now()}`,
      nome: novoClienteNome.trim(),
      cpfCnpj: novoClienteCpf.trim() || undefined,
      telefone: novoClienteTelefone.trim() || undefined,
      email: novoClienteEmail.trim() || undefined,
      empresaId: empresaSelecionadaId || empresaAtivaId || 'emp_vertex',
      createdAt: new Date().toISOString(),
    };
    onAdicionarCliente(novoCliente);
    setClienteSelecionado(novoCliente);
    setErrors((prev) => ({ ...prev, cliente: '' }));
    setCriandoClienteInline(false);
    setNovoClienteNome('');
    setNovoClienteCpf('');
    setNovoClienteTelefone('');
    setNovoClienteEmail('');
    setErroNovoCliente('');
  };

  useEffect(() => {
    if (segmento) {
      const tabs = Array.from(
        new Set(regrasEfetivasModal.filter((r) => r.segmento === segmento).map((r) => r.tabela))
      );
      setTabelasDisponiveis(tabs);
      setTabela((prev) => (prev && tabs.includes(prev) ? prev : ''));
      setPercentualComissao(0);
    } else {
      setTabelasDisponiveis([]);
      setTabela('');
      setQtdParcelas('');
      setPercentualComissao(0);
    }
  }, [segmento, regrasEfetivasModal]);

  const [tipoTabelaInput, setTipoTabelaInput] = useState<TipoTabela>('Linear');
  const [percentualAdesaoInput, setPercentualAdesaoInput] = useState<number>(0);
  const [percentualMensalInput, setPercentualMensalInput] = useState<number>(0);
  const [percentuaisParcelasInput, setPercentuaisParcelasInput] = useState<number[] | undefined>(undefined);

  const opcoesAdministradoras = useMemo(() => {
    const lista = [...administradoras];
    if (administradoraIdInput && !lista.some(a => a.id === administradoraIdInput)) {
      lista.unshift({
        id: administradoraIdInput,
        nome: administradoraNomeInput || 'Âncora',
        ativo: true
      });
    }
    return lista;
  }, [administradoras, administradoraIdInput, administradoraNomeInput]);

  useEffect(() => {
    if (segmento && tabela) {
      const parsFiltrado = Array.from(
        new Set(
          regrasEfetivasModal
            .filter((r) => r.segmento === segmento && r.tabela === tabela)
            .map((r) => r.qtdParcelas)
        )
      );
      setParcelasDisponiveis(parsFiltrado);
      setQtdParcelas((prev) => (prev !== '' && parsFiltrado.includes(Number(prev)) ? prev : ''));
    } else {
      setParcelasDisponiveis([]);
      setQtdParcelas('');
      setPercentualComissao(0);
      setTipoTabelaInput('Linear');
      setPercentualAdesaoInput(0);
      setPercentualMensalInput(0);
      setPercentuaisParcelasInput(undefined);
    }
  }, [tabela, segmento, regrasEfetivasModal]);

  useEffect(() => {
    if (segmento && tabela && qtdParcelas !== '') {
      const candidatas = regrasEfetivasModal.filter(
        (r) =>
          r.segmento === segmento &&
          r.tabela === tabela &&
          r.qtdParcelas === Number(qtdParcelas)
      );
      const regra =
        (administradoraIdInput
          ? candidatas.find((r) => r.administradoraId === administradoraIdInput)
          : undefined) ||
        (administradoraNomeInput
          ? candidatas.find(
              (r) =>
                r.administradoraNome &&
                r.administradoraNome.toLowerCase() === administradoraNomeInput.toLowerCase()
            )
          : undefined) ||
        candidatas.find((r) => !r.administradoraId) ||
        candidatas[0];
      if (regra) {
        setPercentualComissao(regra.percentualComissao);
        setTipoTabelaInput(regra.tipoTabela || 'Linear');
        setPercentualAdesaoInput(regra.percentualAdesao || 0);
        setPercentualMensalInput(regra.percentualMensal || 0);
        setPercentuaisParcelasInput(regra.percentuaisParcelas);
        if (!administradoraIdInput) {
          if (regra.administradoraId) {
            setAdministradoraIdInput(regra.administradoraId);
            setAdministradoraNomeInput(regra.administradoraNome || '');
          } else if (regra.administradoraNome) {
            setAdministradoraNomeInput(regra.administradoraNome);
            const adm = administradoras.find(a => a.nome.toLowerCase() === regra.administradoraNome?.toLowerCase());
            if (adm) setAdministradoraIdInput(adm.id);
          }
        }
      } else {
        setPercentualComissao(0);
        setTipoTabelaInput('Linear');
        setPercentualAdesaoInput(0);
        setPercentualMensalInput(0);
        setPercentuaisParcelasInput(undefined);
      }
    } else {
      setPercentualComissao(0);
      setTipoTabelaInput('Linear');
      setPercentualAdesaoInput(0);
      setPercentualMensalInput(0);
      setPercentuaisParcelasInput(undefined);
    }
  }, [qtdParcelas, tabela, segmento, administradoraIdInput, administradoraNomeInput, regrasEfetivasModal, administradoras]);

  const handleSalvarVenda = () => {
    const tempErrors: Record<string, string> = {};
    if (!clienteSelecionado) tempErrors.cliente = 'A seleção do cliente é obrigatória.';
    if (exigeSelecaoEmpresa && !empresaSelecionadaId) tempErrors.empresaId = 'Selecione a empresa desta venda.';
    if (!vendedorId) tempErrors.vendedorId = 'Selecione o vendedor.';
    if (!segmento) tempErrors.segmento = 'Selecione o segmento.';
    if (!tabela) tempErrors.tabela = 'Selecione a tabela.';
    if (qtdParcelas === '') tempErrors.qtdParcelas = 'Selecione a quantidade de parcelas.';
    
    const valorVendaV = extrairValorCru(valorVendaExibicao);
    const valorParcelaV = extrairValorCru(valorParcelaExibicao);
    
    if (valorVendaV <= 0) {
      tempErrors.valorVendaInput = 'O valor do crédito é obrigatório e deve ser maior que zero.';
    }
    if (valorParcelaV <= 0) {
      tempErrors.valorParcelaInput = 'O valor da parcela é obrigatório e deve ser maior que zero.';
    }
    if (!dataVendaInput) {
      tempErrors.dataVendaInput = 'A data da venda é obrigatória.';
    } else if (!validarDataISO(dataVendaInput)) {
      tempErrors.dataVendaInput = 'Data inválida (use ano com 4 dígitos entre 2000 e 2099).';
    }
    if (!dataVencimentoClienteInput) {
      tempErrors.dataVencimentoClienteInput = 'Vencimento do cliente é obrigatório.';
    } else if (!validarDataISO(dataVencimentoClienteInput)) {
      tempErrors.dataVencimentoClienteInput = 'Data inválida (use ano com 4 dígitos entre 2000 e 2099).';
    }
    if (dataAssembleiaInput && !validarDataISO(dataAssembleiaInput)) {
      tempErrors.dataAssembleiaInput = 'Data inválida (use ano com 4 dígitos entre 2000 e 2099).';
    }

    setErrors(tempErrors);

    if (Object.keys(tempErrors).length > 0) return;

    const proj: ProjecaoMensalType = {};
    const parcelas = Number(qtdParcelas);
    const isAdesao = tipoTabelaInput === 'Adesão';
    const percentualMensalLinear = percentualComissao / parcelas;
    const parcelasRestantes = Math.max(1, parcelas - 1);
    const vendedorSelecionado = vendedores.find((v) => v.id === vendedorId);

    const projVaziaBase = gerarProjecaoVazia();
    Object.assign(proj, projVaziaBase);

    const dateVencClienteBase = new Date(dataVencimentoClienteInput + 'T00:00:00');
    const diaVenc = dateVencClienteBase.getDate();
    const mesVenda = dataVendaInput.substring(0, 7);
    const mesVencCliente = dataVencimentoClienteInput.substring(0, 7);
    // O campo Vencimento do Cliente representa a Data da 2ª parcela.
    // Assim, a 1ª parcela (i = 0) ocorre 1 mês antes da 2ª parcela (offset -1),
    // exceto quando o vencimento informado já está no próprio mês da venda (offset 0).
    const offsetInicial = mesVencCliente > mesVenda ? -1 : 0;
    let mesInicioChave = mesVencCliente;

    for (let i = 0; i < parcelas; i++) {
      const dtAlvo = new Date(dateVencClienteBase.getFullYear(), dateVencClienteBase.getMonth() + i + offsetInicial, 1);
      const ultimoDiaMes = new Date(dtAlvo.getFullYear(), dtAlvo.getMonth() + 1, 0).getDate();
      const diaFinal = Math.min(diaVenc, ultimoDiaMes);
      dtAlvo.setDate(diaFinal);

      const anoCalc = dtAlvo.getFullYear();
      const mesCalc = String(dtAlvo.getMonth() + 1).padStart(2, '0');
      const diaCalc = String(dtAlvo.getDate()).padStart(2, '0');
      const dataVenc = `${anoCalc}-${mesCalc}-${diaCalc}`;

      const mesChave = dataVenc.substring(0, 7);
      if (i === 0) {
        mesInicioChave = mesChave;
      }
      const status = i === 0 ? 'Paga' : getStatusInicial(dataVenc);
      const dataPrevisaoRecebimento = calcularDataPrevisaoRecebimento(dataVenc, ciclos);

      let comissaoCalculada = 0;
      if (percentuaisParcelasInput && percentuaisParcelasInput.length > 0) {
        const pParcela = percentuaisParcelasInput[i] !== undefined ? percentuaisParcelasInput[i] : 0;
        comissaoCalculada = Number((valorVendaV * (pParcela / 100)).toFixed(2));
      } else if (isAdesao) {
        if (i === 0) {
          // 1ª Parcela recebe comissão de Adesão
          comissaoCalculada = Number((valorVendaV * (percentualAdesaoInput / 100)).toFixed(2));
        } else {
          // Parcelas 2..N recebem percentual mensal fracionado
          comissaoCalculada = Number((valorVendaV * ((percentualMensalInput / parcelasRestantes) / 100)).toFixed(2));
        }
      } else {
        comissaoCalculada = Number((valorVendaV * (percentualMensalLinear / 100)).toFixed(2));
      }

      // ✅ Proteção contra colisão de chave de mês (YYYY-MM):
      // Na tabela Adesão, a 1ª parcela usa a data da venda e as demais usam a data da assembleia.
      // Se ambas caem no mesmo mês, a 2ª+ parcela NÃO deve sobrescrever a 1ª.
      // Em vez disso, acumula a comissão na entrada existente, preservando status/data da 1ª parcela.
      const entradaExistente = proj[mesChave];
      if (entradaExistente && entradaExistente.valorVenda > 0 && i > 0) {
        proj[mesChave] = {
          ...entradaExistente,
          comissaoGerada: Number((entradaExistente.comissaoGerada + comissaoCalculada).toFixed(2)),
        };
      } else {
        proj[mesChave] = {
          valorVenda: valorVendaV,
          valorParcela: valorParcelaV,
          comissaoGerada: comissaoCalculada,
          status,
          dataVencimento: dataVenc,
          dataPrevisaoRecebimento
        };
      }
    }

    const { totalVendas, totalComissoes, projecaoAtualizada } = calcularTotaisLinha(
      proj,
      percentualComissao,
      parcelas,
      tipoTabelaInput,
      percentualAdesaoInput,
      percentualMensalInput,
      percentuaisParcelasInput,
      valorParcelaV
    );

    const novaVenda: LancamentoVenda = {
      id: `v_${Date.now()}`,
      cliente: clienteSelecionado!.nome,
      clienteId: clienteSelecionado!.id,
      administradoraId: administradoraIdInput || undefined,
      administradoraNome: administradoraNomeInput || undefined,
      pac: pac.trim(),
      vendedorId,
      vendedorNome: vendedorSelecionado?.nome || '',
      dataVenda: dataVendaInput,
      dataVencimentoCliente: dataVencimentoClienteInput,
      dataAssembleia: dataAssembleiaInput,
      mesInicio: mesInicioChave,
      segmento: segmento as SegmentoType,
      tabela,
      qtdParcelas: parcelas,
      tipoTabela: tipoTabelaInput,
      percentualComissao,
      percentualAdesao: isAdesao ? percentualAdesaoInput : undefined,
      percentualMensal: isAdesao ? percentualMensalInput : undefined,
      percentuaisParcelas: percentuaisParcelasInput,
      valorVenda: valorVendaV,
      valorParcela: valorParcelaV,
      projecaoMensal: projecaoAtualizada,
      totalVendas,
      totalComissoes,
      statusCliente: 'Ativo',
      statusPosVenda: statusPosVenda || 'Em Dias',
      empresaId: empresaSelecionadaId || empresaAtivaId || 'emp_vertex',
      oportunidadeId: dadosPrePreenchidos?.oportunidadeId
    };

    onSave(novaVenda);
    
    setClienteSelecionado(null);
    setPac('');
    setVendedorId('');
    setAdministradoraIdInput('');
    setAdministradoraNomeInput('');
    setSegmento('');
    setTabela('');
    setQtdParcelas('');
    setTipoTabelaInput('Linear');
    setPercentualComissao(0);
    setPercentualAdesaoInput(0);
    setPercentualMensalInput(0);
    setStatusPosVenda('Em Dias');
    setValorVendaExibicao('');
    setValorParcelaExibicao('');
    setDataVendaInput('');
    setDataVencimentoClienteInput('');
    setDataAssembleiaInput('');
    setErrors({});
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      slotProps={{
        paper: {
          sx: {
            borderRadius: 3,
            background: theme.palette.mode === 'dark' ? '#1e293b' : '#ffffff',
            backgroundImage: 'none',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3), 0 10px 10px -5px rgba(0, 0, 0, 0.2)'
          }
        }
      }}
    >
      <DialogTitle
        sx={{
          fontFamily: 'Outfit, sans-serif',
          fontWeight: 700,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          color: theme.palette.mode === 'dark' ? '#f8fafc' : '#0f172a'
        }}
      >
        Nova Venda
        <IconButton onClick={onClose} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
          <Grid container spacing={3} sx={{ mt: 0.5 }}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <Autocomplete
                options={clientes}
                getOptionLabel={(option) => option.nome}
                value={clienteSelecionado}
                onChange={(_event, newValue) => {
                  setClienteSelecionado(newValue);
                  if (errors.cliente) {
                    setErrors((prev) => ({ ...prev, cliente: '' }));
                  }
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Cliente"
                    placeholder="Selecione um cliente..."
                    error={!!errors.cliente}
                    helperText={errors.cliente || (onAdicionarCliente ? 'Não encontrou? Cadastre rapidamente abaixo.' : "Caso não encontre, cadastre em 'Clientes'")}
                  />
                )}
                isOptionEqualToValue={(option, value) => option.id === value?.id}
                noOptionsText="Nenhum cliente encontrado"
              />
              {onAdicionarCliente && (
                <Box sx={{ mt: 0.75 }}>
                  <Button
                    size="small"
                    startIcon={<AddIcon />}
                    onClick={() => setCriandoClienteInline((v) => !v)}
                    sx={{ fontSize: '0.76rem', px: 1 }}
                  >
                    {criandoClienteInline ? 'Cancelar novo cliente' : 'Cadastrar novo cliente aqui'}
                  </Button>
                </Box>
              )}
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
            <FormControl fullWidth error={!!errors.vendedorId}>
              <InputLabel id="vend-venda-label">Corretor / Vendedor</InputLabel>
              <Select
                labelId="vend-venda-label"
                value={vendedorId}
                label="Corretor / Vendedor"
                disabled={Boolean(isVendedor && vendedorIdTravado)}
                onChange={(e) => {
                  if (isVendedor && vendedorIdTravado) return;
                  setVendedorId(e.target.value);
                }}
              >
                {(isVendedor && vendedorIdTravado
                  ? vendedores.filter((v) => v.id === vendedorIdTravado)
                  : vendedores
                ).map((v) => (
                  <MenuItem key={v.id} value={v.id}>
                    {v.nome}
                  </MenuItem>
                ))}
              </Select>
              {errors.vendedorId && (
                <Typography variant="caption" color="error" sx={{ mt: 0.5 }}>
                  {errors.vendedorId}
                </Typography>
              )}
            </FormControl>
          </Grid>

          {criandoClienteInline && onAdicionarCliente && (
            <Grid size={{ xs: 12 }}>
              <Box
                sx={{
                  p: 2,
                  borderRadius: 2,
                  border: `1px solid ${theme.palette.divider}`,
                  bgcolor: theme.palette.mode === 'dark' ? 'rgba(99, 102, 241, 0.06)' : 'rgba(99, 102, 241, 0.03)',
                }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
                  Cadastro Rápido de Cliente
                </Typography>
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      size="small"
                      fullWidth
                      required
                      label="Nome do Cliente"
                      value={novoClienteNome}
                      onChange={(e) => {
                        setNovoClienteNome(e.target.value);
                        setErroNovoCliente('');
                      }}
                      error={!!erroNovoCliente}
                      helperText={erroNovoCliente}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      size="small"
                      fullWidth
                      label="CPF / CNPJ"
                      value={novoClienteCpf}
                      onChange={(e) => setNovoClienteCpf(e.target.value)}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      size="small"
                      fullWidth
                      label="Telefone / WhatsApp"
                      value={novoClienteTelefone}
                      onChange={(e) => setNovoClienteTelefone(e.target.value)}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      size="small"
                      fullWidth
                      label="E-mail"
                      value={novoClienteEmail}
                      onChange={(e) => setNovoClienteEmail(e.target.value)}
                    />
                  </Grid>
                </Grid>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 1.5 }}>
                  <Button size="small" onClick={() => setCriandoClienteInline(false)}>
                    Fechar
                  </Button>
                  <Button size="small" variant="contained" onClick={handleSalvarClienteInline}>
                    Salvar e Selecionar
                  </Button>
                </Box>
              </Box>
            </Grid>
          )}

          {exigeSelecaoEmpresa && (
            <Grid size={{ xs: 12 }}>
              <FormControl fullWidth error={!!errors.empresaId}>
                <InputLabel id="emp-venda-label">Empresa da Venda</InputLabel>
                <Select
                  labelId="emp-venda-label"
                  value={empresaSelecionadaId}
                  label="Empresa da Venda"
                  onChange={(e) => {
                    setEmpresaSelecionadaId(e.target.value);
                    setErrors((prev) => ({ ...prev, empresaId: '' }));
                  }}
                >
                  {empresas
                    .filter((e) => e.ativo)
                    .map((emp) => (
                      <MenuItem key={emp.id} value={emp.id}>
                        {emp.nome}
                      </MenuItem>
                    ))}
                </Select>
                {errors.empresaId && (
                  <Typography variant="caption" color="error" sx={{ mt: 0.5 }}>
                    {errors.empresaId}
                  </Typography>
                )}
              </FormControl>
            </Grid>
          )}

          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth
              label="Valor do Crédito"
              type="text"
              placeholder="Ex: R$ 1.200.000,00"
              value={valorVendaExibicao}
              onChange={(e) => {
                const formatado = formatarMascaraDinheiro(e.target.value);
                setValorVendaExibicao(formatado);
              }}
              error={!!errors.valorVendaInput}
              helperText={errors.valorVendaInput}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth
              label="Valor da Parcela"
              type="text"
              placeholder="Ex: R$ 10.000,00"
              value={valorParcelaExibicao}
              onChange={(e) => {
                const formatado = formatarMascaraDinheiro(e.target.value);
                setValorParcelaExibicao(formatado);
              }}
              error={!!errors.valorParcelaInput}
              helperText={errors.valorParcelaInput}
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              label="Data da Venda"
              type="date"
              value={dataVendaInput}
              onChange={(e) => setDataVendaInput(normalizarDataISO(e.target.value))}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: '2000-01-01', max: '2099-12-31' } }}
              error={!!errors.dataVendaInput}
              helperText={errors.dataVendaInput}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              label="Vencimento do Cliente"
              type="date"
              value={dataVencimentoClienteInput}
              onChange={(e) => setDataVencimentoClienteInput(normalizarDataISO(e.target.value))}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: '2000-01-01', max: '2099-12-31' } }}
              error={!!errors.dataVencimentoClienteInput}
              helperText={errors.dataVencimentoClienteInput || 'Data da 2ª parcela'}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              label="Data da 1ª Assembleia"
              type="date"
              value={dataAssembleiaInput}
              onChange={(e) => setDataAssembleiaInput(normalizarDataISO(e.target.value))}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: '2000-01-01', max: '2099-12-31' } }}
              error={!!errors.dataAssembleiaInput}
              helperText={errors.dataAssembleiaInput}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <FormControl fullWidth error={!!errors.segmento}>
              <InputLabel id="seg-venda-label">Segmento</InputLabel>
              <Select
                labelId="seg-venda-label"
                value={segmento}
                label="Segmento"
                onChange={(e) => setSegmento(e.target.value as SegmentoType)}
              >
                <MenuItem value="Imóveis">Imóveis</MenuItem>
                <MenuItem value="Autos Leves">Autos Leves</MenuItem>
                <MenuItem value="Pesados">Pesados</MenuItem>
              </Select>
              {errors.segmento && (
                <Typography variant="caption" color="error" sx={{ mt: 0.5 }}>
                  {errors.segmento}
                </Typography>
              )}
            </FormControl>
          </Grid>

          <Grid size={{ xs: 12, sm: 4 }}>
            <FormControl fullWidth>
              <InputLabel id="adm-venda-label">Administradora</InputLabel>
              <Select
                labelId="adm-venda-label"
                value={administradoraIdInput}
                label="Administradora"
                onChange={(e) => {
                  const id = e.target.value;
                  setAdministradoraIdInput(id);
                  const adm = administradoras.find(a => a.id === id);
                  setAdministradoraNomeInput(adm?.nome || '');
                }}
              >
                <MenuItem value=""><em>Nenhuma / Não especificada</em></MenuItem>
                {opcoesAdministradoras.filter(a => a.ativo || a.id === administradoraIdInput).map((a) => (
                  <MenuItem key={a.id} value={a.id}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
                      <AccountBalanceIcon sx={{ fontSize: 15, color: '#818cf8' }} />
                      {a.nome}
                    </Box>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              label="PAC (Contrato)"
              placeholder="Ex: PAC-987654"
              value={pac}
              onChange={(e) => setPac(e.target.value)}
              error={!!errors.pac}
              helperText={errors.pac}
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 4 }}>
            <FormControl fullWidth error={!!errors.tabela} disabled={!segmento}>
              <InputLabel id="tab-venda-label">Tabela</InputLabel>
              <Select
                labelId="tab-venda-label"
                value={tabela}
                label="Tabela"
                onChange={(e) => setTabela(e.target.value)}
              >
                {tabelasDisponiveis.map((tab) => (
                  <MenuItem key={tab} value={tab}>
                    {tab}
                  </MenuItem>
                ))}
              </Select>
              {errors.tabela && (
                <Typography variant="caption" color="error" sx={{ mt: 0.5 }}>
                  {errors.tabela}
                </Typography>
              )}
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <FormControl fullWidth error={!!errors.qtdParcelas} disabled={!tabela}>
              <InputLabel id="parc-venda-label">Prazo (Parcelas)</InputLabel>
              <Select
                labelId="parc-venda-label"
                value={qtdParcelas}
                label="Prazo (Parcelas)"
                onChange={(e) => setQtdParcelas(Number(e.target.value))}
              >
                {parcelasDisponiveis.map((parc) => (
                  <MenuItem key={parc} value={parc}>
                    {parc}x
                  </MenuItem>
                ))}
              </Select>
              {errors.qtdParcelas && (
                <Typography variant="caption" color="error" sx={{ mt: 0.5 }}>
                  {errors.qtdParcelas}
                </Typography>
              )}
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <FormControl fullWidth>
              <InputLabel id="pos-venda-label">Status Pós-Venda</InputLabel>
              <Select
                labelId="pos-venda-label"
                value={statusPosVenda}
                label="Status Pós-Venda"
                onChange={(e) => setStatusPosVenda(e.target.value as StatusPosVenda)}
              >
                <MenuItem value="Em Dias">Em Dias</MenuItem>
                <MenuItem value="Vai Pagar">Vai Pagar</MenuItem>
                <MenuItem value="Vai Atrasar">Vai Atrasar</MenuItem>
                <MenuItem value="Vai Cancelar">Vai Cancelar</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          {/* Informações da comissão da empresa (oculto para perfil Vendas / sem acesso financeiro) */}
          {podeVerFinanceiro && segmento && tabela && qtdParcelas !== '' && (
            <Grid size={{ xs: 12 }}>
              <Alert
                severity={percentualComissao > 0 ? 'success' : 'warning'}
                icon={<PercentIcon />}
                sx={{ borderRadius: 3 }}
              >
                {percentualComissao > 0 ? (
                  tipoTabelaInput === 'Adesão' ? (
                    <span>
                      Modalidade <strong>Adesão</strong>: <strong>{Number(percentualAdesaoInput).toFixed(2).replace('.', ',')}%</strong> na 1ª Parcela (Adesão) + <strong>{Number(percentualMensalInput).toFixed(2).replace('.', ',')}%</strong> fracionado em {Math.max(1, Number(qtdParcelas) - 1)}x. (Total: {percentualComissao.toFixed(2).replace('.', ',')}%)
                    </span>
                  ) : (
                    <span>
                      Modalidade <strong>Linear</strong>: Comissão automática de <strong>{percentualComissao.toFixed(2).replace('.', ',')}%</strong> distribuída em {qtdParcelas} parcelas.
                    </span>
                  )
                ) : (
                  <span>Não foi localizada nenhuma comissão para essa combinação na Tabela de Consórcio.</span>
                )}
              </Alert>
            </Grid>
          )}

          {previaCronograma && (
            <Grid size={{ xs: 12 }}>
              <Alert severity="info" variant="outlined" sx={{ borderRadius: 2.5 }}>
                <strong>Prévia do cronograma ({previaCronograma.total}x):</strong>{' '}
                1ª Parcela (paga na adesão): <strong>{formatarData(previaCronograma.primeira)}</strong>
                {previaCronograma.segunda && (
                  <> · 2ª Parcela: <strong>{formatarData(previaCronograma.segunda)}</strong></>
                )}
                {' · '}Última ({previaCronograma.total}ª): <strong>{formatarData(previaCronograma.ultima)}</strong>
              </Alert>
            </Grid>
          )}
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, pt: 1 }}>
        <Button
          onClick={onClose}
          sx={{
            borderRadius: 2,
            textTransform: 'none',
            fontWeight: 600,
            color: theme.palette.mode === 'dark' ? '#94a3b8' : '#64748b'
          }}
        >
          Cancelar
        </Button>
        <Button
          variant="contained"
          onClick={handleSalvarVenda}
          sx={{
            borderRadius: 2,
            textTransform: 'none',
            fontWeight: 600,
            boxShadow: '0 4px 10px rgba(99, 102, 241, 0.2)'
          }}
        >
          Lançar Venda
        </Button>
      </DialogActions>
    </Dialog>
  );
};

