import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { formatarMoeda } from '../src/utils/formatters.ts';
import {
  montarDadosRelatorioPagamentoEmpresa,
  type ItemRelatorioPagamentoEmpresa,
} from '../src/utils/relatorioPagamentoEmpresaPdf.ts';

describe('montarDadosRelatorioPagamentoEmpresa', () => {
  it('calcula totais, cabeçalhos, percentual de comissão e valores monetários corretamente', () => {
    const itens: ItemRelatorioPagamentoEmpresa[] = [
      {
        vendedorNome: 'Carlos Silva',
        cliente: 'Empresa Alpha Ltda',
        pac: '1000452111',
        dataVenda: '2026-01-05',
        dataVencimento: '2026-03-15',
        valorCota: 100000,
        valorParcela: 2500,
        tabela: 'Linear',
        statusVenda: 'Ativo',
        parcelaLabel: '2/4',
        valorComissaoEmpresa: 1250,
        statusComissao: 'Recebida',
      },
      {
        vendedorNome: 'Maria Souza',
        cliente: 'Cliente Beta',
        pac: '2000889900',
        dataVenda: '2026-02-10',
        dataVencimento: '2026-03-20',
        valorCota: 200000,
        valorParcela: 5000,
        tabela: 'Escalonada',
        statusVenda: 'Contemplado',
        parcelaLabel: '1/5',
        valorComissaoEmpresa: 3000,
        statusComissao: 'A Pagar',
      },
    ];

    const dados = montarDadosRelatorioPagamentoEmpresa(itens, {
      empresaNome: 'Empresa Matriz',
      periodoReferencia: '03/2026',
    });

    assert.equal(dados.totalParcelas, 2);
    assert.equal(dados.totalCredito, 300000);
    assert.equal(dados.totalComissao, 4250);
    assert.equal(dados.titulo, 'Empresa Matriz - Relatório de Pagamento');
    assert.equal(dados.subtitulo, 'Período de Referência: 03/2026');
    assert.equal(dados.headers.length, 12);
    assert.deepEqual(dados.headers, [
      'Vendedor',
      'Cliente / PAC',
      'Data Venda',
      'Vencimento',
      'Valor da Cota',
      'Parcela',
      'Tabela',
      'Status Venda',
      'Parcela Nº',
      '% Comissão',
      'Valor Comissão',
      'Status',
    ]);

    assert.equal(dados.rows.length, 2);
    assert.deepEqual(dados.rows[0], [
      'Carlos Silva',
      'Empresa Alpha Ltda\nPAC: 1000452111',
      '05/01/2026',
      '15/03/2026',
      formatarMoeda(100000),
      formatarMoeda(2500),
      'Linear',
      'Ativo',
      '2/4',
      '1,25%',
      formatarMoeda(1250),
      'Recebida',
    ]);
    assert.equal(dados.rows[1][9], '1,50%');
  });

  it('usa fallback de Contrato quando não houver PAC e trata valorCota <= 0 no percentual', () => {
    const itens: ItemRelatorioPagamentoEmpresa[] = [
      {
        vendedorNome: '',
        cliente: 'Cliente Sem PAC',
        contrato: 'CTR-9876',
        dataVenda: '2026-03-01',
        dataVencimento: '2026-03-25',
        valorCota: 0,
        valorParcela: 1000,
        tabela: '',
        statusVenda: '',
        parcelaLabel: '',
        valorComissaoEmpresa: 500,
        statusComissao: '',
      },
      {
        vendedorNome: 'Ana Lima',
        cliente: 'Cliente Sem Ref',
        valorCota: 50000,
        valorParcela: 1200,
        tabela: 'Padrão',
        statusVenda: 'Ativo',
        parcelaLabel: '3/10',
        valorComissaoEmpresa: 625,
        statusComissao: 'A Pagar',
      },
    ];

    const dados = montarDadosRelatorioPagamentoEmpresa(itens, {
      empresaNome: 'Filial Sul',
      periodoReferencia: '03/2026',
    });

    assert.equal(dados.rows[0][0], '—');
    assert.equal(dados.rows[0][1], 'Cliente Sem PAC\nContrato: CTR-9876');
    assert.equal(dados.rows[0][6], '—');
    assert.equal(dados.rows[0][7], '—');
    assert.equal(dados.rows[0][8], '—');
    assert.equal(dados.rows[0][9], '—');
    assert.equal(dados.rows[0][11], '—');

    assert.equal(dados.rows[1][1], 'Cliente Sem Ref');
    assert.equal(dados.rows[1][9], '1,25%');
  });

  it('trata datas defensivamente (DD/MM/YYYY, YYYY-MM-DD, ISO com hora e vazio)', () => {
    const itens: ItemRelatorioPagamentoEmpresa[] = [
      {
        vendedorNome: 'João',
        cliente: 'Cliente Datas',
        pac: '123',
        dataVenda: '12/03/2026',
        dataVencimento: '2026-04-18T00:00:00.000Z',
        valorCota: 80000,
        valorParcela: 1600,
        tabela: 'Normal',
        statusVenda: 'Ativo',
        parcelaLabel: '1/2',
        valorComissaoEmpresa: 800,
        statusComissao: 'Paga',
      },
      {
        vendedorNome: 'Pedro',
        cliente: 'Cliente Sem Datas',
        dataVenda: '',
        dataVencimento: undefined,
        valorCota: 40000,
        valorParcela: 800,
        tabela: 'Normal',
        statusVenda: 'Ativo',
        parcelaLabel: '1/1',
        valorComissaoEmpresa: 400,
        statusComissao: 'A Pagar',
      },
    ];

    const dados = montarDadosRelatorioPagamentoEmpresa(itens, {
      empresaNome: 'Matriz',
      periodoReferencia: '04/2026',
    });

    assert.equal(dados.rows[0][2], '12/03/2026');
    assert.equal(dados.rows[0][3], '18/04/2026');
    assert.equal(dados.rows[1][2], '—');
    assert.equal(dados.rows[1][3], '—');
  });

  it('sanitiza nome do arquivo com slug da empresa e período e monta subtítulo completo', () => {
    const dados = montarDadosRelatorioPagamentoEmpresa([], {
      empresaNome: 'São José & Associados S/A!',
      periodoReferencia: 'Março/2026',
      administradoraNome: 'Âncora Consórcios',
      numeroRelatorio: 'REL-2026-009',
      notaFiscal: 'NF-1234',
      isEmpresaFilha: true,
    });

    assert.equal(
      dados.nomeArquivo,
      'sao_jose_associados_s_a_relatorio_pagamento_marco_2026.pdf'
    );
    assert.equal(
      dados.subtitulo,
      'Período de Referência: Março/2026 | Administradora: Âncora Consórcios | Relatório: REL-2026-009 | NF: NF-1234'
    );
    assert.equal(dados.totalParcelas, 0);
    assert.equal(dados.totalCredito, 0);
    assert.equal(dados.totalComissao, 0);
  });
});
