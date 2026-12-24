import { route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

export const GET = route(async () => {
  const [alerts, unsorted] = await Promise.all([prisma.priceAlert.count({ where: { triggered: true } }), prisma.transaction.count({ where: { category: "Autre", type: { not: "transfer" } } })]);
  return { alerts, unsorted };
});
