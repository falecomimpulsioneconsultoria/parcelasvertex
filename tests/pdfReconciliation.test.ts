import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { LancamentoVenda } from '../src/types/index.ts';
import {
  isValidInstallmentPair,
  normalizeContractBaseName,
  parseInstallmentFromText,
  parseInstallmentInfo,
} from '../src/utils/installmentParser.ts';
import {
  analisarTextoRelatorioPDF,
  sanitizarItensRelatorioPDF,
  type RawItemRelatorioPDF,
} from '../src/utils/pdfParser.ts';
import {
  calcularStatusRelatorioConciliacao,
  conciliarItensPdfComCandidatos,
  conciliarItensPdfComVendas,
  criarParentId,
  obterSelecaoPadraoConciliacao,
  validarSelecaoConfirmacao,
  type ItemPdfEntrada,
  type RegistroPaiCandidato,
} from '../src/utils/pdfReconciliation.ts';

function criarVendaParcelada4x(overrides?: Partial<LancamentoVenda>): LancamentoVenda {
  return {
    id: 'venda_alpha',
    vendedorId: 'vend_1',
    vendedorNome: 'Carlos Silva',
    cliente: 'Empresa Alpha Ltda',
    pac: '1000452111',
    administradoraNome: 'Âncora',
    segmento: 'Imóveis',
    tabela: 'Linear',
    dataVenda: '2026-01-05',
    valorVenda: 100000,
    qtdParcelas: 4,
    percentualComissao: 4,
    valorComissaoTotal: 4000,
    statusCliente: 'Ativo',
    empresaId: 'emp_1',
    projecaoMensal: {
      '2026-01': {
        valorVenda: 100000,
        valorParcela: 25000,
        comissaoGerada: 1000,
        status: 'Paga',
        dataVencimento: '2026-01-15',
        dataRecebimento: '2026-01-15',
        recebida: true,
      },
      '2026-02': {
        valorVenda: 100000,
        valorParcela: 25000,
        comissaoGerada: 1000,
        status: 'A vencer',
        dataVencimento: '2026-02-15',
        recebida: false,
      },
      '2026-03': {
        valorVenda: 100000,
        valorParcela: 25000,
        comissaoGerada: 1000,
        status: 'A vencer',
        dataVencimento: '2026-03-15',
        recebida: false,
      },
      '2026-04': {
        valorVenda: 100000,
        valorParcela: 25000,
        comissaoGerada: 1000,
        status: 'A vencer',
        dataVencimento: '2026-04-15',
        recebida: false,
      },
    },
    ...overrides,
  };
}

