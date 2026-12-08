import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Project Blue Ridge Readiness",
    short_name: "Blue Ridge",
    description: "A week-by-week food, health and gear preparedness list for your household.",
    start_url: "/",
    display: "standalone",
    background_color: "#efe6d4",
    theme_color: "#22352a",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
