import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Paper,
  Stack,
  TextField,
  Typography,
  useTheme,
} from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CloseIcon from '@mui/icons-material/Close';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckIcon from '@mui/icons-material/Check';
import KeyIcon from '@mui/icons-material/Key';
import AddIcon from '@mui/icons-material/Add';
import SecurityIcon from '@mui/icons-material/Security';
import type { Empresa, Usuario } from '../types';
import { mcpKeyService, type McpApiKey } from '../services/mcpKeyService';

interface ConectarIAModalProps {
  open: boolean;
  onClose: () => void;
  usuarioLogado: Usuario;
  empresas: Empresa[];
}

function formatarDataHora(iso?: string | null): string {
  if (!iso) return 'Nunca utilizada';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const ConectarIAModal: React.FC<ConectarIAModalProps> = ({
  open,
  onClose,
  usuarioLogado,
  empresas,
}) => {
  const theme = useTheme();
  const isVendedor = usuarioLogado?.role === 'vendedor';
  const [keys, setKeys] = useState<McpApiKey[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newlyCreatedUrl, setNewlyCreatedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const mcpBaseUrl =
    typeof window !== 'undefined' && window.location.origin
      ? `${window.location.origin}/mcp`
      : 'https://SEU-DOMINIO.vercel.app/mcp';

  const empresaUsuario = empresas.find(
    (e) => e.id === (usuarioLogado.empresaId || 'emp_vertex')
  );

  const loadKeys = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const list = await mcpKeyService.listKeys(usuarioLogado.id);
      setKeys(list);
    } catch (err: any) {
      const msg = err?.message || '';
      if (msg.includes('mcp_api_keys') || msg.includes('42P01') || msg.includes('PGRST205')) {
        setErrorMsg(
          'A tabela "mcp_api_keys" ainda não foi criada no Supabase. Execute supabase/migrations/20261206_mcp_api_keys.sql no SQL Editor do Supabase.'
        );
      } else {
        setErrorMsg(msg || 'Não foi possível carregar suas conexões MCP.');
      }
      setKeys([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && !isVendedor) {
      setNewlyCreatedUrl(null);
      setNewKeyName('');
      loadKeys();
    }
  }, [open, usuarioLogado.id, isVendedor]);

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.alert('Não foi possível copiar automaticamente. Selecione e copie manualmente.');
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setErrorMsg('');
    try {
      const { key, plaintextKey } = await mcpKeyService.createKey(
        usuarioLogado.id,
        newKeyName || 'Minha IA (MCP)',
        usuarioLogado.empresaId
      );
      setKeys((prev) => [key, ...prev]);
      setNewlyCreatedUrl(`${mcpBaseUrl}?api_key=${plaintextKey}`);
      setNewKeyName('');
    } catch (err: any) {
      const msg = err?.message || '';
      if (msg.includes('mcp_api_keys') || msg.includes('42P01') || msg.includes('PGRST205')) {
        setErrorMsg(
          'Tabela "mcp_api_keys" não encontrada no Supabase. Execute supabase/migrations/20261206_mcp_api_keys.sql no SQL Editor.'
        );
      } else {
        setErrorMsg(msg || 'Erro ao gerar link de conexão MCP.');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    if (
      !window.confirm(
        'Revogar este acesso? A inteligência artificial conectada com este link perderá o acesso imediatamente.'
      )
    ) {
      return;
    }
    try {
      await mcpKeyService.revokeKey(usuarioLogado.id, id);
      setKeys((prev) => prev.map((k) => (k.id === id ? { ...k, isActive: false } : k)));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao revogar acesso.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Excluir permanentemente este registro?')) {
      return;
    }
    try {
      await mcpKeyService.deleteKey(usuarioLogado.id, id);
      setKeys((prev) => prev.filter((k) => k.id !== id));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao excluir registro.');
    }
  };

  if (isVendedor) {
    return null;
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      slotProps={{
        paper: {
          sx: {
            borderRadius: 3,
            bgcolor: 'background.paper',
            backgroundImage: 'none',
          },
        },
      }}
    >
      <DialogTitle
        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pb: 1.5 }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
          <Box
            sx={{
              width: 36,
              height: 36,
              borderRadius: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor:
                theme.palette.mode === 'dark'
                  ? 'rgba(99, 102, 241, 0.18)'
                  : 'rgba(99, 102, 241, 0.1)',
              color: 'primary.main',
            }}
          >
            <AutoAwesomeIcon fontSize="small" />
          </Box>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
              Conectar IA (MCP)
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Conecte o Gestão de Parcelas ao Gemini, Claude, ChatGPT, Cursor ou qualquer IA compatível com MCP
            </Typography>
          </Box>
        </Stack>
        <IconButton onClick={onClose} size="small">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <Divider />

      <DialogContent sx={{ pt: 2.5 }}>
        <Stack spacing={2.5}>
          {errorMsg && <Alert severity="error">{errorMsg}</Alert>}

          {/* Escopo do usuário */}
          <Paper
            variant="outlined"
            sx={{
              p: 1.75,
              borderRadius: 2,
              bgcolor:
                theme.palette.mode === 'dark'
                  ? 'rgba(255,255,255,0.02)'
                  : 'rgba(15,23,42,0.02)',
            }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
              <SecurityIcon sx={{ fontSize: 18, color: 'primary.main' }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Link único e seguro da sua conta
              </Typography>
            </Stack>
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
              <Chip size="small" label={`Usuário: ${usuarioLogado.nome}`} />
              <Chip
                size="small"
                color="primary"
                variant="outlined"
                label={`Perfil: ${usuarioLogado.role.toUpperCase()}`}
              />
              <Chip
                size="small"
                variant="outlined"
                label={`Empresa: ${
                  usuarioLogado.role === 'super_master'
                    ? 'Todas as empresas'
                    : usuarioLogado.role === 'financeiro_master'
                      ? `${empresaUsuario?.nome || usuarioLogado.empresaId || 'Matriz'} + Filhas`
                      : empresaUsuario?.nome || usuarioLogado.empresaId || 'Vertex'
                }`}
              />
              {usuarioLogado.role === 'vendedor' && (
                <Chip
                  size="small"
                  color="warning"
                  variant="outlined"
                  label="Restrito às próprias vendas"
                />
              )}
            </Stack>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: 'block', mt: 1.25 }}
            >
              As chaves MCP respeitam o status ativo do tenant: se a empresa for desativada pelo Super Admin, o acesso da IA é bloqueado automaticamente.
            </Typography>
          </Paper>

          {/* Passo a passo igual ao modelo Finances AI */}
          <Paper
            variant="outlined"
            sx={{
              p: 2,
              borderRadius: 2,
              bgcolor:
                theme.palette.mode === 'dark'
                  ? 'rgba(148, 163, 184, 0.06)'
                  : 'rgba(248, 250, 252, 0.9)',
            }}
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
              Como conectar sua Inteligência Artificial
            </Typography>
            <Box
              component="ol"
              sx={{
                m: 0,
                pl: 2.25,
                display: 'flex',
                flexDirection: 'column',
                gap: 0.75,
                fontSize: '0.84rem',
                color: 'text.secondary',
              }}
            >
              <li>
                Dê um nome abaixo (ex: <em>Gemini</em>, <em>ChatGPT</em>, <em>Claude</em>) e clique
                em <strong>Gerar Link de Conexão</strong>.
              </li>
              <li>
                Clique em <strong>Copiar Link</strong> — ele já vem completo com sua chave pessoal
                embutida.
              </li>
              <li>
                Abra o aplicativo da sua IA e procure a opção de adicionar um{' '}
                <strong>Servidor MCP</strong> (geralmente em <em>Configurações</em>,{' '}
                <em>Integrações</em> ou <em>Conectores</em>).
              </li>
              <li>
                Cole o <strong>link completo</strong> no campo de URL do servidor e salve.
              </li>
            </Box>
          </Paper>

          {/* Formulário: Nova conexão MCP */}
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Box component="form" onSubmit={handleCreateKey}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.25 }}>
                Nova conexão MCP
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
                <TextField
                  fullWidth
                  size="small"
                  placeholder="Ex: Gemini Pessoal, Claude, ChatGPT, Cursor..."
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                />
                <Button
                  type="submit"
                  variant="contained"
                  disabled={creating}
                  startIcon={creating ? <CircularProgress size={16} color="inherit" /> : <AddIcon />}
                  sx={{ whiteSpace: 'nowrap', px: 2.5 }}
                >
                  {creating ? 'Gerando...' : 'Gerar Link de Conexão'}
                </Button>
              </Stack>
            </Box>
          </Paper>

          {/* Link recém-criado (exibido uma única vez) */}
          {newlyCreatedUrl && (
            <Alert
              severity="success"
              sx={{ borderRadius: 2, '& .MuiAlert-message': { width: '100%' } }}
            >
              <Stack
                direction="row"
                sx={{ justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}
              >
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Link de conexão gerado! Copie e cole na sua IA agora.
                  </Typography>
                  <Typography variant="caption">
                    Por segurança, este link completo é exibido apenas uma vez. Se perder, basta
                    gerar outro.
                  </Typography>
                </Box>
                <Button size="small" color="inherit" onClick={() => setNewlyCreatedUrl(null)}>
                  Fechar
                </Button>
              </Stack>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <TextField
                  fullWidth
                  size="small"
                  value={newlyCreatedUrl}
                  slotProps={{
                    input: {
                      readOnly: true,
                      sx: {
                        fontFamily: 'monospace',
                        fontSize: '0.8rem',
                        bgcolor: 'background.paper',
                      },
                    },
                  }}
                />
                <Button
                  variant="contained"
                  color="success"
                  size="small"
                  startIcon={copied ? <CheckIcon /> : <ContentCopyIcon />}
                  onClick={() => handleCopy(newlyCreatedUrl)}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  {copied ? 'Copiado!' : 'Copiar Link'}
                </Button>
              </Stack>
            </Alert>
          )}

          {/* Lista de conexões */}
          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
              Suas conexões ({keys.length})
            </Typography>
            {loading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                <CircularProgress size={22} />
              </Box>
            ) : keys.length === 0 ? (
              <Paper
                variant="outlined"
                sx={{
                  p: 3,
                  textAlign: 'center',
                  borderStyle: 'dashed',
                  borderRadius: 2,
                }}
              >
                <Typography variant="body2" color="text.secondary">
                  Nenhuma conexão gerada ainda. Clique em <strong>Gerar Link de Conexão</strong>{' '}
                  acima para conectar sua IA.
                </Typography>
              </Paper>
            ) : (
              <Stack spacing={1}>
                {keys.map((k) => (
                  <Paper
                    key={k.id}
                    variant="outlined"
                    sx={{
                      px: 2,
                      py: 1.5,
                      borderRadius: 2,
                      display: 'flex',
                      flexDirection: { xs: 'column', sm: 'row' },
                      alignItems: { xs: 'flex-start', sm: 'center' },
                      justifyContent: 'space-between',
                      gap: 1.5,
                    }}
                  >
                    <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                      <KeyIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                      <Box sx={{ minWidth: 0 }}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {k.name}
                          </Typography>
                          <Chip
                            size="small"
                            label={k.isActive ? 'Ativa' : 'Revogada'}
                            color={k.isActive ? 'success' : 'default'}
                            variant="outlined"
                            sx={{ height: 20, fontSize: '0.7rem' }}
                          />
                        </Stack>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: 'block', mt: 0.25 }}
                        >
                          <Box component="span" sx={{ fontFamily: 'monospace' }}>
                            {k.keyPrefix}
                          </Box>{' '}
                          · Criada em: {formatarDataHora(k.createdAt)} · Último uso:{' '}
                          {formatarDataHora(k.lastUsedAt)}
                        </Typography>
                      </Box>
                    </Stack>

                    <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
                      {k.isActive && (
                        <Button
                          size="small"
                          variant="outlined"
                          color="warning"
                          onClick={() => handleRevoke(k.id)}
                          sx={{ textTransform: 'none', fontWeight: 600 }}
                        >
                          Revogar
                        </Button>
                      )}
                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        onClick={() => handleDelete(k.id)}
                        sx={{ textTransform: 'none', fontWeight: 600 }}
                      >
                        Excluir
                      </Button>
                    </Stack>
                  </Paper>
                ))}
              </Stack>
            )}
          </Box>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} variant="contained">
          Fechar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
