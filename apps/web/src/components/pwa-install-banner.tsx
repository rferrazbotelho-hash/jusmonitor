"use client";

import { useEffect, useState } from "react";
import type { DeviceViewportInfo } from "@/hooks/use-device-viewport";
import { Download, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "jusmonitor_pwa_banner_dismissed_v1";

/**
 * Registra o Service Worker (/sw.js) e exibe o botão/banner de instalação do App (PWA)
 * no Android (prompt nativo 1-clique) e no iOS Safari (guia rápido "Adicionar à Tela de Início").
 */
export function PwaInstallBanner({ viewport }: { viewport: DeviceViewportInfo }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(true);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Registra Service Worker para habilitar modo App (PWA)
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // silencioso em ambientes sem suporte a SW
      });
    }

    try {
      setDismissed(window.sessionStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstalled(true);
    }
    setDeferredPrompt(null);
  };

  if (viewport.isStandalonePwa || installed || dismissed) return null;

  const showAndroidPrompt = Boolean(deferredPrompt);
  const showIosHint = viewport.os === "iOS" && viewport.isMobile && !deferredPrompt;

  if (!showAndroidPrompt && !showIosHint) return null;

  return (
    <div
      data-testid="pwa-install-banner"
      className="no-print mb-4 flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-gradient-to-r from-sky-50 to-white px-3.5 py-2.5 text-xs shadow-2xs"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0088e8] text-white">
          <Smartphone className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="font-bold text-slate-950 truncate">
            Instalar App JusMonitor
          </div>
          {showAndroidPrompt ? (
            <p className="text-[11px] text-slate-600">
              Acesse em tela cheia direto da tela inicial do seu aparelho ({viewport.deviceLabel}).
            </p>
          ) : (
            <p className="text-[11px] text-slate-600">
              No iPhone/iPad: toque em <Share className="inline h-3 w-3 text-[#0088e8]" />{" "}
              <strong>Compartilhar</strong> → <strong>Adicionar à Tela de Início</strong>.
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {showAndroidPrompt && (
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0088e8] px-3 text-[11px] font-bold text-white hover:bg-[#0077cc] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Instalar
          </button>
        )}
        <button
          type="button"
          aria-label="Dispensar aviso de instalação"
          onClick={handleDismiss}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
