import React, { useState } from 'react';
import {
  Box,
  Chip,
  Collapse,
  Divider,
  LinearProgress,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CallSplitIcon from '@mui/icons-material/CallSplit';
import LockIcon from '@mui/icons-material/Lock';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';

import type { BaixaParcialParcela } from '../types';
import {
  isBaixaFilhaEfetivada,
  type AcaoConciliacao,
  type ClassificacaoCruzamento,
  type SnapshotTabelaFilha,
} from '../utils/pdfReconciliation';

const formatarMoeda = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);

const formatarDataBr = (iso?: string): string => {
  if (!iso || iso.includes('undefined')) return '—';
  const limpa = iso.slice(0, 10);
  const partes = limpa.split('-');
  if (partes.length !== 3) return iso;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
};

export interface PdfClassificacaoBadgeProps {
  classificacao: ClassificacaoCruzamento;
  duplicidadeFilha?: boolean;
  baixaDuplicada?: BaixaParcialParcela | null;
  parcelasExistentes?: string[];
  motivo?: string;
}

export const PdfClassificacaoBadge: React.FC<PdfClassificacaoBadgeProps> = ({
  classificacao,
  duplicidadeFilha = false,
  baixaDuplicada = null,
  parcelasExistentes = [],
  motivo,
}) => {
  const theme = useTheme();

  if (classificacao === 'BAIXA_TOTAL') {
    return (
      <Tooltip title={motivo || 'Quita integralmente o saldo restante da parcela pai'} arrow>
        <Chip
          size="small"
          icon={<CheckCircleIcon sx={{ fontSize: '14px !important' }} />}
          label="BAIXA_TOTAL"
          sx={{
            borderRadius: '6px',
            height: 22,
            fontWeight: 800,
            fontSize: '0.67rem',
            letterSpacing: '0.02em',
            bgcolor: alpha(theme.palette.success.main, 0.14),
            color: theme.palette.success.dark,
            border: `1px solid ${alpha(theme.palette.success.main, 0.35)}`,
          }}
        />
      </Tooltip>
    );
  }

  if (classificacao === 'BAIXA_PARCIAL') {
    return (
      <Tooltip
        title={motivo || 'Valor menor que o saldo restante: cria baixa parcial na tabela filha'}
        arrow
      >
        <Chip
          size="small"
          icon={<CallSplitIcon sx={{ fontSize: '14px !important' }} />}
          label="BAIXA_PARCIAL"
          sx={{
            borderRadius: '6px',
            height: 22,
            fontWeight: 800,
            fontSize: '0.67rem',
            letterSpacing: '0.02em',
            bgcolor: alpha(theme.palette.info.main, 0.14),
            color: theme.palette.info.dark,
            border: `1px solid ${alpha(theme.palette.info.main, 0.35)}`,
          }}
        />
      </Tooltip>
    );
  }

  if (classificacao === 'JA_LIQUIDADO') {
    const tooltipDuplicidade = baixaDuplicada
      ? `Duplicidade detectada na tabela filha: ${formatarMoeda(baixaDuplicada.valor)} em ${formatarDataBr(baixaDuplicada.dataPagamento)}${baixaDuplicada.numeroRelatorio ? ` (Rel. ${baixaDuplicada.numeroRelatorio})` : ''}.`
      : motivo || 'Baixa idêntica já registrada na tabela filha.';

    return (
      <Stack direction="row" spacing={0.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Tooltip title={duplicidadeFilha ? tooltipDuplicidade : motivo || 'Parcela já liquidada'} arrow>
          <Chip
            size="small"
            icon={
              duplicidadeFilha ? (
                <ContentCopyIcon sx={{ fontSize: '13px !important' }} />
              ) : (
                <LockIcon sx={{ fontSize: '13px !important' }} />
              )
            }
            label="JA_LIQUIDADO"
            sx={{
              borderRadius: '6px',
              height: 22,
              fontWeight: 800,
              fontSize: '0.67rem',
              letterSpacing: '0.02em',
              bgcolor: alpha(
                duplicidadeFilha ? theme.palette.warning.main : theme.palette.text.secondary,
                0.14
              ),
              color: duplicidadeFilha ? theme.palette.warning.dark : theme.palette.text.secondary,
              border: `1px solid ${alpha(
                duplicidadeFilha ? theme.palette.warning.main : theme.palette.text.secondary,
                0.35
              )}`,
            }}
          />
        </Tooltip>
        {duplicidadeFilha && (
          <Chip
            size="small"
            label="Duplicidade na tabela filha"
            sx={{
              borderRadius: '6px',
              height: 20,
              fontWeight: 700,
              fontSize: '0.62rem',
              bgcolor: alpha(theme.palette.warning.main, 0.16),
              color: theme.palette.warning.dark,
            }}
          />
        )}
      </Stack>
    );
  }

  if (classificacao === 'CONFLITO_PARCELA') {
    const listaParcelas = parcelasExistentes.length > 0 ? parcelasExistentes.join(', ') : '—';
    return (
      <Stack spacing={0.4} sx={{ alignItems: 'flex-start' }}>
        <Tooltip
          title={motivo || `Contrato encontrado, mas parcela ausente. Existentes: ${listaParcelas}`}
          arrow
        >
          <Chip
            size="small"
            icon={<ErrorOutlineIcon sx={{ fontSize: '14px !important' }} />}
            label="CONFLITO_PARCELA"
            sx={{
              borderRadius: '6px',
              height: 22,
              fontWeight: 800,
              fontSize: '0.67rem',
              letterSpacing: '0.02em',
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

  return (
    <Tooltip title={motivo || 'Nenhum registro pai compatível encontrado'} arrow>
      <Chip
        size="small"
        icon={<LinkOffIcon sx={{ fontSize: '13px !important' }} />}
        label="SEM_VINCULO"
        sx={{
          borderRadius: '6px',
          height: 22,
          fontWeight: 800,
          fontSize: '0.67rem',
          letterSpacing: '0.02em',
          bgcolor: alpha(theme.palette.error.main, 0.14),
          color: theme.palette.error.main,
          border: `1px solid ${alpha(theme.palette.error.main, 0.35)}`,
        }}
      />
    </Tooltip>
  );
};

export const PdfAcaoConfirmacaoLabel: React.FC<{
  acaoRecomendada: AcaoConciliacao;
  classificacao: ClassificacaoCruzamento;
  duplicidadeFilha?: boolean;
}> = ({ acaoRecomendada, classificacao, duplicidadeFilha }) => {
  const theme = useTheme();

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
        Ação: Quitar parcela
      </Typography>
    );
  }

  if (acaoRecomendada === 'CRIAR_BAIXA_PARCIAL' || classificacao === 'BAIXA_PARCIAL') {
    return (
      <Typography
        variant="caption"
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.4,
          fontWeight: 700,
          fontSize: '0.68rem',
          color: theme.palette.info.dark,
        }}
      >
        <CallSplitIcon sx={{ fontSize: 13 }} />
        Ação: Criar baixa parcial na tabela filha
      </Typography>
    );
  }

  if (classificacao === 'JA_LIQUIDADO') {
    return (
      <Typography variant="caption" sx={{ fontSize: '0.66rem', color: 'text.secondary', fontWeight: 600 }}>
        {duplicidadeFilha
          ? 'Nenhuma ação (duplicidade bloqueada)'
          : 'Nenhuma ação (parcela já quitada)'}
      </Typography>
    );
  }

  if (classificacao === 'CONFLITO_PARCELA') {
    return (
      <Typography variant="caption" sx={{ fontSize: '0.66rem', color: 'warning.dark', fontWeight: 600 }}>
        Selecione manualmente o registro pai
      </Typography>
    );
  }

  return (
    <Typography variant="caption" sx={{ fontSize: '0.66rem', color: 'error.main', fontWeight: 600 }}>
      Vincule a uma parcela para confirmar
    </Typography>
  );
};

export interface PdfPreviewFilhasCellProps {
  snapshot: SnapshotTabelaFilha | null;
  classificacao: ClassificacaoCruzamento;
  acaoRecomendada: AcaoConciliacao;
  parcelaLabel?: string;
  duplicidadeFilha?: boolean;
  baixaDuplicada?: BaixaParcialParcela | null;
  parcelasExistentes?: string[];
  valorPdf?: number;
}

export const PdfPreviewFilhasCell: React.FC<PdfPreviewFilhasCellProps> = ({
  snapshot,
  classificacao,
  acaoRecomendada,
  parcelaLabel,
  duplicidadeFilha = false,
  baixaDuplicada = null,
  parcelasExistentes = [],
  valorPdf,
}) => {
  const theme = useTheme();
  const [expandido, setExpandido] = useState(false);

  if (!snapshot) {
    return (
      <Box sx={{ minWidth: 185 }}>
        {classificacao === 'CONFLITO_PARCELA' && parcelasExistentes.length > 0 ? (
          <Typography variant="caption" sx={{ color: 'warning.dark', fontWeight: 600, display: 'block' }}>
            No banco: {parcelasExistentes.join(', ')}
          </Typography>
        ) : (
          <Typography variant="caption" color="text.disabled">
            Sem parcela pai vinculada
          </Typography>
        )}
      </Box>
    );
  }

  const percentualRealizado =
    snapshot.valorPai > 0
      ? Math.min(100, Math.round((snapshot.realizadoEfetivo / snapshot.valorPai) * 100))
      : snapshot.quitado
        ? 100
        : 0;

  const baixasParaExibir =
    snapshot.todasFilhas && snapshot.todasFilhas.length > 0
      ? snapshot.todasFilhas
      : snapshot.filhas;
  const temFilhas = baixasParaExibir.length > 0;

  return (
    <Box sx={{ minWidth: 225, maxWidth: 290 }}>
      {/* Resumo compacto financeiro: Previsto / Realizado (N) / Saldo Restante */}
      <Stack spacing={0.35}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.67rem' }}>
            Previsto{parcelaLabel ? ` (${parcelaLabel})` : ''}
          </Typography>
          <Typography
            variant="caption"
            sx={{ fontWeight: 700, fontSize: '0.72rem', fontVariantNumeric: 'tabular-nums' }}
          >
            {formatarMoeda(snapshot.valorPai)}
          </Typography>
        </Stack>

        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.67rem' }}>
            Realizado ({snapshot.qtdBaixasFilhas}{' '}
            {snapshot.qtdBaixasFilhas === 1 ? 'baixa filha' : 'baixas filhas'})
          </Typography>
          <Typography
            variant="caption"
            sx={{
              fontWeight: 700,
              fontSize: '0.72rem',
              fontVariantNumeric: 'tabular-nums',
              color: snapshot.realizadoEfetivo > 0 ? 'info.main' : 'text.secondary',
            }}
          >
            {formatarMoeda(snapshot.realizadoEfetivo)}
          </Typography>
        </Stack>

        <LinearProgress
          variant="determinate"
          value={percentualRealizado}
          color={snapshot.quitado ? 'success' : snapshot.realizadoEfetivo > 0 ? 'info' : 'primary'}
          sx={{
            height: 4,
            borderRadius: 2,
            bgcolor: alpha(theme.palette.text.secondary, 0.12),
          }}
        />

        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
          <Typography variant="caption" sx={{ fontSize: '0.68rem', fontWeight: 700, color: 'text.primary' }}>
            Saldo Restante
          </Typography>
          <Typography
            variant="caption"
            sx={{
              fontWeight: 800,
              fontSize: '0.74rem',
              fontVariantNumeric: 'tabular-nums',
              color: snapshot.quitado ? 'success.main' : 'warning.dark',
            }}
          >
            {formatarMoeda(snapshot.saldoRestante)}
          </Typography>
        </Stack>
      </Stack>

      {/* Indicação objetiva do impacto quando for baixa parcial */}
      {classificacao === 'BAIXA_PARCIAL' && typeof valorPdf === 'number' && valorPdf > 0 && (
        <Typography
          variant="caption"
          sx={{
            display: 'block',
            mt: 0.3,
            fontSize: '0.63rem',
            color: 'info.dark',
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          Após baixa: saldo {formatarMoeda(Math.max(0, snapshot.saldoRestante - valorPdf))}
        </Typography>
      )}

      {/* Botão expansível das baixas filhas */}
      {temFilhas ? (
        <Box sx={{ mt: 0.4 }}>
          <Box
            component="button"
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpandido((prev) => !prev);
            }}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.3,
              px: 0.7,
              py: 0.15,
              border: `1px solid ${alpha(
                duplicidadeFilha ? theme.palette.warning.main : theme.palette.info.main,
                0.35
              )}`,
              borderRadius: '6px',
              bgcolor: alpha(
                duplicidadeFilha ? theme.palette.warning.main : theme.palette.info.main,
                0.08
              ),
              color: duplicidadeFilha ? theme.palette.warning.dark : theme.palette.info.dark,
              fontSize: '0.64rem',
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: 'inherit',
              transition: 'background-color 0.15s ease',
              '&:hover': {
                bgcolor: alpha(
                  duplicidadeFilha ? theme.palette.warning.main : theme.palette.info.main,
                  0.16
                ),
              },
            }}
          >
            <ReceiptLongIcon sx={{ fontSize: 12 }} />
            {expandido ? 'Ocultar' : 'Ver'} {baixasParaExibir.length}{' '}
            {baixasParaExibir.length === 1 ? 'baixa' : 'baixas'}
            {expandido ? (
              <KeyboardArrowUpIcon sx={{ fontSize: 13 }} />
            ) : (
              <KeyboardArrowDownIcon sx={{ fontSize: 13 }} />
            )}
          </Box>

          <Collapse in={expandido} unmountOnExit>
            <Box
              sx={{
                mt: 0.6,
                p: 0.75,
                borderRadius: '6px',
                border: `1px solid ${theme.palette.divider}`,
                bgcolor: alpha(theme.palette.action.hover, 0.35),
              }}
            >
              <Stack divider={<Divider flexItem />} spacing={0.45}>
                {baixasParaExibir.map((baixa) => {
                  const ehDuplicada = Boolean(baixaDuplicada && baixaDuplicada.id === baixa.id);
                  const efetivada = isBaixaFilhaEfetivada(baixa);
                  const refLabel = [
                    baixa.numeroRelatorio ? `Rel. ${baixa.numeroRelatorio}` : '',
                    baixa.notaFiscal ? `NF ${baixa.notaFiscal}` : '',
                    baixa.origem === 'manual' ? 'Manual' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <Box
                      key={baixa.id}
                      sx={{
                        px: 0.4,
                        py: 0.25,
                        borderRadius: '4px',
                        bgcolor: ehDuplicada
                          ? alpha(theme.palette.warning.main, 0.16)
                          : 'transparent',
                        opacity: efetivada ? 1 : 0.6,
                      }}
                    >
                      <Stack
                        direction="row"
                        sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 0.75 }}
                      >
                        <Typography
                          variant="caption"
                          sx={{
                            fontSize: '0.64rem',
                            fontWeight: 700,
                            color: ehDuplicada ? 'warning.dark' : 'text.primary',
                          }}
                        >
                          {formatarDataBr(baixa.dataPagamento)}
                        </Typography>
                        <Typography
                          variant="caption"
                          sx={{
                            fontSize: '0.66rem',
                            fontWeight: 800,
                            fontVariantNumeric: 'tabular-nums',
                            textDecoration: efetivada ? 'none' : 'line-through',
                            color: ehDuplicada
                              ? 'warning.dark'
                              : efetivada
                                ? 'success.dark'
                                : 'text.secondary',
                          }}
                        >
                          {formatarMoeda(baixa.valor)}
                        </Typography>
                      </Stack>
                      <Stack
                        direction="row"
                        sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 0.5 }}
                      >
                        <Typography
                          variant="caption"
                          noWrap
                          sx={{ fontSize: '0.6rem', color: 'text.secondary' }}
                        >
                          {refLabel || 'Baixa filha'}
                        </Typography>
                        {ehDuplicada ? (
                          <Typography
                            variant="caption"
                            sx={{ fontSize: '0.58rem', fontWeight: 800, color: 'warning.dark' }}
                          >
                            DUPLICADA
                          </Typography>
                        ) : !efetivada ? (
                          <Typography
                            variant="caption"
                            sx={{ fontSize: '0.58rem', fontWeight: 700, color: 'text.disabled' }}
                          >
                            {baixa.status || 'Inativa'}
                          </Typography>
                        ) : null}
                      </Stack>
                    </Box>
                  );
                })}
              </Stack>
            </Box>
          </Collapse>
        </Box>
      ) : (
        <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 0.2, fontSize: '0.62rem' }}>
          Nenhuma baixa filha registrada
        </Typography>
      )}

      {/* Ação resumida quando for relevante em visualização compacta */}
      {acaoRecomendada !== 'NENHUMA' && (
        <Box sx={{ mt: 0.35 }}>
          <PdfAcaoConfirmacaoLabel
            acaoRecomendada={acaoRecomendada}
            classificacao={classificacao}
            duplicidadeFilha={duplicidadeFilha}
          />
        </Box>
      )}
    </Box>
  );
};
