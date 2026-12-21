import React, { useState, useEffect, useMemo } from "react";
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
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  InputAdornment,
  Grid,
  Card,
  CardContent,
  Divider,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import CloseIcon from "@mui/icons-material/Close";
import BusinessIcon from "@mui/icons-material/Business";
import AccountTreeIcon from "@mui/icons-material/AccountTree";
import SearchIcon from "@mui/icons-material/Search";
import ClearIcon from "@mui/icons-material/Clear";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import BlockIcon from "@mui/icons-material/Block";
import AdminPanelSettingsIcon from "@mui/icons-material/AdminPanelSettings";
import VerifiedUserIcon from "@mui/icons-material/VerifiedUser";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import type { Empresa, Usuario } from "../types";
import {
  obterEmpresasSupabase,
  salvarEmpresaSupabase,
  excluirEmpresaSupabase,
  salvarUsuarioSupabase,
} from "../utils/supabase";
import {
  garantirEtapasPadraoEmpresa,
  garantirRegrasReguaEmpresa,
} from "../services/crmService";

type PlanoTenant = "starter" | "standard" | "pro" | "enterprise";
type FiltroStatusTenant = "todos" | "ativos" | "desativados";

interface MetricasTenant {
  regras: number;
  administradoras: number;
  vendas: number;
  vendedores: number;
}

interface EmpresasCadastroProps {
  onEmpresasChange?: (empresas: Empresa[]) => void;
  onSelecionarTenant?: (empresaId: string) => void;
  empresaSelecionadaId?: string;
  metricasPorEmpresa?: Record<string, MetricasTenant>;
  isSuperMaster?: boolean;
  empresaMasterId?: string;
  empresaMasterNome?: string;
}

const PLANOS_CONFIG: Record<
  PlanoTenant,
  { label: string; color: string; bgDark: string; bgLight: string }
> = {
  starter: {
    label: "Starter",
    color: "#64748b",
    bgDark: "rgba(100,116,139,0.18)",
    bgLight: "rgba(100,116,139,0.12)",
  },
  standard: {
    label: "Standard",
    color: "#2563eb",
    bgDark: "rgba(59,130,246,0.18)",
    bgLight: "rgba(37,99,235,0.10)",
  },
  pro: {
    label: "Pro",
    color: "#7c3aed",
    bgDark: "rgba(167,139,250,0.18)",
    bgLight: "rgba(124,58,237,0.10)",
  },
  enterprise: {
    label: "Enterprise",
    color: "#d97706",
    bgDark: "rgba(251,191,36,0.18)",
    bgLight: "rgba(217,119,6,0.12)",
  },
};

const normalizarPlano = (plano?: string): PlanoTenant => {
  const p = (plano || "standard").toLowerCase();
  if (p === "starter" || p === "standard" || p === "pro" || p === "enterprise") {
    return p;
  }
  return "standard";
};

