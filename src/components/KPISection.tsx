import React from 'react';
import {
  TrendingUp,
  Users,
  XCircle,
  Zap,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import type { LancamentoVenda } from '../types';
import { formatarMoeda, obterStatusEfetivo } from '../utils/formatters';

interface KPISectionProps {
  vendas: LancamentoVenda[];
  dataInicio: string;
  dataFim: string;
  podeVerFinanceiro?: boolean;
  onVerRecebimentos?: () => void;
  onVerClientes?: () => void;
}

export const KPISection: React.FC<KPISectionProps> = ({
  vendas,
  dataInicio,
  dataFim,
  podeVerFinanceiro = true,
  onVerRecebimentos,
  onVerClientes,
}) => {
  // Chaves de início e fim no formato YYYY-MM
  const mesInicioChave = dataInicio.substring(0, 7);
  const mesFimChave = dataFim.substring(0, 7);

  // Cálculos estritamente baseados no período de data estipulado no filtro
  let volumeTotalVendas = 0;
  let volumeNovasVendas = 0;
  let receitaTotalComissoes = 0;
  let comissoesRecebidasNoPeriodo = 0;
  let qtdRecebidas = 0;
  let comissaoNovasVendas = 0;
  let qtdNovasVendas = 0;
  let comissaoRecorrencia = 0;
  let qtdRecorrencia = 0;
  let comissaoAReceberPagas = 0;
  let qtdAReceberPagas = 0;
  let comissaoVencidas = 0;
  let qtdVencidas = 0;
  const clientesAtivosSet = new Set<string>();
  const clientesCanceladosSet = new Set<string>();
  let valorTotalCancelado = 0;
  let qtdCancelados = 0;

  vendas.forEach((v) => {
    const dataDaVenda = v.dataVenda || (v.mesInicio ? `${v.mesInicio}-01` : '');
    const vendaNoPeriodo = dataDaVenda && dataDaVenda >= dataInicio && dataDaVenda <= dataFim;

    if (v.statusCliente === 'Cancelado') {
      if (vendaNoPeriodo) {
        clientesCanceladosSet.add(v.cliente);
        valorTotalCancelado += v.valorVenda;
        qtdCancelados += 1;
      }
      return;
    }

    const todasParcelasVenda = Object.keys(v.projecaoMensal)
      .filter((m) => {
        const c = v.projecaoMensal[m];
        return c && c.valorVenda > 0;
      })
      .sort();

    // Acumulador de Fluxo de Caixa para parcelas com vencimento dentro do período selecionado
    Object.keys(v.projecaoMensal).forEach((mes) => {
      if (mes >= mesInicioChave && mes <= mesFimChave) {
        const celula = v.projecaoMensal[mes];
        if (celula) {
          const statusEfetivo = obterStatusEfetivo(celula.status, celula.dataVencimento || `${mes}-15`);
          const isRecebida = celula.recebida || (celula.status as string) === 'Recebida';

          if (statusEfetivo !== 'Cancelada' && statusEfetivo !== 'Estornada' && celula.valorVenda > 0) {
            const comissao = celula.comissaoGerada || 0;
            receitaTotalComissoes += comissao;
            volumeTotalVendas += celula.valorVenda;
            clientesAtivosSet.add(v.clienteId || v.cliente);

            const parcelaIdx = todasParcelasVenda.indexOf(mes) + 1;
            if (parcelaIdx === 1) {
              comissaoNovasVendas += comissao;
              qtdNovasVendas += 1;
              volumeNovasVendas += celula.valorVenda || v.valorVenda;
            } else {
              comissaoRecorrencia += comissao;
              qtdRecorrencia += 1;
            }

            if (isRecebida) {
              comissoesRecebidasNoPeriodo += comissao;
              qtdRecebidas += 1;
            } else if (statusEfetivo === 'Paga') {
              // A Receber: Considera apenas parcelas PAGAS pelo cliente aguardando repasse
              comissaoAReceberPagas += comissao;
              qtdAReceberPagas += 1;
            } else if (statusEfetivo === 'Vencida') {
              // Parcelas Vencidas
              comissaoVencidas += comissao;
              qtdVencidas += 1;
            }
          } else if (['Cancelada', 'Estornada'].includes(statusEfetivo)) {
            clientesCanceladosSet.add(v.cliente);
            valorTotalCancelado += celula.valorParcela || v.valorParcela || 0;
            qtdCancelados += 1;
          }
        }
      }
    });
  });

  const totalClientesAtivos = clientesAtivosSet.size;
  const taxaRecebimento =
    receitaTotalComissoes > 0
      ? Math.min(100, Math.round((comissoesRecebidasNoPeriodo / receitaTotalComissoes) * 100))
      : 0;
  const taxaAReceber =
    receitaTotalComissoes > 0
      ? Math.min(100 - taxaRecebimento, Math.round((comissaoAReceberPagas / receitaTotalComissoes) * 100))
      : 0;

  if (!podeVerFinanceiro) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <Card className="tw-hero-card md:col-span-6 gap-4 rounded-lg p-5 shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Volume Geral de Vendas
            </span>
            <span className="flex size-8 items-center justify-center rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <TrendingUp className="size-4" />
            </span>
          </div>
          <div>
            <div className="font-[Outfit,sans-serif] text-2xl font-bold tracking-tight text-foreground tabular-nums sm:text-[1.75rem]">
              {formatarMoeda(volumeTotalVendas)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Total de crédito ativo no período</p>
          </div>
          <div className="mt-auto pt-1">
            <Separator className="mb-3" />
            <p className="text-xs text-muted-foreground tabular-nums">
              VGV novas vendas: <strong className="font-semibold text-foreground">{formatarMoeda(volumeNovasVendas)}</strong> ({qtdNovasVendas})
            </p>
          </div>
        </Card>

        <Card
          onClick={onVerClientes}
          role={onVerClientes ? 'button' : undefined}
          tabIndex={onVerClientes ? 0 : undefined}
          onKeyDown={(e) => {
            if (onVerClientes && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onVerClientes();
            }
          }}
          className={cn(
            'tw-surface-card md:col-span-3 gap-4 rounded-lg p-5 shadow-none',
            onVerClientes && 'cursor-pointer hover:bg-muted/40'
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Clientes Ativos
            </span>
            <span className="flex size-8 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Users className="size-4" />
            </span>
          </div>
          <div>
            <div className="font-[Outfit,sans-serif] text-2xl font-bold tracking-tight text-foreground tabular-nums">
              {totalClientesAtivos} cliente(s)
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Clientes com parcelas ativas no período</p>
          </div>
          {onVerClientes && (
            <div className="mt-auto flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
              <span>Ver carteira</span>
              <ArrowRight className="size-3.5" />
            </div>
          )}
        </Card>

        <Card className="tw-surface-card md:col-span-3 gap-4 rounded-lg p-5 shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Cancelados no Período
            </span>
            <span className="flex size-8 items-center justify-center rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <XCircle className="size-4" />
            </span>
          </div>
          <div>
            <div className="font-[Outfit,sans-serif] text-2xl font-bold tracking-tight text-foreground tabular-nums">
              {qtdCancelados} ({formatarMoeda(valorTotalCancelado)})
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Contratos ou parcelas canceladas no período</p>
          </div>
        </Card>
      </div>
    );
  }

  const indicadoresSecundarios = [
    {
      title: 'Vendas do Mês (1ª Parc.)',
      value: formatarMoeda(comissaoNovasVendas),
      description: `${qtdNovasVendas} nova(s) venda(s)`,
      icon: <Zap className="size-4" />,
      iconClass: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
    },
    {
      title: 'Recorrência Prevista',
      value: formatarMoeda(comissaoRecorrencia),
      description: `${qtdRecorrencia} parcela(s) na carteira`,
      icon: <RefreshCw className="size-4" />,
      iconClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    },
    {
      title: 'Cancelados no Período',
      value: `${qtdCancelados} (${formatarMoeda(valorTotalCancelado)})`,
      description: 'Contratos ou parcelas canceladas',
      icon: <XCircle className="size-4" />,
      iconClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    },
    {
      title: 'Clientes Ativos',
      value: `${totalClientesAtivos} cliente(s)`,
      description: 'Com parcelas ativas no período',
      icon: <Users className="size-4" />,
      iconClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      onClick: onVerClientes,
      actionLabel: onVerClientes ? 'Ver carteira' : undefined,
    },
  ];

  const temVencidas = qtdVencidas > 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Faixa 1: 3 Cards Hero */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12">
        {/* Card Hero 1: Volume Geral de Vendas */}
        <Card className="tw-hero-card gap-4 rounded-lg p-5 shadow-none lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Volume Geral de Vendas
            </span>
            <span className="flex size-8 items-center justify-center rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <TrendingUp className="size-4" />
            </span>
          </div>

          <div>
            <div className="font-[Outfit,sans-serif] text-2xl font-bold tracking-tight text-foreground tabular-nums sm:text-[1.75rem]">
              {formatarMoeda(volumeTotalVendas)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Total de crédito ativo no período</p>
          </div>

          <div className="mt-auto pt-1">
            <Separator className="mb-3" />
            <p className="text-xs text-muted-foreground tabular-nums">
              VGV novas vendas:{' '}
              <strong className="font-semibold text-foreground">{formatarMoeda(volumeNovasVendas)}</strong> ({qtdNovasVendas})
            </p>
          </div>
        </Card>

        {/* Card Hero 2: Comissões Recebido vs Previsto */}
        <Card className="tw-hero-card gap-4 rounded-lg p-5 shadow-none lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Recebido no Período
            </span>
            <Badge
              variant="secondary"
              className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400"
            >
              {taxaRecebimento}% liquidado
            </Badge>
          </div>

          <div>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-[Outfit,sans-serif] text-2xl font-bold tracking-tight text-foreground tabular-nums sm:text-[1.75rem]">
                {formatarMoeda(comissoesRecebidasNoPeriodo)}
              </span>
              <span className="text-sm font-medium text-muted-foreground tabular-nums">
                / {formatarMoeda(receitaTotalComissoes)} previsto
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{qtdRecebidas} parcela(s) liquidada(s) pela ADM</p>
          </div>

          <div className="mt-auto pt-1">
            <div className="mb-2.5 flex h-1.5 w-full overflow-hidden rounded-sm bg-muted">
              <div
                className="bg-emerald-500 transition-all duration-300"
                style={{ width: `${taxaRecebimento}%` }}
              />
              <div
                className="bg-amber-500 transition-all duration-300"
                style={{ width: `${taxaAReceber}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground tabular-nums">
              <span>
                A Receber (Pagas):{' '}
                <strong className="font-semibold text-amber-600 dark:text-amber-400">
                  {formatarMoeda(comissaoAReceberPagas)}
                </strong>
              </span>
              <span>{qtdAReceberPagas} aguardando repasse</span>
            </div>
          </div>
        </Card>

        {/* Card Hero 3: Alerta Acionável Parcelas Vencidas */}
        <Card
          className={cn(
            'tw-hero-card gap-4 rounded-lg p-5 shadow-none md:col-span-2 lg:col-span-3',
            temVencidas && 'border-rose-500/40 bg-rose-500/[0.04] dark:border-rose-500/35 dark:bg-rose-500/[0.08]'
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                'text-[11px] font-semibold tracking-wider uppercase',
                temVencidas ? 'text-rose-600 dark:text-rose-400' : 'text-muted-foreground'
              )}
            >
              Parcelas Vencidas
            </span>
            <span
              className={cn(
                'flex size-8 items-center justify-center rounded-md',
                temVencidas
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              )}
            >
              {temVencidas ? <AlertTriangle className="size-4" /> : <CheckCircle2 className="size-4" />}
            </span>
          </div>

          <div>
            <div
              className={cn(
                'font-[Outfit,sans-serif] text-2xl font-bold tracking-tight tabular-nums sm:text-[1.75rem]',
                temVencidas ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
              )}
            >
              {formatarMoeda(comissaoVencidas)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {temVencidas
                ? `${qtdVencidas} parcela(s) em atraso no período`
                : 'Nenhuma parcela vencida no período'}
            </p>
          </div>

          {onVerRecebimentos && (
            <div className="mt-auto pt-1">
              <Button
                type="button"
                size="sm"
                variant={temVencidas ? 'destructive' : 'outline'}
                onClick={onVerRecebimentos}
                className="h-8 rounded-md px-3 text-xs font-semibold"
              >
                <span>Ver cobranças</span>
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* Faixa 2: Strip Compacto de 4 Indicadores Secundários */}
      <Card className="tw-surface-card gap-0 overflow-hidden rounded-lg p-0 shadow-none">
        <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0">
          {indicadoresSecundarios.map((item) => {
            const clicavel = Boolean(item.onClick);
            return (
              <div
                key={item.title}
                onClick={item.onClick}
                role={clicavel ? 'button' : undefined}
                tabIndex={clicavel ? 0 : undefined}
                onKeyDown={(e) => {
                  if (item.onClick && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    item.onClick();
                  }
                }}
                className={cn(
                  'flex flex-col justify-between gap-2 p-4 transition-colors duration-150',
                  clicavel && 'cursor-pointer hover:bg-muted/50'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    {item.title}
                  </span>
                  <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-md', item.iconClass)}>
                    {item.icon}
                  </span>
                </div>

                <div className="font-[Outfit,sans-serif] text-lg font-bold tracking-tight text-foreground tabular-nums">
                  {item.value}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">{item.description}</span>
                  {item.actionLabel && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                      {item.actionLabel}
                      <ArrowRight className="size-3" />
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
};
