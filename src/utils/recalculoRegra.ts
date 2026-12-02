import type {
  Empresa,
  LancamentoVenda,
  MesProjecao,
  RegraFilha,
  RegraMaster,
  TipoTabela,
} from '../types';

export type EscopoRecalculo = 'parcela' | 'adiante' | 'cota';

export interface RegraEfetiva {
  tipoTabela: TipoTabela;
  percentualComissao: number;
  percentualAdesao?: number;
  percentualMensal?: number;
  percentuaisParcelas?: number[];
  origem: 'master' | 'filha' | 'espelho';
}

export interface InfoRecalculoParcela {
  precisaRecalcular: boolean;
  comissaoAtual: number;
  comissaoEsperada: number;
  diferenca: number;
  regraEfetiva: RegraEfetiva | null;
}

export interface ResumoEscopoRecalculo {
  escopo: EscopoRecalculo;
  qtdParcelasNoEscopo: number;
  qtdParcelasComMudanca: number;
  qtdJaRecebidas: number;
  totalAtual: number;
  totalNovo: number;
  diferencaTotal: number;
  faixaParcelas: string;
}

const expandirGradePercentuais = (
  qtdParcelas: number,
  tipoTabela: TipoTabela,
  percentualComissao: number,
  percentualAdesao?: number,
  percentualMensal?: number,
  percentuaisParcelas?: number[]
): number[] => {
  if (Array.isArray(percentuaisParcelas) && percentuaisParcelas.length > 0) {
    return Array.from({ length: qtdParcelas }, (_, i) => Number(percentuaisParcelas[i] ?? 0));
  }
  if (tipoTabela === 'Adesão') {
    const pAdesao = percentualAdesao ?? 0;
    const pMensal = percentualMensal ?? 0;
    const restantes = Math.max(1, qtdParcelas - 1);
    const vMensal = pMensal / restantes;
    return Array.from({ length: qtdParcelas }, (_, i) => (i === 0 ? pAdesao : vMensal));
  }
  const linear = qtdParcelas > 0 ? percentualComissao / qtdParcelas : 0;
  return Array.from({ length: qtdParcelas }, () => linear);
};

const encontrarRegraMasterParaVenda = (
  venda: LancamentoVenda,
  regras: RegraMaster[],
  empresaAlvoId?: string
): RegraMaster | undefined => {
  const candidatas = regras.filter(
    (r) =>
      r.segmento === venda.segmento &&
      r.tabela === venda.tabela &&
      r.qtdParcelas === venda.qtdParcelas
  );

  if (candidatas.length === 0) return undefined;

  const pontuar = (r: RegraMaster): number => {
    let score = 0;
    // Match por administradora
    if (venda.administradoraId && r.administradoraId === venda.administradoraId) {
      score += 4;
    } else if (
      venda.administradoraNome &&
      r.administradoraNome &&
      r.administradoraNome.toLowerCase() === venda.administradoraNome.toLowerCase()
    ) {
      score += 3;
    } else if (!r.administradoraId) {
      score += 1;
    }

    // Match por empresa
    if (empresaAlvoId && r.empresaId === empresaAlvoId) {
      score += 2;
    } else if (!r.empresaId) {
      score += 1;
    }
    return score;
  };

  return [...candidatas].sort((a, b) => pontuar(b) - pontuar(a))[0];
};

/**
 * Encontra a regra vigente na tabela base (Principal, Filha ou Diferencial de Espelho)
 * correspondente à venda informada.
 */
