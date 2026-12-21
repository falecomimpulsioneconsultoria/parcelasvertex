import React, { useEffect, useMemo, useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Chip,
  Collapse,
  Divider,
  FormControl,
  FormControlLabel,
  FormHelperText,
  Grid,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlined';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import TuneIcon from '@mui/icons-material/Tune';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined';

import type {
  Cliente,
  CrmStatusRelacionamento,
  CrmTemperatura,
  QualificacaoLead,
  SegmentoType,
  Vendedor,
} from '../types';
import { normalizarDataISO } from '../utils/formatters';

export const ORIGENS_LEAD_PADRAO = [
  'Tráfego Pago',
  'Indicação',
  'WhatsApp IA',
  'OLX',
  'TikTok',
  'Base Atual',
  'Prospecção Ativa',
  'Manual',
] as const;

export const SEGMENTOS_INTERESSE: SegmentoType[] = ['Imóveis', 'Autos Leves', 'Pesados'];

export const FAIXAS_RENDA_PADRAO = [
  'Até R$ 3.000',
  'R$ 3.000 a R$ 6.000',
  'R$ 6.000 a R$ 12.000',
  'R$ 12.000 a R$ 25.000',
  'Acima de R$ 25.000',
] as const;

export interface ClienteFormValues {
  // Bloco 1 — 5 campos essenciais (20s)
  nome: string;
  telefone: string;
  origem: string;
  qualificacaoLead: QualificacaoLead;
  vendedorId: string;

  // Toggle opcional de oportunidade rápida (apenas na criação)
  abrirOportunidade: boolean;

  // Bloco 2 — Dados Básicos
  cpfCnpj: string;
  email: string;
  dataNascimento: string;
  cidade: string;
  uf: string;
  profissao: string;
  faixaRenda: string;

  // Bloco 2 — Perfil CRM
  statusRelacionamento: CrmStatusRelacionamento;
  temperatura: CrmTemperatura | '';
  segmentoInteresse: SegmentoType | '';
  creditoDesejado: string;
  prazoDesejado: string;
  tagsTexto: string;
  proximoPasso: string;
  proximoPassoData: string;
  observacoes: string;
}

/**
 * Formata telefone brasileiro com DDD (suporta 10 ou 11 dígitos e remove DDI 55 colado do WhatsApp).
 */
export const formatarTelefoneBr = (valor: string): string => {
  let digits = (valor || '').replace(/\D/g, '');
  if (digits.length > 11 && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  digits = digits.slice(0, 11);

  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
};

/**
 * Formata CPF (11 dígitos) ou CNPJ (14 dígitos) conforme o usuário digita.
 */
export const formatarCpfCnpj = (valor: string): string => {
  const digits = (valor || '').replace(/\D/g, '').slice(0, 14);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  if (digits.length <= 11) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }
  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
};

/**
 * Formata valor inteiro em reais com separador de milhar (ex.: 250000 -> "250.000").
 */
export const formatarCreditoDesejadoInput = (valor: string | number | undefined): string => {
  if (valor == null || valor === '') return '';
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor) || valor <= 0) return '';
    return Math.round(valor).toLocaleString('pt-BR');
  }
  const digits = valor.replace(/\D/g, '');
  if (!digits) return '';
  const num = Number(digits);
  if (!Number.isFinite(num) || num === 0) return '';
  return num.toLocaleString('pt-BR');
};

/**
 * Converte string formatada de crédito (ex.: "250.000" ou "250000") para número.
 */
