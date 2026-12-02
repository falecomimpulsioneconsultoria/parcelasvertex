import { createClient } from '@supabase/supabase-js';
import type { LancamentoVenda, RegraMaster, RegraFilha, Vendedor, Usuario, Empresa, Administradora, RelatorioComissaoSalvo } from '../types';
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

    // Remove as propriedades especiais de metadados da projeção
    delete proj.__pac;
    delete proj.__dataVencimentoCliente;
    delete proj.__dataAssembleia;
    delete proj.__administradoraId;
    delete proj.__administradoraNome;
    delete proj.__statusPosVenda;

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
      // Campos de hierarquia
      vendaOrigemId: v.venda_origem_id || undefined,
      isVendaEspelho: v.is_venda_espelho || false,
      empresaFilhaOrigemId: v.empresa_filha_origem_id || undefined,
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
    __statusPosVenda: venda.statusPosVenda || 'Em Dias'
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
      // Banco vazio! Cria o usuário master padrão
      const master: Usuario = {
        id: 'u_master',
        nome: 'Super Administrador Master',
        email: 'master@apex.com',
        senha: 'master123',
        role: 'super_master',
        permissoes: {
          visualizar: true,
          editarVendas: true,
          cadastrarVendedores: true,
          cadastrarRegras: true
        }
      };
      await salvarUsuarioSupabase(master);
      console.log('Usuário master inicial cadastrado no Supabase com sucesso!');
      return master;
    }
    return null;
  } catch (err) {
    console.error('Falha ao rodar inicialização do Master:', err);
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
        createdAt: c.created_at || undefined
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
  salvarClienteLocal(cliente);
  try {
    const { error } = await supabase
      .from('clientes')
      .upsert({
        id: cliente.id,
        nome: cliente.nome,
        cpf_cnpj: cliente.cpfCnpj || null,
        telefone: cliente.telefone || null,
        email: cliente.email || null,
        observacoes: cliente.observacoes || null,
        empresa_id: cliente.empresaId || null
      });

    if (error) {
      console.warn('Aviso ao salvar cliente no Supabase (salvo localmente):', error.message);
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
      const remotas: Empresa[] = data.map((e: any) => {
        const local = locaisMap.get(e.id);
        const impostoRemoto = e.percentual_imposto;
        return {
          id: e.id,
          nome: e.nome,
          ativo: e.ativo,
          empresaMaeId: e.empresa_mae_id || undefined,
          percentualImposto:
            impostoRemoto !== undefined && impostoRemoto !== null
              ? Number(impostoRemoto)
              : local?.percentualImposto ?? 0,
        };
      });
      localStorage.setItem('apex_empresas', JSON.stringify(remotas));
      return remotas;
    }
    return obterEmpresasLocais();
  } catch (err) {
    console.warn('Erro ao conectar Supabase empresas:', err);
    return obterEmpresasLocais();
  }
};

export const salvarEmpresaSupabase = async (empresa: Empresa): Promise<void> => {
  salvarEmpresaLocal(empresa);
  try {
    const impostoVal = empresa.empresaMaeId ? Number(empresa.percentualImposto || 0) : 0;
    const { error } = await supabase
      .from('empresas')
      .upsert({
        id: empresa.id,
        nome: empresa.nome,
        ativo: empresa.ativo,
        empresa_mae_id: empresa.empresaMaeId || null,
        percentual_imposto: impostoVal,
      });

    if (error) {
      if (error.code === '42703' || error.message?.includes('percentual_imposto')) {
        console.warn('Coluna percentual_imposto ainda não existe no Supabase. Salvando sem a coluna (valor mantido no localStorage).');
        const { error: retryError } = await supabase
          .from('empresas')
          .upsert({
            id: empresa.id,
            nome: empresa.nome,
            ativo: empresa.ativo,
            empresa_mae_id: empresa.empresaMaeId || null,
          });
        if (retryError) {
          console.warn('Aviso ao salvar empresa no Supabase (salvo localmente):', retryError.message);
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
      const remotas: Administradora[] = data.map((a: any) => ({
        id: a.id,
        nome: a.nome,
        ativo: a.ativo !== false,
        created_at: a.created_at
      }));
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
    const { error } = await supabase
      .from('administradoras')
      .upsert({
        id: adm.id,
        nome: adm.nome,
        ativo: adm.ativo,
      });

    if (error) {
      console.warn('Aviso ao salvar administradora no Supabase (salvo localmente):', error.message);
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
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );

        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS ajustes_pendentes JSONB DEFAULT '{}'::jsonb;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS processado BOOLEAN DEFAULT false;
        ALTER TABLE public.relatorios_comissao_pdf ADD COLUMN IF NOT EXISTS data_processamento TIMESTAMPTZ;

        ALTER TABLE public.relatorios_comissao_pdf ENABLE ROW LEVEL SECURITY;

        GRANT SELECT ON public.relatorios_comissao_pdf TO anon;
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
    await supabase.from('relatorios_comissao_pdf').upsert({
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
    });
  } catch {
    // Mantém salvo no localStorage
  }
  return listaAtualizada;
};

export const excluirRelatorioPdfSupabase = async (id: string): Promise<RelatorioComissaoSalvo[]> => {
  const listaAtualizada = excluirRelatorioPdfLocal(id);
  try {
    await supabase.from('relatorios_comissao_pdf').delete().eq('id', id);
  } catch {
    // Mantém removido no localStorage
  }
  return listaAtualizada;
};

