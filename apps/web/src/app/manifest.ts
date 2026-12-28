import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "JusMonitor — App Jurídico Nacional",
    short_name: "JusMonitor",
    description:
      "App jurídico somente leitura para todos os 93 tribunais do Brasil (PJe, eproc, e-SAJ, SEEU, PROJUDI) com motor determinístico de prazos e relatórios A4.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f5f7fa",
    theme_color: "#0088e8",
    categories: ["business", "productivity", "utilities"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Processos e Casos",
        short_name: "Processos",
        url: "/?tab=processos",
      },
      {
        name: "Relatório A4 de Prazos",
        short_name: "Relatório A4",
        url: "/relatorio",
      },
    ],
  };
}
