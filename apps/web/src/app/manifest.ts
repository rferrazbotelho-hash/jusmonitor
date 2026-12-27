import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "JusMonitor — Suíte Jurídica Nacional",
    short_name: "JusMonitor",
    description:
      "Monitoramento judicial somente leitura para todos os 93 tribunais do Brasil com motor determinístico de prazos e relatórios A4.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#0f172a",
  };
}
