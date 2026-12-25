import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", "prisma"],
  poweredByHeader: false,
  devIndicators: false,
  // Les règles du projet sont dans CLAUDE.md : Next.js n’écrit pas son AGENTS.md à côté.
  agentRules: false,
  // Une sauvegarde de plusieurs années dépasse les 10 Mo autorisés par défaut.
  experimental: { proxyClientMaxBodySize: "300mb", agentUpgrade: false },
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
