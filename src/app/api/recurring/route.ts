import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const schema = z.object({
  accountId: z.string(),
  type: z.enum(["income", "expense"]),
  amount: z.number().positive(),
  description: z.string().min(1),
  category: z.string().optional(),
  frequency: z.enum(["daily", "weekly", "biweekly", "monthly", "quarterly", "yearly"]),
  startDate: z.string(),
  notes: z.string().optional(),
});

export async function GET() {
  const items = await prisma.recurringTransaction.findMany({
    include: { account: { select: { id: true, name: true, color: true } } },
    orderBy: { nextDue: "asc" },
  });
  return NextResponse.json(items);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const data = schema.parse(body);
    const startDate = new Date(data.startDate);

    const item = await prisma.recurringTransaction.create({
      data: {
        accountId: data.accountId,
        type: data.type,
        amount: data.amount,
        description: data.description,
        category: data.category,
        frequency: data.frequency,
        startDate,
        nextDue: startDate,
        notes: data.notes,
      },
      include: { account: { select: { id: true, name: true, color: true } } },
    });
    return NextResponse.json(item, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Données invalides" }, { status: 400 });
  }
}
