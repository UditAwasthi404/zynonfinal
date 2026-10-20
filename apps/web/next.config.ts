import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
/** Turbopack-safe fork — avoids `new URL(dynamic, import.meta.url)` in upstream. */
const ffmpegVendorRelative = "./vendor/ffmpeg/index.js";
const ffmpegVendorAbsolute = path.join(root, "vendor", "ffmpeg", "index.js");

const nextConfig: NextConfig = {
  /* config options here */
  transpilePackages: ["@zynon/shared"],
  cacheComponents: true,
  partialPrefetching: true,
  // Old tag URLs: a plain HTTP redirect, so no page (and no client auth
  // bootstrap) renders mid-redirect.
  async redirects() {
    return [
      { source: "/explore/tags/:name", destination: "/tag/:name", permanent: true },
    ];
  },
  turbopack: {
    // Relative only — Turbopack rejects absolute Windows paths ("windows imports
    // are not implemented yet").
    resolveAlias: {
      "@ffmpeg/ffmpeg": ffmpegVendorRelative,
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      "@ffmpeg/ffmpeg": ffmpegVendorAbsolute,
    };
    return config;
  },
};

export default nextConfig;
