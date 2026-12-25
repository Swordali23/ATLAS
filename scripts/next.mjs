// Lance Next.js sans les statistiques qu'il envoie par défaut à son éditeur. À régler avant son démarrage.
process.env.NEXT_TELEMETRY_DISABLED = "1";
await import("../node_modules/next/dist/bin/next");
