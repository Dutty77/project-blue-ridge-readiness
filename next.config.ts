import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_SHOW_PLANNER: process.env.NEXT_PUBLIC_SHOW_PLANNER ?? "1",
    NEXT_PUBLIC_SHOW_LEADERBOARD: process.env.NEXT_PUBLIC_SHOW_LEADERBOARD ?? "1",
  },
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: ["127.0.0.1"],
  serverExternalPackages: ["@libsql/client", "exceljs", "stripe"],
  outputFileTracingIncludes: {
    "/**": ["./data/**/*"],
  },
  turbopack: {
    // data/shared/power-planner.js has a Node-only branch that reads files; the browser never takes it
    resolveAlias: { fs: { browser: "./lib/empty-module.ts" } },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