export const encontrarRegraVigenteVenda = (
  venda: LancamentoVenda,
  regras: RegraMaster[],
  regrasFilha: RegraFilha[] = [],
  empresas: Empresa[] = []
): RegraEfetiva | null => {
  if (!regras || regras.length === 0) return null;

  // Caso 1: Venda Espelho (diferencial da empresa mãe sobre uma venda da filha)
  if (venda.isVendaEspelho && venda.empresaFilhaOrigemId) {
    const empresaFilha = empresas.find((e) => e.id === venda.empresaFilhaOrigemId);
    const maeId = empresaFilha?.empresaMaeId || venda.empresaId;
    const regraMae = encontrarRegraMasterParaVenda(venda, regras, maeId);
    if (!regraMae) return null;

    const regraFilha = regrasFilha.find(
      (rf) => rf.empresaFilhaId === venda.empresaFilhaOrigemId && rf.regraMasterId === regraMae.id
    );
    if (!regraFilha) return null;

    const qtd = venda.qtdParcelas;
    const gradeMae = expandirGradePercentuais(
      qtd,
      regraMae.tipoTabela || 'Linear',
      regraMae.percentualComissao,
      regraMae.percentualAdesao,
      regraMae.percentualMensal,
      regraMae.percentuaisParcelas
    );
    const gradeFilha = expandirGradePercentuais(
      qtd,
      regraFilha.tipoTabela || regraMae.tipoTabela || 'Linear',
      regraFilha.percentualComissao,
      regraFilha.percentualAdesao,
      regraFilha.percentualMensal,
      regraFilha.percentuaisParcelas
    );
    const gradeDif = gradeMae.map((v, i) => Number(Math.max(0, v - (gradeFilha[i] ?? 0)).toFixed(4)));
    const percTotalDif = Number(gradeDif.reduce((a, b) => a + b, 0).toFixed(4));

    return {
      tipoTabela: regraMae.tipoTabela || 'Linear',
      percentualComissao: percTotalDif,
      percentualAdesao: gradeDif[0] ?? 0,
      percentualMensal: Number(gradeDif.slice(1).reduce((a, b) => a + b, 0).toFixed(4)),
      percentuaisParcelas: gradeDif,
      origem: 'espelho',
    };
  }

  // Caso 2: Venda de Empresa Filha (usa RegraFilha vinculada à RegraMaster da mãe)
  const empresaVenda = empresas.find((e) => e.id === venda.empresaId);
  if (empresaVenda?.empresaMaeId) {
    const regraMae = encontrarRegraMasterParaVenda(venda, regras, empresaVenda.empresaMaeId);
    if (regraMae) {
      const regraFilha = regrasFilha.find(
        (rf) => rf.empresaFilhaId === venda.empresaId && rf.regraMasterId === regraMae.id
      );
      if (regraFilha) {
        return {
          tipoTabela: regraFilha.tipoTabela || regraMae.tipoTabela || 'Linear',
          percentualComissao: regraFilha.percentualComissao,
          percentualAdesao: regraFilha.percentualAdesao,
          percentualMensal: regraFilha.percentualMensal,
          percentuaisParcelas: regraFilha.percentuaisParcelas,
          origem: 'filha',
        };
      }
      // Fallback para regra da mãe caso a filha ainda não tenha tabela customizada
      return {
        tipoTabela: regraMae.tipoTabela || 'Linear',
        percentualComissao: regraMae.percentualComissao,
        percentualAdesao: regraMae.percentualAdesao,
        percentualMensal: regraMae.percentualMensal,
        percentuaisParcelas: regraMae.percentuaisParcelas,
        origem: 'master',
      };
    }
    return null;
  }

  // Caso 3: Venda de Empresa Principal / Mãe
  const regraMaster = encontrarRegraMasterParaVenda(venda, regras, venda.empresaId);
  if (!regraMaster) return null;

  return {
    tipoTabela: regraMaster.tipoTabela || 'Linear',
    percentualComissao: regraMaster.percentualComissao,
    percentualAdesao: regraMaster.percentualAdesao,
    percentualMensal: regraMaster.percentualMensal,
    percentuaisParcelas: regraMaster.percentuaisParcelas,
    origem: 'master',
  };
};

export const calcularComissaoParcelaPelaRegra = (
  regra: RegraEfetiva,
  qtdParcelas: number,
  valorVenda: number,
  indiceParcelaZeroBased: number,
  valorParcelaCelula?: number,
  valorParcelaOriginal?: number
): number => {
  if (!valorVenda || valorVenda <= 0 || indiceParcelaZeroBased < 0) return 0;

  const temGrade = Array.isArray(regra.percentuaisParcelas) && regra.percentuaisParcelas.length > 0;
  let comissao = 0;

  if (temGrade) {
    const perc =
      regra.percentuaisParcelas![indiceParcelaZeroBased] !== undefined
        ? regra.percentuaisParcelas![indiceParcelaZeroBased]
        : 0;
    comissao = valorVenda * (perc / 100);
  } else if (regra.tipoTabela === 'Adesão') {
    if (indiceParcelaZeroBased === 0) {
      let proporcao = 1;
      if (valorParcelaOriginal && valorParcelaOriginal > 0 && valorParcelaCelula !== undefined) {
        proporcao = valorParcelaCelula / valorParcelaOriginal;
      }
      comissao = valorVenda * ((regra.percentualAdesao ?? 0) / 100) * proporcao;
    } else {
      const restantes = Math.max(1, qtdParcelas - 1);
      comissao = valorVenda * (((regra.percentualMensal ?? 0) / restantes) / 100);
    }
  } else {
    const percMensalLinear = qtdParcelas > 0 ? regra.percentualComissao / qtdParcelas : 0;
    comissao = valorVenda * (percMensalLinear / 100);
  }

  return Number(comissao.toFixed(2));
};

