import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JusMonitor — Suíte Jurídica Nacional & Farol de Prazos",
  description:
    "App jurídico para todos os 93 tribunais do Brasil (PJe, JPE, eproc, SEEU, e-SAJ, PROJUDI) com motor determinístico de prazos, Token A3, Jusbrasil e relatórios A4.",
  applicationName: "JusMonitor",
  appleWebApp: {
    capable: true,
    title: "JusMonitor",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#0088e8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="min-h-[100dvh] w-full overflow-x-hidden antialiased selection:bg-sky-200 selection:text-slate-950">
        {children}
      </body>
    </html>
  );
}