describe('1. Mesmo PDF contendo 2/4 e 3/4 do mesmo contrato (sem colisão e sem mesclar)', () => {
  it('mantém 2/4 e 3/4 como itens separados ao extrair relatório genérico e layout Âncora', () => {
    const textoGenerico = [
      'Relatório gerado em 20/03/2026',
      'Contrato Alpha (2/4) | Empresa Alpha Ltda | 15/03/2026 | R$ 1.000,00',
      'Contrato Alpha (3/4) | Empresa Alpha Ltda | 15/03/2026 | R$ 1.000,00',
    ].join('\n');

    const parsedGen = analisarTextoRelatorioPDF(textoGenerico);
    assert.equal(parsedGen.itens.length, 2);
    assert.equal(parsedGen.itens[0].installmentCurrent, 2);
    assert.equal(parsedGen.itens[0].installmentTotal, 4);
    assert.equal(parsedGen.itens[1].installmentCurrent, 3);
    assert.equal(parsedGen.itens[1].installmentTotal, 4);
    assert.notEqual(parsedGen.itens[0].id, parsedGen.itens[1].id);

    const textoAncora = [
      'Relatório gerado em 20/03/2026',
      '12345 999 15/03/2026 COMISSÃO S/ VENDAS I 1000452111 05/01/2026 0100 0010 2 100.000,00 1.000,00',
      '12345 999 15/03/2026 COMISSÃO S/ VENDAS I 1000452111 05/01/2026 0100 0010 3 100.000,00 1.000,00',
    ].join('\n');

    const parsedAncora = analisarTextoRelatorioPDF(textoAncora);
    assert.equal(parsedAncora.itens.length, 2);
    assert.equal(parsedAncora.itens[0].parcela, 2);
    assert.equal(parsedAncora.itens[1].parcela, 3);
  });

  it('cruza 2/4 exclusivamente com 2/4 e 3/4 exclusivamente com 3/4 para quitação integral de cada parcela', () => {
    const parent2 = criarParentId('venda_alpha', '2026-02');
    const parent3 = criarParentId('venda_alpha', '2026-03');

    const candidatos: RegistroPaiCandidato[] = [
      {
        parentId: criarParentId('venda_alpha', '2026-01'),
        vendaId: 'venda_alpha',
        mesChave: '2026-01',
        descricao: 'Contrato Alpha (1/4)',
        cliente: 'Empresa Alpha Ltda',
        valorPrevisto: 1000,
        dataVencimento: '2026-01-15',
        parcelaAtual: 1,
        parcelaTotal: 4,
        quitado: true,
      },
      {
        parentId: parent2,
        vendaId: 'venda_alpha',
        mesChave: '2026-02',
        descricao: 'Contrato Alpha (2/4)',
        cliente: 'Empresa Alpha Ltda',
        valorPrevisto: 1000,
        dataVencimento: '2026-02-15',
        parcelaAtual: 2,
        parcelaTotal: 4,
        quitado: false,
      },
      {
        parentId: parent3,
        vendaId: 'venda_alpha',
        mesChave: '2026-03',
        descricao: 'Contrato Alpha (3/4)',
        cliente: 'Empresa Alpha Ltda',
        valorPrevisto: 1000,
        dataVencimento: '2026-03-15',
        parcelaAtual: 3,
        parcelaTotal: 4,
        quitado: false,
      },
      {
        parentId: criarParentId('venda_alpha', '2026-04'),
        vendaId: 'venda_alpha',
        mesChave: '2026-04',
        descricao: 'Contrato Alpha (4/4)',
        cliente: 'Empresa Alpha Ltda',
        valorPrevisto: 1000,
        dataVencimento: '2026-04-15',
        parcelaAtual: 4,
        parcelaTotal: 4,
        quitado: false,
      },
    ];

    const itensPdf: ItemPdfEntrada[] = [
      {
        id: 'pdf_2_de_4',
        description: 'Contrato Alpha (2/4)',
        contactName: 'Empresa Alpha Ltda',
        amount: 1000,
        paymentDate: '2026-03-20',
      },
      {
        id: 'pdf_3_de_4',
        description: 'Contrato Alpha (3/4)',
        contactName: 'Empresa Alpha Ltda',
        amount: 1000,
        paymentDate: '2026-03-20',
      },
    ];

    const resultado = conciliarItensPdfComCandidatos(itensPdf, candidatos);
    assert.equal(resultado.itens.length, 2);

    const res2 = resultado.itens.find((i) => i.itemId === 'pdf_2_de_4')!;
    const res3 = resultado.itens.find((i) => i.itemId === 'pdf_3_de_4')!;

    assert.equal(res2.parentId, parent2);
    assert.equal(res2.classificacao, 'BAIXA_TOTAL');
    assert.equal(res2.acaoRecomendada, 'QUITAR_PARCELA');
    assert.equal(res2.temDivergenciaValor, false);

    assert.equal(res3.parentId, parent3);
    assert.equal(res3.classificacao, 'BAIXA_TOTAL');
    assert.equal(res3.acaoRecomendada, 'QUITAR_PARCELA');
    assert.equal(res3.temDivergenciaValor, false);

    assert.deepEqual(resultado.selecaoPadraoIds, ['pdf_2_de_4', 'pdf_3_de_4']);
    const validacao = validarSelecaoConfirmacao([res2, res3]);
    assert.equal(validacao.valido, true);
    assert.equal(validacao.conflitos.length, 0);
  });

  it('funciona igualmente no fluxo real com LancamentoVenda[] (conciliarItensPdfComVendas)', () => {
    const venda = criarVendaParcelada4x();
    const parent1 = criarParentId(venda.id, '2026-01');
    const parent2 = criarParentId(venda.id, '2026-02');
    const parent3 = criarParentId(venda.id, '2026-03');

    const itensPdf: ItemPdfEntrada[] = [
      {
        id: 'ancora_p1_ja_recebida',
        descricao: 'COMISSÃO S/ VENDAS',
        contrato: '1000452111',
        parcela: 1,
        valorComissao: 1000,
        amount: 1000,
        paymentDate: '2026-03-18',
      },
      {
        id: 'ancora_p2',
        descricao: 'COMISSÃO S/ VENDAS',
        contrato: '1000452111',
        parcela: 2,
        valorComissao: 1000,
        amount: 1000,
        paymentDate: '2026-03-18',
      },
      {
        id: 'ancora_p3',
        descricao: 'COMISSÃO S/ VENDAS',
        contrato: '1000452111',
        parcela: 3,
        valorComissao: 1000,
        amount: 1000,
        paymentDate: '2026-03-18',
      },
    ];

    const resultado = conciliarItensPdfComVendas(itensPdf, [venda]);

    const r1 = resultado.itens.find((i) => i.itemId === 'ancora_p1_ja_recebida')!;
    const r2 = resultado.itens.find((i) => i.itemId === 'ancora_p2')!;
    const r3 = resultado.itens.find((i) => i.itemId === 'ancora_p3')!;

    assert.equal(r1.parentId, parent1);
    assert.equal(r1.classificacao, 'JA_LIQUIDADO');
    assert.equal(r1.acaoRecomendada, 'NENHUMA');
    assert.equal(r1.preSelecionar, false);

    assert.equal(r2.parentId, parent2);
    assert.equal(r2.classificacao, 'BAIXA_TOTAL');
    assert.equal(r2.acaoRecomendada, 'QUITAR_PARCELA');

    assert.equal(r3.parentId, parent3);
    assert.equal(r3.classificacao, 'BAIXA_TOTAL');
    assert.equal(r3.acaoRecomendada, 'QUITAR_PARCELA');
    assert.deepEqual(resultado.selecaoPadraoIds, ['ancora_p2', 'ancora_p3']);
  });
});

