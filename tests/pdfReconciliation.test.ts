import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import type { BaixaParcialParcela, LancamentoVenda } from '../src/types/index.ts';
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
  aplicarBaixaNoSnapshot,
  calcularSnapshotTabelaFilha,
  conciliarItensPdfComCandidatos,
  conciliarItensPdfComVendas,
  construirMapaTabelaFilha,
  criarBaixaParcialDoItem,
  criarParentId,
  detectarDuplicidadeFilha,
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

  it('cruza 2/4 exclusivamente com 2/4 e 3/4 exclusivamente com 3/4, preservando snapshots isolados da tabela filha', () => {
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

    // Parcela 2/4 já possui uma baixa parcial de R$ 400 na tabela filha; parcela 3/4 tem R$ 0
    const baixasExternas: BaixaParcialParcela[] = [
      {
        id: 'bx_p2_1',
        parentId: parent2,
        vendaId: 'venda_alpha',
        mesChave: '2026-02',
        valor: 400,
        dataPagamento: '2026-02-10',
        efetivado: true,
        status: 'Paga',
      },
    ];

    // Mesmo PDF com 2/4 e 3/4 tendo mesma descrição base, mesmo cliente e MESMO valor (R$ 600)
    const itensPdf: ItemPdfEntrada[] = [
      {
        id: 'pdf_2_de_4',
        description: 'Contrato Alpha (2/4)',
        contactName: 'Empresa Alpha Ltda',
        amount: 600,
        paymentDate: '2026-03-20',
      },
      {
        id: 'pdf_3_de_4',
        description: 'Contrato Alpha (3/4)',
        contactName: 'Empresa Alpha Ltda',
        amount: 600,
        paymentDate: '2026-03-20',
      },
    ];

    const resultado = conciliarItensPdfComCandidatos(itensPdf, candidatos, {
      baixasParciaisExternas: baixasExternas,
    });

    assert.equal(resultado.itens.length, 2);

    const res2 = resultado.itens.find((i) => i.itemId === 'pdf_2_de_4')!;
    const res3 = resultado.itens.find((i) => i.itemId === 'pdf_3_de_4')!;

    assert.equal(res2.parentId, parent2);
    assert.equal(res2.snapshot?.parentId, parent2);
    assert.equal(res2.snapshot?.qtdBaixasFilhas, 1);
    assert.equal(res2.snapshot?.realizadoEfetivo, 400);
    assert.equal(res2.snapshot?.saldoRestante, 600);
    assert.equal(res2.classificacao, 'BAIXA_TOTAL');
    assert.equal(res2.acaoRecomendada, 'QUITAR_PARCELA');

    assert.equal(res3.parentId, parent3);
    assert.equal(res3.snapshot?.parentId, parent3);
    assert.equal(res3.snapshot?.qtdBaixasFilhas, 0);
    assert.equal(res3.snapshot?.realizadoEfetivo, 0);
    assert.equal(res3.snapshot?.saldoRestante, 1000);
    assert.equal(res3.classificacao, 'BAIXA_PARCIAL');
    assert.equal(res3.acaoRecomendada, 'CRIAR_BAIXA_PARCIAL');

    // Ambas devem vir pré-selecionadas e passar na validação de confirmação simultânea
    assert.deepEqual(resultado.selecaoPadraoIds, ['pdf_2_de_4', 'pdf_3_de_4']);
    const validacao = validarSelecaoConfirmacao([res2, res3]);
    assert.equal(validacao.valido, true);
    assert.equal(validacao.conflitos.length, 0);
  });

  it('funciona igualmente no fluxo real com LancamentoVenda[] (conciliarItensPdfComVendas)', () => {
    const venda = criarVendaParcelada4x();
    const parent2 = criarParentId(venda.id, '2026-02');
    const parent3 = criarParentId(venda.id, '2026-03');

    const baixas: BaixaParcialParcela[] = [
      {
        id: 'bx_venda_p2',
        parentId: parent2,
        vendaId: venda.id,
        mesChave: '2026-02',
        valor: 400,
        dataPagamento: '2026-02-12',
        efetivado: true,
        status: 'Paga',
      },
    ];

    const itensPdf: ItemPdfEntrada[] = [
      {
        id: 'ancora_p2',
        descricao: 'COMISSÃO S/ VENDAS',
        contrato: '1000452111',
        parcela: 2,
        valorComissao: 600,
        amount: 600,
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

    const resultado = conciliarItensPdfComVendas(itensPdf, [venda], {
      baixasParciaisExternas: baixas,
    });

    const r2 = resultado.itens.find((i) => i.itemId === 'ancora_p2')!;
    const r3 = resultado.itens.find((i) => i.itemId === 'ancora_p3')!;

    assert.equal(r2.parentId, parent2);
    assert.equal(r2.classificacao, 'BAIXA_TOTAL');
    assert.equal(r2.snapshot?.saldoRestante, 600);

    assert.equal(r3.parentId, parent3);
    assert.equal(r3.classificacao, 'BAIXA_TOTAL');
    assert.equal(r3.snapshot?.qtdBaixasFilhas, 0);
    assert.equal(r3.snapshot?.saldoRestante, 1000);
  });
});

