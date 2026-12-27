"use client";

export interface AuthSession {
  username: string;
  email: string;
  role: "MASTER" | "ADVOGADO";
  displayName: string;
  loggedInAt: string;
}

interface StoredAccount {
  identifier: string; // e-mail ou username
  passwordHash: string;
  displayName: string;
  role: "MASTER" | "ADVOGADO";
}

const SESSION_KEY = "jusmonitor_auth_session_v1";
const ACCOUNTS_KEY = "jusmonitor_auth_accounts_v1";

function hashSecret(input: string): string {
  // Hash determinístico leve para autenticação local no navegador (sem armazenar senha em texto puro)
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const salted = `jusmonitor::v1::${input}`;
  for (let i = 0; i < salted.length; i++) {
    const c = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ (c + i), 2654435761);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

const MASTER_ACCOUNT: StoredAccount = {
  identifier: "master",
  passwordHash: hashSecret("master"),
  displayName: "Usuário Master",
  role: "MASTER",
};

function loadAccounts(): StoredAccount[] {
  if (typeof window === "undefined") return [MASTER_ACCOUNT];
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredAccount[];
      if (Array.isArray(parsed)) {
        const hasMaster = parsed.some((a) => a.identifier === "master");
        return hasMaster ? parsed : [MASTER_ACCOUNT, ...parsed];
      }
    }
  } catch {
    // ignore
  }
  return [MASTER_ACCOUNT];
}

function saveAccounts(accounts: StoredAccount[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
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
      return JSON.parse(raw) as AuthSession;
    } catch {
      return null;
    }
  },

  login(identifierRaw: string, password: string): { ok: true; session: AuthSession } | { ok: false; error: string } {
    const identifier = identifierRaw.trim().toLowerCase();
    if (!identifier || !password) {
      return { ok: false, error: "Informe o e-mail (ou usuário) e a senha." };
    }

    const accounts = loadAccounts();
    const match = accounts.find((a) => a.identifier.toLowerCase() === identifier);
    if (!match || match.passwordHash !== hashSecret(password)) {
      return {
        ok: false,
        error: "Credenciais inválidas. Verifique seu e-mail/usuário e senha (ou use master / master).",
      };
    }

    const session: AuthSession = {
      username: match.identifier,
      email: match.identifier.includes("@") ? match.identifier : `${match.identifier}@jusmonitor.local`,
      role: match.role,
      displayName: match.displayName,
      loggedInAt: new Date().toISOString(),
    };

    try {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // ignore
    }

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
    if (accounts.some((a) => a.identifier.toLowerCase() === email)) {
      return { ok: false, error: "Este e-mail já está cadastrado. Faça login para entrar." };
    }

    const newAcc: StoredAccount = {
      identifier: email,
      passwordHash: hashSecret(params.password),
      displayName: params.displayName?.trim() || email.split("@")[0],
      role: "ADVOGADO",
    };
    saveAccounts([...accounts, newAcc]);

    const session: AuthSession = {
      username: email,
      email,
      role: "ADVOGADO",
      displayName: newAcc.displayName,
      loggedInAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // ignore
    }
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
};