describe('2. Sem pagamento parcial de parcela individual: diferença de comissão é divergência de valor', () => {
  const parentId = criarParentId('venda_beta', '2026-05');
  const candidatoBase: RegistroPaiCandidato = {
    parentId,
    vendaId: 'venda_beta',
    mesChave: '2026-05',
    descricao: 'Contrato Beta (2/4)',
    cliente: 'Cliente Beta',
    valorPrevisto: 2000,
    dataVencimento: '2026-05-15',
    parcelaAtual: 2,
    parcelaTotal: 4,
    quitado: false,
  };

  it('quando previsto R$ 2.000 e PDF traz R$ 1.230, classifica como BAIXA_TOTAL com temDivergenciaValor=true (nunca pagamento parcial)', () => {
    const res = conciliarItensPdfComCandidatos(
      [
        {
          id: 'pdf_1230',
          description: 'Contrato Beta (2/4)',
          contactName: 'Cliente Beta',
          amount: 1230,
          paymentDate: '2026-05-15',
        },
      ],
      [candidatoBase]
    );

    const item = res.itens[0];
    assert.equal(item.parentId, parentId);
    assert.equal(item.classificacao, 'BAIXA_TOTAL');
    assert.equal(item.acaoRecomendada, 'QUITAR_PARCELA');
    assert.equal(item.valorPrevistoSistema, 2000);
    assert.equal(item.diferencaValor, -770);
    assert.equal(item.temDivergenciaValor, true);
    assert.equal(res.resumo.comDivergenciaValor, 1);

    // Quando o modal filtra divergentes de valor na pré-seleção automática, o item não vem pré-marcado
    assert.deepEqual(
      obterSelecaoPadraoConciliacao(res.itens, { incluirDivergentesValor: false }),
      []
    );
  });

  it('quando diferença de comissão está dentro da tolerância (±R$ 0,05), temDivergenciaValor é false', () => {
    const res = conciliarItensPdfComCandidatos(
      [
        {
          id: 'pdf_2000_04',
          description: 'Contrato Beta (2/4)',
          contactName: 'Cliente Beta',
          amount: 2000.04,
          paymentDate: '2026-05-15',
        },
      ],
      [candidatoBase]
    );

    const item = res.itens[0];
    assert.equal(item.classificacao, 'BAIXA_TOTAL');
    assert.equal(item.temDivergenciaValor, false);
    assert.equal(res.resumo.comDivergenciaValor, 0);
    assert.deepEqual(
      obterSelecaoPadraoConciliacao(res.itens, { incluirDivergentesValor: false }),
      ['pdf_2000_04']
    );
  });
});

