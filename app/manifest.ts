import type { MetadataRoute } from "next";

// Lets the app be installed to a phone/iPad home screen and open full-screen
// (no browser address bar), like a native app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "노트덱",
    short_name: "노트덱",
    description: "PDF 번역 · 쉬운 설명",
    start_url: "/",
    display: "standalone",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    icons: [
      { src: "/app-icon/192", sizes: "192x192", type: "image/png" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
