import React, { useState } from 'react';
import { useTheme } from '@mui/material';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as ChartTooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { type LancamentoVenda } from '../types';
import { formatarMoeda, formatarMoedaEixo, formatarChaveMesExibicao, obterStatusEfetivo } from '../utils/formatters';

interface AnalyticsChartsProps {
  vendas: LancamentoVenda[];
  dataInicio: string;
  dataFim: string;
  podeVerFinanceiro?: boolean;
}

export const AnalyticsCharts: React.FC<AnalyticsChartsProps> = ({
  vendas,
  dataInicio,
  dataFim,
  podeVerFinanceiro = true,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const [modoGraficoPrincipal, setModoGraficoPrincipal] = useState<'vendas' | 'comissoes'>('vendas');
  const graficoAtivo = podeVerFinanceiro ? modoGraficoPrincipal : 'vendas';

  // Tratamento robusto para datas de entrada
  const dInicioValid = dataInicio && dataInicio.length >= 10 && !dataInicio.includes('d') ? dataInicio : '2026-01-01';
  const dFimValid = dataFim && dataFim.length >= 10 && !dataFim.includes('d') ? dataFim : '2026-12-31';

  const mesInicioChave = dInicioValid.substring(0, 7);
  const mesFimChave = dFimValid.substring(0, 7);

  // Gera dinamicamente a lista de chaves "YYYY-MM" no intervalo de data selecionado
  const obterMesesEvolucao = (): string[] => {
    const dataI = new Date(dInicioValid + 'T00:00:00');
    const dataF = new Date(dFimValid + 'T00:00:00');

    if (isNaN(dataI.getTime()) || isNaN(dataF.getTime()) || dataI > dataF) {
      return [
        '2026-01',
        '2026-02',
        '2026-03',
        '2026-04',
        '2026-05',
        '2026-06',
        '2026-07',
        '2026-08',
        '2026-09',
        '2026-10',
        '2026-11',
        '2026-12',
      ];
    }

    const meses: string[] = [];
    const dataAtual = new Date(dataI.getFullYear(), dataI.getMonth(), 15);
    const dataLimite = new Date(dataF.getFullYear(), dataF.getMonth(), 15);

    while (dataAtual <= dataLimite) {
      const ano = dataAtual.getFullYear();
      const mes = String(dataAtual.getMonth() + 1).padStart(2, '0');
      meses.push(`${ano}-${mes}`);
      dataAtual.setMonth(dataAtual.getMonth() + 1);
    }
    return meses.length > 0
      ? meses
      : [
          '2026-01',
          '2026-02',
          '2026-03',
          '2026-04',
          '2026-05',
          '2026-06',
          '2026-07',
          '2026-08',
          '2026-09',
          '2026-10',
          '2026-11',
          '2026-12',
        ];
  };

  const chavesMesesGrafico = obterMesesEvolucao();

  // 1. Preparar dados para o gráfico de evolução mensal
  const dadosMensais = chavesMesesGrafico.map((mesChave) => {
    let totalVendaMes = 0;
    let totalComissaoMes = 0;
    let comissaoPagaMes = 0;
    let comissaoVencidaMes = 0;

    vendas.forEach((v) => {
      // Ignora cotas canceladas ou que não possuem parcelas ativas
      const cotaCancelada =
        v.statusCliente?.toLowerCase() === 'cancelado' ||
        (v.projecaoMensal &&
          Object.values(v.projecaoMensal).length > 0 &&
          !Object.values(v.projecaoMensal).some(
            (p) =>
              p.status?.toLowerCase() !== 'cancelada' &&
              p.status?.toLowerCase() !== 'estornada' &&
              (p.valorVenda || 0) > 0
          ));

      if (cotaCancelada) {
        return;
      }

      // Receita de comissão da parcela correspondente a mesChave (ignora parcelas canceladas)
      if (v.projecaoMensal) {
        const celula = v.projecaoMensal[mesChave];
        if (celula) {
          const statusEfetivo = obterStatusEfetivo(celula.status, celula.dataVencimento || `${mesChave}-15`);

          if (statusEfetivo?.toLowerCase() !== 'cancelada' && statusEfetivo?.toLowerCase() !== 'estornada') {
            const comissao = Number(celula.comissaoGerada || 0);
            totalComissaoMes += comissao;

            if (statusEfetivo?.toLowerCase() === 'paga') {
              comissaoPagaMes += comissao;
            } else if (statusEfetivo?.toLowerCase() === 'vencida') {
              comissaoVencidaMes += comissao;
            }
          }
        }
      }

      // Volume de vendas (VGV) no mês da contratação/venda
      const mesVenda = v.dataVenda ? v.dataVenda.substring(0, 7) : v.mesInicio || '';
      if (mesVenda === mesChave) {
        totalVendaMes += Number(v.valorVenda || 0);
      }
    });

    return {
      name: formatarChaveMesExibicao(mesChave),
      Vendas: totalVendaMes,
      'Comissões (Total)': totalComissaoMes,
      'Comissões (Pagas)': comissaoPagaMes,
      'Comissões (Vencidas)': comissaoVencidaMes,
    };
  });

  // 2. Preparar dados para o gráfico de distribuição por segmento no período filtrado
  const segmentosMap: Record<string, number> = {
    Imóveis: 0,
    'Autos Leves': 0,
    Pesados: 0,
  };

  vendas.forEach((v) => {
    const cotaCancelada =
      v.statusCliente?.toLowerCase() === 'cancelado' ||
      (v.projecaoMensal &&
        Object.values(v.projecaoMensal).length > 0 &&
        !Object.values(v.projecaoMensal).some(
          (p) =>
            p.status?.toLowerCase() !== 'cancelada' &&
            p.status?.toLowerCase() !== 'estornada' &&
            (p.valorVenda || 0) > 0
        ));

    if (!cotaCancelada) {
      const mesVenda = v.dataVenda ? v.dataVenda.substring(0, 7) : v.mesInicio || '';
      if (!mesInicioChave || !mesFimChave || (mesVenda >= mesInicioChave && mesVenda <= mesFimChave)) {
        const seg = v.segmento || 'Imóveis';
        segmentosMap[seg] = (segmentosMap[seg] || 0) + Number(v.valorVenda || 0);
      }
    }
  });

  const dadosSegmento = Object.keys(segmentosMap)
    .map((key) => ({
      name: key,
      value: segmentosMap[key],
    }))
    .filter((d) => d.value > 0);

  const totalVendasGlobal = dadosSegmento.reduce((acc, d) => acc + d.value, 0);

  // Paleta de cores para os segmentos
  const CORES_SEGMENTOS = [
    theme.palette.primary.main, // Imóveis
    theme.palette.success.main, // Autos Leves
    theme.palette.warning.main, // Pesados
  ];

  const tooltipStyle = {
    backgroundColor: theme.palette.background.paper,
    borderColor: theme.palette.divider,
    borderRadius: 8,
    color: theme.palette.text.primary,
    boxShadow: isDark ? '0 8px 24px rgba(0,0,0,0.45)' : '0 8px 24px rgba(15,23,42,0.08)',
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Card Esquerdo: Evolução Mensal com Seletor Segmentado shadcn */}
      <Card className="tw-surface-card flex h-full flex-col gap-5 rounded-lg p-5 shadow-none lg:col-span-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-[Outfit,sans-serif] text-base font-bold tracking-tight text-foreground">
              {graficoAtivo === 'vendas'
                ? 'Evolução Mensal: Volume de Vendas'
                : 'Evolução Mensal: Receita de Comissões'}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {graficoAtivo === 'vendas'
                ? 'Crédito contratado por mês no período selecionado'
                : 'Comparativo entre comissões previstas, pagas e vencidas'}
            </p>
          </div>

          {podeVerFinanceiro && (
            <div
              role="tablist"
              aria-label="Tipo de evolução mensal"
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-muted p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={graficoAtivo === 'vendas'}
                onClick={() => setModoGraficoPrincipal('vendas')}
                className={cn(
                  'rounded-sm px-3 py-1.5 text-xs transition-all',
                  graficoAtivo === 'vendas'
                    ? 'bg-background font-semibold text-foreground shadow-xs'
                    : 'font-medium text-muted-foreground hover:text-foreground'
                )}
              >
                Volume de Vendas
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={graficoAtivo === 'comissoes'}
                onClick={() => setModoGraficoPrincipal('comissoes')}
                className={cn(
                  'rounded-sm px-3 py-1.5 text-xs transition-all',
                  graficoAtivo === 'comissoes'
                    ? 'bg-background font-semibold text-foreground shadow-xs'
                    : 'font-medium text-muted-foreground hover:text-foreground'
                )}
              >
                Receita de Comissões
              </button>
            </div>
          )}
        </div>

        <div className="h-[340px] w-full">
          {vendas.length === 0 ? (
            <div className="flex h-full items-center justify-center">
              <span className="text-sm text-muted-foreground">Sem dados suficientes para gerar gráficos</span>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={dadosMensais} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke={theme.palette.text.secondary}
                  fontSize={12}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  stroke={theme.palette.text.secondary}
                  fontSize={11}
                  tickFormatter={formatarMoedaEixo}
                  axisLine={false}
                  tickLine={false}
                />
                <ChartTooltip
                  formatter={(value: any, name: any) => [formatarMoeda(value), name]}
                  contentStyle={tooltipStyle}
                  itemStyle={{ color: theme.palette.text.primary }}
                  labelStyle={{ color: theme.palette.text.secondary, fontWeight: 600 }}
                />
                <Legend verticalAlign="top" height={36} iconType="circle" />
                {graficoAtivo === 'vendas' ? (
                  <Bar
                    yAxisId="left"
                    dataKey="Vendas"
                    name="Volume de Vendas"
                    fill={theme.palette.primary.main}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                ) : (
                  <>
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="Comissões (Total)"
                      name="Comissões (Total)"
                      stroke={theme.palette.info.main}
                      strokeWidth={2.5}
                      dot={{ r: 3.5 }}
                      activeDot={{ r: 5.5 }}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="Comissões (Pagas)"
                      name="Comissões (Pagas)"
                      stroke={theme.palette.success.main}
                      strokeWidth={2.5}
                      dot={{ r: 3.5 }}
                      activeDot={{ r: 5.5 }}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="Comissões (Vencidas)"
                      name="Comissões (Vencidas)"
                      stroke={theme.palette.error.main}
                      strokeWidth={2.5}
                      dot={{ r: 3.5 }}
                      activeDot={{ r: 5.5 }}
                    />
                  </>
                )}
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      {/* Card Direito: Vendas por Segmento (Bento compacto) */}
      <Card className="tw-surface-card flex h-full flex-col gap-4 rounded-lg p-5 shadow-none lg:col-span-4">
        <div>
          <h3 className="font-[Outfit,sans-serif] text-base font-bold tracking-tight text-foreground">
            Vendas por Segmento
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">Distribuição do volume por categoria</p>
        </div>

        <div className="relative flex h-[210px] w-full items-center justify-center">
          {dadosSegmento.length === 0 ? (
            <span className="text-sm text-muted-foreground">Sem dados cadastrados</span>
          ) : (
            <>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={dadosSegmento}
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={82}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {dadosSegmento.map((_entry, index) => (
                      <Cell key={`cell-${index}`} fill={CORES_SEGMENTOS[index % CORES_SEGMENTOS.length]} />
                    ))}
                  </Pie>
                  <ChartTooltip
                    formatter={(value: any) => formatarMoeda(value)}
                    contentStyle={tooltipStyle}
                    itemStyle={{ color: theme.palette.text.primary }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Total
                </span>
                <span className="font-[Outfit,sans-serif] text-base font-bold text-foreground tabular-nums">
                  {formatarMoedaEixo(totalVendasGlobal)}
                </span>
              </div>
            </>
          )}
        </div>

        {dadosSegmento.length > 0 && (
          <div className="mt-auto flex flex-col gap-3">
            {dadosSegmento.map((item, index) => {
              const pct = totalVendasGlobal > 0 ? (item.value / totalVendasGlobal) * 100 : 0;
              const cor = CORES_SEGMENTOS[index % CORES_SEGMENTOS.length];
              return (
                <div key={item.name}>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="size-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: cor }}
                      />
                      <span className="text-xs font-semibold text-foreground">{item.name}</span>
                    </div>
                    <div className="flex items-baseline gap-1.5 tabular-nums">
                      <span className="text-xs font-bold text-foreground">{formatarMoeda(item.value)}</span>
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        {pct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-sm bg-muted">
                    <div
                      className="h-full rounded-sm transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: cor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
