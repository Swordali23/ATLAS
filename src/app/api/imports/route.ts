import { toDay } from "@/lib/dates";
import { route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

export const GET = route(async () => (await prisma.importBatch.findMany({ orderBy: { createdAt: "desc" }, include: { account: { select: { name: true, color: true } } } }))
  .map((b) => ({ ...b, periodStart: toDay(b.periodStart), periodEnd: toDay(b.periodEnd) })));