describe('3. Baixa Parcial do Relatório PDF (5 de 10 parcelas) e transição para Baixa Completa', () => {
  it('transita de Pendente -> Baixa Parcial (ao baixar 5 de 10 parcelas) -> Baixa Completa (ao conciliar 10 de 10)', () => {
    // Cria 10 candidatos (parcelas 1..10), mas apenas 5 serão identificadas inicialmente no PDF
    const candidatosIniciais: RegistroPaiCandidato[] = [];
    for (let i = 1; i <= 5; i++) {
      candidatosIniciais.push({
        parentId: criarParentId(`venda_ok_${i}`, '2026-05'),
        vendaId: `venda_ok_${i}`,
        mesChave: '2026-05',
        contratoRef: `9000000${i}`,
        descricao: `Cliente OK ${i} - 9000000${i}`,
        cliente: `Cliente OK ${i}`,
        valorPrevisto: 500,
        dataVencimento: '2026-05-15',
        parcelaAtual: 1,
        parcelaTotal: 4,
        quitado: false,
      });
    }
    // Contrato com apenas 1/4 e 2/4 cadastradas (para gerar 2 CONFLITO_PARCELA quando PDF pedir 3/4 e 4/4)
    candidatosIniciais.push(
      {
        parentId: criarParentId('venda_parcial_cad', '2026-01'),
        vendaId: 'venda_parcial_cad',
        mesChave: '2026-01',
        contratoRef: '88888881',
        descricao: 'Cliente Parcial - 88888881',
        cliente: 'Cliente Parcial',
        valorPrevisto: 500,
        parcelaAtual: 1,
        parcelaTotal: 4,
        quitado: true,
      },
      {
        parentId: criarParentId('venda_parcial_cad', '2026-02'),
        vendaId: 'venda_parcial_cad',
        mesChave: '2026-02',
        contratoRef: '88888881',
        descricao: 'Cliente Parcial - 88888881',
        cliente: 'Cliente Parcial',
        valorPrevisto: 500,
        parcelaAtual: 2,
        parcelaTotal: 4,
        quitado: true,
      }
    );

    // Relatório PDF com 10 linhas: 5 identificadas + 2 conflito de parcela + 3 sem vínculo
    const itensPdf: ItemPdfEntrada[] = [
      ...Array.from({ length: 5 }, (_, idx) => ({
        id: `pdf_ok_${idx + 1}`,
        contractRef: `9000000${idx + 1}`,
        description: `Cliente OK ${idx + 1} (1/4)`,
        amount: 500,
        paymentDate: '2026-05-20',
      })),
      {
        id: 'pdf_conflito_1',
        contractRef: '88888881',
        description: 'Cliente Parcial (3/4)',
        amount: 500,
        paymentDate: '2026-05-20',
      },
      {
        id: 'pdf_conflito_2',
        contractRef: '88888881',
        description: 'Cliente Parcial (4/4)',
        amount: 500,
        paymentDate: '2026-05-20',
      },
      {
        id: 'pdf_sem_vinculo_1',
        contractRef: '77777771',
        description: 'Contrato Novo A (1/2)',
        amount: 500,
        paymentDate: '2026-05-20',
      },
      {
        id: 'pdf_sem_vinculo_2',
        contractRef: '77777772',
        description: 'Contrato Novo B (1/2)',
        amount: 500,
        paymentDate: '2026-05-20',
      },
      {
        id: 'pdf_sem_vinculo_3',
        contractRef: '77777773',
        description: 'Contrato Novo C (1/2)',
        amount: 500,
        paymentDate: '2026-05-20',
      },
    ];

    const concInicial = conciliarItensPdfComCandidatos(itensPdf, candidatosIniciais);
    assert.equal(concInicial.itens.length, 10);
    assert.equal(concInicial.selecaoPadraoIds.length, 5);

    // Passo A: Antes de confirmar qualquer parcela -> status Pendente
    const statusAntes = calcularStatusRelatorioConciliacao(concInicial.itens);
    assert.equal(statusAntes.totalItens, 10);
    assert.equal(statusAntes.conciliados, 0);
    assert.equal(statusAntes.emAberto, 10);
    assert.equal(statusAntes.prontosParaBaixa, 5);
    assert.equal(statusAntes.conflitoParcela, 2);
    assert.equal(statusAntes.semVinculo, 3);
    assert.equal(statusAntes.processado, false);
    assert.equal(statusAntes.statusConciliacao, 'pendente');
    assert.equal(statusAntes.rotuloStatus, 'Pendente');

    // Passo B: Usuário baixa as 5 parcelas identificadas -> relatório fica em "Baixa Parcial"
    const statusApos5 = calcularStatusRelatorioConciliacao(
      concInicial.itens,
      concInicial.selecaoPadraoIds
    );
    assert.equal(statusApos5.totalItens, 10);
    assert.equal(statusApos5.conciliados, 5);
    assert.equal(statusApos5.emAberto, 5);
    assert.equal(statusApos5.processado, false);
    assert.equal(statusApos5.statusConciliacao, 'parcial');
    assert.equal(statusApos5.rotuloStatus, 'Baixa Parcial');

    // Passo C: Ao reabrir o relatório (com as 5 primeiras já marcadas quitado=true e as 5 restantes agora cadastradas),
    // concilia e baixa as 5 restantes -> relatório atinge "Baixa Completa"
    const candidatosCompletos: RegistroPaiCandidato[] = [
      ...candidatosIniciais.map((c) =>
        c.vendaId.startsWith('venda_ok_') ? { ...c, quitado: true, recebida: true } : c
      ),
      {
        parentId: criarParentId('venda_parcial_cad', '2026-03'),
        vendaId: 'venda_parcial_cad',
        mesChave: '2026-03',
        contratoRef: '88888881',
        descricao: 'Cliente Parcial - 88888881',
        cliente: 'Cliente Parcial',
        valorPrevisto: 500,
        parcelaAtual: 3,
        parcelaTotal: 4,
        quitado: false,
      },
      {
        parentId: criarParentId('venda_parcial_cad', '2026-04'),
        vendaId: 'venda_parcial_cad',
        mesChave: '2026-04',
        contratoRef: '88888881',
        descricao: 'Cliente Parcial - 88888881',
        cliente: 'Cliente Parcial',
        valorPrevisto: 500,
        parcelaAtual: 4,
        parcelaTotal: 4,
        quitado: false,
      },
      {
        parentId: criarParentId('venda_novo_a', '2026-05'),
        vendaId: 'venda_novo_a',
        mesChave: '2026-05',
        contratoRef: '77777771',
        descricao: 'Contrato Novo A - 77777771',
        valorPrevisto: 500,
        parcelaAtual: 1,
        parcelaTotal: 2,
        quitado: false,
      },
      {
        parentId: criarParentId('venda_novo_b', '2026-05'),
        vendaId: 'venda_novo_b',
        mesChave: '2026-05',
        contratoRef: '77777772',
        descricao: 'Contrato Novo B - 77777772',
        valorPrevisto: 500,
        parcelaAtual: 1,
        parcelaTotal: 2,
        quitado: false,
      },
      {
        parentId: criarParentId('venda_novo_c', '2026-05'),
        vendaId: 'venda_novo_c',
        mesChave: '2026-05',
        contratoRef: '77777773',
        descricao: 'Contrato Novo C - 77777773',
        valorPrevisto: 500,
        parcelaAtual: 1,
        parcelaTotal: 2,
        quitado: false,
      },
    ];

    const concReaberta = conciliarItensPdfComCandidatos(itensPdf, candidatosCompletos);
    // Ao reabrir antes do 2º clique: 5 já liquidadas + 5 prontas -> continua "Baixa Parcial"
    const statusReaberto = calcularStatusRelatorioConciliacao(concReaberta.itens);
    assert.equal(statusReaberto.conciliados, 5);
    assert.equal(statusReaberto.prontosParaBaixa, 5);
    assert.equal(statusReaberto.rotuloStatus, 'Baixa Parcial');
    assert.equal(concReaberta.selecaoPadraoIds.length, 5);

    // Confirma as 5 restantes -> "Baixa Completa" (100% conciliado)
    const statusFinal = calcularStatusRelatorioConciliacao(
      concReaberta.itens,
      concReaberta.selecaoPadraoIds
    );
    assert.equal(statusFinal.conciliados, 10);
    assert.equal(statusFinal.emAberto, 0);
    assert.equal(statusFinal.processado, true);
    assert.equal(statusFinal.statusConciliacao, 'conciliado');
    assert.equal(statusFinal.rotuloStatus, 'Baixa Completa');
  });
});

