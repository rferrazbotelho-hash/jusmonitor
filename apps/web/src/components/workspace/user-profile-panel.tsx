"use client";

import { useState } from "react";
import type { AuthSession } from "@/lib/auth-client";
import type { WorkspaceProfile } from "@/lib/api-client";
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
  Building2,
  CheckCircle2,
  Mail,
  MessageCircle,
  Phone,
  Save,
  Scale,
  ShieldCheck,
  UserCircle2,
} from "lucide-react";

export function UserProfilePanel({
  session,
  profile,
  activeOabLabel,
  onSaveProfile,
  onOpenOabModal,
  onGoToWhatsapp,
}: {
  session: AuthSession;
  profile: WorkspaceProfile;
  activeOabLabel: string;
  onSaveProfile: (patch: Partial<WorkspaceProfile>) => Promise<void>;
  onOpenOabModal: () => void;
  onGoToWhatsapp: () => void;
}) {
  const [lawyerName, setLawyerName] = useState(profile.lawyerName || session.displayName || "");
  const [officeName, setOfficeName] = useState(profile.officeName || "");
  const [email, setEmail] = useState(profile.email || session.email || "");
  const [notificationEmail, setNotificationEmail] = useState(
    profile.notificationEmail || profile.email || session.email || ""
  );
  const [contactPhone, setContactPhone] = useState(profile.contactPhone || "");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    try {
      await onSaveProfile({
        lawyerName: lawyerName.trim() || session.displayName,
        officeName: officeName.trim() || "Escritório de Advocacia",
        email: email.trim() || session.email,
        notificationEmail: notificationEmail.trim() || email.trim() || session.email,
        contactPhone: contactPhone.trim(),
      });
      setSavedNotice("Dados do usuário atualizados com sucesso!");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="user-profile-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-normal tracking-tight text-slate-900">Usuário</h2>
          <p className="text-xs text-slate-500">
            Dados pessoais, telefone de contato e e-mail usados nas integrações de Agenda, Contatos,
            Alertas e WhatsApp.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={session.role === "MASTER" ? "info" : "secondary"}>
            Perfil: {session.role}
          </Badge>
          {activeOabLabel && (
            <Badge variant={profile.oabVerified ? "success" : "outline"}>
              <Scale className="h-3 w-3" />
              {activeOabLabel}
            </Badge>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserCircle2 className="h-5 w-5 text-[#0088e8]" />
              Dados do Usuário
            </CardTitle>
            <CardDescription>
              Mantenha seu telefone e e-mail atualizados para receber compromissos da agenda e
              alertas automaticamente.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Nome Completo *</label>
                  <input
                    type="text"
                    data-testid="user-profile-name"
                    value={lawyerName}
                    onChange={(e) => setLawyerName(e.target.value)}
                    placeholder="Ex.: Dr. João Silva"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-[#0088e8] focus:outline-none"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Escritório / Sociedade</label>
                  <input
                    type="text"
                    data-testid="user-profile-office"
                    value={officeName}
                    onChange={(e) => setOfficeName(e.target.value)}
                    placeholder="Ex.: Silva & Associados Advocacia"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-[#0088e8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="flex items-center gap-1 font-semibold text-slate-700">
                    <Phone className="h-3.5 w-3.5 text-[#0088e8]" />
                    Telefone de Contato *
                  </label>
                  <input
                    type="tel"
                    data-testid="user-profile-phone"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="(31) 99999-0000"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-[#0088e8] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="flex items-center gap-1 font-semibold text-slate-700">
                    <Mail className="h-3.5 w-3.5 text-[#0088e8]" />
                    E-mail Principal *
                  </label>
                  <input
                    type="email"
                    data-testid="user-profile-email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="advogado@escritorio.com.br"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-[#0088e8] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="flex items-center gap-1 font-semibold text-slate-700">
                  <Mail className="h-3.5 w-3.5 text-emerald-600" />
                  E-mail para Recebimento Automático (Agenda, Google/iCloud e Alertas)
                </label>
                <input
                  type="email"
                  data-testid="user-profile-notif-email"
                  value={notificationEmail}
                  onChange={(e) => setNotificationEmail(e.target.value)}
                  placeholder="agenda@escritorio.com.br"
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-[#0088e8] focus:outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  Usado como destinatário padrão ao gerar compromissos na Agenda e ao disparar
                  alertas por e-mail.
                </p>
              </div>

              {savedNotice && (
                <div
                  data-testid="user-profile-saved-notice"
                  className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-800"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {savedNotice}
                </div>
              )}

              <Button
                type="submit"
                data-testid="user-profile-save-btn"
                disabled={saving}
                className="w-full sm:w-auto bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
              >
                <Save className="h-4 w-4" />
                {saving ? "Salvando..." : "Salvar Dados do Usuário"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="lg:col-span-5 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Resumo da Conta &amp; OAB
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Login / Usuário:</span>
                  <strong className="text-slate-900">{session.username}</strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">E-mail ativo:</span>
                  <strong className="text-slate-900 truncate">{profile.email}</strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Telefone:</span>
                  <strong className="text-slate-900">
                    {profile.contactPhone || "Não informado"}
                  </strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Inscrição OAB:</span>
                  <strong className="text-slate-900">{activeOabLabel || "Não vinculada"}</strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Escritório:</span>
                  <strong className="text-slate-900 flex items-center gap-1">
                    <Building2 className="h-3 w-3 text-slate-400" />
                    {profile.officeName || "—"}
                  </strong>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={onOpenOabModal} className="flex-1">
                  <Scale className="h-3.5 w-3.5" />
                  Configurar / Validar OAB
                </Button>
                <Button size="sm" variant="outline" onClick={onGoToWhatsapp} className="flex-1">
                  <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                  Configurar WhatsApp
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="border-sky-200 bg-sky-50/40">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-sky-900">
                Status das Integrações Pessoais
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-xs text-sky-950">
              <div className="flex items-center justify-between">
                <span>Google Agenda &amp; Contatos</span>
                <Badge variant={profile.syncConfig.googleCalendarEnabled ? "success" : "secondary"}>
                  {profile.syncConfig.googleCalendarEnabled ? "Ativo" : "Inativo"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>iPhone iCloud (.ics / vCard)</span>
                <Badge variant={profile.syncConfig.icloudEnabled ? "success" : "secondary"}>
                  {profile.syncConfig.icloudEnabled ? "Ativo" : "Inativo"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>Google Drive Backup</span>
                <Badge variant={profile.syncConfig.googleDriveEnabled ? "success" : "secondary"}>
                  {profile.syncConfig.googleDriveEnabled ? "Ativo" : "Opcional"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>WhatsApp Clientes &amp; Agenda</span>
                <Badge
                  variant={profile.whatsappConfig.contactNumber ? "success" : "warning"}
                >
                  {profile.whatsappConfig.contactNumber
                    ? profile.whatsappConfig.contactNumber
                    : "Pendente"}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
