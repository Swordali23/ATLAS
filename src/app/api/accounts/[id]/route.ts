import { z } from "zod";
import { round2 } from "@/lib/money";
import { TRANSFER_CATEGORY } from "@/lib/categories";
import { today, toDate } from "@/lib/dates";
import { shareBalances } from "@/lib/goals";
import { f, route } from "@/lib/server/api";
import { euroConverter } from "@/lib/server/queries";
import type { Tx } from "@/lib/server/ledger";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  name: f.text.max(60), type: z.enum(["checking", "savings", "credit", "cash"]), balance: f.money, currency: f.currency, color: f.color, icon: f.icon,
  institution: f.text.max(60).nullable(), interestRate: z.number().min(0).max(100).nullable(), isArchived: z.boolean(),
}).partial();

export const PATCH = route(async ({ params, body }) => {
  const data = await body(schema), balance = data.balance === undefined ? undefined : round2(data.balance);
  const old = await prisma.account.findUniqueOrThrow({ where: { id: params.id } });
  return prisma.account.update({ where: { id: params.id }, data: { ...data, balance, ...(balance !== undefined && balance !== old.balance && { balanceAt: toDate(today()) }) } });
});

/** Nom actuel de « Virement interne », recréée si elle a été supprimée. */
async function internal(tx: Tx, kind: "expense" | "income") {
  const c = await tx.category.findFirst({ where: { slug: TRANSFER_CATEGORY, kind } });
  if (c) return c.name;
  const made = await tx.category.upsert({ where: { name_kind: { name: TRANSFER_CATEGORY, kind } }, update: { isNeutral: true, slug: TRANSFER_CATEGORY }, create: { name: TRANSFER_CATEGORY, slug: TRANSFER_CATEGORY, kind, icon: "arrow-left-right", color: "gray", isNeutral: true, sortOrder: 999 } });
  return made.name;
}

/** Les virements avec ce compte restent sur l'autre compte, comme de simples entrées ou sorties neutres. */
export const DELETE = route(async ({ params }) => {
  const id = params.id, euros = await euroConverter();
  await prisma.$transaction(async (tx) => {
    if (await tx.transaction.count({ where: { toAccountId: id } })) await tx.transaction.updateMany({ where: { toAccountId: id }, data: { type: "expense", category: await internal(tx, "expense"), toAccountId: null } });
    const sent = await tx.transaction.findMany({ where: { accountId: id, type: "transfer", toAccountId: { not: null } }, distinct: ["toAccountId"], select: { toAccountId: true } });
    for (const { toAccountId } of sent) {
      if (!(await tx.account.findUnique({ where: { id: toAccountId! } }))) continue;
      await tx.transaction.updateMany({ where: { accountId: id, toAccountId }, data: { type: "income", category: await internal(tx, "income"), accountId: toAccountId!, toAccountId: null, importBatchId: null } });
    }
    // Un objectif qui suivait ce compte garde ce qu'il avait réuni.
    const goals = await tx.savingsGoal.findMany({ where: { accountId: id }, include: { account: { select: { balance: true, currency: true } } }, orderBy: { createdAt: "asc" } });
    const shares = shareBalances(goals.map((g) => ({ ...g, balance: euros(g.account!.balance, g.account!.currency) })));
    for (const g of goals) await tx.savingsGoal.update({ where: { id: g.id }, data: { currentAmount: shares.get(g.id)!.current } });
    await tx.account.delete({ where: { id } });
  });
});