describe('2. Parcela com baixa parcial prévia na tabela filha (pai R$ 1.000, filha R$ 400, saldo R$ 600)', () => {
  const parentId = criarParentId('venda_beta', '2026-05');
  const candidatoBase: RegistroPaiCandidato = {
    parentId,
    vendaId: 'venda_beta',
    mesChave: '2026-05',
    descricao: 'Contrato Beta (2/4)',
    cliente: 'Cliente Beta',
    valorPrevisto: 1000,
    dataVencimento: '2026-05-15',
    parcelaAtual: 2,
    parcelaTotal: 4,
    quitado: false,
  };

  const baixasPrevias: BaixaParcialParcela[] = [
    {
      id: 'bx_beta_1',
      parentId,
      vendaId: 'venda_beta',
      mesChave: '2026-05',
      valor: 400,
      dataPagamento: '2026-05-05',
      efetivado: true,
      status: 'Paga',
    },
    // Baixa estornada/não efetivada NÃO deve compor o realizado
    {
      id: 'bx_beta_estornada',
      parentId,
      vendaId: 'venda_beta',
      mesChave: '2026-05',
      valor: 200,
      dataPagamento: '2026-05-06',
      efetivado: true,
      status: 'Estornada',
    },
    {
      id: 'bx_beta_inativa',
      parentId,
      vendaId: 'venda_beta',
      mesChave: '2026-05',
      valor: 150,
      dataPagamento: '2026-05-07',
      efetivado: false,
      status: 'Paga',
    },
  ];

  it('classifica PDF com R$ 600 como BAIXA_TOTAL (quita saldo restante)', () => {
    const res = conciliarItensPdfComCandidatos(
      [
        {
          id: 'pdf_600',
          description: 'Contrato Beta (2/4)',
          contactName: 'Cliente Beta',
          amount: 600,
          paymentDate: '2026-05-15',
        },
      ],
      [candidatoBase],
      { baixasParciaisExternas: baixasPrevias }
    );

    const item = res.itens[0];
    assert.equal(item.parentId, parentId);
    assert.equal(item.snapshot?.valorPai, 1000);
    assert.equal(item.snapshot?.qtdBaixasFilhas, 1);
    assert.equal(item.snapshot?.pagoNasFilhas, 400);
    assert.equal(item.snapshot?.realizadoEfetivo, 400);
    assert.equal(item.snapshot?.saldoRestante, 600);
    assert.equal(item.snapshot?.quitado, false);
    assert.equal(item.classificacao, 'BAIXA_TOTAL');
    assert.equal(item.acaoRecomendada, 'QUITAR_PARCELA');
    assert.equal(item.preSelecionar, true);
  });

  it('classifica PDF com R$ 250 como BAIXA_PARCIAL', () => {
    const res = conciliarItensPdfComCandidatos(
      [
        {
          id: 'pdf_250',
          description: 'Contrato Beta (2/4)',
          contactName: 'Cliente Beta',
          amount: 250,
          paymentDate: '2026-05-15',
        },
      ],
      [candidatoBase],
      { baixasParciaisExternas: baixasPrevias }
    );

    const item = res.itens[0];
    assert.equal(item.parentId, parentId);
    assert.equal(item.snapshot?.saldoRestante, 600);
    assert.equal(item.classificacao, 'BAIXA_PARCIAL');
    assert.equal(item.acaoRecomendada, 'CRIAR_BAIXA_PARCIAL');
    assert.equal(item.preSelecionar, true);
  });

  it('recalcula snapshot ao vivo via aplicarBaixaNoSnapshot e isola parentId', () => {
    const snapInicial = calcularSnapshotTabelaFilha({
      parentId,
      valorPai: 1000,
      baixas: baixasPrevias,
    });
    assert.equal(snapInicial.saldoRestante, 600);

    // Baixa de outro parentId não pode contaminar este snapshot
    const baixaOutroPai = criarBaixaParcialDoItem({
      parentId: criarParentId('venda_beta', '2026-06'),
      valor: 600,
      dataPagamento: '2026-05-15',
    });
    const snapInalterado = aplicarBaixaNoSnapshot(snapInicial, baixaOutroPai);
    assert.equal(snapInalterado.saldoRestante, 600);
    assert.equal(snapInalterado.qtdBaixasFilhas, 1);

    // Aplica R$ 250 -> saldo vai para R$ 350
    const baixa250 = criarBaixaParcialDoItem({
      id: 'bx_beta_2',
      parentId,
      valor: 250,
      dataPagamento: '2026-05-15',
    });
    const snapApos250 = aplicarBaixaNoSnapshot(snapInicial, baixa250);
    assert.equal(snapApos250.qtdBaixasFilhas, 2);
    assert.equal(snapApos250.realizadoEfetivo, 650);
    assert.equal(snapApos250.saldoRestante, 350);
    assert.equal(snapApos250.quitado, false);

    // Aplica R$ 350 -> saldo zera e quita
    const baixa350 = criarBaixaParcialDoItem({
      id: 'bx_beta_3',
      parentId,
      valor: 350,
      dataPagamento: '2026-05-20',
    });
    const snapQuitado = aplicarBaixaNoSnapshot(snapApos250, baixa350);
    assert.equal(snapQuitado.qtdBaixasFilhas, 3);
    assert.equal(snapQuitado.realizadoEfetivo, 1000);
    assert.equal(snapQuitado.saldoRestante, 0);
    assert.equal(snapQuitado.quitado, true);
  });

  it('construirMapaTabelaFilha deduplica baixas por id entre JSONB e tabela externa e ordena cronologicamente', () => {
    const venda = criarVendaParcelada4x();
    const pid = criarParentId(venda.id, '2026-02');
    const bx1: BaixaParcialParcela = {
      id: 'bx_dup_1',
      parentId: pid,
      vendaId: venda.id,
      mesChave: '2026-02',
      valor: 300,
      dataPagamento: '2026-02-15',
      efetivado: true,
      status: 'Paga',
    };
    const bx0: BaixaParcialParcela = {
      id: 'bx_earlier',
      parentId: pid,
      vendaId: venda.id,
      mesChave: '2026-02',
      valor: 100,
      dataPagamento: '2026-02-05',
      efetivado: true,
      status: 'Paga',
    };
    venda.projecaoMensal['2026-02'].baixasParciais = [bx1];

    const mapa = construirMapaTabelaFilha([venda], [bx1, bx0]);
    const snap = mapa.get(pid)!;
    assert.equal(snap.qtdBaixasFilhas, 2);
    assert.equal(snap.pagoNasFilhas, 400);
    assert.equal(snap.saldoRestante, 600);
    assert.deepEqual(
      snap.filhas.map((f) => f.id),
      ['bx_earlier', 'bx_dup_1']
    );
  });
});

