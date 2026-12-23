import { createClient } from '@supabase/supabase-js';
import type {
  LancamentoVenda,
  RegraMaster,
  RegraFilha,
  Vendedor,
  Usuario,
  Empresa,
  Administradora,
  RelatorioComissaoSalvo,
  RelatorioComissaoPdfRegistro,
  BaixaParcialParcela,
} from '../types';
export type { RelatorioComissaoPdfRegistro };
import { INITIAL_ADMINISTRADORAS } from '../data/initialData';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://fisnjgoggqvnvkyyyrwo.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZpc25qZ29nZ3F2bnZreXl5cndvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2OTQ0ODUsImV4cCI6MjA5OTI3MDQ4NX0.MUn5eAm0JMIaTftSjGL4kVWByZqfWhspnyIVmBhYst4';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// ==========================================
// Funções auxiliares para sincronização
// ==========================================

// --- VENDEDORES ---
export const obterVendedoresSupabase = async (): Promise<Vendedor[]> => {
  const { data, error } = await supabase
    .from('vendedores')
    .select('*')
    .order('nome', { ascending: true });

  if (error) {
    console.error('Erro ao buscar vendedores do Supabase:', error);
    throw error;
  }
  return (data || []).map((v: any) => ({
    id: v.id,
    nome: v.nome,
    email: v.email,
    ativo: v.ativo,
    percentualComissao: Number(v.percentual_comissao ?? v.percentualComissao ?? 0),
    empresaId: v.empresa_id || 'emp_vertex'
  }));
};

export const salvarVendedorSupabase = async (vendedor: Vendedor): Promise<void> => {
  try {
    const { error } = await supabase
      .from('vendedores')
      .upsert({
        id: vendedor.id,
        nome: vendedor.nome,
        email: vendedor.email,
        ativo: vendedor.ativo,
        percentual_comissao: vendedor.percentualComissao || 0,
        empresa_id: vendedor.empresaId || 'emp_vertex'
      });

    if (error) {
      if (error.code === '42703') {
        console.warn('Coluna percentual_comissao ou empresa_id não existe no Supabase. Tentando salvar sem campos novos.');
        const { error: retryError } = await supabase
          .from('vendedores')
          .upsert({
            id: vendedor.id,
            nome: vendedor.nome,
            email: vendedor.email,
            ativo: vendedor.ativo
          });
        if (retryError) throw retryError;
      } else {
        throw error;
      }
    }
  } catch (err) {
    console.error('Erro ao salvar vendedor no Supabase:', err);
    throw err;
  }
};

export const excluirVendedorSupabase = async (id: string): Promise<void> => {
  const { error } = await supabase
    .from('vendedores')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Erro ao excluir vendedor no Supabase:', error);
    throw error;
  }
};

// --- REGRAS MASTER ---
export const obterRegrasLocais = (): RegraMaster[] => {
  try {
    const s = localStorage.getItem('apex_regras_master');
    let lista = s ? JSON.parse(s) : [];
    return lista.filter((r: RegraMaster) => !['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9'].includes(r.id));
  } catch { return []; }
};

export const salvarRegraLocal = (regra: RegraMaster): void => {
  const lista = obterRegrasLocais();
  const idx = lista.findIndex(r => r.id === regra.id);
  if (idx >= 0) lista[idx] = regra;
  else lista.push(regra);
  localStorage.setItem('apex_regras_master', JSON.stringify(lista));
};

export const excluirRegraLocal = (id: string): void => {
  const lista = obterRegrasLocais().filter(r => r.id !== id);
  localStorage.setItem('apex_regras_master', JSON.stringify(lista));
};

export const obterRegrasSupabase = async (): Promise<RegraMaster[]> => {
  const regrasLocais = obterRegrasLocais();
  const { data, error } = await supabase
    .from('regras_master')
    .select('*')
    .order('segmento', { ascending: true })
    .order('tabela', { ascending: true });

  if (error) {
    console.warn('Erro ao buscar regras do Supabase, usando locais:', error.message);
    return regrasLocais;
  }

  const regrasRemotas = (data || []).map((r: any) => {
    // Procura versão local para mesclar campos que o banco possa não ter persistido
    const local = regrasLocais.find(rl => rl.id === r.id);

    return {
      id: r.id,
      empresaId: r.empresa_id || local?.empresaId || undefined,
      administradoraId: r.administradora_id || local?.administradoraId || undefined,
      administradoraNome: r.administradora_nome || local?.administradoraNome || undefined,
      segmento: r.segmento,
      tabela: r.tabela,
      qtdParcelas: Number(r.qtd_parcelas ?? r.qtdParcelas ?? local?.qtdParcelas ?? 0),
      tipoTabela: (r.tipo_tabela as any) || local?.tipoTabela || 'Linear',
      percentualComissao: Number(r.percentual_comissao ?? r.percentualComissao ?? local?.percentualComissao ?? 0),
      percentualAdesao: r.percentual_adesao != null ? Number(r.percentual_adesao) : local?.percentualAdesao,
      percentualMensal: r.percentual_mensal != null ? Number(r.percentual_mensal) : local?.percentualMensal,
      percentuaisParcelas: Array.isArray(r.percentuais_parcelas) 
        ? r.percentuais_parcelas.map(Number) 
        : local?.percentuaisParcelas,
      percentualComissaoContemplacao: r.percentual_comissao_contemplacao != null
        ? Number(r.percentual_comissao_contemplacao)
        : local?.percentualComissaoContemplacao
    };
  });

  // Se houver regras locais que não estão no Supabase, inclui elas
  const idsRemotos = new Set(regrasRemotas.map(r => r.id));
  const apenasLocais = regrasLocais.filter(r => !idsRemotos.has(r.id));
  const todasRegras = [...regrasRemotas, ...apenasLocais];

  localStorage.setItem('apex_regras_master', JSON.stringify(todasRegras));
  return todasRegras;
};

export const salvarRegraSupabase = async (regra: RegraMaster): Promise<void> => {
  // Salva no cache local imediatamente
  salvarRegraLocal(regra);

  const payload: Record<string, unknown> = {
    id: regra.id,
    segmento: regra.segmento,
    tabela: regra.tabela,
    qtd_parcelas: regra.qtdParcelas,
    tipo_tabela: regra.tipoTabela || 'Linear',
    percentual_comissao: regra.percentualComissao,
  };
  if (regra.empresaId) payload.empresa_id = regra.empresaId;
  if (regra.administradoraId) payload.administradora_id = regra.administradoraId;
  if (regra.administradoraNome) payload.administradora_nome = regra.administradoraNome;
  if (regra.percentualAdesao != null) payload.percentual_adesao = regra.percentualAdesao;
  if (regra.percentualMensal != null) payload.percentual_mensal = regra.percentualMensal;
  if (regra.percentuaisParcelas && Array.isArray(regra.percentuaisParcelas)) {
    payload.percentuais_parcelas = regra.percentuaisParcelas;
  }
  if (regra.percentualComissaoContemplacao != null) {
    payload.percentual_comissao_contemplacao = regra.percentualComissaoContemplacao;
  }

  try {
    const { error } = await supabase.from('regras_master').upsert(payload);
    if (error) {
      console.warn('Tentando salvar regra com campos básicos por incompatibilidade de schema:', error.message);
      // Fallback: salva apenas as colunas básicas
      await supabase.from('regras_master').upsert({
        id: regra.id,
        segmento: regra.segmento,
        tabela: regra.tabela,
        qtd_parcelas: regra.qtdParcelas,
        percentual_comissao: regra.percentualComissao,
      });
    }
  } catch (err) {
    console.warn('Erro ao persistir no Supabase (dados seguros no cache local):', err);
  }
};

export const excluirRegraSupabase = async (id: string): Promise<void> => {
  excluirRegraLocal(id);
  try {
    const { error } = await supabase
      .from('regras_master')
      .delete()
      .eq('id', id);

    if (error) console.warn('Aviso ao excluir regra remota:', error.message);
  } catch (err) {
    console.warn('Erro ao excluir regra remota:', err);
  }
};

// --- REGRAS FILHA ---
export const obterRegrasFilhaLocal = (): RegraFilha[] => {
  try {
    const s = localStorage.getItem('apex_regras_filha');
    return s ? JSON.parse(s) : [];
  } catch { return []; }
};

export const salvarRegraFilhaLocal = (regra: RegraFilha): void => {
  const lista = obterRegrasFilhaLocal();
  const idx = lista.findIndex(r => r.id === regra.id);
  if (idx >= 0) lista[idx] = regra;
  else lista.push(regra);
  localStorage.setItem('apex_regras_filha', JSON.stringify(lista));
};

export const excluirRegraFilhaLocal = (id: string): void => {
  const lista = obterRegrasFilhaLocal().filter(r => r.id !== id);
  localStorage.setItem('apex_regras_filha', JSON.stringify(lista));
};

