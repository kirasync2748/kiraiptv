import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "KiraIPTV — Live HD Television",
    short_name: "KiraIPTV",
    description:
      "Anonymous, zero-login live IPTV player with multi-link failover and KiraProxy relay for Bangladeshi, Indian, kids, drama and sports channels.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#0d0709",
    theme_color: "#0d0709",
    lang: "en",
    dir: "ltr",
    categories: ["entertainment", "news", "video"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
