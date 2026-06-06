import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const accountSchema = z.object({
  name: z.string().min(1),
  type: z.enum(["checking", "savings", "credit", "cash"]),
  balance: z.number().default(0),
  currency: z.string().default("EUR"),
  color: z.string().default("#6366f1"),
  icon: z.string().default("wallet"),
});

export async function GET() {
  try {
    const accounts = await prisma.account.findMany({
      where: { isArchived: false },
      include: {
        _count: { select: { transactions: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json(accounts);
  } catch {
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const data = accountSchema.parse(body);
    const account = await prisma.account.create({ data });
    return NextResponse.json(account, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
