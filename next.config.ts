import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdf-parse", "pdfjs-dist"],
  experimental: {
    // Defaults to 10MB and silently breaks request.formData() above that —
    // must cover MAX_UPLOAD_MB (lib/config.ts) plus multipart overhead.
    proxyClientMaxBodySize: (Number(process.env.MAX_UPLOAD_MB ?? 20) + 5) * 1024 * 1024,
  },
};

export default nextConfig;
