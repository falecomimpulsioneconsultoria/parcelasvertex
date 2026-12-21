import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Chip,
  useTheme,
  alpha,
  Alert,
  Switch,
  FormControlLabel,
  Tooltip,
  CircularProgress,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormHelperText
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import CloseIcon from '@mui/icons-material/Close';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import BlockIcon from '@mui/icons-material/Block';
import BusinessIcon from '@mui/icons-material/Business';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import type { Administradora, Empresa, RegraMaster, LancamentoVenda } from '../types';
import {
  obterAdministradorasSupabase,
  salvarAdministradoraSupabase,
  excluirAdministradoraSupabase
} from '../utils/supabase';

interface AdministradorasCadastroProps {
  regras?: RegraMaster[];
  vendas?: LancamentoVenda[];
  onAdministradorasChange?: (administradoras: Administradora[]) => void;
  empresaAtivaId?: string;
  empresaMaeId?: string;
  isSuperMaster?: boolean;
  empresas?: Empresa[];
}

export const AdministradorasCadastro: React.FC<AdministradorasCadastroProps> = ({
  regras = [],
  vendas = [],
  onAdministradorasChange,
  empresaAtivaId,
  empresaMaeId,
  isSuperMaster = false,
  empresas = [],
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const [administradoras, setAdministradoras] = useState<Administradora[]>([]);
  const [loading, setLoading] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [buscaTexto, setBuscaTexto] = useState('');
  const [empresaFiltro, setEmpresaFiltro] = useState<string>(empresaAtivaId || '');

  // Dialog estados
  const [openDialog, setOpenDialog] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [ativo, setAtivo] = useState(true);
  const [empresaIdForm, setEmpresaIdForm] = useState<string>(empresaAtivaId || '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (isSuperMaster) {
      setEmpresaFiltro(empresaAtivaId || '');
    }
  }, [empresaAtivaId, isSuperMaster]);

  const carregarAdministradoras = async () => {
    setLoading(true);
    setDbError(null);
    try {
      const data = await obterAdministradorasSupabase();
      setAdministradoras(data);
      if (onAdministradorasChange) {
        onAdministradorasChange(data);
      }
    } catch {
      setDbError('Não foi possível carregar as administradoras.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarAdministradoras();
  }, []);

  const resetForm = () => {
    setNome('');
    setAtivo(true);
    setEmpresaIdForm(
      isSuperMaster
        ? (empresaFiltro && empresaFiltro !== '__global__' ? empresaFiltro : (empresaAtivaId || ''))
        : (empresaAtivaId || '')
    );
    setErrors({});
    setEditId(null);
  };

  const handleOpenNova = () => {
    resetForm();
    setOpenDialog(true);
  };

  const handleOpenEditar = (adm: Administradora) => {
    setEditId(adm.id);
    setNome(adm.nome);
    setAtivo(adm.ativo);
    setEmpresaIdForm(adm.empresaId || '');
    setErrors({});
    setOpenDialog(true);
  };

  const handleClose = () => {
    setOpenDialog(false);
    resetForm();
  };

  const podeGerenciarAdministradora = (adm: Administradora): boolean => {
    if (isSuperMaster) return true;
    if (!empresaAtivaId) return true;
    return adm.empresaId === empresaAtivaId;
  };

  const validar = (): boolean => {
    const e: Record<string, string> = {};
    if (!nome.trim() || nome.trim().length < 2) {
      e.nome = 'Nome da administradora deve ter pelo menos 2 caracteres.';
    }
    const empresaIdTarget = isSuperMaster
      ? (empresaIdForm || '')
      : (empresaAtivaId || '');
    const jaExiste = administradoras.some(
      a =>
        a.id !== editId &&
        (a.empresaId || '') === empresaIdTarget &&
        a.nome.trim().toLowerCase() === nome.trim().toLowerCase()
    );
    if (jaExiste) {
      e.nome = 'Já existe uma administradora com este nome cadastrada para esta empresa.';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSalvar = async () => {
    if (!validar()) return;
    setLoading(true);
    try {
      const id = editId || `adm_${nome.trim().toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`;
      const nova: Administradora = {
        id,
        nome: nome.trim(),
        ativo,
        empresaId: isSuperMaster ? (empresaIdForm || undefined) : (empresaAtivaId || undefined),
      };
      await salvarAdministradoraSupabase(nova);
      await carregarAdministradoras();
      handleClose();
    } catch {
      setErrors({ geral: 'Erro ao salvar administradora.' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleAtivo = async (adm: Administradora) => {
    if (!podeGerenciarAdministradora(adm)) return;
    const atualizada = { ...adm, ativo: !adm.ativo };
    try {
      await salvarAdministradoraSupabase(atualizada);
      const proximas = administradoras.map(a => a.id === adm.id ? atualizada : a);
      setAdministradoras(proximas);
      if (onAdministradorasChange) {
        onAdministradorasChange(proximas);
      }
    } catch (e) {
      console.error('Erro ao alternar status da administradora:', e);
    }
  };

  const handleExcluir = async (id: string) => {
    setLoading(true);
    try {
      await excluirAdministradoraSupabase(id);
      const novas = administradoras.filter(a => a.id !== id);
      setAdministradoras(novas);
      if (onAdministradorasChange) {
        onAdministradorasChange(novas);
      }
    } catch {
      setDbError('Erro ao excluir administradora.');
    } finally {
      setLoading(false);
      setConfirmDeleteId(null);
    }
  };

  const administradorasEscopadas = useMemo(() => {
    if (isSuperMaster) {
      if (empresaFiltro === '__global__') {
        return administradoras.filter(a => !a.empresaId);
      }
      if (empresaFiltro) {
        return administradoras.filter(a => a.empresaId === empresaFiltro);
      }
      return administradoras;
    }

    if (!empresaAtivaId) {
      return administradoras;
    }

    return administradoras.filter(
      a =>
        a.empresaId === empresaAtivaId ||
        Boolean(empresaMaeId && a.empresaId === empresaMaeId) ||
        !a.empresaId
    );
  }, [administradoras, isSuperMaster, empresaFiltro, empresaAtivaId, empresaMaeId]);

  const administradorasFiltradas = useMemo(() => {
    if (!buscaTexto.trim()) return administradorasEscopadas;
    const termo = buscaTexto.toLowerCase().trim();
    return administradorasEscopadas.filter(a => a.nome.toLowerCase().includes(termo));
  }, [administradorasEscopadas, buscaTexto]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 700, fontFamily: 'Outfit, sans-serif' }}>
            Administradoras de Consórcio
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
            Cadastre e gerencie as administradoras parceiras vinculadas às tabelas de comissão e vendas.
          </Typography>
        </Box>

        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleOpenNova}
          sx={{
            borderRadius: 2,
            fontWeight: 600,
            textTransform: 'none',
          }}
        >
          Nova Administradora
        </Button>
      </Box>

      {dbError && (
        <Alert severity="error" onClose={() => setDbError(null)} sx={{ borderRadius: 2.5 }}>
          {dbError}
        </Alert>
      )}

      {/* Barra de Filtros, Busca e Resumo */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, flex: 1 }}>
          <TextField
            size="small"
            placeholder="Buscar administradora..."
            value={buscaTexto}
            onChange={e => setBuscaTexto(e.target.value)}
            sx={{ minWidth: { xs: '100%', sm: 260 } }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                  </InputAdornment>
                ),
                endAdornment: buscaTexto ? (
                  <InputAdornment position="end">
                    <IconButton size="small" onClick={() => setBuscaTexto('')} edge="end">
                      <ClearIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </InputAdornment>
                ) : null
              }
            }}
          />

          {isSuperMaster && (
            <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 220 } }}>
              <InputLabel>Filtrar por Empresa</InputLabel>
              <Select
                value={empresaFiltro}
                label="Filtrar por Empresa"
                onChange={e => setEmpresaFiltro(e.target.value)}
              >
                <MenuItem value=""><em>Todas</em></MenuItem>
                <MenuItem value="__global__"><em>Global (legado)</em></MenuItem>
                {empresas.map(emp => (
                  <MenuItem key={emp.id} value={emp.id}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <BusinessIcon sx={{ fontSize: 15, color: 'text.secondary' }} />
                      <span>{emp.nome}{emp.empresaMaeId ? ' (Filial)' : ''}</span>
                    </Box>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}
        </Box>

        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Chip
            label={`Total: ${administradorasEscopadas.length}`}
            size="small"
            variant="outlined"
            sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
          />
          <Chip
            label={`Ativas: ${administradorasEscopadas.filter(a => a.ativo).length}`}
            size="small"
            color="success"
            variant="outlined"
            sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
          />
          <Chip
            label={`Inativas: ${administradorasEscopadas.filter(a => !a.ativo).length}`}
            size="small"
            variant="outlined"
            sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
          />
        </Box>
      </Box>

      {/* Tabela de Administradoras */}
      {loading && administradoras.length === 0 ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : (
        <TableContainer
          component={Paper}
          variant="outlined"
          sx={{
            borderRadius: 2.5,
            bgcolor: 'background.paper',
            overflow: 'hidden'
          }}
        >
          <Table size="small" sx={{ minWidth: 680 }}>
            <TableHead sx={{ bgcolor: alpha(theme.palette.text.primary, 0.03) }}>
              <TableRow>
                <TableCell sx={{ fontWeight: 700, fontSize: '0.8rem', color: 'text.secondary', textTransform: 'uppercase' }}>
                  Administradora
                </TableCell>
                <TableCell sx={{ fontWeight: 700, fontSize: '0.8rem', color: 'text.secondary', textTransform: 'uppercase', textAlign: 'center' }}>
                  Empresa / Escopo
                </TableCell>
                <TableCell sx={{ fontWeight: 700, fontSize: '0.8rem', color: 'text.secondary', textTransform: 'uppercase', textAlign: 'center' }}>
                  Tabelas Vinculadas
                </TableCell>
                <TableCell sx={{ fontWeight: 700, fontSize: '0.8rem', color: 'text.secondary', textTransform: 'uppercase', textAlign: 'center' }}>
                  Vendas Vinculadas
                </TableCell>
                <TableCell sx={{ fontWeight: 700, fontSize: '0.8rem', color: 'text.secondary', textTransform: 'uppercase', textAlign: 'center' }}>
                  Status
                </TableCell>
                <TableCell sx={{ fontWeight: 700, fontSize: '0.8rem', color: 'text.secondary', textTransform: 'uppercase', textAlign: 'right' }}>
                  Ações
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {administradorasFiltradas.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} sx={{ textAlign: 'center', py: 4, color: 'text.secondary' }}>
                    {buscaTexto ? `Nenhuma administradora encontrada para "${buscaTexto}".` : 'Nenhuma administradora cadastrada.'}
                  </TableCell>
                </TableRow>
              ) : (
                administradorasFiltradas.map(adm => {
                  const qtdRegras = regras.filter(r => r.administradoraId === adm.id || r.administradoraNome === adm.nome).length;
                  const qtdVendas = vendas.filter(v => v.administradoraId === adm.id || v.administradoraNome === adm.nome).length;
                  const podeGerenciar = podeGerenciarAdministradora(adm);
                  const empresaAdm = adm.empresaId ? empresas.find(e => e.id === adm.empresaId) : undefined;
                  const ehGlobal = !adm.empresaId;
                  const ehMatriz = Boolean(!isSuperMaster && empresaMaeId && adm.empresaId === empresaMaeId);

                  const escopoLabel = ehGlobal
                    ? (isSuperMaster ? 'Global (legado)' : 'Global')
                    : ehMatriz
                      ? `Matriz${empresaAdm ? ` (${empresaAdm.nome})` : ''}`
                      : (empresaAdm?.nome || adm.empresaId || 'Própria');

                  return (
                    <TableRow
                      key={adm.id}
                      sx={{
                        '&:hover': { bgcolor: isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)' },
                        '&:last-child td': { border: 0 }
                      }}
                    >
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                          <Box
                            sx={{
                              width: 36,
                              height: 36,
                              borderRadius: 2,
                              bgcolor: 'rgba(99, 102, 241, 0.12)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#818cf8'
                            }}
                          >
                            <AccountBalanceIcon sx={{ fontSize: 20 }} />
                          </Box>
                          <Box>
                            <Typography sx={{ fontWeight: 700, fontSize: '0.9rem' }}>
                              {adm.nome}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                              ID: {adm.id}
                            </Typography>
                          </Box>
                        </Box>
                      </TableCell>

                      <TableCell sx={{ textAlign: 'center' }}>
                        <Chip
                          icon={<BusinessIcon sx={{ fontSize: 13 }} />}
                          label={escopoLabel}
                          size="small"
                          variant="outlined"
                          color={ehGlobal ? 'default' : ehMatriz ? 'info' : 'primary'}
                          sx={{ fontWeight: 600, fontSize: '0.73rem' }}
                        />
                      </TableCell>

                      <TableCell sx={{ textAlign: 'center' }}>
                        <Chip
                          label={`${qtdRegras} tabela(s)`}
                          size="small"
                          sx={{
                            fontWeight: 600,
                            fontSize: '0.75rem',
                            bgcolor: qtdRegras > 0 ? 'rgba(99,102,241,0.12)' : 'transparent',
                            color: qtdRegras > 0 ? '#818cf8' : 'text.secondary',
                            border: `1px solid ${qtdRegras > 0 ? 'rgba(99,102,241,0.3)' : (isDark ? '#334155' : '#cbd5e1')}`
                          }}
                        />
                      </TableCell>

                      <TableCell sx={{ textAlign: 'center' }}>
                        <Chip
                          label={`${qtdVendas} venda(s)`}
                          size="small"
                          sx={{
                            fontWeight: 600,
                            fontSize: '0.75rem',
                            bgcolor: qtdVendas > 0 ? 'rgba(16,185,129,0.12)' : 'transparent',
                            color: qtdVendas > 0 ? '#34d399' : 'text.secondary',
                            border: `1px solid ${qtdVendas > 0 ? 'rgba(16,185,129,0.3)' : (isDark ? '#334155' : '#cbd5e1')}`
                          }}
                        />
                      </TableCell>

                      <TableCell sx={{ textAlign: 'center' }}>
                        <Tooltip
                          title={
                            podeGerenciar
                              ? (adm.ativo ? 'Clique para desativar' : 'Clique para ativar')
                              : 'Somente leitura: gerenciada pela matriz ou escopo global'
                          }
                        >
                          <Chip
                            icon={adm.ativo ? <CheckCircleIcon sx={{ fontSize: 14 }} /> : <BlockIcon sx={{ fontSize: 14 }} />}
                            label={adm.ativo ? 'Ativa' : 'Inativa'}
                            size="small"
                            onClick={podeGerenciar ? () => handleToggleAtivo(adm) : undefined}
                            sx={{
                              cursor: podeGerenciar ? 'pointer' : 'default',
                              fontWeight: 700,
                              fontSize: '0.75rem',
                              bgcolor: adm.ativo ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
                              color: adm.ativo ? '#34d399' : '#f87171',
                              border: `1px solid ${adm.ativo ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.25)'}`
                            }}
                          />
                        </Tooltip>
                      </TableCell>

                      <TableCell sx={{ textAlign: 'right' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 0.5 }}>
                          {podeGerenciar ? (
                            <>
                              <Tooltip title="Editar Administradora">
                                <IconButton
                                  size="small"
                                  onClick={() => handleOpenEditar(adm)}
                                  sx={{ color: 'text.secondary', '&:hover': { color: 'primary.main' } }}
                                >
                                  <EditIcon sx={{ fontSize: 18 }} />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Excluir Administradora">
                                <IconButton
                                  size="small"
                                  onClick={() => setConfirmDeleteId(adm.id)}
                                  sx={{ color: 'text.secondary', '&:hover': { color: 'error.main' } }}
                                >
                                  <DeleteIcon sx={{ fontSize: 18 }} />
                                </IconButton>
                              </Tooltip>
                            </>
                          ) : (
                            <Tooltip
                              title={
                                ehGlobal
                                  ? 'Administradora global (legado). Edição somente pelo Super Admin.'
                                  : 'Administradora herdada da matriz. Somente leitura neste tenant.'
                              }
                            >
                              <InfoOutlinedIcon sx={{ fontSize: 19, color: 'text.disabled' }} />
                            </Tooltip>
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Dialog para Nova/Editar Administradora */}
      <Dialog
        open={openDialog}
        onClose={handleClose}
        fullWidth
        maxWidth="xs"
        slotProps={{
          paper: {
            sx: {
              borderRadius: 3,
              backgroundImage: 'none',
              p: 1
            }
          }
        }}
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <AccountBalanceIcon sx={{ color: theme.palette.primary.main }} />
            <Typography variant="h6" sx={{ fontWeight: 700, fontFamily: 'Outfit, sans-serif' }}>
              {editId ? 'Editar Administradora' : 'Nova Administradora'}
            </Typography>
          </Box>
          <IconButton size="small" onClick={handleClose}>
            <CloseIcon sx={{ fontSize: 20 }} />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, pt: '12px !important' }}>
          {errors.geral && <Alert severity="error">{errors.geral}</Alert>}

          {isSuperMaster && (
            <FormControl fullWidth size="small">
              <InputLabel>Empresa Proprietária</InputLabel>
              <Select
                value={empresaIdForm}
                label="Empresa Proprietária"
                onChange={e => setEmpresaIdForm(e.target.value)}
              >
                <MenuItem value=""><em>Global (legado — visível para todos)</em></MenuItem>
                {empresas.map(emp => (
                  <MenuItem key={emp.id} value={emp.id}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <BusinessIcon sx={{ fontSize: 15, color: 'text.secondary' }} />
                      <span>{emp.nome}{emp.empresaMaeId ? ' (Filial)' : ''}</span>
                    </Box>
                  </MenuItem>
                ))}
              </Select>
              <FormHelperText>
                Defina a empresa dona desta administradora ou mantenha como Global.
              </FormHelperText>
            </FormControl>
          )}

          <TextField
            label="Nome da Administradora *"
            value={nome}
            onChange={e => setNome(e.target.value)}
            error={!!errors.nome}
            helperText={errors.nome}
            placeholder="Ex: Porto Seguro, Embracon, Rodobens..."
            fullWidth
            size="small"
            autoFocus
          />

          <FormControlLabel
            control={
              <Switch
                checked={ativo}
                onChange={e => setAtivo(e.target.checked)}
                color="primary"
              />
            }
            label={
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Administradora Ativa
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Disponível para seleção em novas regras e vendas
                </Typography>
              </Box>
            }
          />
        </DialogContent>

        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleClose} sx={{ textTransform: 'none', fontWeight: 600 }}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            onClick={handleSalvar}
            disabled={loading}
            sx={{
              borderRadius: 2,
              fontWeight: 700,
              textTransform: 'none',
              background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
              px: 3
            }}
          >
            {loading ? <CircularProgress size={18} color="inherit" /> : 'Salvar'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dialog de Confirmação de Exclusão */}
      <Dialog
        open={!!confirmDeleteId}
        onClose={() => setConfirmDeleteId(null)}
        maxWidth="xs"
        fullWidth
        slotProps={{
          paper: {
            sx: { borderRadius: 3, p: 1 }
          }
        }}
      >
        <DialogTitle sx={{ fontWeight: 700 }}>Confirmar Exclusão</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Tem certeza que deseja remover esta administradora? As regras e vendas já cadastradas manterão os registros existentes.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmDeleteId(null)} sx={{ textTransform: 'none', fontWeight: 600 }}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => confirmDeleteId && handleExcluir(confirmDeleteId)}
            sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700 }}
          >
            Excluir
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
