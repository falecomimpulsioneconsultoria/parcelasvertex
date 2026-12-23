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
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Checkbox,
  FormControlLabel,
  Grid,
  Chip,
  useTheme,
  alpha,
  Alert
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import CloseIcon from '@mui/icons-material/Close';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import BusinessIcon from '@mui/icons-material/Business';
import BadgeIcon from '@mui/icons-material/Badge';
import SearchIcon from '@mui/icons-material/Search';
import PersonIcon from '@mui/icons-material/Person';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import {
  Switch,
  InputAdornment
} from '@mui/material';
import { type Usuario, type UserRole, type UserPermissions, type Empresa, type Vendedor } from '../types';
import { obterUsuariosSupabase, salvarUsuarioSupabase, excluirUsuarioSupabase, obterEmpresasSupabase, salvarVendedorSupabase } from '../utils/supabase';

interface UsuariosCadastroProps {
  usuarioLogado?: Usuario | null;
  vendedores?: Vendedor[];
  onSalvarVendedor?: (vendedor: Vendedor) => void;
  podeVerFinanceiro?: boolean;
  podeGerenciarComissaoVendedor?: boolean;
  empresaAtivaId?: string;
}

export const UsuariosCadastro: React.FC<UsuariosCadastroProps> = ({
  usuarioLogado,
  vendedores = [],
  onSalvarVendedor,
  podeVerFinanceiro = true,
  podeGerenciarComissaoVendedor,
  empresaAtivaId,
}) => {
  const exibirComissaoVendedor = Boolean(podeGerenciarComissaoVendedor ?? podeVerFinanceiro);
  const theme = useTheme();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [openDialog, setOpenDialog] = useState(false);
  const [loading, setLoading] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  
  // Estados do formulário
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [role, setRole] = useState<UserRole>('visualizador');
  const [permissoes, setPermissoes] = useState<UserPermissions>({
    visualizar: true,
    editarVendas: false,
    cadastrarVendedores: false,
    cadastrarRegras: false,
    visualizarDashboardVendedores: false,
    editarParcelas: false
  });
  
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dbError, setDbError] = useState<string | null>(null);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [empresaId, setEmpresaId] = useState<string>('');
  const [vendedorIdForm, setVendedorIdForm] = useState<string>('');
  const [cadastrarVendedor, setCadastrarVendedor] = useState<boolean>(true);
  const [percentualComissao, setPercentualComissao] = useState<number | ''>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [empresasExpandidas, setEmpresasExpandidas] = useState<Record<string, boolean>>({});

  const toggleEmpresa = (empresa: string) => {
    setEmpresasExpandidas(prev => ({
      ...prev,
      [empresa]: prev[empresa] === false ? true : false
    }));
  };

  const isSuperMaster = usuarioLogado?.role === 'super_master';
  const isMasterEmpresa = usuarioLogado?.role === 'master';
  const isEditorEmpresa = usuarioLogado?.role === 'editor';
  const podeCriarQualquerPerfilNaEmpresa = isSuperMaster || isMasterEmpresa;

  const empresaUsuarioLogado = useMemo(
    () => empresas.find((e) => e.id === (usuarioLogado?.empresaId || 'emp_vertex')),
    [empresas, usuarioLogado?.empresaId]
  );

  const empresasPermitidasMaster = useMemo(() => {
    if (isSuperMaster) return empresas;
    const minhaEmpresaId = usuarioLogado?.empresaId || 'emp_vertex';
    const ehMatriz = isMasterEmpresa && empresaUsuarioLogado && !empresaUsuarioLogado.empresaMaeId;
    if (ehMatriz) {
      return empresas.filter(
        (e) => e.id === minhaEmpresaId || e.empresaMaeId === minhaEmpresaId
      );
    }
    return empresas.filter((e) => e.id === minhaEmpresaId);
  }, [isSuperMaster, isMasterEmpresa, empresas, empresaUsuarioLogado, usuarioLogado?.empresaId]);

  const idsEmpresasPermitidas = useMemo(
    () => new Set(empresasPermitidasMaster.map((e) => e.id)),
    [empresasPermitidasMaster]
  );

  const empresaFormEfetiva = useMemo(() => {
    if (isSuperMaster) return empresaId;
    if (empresaId && idsEmpresasPermitidas.has(empresaId)) return empresaId;
    return usuarioLogado?.empresaId || 'emp_vertex';
  }, [isSuperMaster, empresaId, idsEmpresasPermitidas, usuarioLogado?.empresaId]);

  const vendedoresDaEmpresaSelecionada = useMemo(() => {
    if (!empresaFormEfetiva) return vendedores;
    return vendedores.filter((v) => (v.empresaId || 'emp_vertex') === empresaFormEfetiva);
  }, [vendedores, empresaFormEfetiva]);

  const usuariosExibidos = useMemo(() => {
    let list = isSuperMaster
      ? usuarios
      : usuarios.filter(
          (u) =>
            u.role !== 'super_master' &&
            idsEmpresasPermitidas.has(u.empresaId || 'emp_vertex')
        );
    if (searchTerm) {
      const lowerTerm = searchTerm.toLowerCase();
      list = list.filter(u => u.nome.toLowerCase().includes(lowerTerm) || u.email.toLowerCase().includes(lowerTerm));
    }
    return list;
  }, [usuarios, isSuperMaster, idsEmpresasPermitidas, searchTerm]);

  // Carrega os usuários na inicialização
  const carregarUsuarios = async () => {
    setLoading(true);
    setDbError(null);
    try {
      const [data, emps] = await Promise.all([obterUsuariosSupabase(), obterEmpresasSupabase()]);
      setUsuarios(data);
      setEmpresas(emps);
    } catch (err) {
      console.error('Erro ao obter usuários:', err);
      setDbError('Não foi possível carregar os usuários do Supabase. Certifique-se de ter criado a tabela "usuarios".');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarUsuarios();
  }, []);

  const podeGerenciarUsuario = (alvo: Usuario): boolean => {
    if (isSuperMaster) return true;
    const empAlvo = alvo.empresaId || 'emp_vertex';
    if (!idsEmpresasPermitidas.has(empAlvo)) return false;
    if (isMasterEmpresa) return alvo.role !== 'super_master';
    if (isEditorEmpresa) return alvo.role === 'vendedor' || alvo.role === 'visualizador';
    return false;
  };

  const handleOpenDialog = (user?: Usuario, rolePreset?: UserRole) => {
    if (user) {
      if (!podeGerenciarUsuario(user)) {
        setDbError('Você não tem permissão para editar este usuário.');
        return;
      }
      setEditId(user.id);
      setNome(user.nome);
      setEmail(user.email);
      setSenha(''); // Mantém em branco a menos que queira redefinir a senha
      setRole(user.role);
      setEmpresaId(
        user.empresaId || (!isSuperMaster ? (usuarioLogado?.empresaId || 'emp_vertex') : '')
      );
      setVendedorIdForm(user.role === 'vendedor' ? (user.vendedorId || '') : '');
      const vend = vendedores.find(
        (v) =>
          (v.empresaId || 'emp_vertex') === (user.empresaId || 'emp_vertex') &&
          ((user.vendedorId && v.id === user.vendedorId) || v.email.toLowerCase() === user.email.toLowerCase())
      );
      setCadastrarVendedor(user.role === 'vendedor');
      setPercentualComissao(user.role === 'vendedor' ? (vend?.percentualComissao ?? '') : '');
      setPermissoes(user.permissoes || {
        visualizar: true,
        editarVendas: user.role === 'editor' || user.role === 'master',
        cadastrarVendedores: false,
        cadastrarRegras: false,
        visualizarDashboardVendedores: false
      });
    } else {
      setEditId(null);
      setNome('');
      setEmail('');
      setSenha('');
      setEmpresaId(
        isSuperMaster
          ? (empresaAtivaId || '')
          : (empresaAtivaId && idsEmpresasPermitidas.has(empresaAtivaId)
              ? empresaAtivaId
              : (usuarioLogado?.empresaId || 'emp_vertex'))
      );
      setVendedorIdForm('');
      setPercentualComissao('');
      handleRoleChange(rolePreset || (podeCriarQualquerPerfilNaEmpresa ? 'visualizador' : 'vendedor'));
    }
    setErrors({});
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
  };

  // Ajusta automaticamente as permissões padrão ao alterar a role no formulário
  const handleRoleChange = (selectedRole: UserRole) => {
    if (!isSuperMaster && selectedRole === 'super_master') return;
    if (!podeCriarQualquerPerfilNaEmpresa && selectedRole !== 'vendedor' && selectedRole !== 'visualizador') return;
    setRole(selectedRole);
    setCadastrarVendedor(selectedRole === 'vendedor');
    if (selectedRole !== 'vendedor') {
      setVendedorIdForm('');
      setPercentualComissao('');
    }
    if (selectedRole === 'master') {
      setPermissoes({
        visualizar: true,
        editarVendas: true,
        cadastrarVendedores: true,
        cadastrarRegras: true,
        receberParcelas: true,
        visualizarDashboardVendedores: true,
        editarParcelas: true
      });
    } else if (selectedRole === 'editor') {
      setPermissoes({
        visualizar: true,
        editarVendas: true,
        cadastrarVendedores: true,
        cadastrarRegras: false,
        receberParcelas: false,
        visualizarDashboardVendedores: true,
        editarParcelas: false
      });
    } else if (selectedRole === 'representante') {
      setPermissoes({
        visualizar: true,
        editarVendas: false,
        cadastrarVendedores: false,
        cadastrarRegras: false,
        receberParcelas: false,
        visualizarDashboardVendedores: true,
        editarParcelas: false
      });
    } else if (selectedRole === 'financeiro' || selectedRole === 'financeiro_master') {
      setPermissoes({
        visualizar: true,
        editarVendas: false,
        cadastrarVendedores: false,
        cadastrarRegras: false,
        receberParcelas: true,
        visualizarDashboardVendedores: false,
        editarParcelas: true
      });
    } else if (selectedRole === 'vendedor') {
      setPermissoes({
        visualizar: true,
        editarVendas: false,
        cadastrarVendedores: false,
        cadastrarRegras: false,
        receberParcelas: false,
        visualizarDashboardVendedores: false,
        editarParcelas: false
      });
      // Vínculo com vendedor é obrigatório e exclusivo para este perfil
      setCadastrarVendedor(true);
    } else {
      setPermissoes({
        visualizar: true,
        editarVendas: false,
        cadastrarVendedores: false,
        cadastrarRegras: false,
        receberParcelas: false,
        visualizarDashboardVendedores: false,
        editarParcelas: false
      });
    }
  };

  const handleCheckboxChange = (campo: keyof UserPermissions, checked: boolean) => {
    setPermissoes((prev) => ({
      ...prev,
      [campo]: checked
    }));
  };

  const handleSalvar = async () => {
    const tempErrors: Record<string, string> = {};
    if (!nome.trim()) tempErrors.nome = 'Nome completo é obrigatório.';
    if (!email.trim() || !email.includes('@')) tempErrors.email = 'E-mail corporativo válido é obrigatório.';
    
    // Se for inserção ou se preencheu senha na edição, valida comprimento
    if (!editId) {
      if (!senha.trim() || senha.length < 6) {
        tempErrors.senha = 'Senha com no mínimo 6 caracteres é obrigatória.';
      }
    } else {
      if (senha.trim() !== '' && senha.length < 6) {
        tempErrors.senha = 'A nova senha deve ter no mínimo 6 caracteres.';
      }
    }

    // Perfil Vendedor obrigatoriamente deve ter vínculo com um vendedor e empresa definida
    if (role === 'vendedor' && !cadastrarVendedor) {
      tempErrors.vendedor = 'O perfil Vendedor deve estar habilitado como vendedor da consultoria.';
    }

    if (role === 'vendedor' && isSuperMaster && !empresaId) {
      tempErrors.empresaId = 'Selecione uma empresa para vincular o vendedor.';
    }

    // Valida faixa do percentual de comissão (0 a 100)
    if (role === 'vendedor' && percentualComissao !== '') {
      const pctNum = Number(percentualComissao);
      if (Number.isNaN(pctNum) || pctNum < 0 || pctNum > 100) {
        tempErrors.percentualComissao = 'O percentual de comissão deve estar entre 0% e 100%.';
      }
    }

    setErrors(tempErrors);
    if (Object.keys(tempErrors).length > 0) return;

    if (editId) {
      const usuarioAlvo = usuarios.find((u) => u.id === editId);
      if (!usuarioAlvo || !podeGerenciarUsuario(usuarioAlvo)) {
        setDbError('Você não tem permissão para editar este usuário.');
        return;
      }
    }

    if (!isSuperMaster && role === 'super_master') {
      setDbError('Apenas Super Master pode atribuir o perfil super_master.');
      return;
    }

    if (!podeCriarQualquerPerfilNaEmpresa && role !== 'vendedor' && role !== 'visualizador') {
      setDbError('Você só tem permissão para cadastrar perfis Vendedor ou Visualizador.');
      return;
    }

    // Se for edição e a senha estiver em branco, mantém a senha atual do objeto carregado
    const senhaFinal = senha.trim() || (editId ? usuarios.find(u => u.id === editId)?.senha || '' : '');
    const fallbackEmpresaId = usuarioLogado?.empresaId || 'emp_vertex';
    const empresaIdFinal = isSuperMaster
      ? (empresaId || undefined)
      : (empresaId && idsEmpresasPermitidas.has(empresaId) ? empresaId : fallbackEmpresaId);

    let vendedorIdFinal = role === 'vendedor' ? vendedorIdForm : undefined;

    if (role === 'vendedor') {
      const vendExistente = vendedoresDaEmpresaSelecionada.find(
        (v) =>
          (vendedorIdForm && v.id === vendedorIdForm) ||
          v.email.toLowerCase() === email.trim().toLowerCase()
      );
      const vendId = vendExistente?.id || `vend_${Date.now()}`;
      vendedorIdFinal = vendId;

      const vendedorSalvar: Vendedor = {
        id: vendId,
        nome: nome.trim(),
        email: email.trim().toLowerCase(),
        ativo: true,
        percentualComissao: percentualComissao === '' ? 0 : Number(percentualComissao),
        empresaId: empresaIdFinal
      };

      try {
        if (onSalvarVendedor) {
          await onSalvarVendedor(vendedorSalvar);
        } else {
          await salvarVendedorSupabase(vendedorSalvar);
        }
      } catch (e) {
        console.warn('Aviso ao salvar vendedor unificado:', e);
      }
    }

    const usuarioSalvar: Usuario = {
      id: editId || `u_${Date.now()}`,
      nome: nome.trim(),
      email: email.trim().toLowerCase(),
      senha: senhaFinal,
      role,
      permissoes,
      empresaId: empresaIdFinal,
      vendedorId: role === 'vendedor' ? vendedorIdFinal : undefined
    };

    setLoading(true);
    try {
      await salvarUsuarioSupabase(usuarioSalvar);
      await carregarUsuarios();
      setOpenDialog(false);
    } catch (err: any) {
      console.error('Erro ao salvar usuário:', err);
      if (err?.code === '23505') {
        setDbError('Este e-mail já está em uso por outro usuário.');
      } else {
        setDbError('Erro ao gravar usuário no Supabase. Tente novamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleExcluir = async (id: string) => {
    const usuarioAlvo = usuarios.find((u) => u.id === id);
    if (id === 'u_master' || id === 'u_superadmin' || usuarioAlvo?.role === 'super_master') {
      alert('Não é possível excluir contas raiz Master ou Super Master.');
      return;
    }

    if (!usuarioAlvo || !podeGerenciarUsuario(usuarioAlvo)) {
      setDbError('Você não tem permissão para excluir este usuário.');
      return;
    }
    
    if (!window.confirm('Tem certeza que deseja remover este usuário do sistema?')) return;

    setLoading(true);
    try {
      await excluirUsuarioSupabase(id);
      await carregarUsuarios();
    } catch (err) {
      console.error('Erro ao excluir usuário:', err);
      setDbError('Erro ao excluir usuário do Supabase.');
    } finally {
      setLoading(false);
    }
  };

  const usuariosAgrupados = useMemo(() => {
    return usuariosExibidos.reduce((acc, user) => {
      const empNome = empresas.find(e => e.id === user.empresaId)?.nome || (user.empresaId ? user.empresaId : 'Global');
      const roleName = user.role === 'super_master' ? 'Super Master' :
                       user.role === 'master' ? 'Master' :
                       user.role === 'editor' ? 'ADM / Operacional' :
                       user.role === 'representante' ? 'Representante (Leitura Fin.)' :
                       user.role === 'financeiro' ? 'Financeiro' :
                       user.role === 'financeiro_master' ? 'Financeiro Master' :
                       user.role === 'vendedor' ? 'Vendedor' : 'Visualizador';
                       
      if (!acc[empNome]) acc[empNome] = {};
      if (!acc[empNome][roleName]) acc[empNome][roleName] = [];
      acc[empNome][roleName].push(user);
      return acc;
    }, {} as Record<string, Record<string, typeof usuariosExibidos[0][]>>);
  }, [usuariosExibidos, empresas]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h6" sx={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700 }}>
            Equipe & Acessos
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
            Cadastre usuários e vendedores vinculados à sua empresa e gerencie permissões no sistema.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
          {(!isSuperMaster || Boolean(empresaAtivaId)) && (
            <Button
              variant="outlined"
              color="secondary"
              startIcon={<PersonAddIcon />}
              onClick={() => handleOpenDialog(undefined, 'vendedor')}
              sx={{
                borderRadius: 2,
                textTransform: 'none',
                fontWeight: 600
              }}
            >
              Novo Vendedor
            </Button>
          )}
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => handleOpenDialog()}
            sx={{
              borderRadius: 2,
              textTransform: 'none',
              fontWeight: 600
            }}
          >
            Novo Usuário
          </Button>
        </Box>
      </Box>

      {/* Mini-KPIs da Equipe */}
      <Grid container spacing={1.5}>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
              USUÁRIOS VISÍVEIS
            </Typography>
            <Typography variant="h6" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.25 }}>
              {usuariosExibidos.length}
            </Typography>
          </Paper>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
              VENDEDORES
            </Typography>
            <Typography variant="h6" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: 'warning.main', mt: 0.25 }}>
              {usuariosExibidos.filter((u) => u.role === 'vendedor').length}
            </Typography>
          </Paper>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
              GESTORES / MASTER
            </Typography>
            <Typography variant="h6" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: 'primary.main', mt: 0.25 }}>
              {usuariosExibidos.filter((u) => u.role === 'master' || u.role === 'super_master').length}
            </Typography>
          </Paper>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
              EMPRESAS
            </Typography>
            <Typography variant="h6" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.25 }}>
              {Object.keys(usuariosAgrupados).length}
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      <Box>
        <TextField
          fullWidth
          size="small"
          variant="outlined"
          placeholder="Buscar colaborador por nome ou e-mail..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" color="action" />
                </InputAdornment>
              ),
            }
          }}
        />
      </Box>

      {dbError && (
        <Alert severity="error" sx={{ borderRadius: 2.5 }}>
          {dbError}
        </Alert>
      )}

      <TableContainer
        component={Paper}
        variant="outlined"
        sx={{
          borderRadius: 2.5,
          bgcolor: 'background.paper',
          overflow: 'hidden'
        }}
      >
        <Table size="small">
          <TableHead sx={{ bgcolor: alpha(theme.palette.text.primary, 0.03) }}>
            <TableRow>
              <TableCell sx={{ fontWeight: 700, color: 'text.secondary', py: 1.5 }}>
                Nome Completo
              </TableCell>
              <TableCell sx={{ fontWeight: 700, color: 'text.secondary', py: 1.5 }}>
                E-mail
              </TableCell>
              <TableCell sx={{ fontWeight: 700, color: 'text.secondary', py: 1.5 }}>
                Empresa
              </TableCell>
              <TableCell sx={{ fontWeight: 700, color: 'text.secondary', py: 1.5 }}>
                Perfil / Função
              </TableCell>
              {exibirComissaoVendedor && (
                <TableCell align="right" sx={{ fontWeight: 700, color: 'text.secondary', py: 1.5 }}>
                  Comissão Vendedor (%)
                </TableCell>
              )}
              <TableCell align="center" sx={{ fontWeight: 700, color: 'text.secondary', py: 1.5, width: 110 }}>
                Ações
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {usuariosExibidos.length === 0 ? (
              <TableRow>
                <TableCell colSpan={exibirComissaoVendedor ? 6 : 5} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                  Nenhum usuário cadastrado.
                </TableCell>
              </TableRow>
            ) : (
              Object.keys(usuariosAgrupados).sort().map(empresa => {
                const isExpanded = empresasExpandidas[empresa] !== false;
                return (
                  <React.Fragment key={empresa}>
                    <TableRow 
                      onClick={() => toggleEmpresa(empresa)}
                      sx={{ 
                        bgcolor: alpha(theme.palette.text.primary, 0.04),
                        cursor: 'pointer',
                        '&:hover': { bgcolor: alpha(theme.palette.text.primary, 0.07) }
                      }}
                    >
                      <TableCell colSpan={exibirComissaoVendedor ? 6 : 5} sx={{ fontWeight: 700, py: 1.25, fontSize: '0.9rem' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <BusinessIcon fontSize="small" color="primary" />
                            <span>{empresa}</span>
                          </Box>
                          <IconButton size="small" onClick={(e) => { e.stopPropagation(); toggleEmpresa(empresa); }}>
                            {isExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                          </IconButton>
                        </Box>
                      </TableCell>
                    </TableRow>
                    {isExpanded && Object.keys(usuariosAgrupados[empresa]).sort().map(role => (
                    <React.Fragment key={`${empresa}-${role}`}>
                      <TableRow sx={{ bgcolor: alpha(theme.palette.text.primary, 0.015) }}>
                        <TableCell colSpan={exibirComissaoVendedor ? 6 : 5} sx={{ fontWeight: 600, py: 0.85, pl: 4, color: 'text.secondary', fontSize: '0.8rem' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                            <BadgeIcon sx={{ fontSize: 15 }} />
                            <span>Perfil: {role}</span>
                          </Box>
                        </TableCell>
                      </TableRow>
                      {usuariosAgrupados[empresa][role].sort((a,b) => a.nome.localeCompare(b.nome)).map(user => {
                        const vend = user.role === 'vendedor'
                          ? vendedores.find(
                              (v) =>
                                (v.empresaId || 'emp_vertex') === (user.empresaId || 'emp_vertex') &&
                                ((user.vendedorId && v.id === user.vendedorId) || v.email.toLowerCase() === user.email.toLowerCase())
                            )
                          : undefined;
                        const permitidoGerenciar = podeGerenciarUsuario(user);
                        const protegidoExclusao = user.id === 'u_master' || user.id === 'u_superadmin' || user.role === 'super_master';
                        return (
                          <TableRow key={user.id} sx={{ '&:hover': { bgcolor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' } }}>
                            <TableCell sx={{ fontWeight: 600, pl: 6 }}>{user.nome}</TableCell>
                            <TableCell>{user.email}</TableCell>
                            <TableCell>
                              <Chip
                                label={empresa}
                                size="small"
                                variant="outlined"
                                sx={{ fontSize: '0.7rem', borderRadius: 1.5 }}
                              />
                            </TableCell>
                            <TableCell>
                              <Chip
                                label={role}
                                color={
                                  user.role === 'super_master' ? 'error' :
                                  user.role === 'master' ? 'primary' :
                                  user.role === 'editor' ? 'info' :
                                  user.role === 'representante' ? 'primary' :
                                  user.role === 'vendedor' ? 'warning' :
                                  (user.role === 'financeiro' || user.role === 'financeiro_master') ? 'success' : 'default'
                                }
                                size="small"
                                sx={{ fontWeight: 600, fontSize: '0.75rem' }}
                              />
                            </TableCell>
                            {exibirComissaoVendedor && (
                              <TableCell align="right" sx={{ fontWeight: 650, color: theme.palette.success.main }}>
                                {vend ? `${Number(vend.percentualComissao || 0).toFixed(2).replace('.', ',')}%` : '-'}
                              </TableCell>
                            )}
                            <TableCell align="center">
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => handleOpenDialog(user)}
                                disabled={!permitidoGerenciar}
                                sx={{ mr: 1, '&:hover': { bgcolor: 'rgba(99, 102, 241, 0.15)' } }}
                              >
                                <EditIcon sx={{ fontSize: 18 }} />
                              </IconButton>
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => handleExcluir(user.id)}
                                disabled={protegidoExclusao || !permitidoGerenciar}
                                sx={{ '&:hover': { bgcolor: 'rgba(239, 68, 68, 0.15)' } }}
                              >
                                <DeleteIcon sx={{ fontSize: 18 }} />
                              </IconButton>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </React.Fragment>
              );
            })
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Dialog para Cadastrar Novo Usuário */}
      <Dialog
        open={openDialog}
        onClose={handleCloseDialog}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              borderRadius: 3,
              backgroundImage: 'none'
            }
          }
        }}
      >
        <DialogTitle sx={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {editId ? 'Editar Usuário / Acessos' : 'Adicionar Novo Usuário'}
          <IconButton onClick={handleCloseDialog} size="small">
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2.5} sx={{ mt: 0.5 }}>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                label="Nome Completo"
                placeholder="Ex: Carlos Oliveira"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                error={!!errors.nome}
                helperText={errors.nome}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="E-mail corporativo"
                placeholder="Ex: carlos@apex.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={!!errors.email}
                helperText={errors.email}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label={editId ? "Nova Senha (opcional)" : "Senha Inicial"}
                type="password"
                placeholder={editId ? "Deixe em branco para manter" : "Mínimo 6 caracteres"}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                error={!!errors.senha}
                helperText={errors.senha}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <FormControl fullWidth error={!!errors.empresaId}>
                <InputLabel id="empresa-select-label">Empresa</InputLabel>
                <Select
                  labelId="empresa-select-label"
                  value={empresaId}
                  label="Empresa"
                  disabled={!isSuperMaster && empresasPermitidasMaster.length <= 1}
                  onChange={(e) => {
                    setEmpresaId(e.target.value);
                    setVendedorIdForm('');
                    if (errors.empresaId) {
                      setErrors((prev) => ({ ...prev, empresaId: '' }));
                    }
                  }}
                >
                  {isSuperMaster && <MenuItem value=""><em>Nenhuma (acesso global — somente Super Master)</em></MenuItem>}
                  {empresasPermitidasMaster.map(emp => (
                    <MenuItem key={emp.id} value={emp.id}>{emp.nome}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              {errors.empresaId && (
                <Typography variant="caption" sx={{ color: 'error.main', display: 'block', pl: 1, mt: 0.5 }}>
                  {errors.empresaId}
                </Typography>
              )}
              {!isSuperMaster && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mt: 0.75, pl: 0.5, color: 'text.secondary' }}>
                  <LockOutlinedIcon sx={{ fontSize: 14 }} />
                  <Typography variant="caption">
                    {empresasPermitidasMaster.length > 1
                      ? 'Como Administrador Master da matriz, você pode vincular usuários à sua matriz ou às empresas filhas.'
                      : 'Como Administrador Master da empresa, os usuários cadastrados ficarão vinculados à sua própria empresa.'}
                  </Typography>
                </Box>
              )}
            </Grid>
            <Grid size={{ xs: 12 }}>
              <FormControl fullWidth>
                <InputLabel id="role-select-label">Perfil / Função</InputLabel>
                <Select
                  labelId="role-select-label"
                  value={role}
                  label="Perfil / Função"
                  onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                >
                  <MenuItem value="visualizador">Visualizador (Consulta somente leitura)</MenuItem>
                  {podeCriarQualquerPerfilNaEmpresa && (
                    <MenuItem value="editor">ADM / Operacional (Lançamento e edição de clientes, vendas e gestão operacional)</MenuItem>
                  )}
                  {podeCriarQualquerPerfilNaEmpresa && (
                    <MenuItem value="representante">Representante (Leitura Financeira somente consulta)</MenuItem>
                  )}
                  {podeCriarQualquerPerfilNaEmpresa && (
                    <MenuItem value="financeiro">Financeiro (Recebimentos, comissões e conciliação)</MenuItem>
                  )}
                  {(isSuperMaster || (isMasterEmpresa && !empresaUsuarioLogado?.empresaMaeId)) && (
                    <MenuItem value="financeiro_master">Financeiro Master (Matriz + Filhas)</MenuItem>
                  )}
                  <MenuItem value="vendedor">Vendedor (Consulta somente leitura da própria carteira e comissões)</MenuItem>
                  {podeCriarQualquerPerfilNaEmpresa && (
                    <MenuItem value="master">Master (Controle administrativo completo do tenant)</MenuItem>
                  )}
                </Select>
              </FormControl>
            </Grid>

            {/* Card informativo para perfil Vendedor */}
            {role === 'vendedor' && (
              <Grid size={{ xs: 12 }}>
                <Box sx={{
                  p: 1.5,
                  borderRadius: 2,
                  bgcolor: 'rgba(245, 158, 11, 0.08)',
                  border: '1px solid rgba(245, 158, 11, 0.25)',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 1
                }}>
                  <PersonIcon fontSize="small" color="warning" sx={{ mt: 0.15 }} />
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#f59e0b', mb: 0.3 }}>
                      Perfil Vendedor — Acesso Restrito
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary', lineHeight: 1.5 }}>
                      Este usuário terá acesso <strong>somente consulta à própria carteira</strong> (Clientes, Vendas, Comissões e Pós-Venda atribuídos a ele nesta empresa). Não lança nem edita clientes, vendas, tarefas ou oportunidades, e não vê dados de outros vendedores, financeiro ou configurações.
                    </Typography>
                  </Box>
                </Box>
              </Grid>
            )}

            {role === 'vendedor' && vendedoresDaEmpresaSelecionada.length > 0 && (
              <Grid size={{ xs: 12 }}>
                <FormControl fullWidth>
                  <InputLabel id="vendedor-select-label">Vincular a Vendedor Existente (opcional)</InputLabel>
                  <Select
                    labelId="vendedor-select-label"
                    value={vendedorIdForm}
                    label="Vincular a Vendedor Existente (opcional)"
                    onChange={(e) => {
                      const novoId = e.target.value;
                      setVendedorIdForm(novoId);
                      const vendSel = vendedoresDaEmpresaSelecionada.find((v) => v.id === novoId);
                      if (vendSel) {
                        setPercentualComissao(vendSel.percentualComissao ?? '');
                      }
                    }}
                  >
                    <MenuItem value=""><em>Criar novo cadastro automático de Vendedor</em></MenuItem>
                    {vendedoresDaEmpresaSelecionada.map(v => (
                      <MenuItem key={v.id} value={v.id}>{v.nome} ({v.email})</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
            )}

            {role === 'vendedor' && (
              <Grid size={{ xs: 12 }}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={cadastrarVendedor}
                      color="secondary"
                      disabled
                    />
                  }
                  label="Vínculo obrigatório como Vendedor da consultoria (exclusivo para perfil Vendas)"
                />
                {errors.vendedor && (
                  <Typography variant="caption" sx={{ color: 'error.main', display: 'block', pl: 1, mt: 0.5 }}>
                    {errors.vendedor}
                  </Typography>
                )}
              </Grid>
            )}

            {role === 'vendedor' && exibirComissaoVendedor && (
              <Grid size={{ xs: 12 }}>
                <TextField
                  fullWidth
                  label="Comissão Padrão do Vendedor (%)"
                  type="number"
                  placeholder="Ex: 1.5"
                  value={percentualComissao}
                  onChange={(e) => {
                    const val = e.target.value === '' ? '' : parseFloat(e.target.value);
                    setPercentualComissao(val);
                  }}
                  error={!!errors.percentualComissao}
                  helperText={errors.percentualComissao}
                  slotProps={{
                    input: {
                      endAdornment: <InputAdornment position="end">%</InputAdornment>
                    },
                    htmlInput: {
                      step: '0.1',
                      min: '0',
                      max: '100'
                    }
                  }}
                />
              </Grid>
            )}
            
            {/* Bloco de permissões finas */}
            <Grid size={{ xs: 12 }}>
              <Typography variant="body2" sx={{ fontWeight: 700, mb: 1, color: '#94a3b8' }}>
                Configuração Fina de Permissões:
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, pl: 1 }}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={permissoes.visualizar}
                      disabled
                    />
                  }
                  label="Permitir visualizar Dashboard e Timeline (Padrão)"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={!!permissoes.visualizarDashboardVendedores}
                      onChange={(e) => handleCheckboxChange('visualizarDashboardVendedores', e.target.checked)}
                      disabled={role === 'master'}
                    />
                  }
                  label="Permitir visualizar Dashboard de Vendedores e Rankings"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={permissoes.editarVendas}
                      onChange={(e) => handleCheckboxChange('editarVendas', e.target.checked)}
                      disabled={role !== 'editor'}
                    />
                  }
                  label="Permitir lançar e editar clientes e vendas (Perfis ADM / Master)"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={!!permissoes.receberParcelas}
                      onChange={(e) => handleCheckboxChange('receberParcelas', e.target.checked)}
                      disabled={role === 'master' || role === 'editor' || role === 'representante' || role === 'vendedor' || role === 'visualizador'}
                    />
                  }
                  label="Permitir registrar recebimento de parcelas"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={permissoes.cadastrarVendedores}
                      onChange={(e) => handleCheckboxChange('cadastrarVendedores', e.target.checked)}
                      disabled={role === 'master' || role === 'representante' || role === 'vendedor' || role === 'visualizador'}
                    />
                  }
                  label="Permitir Cadastrar e Remover Vendedores"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={permissoes.cadastrarRegras}
                      onChange={(e) => handleCheckboxChange('cadastrarRegras', e.target.checked)}
                      disabled={role === 'master' || role === 'representante' || role === 'vendedor' || role === 'visualizador'}
                    />
                  }
                  label="Permitir Alterar o Banco de Regras (BD Master)"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={!!permissoes.editarParcelas}
                      onChange={(e) => handleCheckboxChange('editarParcelas', e.target.checked)}
                      disabled={role === 'master' || role === 'editor' || role === 'representante' || role === 'vendedor' || role === 'visualizador'}
                    />
                  }
                  label="Permitir editar parcelas individualmente (datas, valores, status)"
                />
              </Box>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={handleCloseDialog} sx={{ textTransform: 'none', fontWeight: 600 }}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            onClick={handleSalvar}
            disabled={loading}
            startIcon={<PersonAddIcon />}
            sx={{
              borderRadius: 2,
              textTransform: 'none',
              fontWeight: 600,
              px: 2.5
            }}
          >
            {loading ? 'Salvando...' : (editId ? 'Salvar Alterações' : 'Adicionar')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
