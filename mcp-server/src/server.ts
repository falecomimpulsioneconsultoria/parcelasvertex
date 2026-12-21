import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  createSystemAdminContext,
  isAdministradoraVisivelParaUsuario,
  isClienteVisivelParaUsuario,
  isEmpresaPermitida,
  isVendaVisivelParaUsuario,
  matchesVendedorContext,
  type McpUserContext,
} from './auth.js';
import {
  fetchAdministradoras,
  fetchClientes,
  fetchCrmEtapas,
  fetchCrmInteracoes,
  fetchCrmOportunidades,
  fetchCrmTarefas,
  fetchEmpresas,
  fetchRegrasFilha,
  fetchRegrasMaster,
  fetchVendas,
  fetchVendedores,
  saveCliente,
  saveCrmInteracao,
  saveCrmOportunidade,
  saveCrmTarefa,
  saveVenda,
  saveVendedor,
  type Cliente,
  type CrmDirecaoInteracao,
  type CrmInteracao,
  type CrmOportunidade,
  type CrmPrioridadeTarefa,
  type CrmStatusOportunidade,
  type CrmStatusTarefa,
  type CrmTarefa,
  type CrmTemperatura,
  type CrmTipoInteracao,
  type CrmTipoTarefa,
  type LancamentoVenda,
  type MesProjecao,
  type ProjecaoMensalType,
  type SegmentoType,
  type StatusCliente,
  type StatusComissao,
  type StatusParcela,
  type StatusPosVenda,
  type TipoTabela,
  type Vendedor,
} from './supabaseClient.js';

const SERVER_NAME = 'gestao-de-parcelas-mcp';
const SERVER_VERSION = '2.2.0';

