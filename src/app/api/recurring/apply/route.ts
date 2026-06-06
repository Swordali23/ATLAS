import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function calculateNextDue(current: Date, frequency: string): Date {
  const d = new Date(current);
  switch (frequency) {
    case "daily":     d.setDate(d.getDate() + 1);        break;
    case "weekly":    d.setDate(d.getDate() + 7);        break;
    case "biweekly":  d.setDate(d.getDate() + 14);       break;
    case "monthly":   d.setMonth(d.getMonth() + 1);      break;
    case "quarterly": d.setMonth(d.getMonth() + 3);      break;
    case "yearly":    d.setFullYear(d.getFullYear() + 1); break;
  }
  return d;
}

const MAX_CATCHUP = 24;

export async function POST() {
  const now = new Date();

  const pending = await prisma.recurringTransaction.findMany({
    where: { isActive: true, nextDue: { lte: now } },
  });

  if (pending.length === 0) {
    return NextResponse.json({ applied: 0 });
  }

  let applied = 0;
  for (const r of pending) {
    let currentDue = new Date(r.nextDue);
    let iterations = 0;
    while (currentDue <= now && iterations < MAX_CATCHUP) {
      const nextDue = calculateNextDue(currentDue, r.frequency);
      try {
        await prisma.$transaction([
          prisma.transaction.create({
            data: {
              accountId:   r.accountId,
              type:        r.type,
              amount:      r.amount,
              description: r.description,
              category:    r.category ?? "Autre",
              date:        currentDue,
              notes:       r.notes ?? undefined,
            },
          }),
          prisma.account.update({
            where: { id: r.accountId },
            data: {
              balance: { increment: r.type === "income" ? r.amount : -r.amount },
            },
          }),
          prisma.recurringTransaction.update({
            where: { id: r.id },
            data: { lastApplied: now, nextDue },
          }),
        ]);
        applied++;
      } catch {
        break;
      }
      currentDue = nextDue;
      iterations++;
    }
  }

  return NextResponse.json({ applied });
}