describe('3. Detecção de duplicidade na tabela filha (tolerância R$ 0,05 e ±3 dias)', () => {
  const parentId = criarParentId('venda_gamma', '2026-05');
  const candidato: RegistroPaiCandidato = {
    parentId,
    vendaId: 'venda_gamma',
    mesChave: '2026-05',
    descricao: 'Contrato Gamma (1/3)',
    cliente: 'Cliente Gamma',
    valorPrevisto: 1000,
    dataVencimento: '2026-05-10',
    parcelaAtual: 1,
    parcelaTotal: 3,
    quitado: false,
  };

  const baixaExistente: BaixaParcialParcela = {
    id: 'bx_gamma_1',
    parentId,
    vendaId: 'venda_gamma',
    mesChave: '2026-05',
    valor: 400,
    dataPagamento: '2026-05-10',
    efetivado: true,
    status: 'Paga',
  };

  it('marca como JA_LIQUIDADO com duplicidadeFilha=true quando valor ±0,05 e data ±3 dias', () => {
    const casosDuplicados = [
      { id: 'exato', amount: 400.0, paymentDate: '2026-05-10' },
      { id: 'limite_superior', amount: 400.05, paymentDate: '2026-05-13' },
      { id: 'limite_inferior', amount: 399.95, paymentDate: '2026-05-07' },
    ];

    for (const caso of casosDuplicados) {
      const res = conciliarItensPdfComCandidatos(
        [
          {
            id: caso.id,
            description: 'Contrato Gamma (1/3)',
            contactName: 'Cliente Gamma',
            amount: caso.amount,
            paymentDate: caso.paymentDate,
          },
        ],
        [candidato],
        { baixasParciaisExternas: [baixaExistente] }
      );

      const item = res.itens[0];
      assert.equal(item.classificacao, 'JA_LIQUIDADO', `Falhou para caso ${caso.id}`);
      assert.equal(item.duplicidadeFilha, true, `duplicidadeFilha esperado true em ${caso.id}`);
      assert.equal(item.baixaDuplicada?.id, 'bx_gamma_1');
      assert.equal(item.acaoRecomendada, 'NENHUMA');
      assert.equal(item.preSelecionar, false);
      assert.deepEqual(res.selecaoPadraoIds, []);
    }
  });

  it('NÃO marca duplicidade quando fora da tolerância de data (>3 dias) ou de valor (>R$ 0,05)', () => {
    const resDataLonge = conciliarItensPdfComCandidatos(
      [
        {
          id: 'data_longe',
          description: 'Contrato Gamma (1/3)',
          contactName: 'Cliente Gamma',
          amount: 400.0,
          paymentDate: '2026-05-14', // +4 dias
        },
      ],
      [candidato],
      { baixasParciaisExternas: [baixaExistente] }
    );
    assert.equal(resDataLonge.itens[0].duplicidadeFilha, false);
    assert.equal(resDataLonge.itens[0].classificacao, 'BAIXA_PARCIAL');

    const resValorLonge = conciliarItensPdfComCandidatos(
      [
        {
          id: 'valor_longe',
          description: 'Contrato Gamma (1/3)',
          contactName: 'Cliente Gamma',
          amount: 400.06, // +0.06
          paymentDate: '2026-05-10',
        },
      ],
      [candidato],
      { baixasParciaisExternas: [baixaExistente] }
    );
    assert.equal(resValorLonge.itens[0].duplicidadeFilha, false);
    assert.equal(resValorLonge.itens[0].classificacao, 'BAIXA_PARCIAL');

    // Sem data no PDF não dispara falso positivo por padrão
    const snap = calcularSnapshotTabelaFilha({
      parentId,
      valorPai: 1000,
      baixas: [baixaExistente],
    });
    assert.equal(detectarDuplicidadeFilha(snap, 400, ''), null);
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
      // Registro não parcelado com MESMO valor, MESMA data e até mesmo nome/cliente!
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
      // Frações fora das regras 1 <= current <= total e 2 <= total <= 360
      'Contrato X 5/4',
      'Contrato X 0/4',
      'Contrato X 1/1',
      'Contrato X 1/361',
    ];

    for (const texto of falsosPositivos) {
      const parsed = parseInstallmentInfo({ description: texto });
      assert.equal(parsed, null, `NÃO deveria reconhecer parcela em "${texto}", mas obteve ${JSON.stringify(parsed)}`);
    }

    assert.equal(isValidInstallmentPair(2, 4), true);
    assert.equal(isValidInstallmentPair(5, 4), false);
    assert.equal(isValidInstallmentPair(1, 1), false);
    assert.equal(isValidInstallmentPair(1, 361), false);

    // Texto com data E parcela real simultaneamente deve extrair apenas a parcela real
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
    // Preserva código P-100-200
    assert.equal(normalizeContractBaseName('Contrato P-100-200'), 'contrato p 100 200');
  });
});

