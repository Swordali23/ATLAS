import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", "prisma"],
  poweredByHeader: false,
  devIndicators: false,
  async redirects() {
    return [
      { source: "/dashboard", destination: "/", permanent: false },
      { source: "/finances", destination: "/transactions", permanent: false },
      { source: "/analyse", destination: "/investissements?vue=analyse", permanent: false },
      { source: "/simulateur", destination: "/simulateurs", permanent: false },
      { source: "/settings", destination: "/reglages", permanent: false },
    ];
  },
};

export default nextConfig;
