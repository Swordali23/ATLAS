import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", "prisma"],
  poweredByHeader: false,
  devIndicators: false,
  // Les règles du projet sont dans CLAUDE.md : Next.js n’écrit pas son AGENTS.md à côté.
  agentRules: false,
  // Une sauvegarde de plusieurs années dépasse les 10 Mo autorisés par défaut.
  experimental: { proxyClientMaxBodySize: "300mb", agentUpgrade: false },
  // Aucun autre site ne peut afficher Atlas dans sa page pour y faire cliquer à votre insu.
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" }, { key: "X-Frame-Options", value: "DENY" }, { key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "no-referrer" }] }];
  },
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
