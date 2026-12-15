import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    resolveAlias: {
      // PGlite's Emscripten glue has a Node-only socket path that requires
      // `ws`. It never runs in the browser, so resolve it to nothing.
      ws: "./src/lib/node-only-stub.ts",
    },
  },
};

export default nextConfig;
