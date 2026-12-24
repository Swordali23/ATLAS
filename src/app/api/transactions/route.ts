import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { addMonths, currentMonth, isValidDay, monthOf, toDate, toDay } from "@/lib/dates";
import { parseAmount, round2 } from "@/lib/money";
import { ApiError, f, route } from "@/lib/server/api";
import { checkEntry, moveBalances } from "@/lib/server/ledger";
import { euroConverter, loadByIds, neutralLookup, ofKind, savingsRule, serializeTx, TX_INCLUDE } from "@/lib/server/queries";
import { asSaving, asSpending, coveredMonths, totals, trend } from "@/lib/report";
import { normalize } from "@/lib/text";
import { prisma } from "@/lib/prisma";

export const GET = route(async ({ query }) => {
  const get = (k: string) => query.get(k) || undefined;
  const from = get("from"), to = get("to");
  if ((from && !isValidDay(from)) || (to && !isValidDay(to))) throw new ApiError("Période invalide.");
  // Une catégorie ou un commerçant : on montre aussi les autres mois.
  const focus = !!(get("category") || get("q")) && !get("batch") && get("type") !== "transfer";
  const savings = await savingsRule(), livrets = [...(savings?.accounts ?? [])];
  const own: Prisma.TransactionWhereInput = { AND: [...(get("category") ? [{ category: get("category") }] : []), ...(get("type") ? [ofKind(get("type")!)] : [])] };
  // La catégorie Épargne montre aussi les virements vers un livret, qu'elle compte.
  const saved = savings && get("category") === savings.category && (get("type") ?? "expense") === "expense";
  const where: Prisma.TransactionWhereInput = {
    ...(!focus && (from || to) ? { date: { ...(from && { gte: toDate(from) }), ...(to && { lte: toDate(to) }) } } : {}),
    AND: [saved ? { OR: [own, { type: "transfer", accountId: { notIn: livrets }, toAccountId: { in: livrets } }, { type: "transfer", accountId: { in: livrets }, toAccountId: { notIn: livrets, not: null } }] } : own],
    ...(get("batch") && { importBatchId: get("batch") }),
    ...(get("account") && { OR: [{ accountId: get("account") }, { toAccountId: get("account") }] }),
  };
  const q = get("q");
  const [found, accounts] = await Promise.all([
    prisma.transaction.findMany({ where, select: { id: true, date: true, type: true, refund: true, amount: true, category: true, accountId: true, toAccountId: true, splitTotal: true, ...(q && { description: true, rawLabel: true, notes: true }) }, orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }] }),
    prisma.account.findMany({ select: { id: true, currency: true } }),
  ]);
  const currency = new Map(accounts.map((a) => [a.id, a.currency]));
  let all = found.map((t) => ({ ...t, date: toDay(t.date) }));
  // SQLite ne sait pas ignorer les accents : la recherche se fait ici.
  if (q) {
    const words = normalize(q).split(" ").filter(Boolean);
    const amount = parseAmount(q);
    all = all.filter((t) => {
      const hay = normalize(`${t.description} ${t.rawLabel ?? ""} ${t.category} ${t.notes ?? ""}`);
      return (words.length > 0 && words.every((w) => hay.includes(w))) || (amount !== null && [t.amount, t.splitTotal].some((v) => v !== null && Math.abs(v - Math.abs(amount)) < 0.005));
    });
  }
  const euros = await euroConverter();
  const spending = (t: (typeof all)[number]) => asSaving(asSpending({ ...t, amount: euros(t.amount, currency.get(t.accountId) ?? "EUR") }), savings);
  let evolution = null;
  if (focus) {
    // Les douze derniers mois ne bougent pas quand on en choisit un ; plus loin, la fenêtre suit.
    const now = currentMonth(), end = to && monthOf(to) < addMonths(now, -11) ? addMonths(monthOf(to), 6) : now;
    const days = await prisma.transaction.findMany({ where: get("account") ? { accountId: get("account") } : {}, distinct: ["date"], select: { date: true } });
    evolution = trend(all.map((t) => spending(t)), end, now, get("type"), coveredMonths(days.map((d) => ({ date: toDay(d.date) }))));
  }
  if (focus && (from || to)) all = all.filter((t) => (!from || t.date >= from) && (!to || t.date <= to));
  const page = Math.max(0, Number(get("page")) || 0);
  const size = Math.min(2000, Math.max(1, Number(get("size")) || 100));
  return { trend: evolution, items: await loadByIds(all.slice(page * size, (page + 1) * size).map((t) => t.id)), total: all.length, totals: totals(all.map(spending), await neutralLookup()), hasMore: (page + 1) * size < all.length };
});

const schema = z.object({
  accountId: f.id, toAccountId: f.id.nullish(), type: z.enum(["income", "expense", "transfer"]), amount: f.amount,
  description: f.text, category: f.text, date: f.day, notes: f.longText.nullish(), refund: z.boolean().default(false),
});

export const POST = route(async ({ body }) => {
  const input = await body(schema);
  const data = { ...input, refund: input.type === "income" && input.refund, amount: round2(input.amount), toAccountId: input.type === "transfer" ? input.toAccountId : null, notes: input.notes || null, date: toDate(input.date) };
  const created = await prisma.$transaction(async (tx) => {
    await checkEntry(tx, data);
    await moveBalances(tx, [data]);
    return tx.transaction.create({ data, include: TX_INCLUDE });
  });
  return serializeTx(created);
});

const ids = z.array(f.id).min(1).max(5000);

/** Reclasse plusieurs opérations d'un coup. */
export const PATCH = route(async ({ body }) => {
  const { ids: list, category, kind, refund } = await body(z.object({ ids, category: f.text, kind: z.enum(["expense", "income"]), refund: z.boolean().default(false) }));
  const r = await prisma.transaction.updateMany({ where: { id: { in: list }, type: kind }, data: { category, refund: kind === "income" && refund } });
  return { updated: r.count };
});

export const DELETE = route(async ({ body }) => {
  const { ids: list } = await body(z.object({ ids }));
  return prisma.$transaction(async (tx) => {
    const txs = await tx.transaction.findMany({ where: { id: { in: list } } });
    await moveBalances(tx, txs, -1);
    await tx.transaction.deleteMany({ where: { id: { in: txs.map((t) => t.id) } } });
    // Renvoyées telles quelles : l'écran peut les remettre avec `restore`.
    return { removed: txs.map((t) => ({ ...t, date: toDay(t.date) })) };
  });
});
