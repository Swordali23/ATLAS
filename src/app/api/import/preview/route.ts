import { z } from "zod";
import { categorize, refundCategory, slugNames } from "@/lib/categorize";
import { addDays, daysBetween, toDate, toDay } from "@/lib/dates";
import { joinSplits } from "@/lib/report";
import { cleanLabel, findCopies, fingerprint, livretLinks, markDuplicates } from "@/lib/import";
import { f, route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

const row = z.object({ date: f.day, label: z.string().min(1).max(1000), details: z.string().max(2000).default(""), amount: f.money });

/** Prépare la vérification : libellés lisibles, catégories proposées, doublons repérés. */
export const POST = route(async ({ body }) => {
  const { accountId, rows } = await body(z.object({ accountId: f.id.nullable(), rows: z.array(row).max(20_000) }));
  const [learned, categories] = await Promise.all([prisma.categoryRule.findMany(), prisma.category.findMany({ where: { isArchived: false } })]);
  const known = { expense: new Set(categories.filter((c) => c.kind === "expense").map((c) => c.name)), income: new Set(categories.filter((c) => c.kind === "income").map((c) => c.name)) };

  const spendable = new Set(categories.filter((c) => c.kind === "expense" && !c.isNeutral).map((c) => c.name));
  const names = { expense: slugNames(categories, "expense"), income: slugNames(categories, "income") };

  const dates = rows.map((r) => r.date).sort();
  const existing = accountId && rows.length
    ? await prisma.transaction.findMany({ where: { OR: [{ accountId }, { toAccountId: accountId }], date: { gte: toDate(addDays(dates[0], -4)), lte: toDate(addDays(dates[dates.length - 1], 4)) } }, include: { importBatch: { select: { accountId: true } } } })
    : [];
  // Un paiement réparti est une seule ligne sur le relevé, du montant d'origine.
  // Un virement compte aussi pour le compte qui le reçoit ; son libellé vient alors de l'autre relevé.
  const signed = joinSplits(existing).map((t) => { const received = t.type === "transfer" && t.toAccountId === accountId; return { date: toDay(t.date), amount: (t.type === "income" || received ? 1 : -1) * (t.splitTotal ?? t.amount), label: t.rawLabel ?? t.description, manual: t.importBatch?.accountId !== accountId, description: t.description }; });
  const duplicate = markDuplicates(rows, signed.map(fingerprint));
  const copies = findCopies(rows, duplicate, signed);
  // Saisie à la main ou récurrent déjà passé : même montant, à quelques jours près.
  const manual = signed.filter((t, i) => t.manual && !copies.includes(i));

  // Virements vers un livret suivi dans Atlas : son solde peut suivre. Rien à proposer sur le relevé du livret lui-même.
  const accounts = await prisma.account.findMany(), current = accounts.find((a) => a.id === accountId);
  const livrets = current?.type === "savings" ? [] : accounts.filter((a) => a.type === "savings" && !a.isArchived && a.currency === (current?.currency ?? "EUR")).map((a) => ({ id: a.id, name: a.name, balanceAt: toDay(a.balanceAt ?? a.updatedAt) }));
  const already = livrets.length && rows.length
    ? (await prisma.transaction.findMany({ where: { accountId: { in: livrets.map((l) => l.id) }, type: { in: ["income", "expense"] }, date: { gte: toDate(addDays(dates[0], -4)), lte: toDate(addDays(dates[dates.length - 1], 4)) } } })).map((t) => ({ accountId: t.accountId, date: toDay(t.date), amount: t.type === "income" ? t.amount : -t.amount }))
    : [];
  const links = livretLinks(rows, livrets, already);

  return rows.map((r, i) => {
    const kind = r.amount < 0 ? "expense" as const : "income" as const;
    const guess = categorize(r.label, kind, { learned, details: r.details, known: known[kind], names: names[kind] });
    const back = kind === "income" && guess.source !== "learned" ? refundCategory(r.label, { learned, details: r.details, known: spendable, names: names.expense }) : null;
    let similar: string | null = copies[i] >= 0 ? signed[copies[i]].description : null;
    if (!duplicate[i] && !similar) {
      const k = manual.findIndex((t) => Math.abs(t.amount - r.amount) < 0.005 && Math.abs(daysBetween(t.date, r.date)) <= 3);
      if (k >= 0) similar = manual.splice(k, 1)[0].description;
    }
    return { description: cleanLabel(r.label, r.date), category: back ?? guess.category, refund: !!back, source: back ? "keyword" as const : guess.source, duplicate: duplicate[i], similar, livret: links[i] };
  });
});