describe('4. Conflito de parcela e proteção contra falso positivo (1/4 e 2/4 + não parcelado vs PDF 3/4)', () => {
  it('retorna CONFLITO_PARCELA informando 1/4 e 2/4, sem cruzar com 2/4 nem com registro não parcelado de mesmo valor/data', () => {
    const candidatos: RegistroPaiCandidato[] = [
      {
        parentId: criarParentId('venda_delta', '2026-01'),
        vendaId: 'venda_delta',
        mesChave: '2026-01',
        descricao: 'Contrato Delta (1/4)',
        cliente: 'Cliente Delta',
        valorPrevisto: 1000,
        dataVencimento: '2026-01-10',
        parcelaAtual: 1,
        parcelaTotal: 4,
        quitado: false,
      },
      {
        parentId: criarParentId('venda_delta', '2026-02'),
        vendaId: 'venda_delta',
        mesChave: '2026-02',
        descricao: 'Contrato Delta (2/4)',
        cliente: 'Cliente Delta',
        valorPrevisto: 1000,
        dataVencimento: '2026-02-10',
        parcelaAtual: 2,
        parcelaTotal: 4,
        quitado: false,
      },
      {
        parentId: criarParentId('venda_avulsa_mesmo_nome', '2026-03'),
        vendaId: 'venda_avulsa_mesmo_nome',
        mesChave: '2026-03',
        descricao: 'Contrato Delta',
        cliente: 'Cliente Delta',
        valorPrevisto: 1000,
        dataVencimento: '2026-03-10',
        parcelaAtual: null,
        parcelaTotal: null,
        quitado: false,
      },
      {
        parentId: criarParentId('venda_avulsa_outro', '2026-03'),
        vendaId: 'venda_avulsa_outro',
        mesChave: '2026-03',
        descricao: 'Serviço Avulso',
        cliente: 'Cliente Delta',
        valorPrevisto: 1000,
        dataVencimento: '2026-03-10',
        parcelaAtual: null,
        parcelaTotal: null,
        quitado: false,
      },
    ];

    const res = conciliarItensPdfComCandidatos(
      [
        {
          id: 'pdf_3_de_4_ausente',
          description: 'Contrato Delta (3/4)',
          contactName: 'Cliente Delta',
          amount: 1000,
          dueDate: '2026-03-10',
          paymentDate: '2026-03-10',
        },
      ],
      candidatos
    );

    const item = res.itens[0];
    assert.equal(item.classificacao, 'CONFLITO_PARCELA');
    assert.equal(item.parentId, null);
    assert.equal(item.acaoRecomendada, 'NENHUMA');
    assert.equal(item.preSelecionar, false);
    assert.deepEqual(item.parcelasExistentes, ['1/4', '2/4']);
    assert.deepEqual(res.selecaoPadraoIds, []);
  });
});