export const obterRegrasFilhaSupabase = async (empresaFilhaId?: string): Promise<RegraFilha[]> => {
  const locais = obterRegrasFilhaLocal();
  try {
    let query = supabase
      .from('regras_filha')
      .select('*')
      .order('created_at', { ascending: true });

    if (empresaFilhaId) {
      query = query.eq('empresa_filha_id', empresaFilhaId);
    }

    const { data, error } = await query;
    if (error || !data) {
      return empresaFilhaId ? locais.filter(l => l.empresaFilhaId === empresaFilhaId) : locais;
    }

    const remotas = data.map((r: any) => {
      const local = locais.find(l => l.id === r.id || (l.regraMasterId === r.regra_master_id && l.empresaFilhaId === r.empresa_filha_id));
      return {
        id: r.id,
        empresaFilhaId: r.empresa_filha_id,
        regraMasterId: r.regra_master_id,
        administradoraId: r.administradora_id || local?.administradoraId || undefined,
        administradoraNome: r.administradora_nome || local?.administradoraNome || undefined,
        tipoTabela: (r.tipo_tabela as any) || local?.tipoTabela || 'Linear',
        percentualComissao: Number(r.percentual_comissao ?? local?.percentualComissao ?? 0),
        percentualAdesao: r.percentual_adesao != null ? Number(r.percentual_adesao) : local?.percentualAdesao,
        percentualMensal: r.percentual_mensal != null ? Number(r.percentual_mensal) : local?.percentualMensal,
        percentuaisParcelas: Array.isArray(r.percentuais_parcelas) 
          ? r.percentuais_parcelas.map(Number) 
          : local?.percentuaisParcelas,
        percentualComissaoContemplacao: r.percentual_comissao_contemplacao != null
          ? Number(r.percentual_comissao_contemplacao)
          : local?.percentualComissaoContemplacao
      };
    });

    const idsRemotos = new Set(remotas.map(r => r.id));
    const apenasLocais = locais.filter(l => !idsRemotos.has(l.id));
    const todas = [...remotas, ...apenasLocais];
    localStorage.setItem('apex_regras_filha', JSON.stringify(todas));

    return empresaFilhaId ? todas.filter(t => t.empresaFilhaId === empresaFilhaId) : todas;
  } catch {
    return empresaFilhaId ? locais.filter(l => l.empresaFilhaId === empresaFilhaId) : locais;
  }
};

export const salvarRegraFilhaSupabase = async (regra: RegraFilha): Promise<void> => {
  // Salva no cache local imediatamente
  salvarRegraFilhaLocal(regra);

  const payload: Record<string, unknown> = {
    id: regra.id,
    empresa_filha_id: regra.empresaFilhaId,
    regra_master_id: regra.regraMasterId,
    tipo_tabela: regra.tipoTabela || 'Linear',
    percentual_comissao: regra.percentualComissao,
  };
  if (regra.administradoraId) payload.administradora_id = regra.administradoraId;
  if (regra.administradoraNome) payload.administradora_nome = regra.administradoraNome;
  if (regra.percentualAdesao != null) payload.percentual_adesao = regra.percentualAdesao;
  if (regra.percentualMensal != null) payload.percentual_mensal = regra.percentualMensal;
  if (regra.percentuaisParcelas && Array.isArray(regra.percentuaisParcelas)) {
    payload.percentuais_parcelas = regra.percentuaisParcelas;
  }
  if (regra.percentualComissaoContemplacao != null) {
    payload.percentual_comissao_contemplacao = regra.percentualComissaoContemplacao;
  }

  try {
    const { error } = await supabase.from('regras_filha').upsert(payload);
    if (error) {
      console.warn('Aviso ao salvar regra_filha no Supabase (dados salvos localmente):', error.message);
    }
  } catch (err) {
    console.warn('Erro de rede ao salvar regra filha (dados salvos localmente):', err);
  }
};

export const excluirRegraFilhaSupabase = async (id: string): Promise<void> => {
  excluirRegraFilhaLocal(id);
  try {
    await supabase.from('regras_filha').delete().eq('id', id);
  } catch { /* silencioso */ }
};

// --- VENDAS ---
export const obterVendasSupabase = async (): Promise<LancamentoVenda[]> => {
  const { data, error } = await supabase
    .from('vendas')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Erro ao buscar vendas do Supabase:', error);
    throw error;
  }

  // Mapeia os nomes das colunas de snake_case para camelCase
  return (data || []).map((v: any) => {
    const proj = { ...(v.projecao_mensal || {}) };
    const pac = proj.__pac || '';
    const dataVencimentoCliente = proj.__dataVencimentoCliente || '';
    const dataAssembleia = proj.__dataAssembleia || '';
    const administradoraId = v.administradora_id || proj.__administradoraId || undefined;
    const administradoraNome = v.administradora_nome || proj.__administradoraNome || undefined;
    const statusPosVenda = (proj.__statusPosVenda && proj.__statusPosVenda !== 'Em Dias')
      ? proj.__statusPosVenda
      : (v.status_pos_venda || proj.__statusPosVenda || 'Em Dias');
    const oportunidadeId = v.oportunidade_id || proj.__oportunidadeId || undefined;

    // Remove as propriedades especiais de metadados da projeção
    delete proj.__pac;
    delete proj.__dataVencimentoCliente;
    delete proj.__dataAssembleia;
    delete proj.__administradoraId;
    delete proj.__administradoraNome;
    delete proj.__statusPosVenda;
    delete proj.__oportunidadeId;

    return {
      id: v.id,
      cliente: v.cliente,
      clienteId: v.cliente_id || undefined,
      administradoraId,
      administradoraNome,
      pac,
      vendedorId: v.vendedor_id,
      vendedorNome: v.vendedor_name || v.vendedor_nome,
      dataVenda: v.data_venda,
      dataSegundaParcela: v.data_segunda_parcela,
      dataVencimentoCliente,
      dataAssembleia,
      mesInicio: v.mes_inicio,
      segmento: v.segmento,
      tabela: v.tabela,
      qtdParcelas: v.qtd_parcelas,
      tipoTabela: (v.tipo_tabela as any) || 'Linear',
      percentualComissao: Number(v.percentual_comissao),
      percentualAdesao: v.percentual_adesao != null ? Number(v.percentual_adesao) : undefined,
      percentualMensal: v.percentual_mensal != null ? Number(v.percentual_mensal) : undefined,
      percentuaisParcelas: Array.isArray(v.percentuais_parcelas) ? v.percentuais_parcelas.map(Number) : undefined,
      valorVenda: Number(v.valor_venda),
      valorParcela: Number(v.valor_parcela),
      projecaoMensal: proj,
      totalVendas: Number(v.total_vendas),
      totalComissoes: Number(v.total_comissoes),
      statusCliente: v.status_cliente,
      statusPosVenda,
      empresaId: v.empresa_id || 'emp_vertex',
      // Campos de hierarquia e CRM
      vendaOrigemId: v.venda_origem_id || undefined,
      isVendaEspelho: v.is_venda_espelho || false,
      empresaFilhaOrigemId: v.empresa_filha_origem_id || undefined,
      oportunidadeId,
      createdAt: v.created_at || undefined,
    };
  });
};

export const salvarVendaSupabase = async (venda: LancamentoVenda): Promise<void> => {
  const projecaoComMetadata = {
    ...(venda.projecaoMensal || {}),
    __pac: venda.pac,
    __dataVencimentoCliente: venda.dataVencimentoCliente,
    __dataAssembleia: venda.dataAssembleia,
    __administradoraId: venda.administradoraId,
    __administradoraNome: venda.administradoraNome,
    __statusPosVenda: venda.statusPosVenda || 'Em Dias',
    __oportunidadeId: venda.oportunidadeId
  };

  const payload: Record<string, unknown> = {
    id: venda.id,
    cliente: venda.cliente,
    cliente_id: venda.clienteId || null,
    administradora_id: venda.administradoraId || null,
    administradora_nome: venda.administradoraNome || null,
    vendedor_id: venda.vendedorId,
    vendedor_nome: venda.vendedorNome,
    data_venda: venda.dataVenda,
    data_segunda_parcela: venda.dataSegundaParcela,
    mes_inicio: venda.mesInicio,
    segmento: venda.segmento,
    tabela: venda.tabela,
    qtd_parcelas: venda.qtdParcelas,
    tipo_tabela: venda.tipoTabela || 'Linear',
    percentual_comissao: venda.percentualComissao,
    percentual_adesao: venda.percentualAdesao ?? null,
    percentual_mensal: venda.percentualMensal ?? null,
    percentuais_parcelas: venda.percentuaisParcelas && Array.isArray(venda.percentuaisParcelas) ? venda.percentuaisParcelas : null,
    valor_venda: venda.valorVenda,
    valor_parcela: venda.valorParcela,
    projecao_mensal: projecaoComMetadata,
    total_vendas: venda.totalVendas,
    total_comissoes: venda.totalComissoes,
    status_cliente: venda.statusCliente,
    status_pos_venda: venda.statusPosVenda || 'Em Dias',
    empresa_id: venda.empresaId || 'emp_vertex',
    venda_origem_id: venda.vendaOrigemId || null,
    is_venda_espelho: venda.isVendaEspelho || false,
    empresa_filha_origem_id: venda.empresaFilhaOrigemId || null,
    oportunidade_id: venda.oportunidadeId || null,
  };

  const { error } = await supabase.from('vendas').upsert(payload);

  if (error) {
    // 42703 (PostgreSQL Undefined Column) ou PGRST204 (PostgREST Schema Cache missing column)
    if (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('status_pos_venda')) {
      console.warn('Coluna ausente no Supabase (' + error.code + '). Tentando fallback resiliente...', error.message);
      
      // Fallback 1: remove apenas status_pos_venda se o banco ainda não tiver a coluna física
      // (o valor é preservado com segurança dentro de projecao_mensal.__statusPosVenda)
      const payloadSemStatusPosVenda = { ...payload };
      delete payloadSemStatusPosVenda.status_pos_venda;
      delete payloadSemStatusPosVenda.oportunidade_id;

      const { error: fallbackError1 } = await supabase.from('vendas').upsert(payloadSemStatusPosVenda);
      if (!fallbackError1) {
        return;
      }

      // Fallback 2: caso haja outras colunas inexistentes na tabela vendas
      if (fallbackError1.code === '42703' || fallbackError1.code === 'PGRST204') {
        const safePayload = { ...payloadSemStatusPosVenda };
        delete safePayload.cliente_id;
        delete safePayload.administradora_id;
        delete safePayload.administradora_nome;
        delete safePayload.percentual_adesao;
        delete safePayload.percentual_mensal;
        delete safePayload.percentuais_parcelas;
        delete safePayload.tipo_tabela;
        delete safePayload.venda_origem_id;
        delete safePayload.is_venda_espelho;
        delete safePayload.empresa_filha_origem_id;

        const { error: fallbackError2 } = await supabase.from('vendas').upsert(safePayload);
        if (fallbackError2) {
          console.error('Erro mesmo no fallback de salvar venda:', fallbackError2);
          throw fallbackError2;
        }
        return;
      }

      throw fallbackError1;
    }
    
    console.error('Erro ao salvar venda no Supabase:', error);
    throw error;
  }
};

