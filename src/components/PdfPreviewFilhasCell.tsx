import React from 'react';
import { Chip, Stack, Tooltip, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import LockIcon from '@mui/icons-material/Lock';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import FactCheckIcon from '@mui/icons-material/FactCheck';

import type {
  AcaoConciliacao,
  ClassificacaoCruzamento,
  RotuloStatusBaixaRelatorio,
} from '../utils/pdfReconciliation';

export interface PdfClassificacaoBadgeProps {
  classificacao: ClassificacaoCruzamento;
  temDivergenciaBloqueante?: boolean;
  parcelasExistentes?: string[];
  motivo?: string;
}

export const PdfClassificacaoBadge: React.FC<PdfClassificacaoBadgeProps> = ({
  classificacao,
  temDivergenciaBloqueante = false,
  parcelasExistentes = [],
  motivo,
}) => {
  const theme = useTheme();

  if (classificacao === 'JA_LIQUIDADO') {
    return (
      <Tooltip title={motivo || 'Parcela já marcada como recebida anteriormente'} arrow>
        <Chip
          size="small"
          icon={<LockIcon sx={{ fontSize: '13px !important' }} />}
          label="Já Recebida"
          sx={{
            borderRadius: '6px',
            height: 22,
            fontWeight: 700,
            fontSize: '0.7rem',
            bgcolor: alpha(theme.palette.success.main, 0.1),
            color: theme.palette.text.secondary,
            border: `1px solid ${alpha(theme.palette.divider, 0.9)}`,
          }}
        />
      </Tooltip>
    );
  }

  if (classificacao === 'CONFLITO_PARCELA') {
    const listaParcelas = parcelasExistentes.length > 0 ? parcelasExistentes.join(', ') : '—';
    return (
      <Stack spacing={0.4} sx={{ alignItems: 'flex-start' }}>
        <Tooltip
          title={motivo || `Contrato localizado, mas parcela ausente. Existentes: ${listaParcelas}`}
          arrow
        >
          <Chip
            size="small"
            icon={<ErrorOutlineIcon sx={{ fontSize: '14px !important' }} />}
            label="Conflito de Parcela"
            sx={{
              borderRadius: '6px',
              height: 22,
              fontWeight: 700,
              fontSize: '0.7rem',
              bgcolor: alpha(theme.palette.warning.main, 0.18),
              color: theme.palette.warning.dark,
              border: `1px solid ${alpha(theme.palette.warning.main, 0.45)}`,
            }}
          />
        </Tooltip>
        {parcelasExistentes.length > 0 && (
          <Typography
            variant="caption"
            sx={{ fontSize: '0.64rem', fontWeight: 700, color: 'warning.dark', lineHeight: 1.2 }}
          >
            Parcelas no banco: {listaParcelas}
          </Typography>
        )}
      </Stack>
    );
  }

  if (classificacao === 'SEM_VINCULO') {
    return (
      <Tooltip title={motivo || 'Nenhum contrato compatível encontrado no sistema'} arrow>
        <Chip
          size="small"
          icon={<LinkOffIcon sx={{ fontSize: '13px !important' }} />}
          label="Não Encontrada"
          sx={{
            borderRadius: '6px',
            height: 22,
            fontWeight: 700,
            fontSize: '0.7rem',
            bgcolor: alpha(theme.palette.error.main, 0.14),
            color: theme.palette.error.main,
            border: `1px solid ${alpha(theme.palette.error.main, 0.35)}`,
          }}
        />
      </Tooltip>
    );
  }

  // classificacao === 'BAIXA_TOTAL'
  if (temDivergenciaBloqueante) {
    return (
      <Tooltip title={motivo || 'Valor ou status divergente entre o PDF e o sistema'} arrow>
        <Chip
          size="small"
          icon={<WarningAmberIcon sx={{ fontSize: '14px !important' }} />}
          label="Divergente"
          sx={{
            borderRadius: '6px',
            height: 22,
            fontWeight: 700,
            fontSize: '0.7rem',
            bgcolor: alpha(theme.palette.warning.main, 0.16),
            color: theme.palette.warning.dark,
            border: `1px solid ${alpha(theme.palette.warning.main, 0.4)}`,
          }}
        />
      </Tooltip>
    );
  }

  return (
    <Tooltip title={motivo || 'Parcela identificada e pronta para quitação'} arrow>
      <Chip
        size="small"
        icon={<CheckCircleIcon sx={{ fontSize: '14px !important' }} />}
        label="Identificada"
        sx={{
          borderRadius: '6px',
          height: 22,
          fontWeight: 700,
          fontSize: '0.7rem',
          bgcolor: alpha(theme.palette.success.main, 0.14),
          color: theme.palette.success.dark,
          border: `1px solid ${alpha(theme.palette.success.main, 0.35)}`,
        }}
      />
    </Tooltip>
  );
};

export const PdfAcaoConfirmacaoLabel: React.FC<{
  acaoRecomendada: AcaoConciliacao;
  classificacao: ClassificacaoCruzamento;
  temDivergenciaBloqueante?: boolean;
}> = ({ acaoRecomendada, classificacao, temDivergenciaBloqueante = false }) => {
  const theme = useTheme();

  if (classificacao === 'JA_LIQUIDADO') {
    return (
      <Typography variant="caption" sx={{ fontSize: '0.66rem', color: 'text.secondary', fontWeight: 600 }}>
        Parcela já quitada
      </Typography>
    );
  }

  if (classificacao === 'CONFLITO_PARCELA') {
    return (
      <Typography variant="caption" sx={{ fontSize: '0.66rem', color: 'warning.dark', fontWeight: 600 }}>
        Selecione manualmente a parcela
      </Typography>
    );
  }

  if (classificacao === 'SEM_VINCULO') {
    return (
      <Typography variant="caption" sx={{ fontSize: '0.66rem', color: 'error.main', fontWeight: 600 }}>
        Vincule o contrato para quitar
      </Typography>
    );
  }

  if (temDivergenciaBloqueante) {
    return (
      <Typography variant="caption" sx={{ fontSize: '0.66rem', color: 'warning.dark', fontWeight: 600 }}>
        Resolva a divergência para quitar
      </Typography>
    );
  }

  if (acaoRecomendada === 'QUITAR_PARCELA' || classificacao === 'BAIXA_TOTAL') {
    return (
      <Typography
        variant="caption"
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.4,
          fontWeight: 700,
          fontSize: '0.68rem',
          color: theme.palette.success.dark,
        }}
      >
        <CheckCircleIcon sx={{ fontSize: 13 }} />
        Quitar parcela
      </Typography>
    );
  }

  return null;
};

