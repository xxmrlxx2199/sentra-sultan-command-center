import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SENTRA SULTAN — Command Center Humas",
    short_name: "SENTRA SULTAN",
    description: "Pusat Kendali & Pemantauan Media Humas Kantor Pertanahan Kota Tangerang Selatan",
    start_url: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#222124",
    theme_color: "#222124",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "16x16 32x32 48x48",
        type: "image/x-icon",
      },
      {
        src: "/icon.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
