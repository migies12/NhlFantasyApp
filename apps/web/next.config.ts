import type { NextConfig } from "next";

const config: NextConfig = {
  // Internal workspace packages ship TypeScript source.
  transpilePackages: ["@nhl/api", "@nhl/db", "@nhl/stats"],
  serverExternalPackages: ["postgres"],
};

export default config;
