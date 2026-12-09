import type { NextConfig } from "next";

const workersBuild = process.env.CHECKER_WORKERS_BUILD === "1";

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ["127.0.0.1", "localhost", "0.0.0.0"],
  // OpenNext cannot serve the prerendered shell with Cache Components enabled.
  ...(!workersBuild && { cacheComponents: true, partialPrefetching: true }),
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