export const PdfStatusRelatorioChip: React.FC<{
  rotuloStatus: RotuloStatusBaixaRelatorio;
  conciliados?: number;
  totalItens?: number;
}> = ({ rotuloStatus, conciliados, totalItens }) => {
  const theme = useTheme();

  const sufixoContagem =
    typeof conciliados === 'number' && typeof totalItens === 'number' && totalItens > 0
      ? ` (${conciliados}/${totalItens})`
      : '';

  if (rotuloStatus === 'Baixa Completa') {
    return (
      <Chip
        size="small"
        icon={<CheckCircleIcon sx={{ fontSize: '14px !important' }} />}
        label={`Baixa Completa${sufixoContagem}`}
        sx={{
          borderRadius: '6px',
          fontWeight: 700,
          fontSize: '0.72rem',
          bgcolor: alpha(theme.palette.success.main, 0.14),
          color: theme.palette.success.main,
          border: `1px solid ${alpha(theme.palette.success.main, 0.35)}`,
        }}
      />
    );
  }

  if (rotuloStatus === 'Baixa Parcial') {
    return (
      <Chip
        size="small"
        icon={<FactCheckIcon sx={{ fontSize: '14px !important' }} />}
        label={`Baixa Parcial${sufixoContagem}`}
        sx={{
          borderRadius: '6px',
          fontWeight: 700,
          fontSize: '0.72rem',
          bgcolor: alpha(theme.palette.info.main, 0.14),
          color: theme.palette.info.dark,
          border: `1px solid ${alpha(theme.palette.info.main, 0.35)}`,
        }}
      />
    );
  }

  return (
    <Chip
      size="small"
      icon={<WarningAmberIcon sx={{ fontSize: '14px !important' }} />}
      label={`Pendente${sufixoContagem}`}
      sx={{
        borderRadius: '6px',
        fontWeight: 700,
        fontSize: '0.72rem',
        bgcolor: alpha(theme.palette.warning.main, 0.16),
        color: theme.palette.warning.dark,
        border: `1px solid ${alpha(theme.palette.warning.main, 0.35)}`,
      }}
    />
  );
};
