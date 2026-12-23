import type {
  Empresa,
  LancamentoVenda,
  MesProjecao,
  RegraFilha,
  RegraMaster,
  TipoTabela,
  Vendedor,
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

export const encontrarRegraMasterParaVenda = (
  venda: LancamentoVenda,
  regras: RegraMaster[],
  empresaAlvoId?: string
): RegraMaster | undefined => {
  const candidatas = regras.filter((r) => {
    // Isolamento estrito de tenant: quando empresaAlvoId é informado, nunca casar regra de outra empresa
    if (empresaAlvoId && r.empresaId && r.empresaId !== empresaAlvoId) {
      return false;
    }
    return (
      r.segmento === venda.segmento &&
      r.tabela === venda.tabela &&
      r.qtdParcelas === venda.qtdParcelas
    );
  });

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
    const gradeDif = gradeMae.map((v, i) => Number(Math.max(0, v - (gradeFilha[i] ?? 0)).toFixed(2)));
    const percTotalDif = Number(gradeDif.reduce((a, b) => a + b, 0).toFixed(2));

    return {
      tipoTabela: regraMae.tipoTabela || 'Linear',
      percentualComissao: percTotalDif,
      percentualAdesao: gradeDif[0] ?? 0,
      percentualMensal: Number(gradeDif.slice(1).reduce((a, b) => a + b, 0).toFixed(2)),
      percentuaisParcelas: gradeDif,
      origem: 'espelho',
    };
  }

  // Caso 2: Venda de Empresa Filha (prioriza regra própria da filha; depois RegraFilha vinculada à RegraMaster da mãe)
  const empresaVenda = empresas.find((e) => e.id === venda.empresaId);
  if (!venda.isVendaEspelho && empresaVenda?.empresaMaeId) {
    // 1) Primeiro procura regra própria da empresa filha
    const regrasPropriasFilha = regras.filter((r) => r.empresaId === empresaVenda.id);
    const regraPropria = encontrarRegraMasterParaVenda(venda, regrasPropriasFilha, empresaVenda.id);
    if (regraPropria) {
      return {
        tipoTabela: regraPropria.tipoTabela || 'Linear',
        percentualComissao: regraPropria.percentualComissao,
        percentualAdesao: regraPropria.percentualAdesao,
        percentualMensal: regraPropria.percentualMensal,
        percentuaisParcelas: regraPropria.percentuaisParcelas,
        origem: 'filha',
      };
    }

    // 2) Caso contrário, busca regra da mãe e a RegraFilha vinculada
    const regraMae = encontrarRegraMasterParaVenda(venda, regras, empresaVenda.empresaMaeId);
    if (regraMae) {
      const regraFilha = regrasFilha.find(
        (rf) => rf.empresaFilhaId === empresaVenda.id && rf.regraMasterId === regraMae.id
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
    }

    // 3) Nunca fazer fallback silencioso para o percentual cheio da empresa mãe
    return null;
  }

  // Caso 3: Venda de Empresa Principal / Mãe (ou standalone)
  const regraMaster = encontrarRegraMasterParaVenda(venda, regras, empresaVenda?.id || venda.empresaId);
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
    let proporcao = 1;
    if (
      indiceParcelaZeroBased === 0 &&
      regra.tipoTabela === 'Adesão' &&
      valorParcelaOriginal &&
      valorParcelaOriginal > 0 &&
      valorParcelaCelula !== undefined &&
      valorParcelaCelula > 0 &&
      Math.abs(valorParcelaCelula - valorParcelaOriginal) > 0.01
    ) {
      proporcao = valorParcelaCelula / valorParcelaOriginal;
    }
    comissao = valorVenda * (perc / 100) * proporcao;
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
 * Resolve o índice 0-based real da parcela na grade de percentuais.
 * Em vendas espelho com parcelas zeradas (ex.: 1ª parcela de Adesão com diferencial 0),
 * mesesAtivos pula os meses zerados e deslocaria o índice — usa mesInicio quando possível.
 */
export const obterIndiceParcelaVenda = (
  venda: LancamentoVenda,
  mesKey: string,
  mesesAtivos: string[]
): number => {
  if (
    venda.isVendaEspelho &&
    mesesAtivos.length < venda.qtdParcelas &&
    venda.mesInicio &&
    /^\d{4}-\d{2}$/.test(venda.mesInicio) &&
    /^\d{4}-\d{2}$/.test(mesKey)
  ) {
    const [anoI, mesI] = venda.mesInicio.split('-').map(Number);
    const [anoK, mesK] = mesKey.split('-').map(Number);
    const diff = (anoK - anoI) * 12 + (mesK - mesI);
    if (diff >= 0 && diff < venda.qtdParcelas) {
      return diff;
    }
  }
  return mesesAtivos.indexOf(mesKey);
};

export const calcularValorComissaoEsperado = (
  venda: LancamentoVenda,
  celula: MesProjecao,
  mesKey: string,
  regra: RegraEfetiva
): number => {
  if (!celula || (celula.valorVenda || 0) <= 0) return 0;
  const mesesAtivos = obterMesesAtivosOrdenados(venda);
  if (!mesesAtivos.includes(mesKey)) return Number((celula.comissaoGerada || 0).toFixed(2));
  const idx = obterIndiceParcelaVenda(venda, mesKey, mesesAtivos);
  if (idx < 0) return Number((celula.comissaoGerada || 0).toFixed(2));
  return calcularComissaoParcelaPelaRegra(
    regra,
    venda.qtdParcelas,
    celula.valorVenda,
    idx,
    celula.valorParcela,
    venda.valorParcela
  );
};

/**
 * Resolve as regras efetivas disponíveis para uma empresa específica (mãe/standalone ou filha).
 * Para empresa filha, evita expor regras da mãe com % cheio caso a filha já tenha
 * ao menos uma regra própria ou RegraFilha configurada.
 */
export const resolverRegrasEfetivasParaEmpresa = (
  empresaId: string,
  regrasMaster: RegraMaster[],
  regrasFilha: RegraFilha[],
  empresas: Empresa[]
): RegraMaster[] => {
  const empObj = empresas.find((e) => e.id === empresaId);

  if (!empObj?.empresaMaeId) {
    return regrasMaster.filter((r) => !r.empresaId || r.empresaId === empresaId);
  }

  const regrasDaMae = regrasMaster.filter(
    (r) => !r.empresaId || r.empresaId === empObj.empresaMaeId
  );
  const regrasDaFilha = regrasMaster.filter((r) => r.empresaId === empresaId);
  const filhaTemConfiguracao =
    regrasDaFilha.length > 0 ||
    regrasFilha.some((rf) => rf.empresaFilhaId === empresaId);

  const regrasMaeEfetivas: RegraMaster[] = [];
  for (const rm of regrasDaMae) {
    const rFilha = regrasFilha.find(
      (rf) => rf.regraMasterId === rm.id && rf.empresaFilhaId === empresaId
    );
    if (rFilha) {
      regrasMaeEfetivas.push({
        ...rm,
        tipoTabela: rFilha.tipoTabela || rm.tipoTabela || 'Linear',
        percentualComissao: rFilha.percentualComissao,
        percentualAdesao: rFilha.percentualAdesao,
        percentualMensal: rFilha.percentualMensal,
        percentuaisParcelas: rFilha.percentuaisParcelas,
        percentualComissaoContemplacao: rFilha.percentualComissaoContemplacao,
      });
    } else if (!filhaTemConfiguracao) {
      // Fallback apenas enquanto a empresa filha ainda não tem nenhuma regra própria/RegraFilha
      regrasMaeEfetivas.push(rm);
    }
  }

  return [...regrasMaeEfetivas, ...regrasDaFilha];
};

/**
 * Obtém a comissão efetiva de uma parcela considerando regras de filha/espelho
 * sem sobrescrever comissões manuais nem vendas da empresa master já gravadas.
 */
export const obterComissaoEfetivaParcelaParaEmpresa = (
  venda: LancamentoVenda,
  celula: MesProjecao,
  mesKey: string,
  regrasMaster: RegraMaster[],
  regrasFilha: RegraFilha[],
  empresas: Empresa[]
): {
  comissao: number;
  origemRegra?: 'master' | 'filha' | 'espelho';
  percentualEfetivo?: number;
  calculadoPelaTabela: boolean;
} => {
  if (celula.comissaoManual) {
    return {
      comissao: celula.comissaoGerada || 0,
      calculadoPelaTabela: false,
    };
  }

  const regraVigente = encontrarRegraVigenteVenda(
    venda,
    regrasMaster,
    regrasFilha,
    empresas
  );

  if (
    regraVigente &&
    (regraVigente.origem === 'filha' || regraVigente.origem === 'espelho')
  ) {
    const comissao = calcularValorComissaoEsperado(
      venda,
      celula,
      mesKey,
      regraVigente
    );
    return {
      comissao,
      origemRegra: regraVigente.origem,
      percentualEfetivo: regraVigente.percentualComissao,
      calculadoPelaTabela: true,
    };
  }

  if (regraVigente?.origem === 'master') {
    return {
      comissao: celula.comissaoGerada || 0,
      origemRegra: 'master',
      percentualEfetivo: regraVigente.percentualComissao,
      calculadoPelaTabela: false,
    };
  }

  return {
    comissao: celula.comissaoGerada || 0,
    calculadoPelaTabela: false,
  };
};

export interface ComissaoVendedorParcelaInfo {
  comissaoVendedor: number;
  comissaoEmpresa: number;
  percentualVendedor: number;
  percentualEmpresa: number;
  origemRegra?: 'master' | 'filha' | 'espelho';
}

/**
 * Calcula a comissão do vendedor para uma parcela específica com base na comissão
 * efetiva da empresa (master ou filha), zerando vendas espelho (diferencial da matriz).
 */
export const calcularComissaoVendedorParcela = (
  venda: LancamentoVenda,
  celula: MesProjecao,
  mesKey: string,
  vendedor: Vendedor | null | undefined,
  regrasMaster: RegraMaster[] = [],
  regrasFilha: RegraFilha[] = [],
  empresas: Empresa[] = []
): ComissaoVendedorParcelaInfo => {
  if (venda.isVendaEspelho) {
    return {
      comissaoVendedor: 0,
      comissaoEmpresa: 0,
      percentualVendedor: 0,
      percentualEmpresa: 0,
      origemRegra: 'espelho',
    };
  }

  const info = obterComissaoEfetivaParcelaParaEmpresa(
    venda,
    celula,
    mesKey,
    regrasMaster,
    regrasFilha,
    empresas
  );
  const percentualEmpresa =
    info.calculadoPelaTabela && info.percentualEfetivo && info.percentualEfetivo > 0
      ? info.percentualEfetivo
      : Number(venda.percentualComissao || 0) > 0
        ? Number(venda.percentualComissao || 0)
        : Number(info.percentualEfetivo || 0);
  const percentualVendedor = Math.max(0, Number(vendedor?.percentualComissao || 0));
  const proporcao = percentualEmpresa > 0 ? percentualVendedor / percentualEmpresa : 0;
  const comissaoVendedor = Number((info.comissao * proporcao).toFixed(2));

  return {
    comissaoVendedor,
    comissaoEmpresa: info.comissao,
    percentualVendedor,
    percentualEmpresa,
    origemRegra: info.origemRegra,
  };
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
  const indice = mesesAtivos.includes(mesChave)
    ? obterIndiceParcelaVenda(venda, mesChave, mesesAtivos)
    : -1;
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
  if (!mesesAtivos.includes(mesChave)) return null;
  const indiceAlvo = obterIndiceParcelaVenda(venda, mesChave, mesesAtivos);
  if (indiceAlvo < 0) return null;

  const itensAtivos = mesesAtivos.map((m) => ({
    m,
    idx: obterIndiceParcelaVenda(venda, m, mesesAtivos),
  }));

  const calcularResumo = (escopo: EscopoRecalculo): ResumoEscopoRecalculo => {
    const selecionados: Array<{ m: string; idx: number }> = [];
    itensAtivos.forEach(({ m, idx }) => {
      if (idx < 0) return;
      const cel = venda.projecaoMensal[m];
      if (!cel || ['Cancelada', 'Estornada'].includes(cel.status)) return;
      if (escopo === 'parcela' && idx === indiceAlvo) selecionados.push({ m, idx });
      else if (escopo === 'adiante' && idx >= indiceAlvo) selecionados.push({ m, idx });
      else if (escopo === 'cota') selecionados.push({ m, idx });
    });

    let totalAtual = 0;
    let totalNovo = 0;
    let qtdComMudanca = 0;
    let qtdJaRecebidas = 0;

    selecionados.forEach(({ m, idx }) => {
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

    const primeiro = selecionados.length > 0 ? selecionados[0].idx + 1 : indiceAlvo + 1;
    const ultimo =
      selecionados.length > 0
        ? selecionados[selecionados.length - 1].idx + 1
        : indiceAlvo + 1;
    const faixaParcelas =
      primeiro === ultimo
        ? `${primeiro}/${venda.qtdParcelas}`
        : `${primeiro}/${venda.qtdParcelas} até ${ultimo}/${venda.qtdParcelas}`;

    return {
      escopo,
      qtdParcelasNoEscopo: selecionados.length,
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
  const temMesAlvo = mesesAtivos.includes(mesChave);
  const indiceAlvo = temMesAlvo
    ? obterIndiceParcelaVenda(venda, mesChave, mesesAtivos)
    : -1;
  if (indiceAlvo < 0 && escopo !== 'cota') return null;

  const novaProjecao: Record<string, MesProjecao> = { ...venda.projecaoMensal };

  mesesAtivos.forEach((m) => {
    const cel = novaProjecao[m];
    if (!cel || ['Cancelada', 'Estornada'].includes(cel.status)) return;
    const idx = obterIndiceParcelaVenda(venda, m, mesesAtivos);
    if (idx < 0) return;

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