const gerarSlug = (texto: string): string =>
  texto
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const formatarCnpjInput = (valor: string): string => {
  const digits = valor.replace(/\D/g, "").slice(0, 14);
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`;
  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
};

const formatarDataHora = (iso?: string): string | null => {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const EmpresasCadastro: React.FC<EmpresasCadastroProps> = ({
  onEmpresasChange,
  onSelecionarTenant,
  empresaSelecionadaId,
  metricasPorEmpresa,
  isSuperMaster = false,
  empresaMasterId,
  empresaMasterNome,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const modoFilhasMaster = !isSuperMaster && Boolean(empresaMasterId);

  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [loading, setLoading] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  // Dialog Novo / Editar Tenant
  const [openDialog, setOpenDialog] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [plano, setPlano] = useState<PlanoTenant>("standard");
  const [ativo, setAtivo] = useState(true);
  const [empresaMaeId, setEmpresaMaeId] = useState<string>("");
  const [percentualImposto, setPercentualImposto] = useState<string>("");

  // Provisionamento opcional de Admin inicial ao criar novo tenant
  const [criarAdminInicial, setCriarAdminInicial] = useState(false);
  const [adminNome, setAdminNome] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminSenha, setAdminSenha] = useState("");

  const [errors, setErrors] = useState<Record<string, string>>({});

  // Filtros
  const [buscaTexto, setBuscaTexto] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatusTenant>("todos");

  // Exclusão
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Confirmação de Suspensão / Reativação
  const [statusDialogEmpresa, setStatusDialogEmpresa] = useState<Empresa | null>(null);
  const [motivoSuspensaoInput, setMotivoSuspensaoInput] = useState("");
  const [togglingStatus, setTogglingStatus] = useState(false);

  const carregarEmpresas = async () => {
    setLoading(true);
    setDbError(null);
    try {
      const data = await obterEmpresasSupabase();
      setEmpresas(data);
      if (onEmpresasChange) onEmpresasChange(data);
    } catch {
      setDbError("Não foi possível carregar os tenants cadastrados.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarEmpresas();
  }, []);

  const podeGerenciarEmpresa = (emp?: Empresa): boolean => {
    if (isSuperMaster) return true;
    return Boolean(modoFilhasMaster && emp && emp.empresaMaeId === empresaMasterId);
  };

  const resetForm = () => {
    setNome("");
    setCnpj("");
    setPlano("standard");
    setAtivo(true);
    setEmpresaMaeId(modoFilhasMaster ? empresaMasterId || "" : "");
    setPercentualImposto("");
    setCriarAdminInicial(false);
    setAdminNome("");
    setAdminEmail("");
    setAdminSenha("");
    setErrors({});
    setEditId(null);
  };

  const handleOpenNova = () => {
    resetForm();
    if (modoFilhasMaster) {
      setEmpresaMaeId(empresaMasterId || "");
    }
    setOpenDialog(true);
  };

  const handleOpenEditar = (e: Empresa) => {
    if (!podeGerenciarEmpresa(e)) return;
    setEditId(e.id);
    setNome(e.nome);
    setCnpj(e.cnpj || "");
    setPlano(normalizarPlano(e.plano));
    setAtivo(e.ativo !== false);
    setEmpresaMaeId(modoFilhasMaster ? empresaMasterId || "" : e.empresaMaeId || "");
    setPercentualImposto(
      e.percentualImposto != null && e.percentualImposto > 0 ? String(e.percentualImposto) : ""
    );
    setCriarAdminInicial(false);
    setAdminNome("");
    setAdminEmail("");
    setAdminSenha("");
    setErrors({});
    setOpenDialog(true);
  };

  const handleClose = () => {
    setOpenDialog(false);
    resetForm();
  };

  const validar = (): boolean => {
    const e: Record<string, string> = {};
    const maeEfetiva = modoFilhasMaster ? empresaMasterId || "" : empresaMaeId;
    if (!nome.trim() || nome.trim().length < 2) {
      e.nome = modoFilhasMaster
        ? "Nome da empresa filha deve ter pelo menos 2 caracteres."
        : "Nome do tenant deve ter pelo menos 2 caracteres.";
    }
    const jaExiste = empresas.some(
      (emp) => emp.id !== editId && emp.nome.trim().toLowerCase() === nome.trim().toLowerCase()
    );
    if (jaExiste) {
      e.nome = modoFilhasMaster
        ? "Já existe uma empresa com este nome cadastrada."
        : "Já existe um tenant com este nome cadastrado.";
    }
    if (cnpj.trim()) {
      const digits = cnpj.replace(/\D/g, "");
      if (digits.length !== 14) {
        e.cnpj = "CNPJ deve conter 14 dígitos (ou deixe em branco).";
      }
    }
    if (maeEfetiva && editId && maeEfetiva === editId) {
      e.empresaMaeId = "Um tenant não pode ser mãe de si mesmo.";
    }
    if (maeEfetiva && percentualImposto.trim() !== "") {
      const imp = parseFloat(percentualImposto.replace(",", "."));
      if (isNaN(imp) || imp < 0 || imp > 100) {
        e.percentualImposto = "Informe um percentual de imposto entre 0% e 100%.";
      }
    }

    if (!editId && criarAdminInicial) {
      if (!adminNome.trim() || adminNome.trim().length < 2) {
        e.adminNome = "Informe o nome do administrador (mín. 2 caracteres).";
      }
      const emailTrim = adminEmail.trim().toLowerCase();
      if (!emailTrim || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
        e.adminEmail = "Informe um e-mail corporativo válido.";
      }
      if (!adminSenha || adminSenha.length < 6) {
        e.adminSenha = "A senha inicial deve ter no mínimo 6 caracteres.";
      }
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSalvar = async () => {
    if (!validar()) return;
    const existing = editId ? empresas.find((emp) => emp.id === editId) : undefined;
    if (editId && !podeGerenciarEmpresa(existing)) {
      setErrors({ geral: "Acesso negado para editar esta empresa." });
      return;
    }

    setLoading(true);
    setFeedbackSuccess(null);
    try {
      const slugBase = gerarSlug(nome) || "tenant";
      const id =
        editId || `emp_${slugBase.replace(/-/g, "_")}_${Date.now()}`;
      const empresaMaeIdFinal = modoFilhasMaster
        ? empresaMasterId
        : empresaMaeId || undefined;
      const planoFinal = modoFilhasMaster
        ? existing?.plano || "standard"
        : plano;
      const impostoNumerico =
        empresaMaeIdFinal && percentualImposto.trim() !== ""
          ? Number(parseFloat(percentualImposto.replace(",", ".")).toFixed(2))
          : 0;

      const suspensoAgora = !ativo;
      const empresaPayload: Empresa = {
        id,
        nome: nome.trim(),
        ativo,
        empresaMaeId: empresaMaeIdFinal,
        percentualImposto: impostoNumerico,
        cnpj: cnpj.trim() || undefined,
        slug: existing?.slug || slugBase,
        plano: planoFinal,
        motivoSuspensao: suspensoAgora ? existing?.motivoSuspensao : undefined,
        suspensoEm: suspensoAgora
          ? existing?.suspensoEm || new Date().toISOString()
          : undefined,
        createdAt: existing?.createdAt,
      };

      await salvarEmpresaSupabase(empresaPayload);

      if (!editId) {
        if (criarAdminInicial) {
          const adminUsuario: Usuario = {
            id: `u_${Date.now()}`,
            nome: adminNome.trim(),
            email: adminEmail.trim().toLowerCase(),
            senha: adminSenha,
            role: "master",
            empresaId: id,
            permissoes: {
              visualizar: true,
              editarVendas: true,
              cadastrarVendedores: true,
              cadastrarRegras: true,
              receberParcelas: true,
              visualizarDashboardVendedores: true,
              editarParcelas: true,
            },
          };
          await salvarUsuarioSupabase(adminUsuario);
        }

        await Promise.allSettled([
          garantirEtapasPadraoEmpresa(id),
          garantirRegrasReguaEmpresa(id),
        ]);

        const labelCriada = modoFilhasMaster ? "Empresa filha" : "Tenant";
        setFeedbackSuccess(
          criarAdminInicial
            ? `${labelCriada} "${empresaPayload.nome}" criada com administrador (${adminEmail.trim().toLowerCase()}), funil e régua provisionados.`
            : `${labelCriada} "${empresaPayload.nome}" criada com funil e régua padrão provisionados.`
        );
      } else {
        setFeedbackSuccess(
          modoFilhasMaster
            ? `Empresa filha "${empresaPayload.nome}" atualizada com sucesso.`
            : `Tenant "${empresaPayload.nome}" atualizado com sucesso.`
        );
      }

      await carregarEmpresas();
      handleClose();
    } catch {
      setErrors({ geral: modoFilhasMaster ? "Erro ao salvar empresa filha." : "Erro ao salvar tenant." });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenStatusDialog = (emp: Empresa) => {
    if (!podeGerenciarEmpresa(emp)) return;
    setStatusDialogEmpresa(emp);
    setMotivoSuspensaoInput(emp.ativo !== false ? "" : emp.motivoSuspensao || "");
  };

  const handleConfirmarAlteracaoStatus = async () => {
    if (!statusDialogEmpresa || !podeGerenciarEmpresa(statusDialogEmpresa)) return;
    const estaAtiva = statusDialogEmpresa.ativo !== false;
    setTogglingStatus(true);
    setDbError(null);
    setFeedbackSuccess(null);

    try {
      const atualizada: Empresa = estaAtiva
        ? {
            ...statusDialogEmpresa,
            ativo: false,
            motivoSuspensao: motivoSuspensaoInput.trim() || undefined,
            suspensoEm: new Date().toISOString(),
          }
        : {
            ...statusDialogEmpresa,
            ativo: true,
            motivoSuspensao: undefined,
            suspensoEm: undefined,
          };

      await salvarEmpresaSupabase(atualizada);
      await carregarEmpresas();
      setFeedbackSuccess(
        estaAtiva
          ? `Tenant "${statusDialogEmpresa.nome}" desativado. Logins, chaves MCP e automações bloqueados imediatamente.`
          : `Tenant "${statusDialogEmpresa.nome}" reativado com sucesso.`
      );
      setStatusDialogEmpresa(null);
      setMotivoSuspensaoInput("");
    } catch {
      setDbError("Erro ao alterar status do tenant.");
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleExcluir = async (id: string) => {
    const target = empresas.find((e) => e.id === id);
    if (!podeGerenciarEmpresa(target)) {
      setConfirmDeleteId(null);
      return;
    }
    setLoading(true);
    try {
      await excluirEmpresaSupabase(id);
      const novas = empresas.filter((e) => e.id !== id);
      setEmpresas(novas);
      if (onEmpresasChange) onEmpresasChange(novas);
      setFeedbackSuccess(modoFilhasMaster ? "Empresa filha excluída." : "Tenant excluído.");
    } catch {
      setDbError(modoFilhasMaster ? "Erro ao excluir empresa filha." : "Erro ao excluir tenant.");
    } finally {
      setLoading(false);
      setConfirmDeleteId(null);
    }
  };

  const hCell = {
    fontWeight: 700,
    fontFamily: "Outfit, sans-serif",
    fontSize: "0.75rem",
    color: "text.secondary",
    textTransform: "uppercase" as const,
    letterSpacing: "0.5px",
    py: 1.5,
    whiteSpace: "nowrap" as const,
  };

  const getNomeMae = (maeId: string | undefined) =>
    maeId ? empresas.find((e) => e.id === maeId)?.nome || maeId : null;

  // Empresas disponíveis como mãe (evitar múltiplos níveis)
  const empresasDisponivelMae = empresas.filter((e) => e.id !== editId && !e.empresaMaeId);

  const empresasEscopo = useMemo(
    () =>
      isSuperMaster
        ? empresas
        : empresas.filter((e) => e.empresaMaeId === empresaMasterId),
    [empresas, isSuperMaster, empresaMasterId]
  );

  const totalAtivos = useMemo(
    () => empresasEscopo.filter((e) => e.ativo !== false).length,
    [empresasEscopo]
  );
  const totalDesativados = useMemo(
    () => empresasEscopo.filter((e) => e.ativo === false).length,
    [empresasEscopo]
  );
  const totalFiliais = useMemo(
    () => empresasEscopo.filter((e) => !!e.empresaMaeId).length,
    [empresasEscopo]
  );

  const empresasFiltradas = useMemo(() => {
    const t = buscaTexto.trim().toLowerCase();
    const digitsBusca = buscaTexto.replace(/\D/g, "");
    return empresasEscopo.filter((e) => {
      const estaAtiva = e.ativo !== false;
      if (filtroStatus === "ativos" && !estaAtiva) return false;
      if (filtroStatus === "desativados" && estaAtiva) return false;

      if (!t) return true;
      const cnpjLimpo = (e.cnpj || "").replace(/\D/g, "");
      return (
        e.nome.toLowerCase().includes(t) ||
        e.id.toLowerCase().includes(t) ||
        (e.cnpj || "").toLowerCase().includes(t) ||
        (digitsBusca.length > 0 && cnpjLimpo.includes(digitsBusca))
      );
    });
  }, [empresasEscopo, buscaTexto, filtroStatus]);

  if (!isSuperMaster && !empresaMasterId) {
    return <Alert severity="warning">Acesso restrito.</Alert>;
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
      {/* Cabeçalho */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 2,
        }}
      >
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 700, fontFamily: "Outfit, sans-serif" }}>
            {modoFilhasMaster ? "Empresas Filhas (Sub-empresas)" : "Gestão de Tenants (SaaS)"}
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.25 }}>
            {modoFilhasMaster
              ? `Cadastre e gerencie as empresas filhas vinculadas à ${empresaMasterNome || "sua matriz"}.`
              : "Controle completo de empresas/tenants, planos, hierarquia mãe/filha, provisionamento inicial e bloqueio imediato de acessos."}
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleOpenNova}
          sx={{ borderRadius: 2, fontWeight: 600, textTransform: "none" }}
        >
          {modoFilhasMaster ? "Nova Filha" : "Novo Tenant"}
        </Button>
      </Box>

      {/* Mini-KPIs */}
      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: modoFilhasMaster ? 4 : 3 }}>
          <Card variant="outlined" sx={{ borderRadius: 2.5, bgcolor: "background.paper" }}>
            <CardContent sx={{ py: 1.75, px: 2, "&:last-child": { pb: 1.75 } }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {modoFilhasMaster ? "Total de Filhas" : "Total de Tenants"}
              </Typography>
              <Typography
                variant="h5"
                sx={{ fontWeight: 800, fontFamily: "Outfit, sans-serif", mt: 0.25, fontVariantNumeric: "tabular-nums" }}
              >
                {empresasEscopo.length}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 6, md: modoFilhasMaster ? 4 : 3 }}>
          <Card
            variant="outlined"
            sx={{
              borderRadius: 2.5,
              bgcolor: "background.paper",
              borderColor: alpha(theme.palette.success.main, 0.3),
            }}
          >
            <CardContent sx={{ py: 1.75, px: 2, "&:last-child": { pb: 1.75 } }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {modoFilhasMaster ? "Filhas Ativas" : "Tenants Ativos"}
              </Typography>
              <Typography
                variant="h5"
                sx={{
                  fontWeight: 800,
                  fontFamily: "Outfit, sans-serif",
                  color: "success.main",
                  mt: 0.25,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {totalAtivos}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: modoFilhasMaster ? 4 : 3 }}>
          <Card
            variant="outlined"
            sx={{
              borderRadius: 2.5,
              bgcolor: "background.paper",
              borderColor: totalDesativados > 0 ? alpha(theme.palette.error.main, 0.35) : "divider",
            }}
          >
            <CardContent sx={{ py: 1.75, px: 2, "&:last-child": { pb: 1.75 } }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {modoFilhasMaster ? "Filhas Desativadas" : "Tenants Desativados"}
              </Typography>
              <Typography
                variant="h5"
                sx={{
                  fontWeight: 800,
                  fontFamily: "Outfit, sans-serif",
                  color: totalDesativados > 0 ? "error.main" : "text.secondary",
                  mt: 0.25,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {totalDesativados}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {!modoFilhasMaster && (
          <Grid size={{ xs: 6, md: 3 }}>
            <Card variant="outlined" sx={{ borderRadius: 2.5, bgcolor: "background.paper" }}>
              <CardContent sx={{ py: 1.75, px: 2, "&:last-child": { pb: 1.75 } }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Filiais Vinculadas
                </Typography>
                <Typography
                  variant="h5"
                  sx={{
                    fontWeight: 800,
                    fontFamily: "Outfit, sans-serif",
                    color: "warning.main",
                    mt: 0.25,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {totalFiliais}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        )}
      </Grid>

      {/* Barra de Filtros */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 1.5,
        }}
      >
        <TextField
          size="small"
          placeholder={
            modoFilhasMaster
              ? "Buscar empresa filha por nome, CNPJ ou ID..."
              : "Buscar tenant por nome, CNPJ ou ID..."
          }
          value={buscaTexto}
          onChange={(e) => setBuscaTexto(e.target.value)}
          sx={{ minWidth: { xs: "100%", sm: 320 } }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: 18, color: "text.secondary" }} />
                </InputAdornment>
              ),
              endAdornment: buscaTexto ? (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setBuscaTexto("")} edge="end">
                    <ClearIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </InputAdornment>
              ) : null,
            },
          }}
        />

        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
          <Chip
            label={`Todos (${empresasEscopo.length})`}
            size="small"
            clickable
            color={filtroStatus === "todos" ? "primary" : "default"}
            variant={filtroStatus === "todos" ? "filled" : "outlined"}
            onClick={() => setFiltroStatus("todos")}
            sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}
          />
          <Chip
            label={`Ativos (${totalAtivos})`}
            size="small"
            clickable
            color={filtroStatus === "ativos" ? "success" : "default"}
            variant={filtroStatus === "ativos" ? "filled" : "outlined"}
            onClick={() => setFiltroStatus("ativos")}
            sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}
          />
          <Chip
            label={`Desativados (${totalDesativados})`}
            size="small"
            clickable
            color={filtroStatus === "desativados" ? "error" : "default"}
            variant={filtroStatus === "desativados" ? "filled" : "outlined"}
            onClick={() => setFiltroStatus("desativados")}
            sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}
          />
        </Box>
      </Box>

      {dbError && (
        <Alert severity="error" onClose={() => setDbError(null)}>
          {dbError}
        </Alert>
      )}
      {feedbackSuccess && (
        <Alert severity="success" onClose={() => setFeedbackSuccess(null)}>
          {feedbackSuccess}
        </Alert>
      )}

      {/* Tabela SaaS */}
      <TableContainer
        component={Paper}
        variant="outlined"
        sx={{ borderRadius: 2.5, bgcolor: "background.paper", overflowX: "auto" }}
      >
        <Table size="small">
          <TableHead sx={{ bgcolor: alpha(theme.palette.text.primary, 0.03) }}>
            <TableRow>
              <TableCell sx={hCell}>{modoFilhasMaster ? "Empresa Filha" : "Tenant"}</TableCell>
              <TableCell sx={hCell}>Tipo / Hierarquia</TableCell>
              <TableCell sx={hCell}>Plano</TableCell>
              <TableCell sx={hCell}>Recursos</TableCell>
              <TableCell sx={hCell}>Status (Ativar / Desativar)</TableCell>
              <TableCell sx={hCell} align="right">
                Ações
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading && empresas.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 4 }}>
                  <CircularProgress size={28} />
                </TableCell>
              </TableRow>
            ) : empresasFiltradas.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 4, color: "text.secondary" }}>
                  {modoFilhasMaster
                    ? "Nenhuma empresa filha encontrada para os filtros aplicados."
                    : "Nenhum tenant encontrado para os filtros aplicados."}
                </TableCell>
              </TableRow>
            ) : (
              empresasFiltradas.map((emp) => {
                const nomeMae = getNomeMae(emp.empresaMaeId);
                const isFilha = !!emp.empresaMaeId;
                const estaAtiva = emp.ativo !== false;
                const planoKey = normalizarPlano(emp.plano);
                const planoCfg = PLANOS_CONFIG[planoKey];
                const metricas = metricasPorEmpresa?.[emp.id];
                const isSelecionado = Boolean(empresaSelecionadaId && empresaSelecionadaId === emp.id);
                const dataSuspFmt = formatarDataHora(emp.suspensoEm);

                const statusTooltip = !estaAtiva
                  ? emp.motivoSuspensao
                    ? `Motivo: ${emp.motivoSuspensao}${dataSuspFmt ? ` (${dataSuspFmt})` : ""}`
                    : dataSuspFmt
                      ? `Desativado em ${dataSuspFmt}`
                      : "Tenant desativado"
                  : "Clique no seletor para desativar o acesso deste tenant";

                return (
                  <TableRow
                    key={emp.id}
                    hover
                    sx={{
                      "&:last-child td": { border: 0 },
                      opacity: estaAtiva ? 1 : 0.82,
                      bgcolor: isSelecionado
                        ? alpha(theme.palette.primary.main, isDark ? 0.1 : 0.06)
                        : undefined,
                    }}
                  >
                    {/* Tenant: Nome + CNPJ + ID */}
                    <TableCell sx={{ py: 1.25 }}>
                      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
                        {isFilha ? (
                          <AccountTreeIcon sx={{ fontSize: 18, color: "warning.main", mt: 0.25 }} />
                        ) : (
                          <BusinessIcon
                            sx={{
                              fontSize: 18,
                              color: estaAtiva ? "primary.main" : "text.disabled",
                              mt: 0.25,
                            }}
                          />
                        )}
                        <Box sx={{ minWidth: 0 }}>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>
                              {emp.nome}
                            </Typography>
                            {isSelecionado && (
                              <Chip
                                label="Em foco"
                                size="small"
                                color="primary"
                                sx={{ height: 18, fontSize: "0.65rem", fontWeight: 700 }}
                              />
                            )}
                          </Box>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mt: 0.35 }}>
                            {emp.cnpj && (
                              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
                                CNPJ: {emp.cnpj}
                              </Typography>
                            )}
                            <Typography
                              variant="caption"
                              sx={{
                                fontFamily: "monospace",
                                fontSize: "0.7rem",
                                color: "text.secondary",
                                bgcolor: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)",
                                px: 0.75,
                                py: 0.15,
                                borderRadius: 1,
                              }}
                            >
                              {emp.id}
                            </Typography>
                          </Box>
                        </Box>
                      </Box>
                    </TableCell>

                    {/* Tipo / Hierarquia */}
                    <TableCell>
                      <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 0.5 }}>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}>
                          <Chip
                            label={isFilha ? "Filial" : "Principal"}
                            size="small"
                            sx={{
                              fontWeight: 700,
                              fontSize: "0.7rem",
                              borderRadius: 1.5,
                              bgcolor: isFilha ? "rgba(245,158,11,0.12)" : "rgba(99,102,241,0.12)",
                              color: isFilha ? "#f59e0b" : "#818cf8",
                            }}
                          />
                          {isFilha && (emp.percentualImposto ?? 0) > 0 && (
                            <Chip
                              label={`Imp. ${emp.percentualImposto}%`}
                              size="small"
                              sx={{
                                fontWeight: 700,
                                fontSize: "0.68rem",
                                borderRadius: 1.5,
                                bgcolor: "rgba(239,68,68,0.12)",
                                color: "#ef4444",
                              }}
                            />
                          )}
                        </Box>
                        {nomeMae && (
                          <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.72rem" }}>
                            Mãe: <strong>{nomeMae}</strong>
                          </Typography>
                        )}
                      </Box>
                    </TableCell>

                    {/* Plano */}
                    <TableCell>
                      <Chip
                        label={planoCfg.label}
                        size="small"
                        sx={{
                          fontWeight: 700,
                          fontSize: "0.72rem",
                          borderRadius: 1.5,
                          bgcolor: isDark ? planoCfg.bgDark : planoCfg.bgLight,
                          color: planoCfg.color,
                        }}
                      />
                    </TableCell>

                    {/* Recursos */}
                    <TableCell>
                      {metricas ? (
                        <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
                          <Tooltip title="Regras de comissão">
                            <Chip
                              label={`${metricas.regras} reg`}
                              size="small"
                              variant="outlined"
                              sx={{ height: 20, fontSize: "0.68rem", fontWeight: 600 }}
                            />
                          </Tooltip>
                          <Tooltip title="Administradoras">
                            <Chip
                              label={`${metricas.administradoras} adm`}
                              size="small"
                              variant="outlined"
                              sx={{ height: 20, fontSize: "0.68rem", fontWeight: 600 }}
                            />
                          </Tooltip>
                          <Tooltip title="Vendas cadastradas">
                            <Chip
                              label={`${metricas.vendas} vnd`}
                              size="small"
                              variant="outlined"
                              sx={{ height: 20, fontSize: "0.68rem", fontWeight: 600 }}
                            />
                          </Tooltip>
                          <Tooltip title="Vendedores">
                            <Chip
                              label={`${metricas.vendedores} eqp`}
                              size="small"
                              variant="outlined"
                              sx={{ height: 20, fontSize: "0.68rem", fontWeight: 600 }}
                            />
                          </Tooltip>
                        </Box>
                      ) : (
                        <Typography variant="caption" color="text.disabled">
                          —
                        </Typography>
                      )}
                    </TableCell>

                    {/* Status (Ativar / Desativar) */}
                    <TableCell>
                      <Tooltip title={statusTooltip}>
                        <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
                          <Switch
                            size="small"
                            checked={estaAtiva}
                            onChange={() => handleOpenStatusDialog(emp)}
                            color="success"
                            slotProps={{
                              input: {
                                "aria-label": estaAtiva
                                  ? `Desativar tenant ${emp.nome}`
                                  : `Reativar tenant ${emp.nome}`,
                              },
                            }}
                          />
                          <Chip
                            icon={
                              estaAtiva ? (
                                <CheckCircleOutlineIcon sx={{ fontSize: "14px !important" }} />
                              ) : (
                                <BlockIcon sx={{ fontSize: "14px !important" }} />
                              )
                            }
                            label={estaAtiva ? "Ativo" : "Desativado"}
                            size="small"
                            color={estaAtiva ? "success" : "error"}
                            variant={estaAtiva ? "filled" : "outlined"}
                            sx={{ fontWeight: 700, fontSize: "0.7rem", borderRadius: 1.5 }}
                          />
                        </Box>
                      </Tooltip>
                    </TableCell>

                    {/* Ações */}
                    <TableCell align="right">
                      <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                        {isSuperMaster && onSelecionarTenant && (
                          <Tooltip title={isSelecionado ? "Tenant selecionado" : "Abrir Tenant"}>
                            <Button
                              size="small"
                              variant={isSelecionado ? "contained" : "outlined"}
                              color="primary"
                              startIcon={<OpenInNewIcon sx={{ fontSize: "14px !important" }} />}
                              onClick={() => onSelecionarTenant(emp.id)}
                              sx={{
                                px: 1.25,
                                py: 0.35,
                                minHeight: 28,
                                fontSize: "0.72rem",
                                fontWeight: 700,
                                borderRadius: 1.5,
                                textTransform: "none",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {isSelecionado ? "Em foco" : "Abrir Tenant"}
                            </Button>
                          </Tooltip>
                        )}
                        <Tooltip title="Editar">
                          <IconButton
                            size="small"
                            onClick={() => handleOpenEditar(emp)}
                            sx={{ color: "primary.main" }}
                          >
                            <EditIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Excluir">
                          <IconButton
                            size="small"
                            onClick={() => {
                              if (!podeGerenciarEmpresa(emp)) return;
                              setConfirmDeleteId(emp.id);
                            }}
                            sx={{
                              color: "error.main",
                              "&:hover": { bgcolor: "rgba(239,68,68,0.08)" },
                            }}
                          >
                            <DeleteIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Dialog — Novo / Editar Tenant */}
      <Dialog open={openDialog} onClose={handleClose} maxWidth="sm" fullWidth>
        <DialogTitle
          sx={{
            fontFamily: "Outfit, sans-serif",
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          {editId
            ? modoFilhasMaster
              ? "Editar Empresa Filha"
              : "Editar Tenant"
            : modoFilhasMaster
              ? "Nova Empresa Filha"
              : "Novo Tenant"}
          <IconButton size="small" onClick={handleClose}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2.25, pt: 0.5 }}>
            {errors.geral && <Alert severity="error">{errors.geral}</Alert>}

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 7 }}>
                <TextField
                  label={modoFilhasMaster ? "Nome da Empresa Filha *" : "Nome do Tenant *"}
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  error={!!errors.nome}
                  helperText={errors.nome}
                  fullWidth
                  size="small"
                  autoFocus
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Grid>

              <Grid size={{ xs: 12, sm: 5 }}>
                <TextField
                  label="CNPJ (opcional)"
                  value={cnpj}
                  onChange={(e) => setCnpj(formatarCnpjInput(e.target.value))}
                  error={!!errors.cnpj}
                  helperText={errors.cnpj}
                  placeholder="00.000.000/0000-00"
                  fullWidth
                  size="small"
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Grid>

              {!modoFilhasMaster && (
                <>
                  <Grid size={{ xs: 12, sm: 5 }}>
                    <FormControl fullWidth size="small">
                      <InputLabel id="plano-tenant-label" shrink>
                        Plano
                      </InputLabel>
                      <Select
                        labelId="plano-tenant-label"
                        value={plano}
                        label="Plano"
                        onChange={(e) => setPlano(e.target.value as PlanoTenant)}
                      >
                        <MenuItem value="starter">Starter</MenuItem>
                        <MenuItem value="standard">Standard</MenuItem>
                        <MenuItem value="pro">Pro</MenuItem>
                        <MenuItem value="enterprise">Enterprise</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>

                  <Grid size={{ xs: 12, sm: 7 }}>
                    <FormControl fullWidth size="small" error={!!errors.empresaMaeId}>
                      <InputLabel id="mae-label" shrink>
                        Empresa Mãe (opcional)
                      </InputLabel>
                      <Select
                        labelId="mae-label"
                        value={empresaMaeId}
                        label="Empresa Mãe (opcional)"
                        onChange={(e) => setEmpresaMaeId(e.target.value)}
                        displayEmpty
                      >
                        <MenuItem value="">
                          <em>Nenhuma — tenant principal / standalone</em>
                        </MenuItem>
                        {empresasDisponivelMae.map((e) => (
                          <MenuItem key={e.id} value={e.id}>
                            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                              <BusinessIcon sx={{ fontSize: 15, color: "primary.main" }} />
                              {e.nome}
                            </Box>
                          </MenuItem>
                        ))}
                      </Select>
                      {errors.empresaMaeId && (
                        <Typography variant="caption" color="error" sx={{ mt: 0.5, ml: 1.5 }}>
                          {errors.empresaMaeId}
                        </Typography>
                      )}
                    </FormControl>
                  </Grid>
                </>
              )}
            </Grid>

            {modoFilhasMaster && (
              <Paper
                variant="outlined"
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  bgcolor: alpha(theme.palette.primary.main, isDark ? 0.08 : 0.04),
                }}
              >
                <BusinessIcon fontSize="small" color="primary" />
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Empresa Matriz (Mãe): {empresaMasterNome || empresaMasterId}
                </Typography>
              </Paper>
            )}

            {(modoFilhasMaster || empresaMaeId) && (
              <>
                <TextField
                  label="Imposto sobre Comissão (%)"
                  type="number"
                  value={percentualImposto}
                  onChange={(e) => setPercentualImposto(e.target.value)}
                  error={!!errors.percentualImposto}
                  helperText={
                    errors.percentualImposto ||
                    "Opcional. Se maior que 0%, será exibido e descontado da comissão no PDF de Previsão de Recebimentos."
                  }
                  placeholder="0"
                  fullWidth
                  size="small"
                  slotProps={{
                    inputLabel: { shrink: true },
                    htmlInput: { min: 0, max: 100, step: 0.01 },
                    input: {
                      endAdornment: <InputAdornment position="end">%</InputAdornment>,
                    },
                  }}
                />
                {!modoFilhasMaster && (
                  <Alert severity="info" icon={<AccountTreeIcon />} sx={{ borderRadius: 2 }}>
                    Este tenant será <strong>filial</strong> de{" "}
                    <strong>{empresas.find((e) => e.id === empresaMaeId)?.nome}</strong>. As comissões seguirão os
                    percentuais da tabela da filha, e a diferença será repassada à empresa mãe automaticamente.
                  </Alert>
                )}
              </>
            )}

            <FormControlLabel
              control={
                <Switch checked={ativo} onChange={(e) => setAtivo(e.target.checked)} color="success" />
              }
              label={
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {modoFilhasMaster ? "Empresa Filha Ativa" : "Tenant Ativo"}
                </Typography>
              }
            />

            {/* Provisionamento opcional de Admin inicial na criação */}
            {!editId && (
              <>
                <Divider />
                <Box
                  sx={{
                    p: 2,
                    borderRadius: 2,
                    border: `1px solid ${theme.palette.divider}`,
                    bgcolor: alpha(theme.palette.primary.main, isDark ? 0.06 : 0.03),
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                  }}
                >
                  <FormControlLabel
                    control={
                      <Switch
                        checked={criarAdminInicial}
                        onChange={(e) => setCriarAdminInicial(e.target.checked)}
                        color="primary"
                      />
                    }
                    label={
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                        <AdminPanelSettingsIcon fontSize="small" color="primary" />
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {modoFilhasMaster
                            ? "Criar Administrador (Master) inicial da Filha"
                            : "Criar Administrador (Master) inicial do Tenant"}
                        </Typography>
                      </Box>
                    }
                  />

                  {criarAdminInicial && (
                    <Grid container spacing={2}>
                      <Grid size={{ xs: 12 }}>
                        <TextField
                          label="Nome do Admin *"
                          value={adminNome}
                          onChange={(e) => setAdminNome(e.target.value)}
                          error={!!errors.adminNome}
                          helperText={errors.adminNome}
                          fullWidth
                          size="small"
                          slotProps={{ inputLabel: { shrink: true } }}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          label="E-mail corporativo *"
                          type="email"
                          value={adminEmail}
                          onChange={(e) => setAdminEmail(e.target.value)}
                          error={!!errors.adminEmail}
                          helperText={errors.adminEmail}
                          fullWidth
                          size="small"
                          slotProps={{ inputLabel: { shrink: true } }}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          label="Senha inicial *"
                          type="password"
                          value={adminSenha}
                          onChange={(e) => setAdminSenha(e.target.value)}
                          error={!!errors.adminSenha}
                          helperText={errors.adminSenha || "Mínimo 6 caracteres"}
                          fullWidth
                          size="small"
                          slotProps={{ inputLabel: { shrink: true } }}
                        />
                      </Grid>
                    </Grid>
                  )}

                  <Typography variant="caption" color="text.secondary">
                    Ao criar o tenant, as etapas padrão do funil comercial e as regras padrão da régua de relacionamento serão provisionadas automaticamente.
                  </Typography>
                </Box>
              </>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 2, gap: 1 }}>
          <Button onClick={handleClose} variant="outlined" sx={{ textTransform: "none", borderRadius: 2 }}>
            Cancelar
          </Button>
          <Button
            onClick={handleSalvar}
            variant="contained"
            disabled={loading}
            sx={{
              textTransform: "none",
              borderRadius: 2,
              fontWeight: 700,
              background: "linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)",
            }}
          >
            {loading ? (
              <CircularProgress size={18} color="inherit" />
            ) : modoFilhasMaster ? (
              "Salvar Filha"
            ) : (
              "Salvar Tenant"
            )}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dialog — Confirmação de Desativação / Reativação Completa */}
      <Dialog
        open={!!statusDialogEmpresa}
        onClose={() => !togglingStatus && setStatusDialogEmpresa(null)}
        maxWidth="sm"
        fullWidth
      >
        {statusDialogEmpresa && (
          <>
            <DialogTitle
              sx={{
                fontFamily: "Outfit, sans-serif",
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                gap: 1,
              }}
            >
              {statusDialogEmpresa.ativo !== false ? (
                <>
                  <WarningAmberIcon color="error" />
                  Desativar Tenant: {statusDialogEmpresa.nome}
                </>
              ) : (
                <>
                  <VerifiedUserIcon color="success" />
                  Reativar Tenant: {statusDialogEmpresa.nome}
                </>
              )}
            </DialogTitle>
            <DialogContent dividers>
              {statusDialogEmpresa.ativo !== false ? (
                <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <Alert severity="warning" sx={{ borderRadius: 2 }}>
                    Ao desativar este tenant, <strong>todos os usuários da empresa</strong> terão o login e as
                    sessões ativas bloqueados imediatamente, além de bloquear chaves <strong>MCP / IA</strong> e{" "}
                    <strong>automações</strong> vinculadas. Nenhum dado será apagado.
                  </Alert>

                  <TextField
                    label="Motivo da suspensão (opcional)"
                    placeholder="Ex.: Pendência financeira, solicitação do cliente ou manutenção..."
                    value={motivoSuspensaoInput}
                    onChange={(e) => setMotivoSuspensaoInput(e.target.value)}
                    multiline
                    minRows={2}
                    fullWidth
                    size="small"
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                </Box>
              ) : (
                <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <Alert severity="info" sx={{ borderRadius: 2 }}>
                    Ao reativar este tenant, todos os usuários, chaves MCP/IA e automações vinculados a{" "}
                    <strong>{statusDialogEmpresa.nome}</strong> recuperarão o acesso imediatamente, e o motivo da
                    suspensão anterior será limpo.
                  </Alert>
                  {statusDialogEmpresa.motivoSuspensao && (
                    <Typography variant="body2" color="text.secondary">
                      Motivo registrado na suspensão: <strong>{statusDialogEmpresa.motivoSuspensao}</strong>
                    </Typography>
                  )}
                </Box>
              )}
            </DialogContent>
            <DialogActions sx={{ p: 2, gap: 1 }}>
              <Button
                onClick={() => setStatusDialogEmpresa(null)}
                variant="outlined"
                disabled={togglingStatus}
                sx={{ textTransform: "none", borderRadius: 2 }}
              >
                Cancelar
              </Button>
              <Button
                onClick={handleConfirmarAlteracaoStatus}
                variant="contained"
                color={statusDialogEmpresa.ativo !== false ? "error" : "success"}
                disabled={togglingStatus}
                sx={{ textTransform: "none", borderRadius: 2, fontWeight: 700 }}
              >
                {togglingStatus ? (
                  <CircularProgress size={18} color="inherit" />
                ) : statusDialogEmpresa.ativo !== false ? (
                  "Confirmar Desativação"
                ) : (
                  "Confirmar Reativação"
                )}
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Dialog — Confirmar Exclusão */}
      <Dialog open={!!confirmDeleteId} onClose={() => setConfirmDeleteId(null)} maxWidth="xs">
        <DialogTitle sx={{ fontFamily: "Outfit, sans-serif", fontWeight: 700 }}>
          Confirmar Exclusão
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Tem certeza que deseja excluir este tenant? Usuários, vendas e regras vinculados a ele podem perder o
            vínculo. Se ele for empresa mãe, as filhas vinculadas ficarão sem mãe.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2, gap: 1 }}>
          <Button
            onClick={() => setConfirmDeleteId(null)}
            variant="outlined"
            sx={{ textTransform: "none", borderRadius: 2 }}
          >
            Cancelar
          </Button>
          <Button
            onClick={() => confirmDeleteId && handleExcluir(confirmDeleteId)}
            variant="contained"
            color="error"
            sx={{ textTransform: "none", borderRadius: 2, fontWeight: 700 }}
          >
            Excluir
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
