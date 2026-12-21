import { supabase } from '../utils/supabase';

export interface McpApiKey {
  id: string;
  userId: string;
  empresaId?: string | null;
  name: string;
  keyPrefix: string;
  isActive: boolean;
  lastUsedAt?: string | null;
  createdAt: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function generatePlaintextKey(): string {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  return `gp_u_${bytesToBase64Url(randomBytes)}`;
}

function mapKeyRow(row: any): McpApiKey {
  return {
    id: row.id,
    userId: row.user_id,
    empresaId: row.empresa_id ?? null,
    name: row.name,
    keyPrefix: row.key_prefix,
    isActive: Boolean(row.is_active),
    lastUsedAt: row.last_used_at ?? null,
    createdAt: row.created_at,
  };
}

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    Boolean(error.message?.includes('empresa_id'))
  );
}

export const mcpKeyService = {
  async listKeys(userId: string): Promise<McpApiKey[]> {
    const { data, error } = await supabase
      .from('mcp_api_keys')
      .select('id, user_id, empresa_id, name, key_prefix, is_active, last_used_at, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      if (isMissingColumnError(error)) {
        const { data: fallbackData, error: fallbackError } = await supabase
          .from('mcp_api_keys')
          .select('id, user_id, name, key_prefix, is_active, last_used_at, created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });

        if (fallbackError) {
          throw new Error(fallbackError.message);
        }
        return (fallbackData || []).map(mapKeyRow);
      }
      throw new Error(error.message);
    }

    return (data || []).map(mapKeyRow);
  },

  async createKey(
    userId: string,
    name: string,
    empresaId?: string
  ): Promise<{ key: McpApiKey; plaintextKey: string }> {
    const trimmedName = name.trim() || 'Minha IA (MCP)';
    const plaintextKey = generatePlaintextKey();
    const keyHash = await sha256Hex(plaintextKey);
    const keyPrefix = `${plaintextKey.slice(0, 14)}...`;
    const id = `mcptok_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const baseRow = {
      id,
      user_id: userId,
      name: trimmedName,
      key_prefix: keyPrefix,
      key_hash: keyHash,
      is_active: true,
    };

    const { data, error } = await supabase
      .from('mcp_api_keys')
      .insert([
        {
          ...baseRow,
          empresa_id: empresaId || null,
        },
      ])
      .select('id, user_id, empresa_id, name, key_prefix, is_active, last_used_at, created_at')
      .single();

    if (error) {
      if (isMissingColumnError(error)) {
        const { data: fallbackData, error: fallbackError } = await supabase
          .from('mcp_api_keys')
          .insert([baseRow])
          .select('id, user_id, name, key_prefix, is_active, last_used_at, created_at')
          .single();

        if (fallbackError) {
          throw new Error(fallbackError.message);
        }

        return {
          key: mapKeyRow(fallbackData),
          plaintextKey,
        };
      }
      throw new Error(error.message);
    }

    return {
      key: mapKeyRow(data),
      plaintextKey,
    };
  },

  async revokeKey(userId: string, keyId: string): Promise<void> {
    const { error } = await supabase
      .from('mcp_api_keys')
      .update({ is_active: false })
      .eq('id', keyId)
      .eq('user_id', userId);

    if (error) {
      throw new Error(error.message);
    }
  },

  async deleteKey(userId: string, keyId: string): Promise<void> {
    const { error } = await supabase
      .from('mcp_api_keys')
      .delete()
      .eq('id', keyId)
      .eq('user_id', userId);

    if (error) {
      throw new Error(error.message);
    }
  },
};
