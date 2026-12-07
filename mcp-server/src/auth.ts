import crypto from 'node:crypto';
import {
  fetchEmpresas,
  getSupabaseClient,
  type Empresa,
  type LancamentoVenda,
} from './supabaseClient.js';

export type UserRole =
  | 'super_master'
  | 'master'
  | 'editor'
  | 'visualizador'
  | 'financeiro'
  | 'financeiro_master'
  | 'vendedor'
  | 'representante';

export interface UserPermissions {
  visualizar: boolean;
  editarVendas: boolean;
  cadastrarVendedores: boolean;
  cadastrarRegras: boolean;
  receberParcelas?: boolean;
  visualizarDashboardVendedores?: boolean;
  editarParcelas?: boolean;
}

export interface McpUserContext {
  usuarioId: string;
  nome: string;
  email: string;
  role: UserRole;
  empresaId: string;
  vendedorId?: string;
  permissoes: UserPermissions;
  isSuperMaster: boolean;
  canFilterCompany: boolean;
  empresaAtualEhFilha: boolean;
  /** Lista de IDs de empresas permitidas (undefined = todas as empresas) */
  empresasPermitidas?: string[];
  podeEditarVendas: boolean;
  podeEditarParcelas: boolean;
  podeGerenciarRepasse: boolean;
  podeCadastrarVendedores: boolean;
  tokenId?: string;
  tokenNome?: string;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function buildUserContext(
  usuario: {
    id: string;
    nome: string;
    email: string;
    role: UserRole;
    permissoes?: Partial<UserPermissions>;
    empresa_id?: string | null;
    empresaId?: string | null;
    vendedor_id?: string | null;
    vendedorId?: string | null;
  },
  empresas: Empresa[],
  tokenMeta?: { id?: string; nome?: string }
): McpUserContext {
  const emailLower = (usuario.email || '').toLowerCase();
  const isSuperMaster = usuario.role === 'super_master' || emailLower === 'master@apex.com';
  const canFilterCompany = isSuperMaster || usuario.role === 'financeiro_master';
  const empresaId = usuario.empresa_id || usuario.empresaId || 'emp_vertex';
  const vendedorId = usuario.vendedor_id || usuario.vendedorId || undefined;

  const empresaAtual = empresas.find((e) => e.id === empresaId);
  const empresaAtualEhFilha = Boolean(empresaAtual?.empresaMaeId);

  const permissoes: UserPermissions = {
    visualizar: usuario.permissoes?.visualizar ?? true,
    editarVendas: usuario.permissoes?.editarVendas ?? false,
    cadastrarVendedores: usuario.permissoes?.cadastrarVendedores ?? false,
    cadastrarRegras: usuario.permissoes?.cadastrarRegras ?? false,
    receberParcelas: usuario.permissoes?.receberParcelas ?? false,
    visualizarDashboardVendedores: usuario.permissoes?.visualizarDashboardVendedores ?? false,
    editarParcelas: usuario.permissoes?.editarParcelas ?? false,
  };

  let empresasPermitidas: string[] | undefined;
  if (!canFilterCompany) {
    // Empresa própria + empresas filhas caso seja empresa mãe (e não vendedor)
    const filhas =
      !empresaAtualEhFilha && usuario.role !== 'vendedor'
        ? empresas.filter((e) => e.empresaMaeId === empresaId).map((e) => e.id)
        : [];
    empresasPermitidas = Array.from(new Set([empresaId, ...filhas]));
  }

  const podeEditarVendas =
    isSuperMaster ||
    usuario.role === 'master' ||
    usuario.role === 'editor' ||
    Boolean(permissoes.editarVendas);

  const podeEditarParcelas =
    isSuperMaster ||
    usuario.role === 'master' ||
    usuario.role === 'financeiro' ||
    usuario.role === 'financeiro_master' ||
    Boolean(permissoes.editarParcelas) ||
    Boolean(permissoes.receberParcelas);

  const podeGerenciarRepasse =
    isSuperMaster ||
    usuario.role === 'financeiro_master' ||
    (!empresaAtualEhFilha && (usuario.role === 'master' || usuario.role === 'financeiro'));

  const podeCadastrarVendedores =
    isSuperMaster || usuario.role === 'master' || Boolean(permissoes.cadastrarVendedores);

  return {
    usuarioId: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
    role: usuario.role,
    empresaId,
    vendedorId,
    permissoes,
    isSuperMaster,
    canFilterCompany,
    empresaAtualEhFilha,
    empresasPermitidas,
    podeEditarVendas,
    podeEditarParcelas,
    podeGerenciarRepasse,
    podeCadastrarVendedores,
    tokenId: tokenMeta?.id,
    tokenNome: tokenMeta?.nome,
  };
}

export function createSystemAdminContext(): McpUserContext {
  return {
    usuarioId: 'system_mcp_admin',
    nome: 'Administrador Global MCP',
    email: 'mcp@sistema.local',
    role: 'super_master',
    empresaId: 'emp_vertex',
    permissoes: {
      visualizar: true,
      editarVendas: true,
      cadastrarVendedores: true,
      cadastrarRegras: true,
      receberParcelas: true,
      visualizarDashboardVendedores: true,
      editarParcelas: true,
    },
    isSuperMaster: true,
    canFilterCompany: true,
    empresaAtualEhFilha: false,
    empresasPermitidas: undefined,
    podeEditarVendas: true,
    podeEditarParcelas: true,
    podeGerenciarRepasse: true,
    podeCadastrarVendedores: true,
    tokenNome: 'Chave Global de Sistema (MCP_API_KEY)',
  };
}

/**
 * Autentica uma chave MCP (pessoal de um usuário na tabela `mcp_api_keys` ou chave global `MCP_HTTP_API_KEY`/`MCP_API_KEY`).
 * Retorna `McpUserContext` se válido, ou `null` se inválido/revogado.
 */
export async function authenticateMcpToken(rawToken?: string | null): Promise<McpUserContext | null> {
  const token = (rawToken || '').trim();
  if (!token) return null;

  // 1. Tenta autenticar como chave pessoal de um usuário na tabela `mcp_api_keys` (gp_u_...)
  const supabase = getSupabaseClient();
  const keyHash = hashToken(token);

  const { data: keyRow, error: keyErr } = await supabase
    .from('mcp_api_keys')
    .select('id, user_id, name, is_active')
    .eq('key_hash', keyHash)
    .eq('is_active', true)
    .maybeSingle();

  if (!keyErr && keyRow) {
    const [{ data: userRow, error: userErr }, empresas] = await Promise.all([
      supabase
        .from('usuarios')
        .select('id, nome, email, role, permissoes, empresa_id, vendedor_id')
        .eq('id', (keyRow as any).user_id)
        .maybeSingle(),
      fetchEmpresas().catch(() => []),
    ]);

    if (userErr || !userRow) {
      return null;
    }

    // Atualiza last_used_at de forma assíncrona (não bloqueante)
    void supabase
      .from('mcp_api_keys')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', (keyRow as any).id);

    return buildUserContext(userRow as any, empresas, {
      id: (keyRow as any).id,
      nome: (keyRow as any).name,
    });
  }

  // 2. Fallback opcional: chave global MCP_HTTP_API_KEY ou MCP_API_KEY (apenas se configurada no ambiente)
  const globalKey = (process.env.MCP_HTTP_API_KEY || process.env.MCP_API_KEY || '').trim();
  if (globalKey && safeCompare(token, globalKey)) {
    return createSystemAdminContext();
  }

  return null;
}

/**
 * Filtra se uma venda pertence ao escopo de visualização/edição do usuário autenticado.
 */
export function isVendaVisivelParaUsuario(venda: LancamentoVenda, ctx: McpUserContext): boolean {
  if (ctx.canFilterCompany) return true;

  const empVenda = venda.empresaId || 'emp_vertex';
  if (ctx.empresasPermitidas && !ctx.empresasPermitidas.includes(empVenda)) {
    return false;
  }

  // Usuário vendedor (ou com vendedorId vinculado) só vê suas próprias vendas (nunca espelhos)
  if (ctx.role === 'vendedor' || ctx.vendedorId) {
    if (venda.isVendaEspelho) return false;
    const matchId = Boolean(ctx.vendedorId && venda.vendedorId === ctx.vendedorId);
    const matchNome =
      Boolean(venda.vendedorNome) &&
      venda.vendedorNome!.trim().toLowerCase() === ctx.nome.trim().toLowerCase();
    return matchId || matchNome;
  }

  // Empresa filha nunca vê vendas espelho da mãe
  if (ctx.empresaAtualEhFilha && venda.isVendaEspelho) {
    return false;
  }

  return true;
}

/**
 * Valida se o usuário pode operar sobre a empresa informada.
 */
export function isEmpresaPermitida(empresaId: string | undefined, ctx: McpUserContext): boolean {
  if (ctx.canFilterCompany) return true;
  if (!empresaId) return true;
  return Boolean(ctx.empresasPermitidas?.includes(empresaId));
}