function okJson(data: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function failText(message: string) {
  return {
    isError: true,
    content: [
      {
        type: 'text' as const,
        text: message,
      },
    ],
  };
}

function round2(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function normalizeText(value?: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function gerarId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function calcularGradePercentuais(params: {
  qtdParcelas: number;
  tipoTabela: TipoTabela;
  percentualComissao: number;
  percentualAdesao?: number;
  percentualMensal?: number;
  percentuaisParcelas?: number[];
}): number[] {
  const {
    qtdParcelas,
    tipoTabela,
    percentualComissao,
    percentualAdesao,
    percentualMensal,
    percentuaisParcelas,
  } = params;

  if (Array.isArray(percentuaisParcelas) && percentuaisParcelas.length > 0) {
    return Array.from({ length: qtdParcelas }, (_, i) => Number(percentuaisParcelas[i] ?? 0));
  }

  if (tipoTabela === 'Adesão') {
    const pAdesao = percentualAdesao ?? 0;
    const pMensal = percentualMensal ?? Math.max(0, percentualComissao - pAdesao);
    const restantes = Math.max(1, qtdParcelas - 1);
    const mensalPorParcela = pMensal / restantes;
    return Array.from({ length: qtdParcelas }, (_, i) => (i === 0 ? pAdesao : mensalPorParcela));
  }

  const linear = qtdParcelas > 0 ? percentualComissao / qtdParcelas : 0;
  return Array.from({ length: qtdParcelas }, () => linear);
}

function adicionarMesesISO(dataISO: string, meses: number): string {
  const [ano, mes, dia] = dataISO.split('-').map(Number);
  const base = new Date(ano, (mes || 1) - 1 + meses, 1);
  const ultimoDiaMes = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  const diaFinal = Math.min(dia || 1, ultimoDiaMes);
  const y = String(base.getFullYear()).padStart(4, '0');
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(diaFinal).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function recalcularTotaisVenda(venda: LancamentoVenda): LancamentoVenda {
  const entradas = Object.values(venda.projecaoMensal || {});
  const ativas = entradas.filter(
    (p) => p && p.status !== 'Cancelada' && p.status !== 'Estornada'
  );
  const totalComissoes = round2(
    ativas.reduce((acc, p) => acc + Number(p.comissaoGerada || 0), 0)
  );
  const totalVendas =
    venda.statusCliente === 'Cancelado' ? 0 : round2(Number(venda.valorVenda || 0));

  return {
    ...venda,
    totalVendas,
    totalComissoes,
  };
}

export function createGestaoParcelasMcpServer(
  userContext: McpUserContext = createSystemAdminContext()
): McpServer {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  // =========================================================================
  // TOOL DE IDENTIDADE E ESCOPO DO USUÁRIO CONECTADO
  // =========================================================================

  server.tool(
    'obter_quem_sou_eu',
    'Retorna os dados do usuário conectado neste token MCP, seu perfil (role), empresas permitidas e permissões de leitura/escrita.',
    {},
    async () =>
      okJson({
        usuarioId: userContext.usuarioId,
        nome: userContext.nome,
        email: userContext.email,
        role: userContext.role,
        empresaPrincipal: userContext.empresaId,
        vendedorId: userContext.vendedorId || null,
        escopoEmpresas: userContext.canFilterCompany
          ? 'todas'
          : userContext.empresasPermitidas || [userContext.empresaId],
        restritoAoProprioVendedor: Boolean(
          !userContext.canFilterCompany && (userContext.role === 'vendedor' || userContext.vendedorId)
        ),
        permissoesEfetivas: {
          visualizar: userContext.permissoes.visualizar,
          verFinanceiro: userContext.podeVerFinanceiro,
          editarVendas: userContext.podeEditarVendas,
          editarParcelas: userContext.podeEditarParcelas,
          gerenciarRepasse: userContext.podeGerenciarRepasse,
          cadastrarVendedores: userContext.podeCadastrarVendedores,
        },
        chaveUtilizada: userContext.tokenNome || 'Token pessoal',
      })
  );

  // =========================================================================
  // TOOLS DE LEITURA E ANALYTICS (10 ferramentas — todas isoladas por usuário)
  // =========================================================================

  server.tool(
    'obter_resumo_executivo',
    'Retorna KPIs consolidados do sistema Gestão de Parcelas dentro do escopo do usuário conectado: volume total de vendas (crédito), comissões totais, recebidas, a receber, vencidas/inadimplentes, taxa de adimplência, distribuição por segmento e pós-venda.',
    {
      empresaId: z.string().optional().describe('Filtrar por ID da empresa (respeitando permissão do usuário)'),
      vendedorId: z.string().optional().describe('Filtrar por ID do vendedor'),
      administradoraId: z.string().optional().describe('Filtrar por ID da administradora'),
      mesReferencia: z
        .string()
        .regex(/^\d{4}-\d{2}$/, 'Use o formato YYYY-MM')
        .optional()
        .describe('Mês específico no formato YYYY-MM para detalhar parcelas daquele mês'),
      incluirEspelhos: z
        .boolean()
        .optional()
        .default(false)
        .describe('Se true, inclui vendas espelho (diferencial da empresa mãe). Padrão: false.'),
    },
    async ({ empresaId, vendedorId, administradoraId, mesReferencia, incluirEspelhos }) => {
      try {
        if (empresaId && !isEmpresaPermitida(empresaId, userContext)) {
          return failText(`Acesso negado à empresa ${empresaId} para o usuário ${userContext.nome}.`);
        }

        const [vendas, clientes, vendedores, empresas, administradoras] = await Promise.all([
          fetchVendas(),
          fetchClientes(),
          fetchVendedores(),
          fetchEmpresas(),
          fetchAdministradoras(),
        ]);

        const filtradas = vendas.filter((v) => {
          if (!isVendaVisivelParaUsuario(v, userContext)) return false;
          if (!incluirEspelhos && v.isVendaEspelho) return false;
          if (empresaId && v.empresaId !== empresaId) return false;
          if (vendedorId && v.vendedorId !== vendedorId) return false;
          if (administradoraId && v.administradoraId !== administradoraId) return false;
          return true;
        });

        const empresasVisiveis = empresas.filter((e) => isEmpresaPermitida(e.id, userContext));
        const administradorasVisiveis = administradoras.filter((a) =>
          isAdministradoraVisivelParaUsuario(a, userContext, empresas)
        );
        const clientesVisiveis = clientes.filter((c) =>
          isClienteVisivelParaUsuario(c, userContext, { vendasVisiveis: filtradas })
        );
        const vendedoresVisiveis = vendedores.filter((vend) => {
          if (!isEmpresaPermitida(vend.empresaId, userContext)) return false;
          if (!userContext.canFilterCompany && (userContext.role === 'vendedor' || userContext.vendedorId)) {
            return (
              (userContext.vendedorId && vend.id === userContext.vendedorId) ||
              vend.nome.toLowerCase() === userContext.nome.toLowerCase()
            );
          }
          return true;
        });

        let totalCreditoAtivo = 0;
        let totalComissoesAtivas = 0;
        let totalComissoesRecebidas = 0;
        let totalComissoesAReceber = 0;
        let totalComissoesVencidas = 0;
        let totalComissoesCanceladasOuEstornadas = 0;
        let qtdParcelasTotal = 0;
        let qtdParcelasPagas = 0;
        let qtdParcelasVencidas = 0;
        let qtdParcelasAVencer = 0;

        const porSegmento: Record<string, { qtdVendas: number; credito: number; comissoes: number }> = {};
        const porStatusPosVenda: Record<string, number> = {};
        const hojeISO = new Date().toISOString().slice(0, 10);

        for (const v of filtradas) {
          if (v.statusCliente !== 'Cancelado') {
            totalCreditoAtivo += Number(v.valorVenda || 0);
          }

          const seg = v.segmento || 'Outros';
          if (!porSegmento[seg]) porSegmento[seg] = { qtdVendas: 0, credito: 0, comissoes: 0 };
          porSegmento[seg].qtdVendas += 1;
          porSegmento[seg].credito = round2(porSegmento[seg].credito + Number(v.valorVenda || 0));

          const posVenda = v.statusPosVenda || 'Em Dias';
          porStatusPosVenda[posVenda] = (porStatusPosVenda[posVenda] || 0) + 1;

          for (const [mesKey, parcela] of Object.entries(v.projecaoMensal || {})) {
            if (mesReferencia && mesKey !== mesReferencia) continue;
            if (!parcela) continue;

            const comissao = Number(parcela.comissaoGerada || 0);
            qtdParcelasTotal += 1;

            if (parcela.status === 'Cancelada' || parcela.status === 'Estornada') {
              totalComissoesCanceladasOuEstornadas += comissao;
              continue;
            }

            totalComissoesAtivas += comissao;
            porSegmento[seg].comissoes = round2(porSegmento[seg].comissoes + comissao);

            if (parcela.recebida || parcela.status === 'Paga') {
              totalComissoesRecebidas += comissao;
              qtdParcelasPagas += 1;
            } else if (
              parcela.status === 'Vencida' ||
              (parcela.dataVencimento && parcela.dataVencimento < hojeISO)
            ) {
              totalComissoesVencidas += comissao;
              qtdParcelasVencidas += 1;
            } else {
              totalComissoesAReceber += comissao;
              qtdParcelasAVencer += 1;
            }
          }
        }

        const parcelasExigiveis = qtdParcelasPagas + qtdParcelasVencidas;
        const taxaAdimplencia =
          parcelasExigiveis > 0 ? round2((qtdParcelasPagas / parcelasExigiveis) * 100) : 100;

        return okJson({
          usuarioConectado: {
            nome: userContext.nome,
            role: userContext.role,
            empresaId: userContext.empresaId,
          },
          filtros: {
            empresaId: empresaId || (userContext.canFilterCompany ? 'todas' : userContext.empresaId),
            vendedorId: vendedorId || (userContext.vendedorId || 'todos'),
            administradoraId: administradoraId || 'todas',
            mesReferencia: mesReferencia || 'todos',
            incluirEspelhos,
          },
          cadastros: {
            totalEmpresas: empresasVisiveis.length,
            totalAdministradoras: administradorasVisiveis.length,
            totalVendedores: vendedoresVisiveis.length,
            totalClientes: clientesVisiveis.length,
          },
          vendas: {
            totalCotas: filtradas.length,
            cotasAtivas: filtradas.filter((v) => v.statusCliente !== 'Cancelado').length,
            cotasCanceladas: filtradas.filter((v) => v.statusCliente === 'Cancelado').length,
            volumeCreditoAtivo: round2(totalCreditoAtivo),
          },
          comissoes: userContext.podeVerFinanceiro
            ? {
                totalAtivas: round2(totalComissoesAtivas),
                recebidas: round2(totalComissoesRecebidas),
                aReceber: round2(totalComissoesAReceber),
                vencidasInadimplentes: round2(totalComissoesVencidas),
                canceladasOuEstornadas: round2(totalComissoesCanceladasOuEstornadas),
              }
            : null,
          parcelas: {
            totalAnalisadas: qtdParcelasTotal,
            pagasOuRecebidas: qtdParcelasPagas,
            vencidas: qtdParcelasVencidas,
            aVencer: qtdParcelasAVencer,
            taxaAdimplenciaPercentual: taxaAdimplencia,
          },
          porSegmento: userContext.podeVerFinanceiro
            ? porSegmento
            : Object.fromEntries(
                Object.entries(porSegmento).map(([seg, dados]) => [
                  seg,
                  { qtdVendas: dados.qtdVendas, credito: dados.credito },
                ])
              ),
          porStatusPosVenda,
        });
      } catch (err) {
        return failText(`Erro ao gerar resumo executivo: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'listar_vendas',
    'Lista vendas/cotas de consórcio acessíveis ao usuário conectado com filtros flexíveis.',
    {
      empresaId: z.string().optional().describe('ID da empresa'),
      cliente: z.string().optional().describe('Busca parcial pelo nome do cliente'),
      pac: z.string().optional().describe('Busca exata ou parcial pelo código do contrato/PAC'),
      vendedorId: z.string().optional().describe('ID do vendedor'),
      administradoraId: z.string().optional().describe('ID da administradora'),
      segmento: z.enum(['Imóveis', 'Autos Leves', 'Pesados']).optional(),
      statusCliente: z.enum(['Ativo', 'Cancelado']).optional(),
      statusPosVenda: z.enum(['Em Dias', 'Vai Pagar', 'Vai Atrasar', 'Vai Cancelar']).optional(),
      incluirEspelhos: z.boolean().optional().default(false),
      limite: z.number().int().min(1).max(200).optional().default(50),
    },
    async (params) => {
      try {
        if (params.empresaId && !isEmpresaPermitida(params.empresaId, userContext)) {
          return failText(`Acesso negado à empresa ${params.empresaId}.`);
        }

        const vendas = await fetchVendas();
        const clienteNorm = normalizeText(params.cliente);
        const pacNorm = normalizeText(params.pac);

        const filtradas = vendas.filter((v) => {
          if (!isVendaVisivelParaUsuario(v, userContext)) return false;
          if (!params.incluirEspelhos && v.isVendaEspelho) return false;
          if (params.empresaId && v.empresaId !== params.empresaId) return false;
          if (params.vendedorId && v.vendedorId !== params.vendedorId) return false;
          if (params.administradoraId && v.administradoraId !== params.administradoraId) return false;
          if (params.segmento && v.segmento !== params.segmento) return false;
          if (params.statusCliente && v.statusCliente !== params.statusCliente) return false;
          if (params.statusPosVenda && (v.statusPosVenda || 'Em Dias') !== params.statusPosVenda) {
            return false;
          }
          if (clienteNorm && !normalizeText(v.cliente).includes(clienteNorm)) return false;
          if (pacNorm && !normalizeText(v.pac).includes(pacNorm)) return false;
          return true;
        });

        const resumo = filtradas.slice(0, params.limite).map((v) => {
          const parcelas = Object.values(v.projecaoMensal || {});
          const recebidas = parcelas.filter((p) => p.recebida || p.status === 'Paga').length;
          const vencidas = parcelas.filter((p) => p.status === 'Vencida').length;

          return {
            id: v.id,
            pac: v.pac || null,
            cliente: v.cliente,
            clienteId: v.clienteId || null,
            empresaId: v.empresaId,
            administradoraNome: v.administradoraNome || null,
            vendedorNome: v.vendedorNome || null,
            dataVenda: v.dataVenda || null,
            mesInicio: v.mesInicio || null,
            segmento: v.segmento,
            tabela: v.tabela,
            tipoTabela: v.tipoTabela || 'Linear',
            qtdParcelas: v.qtdParcelas,
            valorVenda: v.valorVenda,
            valorParcela: v.valorParcela,
            ...(userContext.podeVerFinanceiro
              ? {
                  percentualComissao: v.percentualComissao,
                  totalComissoes: v.totalComissoes,
                }
              : {}),
            statusCliente: v.statusCliente,
            statusPosVenda: v.statusPosVenda || 'Em Dias',
            isVendaEspelho: Boolean(v.isVendaEspelho),
            progressoParcelas: {
              total: parcelas.length,
              recebidas,
              vencidas,
            },
          };
        });

        return okJson({
          totalEncontrado: filtradas.length,
          exibindo: resumo.length,
          vendas: resumo,
        });
      } catch (err) {
        return failText(`Erro ao listar vendas: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'obter_venda_detalhes',
    'Retorna todos os detalhes de uma venda específica (se estiver no escopo do usuário conectado), incluindo a grade completa de parcelas.',
    {
      vendaId: z.string().optional().describe('ID da venda'),
      pac: z.string().optional().describe('Código do contrato/PAC (alternativa ao vendaId)'),
    },
    async ({ vendaId, pac }) => {
      try {
        if (!vendaId && !pac) {
          return failText('Informe ao menos vendaId ou pac.');
        }

        const vendas = await fetchVendas();
        const pacNorm = normalizeText(pac);
        const encontrada = vendas.find(
          (v) =>
            isVendaVisivelParaUsuario(v, userContext) &&
            ((vendaId && v.id === vendaId) || (pacNorm && normalizeText(v.pac) === pacNorm))
        );

        if (!encontrada) {
          return failText('Venda não encontrada ou fora do escopo de acesso do usuário conectado.');
        }

        return okJson(encontrada);
      } catch (err) {
        return failText(`Erro ao obter detalhes da venda: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'listar_parcelas',
    'Lista parcelas das vendas acessíveis ao usuário conectado filtrando por mês (YYYY-MM), status, inadimplência, recebimento ou repasse pendente.',
    {
      mes: z
        .string()
        .regex(/^\d{4}-\d{2}$/, 'Use o formato YYYY-MM')
        .optional()
        .describe('Filtrar por mês de referência (ex: 2026-12)'),
      status: z
        .enum(['A vencer', 'Vencida', 'Paga', 'Cancelada', 'Estornada'])
        .optional()
        .describe('Filtrar por status da parcela'),
      recebida: z.boolean().optional().describe('Filtrar se a comissão já foi recebida'),
      repasseEmpresaPago: z
        .boolean()
        .optional()
        .describe('Filtrar se o repasse para a empresa filha já foi pago'),
      apenasInadimplentes: z
        .boolean()
        .optional()
        .default(false)
        .describe('Se true, retorna apenas parcelas vencidas (ou com vencimento anterior a hoje) e não pagas'),
      empresaId: z.string().optional(),
      vendedorId: z.string().optional(),
      cliente: z.string().optional(),
      incluirEspelhos: z.boolean().optional().default(false),
      limite: z.number().int().min(1).max(300).optional().default(100),
    },
    async (params) => {
      try {
        if (params.empresaId && !isEmpresaPermitida(params.empresaId, userContext)) {
          return failText(`Acesso negado à empresa ${params.empresaId}.`);
        }

        const vendas = await fetchVendas();
        const clienteNorm = normalizeText(params.cliente);
        const hojeISO = new Date().toISOString().slice(0, 10);

        const resultados: Array<Record<string, unknown>> = [];
        let somaComissoes = 0;
        let somaParcelas = 0;

        for (const v of vendas) {
          if (!isVendaVisivelParaUsuario(v, userContext)) continue;
          if (!params.incluirEspelhos && v.isVendaEspelho) continue;
          if (params.empresaId && v.empresaId !== params.empresaId) continue;
          if (params.vendedorId && v.vendedorId !== params.vendedorId) continue;
          if (clienteNorm && !normalizeText(v.cliente).includes(clienteNorm)) continue;

          for (const [mesKey, p] of Object.entries(v.projecaoMensal || {})) {
            if (!p) continue;
            if (params.mes && mesKey !== params.mes) continue;
            if (params.status && p.status !== params.status) continue;
            if (params.recebida !== undefined && Boolean(p.recebida) !== params.recebida) continue;
            if (
              params.repasseEmpresaPago !== undefined &&
              Boolean(p.repasseEmpresaPago) !== params.repasseEmpresaPago
            ) {
              continue;
            }

            if (params.apenasInadimplentes) {
              const ehInadimplente =
                p.status !== 'Paga' &&
                p.status !== 'Cancelada' &&
                p.status !== 'Estornada' &&
                !p.recebida &&
                (p.status === 'Vencida' || (Boolean(p.dataVencimento) && p.dataVencimento < hojeISO));
              if (!ehInadimplente) continue;
            }

            somaComissoes += Number(p.comissaoGerada || 0);
            somaParcelas += Number(p.valorParcela || 0);

            resultados.push({
              vendaId: v.id,
              pac: v.pac || null,
              cliente: v.cliente,
              empresaId: v.empresaId,
              vendedorNome: v.vendedorNome || null,
              administradoraNome: v.administradoraNome || null,
              statusPosVenda: v.statusPosVenda || 'Em Dias',
              mes: mesKey,
              dataVencimento: p.dataVencimento,
              valorParcela: p.valorParcela,
              ...(userContext.podeVerFinanceiro ? { comissaoGerada: p.comissaoGerada } : {}),
              status: p.status,
              statusComissao: p.statusComissao || 'A pagar',
              recebida: Boolean(p.recebida),
              dataRecebimento: p.dataRecebimento || null,
              dataPagamentoCliente: p.dataPagamentoCliente || null,
              notaFiscalRecebimento: p.notaFiscalRecebimento || null,
              repasseEmpresaPago: Boolean(p.repasseEmpresaPago),
              dataRepasseEmpresa: p.dataRepasseEmpresa || null,
            });
          }
        }

        resultados.sort((a, b) =>
          String(a.dataVencimento || '').localeCompare(String(b.dataVencimento || ''))
        );

        return okJson({
          totalEncontrado: resultados.length,
          exibindo: resultados.length > params.limite ? params.limite : resultados.length,
          somaValorParcelas: round2(somaParcelas),
          ...(userContext.podeVerFinanceiro ? { somaComissoes: round2(somaComissoes) } : {}),
          parcelas: resultados.slice(0, params.limite),
        });
      } catch (err) {
        return failText(`Erro ao listar parcelas: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'listar_clientes',
    'Busca e lista clientes cadastrados dentro do escopo do usuário conectado.',
    {
      busca: z.string().optional().describe('Texto para buscar em nome, CPF/CNPJ, telefone ou e-mail'),
      empresaId: z.string().optional().describe('ID da empresa'),
      limite: z.number().int().min(1).max(200).optional().default(50),
    },
    async ({ busca, empresaId, limite }) => {
      try {
        if (empresaId && !isEmpresaPermitida(empresaId, userContext)) {
          return failText(`Acesso negado à empresa ${empresaId}.`);
        }

        const [clientes, vendas, oportunidades, tarefas] =
          userContext.role === 'vendedor'
            ? await Promise.all([
                fetchClientes(),
                fetchVendas(),
                fetchCrmOportunidades(),
                fetchCrmTarefas(),
              ])
            : [await fetchClientes(), [], [], []];

        const vendasVisiveis = vendas.filter((v) => isVendaVisivelParaUsuario(v, userContext));
        const oportunidadesVisiveis = oportunidades.filter(
          (o) =>
            isEmpresaPermitida(o.empresaId, userContext) &&
            matchesVendedorContext(userContext, o.vendedorId, o.vendedorNome)
        );
        const tarefasVisiveis = tarefas.filter(
          (t) =>
            isEmpresaPermitida(t.empresaId, userContext) &&
            (matchesVendedorContext(userContext, t.responsavelId, t.responsavelNome) ||
              t.responsavelId === userContext.usuarioId)
        );

        const termo = normalizeText(busca);

        const filtrados = clientes.filter((c) => {
          if (
            !isClienteVisivelParaUsuario(c, userContext, {
              vendasVisiveis,
              oportunidadesVisiveis,
              tarefasVisiveis,
            })
          ) {
            return false;
          }
          if (empresaId && c.empresaId !== empresaId) return false;
          if (!termo) return true;
          return (
            normalizeText(c.nome).includes(termo) ||
            normalizeText(c.cpfCnpj).includes(termo) ||
            normalizeText(c.telefone).includes(termo) ||
            normalizeText(c.email).includes(termo)
          );
        });

        return okJson({
          totalEncontrado: filtrados.length,
          exibindo: Math.min(filtrados.length, limite),
          clientes: filtrados.slice(0, limite),
        });
      } catch (err) {
        return failText(`Erro ao listar clientes: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'listar_vendedores',
    'Lista vendedores acessíveis ao usuário conectado, com opção de incluir métricas de volume vendido e comissões.',
    {
      empresaId: z.string().optional(),
      apenasAtivos: z.boolean().optional().default(false),
      incluirMetricas: z
        .boolean()
        .optional()
        .default(true)
        .describe('Se true, calcula quantidade de vendas, volume de crédito e comissões por vendedor'),
    },
    async ({ empresaId, apenasAtivos, incluirMetricas }) => {
      try {
        if (empresaId && !isEmpresaPermitida(empresaId, userContext)) {
          return failText(`Acesso negado à empresa ${empresaId}.`);
        }

        const [vendedores, vendas] = await Promise.all([
          fetchVendedores(),
          incluirMetricas ? fetchVendas() : Promise.resolve([]),
        ]);

        const vendasVisiveis = vendas.filter((v) => isVendaVisivelParaUsuario(v, userContext));

        const filtrados = vendedores.filter((vend) => {
          if (!isEmpresaPermitida(vend.empresaId, userContext)) return false;
          if (empresaId && vend.empresaId !== empresaId) return false;
          if (apenasAtivos && !vend.ativo) return false;
          if (
            !userContext.canFilterCompany &&
            userContext.role === 'vendedor'
          ) {
            return (
              (userContext.vendedorId && vend.id === userContext.vendedorId) ||
              vend.nome.toLowerCase() === userContext.nome.toLowerCase()
            );
          }
          return true;
        });

        const lista = filtrados.map((vend) => {
          if (!incluirMetricas) return vend;

          const vendasDoVendedor = vendasVisiveis.filter(
            (v) => !v.isVendaEspelho && v.vendedorId === vend.id
          );
          const ativas = vendasDoVendedor.filter((v) => v.statusCliente !== 'Cancelado');
          const volumeCredito = round2(
            ativas.reduce((acc, v) => acc + Number(v.valorVenda || 0), 0)
          );
          const comissoesTotais = round2(
            ativas.reduce((acc, v) => acc + Number(v.totalComissoes || 0), 0)
          );

          return {
            ...vend,
            metricas: {
              totalCotas: vendasDoVendedor.length,
              cotasAtivas: ativas.length,
              cotasCanceladas: vendasDoVendedor.length - ativas.length,
              volumeCreditoAtivo: volumeCredito,
              comissoesTotaisAtivas: comissoesTotais,
            },
          };
        });

        return okJson({ total: lista.length, vendedores: lista });
      } catch (err) {
        return failText(`Erro ao listar vendedores: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'listar_empresas',
    'Lista empresas acessíveis ao usuário conectado, indicando hierarquia (empresa mãe vs. empresa filha) e percentual de imposto.',
    {},
    async () => {
      try {
        const empresas = (await fetchEmpresas()).filter((e) =>
          isEmpresaPermitida(e.id, userContext)
        );
        return okJson({
          total: empresas.length,
          empresas: empresas.map((e) => ({
            ...e,
            tipo: e.empresaMaeId ? 'Filha' : 'Mãe/Principal',
          })),
        });
      } catch (err) {
        return failText(`Erro ao listar empresas: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'listar_administradoras',
    'Lista todas as administradoras de consórcio acessíveis ao usuário conectado.',
    {},
    async () => {
      try {
        const [administradoras, empresas] = await Promise.all([
          fetchAdministradoras(),
          fetchEmpresas(),
        ]);
        const visiveis = administradoras.filter((a) =>
          isAdministradoraVisivelParaUsuario(a, userContext, empresas)
        );
        return okJson({ total: visiveis.length, administradoras: visiveis });
      } catch (err) {
        return failText(`Erro ao listar administradoras: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'listar_regras_comissao',
    'Lista regras de comissão (Regras Master e Regras Filha) acessíveis ao usuário conectado.',
    {
      segmento: z.enum(['Imóveis', 'Autos Leves', 'Pesados']).optional(),
      administradoraId: z.string().optional(),
      empresaId: z.string().optional(),
    },
    async ({ segmento, administradoraId, empresaId }) => {
      try {
        const podeConsultarRegras =
          userContext.podeVerFinanceiro ||
          userContext.isSuperMaster ||
          userContext.role === 'master' ||
          Boolean(userContext.permissoes.cadastrarRegras);
        if (!podeConsultarRegras) {
          return failText(
            `Acesso negado: o perfil ${userContext.role} não possui permissão para consultar regras de comissão da empresa.`
          );
        }
        if (empresaId && !isEmpresaPermitida(empresaId, userContext)) {
          return failText(`Acesso negado à empresa ${empresaId}.`);
        }

        const [regrasMaster, regrasFilha] = await Promise.all([
          fetchRegrasMaster(),
          fetchRegrasFilha(),
        ]);

        const masterFiltradas = regrasMaster.filter((r) => {
          if (r.empresaId && !isEmpresaPermitida(r.empresaId, userContext)) return false;
          if (segmento && r.segmento !== segmento) return false;
          if (administradoraId && r.administradoraId !== administradoraId) return false;
          if (empresaId && r.empresaId && r.empresaId !== empresaId) return false;
          return true;
        });

        const filhaFiltradas = regrasFilha.filter((rf) => {
          if (!isEmpresaPermitida(rf.empresaFilhaId, userContext)) return false;
          if (administradoraId && rf.administradoraId !== administradoraId) return false;
          if (empresaId && rf.empresaFilhaId !== empresaId) return false;
          return true;
        });

        return okJson({
          totalRegrasMaster: masterFiltradas.length,
          totalRegrasFilha: filhaFiltradas.length,
          regrasMaster: masterFiltradas,
          regrasFilha: filhaFiltradas,
        });
      } catch (err) {
        return failText(`Erro ao listar regras de comissão: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'simular_venda_comissao',
    'Simula uma venda de consórcio calculando a comissão total e a projeção mês a mês de cada parcela (sem salvar no banco).',
    {
      valorVenda: z.number().positive().describe('Valor do crédito/carta (R$)'),
      valorParcela: z.number().positive().describe('Valor nominal da parcela do cliente (R$)'),
      qtdParcelas: z.number().int().min(1).max(60).describe('Quantidade de parcelas de recebimento de comissão'),
      dataPrimeiroVencimento: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato YYYY-MM-DD')
        .describe('Data do 1º vencimento (YYYY-MM-DD)'),
      tipoTabela: z.enum(['Linear', 'Adesão']).optional().default('Linear'),
      percentualComissao: z.number().min(0).max(100).describe('Percentual total de comissão (ex: 5 para 5%)'),
      percentualAdesao: z.number().min(0).max(100).optional(),
      percentualMensal: z.number().min(0).max(100).optional(),
      percentuaisParcelas: z.array(z.number().min(0).max(100)).optional(),
    },
    async (params) => {
      try {
        const grade = calcularGradePercentuais({
          qtdParcelas: params.qtdParcelas,
          tipoTabela: params.tipoTabela,
          percentualComissao: params.percentualComissao,
          percentualAdesao: params.percentualAdesao,
          percentualMensal: params.percentualMensal,
          percentuaisParcelas: params.percentuaisParcelas,
        });

        const parcelas = grade.map((pct, idx) => {
          const dataVencimento = adicionarMesesISO(params.dataPrimeiroVencimento, idx);
          const comissaoGerada = round2((params.valorVenda * pct) / 100);
          return {
            numeroParcela: idx + 1,
            mes: dataVencimento.slice(0, 7),
            dataVencimento,
            percentualAplicado: round2(pct),
            valorParcelaCliente: round2(params.valorParcela),
            comissaoGerada,
          };
        });

        const totalComissao = round2(parcelas.reduce((acc, p) => acc + p.comissaoGerada, 0));

        return okJson({
          resumo: {
            valorCredito: round2(params.valorVenda),
            valorParcela: round2(params.valorParcela),
            qtdParcelas: params.qtdParcelas,
            tipoTabela: params.tipoTabela,
            percentualTotal: params.percentualComissao,
            comissaoTotalEstimada: totalComissao,
          },
          parcelas,
        });
      } catch (err) {
        return failText(`Erro ao simular venda: ${(err as Error).message}`);
      }
    }
  );

  // =========================================================================
  // TOOLS DE ESCRITA CONTROLADA (6 ferramentas — RBAC por usuário, sem DELETE)
  // =========================================================================

  server.tool(
    'cadastrar_ou_atualizar_cliente',
    'Cria um novo cliente ou atualiza um cliente existente na tabela clientes do Supabase (requer permissão de edição de vendas).',
    {
      id: z.string().optional().describe('ID do cliente (omitir para criar um novo)'),
      nome: z.string().min(2).describe('Nome completo ou razão social do cliente'),
      cpfCnpj: z.string().optional().describe('CPF ou CNPJ'),
      telefone: z.string().optional().describe('Telefone / WhatsApp'),
      email: z.string().email().optional().describe('E-mail do cliente'),
      observacoes: z.string().optional().describe('Observações gerais'),
      empresaId: z.string().optional().describe('ID da empresa vinculada (padrão: empresa do usuário)'),
    },
    async (params) => {
      try {
        if (!userContext.podeEditarVendas && userContext.role !== 'vendedor') {
          return failText(
            `Permissão negada: o usuário ${userContext.nome} (${userContext.role}) não possui permissão para cadastrar ou editar clientes.`
          );
        }

        const empresaAlvo =
          userContext.role === 'vendedor'
            ? userContext.empresaId
            : (params.empresaId || userContext.empresaId);
        if (!isEmpresaPermitida(empresaAlvo, userContext)) {
          return failText(`Acesso negado à empresa ${empresaAlvo}.`);
        }

        let clienteAnterior: Cliente | undefined;
        if (params.id || userContext.role === 'vendedor') {
          const todosClientes = await fetchClientes();
          clienteAnterior = params.id ? todosClientes.find((c) => c.id === params.id) : undefined;
          if (params.id && !clienteAnterior) {
            return failText(`Cliente ${params.id} não encontrado.`);
          }
          if (clienteAnterior && userContext.role === 'vendedor') {
            const [vendas, opps, tarefas] = await Promise.all([
              fetchVendas(),
              fetchCrmOportunidades(),
              fetchCrmTarefas(),
            ]);
            const visivel = isClienteVisivelParaUsuario(clienteAnterior, userContext, {
              vendasVisiveis: vendas.filter((v) => isVendaVisivelParaUsuario(v, userContext)),
              oportunidadesVisiveis: opps.filter((o) =>
                matchesVendedorContext(userContext, o.vendedorId, o.vendedorNome)
              ),
              tarefasVisiveis: tarefas.filter(
                (t) =>
                  matchesVendedorContext(userContext, t.responsavelId, t.responsavelNome) ||
                  t.responsavelId === userContext.usuarioId
              ),
            });
            if (!visivel) {
              return failText('Acesso negado: este cliente não pertence à sua carteira.');
            }
          }
        }

        const cliente: Cliente = {
          ...(clienteAnterior || {}),
          id: params.id || gerarId('cli'),
          nome: params.nome.trim(),
          cpfCnpj: params.cpfCnpj?.trim() ?? clienteAnterior?.cpfCnpj,
          telefone: params.telefone?.trim() ?? clienteAnterior?.telefone,
          email: params.email?.trim().toLowerCase() ?? clienteAnterior?.email,
          observacoes: params.observacoes?.trim() ?? clienteAnterior?.observacoes,
          empresaId: clienteAnterior?.empresaId || empresaAlvo,
          vendedorId:
            userContext.role === 'vendedor'
              ? (userContext.vendedorId || clienteAnterior?.vendedorId)
              : clienteAnterior?.vendedorId,
        };

        await saveCliente(cliente);

        return okJson({
          sucesso: true,
          operacao: params.id ? 'atualizado' : 'criado',
          cliente,
        });
      } catch (err) {
        return failText(`Erro ao salvar cliente: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'criar_venda',
    'Cadastra uma nova venda/cota de consórcio no Supabase gerando automaticamente a projeção mensal de parcelas e comissões compatível com o painel.',
    {
      cliente: z.string().min(2).describe('Nome do cliente'),
      clienteId: z.string().optional().describe('ID do cliente já cadastrado (opcional)'),
      pac: z.string().optional().describe('Código do contrato/PAC'),
      empresaId: z.string().optional().describe('ID da empresa proprietária (padrão: empresa do usuário)'),
      administradoraId: z.string().optional(),
      administradoraNome: z.string().optional(),
      vendedorId: z.string().optional(),
      vendedorNome: z.string().optional(),
      dataVenda: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').describe('Data da venda'),
      dataPrimeiroVencimento: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
        .describe('Data de vencimento da 1ª parcela (YYYY-MM-DD)'),
      segmento: z.enum(['Imóveis', 'Autos Leves', 'Pesados']),
      tabela: z.string().min(1).describe('Nome da tabela de comissão (ex: Tabela A)'),
      qtdParcelas: z.number().int().min(1).max(60),
      tipoTabela: z.enum(['Linear', 'Adesão']).optional().default('Linear'),
      percentualComissao: z.number().min(0).max(100),
      percentualAdesao: z.number().min(0).max(100).optional(),
      percentualMensal: z.number().min(0).max(100).optional(),
      percentuaisParcelas: z.array(z.number().min(0).max(100)).optional(),
      valorVenda: z.number().positive().describe('Valor do crédito (R$)'),
      valorParcela: z.number().positive().describe('Valor da parcela do cliente (R$)'),
      statusPosVenda: z
        .enum(['Em Dias', 'Vai Pagar', 'Vai Atrasar', 'Vai Cancelar'])
        .optional()
        .default('Em Dias'),
    },
    async (params) => {
      try {
        if (!userContext.podeEditarVendas) {
          return failText(
            `Permissão negada: o usuário ${userContext.nome} (${userContext.role}) não possui permissão para criar vendas.`
          );
        }

        const empresaAlvo =
          userContext.role === 'vendedor'
            ? userContext.empresaId
            : (params.empresaId || userContext.empresaId);
        if (!isEmpresaPermitida(empresaAlvo, userContext)) {
          return failText(`Acesso negado à empresa ${empresaAlvo}.`);
        }

        const vendedorIdFinal =
          userContext.role === 'vendedor'
            ? userContext.vendedorId || params.vendedorId
            : params.vendedorId;
        const vendedorNomeFinal =
          userContext.role === 'vendedor'
            ? userContext.nome
            : params.vendedorNome;

        const grade = calcularGradePercentuais({
          qtdParcelas: params.qtdParcelas,
          tipoTabela: params.tipoTabela,
          percentualComissao: params.percentualComissao,
          percentualAdesao: params.percentualAdesao,
          percentualMensal: params.percentualMensal,
          percentuaisParcelas: params.percentuaisParcelas,
        });

        const projecaoMensal: ProjecaoMensalType = {};
        let mesInicio = params.dataPrimeiroVencimento.slice(0, 7);

        grade.forEach((pct, idx) => {
          const dataVenc = adicionarMesesISO(params.dataPrimeiroVencimento, idx);
          const mesChave = dataVenc.slice(0, 7);
          if (idx === 0) mesInicio = mesChave;

          const comissaoGerada = round2((params.valorVenda * pct) / 100);
          projecaoMensal[mesChave] = {
            valorVenda: round2(params.valorVenda),
            valorParcela: round2(params.valorParcela),
            comissaoGerada,
            status: 'A vencer',
            statusComissao: 'A pagar',
            dataVencimento: dataVenc,
            dataRecebimento: dataVenc,
            recebida: false,
            repasseEmpresaPago: false,
          };
        });

        const novaVenda = recalcularTotaisVenda({
          id: gerarId('v'),
          cliente: params.cliente.trim(),
          clienteId: params.clienteId,
          pac: params.pac?.trim(),
          empresaId: empresaAlvo,
          administradoraId: params.administradoraId,
          administradoraNome: params.administradoraNome,
          vendedorId: vendedorIdFinal,
          vendedorNome: vendedorNomeFinal,
          dataVenda: params.dataVenda,
          dataVencimentoCliente: params.dataPrimeiroVencimento,
          mesInicio,
          segmento: params.segmento as SegmentoType,
          tabela: params.tabela,
          qtdParcelas: params.qtdParcelas,
          tipoTabela: params.tipoTabela,
          percentualComissao: params.percentualComissao,
          percentualAdesao: params.percentualAdesao,
          percentualMensal: params.percentualMensal,
          percentuaisParcelas: params.percentuaisParcelas,
          valorVenda: round2(params.valorVenda),
          valorParcela: round2(params.valorParcela),
          projecaoMensal,
          totalVendas: round2(params.valorVenda),
          totalComissoes: 0,
          statusCliente: 'Ativo',
          statusPosVenda: params.statusPosVenda as StatusPosVenda,
          isVendaEspelho: false,
        });

        await saveVenda(novaVenda);

        return okJson({
          sucesso: true,
          venda: novaVenda,
        });
      } catch (err) {
        return failText(`Erro ao criar venda: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'atualizar_status_pos_venda',
    'Atualiza o status de pós-venda (Em Dias, Vai Pagar, Vai Atrasar, Vai Cancelar) e/ou status do cliente (Ativo, Cancelado) de uma venda.',
    {
      vendaId: z.string().describe('ID da venda'),
      statusPosVenda: z.enum(['Em Dias', 'Vai Pagar', 'Vai Atrasar', 'Vai Cancelar']).optional(),
      statusCliente: z.enum(['Ativo', 'Cancelado']).optional(),
    },
    async ({ vendaId, statusPosVenda, statusCliente }) => {
      try {
        if (!userContext.podeEditarVendas) {
          return failText(
            `Permissão negada: o usuário ${userContext.nome} (${userContext.role}) não possui permissão para alterar status de vendas.`
          );
        }

        if (!statusPosVenda && !statusCliente) {
          return failText('Informe ao menos statusPosVenda ou statusCliente para atualizar.');
        }

        const vendas = await fetchVendas();
        const venda = vendas.find(
          (v) => v.id === vendaId && isVendaVisivelParaUsuario(v, userContext)
        );
        if (!venda) return failText(`Venda ${vendaId} não encontrada ou fora do seu escopo.`);

        const atualizada = recalcularTotaisVenda({
          ...venda,
          statusPosVenda: (statusPosVenda ?? venda.statusPosVenda ?? 'Em Dias') as StatusPosVenda,
          statusCliente: (statusCliente ?? venda.statusCliente) as StatusCliente,
        });

        await saveVenda(atualizada);

        return okJson({
          sucesso: true,
          vendaId: atualizada.id,
          cliente: atualizada.cliente,
          statusCliente: atualizada.statusCliente,
          statusPosVenda: atualizada.statusPosVenda,
          totalVendas: atualizada.totalVendas,
          totalComissoes: atualizada.totalComissoes,
        });
      } catch (err) {
        return failText(`Erro ao atualizar status pós-venda: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'atualizar_parcela',
    'Atualiza dados de uma parcela específica (mês YYYY-MM) de uma venda: status da parcela, recebimento da comissão, datas, nota fiscal, relatório ADM ou status de comissão do vendedor. Recalcula totais automaticamente.',
    {
      vendaId: z.string().describe('ID da venda'),
      mes: z.string().regex(/^\d{4}-\d{2}$/, 'Use o formato YYYY-MM').describe('Chave do mês da parcela (ex: 2026-12)'),
      status: z.enum(['A vencer', 'Vencida', 'Paga', 'Cancelada', 'Estornada']).optional(),
      statusComissao: z.enum(['A pagar', 'Paga', 'Contestada']).optional(),
      recebida: z.boolean().optional(),
      dataRecebimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      dataPagamentoCliente: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      comissaoGerada: z.number().min(0).optional().describe('Sobrescreve o valor da comissão desta parcela (marca comissaoManual=true)'),
      notaFiscalRecebimento: z.string().optional(),
      numeroRelatorioRecebimento: z.string().optional(),
      dataRelatorioRecebimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    },
    async (params) => {
      try {
        if (!userContext.podeEditarParcelas) {
          return failText(
            `Permissão negada: o usuário ${userContext.nome} (${userContext.role}) não possui permissão para editar parcelas/recebimentos.`
          );
        }

        const vendas = await fetchVendas();
        const venda = vendas.find(
          (v) => v.id === params.vendaId && isVendaVisivelParaUsuario(v, userContext)
        );
        if (!venda) return failText(`Venda ${params.vendaId} não encontrada ou fora do seu escopo.`);

        const parcelaAtual = venda.projecaoMensal?.[params.mes];
        if (!parcelaAtual) {
          return failText(
            `Parcela do mês ${params.mes} não encontrada na venda ${params.vendaId}. Meses disponíveis: ${Object.keys(venda.projecaoMensal || {}).join(', ')}`
          );
        }

        const parcelaAtualizada: MesProjecao = {
          ...parcelaAtual,
          status: (params.status ?? parcelaAtual.status) as StatusParcela,
          statusComissao: (params.statusComissao ?? parcelaAtual.statusComissao) as StatusComissao | undefined,
          recebida: params.recebida !== undefined ? params.recebida : parcelaAtual.recebida,
          dataRecebimento: params.dataRecebimento ?? parcelaAtual.dataRecebimento,
          dataPagamentoCliente: params.dataPagamentoCliente ?? parcelaAtual.dataPagamentoCliente,
          notaFiscalRecebimento: params.notaFiscalRecebimento ?? parcelaAtual.notaFiscalRecebimento,
          numeroRelatorioRecebimento:
            params.numeroRelatorioRecebimento ?? parcelaAtual.numeroRelatorioRecebimento,
          dataRelatorioRecebimento:
            params.dataRelatorioRecebimento ?? parcelaAtual.dataRelatorioRecebimento,
        };

        if (params.comissaoGerada !== undefined) {
          parcelaAtualizada.comissaoGerada = round2(params.comissaoGerada);
          parcelaAtualizada.comissaoManual = true;
        }

        if (params.status === 'Cancelada' && !parcelaAtualizada.dataCancelamento) {
          parcelaAtualizada.dataCancelamento = new Date().toISOString().slice(0, 10);
        }

        const vendaAtualizada = recalcularTotaisVenda({
          ...venda,
          projecaoMensal: {
            ...venda.projecaoMensal,
            [params.mes]: parcelaAtualizada,
          },
        });

        await saveVenda(vendaAtualizada);

        return okJson({
          sucesso: true,
          vendaId: vendaAtualizada.id,
          mes: params.mes,
          parcela: parcelaAtualizada,
          totalComissoesAtualizado: vendaAtualizada.totalComissoes,
        });
      } catch (err) {
        return failText(`Erro ao atualizar parcela: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'registrar_repasse_empresa',
    'Registra ou atualiza o status de repasse de comissão da empresa mãe para uma empresa filha em uma parcela específica.',
    {
      vendaId: z.string().describe('ID da venda'),
      mes: z.string().regex(/^\d{4}-\d{2}$/, 'Use o formato YYYY-MM'),
      repasseEmpresaPago: z.boolean().describe('true se o repasse foi pago'),
      dataRepasseEmpresa: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      comprovanteRepasseEmpresa: z.string().optional().describe('Número do comprovante ou lote'),
      observacaoRepasseEmpresa: z.string().optional(),
    },
    async (params) => {
      try {
        if (!userContext.podeGerenciarRepasse) {
          return failText(
            `Permissão negada: o usuário ${userContext.nome} (${userContext.role}) não possui permissão para registrar repasses entre empresas.`
          );
        }

        const vendas = await fetchVendas();
        const venda = vendas.find(
          (v) => v.id === params.vendaId && isVendaVisivelParaUsuario(v, userContext)
        );
        if (!venda) return failText(`Venda ${params.vendaId} não encontrada ou fora do seu escopo.`);

        const parcelaAtual = venda.projecaoMensal?.[params.mes];
        if (!parcelaAtual) {
          return failText(`Parcela do mês ${params.mes} não encontrada na venda ${params.vendaId}.`);
        }

        const parcelaAtualizada: MesProjecao = {
          ...parcelaAtual,
          repasseEmpresaPago: params.repasseEmpresaPago,
          dataRepasseEmpresa:
            params.dataRepasseEmpresa ??
            (params.repasseEmpresaPago ? new Date().toISOString().slice(0, 10) : parcelaAtual.dataRepasseEmpresa),
          comprovanteRepasseEmpresa:
            params.comprovanteRepasseEmpresa ?? parcelaAtual.comprovanteRepasseEmpresa,
          observacaoRepasseEmpresa:
            params.observacaoRepasseEmpresa ?? parcelaAtual.observacaoRepasseEmpresa,
        };

        const vendaAtualizada: LancamentoVenda = {
          ...venda,
          projecaoMensal: {
            ...venda.projecaoMensal,
            [params.mes]: parcelaAtualizada,
          },
        };

        await saveVenda(vendaAtualizada);

        return okJson({
          sucesso: true,
          vendaId: vendaAtualizada.id,
          mes: params.mes,
          repasse: {
            repasseEmpresaPago: parcelaAtualizada.repasseEmpresaPago,
            dataRepasseEmpresa: parcelaAtualizada.dataRepasseEmpresa,
            comprovanteRepasseEmpresa: parcelaAtualizada.comprovanteRepasseEmpresa,
            observacaoRepasseEmpresa: parcelaAtualizada.observacaoRepasseEmpresa,
          },
        });
      } catch (err) {
        return failText(`Erro ao registrar repasse: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'cadastrar_ou_atualizar_vendedor',
    'Cria um novo vendedor ou atualiza um vendedor existente na tabela vendedores.',
    {
      id: z.string().optional().describe('ID do vendedor (omitir para criar novo)'),
      nome: z.string().min(2),
      email: z.string().email(),
      ativo: z.boolean().optional().default(true),
      percentualComissao: z.number().min(0).max(100).optional().default(0),
      empresaId: z.string().optional(),
    },
    async (params) => {
      try {
        if (!userContext.podeCadastrarVendedores) {
          return failText(
            `Permissão negada: o usuário ${userContext.nome} (${userContext.role}) não possui permissão para cadastrar ou editar vendedores.`
          );
        }

        const empresaAlvo = params.empresaId || userContext.empresaId;
        if (!isEmpresaPermitida(empresaAlvo, userContext)) {
          return failText(`Acesso negado à empresa ${empresaAlvo}.`);
        }

        const vendedor: Vendedor = {
          id: params.id || gerarId('vend'),
          nome: params.nome.trim(),
          email: params.email.trim().toLowerCase(),
          ativo: params.ativo,
          percentualComissao: params.percentualComissao,
          empresaId: empresaAlvo,
        };

        await saveVendedor(vendedor);

        return okJson({
          sucesso: true,
          operacao: params.id ? 'atualizado' : 'criado',
          vendedor,
        });
      } catch (err) {
        return failText(`Erro ao salvar vendedor: ${(err as Error).message}`);
      }
    }
  );

  // =========================================================================
  // TOOLS CRM v2.1 (Pipeline de Oportunidades, Timeline 360° e Ficha Cliente)
  // =========================================================================

  server.tool(
    'listar_oportunidades',
    'Lista oportunidades do funil CRM (pré-venda) com filtros por status, etapa, segmento, temperatura e busca textual.',
    {
      empresaId: z.string().optional().describe('ID da empresa (opcional)'),
      status: z.enum(['aberta', 'ganha', 'perdida']).optional().describe('Status da oportunidade'),
      etapaId: z.string().optional().describe('ID da etapa do funil'),
      segmento: z.enum(['Imóveis', 'Autos Leves', 'Pesados']).optional(),
      temperatura: z.enum(['frio', 'morno', 'quente']).optional(),
      busca: z.string().optional().describe('Busca por título, cliente ou vendedor'),
    },
    async ({ empresaId, status, etapaId, segmento, temperatura, busca }) => {
      try {
        if (empresaId && !isEmpresaPermitida(empresaId, userContext)) {
          return failText(`Acesso negado à empresa ${empresaId}.`);
        }

        const [etapas, oportunidades] = await Promise.all([
          fetchCrmEtapas(),
          fetchCrmOportunidades(),
        ]);

        const termo = normalizeText(busca);
        const filtradas = oportunidades.filter((op) => {
          if (!isEmpresaPermitida(op.empresaId, userContext)) return false;
          if (empresaId && op.empresaId !== empresaId) return false;
          if (userContext.role === 'vendedor') {
            const matchId = Boolean(userContext.vendedorId && op.vendedorId === userContext.vendedorId);
            const matchNome =
              Boolean(op.vendedorNome) &&
              normalizeText(op.vendedorNome) === normalizeText(userContext.nome);
            if (!matchId && !matchNome) return false;
          }
          if (status && op.status !== status) return false;
          if (etapaId && op.etapaId !== etapaId) return false;
          if (segmento && op.segmento !== segmento) return false;
          if (temperatura && op.temperatura !== temperatura) return false;
          if (termo) {
            const texto = normalizeText(`${op.titulo} ${op.clienteNome || ''} ${op.vendedorNome || ''}`);
            if (!texto.includes(termo)) return false;
          }
          return true;
        });

        const vgvTotal = round2(
          filtradas.reduce((acc, o) => acc + Number(o.valorCreditoEstimado || 0), 0)
        );

        return okJson({
          total: filtradas.length,
          vgvTotalEstimado: vgvTotal,
          etapasDisponiveis: etapas.filter((e) => isEmpresaPermitida(e.empresaId, userContext)),
          oportunidades: filtradas,
        });
      } catch (err) {
        return failText(`Erro ao listar oportunidades: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'criar_ou_mover_oportunidade',
    'Cria uma nova oportunidade no pipeline CRM ou move/atualiza uma oportunidade existente (etapa, status, temperatura ou motivo de perda).',
    {
      id: z.string().optional().describe('ID da oportunidade (omitir para criar nova)'),
      empresaId: z.string().optional().describe('ID da empresa (padrão: empresa do usuário)'),
      clienteId: z.string().optional().describe('ID do cliente (obrigatório ao criar)'),
      titulo: z.string().optional().describe('Título da oportunidade (obrigatório ao criar)'),
      segmento: z.enum(['Imóveis', 'Autos Leves', 'Pesados']).optional(),
      etapaId: z.string().optional().describe('ID da etapa destino'),
      vendedorId: z.string().optional(),
      administradoraId: z.string().optional(),
      tabela: z.string().optional(),
      qtdParcelas: z.number().int().positive().optional(),
      valorCreditoEstimado: z.number().nonnegative().optional(),
      valorParcelaEstimado: z.number().nonnegative().optional(),
      temperatura: z.enum(['frio', 'morno', 'quente']).optional(),
      origem: z.string().optional(),
      status: z.enum(['aberta', 'ganha', 'perdida']).optional(),
      motivoPerda: z.string().optional(),
      observacoes: z.string().optional(),
    },
    async (params) => {
      try {
        if (!userContext.podeEditarVendas && userContext.role !== 'vendedor') {
          return failText(`Permissão negada para editar oportunidades CRM.`);
        }

        const [existentes, clientes, vendedores, administradoras, empresas, etapas] = await Promise.all([
          fetchCrmOportunidades(),
          fetchClientes(),
          fetchVendedores(),
          fetchAdministradoras(),
          fetchEmpresas(),
          fetchCrmEtapas(),
        ]);

        const atual = params.id ? existentes.find((o) => o.id === params.id) : undefined;
        if (params.id && !atual) {
          return failText(`Oportunidade ${params.id} não encontrada.`);
        }
        const empresaAlvo =
          userContext.role === 'vendedor'
            ? userContext.empresaId
            : (params.empresaId || atual?.empresaId || userContext.empresaId);
        if (!isEmpresaPermitida(empresaAlvo, userContext)) {
          return failText(`Acesso negado à empresa ${empresaAlvo}.`);
        }
        if (atual && userContext.role === 'vendedor' && !matchesVendedorContext(userContext, atual.vendedorId, atual.vendedorNome)) {
          return failText('Acesso negado: esta oportunidade não pertence à sua carteira.');
        }

        const clienteIdFinal = params.clienteId || atual?.clienteId;
        if (!clienteIdFinal) {
          return failText('clienteId é obrigatório para criar uma oportunidade.');
        }
        const cliObj = clientes.find((c) => c.id === clienteIdFinal);
        if (userContext.role === 'vendedor' && cliObj) {
          const [vendas, tarefas] = await Promise.all([fetchVendas(), fetchCrmTarefas()]);
          const cliOk = isClienteVisivelParaUsuario(cliObj, userContext, {
            vendasVisiveis: vendas.filter((v) => isVendaVisivelParaUsuario(v, userContext)),
            oportunidadesVisiveis: existentes.filter((o) =>
              matchesVendedorContext(userContext, o.vendedorId, o.vendedorNome)
            ),
            tarefasVisiveis: tarefas.filter(
              (t) =>
                matchesVendedorContext(userContext, t.responsavelId, t.responsavelNome) ||
                t.responsavelId === userContext.usuarioId
            ),
          });
          if (!cliOk) {
            return failText('Acesso negado: este cliente não pertence à sua carteira.');
          }
        }

        const tituloFinal = params.titulo?.trim() || atual?.titulo;
        if (!tituloFinal) {
          return failText('titulo é obrigatório para criar uma oportunidade.');
        }

        const etapasEmp = etapas
          .filter((e) => e.empresaId === empresaAlvo)
          .sort((a, b) => a.ordem - b.ordem);
        const etapaFinalId = params.etapaId || atual?.etapaId || etapasEmp[0]?.id || `etp_${empresaAlvo}_1`;
        const etapaObj = etapas.find((e) => e.id === etapaFinalId);

        const vendedorIdFinal =
          userContext.role === 'vendedor'
            ? (userContext.vendedorId || atual?.vendedorId)
            : (params.vendedorId || atual?.vendedorId || userContext.vendedorId);
        const vendObj = vendedores.find((v) => v.id === vendedorIdFinal);
        const admIdFinal = params.administradoraId ?? atual?.administradoraId;
        const administradorasVisiveis = administradoras.filter((a) =>
          isAdministradoraVisivelParaUsuario(a, userContext, empresas)
        );
        const admObj = administradorasVisiveis.find((a) => a.id === admIdFinal);
        if (
          params.administradoraId &&
          !admObj &&
          administradoras.some((a) => a.id === params.administradoraId)
        ) {
          return failText(`Acesso negado à administradora ${params.administradoraId}.`);
        }

        const statusFinal: CrmStatusOportunidade =
          params.status ||
          (etapaObj?.tipo === 'ganho'
            ? 'ganha'
            : etapaObj?.tipo === 'perdido'
              ? 'perdida'
              : atual?.status || 'aberta');

        const oportunidade: CrmOportunidade = {
          id: atual?.id || gerarId('opp'),
          empresaId: empresaAlvo,
          clienteId: clienteIdFinal,
          clienteNome: cliObj?.nome || atual?.clienteNome,
          vendedorId: vendedorIdFinal,
          vendedorNome: vendObj?.nome || atual?.vendedorNome,
          etapaId: etapaFinalId,
          administradoraId: admIdFinal,
          administradoraNome: admObj?.nome || atual?.administradoraNome,
          tabela: params.tabela ?? atual?.tabela,
          qtdParcelas: params.qtdParcelas ?? atual?.qtdParcelas,
          titulo: tituloFinal,
          segmento: params.segmento || atual?.segmento || 'Imóveis',
          valorCreditoEstimado: params.valorCreditoEstimado ?? atual?.valorCreditoEstimado ?? 0,
          valorParcelaEstimado: params.valorParcelaEstimado ?? atual?.valorParcelaEstimado,
          origem: params.origem ?? atual?.origem,
          temperatura: (params.temperatura || atual?.temperatura || 'morno') as CrmTemperatura,
          probabilidade: statusFinal === 'ganha' ? 100 : statusFinal === 'perdida' ? 0 : atual?.probabilidade ?? 40,
          dataPrevisaoFechamento: atual?.dataPrevisaoFechamento,
          status: statusFinal,
          motivoPerda: params.motivoPerda ?? atual?.motivoPerda,
          observacoes: params.observacoes ?? atual?.observacoes,
          vendaGeradaId: atual?.vendaGeradaId,
        };

        await saveCrmOportunidade(oportunidade);

        return okJson({
          sucesso: true,
          operacao: atual ? 'atualizada' : 'criada',
          oportunidade,
        });
      } catch (err) {
        return failText(`Erro ao salvar oportunidade: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'registrar_interacao',
    'Registra um contato, nota, mensagem de WhatsApp, ligação ou follow-up na timeline 360° do cliente.',
    {
      clienteId: z.string().describe('ID do cliente'),
      tipo: z.enum(['nota', 'whatsapp', 'ligacao', 'email', 'reuniao', 'status_pos_venda', 'sistema']).default('nota'),
      direcao: z.enum(['entrada', 'saida', 'interno']).default('interno'),
      resumo: z.string().min(2).describe('Resumo curto da interação'),
      detalhes: z.string().optional().describe('Detalhes completos do contato'),
      oportunidadeId: z.string().optional(),
      vendaId: z.string().optional(),
      empresaId: z.string().optional(),
    },
    async (params) => {
      try {
        if (!userContext.podeEditarVendas && userContext.role !== 'vendedor') {
          return failText('Permissão negada para registrar interações na timeline.');
        }

        const clientes = await fetchClientes();
        const cli = clientes.find((c) => c.id === params.clienteId);
        const empresaAlvo =
          userContext.role === 'vendedor'
            ? userContext.empresaId
            : (params.empresaId || cli?.empresaId || userContext.empresaId);
        if (!isEmpresaPermitida(empresaAlvo, userContext)) {
          return failText(`Acesso negado à empresa ${empresaAlvo}.`);
        }
        if (userContext.role === 'vendedor') {
          if (!cli) {
            return failText('Cliente não encontrado na sua carteira.');
          }
          const [vendas, opps, tarefas] = await Promise.all([
            fetchVendas(),
            fetchCrmOportunidades(),
            fetchCrmTarefas(),
          ]);
          const cliOk = isClienteVisivelParaUsuario(cli, userContext, {
            vendasVisiveis: vendas.filter((v) => isVendaVisivelParaUsuario(v, userContext)),
            oportunidadesVisiveis: opps.filter((o) =>
              matchesVendedorContext(userContext, o.vendedorId, o.vendedorNome)
            ),
            tarefasVisiveis: tarefas.filter(
              (t) =>
                matchesVendedorContext(userContext, t.responsavelId, t.responsavelNome) ||
                t.responsavelId === userContext.usuarioId
            ),
          });
          if (!cliOk) {
            return failText('Acesso negado: você só pode registrar interações de clientes da sua carteira.');
          }
        }

        const interacao: CrmInteracao = {
          id: gerarId('int'),
          empresaId: empresaAlvo,
          clienteId: params.clienteId,
          oportunidadeId: params.oportunidadeId,
          vendaId: params.vendaId,
          usuarioId: userContext.usuarioId,
          usuarioNome: userContext.nome,
          tipo: params.tipo as CrmTipoInteracao,
          direcao: params.direcao as CrmDirecaoInteracao,
          resumo: params.resumo.trim(),
          detalhes: params.detalhes?.trim(),
          ocorridoEm: new Date().toISOString(),
        };

        await saveCrmInteracao(interacao);

        return okJson({
          sucesso: true,
          interacao,
        });
      } catch (err) {
        return failText(`Erro ao registrar interação: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'obter_cliente_360',
    'Retorna a Ficha 360° completa de um cliente: dados cadastrais, oportunidades no funil, contratos/cotas com saúde de parcelas e últimas 20 interações.',
    {
      clienteId: z.string().optional().describe('ID exato do cliente'),
      nome: z.string().optional().describe('Nome (ou parte do nome) do cliente caso não tenha o ID'),
    },
    async ({ clienteId, nome }) => {
      try {
        if (!clienteId && !nome) {
          return failText('Informe clienteId ou nome para consultar a Ficha 360°.');
        }

        const [clientes, vendas, oportunidades, etapas, todasTarefas] = await Promise.all([
          fetchClientes(),
          fetchVendas(),
          fetchCrmOportunidades(),
          fetchCrmEtapas(),
          fetchCrmTarefas(),
        ]);

        const vendasVisiveis = vendas.filter((v) => isVendaVisivelParaUsuario(v, userContext));
        const oportunidadesVisiveis = oportunidades.filter(
          (o) =>
            isEmpresaPermitida(o.empresaId, userContext) &&
            matchesVendedorContext(userContext, o.vendedorId, o.vendedorNome)
        );
        const tarefasVisiveis = todasTarefas.filter(
          (t) =>
            isEmpresaPermitida(t.empresaId, userContext) &&
            (matchesVendedorContext(userContext, t.responsavelId, t.responsavelNome) ||
              t.responsavelId === userContext.usuarioId)
        );

        const clientesPermitidos = clientes.filter((c) =>
          isClienteVisivelParaUsuario(c, userContext, {
            vendasVisiveis,
            oportunidadesVisiveis,
            tarefasVisiveis,
          })
        );
        const termo = normalizeText(nome);
        const cliente = clienteId
          ? clientesPermitidos.find((c) => c.id === clienteId)
          : clientesPermitidos.find((c) => normalizeText(c.nome).includes(termo));

        if (!cliente) {
          return failText('Cliente não encontrado no escopo do usuário.');
        }

        const nomeCliNorm = normalizeText(cliente.nome);
        const contratos = vendasVisiveis.filter(
          (v) =>
            !v.isVendaEspelho &&
            (v.clienteId === cliente.id || (!v.clienteId && normalizeText(v.cliente) === nomeCliNorm))
        );

        const oppsCliente = oportunidadesVisiveis.filter((o) => o.clienteId === cliente.id);

        const interacoes = (await fetchCrmInteracoes(cliente.id)).slice(0, 20);
        const tarefasPendentes = tarefasVisiveis.filter(
          (t) =>
            t.clienteId === cliente.id &&
            (t.status === 'pendente' || t.status === 'em_andamento')
        );

        const resumoContratos = contratos.map((c) => {
          const parcelas = Object.values(c.projecaoMensal || {}).filter((p) => p.valorVenda > 0);
          return {
            vendaId: c.id,
            pac: c.pac,
            segmento: c.segmento,
            administradora: c.administradoraNome,
            valorCredito: c.valorVenda,
            valorParcela: c.valorParcela,
            statusCliente: c.statusCliente,
            statusPosVenda: c.statusPosVenda || 'Em Dias',
            parcelasTotais: parcelas.length,
            parcelasPagas: parcelas.filter((p) => p.status === 'Paga').length,
            parcelasVencidas: parcelas.filter((p) => p.status === 'Vencida').length,
          };
        });

        return okJson({
          cliente,
          oportunidades: oppsCliente.map((o) => ({
            ...o,
            etapaNome: etapas.find((e) => e.id === o.etapaId)?.nome,
          })),
          contratos: resumoContratos,
          tarefasPendentes,
          ultimasInteracoes: interacoes,
        });
      } catch (err) {
        return failText(`Erro ao consultar Ficha 360° do cliente: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'listar_tarefas',
    'Lista tarefas e follow-ups do Meu Dia (com filtro por status, atrasadas, cliente e vendedor), respeitando o isolamento multi-tenant.',
    {
      status: z.enum(['pendente', 'em_andamento', 'concluida', 'cancelada', 'abertas']).optional(),
      apenasAtrasadas: z.boolean().optional(),
      clienteId: z.string().optional(),
      vendedorId: z.string().optional(),
      empresaId: z.string().optional(),
    },
    async (params) => {
      try {
        if (params.empresaId && !isEmpresaPermitida(params.empresaId, userContext)) {
          return failText(`Acesso negado à empresa ${params.empresaId}.`);
        }
        const todas = await fetchCrmTarefas();
        const hojeISO = new Date().toISOString().slice(0, 10);

        const filtradas = todas.filter((t) => {
          if (!isEmpresaPermitida(t.empresaId, userContext)) return false;
          if (params.empresaId && t.empresaId !== params.empresaId) return false;
          if (userContext.role === 'vendedor') {
            const vId = userContext.vendedorId;
            const uId = userContext.usuarioId;
            const vNome = normalizeText(userContext.nome);
            const bate =
              (vId && t.responsavelId === vId) ||
              (uId && t.responsavelId === uId) ||
              (t.responsavelNome && normalizeText(t.responsavelNome) === vNome);
            if (!bate) return false;
          }
          if (params.clienteId && t.clienteId !== params.clienteId) return false;
          if (params.vendedorId && t.responsavelId !== params.vendedorId) return false;
          if (params.status === 'abertas') {
            if (t.status !== 'pendente' && t.status !== 'em_andamento') return false;
          } else if (params.status && t.status !== params.status) {
            return false;
          }
          if (params.apenasAtrasadas) {
            if (t.status === 'concluida' || t.status === 'cancelada' || t.dataVencimento >= hojeISO) {
              return false;
            }
          }
          return true;
        });

        return okJson({
          total: filtradas.length,
          atrasadas: filtradas.filter(
            (t) => (t.status === 'pendente' || t.status === 'em_andamento') && t.dataVencimento < hojeISO
          ).length,
          tarefas: filtradas,
        });
      } catch (err) {
        return failText(`Erro ao listar tarefas CRM: ${(err as Error).message}`);
      }
    }
  );

  server.tool(
    'criar_ou_concluir_tarefa',
    'Cria uma nova tarefa/follow-up no Meu Dia ou atualiza uma existente (inclusive concluindo e registrando na timeline do cliente).',
    {
      tarefaId: z.string().optional().describe('Se informado, atualiza a tarefa existente'),
      titulo: z.string().min(2).optional().describe('Obrigatório ao criar nova tarefa'),
      descricao: z.string().optional(),
      tipo: z.enum(['follow_up', 'cobranca', 'pos_venda', 'reuniao', 'ligacao', 'whatsapp', 'outro']).optional(),
      prioridade: z.enum(['baixa', 'media', 'alta', 'urgente']).optional(),
      status: z.enum(['pendente', 'em_andamento', 'concluida', 'cancelada']).optional(),
      dataVencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('YYYY-MM-DD'),
      horaVencimento: z.string().optional(),
      clienteId: z.string().optional(),
      oportunidadeId: z.string().optional(),
      vendaId: z.string().optional(),
      responsavelId: z.string().optional(),
      empresaId: z.string().optional(),
    },
    async (params) => {
      try {
        if (!userContext.podeEditarVendas && userContext.role !== 'vendedor') {
          return failText('Permissão negada para criar ou alterar tarefas no CRM.');
        }

        const [todas, clientes, vendedores] = await Promise.all([
          fetchCrmTarefas(),
          fetchClientes(),
          fetchVendedores(),
        ]);

        const atual = params.tarefaId ? todas.find((t) => t.id === params.tarefaId) : undefined;
        if (params.tarefaId && !atual) {
          return failText(`Tarefa ${params.tarefaId} não encontrada.`);
        }

        const empresaAlvo = params.empresaId || atual?.empresaId || userContext.empresaId;
        if (!isEmpresaPermitida(empresaAlvo, userContext)) {
          return failText(`Acesso negado à empresa ${empresaAlvo}.`);
        }

        const tituloFinal = params.titulo?.trim() || atual?.titulo;
        if (!tituloFinal) {
          return failText('Informe o título para criar a tarefa.');
        }

        const clienteIdFinal = params.clienteId ?? atual?.clienteId;
        const cliObj = clienteIdFinal ? clientes.find((c) => c.id === clienteIdFinal) : undefined;
        const respIdFinal =
          params.responsavelId ?? atual?.responsavelId ?? userContext.vendedorId ?? userContext.usuarioId;
        const vendObj = respIdFinal ? vendedores.find((v) => v.id === respIdFinal) : undefined;

        const statusFinal: CrmStatusTarefa = params.status || atual?.status || 'pendente';
        const agora = new Date().toISOString();
        const concluidaEmFinal =
          statusFinal === 'concluida' ? atual?.concluidaEm || agora : undefined;

        const tarefa: CrmTarefa = {
          id: atual?.id || gerarId('tsk'),
          empresaId: empresaAlvo,
          clienteId: clienteIdFinal,
          clienteNome: cliObj?.nome || atual?.clienteNome,
          oportunidadeId: params.oportunidadeId ?? atual?.oportunidadeId,
          vendaId: params.vendaId ?? atual?.vendaId,
          responsavelId: respIdFinal,
          responsavelNome: vendObj?.nome || atual?.responsavelNome || userContext.nome,
          tipo: (params.tipo || atual?.tipo || 'follow_up') as CrmTipoTarefa,
          titulo: tituloFinal,
          descricao: params.descricao ?? atual?.descricao,
          prioridade: (params.prioridade || atual?.prioridade || 'media') as CrmPrioridadeTarefa,
          status: statusFinal,
          dataVencimento: params.dataVencimento || atual?.dataVencimento || agora.slice(0, 10),
          horaVencimento: params.horaVencimento ?? atual?.horaVencimento,
          origemRegra: atual?.origemRegra,
          chaveDeduplicacao: atual?.chaveDeduplicacao,
          concluidaEm: concluidaEmFinal,
        };

        await saveCrmTarefa(tarefa);

        if (statusFinal === 'concluida' && atual?.status !== 'concluida' && tarefa.clienteId) {
          await saveCrmInteracao({
            id: gerarId('int'),
            empresaId: tarefa.empresaId,
            clienteId: tarefa.clienteId,
            oportunidadeId: tarefa.oportunidadeId,
            vendaId: tarefa.vendaId,
            usuarioId: userContext.usuarioId,
            usuarioNome: userContext.nome,
            tipo: tarefa.tipo === 'whatsapp' ? 'whatsapp' : tarefa.tipo === 'ligacao' ? 'ligacao' : 'nota',
            direcao: 'saida',
            resumo: `Tarefa concluída: ${tarefa.titulo}`,
            detalhes: tarefa.descricao,
            ocorridoEm: agora,
          });
        }

        return okJson({
          sucesso: true,
          operacao: atual ? 'atualizada' : 'criada',
          tarefa,
        });
      } catch (err) {
        return failText(`Erro ao salvar tarefa CRM: ${(err as Error).message}`);
      }
    }
  );

  // =========================================================================
  // RESOURCES MCP (3 recursos de contexto escopados ao usuário)
  // =========================================================================

  server.resource(
    'visao-geral-dominio',
    'gestao://schema/visao-geral',
    {
      description: 'Documentação do domínio, entidades, status e regras de negócio do sistema Gestão de Parcelas.',
      mimeType: 'text/markdown',
    },
    async () => ({
      contents: [
        {
          uri: 'gestao://schema/visao-geral',
          mimeType: 'text/markdown',
          text: [
            '# Gestão de Parcelas — Visão Geral do Domínio',
            '',
            `Usuário conectado: **${userContext.nome}** (${userContext.role}) — Empresa principal: \`${userContext.empresaId}\`.`,
            '',
            '## Isolamento e Segurança',
            '- Cada usuário possui seu próprio token MCP individual.',
            '- Todas as consultas e alterações respeitam automaticamente o escopo de empresa, vendedor e permissões do usuário autenticado.',
            '- Exclusões destrutivas não são expostas por este servidor MCP.',
            '- Credenciais e senhas de usuários nunca são expostas.',
          ].join('\n'),
        },
      ],
    })
  );

  server.resource(
    'empresas-cadastradas',
    'gestao://dados/empresas',
    {
      description: 'Lista de empresas acessíveis ao usuário conectado em JSON.',
      mimeType: 'application/json',
    },
    async () => {
      const empresas = (await fetchEmpresas()).filter((e) =>
        isEmpresaPermitida(e.id, userContext)
      );
      return {
        contents: [
          {
            uri: 'gestao://dados/empresas',
            mimeType: 'application/json',
            text: JSON.stringify(empresas, null, 2),
          },
        ],
      };
    }
  );

  server.resource(
    'regras-vigentes',
    'gestao://dados/regras',
    {
      description: 'Regras Master e Regras Filha acessíveis ao usuário conectado em JSON.',
      mimeType: 'application/json',
    },
    async () => {
      const podeConsultarRegras =
        userContext.podeVerFinanceiro ||
        userContext.isSuperMaster ||
        userContext.role === 'master' ||
        Boolean(userContext.permissoes.cadastrarRegras);
      if (!podeConsultarRegras) {
        return {
          contents: [
            {
              uri: 'gestao://dados/regras',
              mimeType: 'application/json',
              text: JSON.stringify(
                { erro: 'Acesso negado: perfil sem permissão financeira para ler regras de comissão.' },
                null,
                2
              ),
            },
          ],
        };
      }
      const [regrasMaster, regrasFilha] = await Promise.all([
        fetchRegrasMaster(),
        fetchRegrasFilha(),
      ]);
      const masterFiltradas = regrasMaster.filter(
        (r) => !r.empresaId || isEmpresaPermitida(r.empresaId, userContext)
      );
      const filhaFiltradas = regrasFilha.filter((rf) =>
        isEmpresaPermitida(rf.empresaFilhaId, userContext)
      );
      return {
        contents: [
          {
            uri: 'gestao://dados/regras',
            mimeType: 'application/json',
            text: JSON.stringify(
              { regrasMaster: masterFiltradas, regrasFilha: filhaFiltradas },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // =========================================================================
  // PROMPTS MCP (3 fluxos prontos para qualquer IA)
  // =========================================================================

  server.prompt(
    'analise-inadimplencia',
    'Audita parcelas vencidas e clientes com pós-venda crítico (Vai Atrasar / Vai Cancelar) e gera um plano de ação priorizado.',
    {
      empresaId: z.string().optional().describe('ID da empresa (opcional)'),
    },
    ({ empresaId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Faça uma auditoria completa de inadimplência no Gestão de Parcelas${empresaId ? ` para a empresa ${empresaId}` : ''}.
1. Use a ferramenta \`listar_parcelas\` com \`apenasInadimplentes: true\`${empresaId ? ` e \`empresaId: "${empresaId}"\`` : ''}.
2. Use \`listar_vendas\` filtrando por \`statusPosVenda: "Vai Atrasar"\` e depois \`statusPosVenda: "Vai Cancelar"\`.
3. Consolide em Português BR: total em risco (R$), top clientes críticos ordenados por comissão em risco, vendedores mais impactados e um plano objetivo de cobrança/retenção.`,
          },
        },
      ],
    })
  );

  server.prompt(
    'fechamento-mensal',
    'Consolida o fechamento financeiro de um mês (YYYY-MM): recebimentos confirmados, pendências, comissões e repasses a empresas filhas.',
    {
      mes: z.string().regex(/^\d{4}-\d{2}$/, 'Use o formato YYYY-MM').describe('Mês de fechamento (ex: 2026-12)'),
      empresaId: z.string().optional().describe('ID da empresa (opcional)'),
    },
    ({ mes, empresaId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Gere o relatório de fechamento mensal de ${mes}${empresaId ? ` para a empresa ${empresaId}` : ''}.
1. Chame \`obter_resumo_executivo\` com \`mesReferencia: "${mes}"\`.
2. Chame \`listar_parcelas\` com \`mes: "${mes}"\` para separar: recebidas vs. pendentes vs. vencidas, além de parcelas com \`repasseEmpresaPago: false\`.
3. Apresente um resumo executivo em Português BR pronto para diretoria financeira, com valores em R$ e lista de pendências acionáveis.`,
          },
        },
      ],
    })
  );

  server.prompt(
    'desempenho-vendedores',
    'Gera ranking de desempenho comercial dos vendedores com volume de crédito, comissões e taxa de retenção.',
    {
      empresaId: z.string().optional().describe('ID da empresa (opcional)'),
    },
    ({ empresaId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Analise o desempenho comercial dos vendedores${empresaId ? ` da empresa ${empresaId}` : ''}.
1. Chame \`listar_vendedores\` com \`incluirMetricas: true\`${empresaId ? ` e \`empresaId: "${empresaId}"\`` : ''}.
2. Monte um ranking ordenado por volume de crédito ativo, destacando taxa de cancelamento, ticket médio e recomendações comerciais em Português BR.`,
          },
        },
      ],
    })
  );

  return server;
}
