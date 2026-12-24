import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  montarDadosRelatorioPagamentoEmpresa,
  type ItemRelatorioPagamentoEmpresa,
} from '../src/utils/relatorioPagamentoEmpresaPdf.ts';

const normalizarMoeda = (valor: string): string => valor.replace(/\u00a0/g, ' ');

describe('montarDadosRelatorioPagamentoEmpresa (layout APEX Recebimentos)', () => {
  it('monta as 13 colunas, período por extenso, Venda vs Recorrência e Relatório (Nº / Data)', () => {
    const itens: ItemRelatorioPagamentoEmpresa[] = [
      {
        vendedorNome: 'Carlos Silva',
        cliente: 'Empresa Alpha Ltda',
        pac: '1000452111',
        administradoraNome: 'Âncora',
        dataVenda: '2026-12-05',
        dataVencimento: '2026-12-15',
        valorCota: 100000,
        valorParcela: 2500,
        tabela: 'Linear',
        percentualEfetivo: 1.25,
        statusParcela: 'Paga',
        situacaoRecebimento: 'Recebida',
        numeroRelatorio: 'REL-001',
        dataRelatorio: '2026-12-20',
        parcelaLabel: '1/4',
        parcelaIndex: 1,
        valorComissaoEmpresa: 1250,
      },
      {
        vendedorNome: 'Maria Souza',
        cliente: 'Cliente Beta',
        administradoraNome: 'Embracon',
        dataVenda: '2026-10-10',
        dataVencimento: '2026-12-20',
        valorCota: 200000,
        valorParcela: 5000,
        tabela: 'Escalonada',
        percentualEfetivo: 1.5,
        statusParcela: 'A vencer',
        situacaoRecebimento: 'A receber',
        numeroRelatorio: 'REL-002',
        parcelaLabel: '3/5',
        valorComissaoEmpresa: 3000,
      },
      {
        vendedorNome: 'João Lima',
        cliente: 'Cliente Gama',
        pac: '3000112233',
        dataVenda: '10/12/2026',
        dataVencimento: '22/12/2026',
        valorCota: 80000,
        valorParcela: 1600,
        tabela: 'Padrão',
        statusParcela: 'Paga',
        situacaoRecebimento: 'Recebida',
        dataRelatorio: '2026-12-24',
        parcelaLabel: '1/10',
        valorComissaoEmpresa: 800,
      },
    ];

    const dados = montarDadosRelatorioPagamentoEmpresa(
      itens,
      {
        empresaNome: 'Auralyx',
        competencia: '2026-12',
      },
      new Date(2026, 11, 24)
    );

    assert.equal(dados.titulo, 'APEX · Auralyx');
    assert.equal(dados.mesAnoFormatado, 'Dezembro/2026');
    assert.equal(dados.competenciaISO, '2026-12');
    assert.equal(
      dados.subtitulo,
      'Relatório de Previsão de Recebimentos  |  Período: Dezembro/2026'
    );
    assert.equal(dados.nomeArquivo, 'Auralyx_recebimentos_Dez26_24-12.pdf');

    assert.equal(dados.totalParcelas, 3);
    assert.equal(dados.totalCredito, 380000);
    assert.equal(dados.totalComissoes, 5050);
    assert.equal(dados.temImposto, false);
    assert.equal(dados.totalImposto, 0);
    assert.equal(dados.totalComissaoLiquida, 5050);

    assert.equal(dados.headers.length, 13);
    assert.deepEqual(dados.headers, [
      'Cliente / PAC',
      'Administradora',
      'Vendedor',
      'Data\nVenda',
      'Vencimento',
      'Valor da\nCota',
      'Parcela',
      'Tabela',
      'Status\nParcela',
      'Recebimento',
      'Relatório\n(Nº / Data)',
      'Parcela\nNº',
      'Comissão',
    ]);

    assert.deepEqual(
      dados.rows[0].map((col, idx) => ([5, 6, 12].includes(idx) ? normalizarMoeda(col) : col)),
      [
        'Empresa Alpha Ltda\nPAC: 1000452111\n(Venda)',
        'Âncora',
        'Carlos Silva',
        '05/12/2026',
        '15/12/2026',
        'R$ 100.000,00',
        'R$ 2.500,00',
        'Linear\n1,25%',
        'Paga',
        'Recebida',
        'Nº REL-001\n20/12/2026',
        '1/4',
        'R$ 1.250,00',
      ]
    );

    assert.deepEqual(
      dados.rows[1].map((col, idx) => ([5, 6, 12].includes(idx) ? normalizarMoeda(col) : col)),
      [
        'Cliente Beta\n(Recorrência)',
        'Embracon',
        'Maria Souza',
        '10/10/2026',
        '20/12/2026',
        'R$ 200.000,00',
        'R$ 5.000,00',
        'Escalonada\n1,50%',
        'A vencer',
        'A receber',
        'Nº REL-002',
        '3/5',
        'R$ 3.000,00',
      ]
    );

    assert.deepEqual(
      dados.kpis.map((kpi) => ({ ...kpi, valor: normalizarMoeda(kpi.valor) })),
      [
        { label: 'TOTAL DE PARCELAS', valor: '3' },
        { label: 'VALOR TOTAL DO CRÉDITO', valor: 'R$ 380.000,00' },
        { label: 'COMISSÕES A RECEBER', valor: 'R$ 5.050,00' },
      ]
    );

    // Data de venda DD/MM/YYYY no mês da competência com parcela 1/10 também é Venda
    assert.equal(dados.rows[2][0], 'Cliente Gama\nPAC: 3000112233\n(Venda)');
    assert.equal(dados.rows[2][1], '—');
    assert.equal(dados.rows[2][7], 'Padrão');
    assert.equal(dados.rows[2][10], '24/12/2026');
  });

  it('calcula imposto e líquido a receber quando percentualImposto > 0', () => {
    const itens: ItemRelatorioPagamentoEmpresa[] = [
      {
        vendedorNome: 'Ana Lima',
        cliente: 'Cliente Imposto',
        administradoraNome: 'Porto',
        dataVenda: '2026-08-01',
        dataVencimento: '2026-12-10',
        valorCota: 150000,
        valorParcela: 3000,
        tabela: 'Normal',
        statusParcela: 'Paga',
        situacaoRecebimento: 'Recebida',
        parcelaLabel: '5/10',
        valorComissaoEmpresa: 1500,
      },
      {
        vendedorNome: 'Bruno',
        cliente: 'Cliente 2',
        dataVenda: '2026-09-01',
        dataVencimento: '2026-12-15',
        valorCota: 50000,
        valorParcela: 1000,
        tabela: 'Normal',
        statusParcela: 'Paga',
        situacaoRecebimento: 'Recebida',
        parcelaLabel: '4/10',
        valorComissaoEmpresa: 500,
      },
    ];

    const dados = montarDadosRelatorioPagamentoEmpresa(
      itens,
      {
        empresaNome: 'Filial Sul',
        periodoReferencia: '12/2026',
        percentualImposto: 15,
      },
      new Date(2026, 11, 24)
    );

    assert.equal(dados.mesAnoFormatado, 'Dezembro/2026');
    assert.equal(dados.competenciaISO, '2026-12');
    assert.equal(dados.totalComissoes, 2000);
    assert.equal(dados.aliquotaImposto, 15);
    assert.equal(dados.totalImposto, 300);
    assert.equal(dados.temImposto, true);
    assert.equal(dados.totalComissaoLiquida, 1700);
    assert.equal(dados.nomeArquivo, 'Filial_Sul_recebimentos_Dez26_24-12.pdf');
    assert.deepEqual(
      dados.kpis.map((kpi) => ({ ...kpi, valor: normalizarMoeda(kpi.valor) })),
      [
        { label: 'PARCELAS', valor: '2' },
        { label: 'CRÉDITO TOTAL', valor: 'R$ 200.000,00' },
        { label: 'COMISSÃO BRUTA', valor: 'R$ 2.000,00' },
        { label: 'IMPOSTO (15%)', valor: '- R$ 300,00' },
        { label: 'LÍQUIDO A RECEBER', valor: 'R$ 1.700,00' },
      ]
    );
  });

  it('formata todos os valores monetários com 2 casas decimais, percentual 3.5 como 3,50% e parcelaLabel 1/8', () => {
    const itens: ItemRelatorioPagamentoEmpresa[] = [
      {
        vendedorNome: 'Vendedor 1',
        cliente: 'Cliente Principal',
        pac: '1000999001',
        administradoraNome: 'Âncora',
        dataVenda: '2026-12-03',
        dataVencimento: '2026-12-15',
        valorCota: 140000,
        valorParcela: 996.38,
        tabela: 'Tabela Auralyx',
        percentualEfetivo: 3.5,
        statusParcela: 'Paga',
        situacaoRecebimento: 'Recebida',
        numeroRelatorio: 'REL-2026-12',
        dataRelatorio: '2026-12-20',
        parcelaLabel: '1/8',
        parcelaIndex: 1,
        valorComissaoEmpresa: 613.2,
      },
      {
        vendedorNome: 'Vendedor 2',
        cliente: 'Cliente Secundário',
        administradoraNome: 'Âncora',
        dataVenda: '2026-11-10',
        dataVencimento: '2026-12-18',
        valorCota: 70000,
        valorParcela: 498.19,
        tabela: 'Tabela Auralyx',
        percentualEfetivo: 3.5,
        statusParcela: 'Paga',
        situacaoRecebimento: 'Recebida',
        parcelaLabel: '2/8',
        parcelaIndex: 2,
        valorComissaoEmpresa: 306.6,
      },
    ];

    const dados = montarDadosRelatorioPagamentoEmpresa(
      itens,
      {
        empresaNome: 'Auralyx',
        competencia: '2026-12',
        percentualImposto: 6,
      },
      new Date(2026, 11, 24)
    );

    // KPIs com 2 casas decimais (,00, ,80, ,19, ,61)
    const kpisNormalizados = dados.kpis.map((kpi) => ({
      ...kpi,
      valor: normalizarMoeda(kpi.valor),
    }));
    assert.deepEqual(kpisNormalizados, [
      { label: 'PARCELAS', valor: '2' },
      { label: 'CRÉDITO TOTAL', valor: 'R$ 210.000,00' },
      { label: 'COMISSÃO BRUTA', valor: 'R$ 919,80' },
      { label: 'IMPOSTO (6%)', valor: '- R$ 55,19' },
      { label: 'LÍQUIDO A RECEBER', valor: 'R$ 864,61' },
    ]);

    for (const kpi of kpisNormalizados.slice(1)) {
      assert.match(kpi.valor, /,\d{2}$/);
    }

    // Valor da Cota (col 5), Parcela (col 6), Tabela (col 7), Parcela Nº (col 11), Comissão (col 12)
    assert.equal(normalizarMoeda(dados.rows[0][5]), 'R$ 140.000,00');
    assert.equal(normalizarMoeda(dados.rows[0][6]), 'R$ 996,38');
    assert.equal(dados.rows[0][7], 'Tabela Auralyx\n3,50%');
    assert.equal(dados.rows[0][11], '1/8');
    assert.equal(normalizarMoeda(dados.rows[0][12]), 'R$ 613,20');

    assert.equal(normalizarMoeda(dados.rows[1][5]), 'R$ 70.000,00');
    assert.equal(normalizarMoeda(dados.rows[1][6]), 'R$ 498,19');
    assert.equal(dados.rows[1][7], 'Tabela Auralyx\n3,50%');
    assert.equal(dados.rows[1][11], '2/8');
    assert.equal(normalizarMoeda(dados.rows[1][12]), 'R$ 306,60');

    for (const row of dados.rows) {
      assert.match(normalizarMoeda(row[5]), /^R\$ [\d.]+,\d{2}$/);
      assert.match(normalizarMoeda(row[6]), /^R\$ [\d.]+,\d{2}$/);
      assert.match(normalizarMoeda(row[12]), /^R\$ [\d.]+,\d{2}$/);
    }
  });

  it('trata fallback de período, datas vazias/ISO com hora, relatório ausente e filtros no nome do arquivo', () => {
    const itens: ItemRelatorioPagamentoEmpresa[] = [
      {
        vendedorNome: '',
        cliente: 'Cliente Sem Extras',
        dataVenda: '',
        dataVencimento: '2026-03-09T12:00:00.000Z',
        valorCota: 60000,
        valorParcela: 1200,
        tabela: '',
        percentualEfetivo: 0,
        statusParcela: 'Paga',
        situacaoRecebimento: 'Recebida',
        parcelaLabel: '1/1',
        valorComissaoEmpresa: 600,
      },
    ];

    const dados = montarDadosRelatorioPagamentoEmpresa(
      itens,
      {
        empresaNome: 'São José & Cia!',
        periodoReferencia: '03/2026',
        filtrosStr: 'Administradora: Âncora',
      },
      new Date(2026, 2, 5)
    );

    assert.equal(dados.mesAnoFormatado, 'Março/2026');
    assert.equal(dados.nomeArquivo, 'Sao_Jose_Cia_recebimentos_Mar26_05-03_administradora_ancora.pdf');
    assert.equal(dados.rows[0][0], 'Cliente Sem Extras\n(Recorrência)');
    assert.equal(dados.rows[0][2], '—');
    assert.equal(dados.rows[0][3], '—');
    assert.equal(dados.rows[0][4], '09/03/2026');
    assert.equal(dados.rows[0][7], '—');
    assert.equal(dados.rows[0][10], '—');
  });
});