describe('5. Parsing determinístico (parseInstallmentInfo e normalizeContractBaseName)', () => {
  it('reconhece todos os formatos obrigatórios de parcela', () => {
    const casos: Array<[string, number, number]> = [
      ['Contrato X 2/4', 2, 4],
      ['Contrato X 02/04', 2, 4],
      ['Contrato X (2/4)', 2, 4],
      ['Contrato X Parc. 2 de 4', 2, 4],
      ['Contrato X Parc 2/4', 2, 4],
      ['Contrato X Parcela 3/4', 3, 4],
      ['Contrato X Parcela 3 de 4', 3, 4],
      ['Contrato X P3/4', 3, 4],
      ['Contrato X P03/04', 3, 4],
      ['Contrato X P 3/4', 3, 4],
    ];

    for (const [texto, expectedCur, expectedTot] of casos) {
      const parsed = parseInstallmentInfo({ description: texto });
      assert.ok(parsed, `Esperava reconhecer parcela em "${texto}"`);
      assert.equal(parsed.current, expectedCur, `current incorreto para "${texto}"`);
      assert.equal(parsed.total, expectedTot, `total incorreto para "${texto}"`);
    }
  });

  it('ignora datas completas, datas curtas precedidas por palavras-chave e códigos P-hífen', () => {
    const falsosPositivos = [
      'Pagamento realizado em 15/03/2026',
      'Fatura 2026-03-15',
      'Referente a 01/04/26',
      'Contrato X venc 02/04',
      'Contrato X venc. 02/04',
      'Contrato X vencimento 02/04',
      'Contrato X dt 03/05',
      'Contrato X dt. 03/05',
      'Contrato X data 04/06',
      'Contrato X pago em 01/04',
      'Contrato X pgto 02/05',
      'Contrato X pagto 03/06',
      'Contrato X ref 04/05',
      'Contrato X competencia 02/04',
      'Contrato P-100-200',
      'Contrato P-02/04',
      'Contrato P-2-4',
      'Contrato X 5/4',
      'Contrato X 0/4',
      'Contrato X 1/1',
      'Contrato X 1/361',
    ];

    for (const texto of falsosPositivos) {
      const parsed = parseInstallmentInfo({ description: texto });
      assert.equal(
        parsed,
        null,
        `NÃO deveria reconhecer parcela em "${texto}", mas obteve ${JSON.stringify(parsed)}`
      );
    }

    assert.equal(isValidInstallmentPair(2, 4), true);
    assert.equal(isValidInstallmentPair(5, 4), false);
    assert.equal(isValidInstallmentPair(1, 1), false);
    assert.equal(isValidInstallmentPair(1, 361), false);

    const misto = parseInstallmentFromText('Contrato X venc 02/04 pago em 15/03/2026 Parcela 3/4');
    assert.ok(misto);
    assert.equal(misto.current, 3);
    assert.equal(misto.total, 4);
  });

  it('normaliza "Contrato X (2/4)" e "Contrato X (3/4)" para o mesmo nome base', () => {
    assert.equal(normalizeContractBaseName('Contrato X (2/4)'), 'contrato x');
    assert.equal(normalizeContractBaseName('Contrato X (3/4)'), 'contrato x');
    assert.equal(
      normalizeContractBaseName('Contrato X (2/4)'),
      normalizeContractBaseName('Contrato X (3/4)')
    );
    assert.equal(
      normalizeContractBaseName('Contrato Águia - Parc. 2 de 4'),
      normalizeContractBaseName('Contrato Aguia P3/4')
    );
    assert.equal(normalizeContractBaseName('Contrato P-100-200'), 'contrato p 100 200');
  });
});

