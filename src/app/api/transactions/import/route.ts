import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const rowSchema = z.object({
  date:        z.string(),
  description: z.string().min(1),
  amount:      z.number().positive(),
  category:    z.string().default("Autre"),
  type:        z.enum(["income", "expense"]),
});

const importSchema = z.object({
  accountId:    z.string().min(1),
  transactions: z.array(rowSchema).min(1).max(500),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { accountId, transactions } = importSchema.parse(body);

    // Vérifie que le compte existe
    const account = await prisma.account.findUnique({ where: { id: accountId } });
    if (!account) return NextResponse.json({ error: "Compte introuvable" }, { status: 404 });

    // Calcul de l'effet total sur la balance
    let balanceDelta = 0;
    const data = transactions.map((t) => {
      const effect = t.type === "income" ? t.amount : -t.amount;
      balanceDelta += effect;
      return {
        accountId,
        type:        t.type,
        amount:      Math.abs(t.amount),
        description: t.description,
        category:    t.category,
        date:        new Date(t.date),
      };
    });

    // Transaction atomique : créer toutes les lignes + mettre à jour la balance
    const [created] = await prisma.$transaction([
      prisma.transaction.createMany({ data }),
      prisma.account.update({
        where: { id: accountId },
        data:  { balance: { increment: balanceDelta } },
      }),
    ]);

    return NextResponse.json({ imported: created.count }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
