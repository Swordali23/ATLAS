import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const holdingSchema = z.object({
  portfolioId: z.string(),
  symbol: z.string().min(1).toUpperCase(),
  name: z.string().min(1),
  quantity: z.number().positive(),
  averagePrice: z.number().positive(),
  currency: z.string().default("EUR"),
  assetType: z.enum(["stock", "etf", "crypto", "bond", "other"]),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const data = holdingSchema.parse(body);

    const existing = await prisma.holding.findFirst({
      where: { portfolioId: data.portfolioId, symbol: data.symbol },
    });

    if (existing) {
      const totalQty = existing.quantity + data.quantity;
      const avgPrice =
        (existing.quantity * existing.averagePrice +
          data.quantity * data.averagePrice) /
        totalQty;

      const updated = await prisma.holding.update({
        where: { id: existing.id },
        data: { quantity: totalQty, averagePrice: avgPrice },
      });
      return NextResponse.json(updated);
    }

    const holding = await prisma.holding.create({ data });
    return NextResponse.json(holding, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
