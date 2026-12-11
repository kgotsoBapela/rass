import type { MetadataRoute } from "next";

// Lets members add RASS-DC to their home screen and open it like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "RASS-DC Pool Tracker",
    short_name: "RASS-DC",
    description: "Group pool tracker for RASS-DC members",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#1b1f38",
    theme_color: "#1b1f38",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