export const parseValorReais = (valor: string): number | undefined => {
  const trimmed = (valor || '').trim();
  if (!trimmed) return undefined;

  // Se tiver vírgula decimal estilo PT-BR (ex: "250.000,50")
  if (trimmed.includes(',')) {
    const normalizado = trimmed.replace(/[^\d,]/g, '').replace(',', '.');
    const num = Number(normalizado);
    return Number.isFinite(num) && num > 0 ? num : undefined;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return undefined;
  const num = Number(digits);
  return Number.isFinite(num) && num > 0 ? num : undefined;
};

/**
 * Converte texto de tags separadas por vírgula em lista normalizada sem duplicatas.
 */
export const parseTagsTexto = (texto: string): string[] => {
  const vistos = new Set<string>();
  const resultado: string[] = [];
  (texto || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .forEach((tag) => {
      const chave = tag.toLowerCase();
      if (!vistos.has(chave)) {
        vistos.add(chave);
        resultado.push(tag);
      }
    });
  return resultado;
};

export const criarClienteFormInicial = (
  cliente?: Cliente | null,
  opcoes?: { isVendedor?: boolean; vendedorIdEfetivo?: string }
): ClienteFormValues => {
  const vendedorPadrao = opcoes?.isVendedor
    ? cliente?.vendedorId || opcoes.vendedorIdEfetivo || ''
    : cliente?.vendedorId || '';

  return {
    nome: cliente?.nome || '',
    telefone: cliente?.telefone ? formatarTelefoneBr(cliente.telefone) : '',
    origem: cliente?.origem || '',
    qualificacaoLead: cliente?.qualificacaoLead || 'indefinido',
    vendedorId: vendedorPadrao,
    abrirOportunidade: false,
    cpfCnpj: cliente?.cpfCnpj ? formatarCpfCnpj(cliente.cpfCnpj) : '',
    email: cliente?.email || '',
    dataNascimento: cliente?.dataNascimento || '',
    cidade: cliente?.cidade || '',
    uf: (cliente?.uf || '').toUpperCase().slice(0, 2),
    profissao: cliente?.profissao || '',
    faixaRenda: cliente?.faixaRenda || '',
    statusRelacionamento: cliente?.statusRelacionamento || (cliente ? 'ativo' : 'lead'),
    temperatura: cliente?.temperatura || '',
    segmentoInteresse: cliente?.segmentoInteresse || '',
    creditoDesejado: formatarCreditoDesejadoInput(cliente?.creditoDesejado),
    prazoDesejado: cliente?.prazoDesejado != null && cliente.prazoDesejado > 0 ? String(cliente.prazoDesejado) : '',
    tagsTexto: Array.isArray(cliente?.tags) ? cliente.tags.join(', ') : '',
    proximoPasso: cliente?.proximoPasso || '',
    proximoPassoData: cliente?.proximoPassoData || '',
    observacoes: cliente?.observacoes || '',
  };
};

export const validarClienteForm = (
  values: ClienteFormValues,
  opcoes?: { exigirTelefone?: boolean }
): Record<string, string> => {
  const errors: Record<string, string> = {};

  if (!values.nome.trim()) {
    errors.nome = 'Nome completo é obrigatório.';
  }

  const digitosTel = values.telefone.replace(/\D/g, '');
  if (opcoes?.exigirTelefone) {
    if (!digitosTel) {
      errors.telefone = 'WhatsApp / Telefone é obrigatório.';
    } else if (digitosTel.length < 10) {
      errors.telefone = 'Informe DDD + número completo (mín. 10 dígitos).';
    }
  } else if (digitosTel.length > 0 && digitosTel.length < 10) {
    errors.telefone = 'Informe DDD + número completo (mín. 10 dígitos).';
  }

  if (values.uf.trim() && values.uf.trim().length !== 2) {
    errors.uf = 'Use 2 letras (ex: SP).';
  }

  if (values.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = 'Informe um e-mail válido.';
  }

  return errors;
};

export const construirPayloadCliente = (
  values: ClienteFormValues,
  opcoes: {
    clienteAnterior?: Cliente | null;
    empresaAtiva?: string;
    isVendedor?: boolean;
    vendedorIdEfetivo?: string;
  }
): Cliente => {
  const { clienteAnterior, empresaAtiva, isVendedor, vendedorIdEfetivo } = opcoes;
  const tags = parseTagsTexto(values.tagsTexto);
  const creditoNum = parseValorReais(values.creditoDesejado);
  const prazoDigits = values.prazoDesejado.replace(/\D/g, '');
  const prazoNum = prazoDigits ? Number(prazoDigits) : undefined;
  const vendedorFinal = isVendedor
    ? clienteAnterior?.vendedorId || vendedorIdEfetivo || undefined
    : values.vendedorId || undefined;

  return {
    ...(clienteAnterior || {}),
    id: clienteAnterior?.id || `cli_${Date.now()}`,
    nome: values.nome.trim(),
    telefone: values.telefone.trim() || undefined,
    origem: values.origem.trim() || undefined,
    qualificacaoLead: values.qualificacaoLead,
    vendedorId: vendedorFinal,
    empresaId: clienteAnterior?.empresaId || empresaAtiva || 'emp_vertex',
    cpfCnpj: values.cpfCnpj.trim() || undefined,
    email: values.email.trim() || undefined,
    dataNascimento: values.dataNascimento.trim() || undefined,
    cidade: values.cidade.trim() || undefined,
    uf: values.uf.trim().toUpperCase().slice(0, 2) || undefined,
    profissao: values.profissao.trim() || undefined,
    faixaRenda: values.faixaRenda.trim() || undefined,
    statusRelacionamento: values.statusRelacionamento,
    temperatura: (values.temperatura || undefined) as CrmTemperatura | undefined,
    segmentoInteresse: (values.segmentoInteresse || undefined) as SegmentoType | undefined,
    creditoDesejado: creditoNum,
    prazoDesejado: prazoNum && prazoNum > 0 ? prazoNum : undefined,
    tags: tags.length > 0 ? tags : undefined,
    proximoPasso: values.proximoPasso.trim() || undefined,
    proximoPassoData: values.proximoPassoData.trim() || undefined,
    observacoes: values.observacoes.trim() || undefined,
  };
};

export interface ClienteFormFieldsProps {
  values: ClienteFormValues;
  onChange: (next: ClienteFormValues) => void;
  errors?: Record<string, string>;
  vendedores?: Vendedor[];
  isVendedor?: boolean;
  vendedorLabel?: string;
  telefoneObrigatorio?: boolean;
  showCriarOportunidade?: boolean;
  defaultExpandedDetalhes?: boolean;
}

export const ClienteFormFields: React.FC<ClienteFormFieldsProps> = ({
  values,
  onChange,
  errors = {},
  vendedores = [],
  isVendedor = false,
  vendedorLabel = 'Vendedor Responsável',
  telefoneObrigatorio = true,
  showCriarOportunidade = false,
  defaultExpandedDetalhes = false,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const [detalhesAbertos, setDetalhesAbertos] = useState<boolean>(defaultExpandedDetalhes);

  useEffect(() => {
    setDetalhesAbertos(defaultExpandedDetalhes);
  }, [defaultExpandedDetalhes]);

  const atualizarCampo = <K extends keyof ClienteFormValues>(campo: K, valor: ClienteFormValues[K]) => {
    onChange({ ...values, [campo]: valor });
  };

  // Garante vendedores ativos + vendedor atualmente vinculado (caso legado/inativo)
  const vendedoresDisponiveis = useMemo(() => {
    const ativos = vendedores.filter((v) => v.ativo !== false);
    if (values.vendedorId && !ativos.some((v) => v.id === values.vendedorId)) {
      const atual = vendedores.find((v) => v.id === values.vendedorId);
      if (atual) return [atual, ...ativos];
    }
    return ativos;
  }, [vendedores, values.vendedorId]);

  // Garante compatibilidade com origens legadas fora da lista padrão
  const opcoesOrigem = useMemo(() => {
    const lista: string[] = [...ORIGENS_LEAD_PADRAO];
    if (values.origem && !lista.includes(values.origem)) {
      return [values.origem, ...lista];
    }
    return lista;
  }, [values.origem]);

  // Garante compatibilidade com faixas de renda legadas
  const opcoesFaixaRenda = useMemo(() => {
    const lista: string[] = [...FAIXAS_RENDA_PADRAO];
    if (values.faixaRenda && !lista.includes(values.faixaRenda)) {
      return [values.faixaRenda, ...lista];
    }
    return lista;
  }, [values.faixaRenda]);

  const tagsPreview = useMemo(() => parseTagsTexto(values.tagsTexto), [values.tagsTexto]);

  const qtdCamposDetalhesPreenchidos = useMemo(() => {
    const checks = [
      values.cpfCnpj.trim(),
      values.email.trim(),
      values.dataNascimento.trim(),
      values.cidade.trim(),
      values.uf.trim(),
      values.profissao.trim(),
      values.faixaRenda.trim(),
      values.temperatura,
      values.segmentoInteresse,
      values.creditoDesejado.trim(),
      values.prazoDesejado.trim(),
      tagsPreview.length > 0 ? '1' : '',
      values.proximoPasso.trim(),
      values.proximoPassoData.trim(),
      values.observacoes.trim(),
    ];
    return checks.filter(Boolean).length;
  }, [values, tagsPreview.length]);

  const removerTag = (tagAlvo: string) => {
    const restantes = tagsPreview.filter((t) => t.toLowerCase() !== tagAlvo.toLowerCase());
    atualizarCampo('tagsTexto', restantes.join(', '));
  };

  const handleToggleAbrirOportunidade = (checked: boolean) => {
    onChange({
      ...values,
      abrirOportunidade: checked,
      segmentoInteresse: checked && !values.segmentoInteresse ? 'Imóveis' : values.segmentoInteresse,
    });
  };

  const borderColor = isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0';
  const surfaceBg = isDark ? 'rgba(255, 255, 255, 0.02)' : '#f8fafc';
  const inputBorderRadius = '8px';

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {/* BLOCO 1 — 5 CAMPOS ESSENCIAIS (PREENCHIMENTO EM 20 SEGUNDOS) */}
      <Paper
        elevation={0}
        sx={{
          p: 2,
          borderRadius: '10px',
          border: `1px solid ${borderColor}`,
          bgcolor: isDark ? 'rgba(15, 23, 42, 0.35)' : '#ffffff',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.75, gap: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <PersonOutlineIcon sx={{ fontSize: 18, color: 'primary.main' }} />
            <Typography variant="subtitle2" sx={{ fontWeight: 700, letterSpacing: '0.2px' }}>
              Dados Essenciais
            </Typography>
          </Box>
          <Chip
            label="Cadastro rápido"
            size="small"
            sx={{
              height: 20,
              fontSize: '0.68rem',
              fontWeight: 700,
              borderRadius: '6px',
              bgcolor: alpha(theme.palette.primary.main, isDark ? 0.16 : 0.1),
              color: 'primary.main',
            }}
          />
        </Box>

        <Grid container spacing={1.75}>
          {/* 1. Nome Completo* */}
          <Grid size={{ xs: 12, sm: 7 }}>
            <TextField
              fullWidth
              size="small"
              required
              label="Nome Completo"
              placeholder="Ex: Maria Oliveira Silva"
              value={values.nome}
              onChange={(e) => atualizarCampo('nome', e.target.value)}
              error={Boolean(errors.nome)}
              helperText={errors.nome}
              slotProps={{
                input: { sx: { borderRadius: inputBorderRadius } },
              }}
            />
          </Grid>

          {/* 2. WhatsApp / Telefone* */}
          <Grid size={{ xs: 12, sm: 5 }}>
            <TextField
              fullWidth
              size="small"
              required={telefoneObrigatorio}
              label="WhatsApp / Telefone"
              placeholder="(11) 99999-9999"
              value={values.telefone}
              onChange={(e) => atualizarCampo('telefone', formatarTelefoneBr(e.target.value))}
              error={Boolean(errors.telefone)}
              helperText={errors.telefone}
              slotProps={{
                input: {
                  sx: { borderRadius: inputBorderRadius, fontVariantNumeric: 'tabular-nums' },
                  startAdornment: (
                    <InputAdornment position="start">
                      <WhatsAppIcon sx={{ fontSize: 17, color: '#10b981' }} />
                    </InputAdornment>
                  ),
                },
              }}
            />
          </Grid>

          {/* 3. Origem / Canal */}
          <Grid size={{ xs: 12, sm: 4 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Origem / Canal</InputLabel>
              <Select
                label="Origem / Canal"
                value={values.origem}
                onChange={(e) => atualizarCampo('origem', e.target.value)}
                sx={{ borderRadius: inputBorderRadius }}
              >
                <MenuItem value="">
                  <em>Não informado</em>
                </MenuItem>
                {opcoesOrigem.map((orig) => (
                  <MenuItem key={orig} value={orig}>
                    {orig}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          {/* 4. Qualificação do Lead */}
          <Grid size={{ xs: 12, sm: 4 }}>
            <Box>
              <Typography
                variant="caption"
                sx={{
                  display: 'block',
                  color: 'text.secondary',
                  fontWeight: 600,
                  fontSize: '0.7rem',
                  mb: 0.4,
                  lineHeight: 1.1,
                }}
              >
                Qualificação do Lead
              </Typography>
              <ToggleButtonGroup
                exclusive
                fullWidth
                size="small"
                value={values.qualificacaoLead}
                onChange={(_, novoValor: QualificacaoLead | null) => {
                  if (novoValor) atualizarCampo('qualificacaoLead', novoValor);
                }}
                sx={{
                  height: 36,
                  '& .MuiToggleButton-root': {
                    textTransform: 'none',
                    fontWeight: 700,
                    fontSize: '0.76rem',
                    borderRadius: '6px',
                    borderColor: borderColor,
                    py: 0.5,
                  },
                }}
              >
                <ToggleButton
                  value="parcelado"
                  sx={{
                    '&.Mui-selected': {
                      bgcolor: isDark ? 'rgba(16, 185, 129, 0.2)' : '#ecfdf5',
                      color: isDark ? '#34d399' : '#047857',
                      borderColor: isDark ? 'rgba(16, 185, 129, 0.5)' : '#10b981',
                      '&:hover': {
                        bgcolor: isDark ? 'rgba(16, 185, 129, 0.28)' : '#d1fae5',
                      },
                    },
                  }}
                >
                  Parcelado
                </ToggleButton>
                <ToggleButton
                  value="indefinido"
                  sx={{
                    '&.Mui-selected': {
                      bgcolor: isDark ? 'rgba(245, 158, 11, 0.18)' : '#fffbeb',
                      color: isDark ? '#fbbf24' : '#b45309',
                      borderColor: isDark ? 'rgba(245, 158, 11, 0.5)' : '#f59e0b',
                      '&:hover': {
                        bgcolor: isDark ? 'rgba(245, 158, 11, 0.26)' : '#fef3c7',
                      },
                    },
                  }}
                >
                  Indefinido
                </ToggleButton>
              </ToggleButtonGroup>
            </Box>
          </Grid>

          {/* 5. Vendedor Responsável */}
          <Grid size={{ xs: 12, sm: 4 }}>
            <FormControl fullWidth size="small" disabled={isVendedor}>
              <InputLabel>{vendedorLabel}</InputLabel>
              <Select
                label={vendedorLabel}
                value={values.vendedorId}
                onChange={(e) => atualizarCampo('vendedorId', e.target.value)}
                sx={{ borderRadius: inputBorderRadius }}
              >
                <MenuItem value="">
                  <em>Não definido</em>
                </MenuItem>
                {vendedoresDisponiveis.map((v) => (
                  <MenuItem key={v.id} value={v.id}>
                    {v.nome}
                  </MenuItem>
                ))}
              </Select>
              {isVendedor && (
                <FormHelperText sx={{ mx: 0.5, fontSize: '0.68rem' }}>
                  Vinculado automaticamente ao seu usuário
                </FormHelperText>
              )}
            </FormControl>
          </Grid>
        </Grid>
      </Paper>

      {/* TOGGLE OPCIONAL — JÁ ABRIR OPORTUNIDADE NO FUNIL (APENAS NA CRIAÇÃO) */}
      {showCriarOportunidade && (
        <Paper
          elevation={0}
          sx={{
            p: 1.75,
            borderRadius: '10px',
            border: `1px solid ${
              values.abrirOportunidade
                ? alpha(theme.palette.primary.main, isDark ? 0.5 : 0.4)
                : borderColor
            }`,
            bgcolor: values.abrirOportunidade
              ? alpha(theme.palette.primary.main, isDark ? 0.08 : 0.04)
              : surfaceBg,
            transition: 'all 0.18s ease',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <TrendingUpIcon
                sx={{
                  fontSize: 18,
                  color: values.abrirOportunidade ? 'primary.main' : 'text.secondary',
                }}
              />
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                  Já abrir oportunidade no funil
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.72rem' }}>
                  Cria automaticamente o card na 1ª etapa do Pipeline CRM sem recadastrar o cliente.
                </Typography>
              </Box>
            </Box>
            <FormControlLabel
              sx={{ m: 0 }}
              label=""
              control={
                <Switch
                  size="small"
                  checked={values.abrirOportunidade}
                  onChange={(e) => handleToggleAbrirOportunidade(e.target.checked)}
                />
              }
            />
          </Box>

          <Collapse in={values.abrirOportunidade} unmountOnExit>
            <Grid container spacing={1.75} sx={{ mt: 1.25 }}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>Segmento de Interesse</InputLabel>
                  <Select
                    label="Segmento de Interesse"
                    value={values.segmentoInteresse || 'Imóveis'}
                    onChange={(e) =>
                      atualizarCampo('segmentoInteresse', e.target.value as SegmentoType)
                    }
                    sx={{ borderRadius: inputBorderRadius }}
                  >
                    {SEGMENTOS_INTERESSE.map((seg) => (
                      <MenuItem key={seg} value={seg}>
                        {seg}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Crédito Desejado (R$)"
                  placeholder="Ex: 200.000"
                  value={values.creditoDesejado}
                  onChange={(e) =>
                    atualizarCampo('creditoDesejado', formatarCreditoDesejadoInput(e.target.value))
                  }
                  slotProps={{
                    input: {
                      sx: { borderRadius: inputBorderRadius, fontVariantNumeric: 'tabular-nums' },
                      startAdornment: <InputAdornment position="start">R$</InputAdornment>,
                    },
                  }}
                />
              </Grid>
            </Grid>
          </Collapse>
        </Paper>
      )}

      {/* BLOCO 2 — ACCORDION "MAIS DADOS & PERFIL CRM" */}
      <Accordion
        expanded={detalhesAbertos}
        onChange={(_, expanded) => setDetalhesAbertos(expanded)}
        disableGutters
        elevation={0}
        sx={{
          borderRadius: '10px !important',
          border: `1px solid ${borderColor}`,
          bgcolor: isDark ? 'rgba(15, 23, 42, 0.3)' : '#ffffff',
          '&::before': { display: 'none' },
          overflow: 'hidden',
        }}
      >
        <AccordionSummary
          expandIcon={<ExpandMoreIcon />}
          sx={{
            minHeight: 46,
            px: 2,
            bgcolor: surfaceBg,
            borderBottom: detalhesAbertos ? `1px solid ${borderColor}` : 'none',
            '& .MuiAccordionSummary-content': {
              my: 1,
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
            },
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <TuneIcon sx={{ fontSize: 17, color: 'text.secondary' }} />
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Mais dados & Perfil CRM
            </Typography>
          </Box>
          <Chip
            label={
              qtdCamposDetalhesPreenchidos > 0
                ? `${qtdCamposDetalhesPreenchidos} preenchido${qtdCamposDetalhesPreenchidos > 1 ? 's' : ''}`
                : 'Opcional'
            }
            size="small"
            variant="outlined"
            sx={{
              height: 20,
              fontSize: '0.68rem',
              fontWeight: 600,
              borderRadius: '6px',
              borderColor: borderColor,
              color: qtdCamposDetalhesPreenchidos > 0 ? 'primary.main' : 'text.secondary',
            }}
          />
        </AccordionSummary>

        <AccordionDetails sx={{ p: 2 }}>
          {/* Sub-seção 1: Dados Básicos */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.5 }}>
            <BadgeOutlinedIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
            <Typography
              variant="overline"
              sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.6px', lineHeight: 1 }}
            >
              Dados Básicos
            </Typography>
          </Box>

          <Grid container spacing={1.75}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                label="CPF / CNPJ"
                placeholder="000.000.000-00"
                value={values.cpfCnpj}
                onChange={(e) => atualizarCampo('cpfCnpj', formatarCpfCnpj(e.target.value))}
                slotProps={{
                  input: { sx: { borderRadius: inputBorderRadius, fontVariantNumeric: 'tabular-nums' } },
                }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 5 }}>
              <TextField
                fullWidth
                size="small"
                type="email"
                label="E-mail"
                placeholder="email@exemplo.com"
                value={values.email}
                onChange={(e) => atualizarCampo('email', e.target.value)}
                error={Boolean(errors.email)}
                helperText={errors.email}
                slotProps={{
                  input: { sx: { borderRadius: inputBorderRadius } },
                }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 3 }}>
              <TextField
                fullWidth
                size="small"
                type="date"
                label="Data de Nascimento"
                value={values.dataNascimento}
                onChange={(e) => atualizarCampo('dataNascimento', normalizarDataISO(e.target.value))}
                slotProps={{
                  inputLabel: { shrink: true },
                  input: { sx: { borderRadius: inputBorderRadius } },
                }}
              />
            </Grid>

            <Grid size={{ xs: 8, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                label="Cidade"
                placeholder="Ex: São Paulo"
                value={values.cidade}
                onChange={(e) => atualizarCampo('cidade', e.target.value)}
                slotProps={{
                  input: { sx: { borderRadius: inputBorderRadius } },
                }}
              />
            </Grid>

            <Grid size={{ xs: 4, sm: 2 }}>
              <TextField
                fullWidth
                size="small"
                label="UF"
                placeholder="SP"
                value={values.uf}
                onChange={(e) =>
                  atualizarCampo(
                    'uf',
                    e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2)
                  )
                }
                error={Boolean(errors.uf)}
                helperText={errors.uf}
                slotProps={{
                  htmlInput: { maxLength: 2 },
                  input: { sx: { borderRadius: inputBorderRadius } },
                }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 3 }}>
              <TextField
                fullWidth
                size="small"
                label="Profissão"
                placeholder="Ex: Empresário"
                value={values.profissao}
                onChange={(e) => atualizarCampo('profissao', e.target.value)}
                slotProps={{
                  input: { sx: { borderRadius: inputBorderRadius } },
                }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 3 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Faixa de Renda</InputLabel>
                <Select
                  label="Faixa de Renda"
                  value={values.faixaRenda}
                  onChange={(e) => atualizarCampo('faixaRenda', e.target.value)}
                  sx={{ borderRadius: inputBorderRadius }}
                >
                  <MenuItem value="">
                    <em>Não informada</em>
                  </MenuItem>
                  {opcoesFaixaRenda.map((faixa) => (
                    <MenuItem key={faixa} value={faixa}>
                      {faixa}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>

          <Divider sx={{ my: 2 }} />

          {/* Sub-seção 2: Perfil CRM */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.5 }}>
            <LocalOfferOutlinedIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
            <Typography
              variant="overline"
              sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.6px', lineHeight: 1 }}
            >
              Perfil CRM
            </Typography>
          </Box>

          <Grid container spacing={1.75}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Status de Relacionamento</InputLabel>
                <Select
                  label="Status de Relacionamento"
                  value={values.statusRelacionamento}
                  onChange={(e) =>
                    atualizarCampo('statusRelacionamento', e.target.value as CrmStatusRelacionamento)
                  }
                  sx={{ borderRadius: inputBorderRadius }}
                >
                  <MenuItem value="lead">Lead (Pré-venda)</MenuItem>
                  <MenuItem value="ativo">Ativo</MenuItem>
                  <MenuItem value="inadimplente">Inadimplente</MenuItem>
                  <MenuItem value="inativo">Inativo</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Temperatura</InputLabel>
                <Select
                  label="Temperatura"
                  value={values.temperatura}
                  onChange={(e) =>
                    atualizarCampo('temperatura', e.target.value as CrmTemperatura | '')
                  }
                  sx={{ borderRadius: inputBorderRadius }}
                >
                  <MenuItem value="">
                    <em>Não definida</em>
                  </MenuItem>
                  <MenuItem value="frio" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#3b82f6' }} />
                    Frio
                  </MenuItem>
                  <MenuItem value="morno" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#f59e0b' }} />
                    Morno
                  </MenuItem>
                  <MenuItem value="quente" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#ef4444' }} />
                    Quente
                  </MenuItem>
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Segmento de Interesse</InputLabel>
                <Select
                  label="Segmento de Interesse"
                  value={values.segmentoInteresse}
                  onChange={(e) =>
                    atualizarCampo('segmentoInteresse', e.target.value as SegmentoType | '')
                  }
                  sx={{ borderRadius: inputBorderRadius }}
                >
                  <MenuItem value="">
                    <em>Não definido</em>
                  </MenuItem>
                  {SEGMENTOS_INTERESSE.map((seg) => (
                    <MenuItem key={seg} value={seg}>
                      {seg}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                label="Crédito Desejado (R$)"
                placeholder="Ex: 300.000"
                value={values.creditoDesejado}
                onChange={(e) =>
                  atualizarCampo('creditoDesejado', formatarCreditoDesejadoInput(e.target.value))
                }
                slotProps={{
                  input: {
                    sx: { borderRadius: inputBorderRadius, fontVariantNumeric: 'tabular-nums' },
                    startAdornment: <InputAdornment position="start">R$</InputAdornment>,
                  },
                }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                label="Prazo Desejado"
                placeholder="Ex: 180"
                value={values.prazoDesejado}
                onChange={(e) =>
                  atualizarCampo('prazoDesejado', e.target.value.replace(/\D/g, '').slice(0, 3))
                }
                slotProps={{
                  input: {
                    sx: { borderRadius: inputBorderRadius, fontVariantNumeric: 'tabular-nums' },
                    endAdornment: <InputAdornment position="end">meses</InputAdornment>,
                  },
                }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="date"
                label="Data do Próximo Passo"
                value={values.proximoPassoData}
                onChange={(e) =>
                  atualizarCampo('proximoPassoData', normalizarDataISO(e.target.value))
                }
                slotProps={{
                  inputLabel: { shrink: true },
                  input: { sx: { borderRadius: inputBorderRadius } },
                }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                size="small"
                label="Próximo Passo"
                placeholder="Ex: Enviar simulação comparativa de 200k"
                value={values.proximoPasso}
                onChange={(e) => atualizarCampo('proximoPasso', e.target.value)}
                slotProps={{
                  input: { sx: { borderRadius: inputBorderRadius } },
                }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                size="small"
                label="Tags (separadas por vírgula)"
                placeholder="Ex: VIP, Investidor, Indicação"
                value={values.tagsTexto}
                onChange={(e) => atualizarCampo('tagsTexto', e.target.value)}
                slotProps={{
                  input: { sx: { borderRadius: inputBorderRadius } },
                }}
              />
              {tagsPreview.length > 0 && (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.75 }}>
                  {tagsPreview.map((tag) => (
                    <Chip
                      key={tag}
                      label={tag}
                      size="small"
                      onDelete={() => removerTag(tag)}
                      sx={{
                        height: 20,
                        fontSize: '0.68rem',
                        fontWeight: 600,
                        borderRadius: '6px',
                      }}
                    />
                  ))}
                </Box>
              )}
            </Grid>

            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                size="small"
                multiline
                rows={3}
                label="Observações / Contexto"
                placeholder="Detalhes adicionais sobre o perfil, objeções ou histórico do cliente..."
                value={values.observacoes}
                onChange={(e) => atualizarCampo('observacoes', e.target.value)}
                slotProps={{
                  input: { sx: { borderRadius: inputBorderRadius } },
                }}
              />
            </Grid>
          </Grid>
        </AccordionDetails>
      </Accordion>
    </Box>
  );
};
