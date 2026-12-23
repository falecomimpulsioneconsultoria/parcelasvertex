import React, { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  TextField,
  InputAdornment,
  List,
  ListSubheader,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
  Box,
  Chip,
  Divider,
  IconButton,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import PersonIcon from '@mui/icons-material/Person';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import AddIcon from '@mui/icons-material/Add';
import ViewKanbanIcon from '@mui/icons-material/ViewKanban';

import type { Cliente, CrmOportunidade, LancamentoVenda } from '../../types';
import { formatarMoeda } from '../../utils/formatters';
import {
  NAV_ITEMS,
  getNavGroupLabelForRole,
  getNavLabelForRole,
  isViewAllowed,
  type NavViewId,
  type NavPermissionContext,
} from './navigationConfig';

interface GlobalSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientes: Cliente[];
  vendas: LancamentoVenda[];
  oportunidades?: CrmOportunidade[];
  permissions: NavPermissionContext;
  podeEditarVendas: boolean;
  podeEditarClientes?: boolean;
  onSelectView: (view: NavViewId) => void;
  onAbrirCliente360: (clienteId: string) => void;
  onNovaVenda: () => void;
  onNovoCliente: () => void;
  onNovaOportunidade?: () => void;
  onNovaTarefa?: () => void;
}

export const GlobalSearchDialog: React.FC<GlobalSearchDialogProps> = ({
  open,
  onOpenChange,
  clientes,
  vendas,
  oportunidades = [],
  permissions,
  podeEditarVendas,
  podeEditarClientes,
  onSelectView,
  onAbrirCliente360,
  onNovaVenda,
  onNovoCliente,
  onNovaOportunidade,
  onNovaTarefa,
}) => {
  const [query, setQuery] = useState('');
  const superMasterSemTenant = permissions.role === 'super_master' && !permissions.superMasterComTenant;
  const isVendedor = permissions.role === 'vendedor';

  // Atalho global Ctrl+K / Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const termo = query.trim().toLowerCase();

  const clientesEncontrados = useMemo(() => {
    if (!termo) return clientes.slice(0, 5);
    return clientes
      .filter(
        (c) =>
          c.nome.toLowerCase().includes(termo) ||
          (c.cpfCnpj && c.cpfCnpj.toLowerCase().includes(termo)) ||
          (c.telefone && c.telefone.toLowerCase().includes(termo)) ||
          (c.email && c.email.toLowerCase().includes(termo))
      )
      .slice(0, 6);
  }, [clientes, termo]);

  const contratosEncontrados = useMemo(() => {
    if (!termo) return vendas.slice(0, 4);
    return vendas
      .filter(
        (v) =>
          (v.pac && v.pac.toLowerCase().includes(termo)) ||
          v.cliente.toLowerCase().includes(termo) ||
          (v.vendedorNome && v.vendedorNome.toLowerCase().includes(termo)) ||
          (v.administradoraNome && v.administradoraNome.toLowerCase().includes(termo))
      )
      .slice(0, 6);
  }, [vendas, termo]);

  const oportunidadesEncontradas = useMemo(() => {
    const abertas = oportunidades.filter((o) => o.status === 'aberta');
    if (!termo) return abertas.slice(0, 4);
    return oportunidades
      .filter(
        (o) =>
          o.titulo.toLowerCase().includes(termo) ||
          (o.clienteNome && o.clienteNome.toLowerCase().includes(termo)) ||
          (o.vendedorNome && o.vendedorNome.toLowerCase().includes(termo))
      )
      .slice(0, 5);
  }, [oportunidades, termo]);

  const telasPermitidas = useMemo(() => {
    const base = NAV_ITEMS.filter((item) => isViewAllowed(item.id, permissions));
    if (!termo) return base;
    return base.filter((item) => {
      const label = getNavLabelForRole(item, permissions.role).toLowerCase();
      const groupLabel = getNavGroupLabelForRole(item.group, permissions.role).toLowerCase();
      return label.includes(termo) || groupLabel.includes(termo);
    });
  }, [permissions, termo]);

  const fechar = () => onOpenChange(false);

  const resolverClienteIdPorNome = (nome: string): string | undefined => {
    const encontrado = clientes.find(
      (c) => c.nome.trim().toLowerCase() === nome.trim().toLowerCase()
    );
    return encontrado?.id;
  };

  return (
    <Dialog
      open={open}
      onClose={fechar}
      fullWidth
      maxWidth="sm"
      slotProps={{
        paper: {
          sx: { borderRadius: 3, overflow: 'hidden', mt: { xs: 4, sm: 8 }, verticalAlign: 'top' },
        },
      }}
    >
      <Box sx={{ p: 1.5, borderBottom: 1, borderColor: 'divider' }}>
        <TextField
          autoFocus
          fullWidth
          size="small"
          placeholder={
            superMasterSemTenant
              ? 'Buscar configuração ou tela...'
              : 'Buscar cliente, CPF, PAC, contrato ou tela...'
          }
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" color="action" />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={fechar} aria-label="Fechar busca">
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ),
            },
          }}
        />
      </Box>

      <DialogContent sx={{ p: 0, maxHeight: 440, overflowY: 'auto' }}>
        <List dense disablePadding>
          {/* Clientes */}
          {!superMasterSemTenant && clientesEncontrados.length > 0 && (
            <>
              <ListSubheader sx={{ bgcolor: 'background.paper', fontWeight: 700, fontSize: '0.72rem' }}>
                CLIENTES (FICHA 360°)
              </ListSubheader>
              {clientesEncontrados.map((cliente) => (
                <ListItemButton
                  key={cliente.id}
                  onClick={() => {
                    fechar();
                    onAbrirCliente360(cliente.id);
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 36 }}>
                    <PersonIcon fontSize="small" color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary={cliente.nome}
                    secondary={[cliente.cpfCnpj, cliente.telefone].filter(Boolean).join(' · ') || 'Sem documento/telefone'}
                    slotProps={{ primary: { sx: { fontWeight: 600, fontSize: '0.86rem' } } }}
                  />
                  <Chip label="Abrir 360°" size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} />
                </ListItemButton>
              ))}
              <Divider />
            </>
          )}

          {/* Contratos / PACs */}
          {!superMasterSemTenant && contratosEncontrados.length > 0 && (
            <>
              <ListSubheader sx={{ bgcolor: 'background.paper', fontWeight: 700, fontSize: '0.72rem' }}>
                CONTRATOS / PACs
              </ListSubheader>
              {contratosEncontrados.map((venda) => {
                const cliId = venda.clienteId || resolverClienteIdPorNome(venda.cliente);
                return (
                  <ListItemButton
                    key={venda.id}
                    onClick={() => {
                      fechar();
                      if (cliId) {
                        onAbrirCliente360(cliId);
                      } else {
                        onSelectView('vendas');
                      }
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 36 }}>
                      <ReceiptLongIcon fontSize="small" color="action" />
                    </ListItemIcon>
                    <ListItemText
                      primary={`${venda.cliente}${venda.pac ? ` · PAC ${venda.pac}` : ''}`}
                      secondary={`${venda.segmento} · ${formatarMoeda(venda.valorVenda)}${venda.vendedorNome ? ` · ${venda.vendedorNome}` : ''}`}
                      slotProps={{ primary: { sx: { fontWeight: 600, fontSize: '0.86rem' } } }}
                    />
                  </ListItemButton>
                );
              })}
              <Divider />
            </>
          )}

          {/* Oportunidades (Pipeline) */}
          {!superMasterSemTenant && oportunidadesEncontradas.length > 0 && (
            <>
              <ListSubheader sx={{ bgcolor: 'background.paper', fontWeight: 700, fontSize: '0.72rem' }}>
                OPORTUNIDADES (PIPELINE CRM)
              </ListSubheader>
              {oportunidadesEncontradas.map((op) => (
                <ListItemButton
                  key={op.id}
                  onClick={() => {
                    fechar();
                    onAbrirCliente360(op.clienteId);
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 36 }}>
                    <ViewKanbanIcon fontSize="small" color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary={op.titulo}
                    secondary={`${op.clienteNome || 'Cliente'} · ${op.segmento} · ${formatarMoeda(op.valorCreditoEstimado)}`}
                    slotProps={{ primary: { sx: { fontWeight: 600, fontSize: '0.86rem' } } }}
                  />
                </ListItemButton>
              ))}
              <Divider />
            </>
          )}

          {/* Ações Rápidas & Navegação */}
          <ListSubheader sx={{ bgcolor: 'background.paper', fontWeight: 700, fontSize: '0.72rem' }}>
            {podeEditarVendas || podeEditarClientes ? 'AÇÕES RÁPIDAS & NAVEGAÇÃO' : 'NAVEGAÇÃO'}
          </ListSubheader>
          {!isVendedor && onNovaTarefa && (
            <ListItemButton
              onClick={() => {
                fechar();
                onNovaTarefa();
              }}
            >
              <ListItemIcon sx={{ minWidth: 36 }}>
                <AddIcon fontSize="small" color="primary" />
              </ListItemIcon>
              <ListItemText
                primary="Nova Tarefa / Follow-up (Meu Dia)"
                slotProps={{ primary: { sx: { fontWeight: 600, fontSize: '0.86rem' } } }}
              />
            </ListItemButton>
          )}
          {!isVendedor && onNovaOportunidade && (
            <ListItemButton
              onClick={() => {
                fechar();
                onNovaOportunidade();
              }}
            >
              <ListItemIcon sx={{ minWidth: 36 }}>
                <AddIcon fontSize="small" color="primary" />
              </ListItemIcon>
              <ListItemText
                primary="Nova Oportunidade (Pipeline)"
                slotProps={{ primary: { sx: { fontWeight: 600, fontSize: '0.86rem' } } }}
              />
            </ListItemButton>
          )}
          {podeEditarVendas && (
            <ListItemButton
              onClick={() => {
                fechar();
                onNovaVenda();
              }}
            >
              <ListItemIcon sx={{ minWidth: 36 }}>
                <AddIcon fontSize="small" color="primary" />
              </ListItemIcon>
              <ListItemText
                primary="Lançar Nova Venda"
                slotProps={{ primary: { sx: { fontWeight: 600, fontSize: '0.86rem' } } }}
              />
            </ListItemButton>
          )}
          {Boolean(podeEditarClientes) && (
            <ListItemButton
              onClick={() => {
                fechar();
                onNovoCliente();
              }}
            >
              <ListItemIcon sx={{ minWidth: 36 }}>
                <AddIcon fontSize="small" color="primary" />
              </ListItemIcon>
              <ListItemText
                primary="Cadastrar Novo Cliente"
                slotProps={{ primary: { sx: { fontWeight: 600, fontSize: '0.86rem' } } }}
              />
            </ListItemButton>
          )}

          {telasPermitidas.map((tela) => (
            <ListItemButton
              key={tela.id}
              onClick={() => {
                fechar();
                onSelectView(tela.id);
              }}
            >
              <ListItemIcon sx={{ minWidth: 36 }}>
                <ArrowForwardIcon fontSize="small" color="action" />
              </ListItemIcon>
              <ListItemText
                primary={getNavLabelForRole(tela, permissions.role)}
                secondary={getNavGroupLabelForRole(tela.group, permissions.role)}
                slotProps={{ primary: { sx: { fontWeight: 500, fontSize: '0.85rem' } } }}
              />
            </ListItemButton>
          ))}

          {(superMasterSemTenant
            ? telasPermitidas.length === 0
            : clientesEncontrados.length === 0 &&
              contratosEncontrados.length === 0 &&
              oportunidadesEncontradas.length === 0 &&
              telasPermitidas.length === 0) && (
              <Box sx={{ py: 4, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  Nenhum resultado encontrado para "{query}".
                </Typography>
              </Box>
            )}
        </List>
      </DialogContent>
    </Dialog>
  );
};
