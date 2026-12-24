import { today, toDate, toDay } from "@/lib/dates";
import { dueDates, nextDue, type Frequency } from "@/lib/recurring";
import { route } from "@/lib/server/api";
import { moveBalances } from "@/lib/server/ledger";
import { prisma } from "@/lib/prisma";

/** Passe les échéances arrivées à terme. Un simple rappel avance sa date sans créer d'opération. */
export const POST = route(async () => prisma.$transaction(async (tx) => {
  const now = today();
  const pending = await tx.recurringTransaction.findMany({ where: { isActive: true, nextDue: { lte: toDate(now) } } });
  let applied = 0;
  for (const r of pending) {
    const anchor = Number(toDay(r.startDate).slice(8));
    const dates = dueDates(toDay(r.nextDue), r.frequency as Frequency, now, anchor);
    if (!dates.length) continue;
    if (r.autoApply) {
      const entries = dates.map((d) => ({ accountId: r.accountId, type: r.type, amount: r.amount, description: r.description, category: r.category ?? "Autre", date: toDate(d), notes: r.notes }));
      await tx.transaction.createMany({ data: entries });
      await moveBalances(tx, entries);
      applied += entries.length;
    }
    await tx.recurringTransaction.update({ where: { id: r.id }, data: { lastApplied: toDate(dates[dates.length - 1]), nextDue: toDate(nextDue(dates[dates.length - 1], r.frequency as Frequency, anchor)) } });
  }
  return { applied };
}, { timeout: 30_000 }));
