"use client";

import { useEffect, useMemo, useState } from "react";
import { BRAZILIAN_STATES, type BrazilianUf } from "@jusmonitor/shared";
import {
  authService,
  type PublicUserAccount,
  type UserRole,
} from "@/lib/auth-client";
import { formatDateTimeBr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from "lucide-react";

function generateReadablePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let out = "Jus#";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

/**
 * Painel Exclusivo do Usuário Master:
 *  - Ver todos os usuários cadastrados (e qual OAB individual cada um configurou)
 *  - Cadastrar novos usuários (com e-mail, senha inicial, perfil e OAB opcional)
 *  - Resetar senhas de qualquer usuário
 *  - Ativar e desativar o acesso de usuários instantaneamente
 */
export function MasterUsersPanel() {
  const [users, setUsers] = useState<PublicUserAccount[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // Modal: Cadastrar novo usuário
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("ADVOGADO");
  const [newOabNumber, setNewOabNumber] = useState("");
  const [newOabUf, setNewOabUf] = useState<BrazilianUf>("MG");

  // Modal: Resetar senha
  const [resetTarget, setResetTarget] = useState<PublicUserAccount | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState("");
  const [copiedCreds, setCopiedCreds] = useState(false);

  const refreshUsers = () => {
    setUsers(authService.listUsers());
  };

  useEffect(() => {
    refreshUsers();
  }, []);

  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.active).length;
    const inactive = total - active;
    const withOab = users.filter((u) => Boolean(u.oabNumber)).length;
    return { total, active, inactive, withOab };
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter === "ACTIVE" && !u.active) return false;
      if (statusFilter === "INACTIVE" && u.active) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.oabNumber.toLowerCase().includes(q) ||
        u.oabVerifiedName.toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter]);

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = authService.adminCreateUser({
      displayName: newName,
      email: newEmail,
      password: newPassword,
      role: newRole,
      oabNumber: newOabNumber,
      oabUf: newOabNumber.trim() ? newOabUf : "",
      active: true,
    });
    if (!res.ok) {
      setFeedback({ type: "err", msg: res.error });
      return;
    }
    refreshUsers();
    setFeedback({
      type: "ok",
      msg: `Usuário "${res.user.displayName}" (${res.user.email}) cadastrado com acesso individual ativo.`,
    });
    setNewName("");
    setNewEmail("");
    setNewPassword("");
    setNewOabNumber("");
    setNewRole("ADVOGADO");
    setCreateOpen(false);
  };

  const handleToggleActive = (user: PublicUserAccount) => {
    setFeedback(null);
    const nextActive = !user.active;
    const res = authService.adminSetUserActive(user.id, nextActive);
    if (!res.ok) {
      setFeedback({ type: "err", msg: res.error });
      return;
    }
    refreshUsers();
    setFeedback({
      type: "ok",
      msg: nextActive
        ? `Acesso de "${res.user.displayName}" (${res.user.email}) REATIVADO com sucesso.`
        : `Acesso de "${res.user.displayName}" (${res.user.email}) DESATIVADO. O usuário não poderá fazer login até ser reativado.`,
    });
  };

  const handleConfirmResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setFeedback(null);
    const res = authService.adminResetPassword(resetTarget.id, resetPasswordVal);
    if (!res.ok) {
      setFeedback({ type: "err", msg: res.error });
      return;
    }
    refreshUsers();
    setFeedback({
      type: "ok",
      msg: `Senha de "${res.user.displayName}" (${res.user.email}) redefinida com sucesso!`,
    });
    setResetTarget(null);
    setResetPasswordVal("");
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="info">
              <Shield className="h-3 w-3" />
              Área Exclusiva Usuário Master
            </Badge>
          </div>
          <h2 className="mt-1 text-2xl font-normal tracking-tight text-slate-900">
            Usuários &amp; Controle de Acessos
          </h2>
          <p className="text-xs text-slate-500">
            Cada usuário possui acesso individual e isolado aos próprios processos e documentos
            conforme a OAB configurada no cadastro inicial.
          </p>
        </div>

        <Button
          type="button"
          data-testid="btn-master-new-user"
          onClick={() => {
            setNewPassword(generateReadablePassword());
            setCreateOpen(true);
          }}
          className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
        >
          <UserPlus className="h-4 w-4" />
          Cadastrar Novo Usuário
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-[11px] font-semibold uppercase text-slate-500">
              Total Cadastrados
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-950">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[11px] font-semibold uppercase text-emerald-700">
              Acessos Ativos
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-700">{stats.active}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[11px] font-semibold uppercase text-rose-700">
              Desativados
            </div>
            <div className="mt-1 text-2xl font-bold text-rose-700">{stats.inactive}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[11px] font-semibold uppercase text-sky-700">
              Com OAB Vinculada
            </div>
            <div className="mt-1 text-2xl font-bold text-[#0077cc]">{stats.withOab}</div>
          </CardContent>
        </Card>
      </div>

      {feedback && (
        <div
          data-testid="master-users-feedback"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback.msg}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Filtros + Listagem de Usuários */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Users className="h-4 w-4 text-[#0088e8]" />
                Usuários Cadastrados ({filtered.length})
              </CardTitle>
              <CardDescription>
                Visualize OAB vinculada, resete senhas e ative/desative acessos em tempo real.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar nome, e-mail ou OAB"
                  className="h-9 rounded-lg border border-slate-200 pr-3 pl-8 text-xs focus:border-[#0088e8] focus:outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")
                }
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
              >
                <option value="ALL">Todos</option>
                <option value="ACTIVE">Somente Ativos</option>
                <option value="INACTIVE">Somente Desativados</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5 text-xs">
          {filtered.map((user) => {
            const isRootMaster = user.id === "user-master";
            return (
              <div
                key={user.id}
                data-testid={`user-row-${user.username}`}
                className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                  user.active
                    ? "border-slate-200 bg-white"
                    : "border-rose-200 bg-rose-50/40"
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-950">
                      {user.displayName}
                    </span>
                    <Badge variant={user.role === "MASTER" ? "info" : "secondary"}>
                      {user.role === "MASTER" ? "MASTER" : "ADVOGADO"}
                    </Badge>
                    <Badge variant={user.active ? "success" : "destructive"}>
                      {user.active ? "ATIVO" : "DESATIVADO"}
                    </Badge>
                    {user.oabNumber ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0077cc]">
                        {user.oabVerified && (
                          <ShieldCheck className="h-3 w-3 text-emerald-600" />
                        )}
                        OAB/{user.oabUf || "BR"} {user.oabNumber}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">OAB ainda não configurada</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                    <span className="font-mono">{user.email}</span>
                    {user.oabVerifiedName && (
                      <span>
                        · Nome OAB confirmado: <strong>{user.oabVerifiedName}</strong>
                      </span>
                    )}
                    <span>
                      · Último acesso:{" "}
                      {user.lastLoginAt ? formatDateTimeBr(user.lastLoginAt) : "Nunca acessou"}
                    </span>
                  </div>
                </div>

                {/* Ações do Master */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid={`btn-reset-pw-${user.username}`}
                    onClick={() => {
                      setResetTarget(user);
                      setResetPasswordVal(generateReadablePassword());
                      setCopiedCreds(false);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                    Resetar Senha
                  </button>

                  {!isRootMaster && (
                    <button
                      type="button"
                      data-testid={`btn-toggle-active-${user.username}`}
                      onClick={() => handleToggleActive(user)}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold cursor-pointer ${
                        user.active
                          ? "border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100"
                          : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      }`}
                    >
                      {user.active ? (
                        <>
                          <UserX className="h-3.5 w-3.5" />
                          Desativar Acesso
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5" />
                          Ativar Acesso
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* ================================================================= */}
      {/* MODAL: CADASTRAR NOVO USUÁRIO                                     */}
      {/* ================================================================= */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Cadastrar Novo Usuário"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-[#0088e8]" />
                <h3 className="text-base font-bold text-slate-950">Cadastrar Novo Usuário</h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  data-testid="new-user-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex.: Dra. Ana Beatriz Costa"
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  E-mail de Acesso *
                </label>
                <input
                  type="email"
                  data-testid="new-user-email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="ana.costa@escritorio.adv.br"
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Senha Inicial *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    data-testid="new-user-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mínimo 4 caracteres"
                    className="h-10 flex-1 rounded-lg border border-slate-300 px-3 font-mono text-sm"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setNewPassword(generateReadablePassword())}
                    title="Gerar senha automática"
                    className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Gerar
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Perfil</label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  >
                    <option value="ADVOGADO">Advogado(a) (Individual)</option>
                    <option value="MASTER">Administrador Master</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    OAB Inicial (opcional)
                  </label>
                  <input
                    type="text"
                    value={newOabNumber}
                    onChange={(e) => setNewOabNumber(e.target.value)}
                    placeholder="Ex.: 148359"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs"
                  />
                </div>
              </div>

              {newOabNumber.trim() && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Estado (UF) da OAB Inicial
                  </label>
                  <select
                    value={newOabUf}
                    onChange={(e) => setNewOabUf(e.target.value as BrazilianUf)}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  >
                    {BRAZILIAN_STATES.map((st) => (
                      <option key={st.uf} value={st.uf}>
                        {st.uf} — {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <p className="rounded-lg bg-sky-50 p-2.5 text-[11px] text-sky-900">
                No primeiro login, este usuário passará pela verificação individual da própria OAB e
                terá acesso exclusivo aos seus processos e documentos.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  data-testid="new-user-submit"
                  className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
                >
                  <Plus className="h-4 w-4" />
                  Criar Usuário
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: RESETAR SENHA DO USUÁRIO                                   */}
      {/* ================================================================= */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Resetar Senha de Usuário"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-amber-600" />
                <h3 className="text-base font-bold text-slate-950">Resetar Senha</h3>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmResetPassword} className="space-y-3 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="font-bold text-slate-900">{resetTarget.displayName}</div>
                <div className="font-mono text-[11px] text-slate-500">{resetTarget.email}</div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Nova Senha *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    data-testid="reset-password-input"
                    value={resetPasswordVal}
                    onChange={(e) => setResetPasswordVal(e.target.value)}
                    placeholder="Digite a nova senha"
                    className="h-10 flex-1 rounded-lg border border-slate-300 px-3 font-mono text-sm"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(
                        `Login: ${resetTarget.email}\nNova senha: ${resetPasswordVal}`
                      );
                      setCopiedCreds(true);
                      setTimeout(() => setCopiedCreds(false), 2000);
                    }}
                    className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedCreds ? "Copiado!" : "Copiar"}
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  data-testid="reset-password-submit"
                  className="bg-amber-600 border-amber-600 hover:bg-amber-700"
                >
                  Confirmar Nova Senha
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
