import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // No transpilePackages needed — worker is served from public/
};

export default nextConfig;