export const obterMesesAtivosOrdenados = (venda: LancamentoVenda): string[] => {
  return Object.keys(venda.projecaoMensal || {})
    .filter((m) => (venda.projecaoMensal[m]?.valorVenda || 0) > 0)
    .sort();
};

/**
 * Verifica se uma parcela específica diverge do valor calculado pela tabela base vigente.
 */
export const analisarRecalculoParcela = (
  venda: LancamentoVenda,
  mesChave: string,
  regras: RegraMaster[],
  regrasFilha: RegraFilha[] = [],
  empresas: Empresa[] = []
): InfoRecalculoParcela => {
  const celula = venda.projecaoMensal?.[mesChave];
  if (!celula || (celula.valorVenda || 0) <= 0 || ['Cancelada', 'Estornada'].includes(celula.status)) {
    return {
      precisaRecalcular: false,
      comissaoAtual: Number(celula?.comissaoGerada || 0),
      comissaoEsperada: Number(celula?.comissaoGerada || 0),
      diferenca: 0,
      regraEfetiva: null,
    };
  }

  const regraEfetiva = encontrarRegraVigenteVenda(venda, regras, regrasFilha, empresas);
  if (!regraEfetiva) {
    return {
      precisaRecalcular: false,
      comissaoAtual: Number(celula.comissaoGerada || 0),
      comissaoEsperada: Number(celula.comissaoGerada || 0),
      diferenca: 0,
      regraEfetiva: null,
    };
  }

  const mesesAtivos = obterMesesAtivosOrdenados(venda);
  const indice = mesesAtivos.indexOf(mesChave);
  if (indice < 0) {
    return {
      precisaRecalcular: false,
      comissaoAtual: Number(celula.comissaoGerada || 0),
      comissaoEsperada: Number(celula.comissaoGerada || 0),
      diferenca: 0,
      regraEfetiva,
    };
  }

  const comissaoAtual = Number((celula.comissaoGerada || 0).toFixed(2));
  const comissaoEsperada = calcularComissaoParcelaPelaRegra(
    regraEfetiva,
    venda.qtdParcelas,
    celula.valorVenda,
    indice,
    celula.valorParcela,
    venda.valorParcela
  );
  const diferenca = Number((comissaoEsperada - comissaoAtual).toFixed(2));

  return {
    precisaRecalcular: Math.abs(diferenca) >= 0.01,
    comissaoAtual,
    comissaoEsperada,
    diferenca,
    regraEfetiva,
  };
};

/**
 * Simula os 3 escopos de recálculo ('parcela', 'adiante', 'cota') para exibir prévia no modal.
 */
export const simularEscoposRecalculo = (
  venda: LancamentoVenda,
  mesChave: string,
  regras: RegraMaster[],
  regrasFilha: RegraFilha[] = [],
  empresas: Empresa[] = []
): Record<EscopoRecalculo, ResumoEscopoRecalculo> | null => {
  const regraEfetiva = encontrarRegraVigenteVenda(venda, regras, regrasFilha, empresas);
  if (!regraEfetiva) return null;

  const mesesAtivos = obterMesesAtivosOrdenados(venda);
  const indiceAlvo = mesesAtivos.indexOf(mesChave);
  if (indiceAlvo < 0) return null;

  const calcularResumo = (escopo: EscopoRecalculo): ResumoEscopoRecalculo => {
    const indicesSelecionados: number[] = [];
    mesesAtivos.forEach((m, idx) => {
      const cel = venda.projecaoMensal[m];
      if (!cel || ['Cancelada', 'Estornada'].includes(cel.status)) return;
      if (escopo === 'parcela' && idx === indiceAlvo) indicesSelecionados.push(idx);
      else if (escopo === 'adiante' && idx >= indiceAlvo) indicesSelecionados.push(idx);
      else if (escopo === 'cota') indicesSelecionados.push(idx);
    });

    let totalAtual = 0;
    let totalNovo = 0;
    let qtdComMudanca = 0;
    let qtdJaRecebidas = 0;

    indicesSelecionados.forEach((idx) => {
      const m = mesesAtivos[idx];
      const cel = venda.projecaoMensal[m];
      const atual = Number((cel.comissaoGerada || 0).toFixed(2));
      const novo = calcularComissaoParcelaPelaRegra(
        regraEfetiva,
        venda.qtdParcelas,
        cel.valorVenda,
        idx,
        cel.valorParcela,
        venda.valorParcela
      );
      totalAtual += atual;
      totalNovo += novo;
      if (Math.abs(novo - atual) >= 0.01) {
        qtdComMudanca += 1;
        if (cel.recebida) qtdJaRecebidas += 1;
      }
    });

    const primeiro = indicesSelecionados.length > 0 ? indicesSelecionados[0] + 1 : indiceAlvo + 1;
    const ultimo =
      indicesSelecionados.length > 0
        ? indicesSelecionados[indicesSelecionados.length - 1] + 1
        : indiceAlvo + 1;
    const faixaParcelas =
      primeiro === ultimo
        ? `${primeiro}/${venda.qtdParcelas}`
        : `${primeiro}/${venda.qtdParcelas} até ${ultimo}/${venda.qtdParcelas}`;

    return {
      escopo,
      qtdParcelasNoEscopo: indicesSelecionados.length,
      qtdParcelasComMudanca: qtdComMudanca,
      qtdJaRecebidas,
      totalAtual: Number(totalAtual.toFixed(2)),
      totalNovo: Number(totalNovo.toFixed(2)),
      diferencaTotal: Number((totalNovo - totalAtual).toFixed(2)),
      faixaParcelas,
    };
  };

  return {
    parcela: calcularResumo('parcela'),
    adiante: calcularResumo('adiante'),
    cota: calcularResumo('cota'),
  };
};