describe('6. Extras críticos: sanitização, atribuição estritamente 1-para-1, bloqueio mesmo parentId e vínculo manual', () => {
  it('descarta itens com valor <= 0 ou malformados sem quebrar os itens válidos', () => {
    const rawItems: RawItemRelatorioPDF[] = [
      null as unknown as RawItemRelatorioPDF,
      { id: 'zero', description: 'Contrato X (1/4)', amount: 0 },
      { id: 'negativo', description: 'Contrato X (2/4)', amount: -250.5 },
      { id: 'nan', description: 'Contrato X (3/4)', amount: Number.NaN },
      { id: 'sem_desc', description: '', contractRef: '', amount: 500 },
      {
        id: 'valido_1',
        description: 'Contrato X (2/4)',
        contactName: 'Cliente X',
        amount: 600.004,
        paymentDate: '2026-05-10',
      },
      {
        id: 'valido_2',
        description: 'Contrato X (3/4)',
        contactName: 'Cliente X',
        amount: 600,
        paymentDate: '2026-05-10',
      },
    ];

    const { itens, descartados } = sanitizarItensRelatorioPDF(rawItems);
    assert.equal(descartados, 5);
    assert.equal(itens.length, 2);
    assert.equal(itens[0].id, 'valido_1');
    assert.equal(itens[0].amount, 600);
    assert.equal(itens[1].id, 'valido_2');

    const texto = [
      'Relatório gerado em 10/05/2026',
      'Contrato Z (1/4) | Cliente Z | 10/05/2026 | R$ -100,00',
      'Contrato Z (2/4) | Cliente Z | 10/05/2026 | R$ 0,00',
      'Contrato Z (3/4) | Cliente Z | 10/05/2026 | R$ 500,00',
    ].join('\n');
    const parsed = analisarTextoRelatorioPDF(texto);
    assert.equal(parsed.itens.length, 1);
    assert.equal(parsed.itensDescartados, 2);
    assert.equal(parsed.itens[0].amount, 500);
  });

  it('atribuição global estritamente 1-para-1 impede 2 linhas do PDF no mesmo parentId (mesmo com valores menores)', () => {
    const parentId = criarParentId('venda_1to1', '2026-06');
    const cand: RegistroPaiCandidato = {
      parentId,
      vendaId: 'venda_1to1',
      mesChave: '2026-06',
      descricao: 'Contrato Omega (1/2)',
      cliente: 'Cliente Omega',
      valorPrevisto: 1000,
      dataVencimento: '2026-06-10',
      parcelaAtual: 1,
      parcelaTotal: 2,
      quitado: false,
    };

    const resDuasLinhas = conciliarItensPdfComCandidatos(
      [
        {
          id: 'l1',
          description: 'Contrato Omega (1/2)',
          contactName: 'Cliente Omega',
          amount: 400,
          paymentDate: '2026-06-05',
        },
        {
          id: 'l2',
          description: 'Contrato Omega (1/2)',
          contactName: 'Cliente Omega',
          amount: 300,
          paymentDate: '2026-06-10',
        },
      ],
      [cand]
    );

    const vinculadas = resDuasLinhas.itens.filter((i) => i.parentId === parentId);
    assert.equal(vinculadas.length, 1);
    assert.equal(vinculadas[0].classificacao, 'BAIXA_TOTAL');
    assert.equal(resDuasLinhas.itens.filter((i) => i.classificacao === 'SEM_VINCULO').length, 1);
  });

  it('bloqueia confirmação simultânea no mesmo parentId, mas libera 2/4 e 3/4 juntos', () => {
    const pid2 = criarParentId('venda_x', '2026-02');
    const pid3 = criarParentId('venda_x', '2026-03');

    const bloqueio = validarSelecaoConfirmacao([
      { itemId: 'linha_a', parentId: pid2 },
      { itemId: 'linha_b', parentId: pid2 },
    ]);
    assert.equal(bloqueio.valido, false);
    assert.deepEqual(bloqueio.parentIdsDuplicados, [pid2]);
    assert.ok(bloqueio.mensagemErro);

    const liberado = validarSelecaoConfirmacao([
      { itemId: 'linha_2de4', parentId: pid2 },
      { itemId: 'linha_3de4', parentId: pid3 },
    ]);
    assert.equal(liberado.valido, true);
    assert.equal(liberado.conflitos.length, 0);
    assert.equal(liberado.mensagemErro, null);
  });

  it('suporta vínculo manual por parentId e recalcula classificação e divergência de valor', () => {
    const pidAlvo = criarParentId('venda_manual', '2026-07');
    const candidatos: RegistroPaiCandidato[] = [
      {
        parentId: pidAlvo,
        vendaId: 'venda_manual',
        mesChave: '2026-07',
        descricao: 'Contrato Especial (1/2)',
        cliente: 'Cliente Especial',
        valorPrevisto: 800,
        dataVencimento: '2026-07-10',
        parcelaAtual: 1,
        parcelaTotal: 2,
        quitado: false,
      },
    ];

    const resSemManual = conciliarItensPdfComCandidatos(
      [
        {
          id: 'sem_match',
          description: 'Lançamento Genérico Desconhecido',
          amount: 800,
          paymentDate: '2026-07-10',
        },
      ],
      candidatos
    );
    assert.equal(resSemManual.itens[0].classificacao, 'SEM_VINCULO');
    assert.deepEqual(obterSelecaoPadraoConciliacao(resSemManual.itens), []);

    const resComManual = conciliarItensPdfComCandidatos(
      [
        {
          id: 'sem_match',
          description: 'Lançamento Genérico Desconhecido',
          amount: 800,
          paymentDate: '2026-07-10',
        },
      ],
      candidatos,
      { vinculosManuais: { sem_match: pidAlvo } }
    );
    assert.equal(resComManual.itens[0].vinculoManual, true);
    assert.equal(resComManual.itens[0].parentId, pidAlvo);
    assert.equal(resComManual.itens[0].classificacao, 'BAIXA_TOTAL');
    assert.equal(resComManual.itens[0].acaoRecomendada, 'QUITAR_PARCELA');
    assert.equal(resComManual.itens[0].temDivergenciaValor, false);
    assert.deepEqual(obterSelecaoPadraoConciliacao(resComManual.itens), ['sem_match']);
  });
});
