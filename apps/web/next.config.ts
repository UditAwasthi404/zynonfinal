import type { NextConfig } from "next";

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
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
