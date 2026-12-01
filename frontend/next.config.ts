import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Build to plain files in out/, which the FastAPI backend serves.
  output: "export",
  // Each page becomes <route>/index.html, which FastAPI's StaticFiles serves for /<route>/.
  trailingSlash: true,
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
