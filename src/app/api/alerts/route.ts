import { z } from "zod";
import { f, notFound, route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

export const POST = route(async ({ body }) => {
  const data = await body(z.object({ holdingId: f.id, targetPrice: f.positive, direction: z.enum(["above", "below"]) }));
  const h = await prisma.holding.findUnique({ where: { id: data.holdingId } });
  if (!h) throw notFound("Position");
  return prisma.priceAlert.create({ data: { ...data, symbol: h.symbol } });
});
