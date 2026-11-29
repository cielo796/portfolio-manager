import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingRoot: __dirname,
  webpack: (config) => {
    config.resolve ??= {};
    config.resolve.symlinks = false;
    return config;
  },
};

export default nextConfig;
