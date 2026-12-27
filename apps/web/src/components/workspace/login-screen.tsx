"use client";

import { useState } from "react";
import { authService, type AuthSession } from "@/lib/auth-client";
import { Lock, Mail, Scale, ShieldCheck, UserCheck } from "lucide-react";

interface LoginScreenProps {
  onAuthenticated: (session: AuthSession) => void;
}

export function LoginScreen({ onAuthenticated }: LoginScreenProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "login") {
      const res = authService.login(identifier, password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.session);
      return;
    }

    const res = authService.register({
      email: identifier,
      password,
      displayName,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onAuthenticated(res.session);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f5f7fa] px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        {/* Marca */}
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#0088e8] text-white shadow-sm">
            <Scale className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-2xl font-light tracking-tight text-slate-800">
            jus<strong className="font-bold text-slate-950">monitor</strong>
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Suíte Jurídica Nacional · 93 Tribunais CNJ · Modo Anti-Ciência
          </p>
        </div>

        {/* Card de Login / Cadastro */}
        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <div className="mb-5 grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`rounded-md py-2 transition-colors cursor-pointer ${
                mode === "login"
                  ? "bg-white text-slate-950 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`rounded-md py-2 transition-colors cursor-pointer ${
                mode === "register"
                  ? "bg-white text-slate-950 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Criar conta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {mode === "register" && (
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Nome (opcional)
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ex.: Dra. Camila Duarte"
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#0088e8] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="login-identifier"
                className="mb-1 block font-semibold text-slate-700"
              >
                {mode === "login" ? "E-mail ou Usuário" : "E-mail"}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                <input
                  id="login-identifier"
                  data-testid="login-identifier"
                  type={mode === "register" ? "email" : "text"}
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={mode === "login" ? "master ou seu@email.com.br" : "seu@email.com.br"}
                  className="h-10 w-full rounded-lg border border-slate-300 pr-3 pl-9 text-sm focus:border-[#0088e8] focus:outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1 block font-semibold text-slate-700"
              >
                Senha
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                <input
                  id="login-password"
                  data-testid="login-password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  className="h-10 w-full rounded-lg border border-slate-300 pr-3 pl-9 text-sm focus:border-[#0088e8] focus:outline-none"
                  required
                />
              </div>
            </div>

            {error && (
              <div
                data-testid="login-error"
                className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-red-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              data-testid="login-submit"
              className="h-11 w-full rounded-lg bg-[#0088e8] text-xs font-bold tracking-wider text-white uppercase hover:bg-[#0077cc] cursor-pointer shadow-xs"
            >
              {mode === "login" ? "ENTRAR NO JUSMONITOR" : "CADASTRAR E ENTRAR"}
            </button>
          </form>

          {mode === "login" && (
            <div className="mt-5 rounded-lg border border-sky-200 bg-sky-50/70 p-3 text-[11px] text-sky-950">
              <div className="flex items-center gap-1.5 font-semibold">
                <UserCheck className="h-3.5 w-3.5 text-[#0088e8]" />
                Acesso Master disponível
              </div>
              <div className="mt-0.5 text-slate-700">
                Usuário: <code className="rounded bg-white px-1 font-semibold">master</code> ·
                Senha: <code className="rounded bg-white px-1 font-semibold">master</code>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          Trava Anti-Ciência (`READ_ONLY_SAFE_MODE = true`) · Motor Determinístico de Prazos
        </div>
      </div>
    </div>
  );
}
