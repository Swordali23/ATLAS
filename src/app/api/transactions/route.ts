import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const transactionSchema = z.object({
  accountId:   z.string(),
  toAccountId: z.string().optional().nullable(),
  type:        z.enum(["income", "expense", "transfer"]),
  amount:      z.number().positive(),
  description: z.string().min(1),
  category:    z.string().min(1),
  date:        z.string().transform((v) => new Date(v)),
  notes:       z.string().optional(),
});

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const accountId = searchParams.get("accountId");
    const month = searchParams.get("month");
    const year = searchParams.get("year");
    const limit = parseInt(searchParams.get("limit") || "50");
    const category = searchParams.get("category");

    const where: Record<string, unknown> = {};
    if (accountId) where.accountId = accountId;
    if (category) where.category = category;

    if (month && year) {
      const start = new Date(parseInt(year), parseInt(month) - 1, 1);
      const end = new Date(parseInt(year), parseInt(month), 0, 23, 59, 59);
      where.date = { gte: start, lte: end };
    }

    const transactions = await prisma.transaction.findMany({
      where,
      include: { account: { select: { name: true, color: true } } },
      orderBy: { date: "desc" },
      take: limit,
    });

    return NextResponse.json(transactions);
  } catch {
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const data = transactionSchema.parse(body);

    const transaction = await prisma.$transaction(async (tx) => {
      const t = await tx.transaction.create({ data });
      if (data.type === "income") {
        await tx.account.update({ where: { id: data.accountId }, data: { balance: { increment: data.amount } } });
      } else if (data.type === "expense") {
        await tx.account.update({ where: { id: data.accountId }, data: { balance: { decrement: data.amount } } });
      } else if (data.type === "transfer" && data.toAccountId) {
        // Deduct from source, add to destination
        await tx.account.update({ where: { id: data.accountId },   data: { balance: { decrement: data.amount } } });
        await tx.account.update({ where: { id: data.toAccountId }, data: { balance: { increment: data.amount } } });
      }
      return t;
    });

    return NextResponse.json(transaction, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
