"use client";

import { useEffect, useState } from "react";

export type DeviceClass = "phone-compact" | "phone" | "tablet" | "desktop";
export type DeviceOs = "iOS" | "Android" | "Windows" | "macOS" | "Linux" | "Other";

export interface DeviceViewportInfo {
  width: number;
  height: number;
  dpr: number;
  deviceClass: DeviceClass;
  os: DeviceOs;
  deviceLabel: string;
  orientation: "portrait" | "landscape";
  isMobile: boolean;
  isCompactPhone: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isTouch: boolean;
  isStandalonePwa: boolean;
}

function detectOs(ua: string): DeviceOs {
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Android/i.test(ua)) return "Android";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Macintosh|Mac OS X/i.test(ua)) return "macOS";
  if (/Linux/i.test(ua)) return "Linux";
  return "Other";
}

function detectDeviceClass(width: number): DeviceClass {
  if (width < 375) return "phone-compact";
  if (width < 768) return "phone";
  if (width < 1024) return "tablet";
  return "desktop";
}

function buildDeviceLabel(os: DeviceOs, deviceClass: DeviceClass, width: number, height: number): string {
  const dims = `${width}×${height}`;
  if (deviceClass === "phone-compact") return `${os === "iOS" ? "iPhone Compacto" : os === "Android" ? "Android Compacto" : "Celular Compacto"} · ${dims}`;
  if (deviceClass === "phone") return `${os === "iOS" ? "iPhone" : os === "Android" ? "Android" : "Celular"} · ${dims}`;
  if (deviceClass === "tablet") return `${os === "iOS" ? "iPad" : "Tablet"} · ${dims}`;
  return `Desktop (${os}) · ${dims}`;
}

function readViewportSnapshot(): DeviceViewportInfo {
  if (typeof window === "undefined") {
    return {
      width: 1440,
      height: 900,
      dpr: 1,
      deviceClass: "desktop",
      os: "Windows",
      deviceLabel: "Desktop · 1440×900",
      orientation: "landscape",
      isMobile: false,
      isCompactPhone: false,
      isTablet: false,
      isDesktop: true,
      isTouch: false,
      isStandalonePwa: false,
    };
  }

  const vv = window.visualViewport;
  const width = Math.round(vv?.width ?? window.innerWidth);
  const height = Math.round(vv?.height ?? window.innerHeight);
  const dpr = Math.round((window.devicePixelRatio || 1) * 100) / 100;
  const ua = navigator.userAgent || "";
  const os = detectOs(ua);
  const deviceClass = detectDeviceClass(width);
  const orientation: "portrait" | "landscape" = width >= height ? "landscape" : "portrait";
  const isTouch =
    "ontouchstart" in window || (navigator.maxTouchPoints ?? 0) > 0;
  const isStandalonePwa =
    window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  return {
    width,
    height,
    dpr,
    deviceClass,
    os,
    deviceLabel: buildDeviceLabel(os, deviceClass, width, height),
    orientation,
    isMobile: deviceClass === "phone" || deviceClass === "phone-compact",
    isCompactPhone: deviceClass === "phone-compact",
    isTablet: deviceClass === "tablet",
    isDesktop: deviceClass === "desktop",
    isTouch,
    isStandalonePwa,
  };
}

/**
 * Detecta em tempo real o aparelho, SO, tamanho exato da tela, orientação e modo App (PWA),
 * sincronizando atributos data-* e variáveis CSS (--app-vh / --app-vw) no <html>
 * para enquadramento perfeito em qualquer celular, tablet ou desktop.
 */
export function useDeviceViewport(): DeviceViewportInfo {
  const [info, setInfo] = useState<DeviceViewportInfo>(() => readViewportSnapshot());

  useEffect(() => {
    const sync = () => {
      const next = readViewportSnapshot();
      setInfo(next);
      const root = document.documentElement;
      root.dataset.device = next.deviceClass;
      root.dataset.os = next.os.toLowerCase();
      root.dataset.orientation = next.orientation;
      root.dataset.standalone = next.isStandalonePwa ? "true" : "false";
      root.style.setProperty("--app-vw", `${next.width}px`);
      root.style.setProperty("--app-vh", `${next.height}px`);
    };

    sync();
    window.addEventListener("resize", sync, { passive: true });
    window.addEventListener("orientationchange", sync, { passive: true });
    window.visualViewport?.addEventListener("resize", sync, { passive: true });

    return () => {
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
      window.visualViewport?.removeEventListener("resize", sync);
    };
  }, []);

  return info;
}
