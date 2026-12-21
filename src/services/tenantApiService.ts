import { supabase } from '../utils/supabase';
import type {
  TenantApiAuthTipo,
  TenantApiCategoria,
  TenantApiIntegracao,
} from '../types';

const LS_TENANT_APIS = 'apex_tenant_api_integracoes';

function isSchemaFallbackError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    error.code === '42703' ||
    error.code === 'PGRST204'
  );
}

function lerTodasIntegracoesLocais(): TenantApiIntegracao[] {
  try {
    const raw = localStorage.getItem(LS_TENANT_APIS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Erro ao ler integrações locais de API:', err);
    return [];
  }
}

function gravarTodasIntegracoesLocais(lista: TenantApiIntegracao[]): void {
  try {
    localStorage.setItem(LS_TENANT_APIS, JSON.stringify(lista));
  } catch (err) {
    console.error('Erro ao gravar integrações locais de API:', err);
  }
}

function obterIntegracoesLocaisTenant(empresaId: string): TenantApiIntegracao[] {
  if (!empresaId) return [];
  return lerTodasIntegracoesLocais().filter((item) => item.empresaId === empresaId);
}

function salvarIntegracaoLocalTenant(item: TenantApiIntegracao): void {
  const atuais = lerTodasIntegracoesLocais();
  const idx = atuais.findIndex((x) => x.id === item.id && x.empresaId === item.empresaId);
  const proximas =
    idx >= 0
      ? atuais.map((x, i) => (i === idx ? item : x))
      : [item, ...atuais];
  gravarTodasIntegracoesLocais(proximas);
}

function substituirIntegracoesLocaisTenant(
  empresaId: string,
  itensTenant: TenantApiIntegracao[]
): void {
  const outrosTenants = lerTodasIntegracoesLocais().filter(
    (item) => item.empresaId !== empresaId
  );
  gravarTodasIntegracoesLocais([...itensTenant, ...outrosTenants]);
}

function removerIntegracaoLocalTenant(id: string, empresaId: string): void {
  const filtradas = lerTodasIntegracoesLocais().filter(
    (item) => !(item.id === id && item.empresaId === empresaId)
  );
  gravarTodasIntegracoesLocais(filtradas);
}

function mapRowToIntegracao(row: any): TenantApiIntegracao {
  return {
    id: row.id,
    empresaId: row.empresa_id,
    nome: row.nome,
    categoria: (row.categoria || 'webhook') as TenantApiCategoria,
    baseUrl: row.base_url,
    metodo: (row.metodo || 'POST') as TenantApiIntegracao['metodo'],
    authTipo: (row.auth_tipo || 'bearer') as TenantApiAuthTipo,
    authHeader: row.auth_header || undefined,
    authToken: row.auth_token || undefined,
    eventos: Array.isArray(row.eventos) ? row.eventos : [],
    headersExtra:
      row.headers_extra && typeof row.headers_extra === 'object'
        ? (row.headers_extra as Record<string, string>)
        : undefined,
    ativo: row.ativo !== false,
    ultimoTesteEm: row.ultimo_teste_em || undefined,
    ultimoTesteOk:
      typeof row.ultimo_teste_ok === 'boolean' ? row.ultimo_teste_ok : undefined,
    ultimoTesteStatus:
      row.ultimo_teste_status != null ? Number(row.ultimo_teste_status) : undefined,
    ultimoTesteMsg: row.ultimo_teste_msg || undefined,
    createdAt: row.created_at || undefined,
    updatedAt: row.updated_at || undefined,
  };
}

export async function obterIntegracoesApiTenant(
  empresaId: string
): Promise<{ integracoes: TenantApiIntegracao[]; usandoLocal: boolean }> {
  if (!empresaId) {
    return { integracoes: [], usandoLocal: true };
  }

  const locaisTenant = obterIntegracoesLocaisTenant(empresaId);

  try {
    const { data, error } = await supabase
      .from('tenant_api_integracoes')
      .select('*')
      .eq('empresa_id', empresaId)
      .order('created_at', { ascending: false });

    if (error) {
      if (!isSchemaFallbackError(error)) {
        console.warn('Supabase tenant_api_integracoes indisponível:', error.message);
      }
      return { integracoes: locaisTenant, usandoLocal: true };
    }

    const remotas = (data || [])
      .map(mapRowToIntegracao)
      .filter((item) => item.empresaId === empresaId);

    substituirIntegracoesLocaisTenant(empresaId, remotas);
    return { integracoes: remotas, usandoLocal: false };
  } catch (err) {
    console.warn('Erro ao consultar tenant_api_integracoes, usando localStorage:', err);
    return { integracoes: locaisTenant, usandoLocal: true };
  }
}

export async function salvarIntegracaoApiTenant(item: TenantApiIntegracao): Promise<void> {
  if (!item.empresaId) {
    throw new Error('empresaId é obrigatório para salvar uma integração de API.');
  }

  const agora = new Date().toISOString();
  const registro: TenantApiIntegracao = {
    ...item,
    eventos: Array.isArray(item.eventos) ? item.eventos : [],
    createdAt: item.createdAt || agora,
    updatedAt: agora,
  };

  salvarIntegracaoLocalTenant(registro);

  const payload = {
    id: registro.id,
    empresa_id: registro.empresaId,
    nome: registro.nome,
    categoria: registro.categoria,
    base_url: registro.baseUrl,
    metodo: registro.metodo,
    auth_tipo: registro.authTipo,
    auth_header: registro.authHeader || 'Authorization',
    auth_token: registro.authToken || null,
    eventos: registro.eventos,
    headers_extra: registro.headersExtra || {},
    ativo: registro.ativo,
    ultimo_teste_em: registro.ultimoTesteEm || null,
    ultimo_teste_ok: registro.ultimoTesteOk ?? null,
    ultimo_teste_status: registro.ultimoTesteStatus ?? null,
    ultimo_teste_msg: registro.ultimoTesteMsg || null,
    updated_at: agora,
  };

  try {
    const { error } = await supabase.from('tenant_api_integracoes').upsert(payload);
    if (error) {
      if (error.code === '42703' || error.code === 'PGRST204') {
        const { headers_extra: _ignoredHeaders, ...fallbackPayload } = payload;
        const { error: retryErr } = await supabase
          .from('tenant_api_integracoes')
          .upsert(fallbackPayload);
        if (retryErr && !isSchemaFallbackError(retryErr)) {
          console.warn('Aviso ao salvar tenant_api_integracoes:', retryErr.message);
        }
        return;
      }
      if (!isSchemaFallbackError(error)) {
        console.warn('Aviso ao salvar tenant_api_integracoes no Supabase:', error.message);
      }
    }
  } catch (err) {
    console.warn('Erro ao salvar tenant_api_integracoes (salvo localmente):', err);
  }
}

export async function excluirIntegracaoApiTenant(
  id: string,
  empresaId: string
): Promise<void> {
  if (!empresaId) return;
  removerIntegracaoLocalTenant(id, empresaId);

  try {
    const { error } = await supabase
      .from('tenant_api_integracoes')
      .delete()
      .eq('id', id)
      .eq('empresa_id', empresaId);

    if (error && !isSchemaFallbackError(error)) {
      console.warn('Aviso ao excluir tenant_api_integracoes no Supabase:', error.message);
    }
  } catch (err) {
    console.warn('Erro ao excluir tenant_api_integracoes (removido localmente):', err);
  }
}

export async function testarIntegracaoApiTenant(
  item: TenantApiIntegracao
): Promise<{ ok: boolean; status?: number; mensagem: string }> {
  const rawUrl = (item.baseUrl || '').trim();
  if (!rawUrl) {
    return { ok: false, mensagem: 'Informe a URL do endpoint antes de testar.' };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return { ok: false, mensagem: 'A URL deve iniciar com http:// ou https://.' };
    }
  } catch {
    return { ok: false, mensagem: 'URL inválida. Verifique o endereço informado.' };
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (item.headersExtra) {
    for (const [key, val] of Object.entries(item.headersExtra)) {
      if (key.trim() && val != null) {
        headers[key.trim()] = String(val);
      }
    }
  }

  const token = (item.authToken || '').trim();
  const customHeader = (item.authHeader || '').trim();

  if (item.authTipo === 'bearer' && token) {
    const headerName = customHeader || 'Authorization';
    headers[headerName] = /^bearer\s+/i.test(token) ? token : `Bearer ${token}`;
  } else if (item.authTipo === 'api_key' && token) {
    const headerName = customHeader || 'X-API-Key';
    headers[headerName] = token;
  } else if (item.authTipo === 'basic' && token) {
    const headerName = customHeader || 'Authorization';
    headers[headerName] = /^basic\s+/i.test(token) ? token : `Basic ${token}`;
  }

  const metodo = item.metodo || 'POST';
  let body: string | undefined;

  if (metodo !== 'GET') {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
    body = JSON.stringify({
      evento: 'teste_conexao',
      ping: true,
      empresaId: item.empresaId,
      integracaoId: item.id,
      nome: item.nome,
      timestamp: new Date().toISOString(),
    });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(parsedUrl.toString(), {
      method: metodo,
      headers,
      body,
      signal: controller.signal,
    });

    let detalhe = '';
    try {
      const txt = (await response.text()).trim();
      if (txt) {
        detalhe = txt.length > 140 ? `${txt.slice(0, 140)}...` : txt;
      }
    } catch {
      // ignora erro ao ler body de resposta
    }

    if (response.ok) {
      return {
        ok: true,
        status: response.status,
        mensagem: `Conexão OK (HTTP ${response.status}).`,
      };
    }

    return {
      ok: false,
      status: response.status,
      mensagem: `Endpoint respondeu HTTP ${response.status}${detalhe ? ` — ${detalhe}` : '.'}`,
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return {
        ok: false,
        mensagem: 'Tempo limite excedido (10s) ao aguardar resposta do endpoint.',
      };
    }

    const msgErro = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      mensagem: `Falha de rede ou CORS bloqueado pelo servidor de destino (${msgErro}). Verifique se o endpoint aceita requisições do navegador.`,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
