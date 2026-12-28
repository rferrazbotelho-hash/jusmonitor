"use client";

import { useState } from "react";
import type { WhatsappConfig, WorkspaceProfile } from "@/lib/api-client";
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
  MessageCircle,
  Save,
  Send,
  Smartphone,
} from "lucide-react";

export function WhatsappConfigPanel({
  profile,
  onSaveWhatsappConfig,
}: {
  profile: WorkspaceProfile;
  onSaveWhatsappConfig: (config: WhatsappConfig) => Promise<void>;
}) {
  const current = profile.whatsappConfig;
  const [enabled, setEnabled] = useState(current.enabled);
  const [contactName, setContactName] = useState(current.contactName || profile.lawyerName || "");
  const [contactNumber, setContactNumber] = useState(
    current.contactNumber || profile.contactPhone || ""
  );
  const [signature, setSignature] = useState(current.signature);
  const [autoAttachSignature, setAutoAttachSignature] = useState(current.autoAttachSignature);
  const [clientTemplate, setClientTemplate] = useState(current.clientTemplate);
  const [agendaTemplate, setAgendaTemplate] = useState(current.agendaTemplate);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const draftConfig: WhatsappConfig = {
    enabled,
    contactName: contactName.trim(),
    contactNumber: contactNumber.trim(),
    signature: signature.trim(),
    autoAttachSignature,
    clientTemplate,
    agendaTemplate,
    shareLog: current.shareLog ?? [],
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    try {
      await onSaveWhatsappConfig(draftConfig);
      setSavedNotice(
        "Configuração de WhatsApp salva! Todos os botões de compartilhamento em Agenda, Contatos e Alertas já usam este contato."
      );
    } finally {
      setSaving(false);
    }
  };

  const testShare = buildWhatsappShareUrl(draftConfig, {
    targetType: "AGENDA",
    recipientName: contactName || profile.lawyerName,
    title: "Teste de integração JusMonitor WhatsApp",
    dateTimeBr: new Date().toLocaleString("pt-BR"),
    location: "Configuração validada com sucesso",
    cnjNumber: "Integração Ativa",
  });

  return (
    <div className="space-y-5" data-testid="whatsapp-config-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-normal tracking-tight text-slate-900">WhatsApp</h2>
          <p className="text-xs text-slate-500">
            Configure o contato oficial de WhatsApp para atendimento a clientes e lembretes da
            agenda jurídica.
          </p>
        </div>
        <Badge variant={enabled && contactNumber ? "success" : "warning"}>
          <MessageCircle className="h-3.5 w-3.5" />
          {enabled && contactNumber ? "WhatsApp Configurado" : "Aguardando Número"}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7 border-emerald-200/80">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-emerald-950">
              <MessageCircle className="h-5 w-5 text-emerald-600" />
              Contato Oficial de WhatsApp (Clientes &amp; Agenda)
            </CardTitle>
            <CardDescription>
              Este número é utilizado automaticamente ao compartilhar compromissos da Agenda,
              dados de Contatos e Alertas de processos.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <label className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 cursor-pointer">
                <div>
                  <div className="font-semibold text-emerald-950">
                    Ativar compartilhamento via WhatsApp no aplicativo
                  </div>
                  <div className="text-[11px] text-emerald-800">
                    Exibe e habilita o botão WhatsApp em Agenda, Contatos e Alertas.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">
                    Nome do Contato / Setor WhatsApp *
                  </label>
                  <input
                    type="text"
                    data-testid="whatsapp-contact-name"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Ex.: Atendimento / Secretaria Jurídica"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-emerald-600 focus:outline-none"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="flex items-center gap-1 font-semibold text-slate-700">
                    <Smartphone className="h-3.5 w-3.5 text-emerald-600" />
                    Número WhatsApp (DDD + Número) *
                  </label>
                  <input
                    type="tel"
                    data-testid="whatsapp-contact-number"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    placeholder="(31) 99999-0000"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-emerald-600 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">
                  Assinatura automática nas mensagens
                </label>
                <input
                  type="text"
                  value={signature}
                  onChange={(e) => setSignature(e.target.value)}
                  placeholder="Ex.: Dr(a). Nome · Escritório de Advocacia"
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-emerald-600 focus:outline-none"
                />
                <label className="mt-1 inline-flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoAttachSignature}
                    onChange={(e) => setAutoAttachSignature(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  Anexar assinatura automaticamente em todo compartilhamento
                </label>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">
                  Modelo de Mensagem para Clientes (Contatos &amp; Processos)
                </label>
                <textarea
                  rows={4}
                  value={clientTemplate}
                  onChange={(e) => setClientTemplate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-emerald-600 focus:outline-none"
                />
                <p className="text-[10px] text-slate-500">
                  Variáveis disponíveis: <code>{"{nome}"}</code>, <code>{"{titulo}"}</code>,{" "}
                  <code>{"{data}"}</code>, <code>{"{cnj}"}</code>, <code>{"{assinatura}"}</code>
                </p>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">
                  Modelo de Mensagem para Agenda (Audiências &amp; Compromissos)
                </label>
                <textarea
                  rows={4}
                  value={agendaTemplate}
                  onChange={(e) => setAgendaTemplate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-emerald-600 focus:outline-none"
                />
                <p className="text-[10px] text-slate-500">
                  Variáveis disponíveis: <code>{"{nome}"}</code>, <code>{"{titulo}"}</code>,{" "}
                  <code>{"{data}"}</code>, <code>{"{local}"}</code>, <code>{"{cnj}"}</code>
                </p>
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

              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  data-testid="whatsapp-save-btn"
                  disabled={saving}
                  className="bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Salvando..." : "Salvar Configuração WhatsApp"}
                </Button>
                {contactNumber.trim() && (
                  <a
                    href={testShare.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Testar Envio no WhatsApp
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="lg:col-span-5 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Pré-visualização da Mensagem</CardTitle>
              <CardDescription>
                Exemplo real que será aberto no WhatsApp Web ou App do celular.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-xl border border-emerald-200 bg-[#e7ffdb] p-3.5 text-xs text-slate-800 whitespace-pre-line shadow-inner">
                {testShare.message}
              </div>
              <div className="mt-2 text-[11px] text-slate-500">
                Destino padrão da agenda:{" "}
                <strong>{testShare.digits ? `+${testShare.digits}` : "Informe o número ao lado"}</strong>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <History className="h-4 w-4 text-slate-600" />
                Histórico de Compartilhamentos ({current.shareLog.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {current.shareLog.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-slate-400">
                  Nenhum compartilhamento via WhatsApp registrado ainda.
                </div>
              ) : (
                current.shareLog.slice(0, 8).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="info">{item.targetType}</Badge>
                      <span className="text-[10px] text-slate-400">
                        {formatDateTimeBr(item.sharedAt)}
                      </span>
                    </div>
                    <div className="font-semibold text-slate-800">{item.recipientLabel}</div>
                    <div className="truncate text-[11px] text-slate-600">{item.preview}</div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