describe('6. Extras críticos: sanitização, atribuição 1-para-1, bloqueio mesmo parentId, vínculo manual e SQL', () => {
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
        description: 'Contrato X (3/4) - pagamento parcial',
        contactName: 'Cliente X',
        amount: 250,
        paymentDate: '2026-05-10',
      },
    ];

    const { itens, descartados } = sanitizarItensRelatorioPDF(rawItems);
    assert.equal(descartados, 5);
    assert.equal(itens.length, 2);
    assert.equal(itens[0].id, 'valido_1');
    assert.equal(itens[0].amount, 600);
    assert.equal(itens[1].id, 'valido_2');
    assert.equal(itens[1].isPartialPayment, true);

    // Via analisarTextoRelatorioPDF com mistura de linha negativa, zero e válida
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
    assert.equal(parsed.itens[0].installmentCurrent, 3);
    assert.equal(parsed.itens[0].installmentTotal, 4);
  });

  it('atribuição global 1-para-1 impede 2 linhas cheias no mesmo pai, mas permite baixas parciais cuja soma <= saldoRestante', () => {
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

    // Caso A: duas linhas de valor cheio R$ 1.000 -> apenas 1 reivindica o pai
    const resCheias = conciliarItensPdfComCandidatos(
      [
        { id: 'c1', description: 'Contrato Omega (1/2)', contactName: 'Cliente Omega', amount: 1000, paymentDate: '2026-06-10' },
        { id: 'c2', description: 'Contrato Omega (1/2)', contactName: 'Cliente Omega', amount: 1000, paymentDate: '2026-06-10' },
      ],
      [cand]
    );
    const vinculadasCheias = resCheias.itens.filter((i) => i.parentId === parentId);
    assert.equal(vinculadasCheias.length, 1);
    assert.equal(resCheias.itens.filter((i) => i.classificacao === 'SEM_VINCULO').length, 1);

    // Caso B: duas baixas parciais cuja soma (300 + 400 = 700) <= saldoRestante (1000) -> ambas vinculam
    const resParciaisOk = conciliarItensPdfComCandidatos(
      [
        { id: 'p1', description: 'Contrato Omega (1/2)', contactName: 'Cliente Omega', amount: 300, paymentDate: '2026-06-05', isPartialPayment: true },
        { id: 'p2', description: 'Contrato Omega (1/2)', contactName: 'Cliente Omega', amount: 400, paymentDate: '2026-06-10', isPartialPayment: true },
      ],
      [cand]
    );
    assert.equal(resParciaisOk.itens.filter((i) => i.parentId === parentId).length, 2);
    assert.equal(resParciaisOk.itens[0].classificacao, 'BAIXA_PARCIAL');
    assert.equal(resParciaisOk.itens[1].classificacao, 'BAIXA_PARCIAL');
    // Seleção padrão evita colisão de parentId no mesmo clique!
    assert.equal(resParciaisOk.selecaoPadraoIds.length, 1);

    // Caso C: duas baixas parciais cuja soma (600 + 600 = 1200) > saldoRestante (1000) -> apenas 1 reivindica o pai
    const resParciaisExcede = conciliarItensPdfComCandidatos(
      [
        { id: 'e1', description: 'Contrato Omega (1/2)', contactName: 'Cliente Omega', amount: 600, paymentDate: '2026-06-05', isPartialPayment: true },
        { id: 'e2', description: 'Contrato Omega (1/2)', contactName: 'Cliente Omega', amount: 600, paymentDate: '2026-06-10', isPartialPayment: true },
      ],
      [cand]
    );
    assert.equal(resParciaisExcede.itens.filter((i) => i.parentId === parentId).length, 1);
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

  it('suporta vínculo manual por parentId e recalcula classificação e seleção padrão', () => {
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
      [{ id: 'sem_match', description: 'Lançamento Genérico Desconhecido', amount: 300, paymentDate: '2026-07-10' }],
      candidatos
    );
    assert.equal(resSemManual.itens[0].classificacao, 'SEM_VINCULO');
    assert.deepEqual(obterSelecaoPadraoConciliacao(resSemManual.itens), []);

    const resComManual = conciliarItensPdfComCandidatos(
      [{ id: 'sem_match', description: 'Lançamento Genérico Desconhecido', amount: 300, paymentDate: '2026-07-10' }],
      candidatos,
      { vinculosManuais: { sem_match: pidAlvo } }
    );
    assert.equal(resComManual.itens[0].vinculoManual, true);
    assert.equal(resComManual.itens[0].parentId, pidAlvo);
    assert.equal(resComManual.itens[0].classificacao, 'BAIXA_PARCIAL');
    assert.equal(resComManual.itens[0].acaoRecomendada, 'CRIAR_BAIXA_PARCIAL');
    assert.deepEqual(obterSelecaoPadraoConciliacao(resComManual.itens), ['sem_match']);
  });

  it('valida diretrizes obrigatórias do SQL supabase/migrations/20261224_parcela_baixas_parciais.sql', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'supabase',
      'migrations',
      '20261224_parcela_baixas_parciais.sql'
    );
    assert.equal(fs.existsSync(sqlPath), true, 'Arquivo de migration SQL deve existir');
    const sql = fs.readFileSync(sqlPath, 'utf-8');

    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.parcela_baixas_parciais/i);
    assert.match(sql, /ALTER TABLE public\.parcela_baixas_parciais ENABLE ROW LEVEL SECURITY;/i);
    assert.match(sql, /GRANT SELECT ON public\.parcela_baixas_parciais TO anon;/i);
    assert.match(
      sql,
      /GRANT SELECT,\s*INSERT,\s*UPDATE,\s*DELETE ON public\.parcela_baixas_parciais TO authenticated;/i
    );
    assert.match(sql, /GRANT ALL ON public\.parcela_baixas_parciais TO service_role;/i);
    assert.match(sql, /ON public\.parcela_baixas_parciais\s*\(\s*parent_id,\s*data_pagamento\s*\)/i);
    assert.match(sql, /ON public\.parcela_baixas_parciais\s*\(\s*venda_id,\s*mes_chave\s*\)/i);
  });
});
