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
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
