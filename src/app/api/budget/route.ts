import { z } from "zod";
import { budgetChanges } from "@/lib/budget";
import { currentMonth, isValidMonth } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { ApiError, f, route } from "@/lib/server/api";
import { getBudget } from "@/lib/server/queries";
import { prisma } from "@/lib/prisma";

export const GET = route(async ({ query }) => {
  const month = query.get("month") ?? currentMonth();
  if (!isValidMonth(month)) throw new ApiError("Mois invalide.");
  return getBudget(month);
});

const schema = z.object({ month: f.month, scope: z.enum(["from", "only"]).default("from"), items: z.array(z.object({ categoryId: f.id, amount: f.zeroPlus })).min(1).max(300) });

export const PUT = route(async ({ body }) => {
  const { month, scope, items } = await body(schema);
  await prisma.$transaction(async (tx) => {
    for (const { categoryId, amount } of items) {
      const lines = await tx.budget.findMany({ where: { categoryId } });
      for (const c of budgetChanges(lines, month, round2(amount), scope)) {
        await tx.budget.upsert({ where: { categoryId_month: { categoryId, month: c.month } }, update: { amount: c.amount }, create: { categoryId, ...c } });
      }
      // « À partir de ce mois » remplace ce qui était prévu ensuite.
      if (scope === "from") await tx.budget.deleteMany({ where: { categoryId, month: { gt: month } } });
    }
  });
  return getBudget(month);
});
