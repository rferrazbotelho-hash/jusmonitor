"use client";

import { normalizeOabNumber, type BrazilianUf } from "@jusmonitor/shared";

export type UserRole = "MASTER" | "ADVOGADO";

export interface AuthSession {
  userId: string;
  username: string;
  email: string;
  role: UserRole;
  displayName: string;
  loggedInAt: string;
}

export interface PublicUserAccount {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  oabNumber: string;
  oabUf: BrazilianUf | "";
  oabVerifiedName: string;
  oabVerified: boolean;
  oabConfigured: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  passwordResetAt: string | null;
}

interface StoredAccount extends PublicUserAccount {
  passwordHash: string;
}

const SESSION_KEY = "jusmonitor_auth_session_v2";
const ACCOUNTS_KEY = "jusmonitor_auth_accounts_v2";
const MASTER_USER_ID = "user-master";

function hashSecret(input: string): string {
  // Hash determinístico para autenticação local (nunca armazena senha em texto puro)
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const salted = `jusmonitor::v2::${input}`;
  for (let i = 0; i < salted.length; i++) {
    const c = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ (c + i), 2654435761);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

function makeUserId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `user-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `user-${Math.random().toString(36).slice(2, 10)}`;
}

function createMasterAccount(): StoredAccount {
  return {
    id: MASTER_USER_ID,
    username: "master",
    email: "master@jusmonitor.local",
    displayName: "Usuário Master",
    role: "MASTER",
    active: true,
    passwordHash: hashSecret("master"),
    oabNumber: "",
    oabUf: "MG",
    oabVerifiedName: "",
    oabVerified: false,
    oabConfigured: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    lastLoginAt: null,
    passwordResetAt: null,
  };
}

function toPublicAccount(acc: StoredAccount): PublicUserAccount {
  const { passwordHash: _ignored, ...pub } = acc;
  return pub;
}

function loadAccounts(): StoredAccount[] {
  if (typeof window === "undefined") return [createMasterAccount()];
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredAccount[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const hasMaster = parsed.some((a) => a.id === MASTER_USER_ID || a.username === "master");
        const normalized = parsed.map((a) => ({
          ...createMasterAccount(),
          ...a,
          id: a.id || (a.username === "master" ? MASTER_USER_ID : makeUserId()),
          active: typeof a.active === "boolean" ? a.active : true,
        }));
        return hasMaster ? normalized : [createMasterAccount(), ...normalized];
      }
    }
  } catch {
    // fallback
  }
  const initial = [createMasterAccount()];
  saveAccounts(initial);
  return initial;
}

function saveAccounts(accounts: StoredAccount[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage quota
  }
}

function saveSession(session: AuthSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export const authService = {
  getSession(): AuthSession | null {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthSession;
      if (!parsed?.userId) return null;

      // Valida se a conta ainda existe e continua ATIVA
      const accounts = loadAccounts();
      const account = accounts.find((a) => a.id === parsed.userId);
      if (!account || !account.active) {
        window.localStorage.removeItem(SESSION_KEY);
        return null;
      }

      return {
        ...parsed,
        role: account.role,
        displayName: account.displayName,
        email: account.email,
        username: account.username,
      };
    } catch {
      return null;
    }
  },

  getCurrentUserAccount(): PublicUserAccount | null {
    const session = this.getSession();
    if (!session) return null;
    const acc = loadAccounts().find((a) => a.id === session.userId);
    return acc ? toPublicAccount(acc) : null;
  },

  login(
    identifierRaw: string,
    password: string
  ): { ok: true; session: AuthSession } | { ok: false; error: string } {
    const identifier = identifierRaw.trim().toLowerCase();
    if (!identifier || !password) {
      return { ok: false, error: "Informe o e-mail (ou usuário) e a senha." };
    }

    const accounts = loadAccounts();
    const match = accounts.find(
      (a) =>
        a.username.toLowerCase() === identifier ||
        a.email.toLowerCase() === identifier
    );

    if (!match || match.passwordHash !== hashSecret(password)) {
      return {
        ok: false,
        error:
          "Credenciais inválidas. Verifique seu e-mail/usuário e senha (ou use master / master).",
      };
    }

    if (!match.active) {
      return {
        ok: false,
        error:
          "Seu acesso foi desativado pelo Usuário Master. Solicite a reativação ao administrador.",
      };
    }

    const nowIso = new Date().toISOString();
    match.lastLoginAt = nowIso;
    saveAccounts(accounts);

    const session: AuthSession = {
      userId: match.id,
      username: match.username,
      email: match.email,
      role: match.role,
      displayName: match.displayName,
      loggedInAt: nowIso,
    };
    saveSession(session);
    return { ok: true, session };
  },

  register(params: {
    email: string;
    password: string;
    displayName?: string;
  }): { ok: true; session: AuthSession } | { ok: false; error: string } {
    const email = params.email.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return { ok: false, error: "Informe um endereço de e-mail válido." };
    }
    if (!params.password || params.password.length < 4) {
      return { ok: false, error: "A senha deve ter no mínimo 4 caracteres." };
    }

    const accounts = loadAccounts();
    if (
      accounts.some(
        (a) => a.email.toLowerCase() === email || a.username.toLowerCase() === email
      )
    ) {
      return {
        ok: false,
        error: "Este e-mail já está cadastrado. Faça login para entrar.",
      };
    }

    const nowIso = new Date().toISOString();
    const newAcc: StoredAccount = {
      id: makeUserId(),
      username: email,
      email,
      displayName: params.displayName?.trim() || email.split("@")[0],
      role: "ADVOGADO",
      active: true,
      passwordHash: hashSecret(params.password),
      oabNumber: "",
      oabUf: "MG",
      oabVerifiedName: "",
      oabVerified: false,
      oabConfigured: false,
      createdAt: nowIso,
      lastLoginAt: nowIso,
      passwordResetAt: null,
    };
    saveAccounts([...accounts, newAcc]);

    const session: AuthSession = {
      userId: newAcc.id,
      username: newAcc.username,
      email: newAcc.email,
      role: newAcc.role,
      displayName: newAcc.displayName,
      loggedInAt: nowIso,
    };
    saveSession(session);
    return { ok: true, session };
  },

  logout(): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  },

  // =========================================================================
  // CONTROLE DE ACESSOS DO USUÁRIO MASTER
  // =========================================================================

  listUsers(): PublicUserAccount[] {
    return loadAccounts().map(toPublicAccount);
  },

  adminCreateUser(params: {
    displayName: string;
    email: string;
    password: string;
    role?: UserRole;
    oabNumber?: string;
    oabUf?: BrazilianUf | "";
    active?: boolean;
  }): { ok: true; user: PublicUserAccount } | { ok: false; error: string } {
    const session = this.getSession();
    if (!session || session.role !== "MASTER") {
      return { ok: false, error: "Apenas o Usuário Master pode cadastrar novos usuários." };
    }

    const email = params.email.trim().toLowerCase();
    const displayName = params.displayName.trim();
    if (!displayName) {
      return { ok: false, error: "Informe o nome do usuário." };
    }
    if (!email || !email.includes("@")) {
      return { ok: false, error: "Informe um e-mail válido para acesso." };
    }
    if (!params.password || params.password.length < 4) {
      return { ok: false, error: "A senha inicial deve ter no mínimo 4 caracteres." };
    }

    const accounts = loadAccounts();
    if (
      accounts.some(
        (a) => a.email.toLowerCase() === email || a.username.toLowerCase() === email
      )
    ) {
      return { ok: false, error: "Já existe um usuário cadastrado com este e-mail." };
    }

    const nowIso = new Date().toISOString();
    const cleanOab = params.oabNumber ? normalizeOabNumber(params.oabNumber) : "";
    const newAcc: StoredAccount = {
      id: makeUserId(),
      username: email,
      email,
      displayName,
      role: params.role ?? "ADVOGADO",
      active: params.active ?? true,
      passwordHash: hashSecret(params.password),
      oabNumber: cleanOab,
      oabUf: params.oabUf || "MG",
      oabVerifiedName: "",
      oabVerified: false,
      oabConfigured: false, // O próprio usuário confirma sua OAB e nome no 1º acesso
      createdAt: nowIso,
      lastLoginAt: null,
      passwordResetAt: null,
    };

    saveAccounts([...accounts, newAcc]);
    return { ok: true, user: toPublicAccount(newAcc) };
  },

  adminResetPassword(
    userId: string,
    newPassword: string
  ): { ok: true; user: PublicUserAccount } | { ok: false; error: string } {
    const session = this.getSession();
    if (!session || session.role !== "MASTER") {
      return { ok: false, error: "Apenas o Usuário Master pode resetar senhas." };
    }
    if (!newPassword || newPassword.length < 4) {
      return { ok: false, error: "A nova senha deve ter no mínimo 4 caracteres." };
    }

    const accounts = loadAccounts();
    const target = accounts.find((a) => a.id === userId);
    if (!target) {
      return { ok: false, error: "Usuário não encontrado." };
    }

    target.passwordHash = hashSecret(newPassword);
    target.passwordResetAt = new Date().toISOString();
    saveAccounts(accounts);
    return { ok: true, user: toPublicAccount(target) };
  },

  adminSetUserActive(
    userId: string,
    active: boolean
  ): { ok: true; user: PublicUserAccount } | { ok: false; error: string } {
    const session = this.getSession();
    if (!session || session.role !== "MASTER") {
      return { ok: false, error: "Apenas o Usuário Master pode ativar ou desativar usuários." };
    }
    if (userId === MASTER_USER_ID && !active) {
      return {
        ok: false,
        error: "A conta principal Master não pode ser desativada para evitar bloqueio total.",
      };
    }

    const accounts = loadAccounts();
    const target = accounts.find((a) => a.id === userId);
    if (!target) {
      return { ok: false, error: "Usuário não encontrado." };
    }

    target.active = active;
    saveAccounts(accounts);
    return { ok: true, user: toPublicAccount(target) };
  },

  updateUserOabMetadata(
    userId: string,
    patch: {
      oabNumber: string;
      oabUf: BrazilianUf | "";
      oabVerifiedName?: string;
      oabVerified?: boolean;
      oabConfigured?: boolean;
    }
  ): void {
    const accounts = loadAccounts();
    const target = accounts.find((a) => a.id === userId);
    if (!target) return;
    target.oabNumber = normalizeOabNumber(patch.oabNumber);
    target.oabUf = patch.oabUf;
    if (patch.oabVerifiedName !== undefined) {
      target.oabVerifiedName = patch.oabVerifiedName;
    }
    if (patch.oabVerified !== undefined) {
      target.oabVerified = patch.oabVerified;
    }
    if (patch.oabConfigured !== undefined) {
      target.oabConfigured = patch.oabConfigured;
    }
    saveAccounts(accounts);
  },
};
