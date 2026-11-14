import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "J.A.R.V.I.S. Command HUD",
    short_name: "JARVIS",
    description: "Mobile & Desktop Sci-Fi Command HUD for Jarvis AI",
    start_url: "/jarvis",
    display: "fullscreen",
    orientation: "any",
    background_color: "#040B14",
    theme_color: "#040B14",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
