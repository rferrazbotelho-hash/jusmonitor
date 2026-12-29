"use client";

import { useState } from "react";
import { normalizeWhatsappDigits } from "@jusmonitor/shared";
import {
  jusApi,
  type ApiClientRecord,
  type ApiProcessRecord,
  type WhatsappConfig,
  type WorkspaceProfile,
} from "@/lib/api-client";
import { buildWhatsappShareUrl } from "@/lib/sync-integrations";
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
  ExternalLink,
  History,
  Loader2,
  MessageCircle,
  MonitorSmartphone,
  Save,
  Send,
  Settings2,
} from "lucide-react";

export function WhatsappConfigPanel({
  profile,
  clients = [],
  processes = [],
  onSaveWhatsappConfig,
  onLogWhatsappShare,
}: {
  profile: WorkspaceProfile;
  clients?: ApiClientRecord[];
  processes?: ApiProcessRecord[];
  onSaveWhatsappConfig: (config: WhatsappConfig) => Promise<void>;
  onLogWhatsappShare?: (entry: {
    targetType: "CLIENT" | "AGENDA" | "ALERT";
    recipientLabel: string;
    phoneDigits: string;
    preview: string;
  }) => void;
}) {
  const current = profile.whatsappConfig;
  const [activeTab, setActiveTab] = useState<"mensagens" | "config">("mensagens");

  // Composer simplificado (envio interno ou WhatsApp Web)
  const [selectedClientId, setSelectedClientId] = useState("");
  const [targetPhone, setTargetPhone] = useState(current.contactNumber || profile.contactPhone || "");
  const [selectedCnj, setSelectedCnj] = useState("");
  const [composerText, setComposerText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [mirrorNotice, setMirrorNotice] = useState<string | null>(null);

  // Configuração rápida
  const [enabled, setEnabled] = useState(current.enabled);
  const [contactName, setContactName] = useState(current.contactName || profile.lawyerName || "");
  const [contactNumber, setContactNumber] = useState(
    current.contactNumber || profile.contactPhone || ""
  );
  const [signature, setSignature] = useState(current.signature);
  const [autoAttachSignature, setAutoAttachSignature] = useState(current.autoAttachSignature);
  const [apiProvider, setApiProvider] = useState<"DIRECT_WEB" | "META_CLOUD" | "EVOLUTION_API">(
    current.apiProvider ?? "DIRECT_WEB"
  );
  const [metaPhoneNumberId, setMetaPhoneNumberId] = useState(current.metaPhoneNumberId ?? "");
  const [metaAccessToken, setMetaAccessToken] = useState("");
  const [evolutionBaseUrl, setEvolutionBaseUrl] = useState(current.evolutionBaseUrl ?? "");
  const [evolutionInstance, setEvolutionInstance] = useState(current.evolutionInstance ?? "");
  const [evolutionApiKey, setEvolutionApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const selectedClient = clients.find((c) => c.id === selectedClientId) ?? null;

  const draftConfig: WhatsappConfig = {
    ...current,
    enabled,
    contactName: contactName.trim(),
    contactNumber: contactNumber.trim(),
    signature: signature.trim(),
    autoAttachSignature,
    apiProvider,
    metaPhoneNumberId: metaPhoneNumberId.trim() || undefined,
    evolutionBaseUrl: evolutionBaseUrl.trim() || undefined,
    evolutionInstance: evolutionInstance.trim() || undefined,
    shareLog: current.shareLog ?? [],
  };

  const handleOpenMirror = async () => {
    setMirrorNotice(null);
    const desktopRes = await jusApi.openDesktopWhatsappMirror();
    if (desktopRes.opened) {
      setMirrorNotice(desktopRes.notice);
      return;
    }
    // No navegador web: abre janela espelhada lateral acoplada (web.whatsapp.com bloqueia iframe via X-Frame-Options)
    if (typeof window !== "undefined") {
      const width = Math.min(980, Math.round(window.screen.availWidth * 0.55));
      const height = Math.min(760, Math.round(window.screen.availHeight * 0.88));
      const left = Math.max(0, window.screen.availWidth - width - 20);
      window.open(
        "https://web.whatsapp.com/",
        "jusmonitor_whatsapp_mirror",
        `width=${width},height=${height},left=${left},top=40,resizable=yes,scrollbars=yes`
      );
      setMirrorNotice(
        "WhatsApp Web aberto em janela lateral acoplada! Para manter embutido com sessão permanente, use o JusMonitor Desktop (.exe) ou conecte a API interna na aba Configuração."
      );
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendFeedback(null);
    const phoneDigits = normalizeWhatsappDigits(targetPhone || contactNumber);
    const finalMsg =
      autoAttachSignature && signature && !composerText.includes(signature)
        ? `${composerText.trim()}\n\n${signature}`
        : composerText.trim();

    if (!phoneDigits || !finalMsg) {
      setSendFeedback({ ok: false, text: "Informe o número do destinatário e a mensagem." });
      return;
    }

    const recipientLabel = selectedClient?.name || targetPhone || contactName || "WhatsApp";

    // Envio 100% interno via API (Meta Cloud ou Evolution API)
    if (apiProvider === "META_CLOUD" || apiProvider === "EVOLUTION_API") {
      setSending(true);
      try {
        const res = await jusApi.sendWhatsappInternal({
          provider: apiProvider,
          toPhoneDigits: phoneDigits,
          message: finalMsg,
          metaPhoneNumberId: metaPhoneNumberId.trim() || undefined,
          metaAccessToken: metaAccessToken.trim() || undefined,
          evolutionBaseUrl: evolutionBaseUrl.trim() || undefined,
          evolutionInstance: evolutionInstance.trim() || undefined,
          evolutionApiKey: evolutionApiKey.trim() || undefined,
        });
        setSendFeedback({ ok: res.ok, text: res.message });
        if (res.ok) {
          onLogWhatsappShare?.({
            targetType: "CLIENT",
            recipientLabel,
            phoneDigits,
            preview: finalMsg.slice(0, 90),
          });
          setComposerText("");
        }
      } finally {
        setSending(false);
      }
      return;
    }

    // Modo WhatsApp Web Direto (abre conversa pronta no WhatsApp Web)
    const share = buildWhatsappShareUrl(draftConfig, {
      targetType: "CLIENT",
      recipientPhone: phoneDigits,
      recipientName: recipientLabel,
      cnjNumber: selectedCnj || undefined,
      customBody: composerText.trim(),
    });
    if (typeof window !== "undefined") {
      window.open(share.url, "jusmonitor_whatsapp_mirror", "width=980,height=740,resizable=yes");
    }
    onLogWhatsappShare?.({
      targetType: "CLIENT",
      recipientLabel,
      phoneDigits: share.digits,
      preview: share.message.slice(0, 90),
    });
    setSendFeedback({
      ok: true,
      text: `Mensagem pronta aberta na janela do WhatsApp Web para ${recipientLabel}.`,
    });
    setComposerText("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    try {
      await onSaveWhatsappConfig(draftConfig);
      setSavedNotice("Configuração salva! Já ativa em Agenda, Contatos e Alertas.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="whatsapp-config-panel">
      {/* Cabeçalho limpo */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-normal tracking-tight text-slate-900">WhatsApp</h2>
          <p className="text-xs text-slate-500">
            Envie mensagens para clientes e agenda sem perder o foco — via API interna ou espelho
            do WhatsApp Web.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            data-testid="whatsapp-open-mirror-btn"
            onClick={() => void handleOpenMirror()}
            className="bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
          >
            <MonitorSmartphone className="h-4 w-4" />
            Espelhar WhatsApp Web
          </Button>
          <div className="inline-flex rounded-lg bg-slate-200/70 p-1 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("mensagens")}
              className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                activeTab === "mensagens" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
              }`}
            >
              Mensagens
            </button>
            <button
              type="button"
              data-testid="whatsapp-tab-config"
              onClick={() => setActiveTab("config")}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1 font-semibold cursor-pointer ${
                activeTab === "config" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              Configuração &amp; API
            </button>
          </div>
        </div>
      </div>

      {mirrorNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
          {mirrorNotice}
        </div>
      )}

      {/* ABA 1: MENSAGENS RÁPIDAS & ACOMPANHAMENTO INTERNO */}
      {activeTab === "mensagens" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7 border-slate-200/80">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  Enviar Mensagem
                </CardTitle>
                <Badge variant={apiProvider === "DIRECT_WEB" ? "secondary" : "success"}>
                  {apiProvider === "META_CLOUD"
                    ? "API Interna: Meta Cloud"
                    : apiProvider === "EVOLUTION_API"
                      ? "API Interna: Evolution"
                      : "Modo: WhatsApp Web"}
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Escolha um cliente ou digite o número para enviar atualizações de processo ou
                lembretes de agenda.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSendMessage} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">
                      Cliente cadastrado (opcional)
                    </label>
                    <select
                      value={selectedClientId}
                      onChange={(e) => {
                        setSelectedClientId(e.target.value);
                        const cl = clients.find((c) => c.id === e.target.value);
                        if (cl?.phone) setTargetPhone(cl.phone);
                      }}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                    >
                      <option value="">Selecionar cliente ou usar número manual</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.phone})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">
                      Número WhatsApp *
                    </label>
                    <input
                      type="tel"
                      value={targetPhone}
                      onChange={(e) => setTargetPhone(e.target.value)}
                      placeholder="(31) 99999-0000"
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs"
                      required
                    />
                  </div>
                </div>

                {processes.length > 0 && (
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">
                      Vincular processo (opcional)
                    </label>
                    <select
                      value={selectedCnj}
                      onChange={(e) => setSelectedCnj(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                    >
                      <option value="">Sem processo vinculado</option>
                      {processes.map((p) => (
                        <option key={p.id} value={p.cnjNumber}>
                          {p.court} · {p.cnjNumber} — {p.partiesSummary.slice(0, 45)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Modelos rápidos em 1 clique */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setComposerText(
                        `Olá ${selectedClient?.name || "cliente"}, há uma nova atualização no seu processo${
                          selectedCnj ? ` (${selectedCnj})` : ""
                        }. Estamos acompanhando e à disposição.`
                      )
                    }
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    + Andamento de Processo
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setComposerText(
                        `Olá ${selectedClient?.name || "cliente"}, lembrete do nosso compromisso agendado${
                          selectedCnj ? ` referente ao processo ${selectedCnj}` : ""
                        }. Por favor, confirme sua presença.`
                      )
                    }
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    + Lembrete de Agenda
                  </button>
                </div>

                <textarea
                  rows={4}
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  placeholder="Digite sua mensagem..."
                  className="w-full rounded-lg border border-slate-300 p-3 text-xs focus:border-emerald-600 focus:outline-none"
                  required
                />

                {sendFeedback && (
                  <div
                    className={`rounded-lg border p-2.5 text-xs ${
                      sendFeedback.ok
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    {sendFeedback.text}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("config")}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {apiProvider === "DIRECT_WEB"
                      ? "Quer envio 100% interno sem abrir janela? Conecte a API →"
                      : "Gerenciar conexão da API →"}
                  </button>
                  <Button
                    type="submit"
                    disabled={sending}
                    className="bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    {apiProvider === "DIRECT_WEB" ? "Enviar no WhatsApp" : "Enviar via API Interna"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5 border-slate-200/80">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <History className="h-4 w-4 text-slate-500" />
                Histórico Recente ({current.shareLog.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {current.shareLog.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-slate-400">
                  Suas mensagens enviadas pelo JusMonitor aparecerão aqui.
                </div>
              ) : (
                current.shareLog.slice(0, 8).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 truncate">
                        {item.recipientLabel}
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {formatDateTimeBr(item.sharedAt)}
                      </span>
                    </div>
                    <div className="truncate text-[11px] text-slate-600">{item.preview}</div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ABA 2: CONFIGURAÇÃO SIMPLIFICADA (CONTATO + API INTERNA OPCIONAL) */}
      {activeTab === "config" && (
        <Card className="border-slate-200/80 max-w-3xl">
          <CardHeader>
            <CardTitle className="text-base">Configuração do WhatsApp</CardTitle>
            <CardDescription className="text-xs">
              Defina o número do escritório para clientes/agenda e, se desejar, conecte a API
              interna (Meta Cloud ou Evolution API).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Nome do Contato / Setor *</label>
                  <input
                    type="text"
                    data-testid="whatsapp-contact-name"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Ex.: Atendimento Jurídico"
                    className="h-9 w-full rounded-lg border border-slate-300 px-3"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Número WhatsApp *</label>
                  <input
                    type="tel"
                    data-testid="whatsapp-contact-number"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    placeholder="(31) 99999-0000"
                    className="h-9 w-full rounded-lg border border-slate-300 px-3"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Assinatura automática</label>
                <input
                  type="text"
                  value={signature}
                  onChange={(e) => setSignature(e.target.value)}
                  placeholder="Ex.: Dr(a). Nome · Escritório de Advocacia"
                  className="h-9 w-full rounded-lg border border-slate-300 px-3"
                />
                <div className="flex flex-wrap gap-4 pt-1 text-[11px] text-slate-600">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) => setEnabled(e.target.checked)}
                      className="accent-emerald-600"
                    />
                    Ativar botões WhatsApp no app
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoAttachSignature}
                      onChange={(e) => setAutoAttachSignature(e.target.checked)}
                      className="accent-emerald-600"
                    />
                    Incluir assinatura
                  </label>
                </div>
              </div>

              {/* Modo de envio */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="font-semibold text-slate-800">Modo de Conexão</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    [
                      { id: "DIRECT_WEB", label: "WhatsApp Web (Padrão)" },
                      { id: "META_CLOUD", label: "API Oficial Meta Cloud" },
                      { id: "EVOLUTION_API", label: "Evolution API (Interno)" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setApiProvider(opt.id)}
                      className={`rounded-lg border px-3 py-2 text-left font-medium cursor-pointer ${
                        apiProvider === opt.id
                          ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {apiProvider === "META_CLOUD" && (
                  <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={metaPhoneNumberId}
                      onChange={(e) => setMetaPhoneNumberId(e.target.value)}
                      placeholder="Phone Number ID (Meta)"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5"
                    />
                    <input
                      type="password"
                      value={metaAccessToken}
                      onChange={(e) => setMetaAccessToken(e.target.value)}
                      placeholder="Access Token (apenas em memória)"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5"
                    />
                  </div>
                )}

                {apiProvider === "EVOLUTION_API" && (
                  <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-3">
                    <input
                      type="url"
                      value={evolutionBaseUrl}
                      onChange={(e) => setEvolutionBaseUrl(e.target.value)}
                      placeholder="https://sua-evolution-api.com"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5"
                    />
                    <input
                      type="text"
                      value={evolutionInstance}
                      onChange={(e) => setEvolutionInstance(e.target.value)}
                      placeholder="Nome da instância"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5"
                    />
                    <input
                      type="password"
                      value={evolutionApiKey}
                      onChange={(e) => setEvolutionApiKey(e.target.value)}
                      placeholder="API Key (em memória)"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5"
                    />
                  </div>
                )}
              </div>

              {savedNotice && (
                <div
                  data-testid="whatsapp-saved-notice"
                  className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-800"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {savedNotice}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="submit"
                  data-testid="whatsapp-save-btn"
                  disabled={saving}
                  className="bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Salvando..." : "Salvar Configuração"}
                </Button>
                <a
                  href="https://web.whatsapp.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Abrir web.whatsapp.com
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