/**
 * Aplica o recálculo de comissão pela regra vigente no escopo escolhido,
 * protegendo parcelas com comissaoManual para não serem sobrescritas em recálculos futuros.
 */
export const aplicarRecalculoVenda = (
  venda: LancamentoVenda,
  mesChave: string,
  escopo: EscopoRecalculo,
  regras: RegraMaster[],
  regrasFilha: RegraFilha[] = [],
  empresas: Empresa[] = []
): LancamentoVenda | null => {
  const regraEfetiva = encontrarRegraVigenteVenda(venda, regras, regrasFilha, empresas);
  if (!regraEfetiva) return null;

  const mesesAtivos = obterMesesAtivosOrdenados(venda);
  const indiceAlvo = mesesAtivos.indexOf(mesChave);
  if (indiceAlvo < 0 && escopo !== 'cota') return null;

  const novaProjecao: Record<string, MesProjecao> = { ...venda.projecaoMensal };

  mesesAtivos.forEach((m, idx) => {
    const cel = novaProjecao[m];
    if (!cel || ['Cancelada', 'Estornada'].includes(cel.status)) return;

    const deveRecalcular =
      escopo === 'cota' ||
      (escopo === 'parcela' && idx === indiceAlvo) ||
      (escopo === 'adiante' && idx >= indiceAlvo);

    if (deveRecalcular) {
      const novaComissao = calcularComissaoParcelaPelaRegra(
        regraEfetiva,
        venda.qtdParcelas,
        cel.valorVenda,
        idx,
        cel.valorParcela,
        venda.valorParcela
      );
      novaProjecao[m] = {
        ...cel,
        comissaoGerada: novaComissao,
        // Se for recálculo parcial, marca comissaoManual para proteger contra sobrescrita pelo calcularTotaisLinha.
        // Se for 'cota' inteira, limpa comissaoManual pois a venda inteira foi alinhada à nova regra.
        comissaoManual: escopo === 'cota' ? false : true,
      };
    }
  });

  // Recalcula totalComissoes somando as parcelas ativas
  const totalComissoes = Number(
    Object.values(novaProjecao)
      .filter((c) => c && c.status !== 'Cancelada' && c.status !== 'Estornada' && (c.valorVenda || 0) > 0)
      .reduce((acc, c) => acc + (Number(c.comissaoGerada) || 0), 0)
      .toFixed(2)
  );

  // Quando recalcula toda a cota, atualiza também os metadados de percentual da venda
  if (escopo === 'cota') {
    return {
      ...venda,
      tipoTabela: regraEfetiva.tipoTabela,
      percentualComissao: regraEfetiva.percentualComissao,
      percentualAdesao: regraEfetiva.percentualAdesao,
      percentualMensal: regraEfetiva.percentualMensal,
      percentuaisParcelas: regraEfetiva.percentuaisParcelas,
      projecaoMensal: novaProjecao,
      totalComissoes,
    };
  }

  return {
    ...venda,
    projecaoMensal: novaProjecao,
    totalComissoes,
  };
};
