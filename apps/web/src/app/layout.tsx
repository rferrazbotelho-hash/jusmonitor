import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JusMonitor — Suíte Jurídica Nacional & Farol de Prazos",
  description:
    "Monitoramento judicial somente leitura para todos os 93 tribunais do Brasil (PJe, JPE, eproc, SEEU, e-SAJ, PROJUDI) com motor determinístico de prazos e relatórios A4.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f172a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen overflow-x-hidden antialiased">{children}</body>
    </html>
  );
}