export const excluirVendaSupabase = async (id: string): Promise<void> => {
  const { error } = await supabase
    .from('vendas')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Erro ao excluir venda no Supabase:', error);
    throw error;
  }
};

// Excluir todas as vendas espelho vinculadas a uma venda origem
export const excluirVendasEspelhoSupabase = async (vendaOrigemId: string): Promise<void> => {
  const { error } = await supabase
    .from('vendas')
    .delete()
    .eq('venda_origem_id', vendaOrigemId);

  if (error) {
    console.warn('Aviso ao excluir vendas espelho:', error.message);
  }
};

// --- USUÁRIOS E AUTENTICAÇÃO ---
export const obterUsuariosLocais = (): Usuario[] => {
  try {
    const saved = localStorage.getItem('apex_usuarios');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {
    console.error('Erro ao ler apex_usuarios:', e);
  }
  return [];
};

export const salvarUsuarioLocal = (usuario: Usuario): Usuario[] => {
  const atuais = obterUsuariosLocais();
  const index = atuais.findIndex(u => u.id === usuario.id || u.email === usuario.email);
  let novos: Usuario[];
  if (index >= 0) {
    novos = [...atuais];
    novos[index] = usuario;
  } else {
    novos = [...atuais, usuario];
  }
  localStorage.setItem('apex_usuarios', JSON.stringify(novos));
  return novos;
};

export const excluirUsuarioLocal = (id: string): Usuario[] => {
  const atuais = obterUsuariosLocais();
  const novos = atuais.filter(u => u.id !== id);
  localStorage.setItem('apex_usuarios', JSON.stringify(novos));
  return novos;
};

export const obterUsuariosSupabase = async (): Promise<Usuario[]> => {
  try {
    const { data, error } = await supabase
      .from('usuarios')
      .select('*')
      .order('nome', { ascending: true });

    const locais = obterUsuariosLocais();

    if (error || !data) {
      console.warn('Supabase usuários indisponível, usando localStorage:', error?.message);
      return locais;
    }

    const remotos: Usuario[] = data.map((u: any) => ({
      id: u.id,
      nome: u.nome,
      email: u.email,
      senha: u.senha,
      role: u.role,
      permissoes: u.permissoes,
      empresaId: u.empresa_id || undefined,
      vendedorId: u.vendedor_id || u.vendedorId || undefined,
      createdAt: u.created_at
    }));

    const mapa = new Map<string, Usuario>();
    remotos.forEach(u => mapa.set(u.email.toLowerCase(), u));
    
    // Mescla usuários locais e sincroniza para o Supabase caso faltem lá
    locais.forEach(u => {
      const emailLower = u.email.toLowerCase();
      if (!mapa.has(emailLower)) {
        mapa.set(emailLower, u);
        // Sincroniza usuário local pendente para o Supabase
        salvarUsuarioSupabase(u).catch(() => {});
      } else {
        // Se no Supabase a senha estiver vazia ou faltar empresaId, preserva do local
        const remoto = mapa.get(emailLower)!;
        if (!remoto.senha && u.senha) remoto.senha = u.senha;
        if (!remoto.empresaId && u.empresaId) remoto.empresaId = u.empresaId;
        if (!remoto.vendedorId && u.vendedorId) remoto.vendedorId = u.vendedorId;
      }
    });

    const listaFinal = Array.from(mapa.values());
    localStorage.setItem('apex_usuarios', JSON.stringify(listaFinal));
    return listaFinal;
  } catch (err) {
    console.warn('Erro ao buscar usuários do Supabase, usando locais:', err);
    return obterUsuariosLocais();
  }
};

export const salvarUsuarioSupabase = async (usuario: Usuario): Promise<void> => {
  salvarUsuarioLocal(usuario);

  const payload: Record<string, unknown> = {
    id: usuario.id,
    nome: usuario.nome,
    email: usuario.email.trim().toLowerCase(),
    senha: usuario.senha,
    role: usuario.role,
    permissoes: usuario.permissoes,
  };
  if (usuario.empresaId) payload.empresa_id = usuario.empresaId;
  if (usuario.vendedorId) payload.vendedor_id = usuario.vendedorId;

  try {
    const { error } = await supabase
      .from('usuarios')
      .upsert(payload);

    if (error) {
      console.warn('Tentando salvar usuário com campos básicos por incompatibilidade de schema:', error.message);
      // Fallback sem empresa_id / vendedor_id
      await supabase
        .from('usuarios')
        .upsert({
          id: usuario.id,
          nome: usuario.nome,
          email: usuario.email.trim().toLowerCase(),
          senha: usuario.senha,
          role: usuario.role,
          permissoes: usuario.permissoes,
        });
    }
  } catch (err) {
    console.warn('Erro Supabase salvar usuário (salvo localmente):', err);
  }
};

export const excluirUsuarioSupabase = async (id: string): Promise<void> => {
  excluirUsuarioLocal(id);
  try {
    const { error } = await supabase
      .from('usuarios')
      .delete()
      .eq('id', id);

    if (error) {
      console.warn('Aviso ao excluir usuário no Supabase (removido localmente):', error.message);
    }
  } catch (err) {
    console.warn('Erro Supabase excluir usuário (removido localmente):', err);
  }
};

export const inicializarUsuarioMaster = async (): Promise<Usuario | null> => {
  try {
    const { data, error } = await supabase
      .from('usuarios')
      .select('*');

    if (error) {
      console.error('Erro na verificação de usuários do Supabase:', error);
      return null;
    }

    if (!data || data.length === 0) {
      // Banco vazio! Cria o usuário Super Admin padrão da plataforma
      const superAdmin: Usuario = {
        id: 'u_superadmin',
        nome: 'Super Admin Plataforma',
        email: 'superadmin@apex.com',
        senha: 'SuperAdmin@2026',
        role: 'super_master',
        permissoes: {
          visualizar: true,
          editarVendas: true,
          cadastrarVendedores: true,
          cadastrarRegras: true,
          receberParcelas: true,
          visualizarDashboardVendedores: true,
          editarParcelas: true
        }
      };
      await salvarUsuarioSupabase(superAdmin);
      console.log('Usuário Super Admin inicial cadastrado no Supabase com sucesso!');
      return superAdmin;
    }
    return null;
  } catch (err) {
    console.error('Falha ao rodar inicialização do Super Admin:', err);
    return null;
  }
};

// ==========================================
// EMPRESAS
// ==========================================

export const EMPRESAS_PADRAO: Empresa[] = [
  { id: 'emp_vertex',  nome: 'Vertex',  ativo: true },
  { id: 'emp_winvest', nome: 'Winvest', ativo: true },
  { id: 'emp_shazam',  nome: 'Shazam',  ativo: true },
];

export const obterEmpresasLocais = (): Empresa[] => {
  try {
    const saved = localStorage.getItem('apex_empresas');
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Erro ao ler apex_empresas:', e);
  }
  localStorage.setItem('apex_empresas', JSON.stringify(EMPRESAS_PADRAO));
  return EMPRESAS_PADRAO;
};

export const salvarEmpresaLocal = (empresa: Empresa): Empresa[] => {
  const atuais = obterEmpresasLocais();
  const index = atuais.findIndex(e => e.id === empresa.id);
  let novas: Empresa[];
  if (index >= 0) {
    novas = [...atuais];
    novas[index] = empresa;
  } else {
    novas = [...atuais, empresa];
  }
  localStorage.setItem('apex_empresas', JSON.stringify(novas));
  return novas;
};

export const excluirEmpresaLocal = (id: string): Empresa[] => {
  const atuais = obterEmpresasLocais();
  const novas = atuais.filter(e => e.id !== id);
  localStorage.setItem('apex_empresas', JSON.stringify(novas));
  return novas;
};

export const migrarTabelasHierarquia = async (): Promise<void> => {
  try {
    await supabase.rpc('exec_sql', {
      sql: `ALTER TABLE empresas ADD COLUMN IF NOT EXISTS empresa_mae_id TEXT REFERENCES empresas(id);`
    });
  } catch { /* silencioso */ }

  try {
    await supabase.rpc('exec_sql', {
      sql: `ALTER TABLE regras_master ADD COLUMN IF NOT EXISTS empresa_id TEXT;
            ALTER TABLE regras_master ADD COLUMN IF NOT EXISTS tipo_tabela TEXT DEFAULT 'Linear';
            ALTER TABLE regras_master ADD COLUMN IF NOT EXISTS percentual_adesao NUMERIC;
            ALTER TABLE regras_master ADD COLUMN IF NOT EXISTS percentual_mensal NUMERIC;
            ALTER TABLE regras_master ADD COLUMN IF NOT EXISTS percentuais_parcelas JSONB;
            ALTER TABLE regras_master ADD COLUMN IF NOT EXISTS percentual_comissao_contemplacao NUMERIC;`
    });
  } catch { /* silencioso */ }

  try {
    await supabase.rpc('exec_sql', {
      sql: `
        CREATE TABLE IF NOT EXISTS regras_filha (
          id TEXT PRIMARY KEY,
          empresa_filha_id TEXT NOT NULL,
          regra_master_id TEXT NOT NULL,
          tipo_tabela TEXT DEFAULT 'Linear',
          percentual_comissao NUMERIC NOT NULL,
          percentual_adesao NUMERIC,
          percentual_mensal NUMERIC,
          percentuais_parcelas JSONB,
          percentual_comissao_contemplacao NUMERIC,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `
    });
  } catch { /* silencioso */ }

  try {
    await supabase.rpc('exec_sql', {
      sql: `
        ALTER TABLE vendas ADD COLUMN IF NOT EXISTS venda_origem_id TEXT;
        ALTER TABLE vendas ADD COLUMN IF NOT EXISTS is_venda_espelho BOOLEAN DEFAULT false;
        ALTER TABLE vendas ADD COLUMN IF NOT EXISTS empresa_filha_origem_id TEXT;
        ALTER TABLE vendas ADD COLUMN IF NOT EXISTS tipo_tabela TEXT DEFAULT 'Linear';
        ALTER TABLE vendas ADD COLUMN IF NOT EXISTS percentual_adesao NUMERIC;
        ALTER TABLE vendas ADD COLUMN IF NOT EXISTS percentual_mensal NUMERIC;
        ALTER TABLE vendas ADD COLUMN IF NOT EXISTS percentuais_parcelas JSONB;
        ALTER TABLE vendas ADD COLUMN IF NOT EXISTS status_pos_venda TEXT DEFAULT 'Em Dias';
      `
    });
  } catch { /* silencioso */ }
};

export const migrarTabelaClientes = async (): Promise<void> => {
  // Verifica se a tabela clientes existe tentando um SELECT limite 0
  const { error } = await supabase.from('clientes').select('id').limit(0);

  if (!error) {
    // Tabela existe — garante coluna cliente_id em vendas via RPC (silencioso se falhar)
    try {
      await supabase.rpc('exec_sql', {
        sql: `
          ALTER TABLE vendas ADD COLUMN IF NOT EXISTS cliente_id TEXT;
          ALTER TABLE vendas ADD COLUMN IF NOT EXISTS status_pos_venda TEXT DEFAULT 'Em Dias';
        `
      });
    } catch { /* silencioso — coluna pode já existir */ }
    return;
  }

  // Tabela não existe — tenta criar via exec_sql
  if (error.code === 'PGRST205' || error.message?.includes('clientes')) {
    console.warn(
      '[SETUP] Tabela "clientes" nao encontrada no Supabase.\n' +
      'Execute o SQL abaixo no Supabase Dashboard > SQL Editor:\n\n' +
      'CREATE TABLE IF NOT EXISTS clientes (\n' +
      '  id TEXT PRIMARY KEY,\n' +
      '  nome TEXT NOT NULL,\n' +
      '  cpf_cnpj TEXT,\n' +
      '  telefone TEXT,\n' +
      '  email TEXT,\n' +
      '  observacoes TEXT,\n' +
      '  empresa_id TEXT,\n' +
      '  created_at TIMESTAMPTZ DEFAULT NOW()\n' +
      ');\n' +
      'ALTER TABLE vendas ADD COLUMN IF NOT EXISTS cliente_id TEXT;\n'
    );
  } else {
    console.error('Erro ao verificar tabela de clientes:', error);
  }
};

// ==========================================
// CLIENTES
// ==========================================

export const obterClientesLocais = (): import('../types').Cliente[] => {
  try {
    const saved = localStorage.getItem('apex_clientes');
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Erro ao ler apex_clientes:', e);
  }
  return [];
};

export const salvarClienteLocal = (cliente: import('../types').Cliente): import('../types').Cliente[] => {
  const atuais = obterClientesLocais();
  const index = atuais.findIndex(c => c.id === cliente.id);
  let novos;
  if (index >= 0) {
    novos = [...atuais];
    novos[index] = cliente;
  } else {
    novos = [...atuais, cliente];
  }
  localStorage.setItem('apex_clientes', JSON.stringify(novos));
  return novos;
};

export const excluirClienteLocal = (id: string): import('../types').Cliente[] => {
  const atuais = obterClientesLocais();
  const novos = atuais.filter(c => c.id !== id);
  localStorage.setItem('apex_clientes', JSON.stringify(novos));
  return novos;
};

export const obterClientesSupabase = async (): Promise<import('../types').Cliente[]> => {
  const locais = obterClientesLocais();
  try {
    const { data, error } = await supabase
      .from('clientes')
      .select('*')
      .order('nome', { ascending: true });

    if (error) {
      console.warn('Supabase clientes indisponível, usando localStorage:', error.message);
      return locais;
    }

    if (data && data.length > 0) {
      const remotas: import('../types').Cliente[] = data.map((c: any) => ({
        id: c.id,
        nome: c.nome,
        cpfCnpj: c.cpf_cnpj || undefined,
        telefone: c.telefone || undefined,
        email: c.email || undefined,
        observacoes: c.observacoes || undefined,
        empresaId: c.empresa_id || undefined,
        vendedorId: c.vendedor_id || undefined,
        origem: c.origem || undefined,
        statusRelacionamento: c.status_relacionamento || undefined,
        qualificacaoLead: c.qualificacao_lead || undefined,
        tags: Array.isArray(c.tags) ? c.tags : undefined,
        dataNascimento: c.data_nascimento || undefined,
        cidade: c.cidade || undefined,
        uf: c.uf || undefined,
        profissao: c.profissao || undefined,
        faixaRenda: c.faixa_renda || undefined,
        temperatura: c.temperatura || undefined,
        segmentoInteresse: c.segmento_interesse || undefined,
        creditoDesejado: c.credito_desejado != null ? Number(c.credito_desejado) : undefined,
        prazoDesejado: c.prazo_desejado != null ? Number(c.prazo_desejado) : undefined,
        proximoPasso: c.proximo_passo || undefined,
        proximoPassoData: c.proximo_passo_data || undefined,
        createdAt: c.created_at || undefined,
        updatedAt: c.updated_at || undefined,
      }));
      localStorage.setItem('apex_clientes', JSON.stringify(remotas));
      return remotas;
    }

    // Supabase retornou vazio — se existem clientes locais, sincroniza para o Supabase
    if (locais.length > 0) {
      console.warn(`Supabase retornou 0 clientes mas existem ${locais.length} locais. Sincronizando locais para o Supabase...`);
      for (const cli of locais) {
        salvarClienteSupabase(cli).catch(() => {});
      }
      return locais;
    }

    return [];
  } catch (err) {
    console.warn('Erro ao conectar Supabase clientes:', err);
    return locais;
  }
};

export const salvarClienteSupabase = async (cliente: import('../types').Cliente): Promise<void> => {
  const agora = new Date().toISOString();
  const clienteComTimestamps: import('../types').Cliente = {
    ...cliente,
    createdAt: cliente.createdAt || agora,
    updatedAt: agora,
  };
  salvarClienteLocal(clienteComTimestamps);
  try {
    const basePayload = {
      id: clienteComTimestamps.id,
      nome: clienteComTimestamps.nome,
      cpf_cnpj: clienteComTimestamps.cpfCnpj || null,
      telefone: clienteComTimestamps.telefone || null,
      email: clienteComTimestamps.email || null,
      observacoes: clienteComTimestamps.observacoes || null,
      empresa_id: clienteComTimestamps.empresaId || null,
    };

    const crmNucleoPayload = {
      ...basePayload,
      vendedor_id: clienteComTimestamps.vendedorId || null,
      origem: clienteComTimestamps.origem || null,
      status_relacionamento: clienteComTimestamps.statusRelacionamento || 'ativo',
      tags: clienteComTimestamps.tags || [],
    };

    const fullPayload = {
      ...crmNucleoPayload,
      qualificacao_lead: clienteComTimestamps.qualificacaoLead || null,
      updated_at: agora,
      data_nascimento: clienteComTimestamps.dataNascimento || null,
      cidade: clienteComTimestamps.cidade || null,
      uf: clienteComTimestamps.uf || null,
      profissao: clienteComTimestamps.profissao || null,
      faixa_renda: clienteComTimestamps.faixaRenda || null,
      temperatura: clienteComTimestamps.temperatura || null,
      segmento_interesse: clienteComTimestamps.segmentoInteresse || null,
      credito_desejado: clienteComTimestamps.creditoDesejado ?? null,
      prazo_desejado: clienteComTimestamps.prazoDesejado ?? null,
      proximo_passo: clienteComTimestamps.proximoPasso || null,
      proximo_passo_data: clienteComTimestamps.proximoPassoData || null,
    };

    const { error } = await supabase.from('clientes').upsert(fullPayload);

    if (error) {
      if (error.code === '42703' || error.code === 'PGRST204') {
        const { error: retryNucleoErr } = await supabase
          .from('clientes')
          .upsert({
            ...crmNucleoPayload,
            qualificacao_lead: clienteComTimestamps.qualificacaoLead || null,
            updated_at: agora,
          });
        if (retryNucleoErr) {
          if (retryNucleoErr.code === '42703' || retryNucleoErr.code === 'PGRST204') {
            const { error: retryCrmErr } = await supabase.from('clientes').upsert(crmNucleoPayload);
            if (retryCrmErr && (retryCrmErr.code === '42703' || retryCrmErr.code === 'PGRST204')) {
              const { error: retryBaseErr } = await supabase.from('clientes').upsert(basePayload);
              if (retryBaseErr) {
                console.warn('Aviso ao salvar cliente no Supabase (salvo localmente):', retryBaseErr.message);
              }
            } else if (retryCrmErr) {
              console.warn('Aviso ao salvar cliente no Supabase (salvo localmente):', retryCrmErr.message);
            }
          } else {
            console.warn('Aviso ao salvar cliente no Supabase (salvo localmente):', retryNucleoErr.message);
          }
        }
      } else {
        console.warn('Aviso ao salvar cliente no Supabase (salvo localmente):', error.message);
      }
    }
  } catch (err) {
    console.warn('Erro Supabase clientes (salvo localmente):', err);
  }
};

export const excluirClienteSupabase = async (id: string): Promise<void> => {
  excluirClienteLocal(id);
  try {
    const { error } = await supabase
      .from('clientes')
      .delete()
      .eq('id', id);

    if (error) {
      console.warn('Aviso ao excluir cliente no Supabase (removido localmente):', error.message);
    }
  } catch (err) {
    console.warn('Erro Supabase excluir cliente (removido localmente):', err);
  }
};

export const migrarTabelaEmpresas = async (): Promise<void> => {
  const sql = `
    CREATE TABLE IF NOT EXISTS empresas (
      id TEXT PRIMARY KEY,
      nome TEXT NOT NULL,
      ativo BOOLEAN NOT NULL DEFAULT true,
      empresa_mae_id TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    ALTER TABLE vendas   ADD COLUMN IF NOT EXISTS empresa_id TEXT DEFAULT 'emp_vertex';
    ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS empresa_id TEXT DEFAULT 'emp_vertex';
    UPDATE vendas   SET empresa_id = 'emp_vertex' WHERE empresa_id IS NULL;
    UPDATE usuarios SET empresa_id = 'emp_vertex' WHERE empresa_id IS NULL;
  `;
  try {
    await supabase.rpc('exec_sql', { sql });
  } catch {
    // Silencioso
  }
};

const mapEmpresaRow = (e: any, local?: Empresa): Empresa => {
  const impostoRemoto = e.percentual_imposto;
  return {
    id: e.id,
    nome: e.nome,
    ativo: e.ativo !== false,
    empresaMaeId: e.empresa_mae_id || undefined,
    percentualImposto:
      impostoRemoto !== undefined && impostoRemoto !== null
        ? Number(impostoRemoto)
        : local?.percentualImposto ?? 0,
    cnpj: 'cnpj' in e ? (e.cnpj || undefined) : local?.cnpj,
    slug: 'slug' in e ? (e.slug || undefined) : local?.slug,
    plano: 'plano' in e ? (e.plano || undefined) : local?.plano,
    motivoSuspensao: 'motivo_suspensao' in e ? (e.motivo_suspensao || undefined) : local?.motivoSuspensao,
    suspensoEm: 'suspenso_em' in e ? (e.suspenso_em || undefined) : local?.suspensoEm,
    createdAt: 'created_at' in e ? (e.created_at || undefined) : local?.createdAt,
    updatedAt: 'updated_at' in e ? (e.updated_at || undefined) : local?.updatedAt,
  };
};

export const obterEmpresasSupabase = async (): Promise<Empresa[]> => {
  try {
    const { data, error } = await supabase
      .from('empresas')
      .select('*')
      .order('nome', { ascending: true });

    if (error) {
      console.warn('Supabase empresas indisponível, usando localStorage:', error.message);
      return obterEmpresasLocais();
    }

    if (data) {
      const locais = obterEmpresasLocais();
      const locaisMap = new Map(locais.map((l) => [l.id, l]));
      const remotas: Empresa[] = data.map((e: any) => mapEmpresaRow(e, locaisMap.get(e.id)));
      localStorage.setItem('apex_empresas', JSON.stringify(remotas));
      return remotas;
    }
    return obterEmpresasLocais();
  } catch (err) {
    console.warn('Erro ao conectar Supabase empresas:', err);
    return obterEmpresasLocais();
  }
};

export const verificarStatusEmpresaSupabase = async (
  empresaId: string
): Promise<{ ativa: boolean; empresa?: Empresa }> => {
  const locais = obterEmpresasLocais();
  const local = locais.find((e) => e.id === empresaId);

  const verificarComListaLocal = (): { ativa: boolean; empresa?: Empresa } => {
    if (!local) return { ativa: true };
    if (local.ativo === false) return { ativa: false, empresa: local };
    if (local.empresaMaeId) {
      const mae = locais.find((e) => e.id === local.empresaMaeId);
      if (mae && mae.ativo === false) return { ativa: false, empresa: local };
    }
    return { ativa: true, empresa: local };
  };

  try {
    const { data, error } = await supabase
      .from('empresas')
      .select('*')
      .eq('id', empresaId)
      .maybeSingle();

    if (error || !data) {
      return verificarComListaLocal();
    }

    const empresa = mapEmpresaRow(data, local);
    if (empresa.ativo === false) {
      return { ativa: false, empresa };
    }

    if (empresa.empresaMaeId) {
      const { data: maeData, error: maeErr } = await supabase
        .from('empresas')
        .select('id, ativo')
        .eq('id', empresa.empresaMaeId)
        .maybeSingle();

      if (!maeErr && maeData && maeData.ativo === false) {
        return { ativa: false, empresa };
      }
    }

    return { ativa: true, empresa };
  } catch {
    return verificarComListaLocal();
  }
};

export const salvarEmpresaSupabase = async (empresa: Empresa): Promise<void> => {
  const agora = new Date().toISOString();
  const empresaAtualizada: Empresa = {
    ...empresa,
    createdAt: empresa.createdAt || agora,
    updatedAt: agora,
  };
  salvarEmpresaLocal(empresaAtualizada);
  try {
    const impostoVal = empresaAtualizada.empresaMaeId
      ? Number(empresaAtualizada.percentualImposto || 0)
      : 0;

    const basePayload = {
      id: empresaAtualizada.id,
      nome: empresaAtualizada.nome,
      ativo: empresaAtualizada.ativo,
      empresa_mae_id: empresaAtualizada.empresaMaeId || null,
    };

    const payloadComImposto = {
      ...basePayload,
      percentual_imposto: impostoVal,
    };

    const fullPayload = {
      ...payloadComImposto,
      cnpj: empresaAtualizada.cnpj || null,
      slug: empresaAtualizada.slug || null,
      plano: empresaAtualizada.plano || 'standard',
      motivo_suspensao: empresaAtualizada.motivoSuspensao ? empresaAtualizada.motivoSuspensao : null,
      suspenso_em: empresaAtualizada.suspensoEm ? empresaAtualizada.suspensoEm : null,
      updated_at: agora,
    };

    const { error } = await supabase.from('empresas').upsert(fullPayload);

    if (error) {
      if (error.code === '42703' || error.code === 'PGRST204') {
        console.warn('Algumas colunas SaaS de empresas ainda não existem no Supabase. Tentando fallback (valores mantidos no localStorage).');
        const { error: retryImpostoErr } = await supabase
          .from('empresas')
          .upsert(payloadComImposto);

        if (retryImpostoErr) {
          if (
            retryImpostoErr.code === '42703' ||
            retryImpostoErr.code === 'PGRST204' ||
            retryImpostoErr.message?.includes('percentual_imposto')
          ) {
            const { error: retryBaseErr } = await supabase
              .from('empresas')
              .upsert(basePayload);
            if (retryBaseErr) {
              console.warn('Aviso ao salvar empresa no Supabase (salvo localmente):', retryBaseErr.message);
            }
          } else {
            console.warn('Aviso ao salvar empresa no Supabase (salvo localmente):', retryImpostoErr.message);
          }
        }
      } else {
        console.warn('Aviso ao salvar empresa no Supabase (salvo localmente):', error.message);
      }
    }
  } catch (err) {
    console.warn('Erro Supabase empresas (salvo localmente):', err);
  }
};

export const excluirEmpresaSupabase = async (id: string): Promise<void> => {
  excluirEmpresaLocal(id);
  try {
    const { error } = await supabase
      .from('empresas')
      .delete()
      .eq('id', id);

    if (error) {
      console.warn('Aviso ao excluir empresa no Supabase (removido localmente):', error.message);
    }
  } catch (err) {
    console.warn('Erro Supabase excluir empresa (removido localmente):', err);
  }
};

export const inicializarEmpresasPadrao = async (): Promise<Empresa[]> => {
  try {
    await migrarTabelaEmpresas();
    await migrarTabelasHierarquia();

    const jaInicializado = localStorage.getItem('apex_empresas_seed_done') === 'true';
    const { data, error } = await supabase.from('empresas').select('id');

    // Apenas insere as padrão se o banco estiver 100% vazio e nunca tiver sido inicializado
    if (!error && data && data.length === 0 && !jaInicializado) {
      for (const emp of EMPRESAS_PADRAO) {
        await supabase
          .from('empresas')
          .upsert({ id: emp.id, nome: emp.nome, ativo: emp.ativo });
      }
      localStorage.setItem('apex_empresas_seed_done', 'true');
    }
    return await obterEmpresasSupabase();
  } catch (err) {
    console.warn('Falha ao inicializar empresas no Supabase, usando locais:', err);
    return obterEmpresasLocais();
  }
};

// ==========================================
// ADMINISTRADORAS DE CONSÓRCIO
// ==========================================

export const obterAdministradorasLocais = (): Administradora[] => {
  try {
    const saved = localStorage.getItem('apex_administradoras');
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Erro ao ler apex_administradoras:', e);
  }
  localStorage.setItem('apex_administradoras', JSON.stringify(INITIAL_ADMINISTRADORAS));
  return INITIAL_ADMINISTRADORAS;
};

export const salvarAdministradoraLocal = (adm: Administradora): Administradora[] => {
  const atuais = obterAdministradorasLocais();
  const index = atuais.findIndex(a => a.id === adm.id);
  let novas: Administradora[];
  if (index >= 0) {
    novas = [...atuais];
    novas[index] = adm;
  } else {
    novas = [...atuais, adm];
  }
  localStorage.setItem('apex_administradoras', JSON.stringify(novas));
  return novas;
};

export const excluirAdministradoraLocal = (id: string): Administradora[] => {
  const atuais = obterAdministradorasLocais();
  const novas = atuais.filter(a => a.id !== id);
  localStorage.setItem('apex_administradoras', JSON.stringify(novas));
  return novas;
};

export const obterAdministradorasSupabase = async (): Promise<Administradora[]> => {
  try {
    const { data, error } = await supabase
      .from('administradoras')
      .select('*')
      .order('nome', { ascending: true });

    if (error) {
      console.warn('Supabase administradoras indisponível, usando localStorage:', error.message);
      return obterAdministradorasLocais();
    }

    if (data) {
      const locais = obterAdministradorasLocais();
      const locaisMap = new Map(locais.map((l) => [l.id, l]));
      const remotas: Administradora[] = data.map((a: any) => {
        const local = locaisMap.get(a.id);
        return {
          id: a.id,
          nome: a.nome,
          ativo: a.ativo !== false,
          empresaId: 'empresa_id' in a ? (a.empresa_id || undefined) : local?.empresaId,
          created_at: a.created_at,
        };
      });
      localStorage.setItem('apex_administradoras', JSON.stringify(remotas));
      return remotas;
    }
    return obterAdministradorasLocais();
  } catch (err) {
    console.warn('Erro ao conectar Supabase administradoras:', err);
    return obterAdministradorasLocais();
  }
};

export const salvarAdministradoraSupabase = async (adm: Administradora): Promise<void> => {
  salvarAdministradoraLocal(adm);
  try {
    const basePayload = {
      id: adm.id,
      nome: adm.nome,
      ativo: adm.ativo,
    };

    const { error } = await supabase
      .from('administradoras')
      .upsert({
        ...basePayload,
        empresa_id: adm.empresaId || null,
      });

    if (error) {
      if (error.code === '42703' || error.code === 'PGRST204') {
        console.warn('Coluna empresa_id ainda não existe em administradoras. Salvando sem a coluna (mantido no localStorage).');
        const { error: retryError } = await supabase
          .from('administradoras')
          .upsert(basePayload);
        if (retryError) {
          console.warn('Aviso ao salvar administradora no Supabase (salvo localmente):', retryError.message);
        }
      } else {
        console.warn('Aviso ao salvar administradora no Supabase (salvo localmente):', error.message);
      }
    }
  } catch (err) {
    console.warn('Erro Supabase administradoras (salvo localmente):', err);
  }
};

export const excluirAdministradoraSupabase = async (id: string): Promise<void> => {
  excluirAdministradoraLocal(id);
  try {
    const { error } = await supabase
      .from('administradoras')
      .delete()
      .eq('id', id);

    if (error) {
      console.warn('Aviso ao excluir administradora no Supabase (removido localmente):', error.message);
    }
  } catch (err) {
    console.warn('Erro Supabase excluir administradora (removido localmente):', err);
  }
};

export const inicializarAdministradorasPadrao = async (): Promise<Administradora[]> => {
  try {
    const jaInicializado = localStorage.getItem('apex_administradoras_seed_done') === 'true';
    const { data, error } = await supabase.from('administradoras').select('id');

    // Apenas insere as padrão se a tabela estiver 100% vazia e nunca tiver sido inicializada
    if (!error && data && data.length === 0 && !jaInicializado) {
      for (const adm of INITIAL_ADMINISTRADORAS) {
        await supabase
          .from('administradoras')
          .upsert({ id: adm.id, nome: adm.nome, ativo: adm.ativo });
      }
      localStorage.setItem('apex_administradoras_seed_done', 'true');
    }
    return await obterAdministradorasSupabase();
  } catch (err) {
    console.warn('Falha ao inicializar administradoras no Supabase, usando locais:', err);
    return obterAdministradorasLocais();
  }
};

// ==========================================
// RELATÓRIOS DE COMISSÃO PDF CADASTRADOS
// ==========================================

const STORAGE_KEY_RELATORIOS_PDF = 'apex_relatorios_comissao_pdf';
export const STORAGE_BUCKET_RELATORIOS_PDF = 'relatorios-adm-pdfs';

const sanitizarSegmentoPath = (valor: string, fallback: string): string => {
  const limpo = (valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return limpo || fallback;
};

export const calcularHashArquivoPdf = async (file: File): Promise<string> => {
  const buffer = await file.arrayBuffer();
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback determinístico FNV-1a 64-bit em ambientes sem WebCrypto (ex: HTTP não-localhost)
  const bytes = new Uint8Array(buffer);
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[bytes.length - 1 - i];
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}_${file.size}`;
};

export const uploadRelatorioPdfStorage = async (
  file: File,
  params: {
    empresaId: string;
    competencia: string;
    administradoraId?: string;
    numeroDocumento?: string;
    hash: string;
  }
): Promise<{ bucket: string; path: string; ok: boolean; erro?: string }> => {
  const bucket = STORAGE_BUCKET_RELATORIOS_PDF;
  const emp = sanitizarSegmentoPath(params.empresaId, 'sem_empresa');
  const comp = sanitizarSegmentoPath(params.competencia, 'sem_competencia');
  const adm = sanitizarSegmentoPath(params.administradoraId || 'geral', 'geral');
  const doc = sanitizarSegmentoPath(params.numeroDocumento || file.name.replace(/\.pdf$/i, ''), 'relatorio');
  const hashCurto = sanitizarSegmentoPath((params.hash || '').slice(0, 12), 'nohash');
  const path = `${emp}/${comp}/${adm}/${doc}_${hashCurto}.pdf`;

  try {
    const { error } = await supabase.storage.from(bucket).upload(path, file, {
      contentType: 'application/pdf',
      upsert: true,
    });
    if (error) {
      return { bucket, path, ok: false, erro: error.message };
    }
    return { bucket, path, ok: true };
  } catch (err) {
    return {
      bucket,
      path,
      ok: false,
      erro: err instanceof Error ? err.message : 'Falha ao enviar PDF para o Storage.',
    };
  }
};

export const obterUrlDownloadRelatorioPdf = async (
  bucket: string,
  path: string
): Promise<string | null> => {
  const pathLimpo = (path || '').trim();
  if (!pathLimpo) return null;
  const bucketFinal = (bucket || STORAGE_BUCKET_RELATORIOS_PDF).trim();
  try {
    const { data, error } = await supabase.storage
      .from(bucketFinal)
      .createSignedUrl(pathLimpo, 3600);
    if (error || !data?.signedUrl) {
      console.warn('Não foi possível gerar URL assinada do PDF:', error?.message);
      return null;
    }
    return data.signedUrl;
  } catch (err) {
    console.warn('Erro ao gerar URL assinada do PDF:', err);
    return null;
  }
};

export const migrarTabelaRelatoriosComissaoPdf = async (): Promise<void> => {
  try {
    await supabase.rpc('exec_sql', {
      sql: `
        CREATE TABLE IF NOT EXISTS public.relatorios_comissao_pdf (
          id TEXT PRIMARY KEY,
          nome_arquivo TEXT NOT NULL,
          numero_documento TEXT NOT NULL,
          codigo_pn TEXT,
          nome_pn TEXT,
          cnpj TEXT,
          data_geracao_iso TEXT,
          data_geracao_br TEXT,
          data_recebimento_input TEXT,
          nota_fiscal_input TEXT,
          total_valor_base NUMERIC DEFAULT 0,
          total_liquido NUMERIC DEFAULT 0,
          qtd_itens INTEGER DEFAULT 0,
          dados_pdf JSONB NOT NULL,
          vinculos_manuais JSONB DEFAULT '{}'::jsonb,
          ajustes_pendentes JSONB DEFAULT '{}'::jsonb,
          processado BOOLEAN DEFAULT false,
          data_processamento TIMESTAMPTZ,
          empresa_id TEXT,
          administradora_id TEXT,
          administradora_nome TEXT,
          competencia TEXT,
          usuario_id TEXT,
          usuario_nome TEXT,
          arquivo_hash TEXT,
          arquivo_tamanho_bytes INTEGER,
          storage_bucket TEXT DEFAULT 'relatorios-adm-pdfs',
          storage_path TEXT,
          status_conciliacao TEXT DEFAULT 'pendente',
          resumo_conciliacao JSONB DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );

        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS ajustes_pendentes JSONB DEFAULT '{}'::jsonb;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS processado BOOLEAN DEFAULT false;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS data_processamento TIMESTAMPTZ;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS empresa_id TEXT;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS administradora_id TEXT;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS administradora_nome TEXT;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS competencia TEXT;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS usuario_id TEXT;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS usuario_nome TEXT;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS arquivo_hash TEXT;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS arquivo_tamanho_bytes INTEGER;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS storage_bucket TEXT DEFAULT 'relatorios-adm-pdfs';
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS storage_path TEXT;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS status_conciliacao TEXT DEFAULT 'pendente';
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS resumo_conciliacao JSONB DEFAULT '{}'::jsonb;

        ALTER TABLE public.relatorios_comissao_pdf ENABLE ROW LEVEL SECURITY;

        GRANT SELECT ON public.relatorios_comissao_pdf TO anon;
        GRANT INSERT, UPDATE, DELETE ON public.relatorios_comissao_pdf TO anon;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.relatorios_comissao_pdf TO authenticated;
        GRANT ALL ON public.relatorios_comissao_pdf TO service_role;
      `,
    });
  } catch {
    // Silencioso caso o RPC exec_sql não esteja disponível
  }
};

export const obterRelatoriosPdfLocais = (): RelatorioComissaoSalvo[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_RELATORIOS_PDF);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
      }
    }
  } catch (e) {
    console.error('Erro ao ler relatórios PDF locais:', e);
  }
  return [];
};

export const salvarRelatorioPdfLocal = (relatorio: RelatorioComissaoSalvo): RelatorioComissaoSalvo[] => {
  const atuais = obterRelatoriosPdfLocais();
  const index = atuais.findIndex(
    (r) =>
      r.id === relatorio.id ||
      (relatorio.numeroDocumento && r.numeroDocumento === relatorio.numeroDocumento)
  );
  let novos: RelatorioComissaoSalvo[];
  if (index >= 0) {
    const existente = atuais[index];
    const atualizado: RelatorioComissaoSalvo = {
      ...existente,
      ...relatorio,
      id: existente.id,
      createdAt: existente.createdAt || relatorio.createdAt,
      updatedAt: new Date().toISOString(),
    };
    novos = [...atuais];
    novos[index] = atualizado;
  } else {
    novos = [relatorio, ...atuais];
  }
  novos.sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
  localStorage.setItem(STORAGE_KEY_RELATORIOS_PDF, JSON.stringify(novos));
  return novos;
};

export const excluirRelatorioPdfLocal = (id: string): RelatorioComissaoSalvo[] => {
  const atuais = obterRelatoriosPdfLocais();
  const novos = atuais.filter((r) => r.id !== id);
  localStorage.setItem(STORAGE_KEY_RELATORIOS_PDF, JSON.stringify(novos));
  return novos;
};

export const obterRelatoriosPdfSupabase = async (): Promise<RelatorioComissaoSalvo[]> => {
  const locais = obterRelatoriosPdfLocais();
  try {
    await migrarTabelaRelatoriosComissaoPdf();
    const { data, error } = await supabase
      .from('relatorios_comissao_pdf')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) {
      return locais;
    }

    if (data && data.length > 0) {
      const remotos: RelatorioComissaoSalvo[] = data.map((r: any) => ({
        id: r.id,
        nomeArquivo: r.nome_arquivo,
        numeroDocumento: r.numero_documento,
        codigoPN: r.codigo_pn || undefined,
        nomePN: r.nome_pn || undefined,
        cnpj: r.cnpj || undefined,
        dataGeracaoISO: r.data_geracao_iso || undefined,
        dataGeracaoBr: r.data_geracao_br || undefined,
        dataRecebimentoInput: r.data_recebimento_input || undefined,
        notaFiscalInput: r.nota_fiscal_input || undefined,
        totalValorBase: Number(r.total_valor_base || 0),
        totalLiquido: Number(r.total_liquido || 0),
        qtdItens: Number(r.qtd_itens || 0),
        dadosPdf: r.dados_pdf,
        vinculosManuais: r.vinculos_manuais || {},
        ajustesPendentes: r.ajustes_pendentes || {},
        processado: !!r.processado,
        dataProcessamento: r.data_processamento || undefined,
        empresaId: r.empresa_id || undefined,
        administradoraId: r.administradora_id || undefined,
        administradoraNome: r.administradora_nome || undefined,
        competencia: r.competencia || undefined,
        usuarioId: r.usuario_id || undefined,
        usuarioNome: r.usuario_nome || undefined,
        arquivoHash: r.arquivo_hash || undefined,
        arquivoTamanhoBytes: r.arquivo_tamanho_bytes != null ? Number(r.arquivo_tamanho_bytes) : undefined,
        storageBucket: r.storage_bucket || undefined,
        storagePath: r.storage_path || undefined,
        statusConciliacao: r.status_conciliacao || undefined,
        resumoConciliacao: r.resumo_conciliacao || undefined,
        createdAt: r.created_at || new Date().toISOString(),
        updatedAt: r.updated_at || new Date().toISOString(),
      }));

      // Mescla com locais para não perder nenhum relatório salvo offline
      const mapa = new Map<string, RelatorioComissaoSalvo>();
      for (const rem of remotos) {
        const loc = locais.find((l) => l.id === rem.id);
        mapa.set(rem.id, {
          ...rem,
          processado: rem.processado || loc?.processado || false,
          dataProcessamento: rem.dataProcessamento || loc?.dataProcessamento,
          empresaId: rem.empresaId || loc?.empresaId,
          administradoraId: rem.administradoraId || loc?.administradoraId,
          administradoraNome: rem.administradoraNome || loc?.administradoraNome,
          competencia: rem.competencia || loc?.competencia,
          usuarioId: rem.usuarioId || loc?.usuarioId,
          usuarioNome: rem.usuarioNome || loc?.usuarioNome,
          arquivoHash: rem.arquivoHash || loc?.arquivoHash,
          arquivoTamanhoBytes: rem.arquivoTamanhoBytes ?? loc?.arquivoTamanhoBytes,
          storageBucket: rem.storageBucket || loc?.storageBucket,
          storagePath: rem.storagePath || loc?.storagePath,
          statusConciliacao: rem.statusConciliacao || loc?.statusConciliacao,
          resumoConciliacao:
            rem.resumoConciliacao && Object.keys(rem.resumoConciliacao).length > 0
              ? rem.resumoConciliacao
              : loc?.resumoConciliacao,
          ajustesPendentes: rem.ajustesPendentes && Object.keys(rem.ajustesPendentes).length > 0
            ? rem.ajustesPendentes
            : loc?.ajustesPendentes || {},
        });
      }
      for (const loc of locais) {
        if (!mapa.has(loc.id)) {
          mapa.set(loc.id, loc);
          salvarRelatorioPdfSupabase(loc).catch(() => {});
        }
      }
      const unificados = Array.from(mapa.values()).sort((a, b) =>
        (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
      );
      localStorage.setItem(STORAGE_KEY_RELATORIOS_PDF, JSON.stringify(unificados));
      return unificados;
    }

    if (locais.length > 0) {
      for (const loc of locais) {
        salvarRelatorioPdfSupabase(loc).catch(() => {});
      }
    }
    return locais;
  } catch {
    return locais;
  }
};

export const salvarRelatorioPdfSupabase = async (
  relatorio: RelatorioComissaoSalvo
): Promise<RelatorioComissaoSalvo[]> => {
  const listaAtualizada = salvarRelatorioPdfLocal(relatorio);
  const salvo =
    listaAtualizada.find(
      (r) =>
        r.id === relatorio.id ||
        (relatorio.numeroDocumento && r.numeroDocumento === relatorio.numeroDocumento)
    ) || relatorio;

  try {
    const basePayload = {
      id: salvo.id,
      nome_arquivo: salvo.nomeArquivo,
      numero_documento: salvo.numeroDocumento,
      codigo_pn: salvo.codigoPN || null,
      nome_pn: salvo.nomePN || null,
      cnpj: salvo.cnpj || null,
      data_geracao_iso: salvo.dataGeracaoISO || null,
      data_geracao_br: salvo.dataGeracaoBr || null,
      data_recebimento_input: salvo.dataRecebimentoInput || null,
      nota_fiscal_input: salvo.notaFiscalInput || null,
      total_valor_base: salvo.totalValorBase,
      total_liquido: salvo.totalLiquido,
      qtd_itens: salvo.qtdItens,
      dados_pdf: salvo.dadosPdf,
      vinculos_manuais: salvo.vinculosManuais || {},
      ajustes_pendentes: salvo.ajustesPendentes || {},
      processado: !!salvo.processado,
      data_processamento: salvo.dataProcessamento || null,
      created_at: salvo.createdAt,
      updated_at: salvo.updatedAt,
    };

    const fullPayload = {
      ...basePayload,
      empresa_id: salvo.empresaId || null,
      administradora_id: salvo.administradoraId || null,
      administradora_nome: salvo.administradoraNome || null,
      competencia: salvo.competencia || null,
      usuario_id: salvo.usuarioId || null,
      usuario_nome: salvo.usuarioNome || null,
      arquivo_hash: salvo.arquivoHash || null,
      arquivo_tamanho_bytes: salvo.arquivoTamanhoBytes ?? null,
      storage_bucket: salvo.storageBucket || STORAGE_BUCKET_RELATORIOS_PDF,
      storage_path: salvo.storagePath || null,
      status_conciliacao: salvo.statusConciliacao || (salvo.processado ? 'conciliado' : 'pendente'),
      resumo_conciliacao: salvo.resumoConciliacao || {},
    };

    const { error } = await supabase.from('relatorios_comissao_pdf').upsert(fullPayload);
    if (error && (error.code === '42703' || error.code === 'PGRST204')) {
      await supabase.from('relatorios_comissao_pdf').upsert(basePayload);
    }
  } catch {
    // Mantém salvo no localStorage
  }
  return listaAtualizada;
};

export const obterRelatoriosComissaoPdfSupabase = obterRelatoriosPdfSupabase;
export const salvarRelatorioComissaoPdfSupabase = salvarRelatorioPdfSupabase;

export const excluirRelatorioPdfSupabase = async (id: string): Promise<RelatorioComissaoSalvo[]> => {
  const listaAtualizada = excluirRelatorioPdfLocal(id);
  try {
    await supabase.from('relatorios_comissao_pdf').delete().eq('id', id);
  } catch {
    // Mantém removido no localStorage
  }
  return listaAtualizada;
};

// ==========================================
// BAIXAS PARCIAIS DE PARCELAS (TABELA FILHA)
// ==========================================

const STORAGE_KEY_BAIXAS_PARCIAIS = 'apex_parcela_baixas_parciais';

const normalizarBaixaParcial = (baixa: BaixaParcialParcela): BaixaParcialParcela => ({
  ...baixa,
  parentId: baixa.parentId || `${baixa.vendaId}::${baixa.mesChave}`,
  valor: Math.round(Number(baixa.valor || 0) * 100) / 100,
  dataPagamento: String(baixa.dataPagamento || '').slice(0, 10),
  efetivado: baixa.efetivado !== false,
  status: baixa.status || 'Paga',
  origem: baixa.origem || 'pdf_import',
  createdAt: baixa.createdAt || new Date().toISOString(),
});

const ordenarBaixasParciais = (lista: BaixaParcialParcela[]): BaixaParcialParcela[] =>
  [...lista].sort((a, b) => {
    const cmpData = (a.dataPagamento || '').localeCompare(b.dataPagamento || '');
    if (cmpData !== 0) return cmpData;
    const cmpCreated = (a.createdAt || '').localeCompare(b.createdAt || '');
    if (cmpCreated !== 0) return cmpCreated;
    return a.id.localeCompare(b.id);
  });

const lerBaixasParciaisLocais = (): BaixaParcialParcela[] => {
  if (typeof localStorage === 'undefined') return [];
  try {
    const saved = localStorage.getItem(STORAGE_KEY_BAIXAS_PARCIAIS);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];
    return ordenarBaixasParciais(parsed.map((item) => normalizarBaixaParcial(item as BaixaParcialParcela)));
  } catch {
    return [];
  }
};

const salvarBaixasParciaisLocais = (baixas: BaixaParcialParcela[]): void => {
  if (typeof localStorage === 'undefined') return;
  try {
    const mapa = new Map<string, BaixaParcialParcela>();
    for (const existente of lerBaixasParciaisLocais()) {
      mapa.set(existente.id, existente);
    }
    for (const nova of baixas) {
      const normalizada = normalizarBaixaParcial(nova);
      mapa.set(normalizada.id, normalizada);
    }
    localStorage.setItem(
      STORAGE_KEY_BAIXAS_PARCIAIS,
      JSON.stringify(ordenarBaixasParciais(Array.from(mapa.values())))
    );
  } catch {
    // Ignora falha de quota do localStorage
  }
};

const mapearBaixaParcialRow = (r: any): BaixaParcialParcela => ({
  id: r.id,
  parentId: r.parent_id || `${r.venda_id}::${r.mes_chave}`,
  vendaId: r.venda_id,
  mesChave: r.mes_chave,
  empresaId: r.empresa_id || undefined,
  valor: Math.round(Number(r.valor || 0) * 100) / 100,
  dataPagamento: String(r.data_pagamento || '').slice(0, 10),
  efetivado: r.efetivado !== false,
  status: (r.status as BaixaParcialParcela['status']) || 'Paga',
  numeroRelatorio: r.numero_relatorio || undefined,
  notaFiscal: r.nota_fiscal || undefined,
  observacao: r.observacao || undefined,
  origem: (r.origem as BaixaParcialParcela['origem']) || 'pdf_import',
  createdAt: r.created_at || undefined,
});

const montarPayloadBaixaParcial = (baixa: BaixaParcialParcela): Record<string, unknown> => {
  const n = normalizarBaixaParcial(baixa);
  return {
    id: n.id,
    parent_id: n.parentId,
    venda_id: n.vendaId,
    mes_chave: n.mesChave,
    empresa_id: n.empresaId || null,
    valor: n.valor,
    data_pagamento: n.dataPagamento,
    efetivado: n.efetivado,
    status: n.status || 'Paga',
    numero_relatorio: n.numeroRelatorio || null,
    nota_fiscal: n.notaFiscal || null,
    observacao: n.observacao || null,
    origem: n.origem || 'pdf_import',
    created_at: n.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
};

export const obterBaixasParciaisSupabase = async (empresaId?: string): Promise<BaixaParcialParcela[]> => {
  const locais = lerBaixasParciaisLocais();
  const filtrar = (lista: BaixaParcialParcela[]) =>
    empresaId ? lista.filter((b) => b.empresaId === empresaId) : lista;

  try {
    let query = supabase
      .from('parcela_baixas_parciais')
      .select('*')
      .order('data_pagamento', { ascending: true })
      .order('created_at', { ascending: true });

    if (empresaId) {
      query = query.eq('empresa_id', empresaId);
    }

    const { data, error } = await query;
    if (error || !data) {
      if (error) {
        console.warn('Tabela parcela_baixas_parciais indisponível no Supabase, usando localStorage:', error.message);
      }
      return filtrar(locais);
    }

    const remotas = data.map(mapearBaixaParcialRow);
    const mapa = new Map<string, BaixaParcialParcela>();
    for (const loc of locais) {
      mapa.set(loc.id, loc);
    }
    for (const rem of remotas) {
      mapa.set(rem.id, rem);
    }

    const unificadas = ordenarBaixasParciais(Array.from(mapa.values()));
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY_BAIXAS_PARCIAIS, JSON.stringify(unificadas));
      } catch {
        // Ignora falha de quota do localStorage
      }
    }

    return filtrar(unificadas);
  } catch (err) {
    console.warn('Erro ao buscar baixas parciais do Supabase, usando localStorage:', err);
    return filtrar(locais);
  }
};

export const salvarBaixaParcialSupabase = async (
  baixa: BaixaParcialParcela
): Promise<{ ok: boolean; persistedRemote: boolean }> => {
  const normalizada = normalizarBaixaParcial(baixa);
  salvarBaixasParciaisLocais([normalizada]);

  try {
    const { error } = await supabase
      .from('parcela_baixas_parciais')
      .upsert(montarPayloadBaixaParcial(normalizada));

    if (error) {
      console.warn('Baixa parcial salva apenas localmente (Supabase indisponível):', error.message);
      return { ok: true, persistedRemote: false };
    }
    return { ok: true, persistedRemote: true };
  } catch (err) {
    console.warn('Erro ao persistir baixa parcial no Supabase (salva localmente):', err);
    return { ok: true, persistedRemote: false };
  }
};

export const salvarBaixasParciaisLoteSupabase = async (
  baixas: BaixaParcialParcela[]
): Promise<{ ok: boolean; persistedRemote: boolean }> => {
  if (baixas.length === 0) {
    return { ok: true, persistedRemote: true };
  }

  const normalizadas = baixas.map(normalizarBaixaParcial);
  salvarBaixasParciaisLocais(normalizadas);

  try {
    const { error } = await supabase
      .from('parcela_baixas_parciais')
      .upsert(normalizadas.map(montarPayloadBaixaParcial));

    if (error) {
      console.warn('Lote de baixas parciais salvo apenas localmente (Supabase indisponível):', error.message);
      return { ok: true, persistedRemote: false };
    }
    return { ok: true, persistedRemote: true };
  } catch (err) {
    console.warn('Erro ao persistir lote de baixas parciais no Supabase (salvo localmente):', err);
    return { ok: true, persistedRemote: false };
  }
};

