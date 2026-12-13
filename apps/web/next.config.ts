import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["maplibre-gl"],

  async headers() {
    return [
      {
        source: "/maplibre/:path*",
        headers: [
          { key: "Content-Type", value: "application/javascript" },
        ],
      },
    ];
  },
};

export default nextConfig;
