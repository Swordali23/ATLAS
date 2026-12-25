import { normalize } from "@/lib/text";
import { parseAmount } from "@/lib/money";
import { route } from "@/lib/server/api";
import { loadByIds } from "@/lib/server/queries";
import { prisma } from "@/lib/prisma";

export const GET = route(async ({ query }) => {
  const q = query.get("q")?.trim() ?? "";
  const words = normalize(q).split(" ").filter(Boolean);
  if (!words.length) return { transactions: [], found: 0, holdings: [], accounts: [], categories: [] };
  const amount = parseAmount(q);
  const match = (s: string) => { const h = normalize(s); return words.every((w) => h.includes(w)); };
  const [txs, holdings, accounts, categories] = await Promise.all([
    prisma.transaction.findMany({ select: { id: true, description: true, rawLabel: true, notes: true, amount: true, splitTotal: true }, orderBy: { date: "desc" } }),
    prisma.holding.findMany({ include: { portfolio: { select: { name: true } } } }),
    prisma.account.findMany({ where: { isArchived: false } }), prisma.category.findMany({ where: { isArchived: false } }),
  ]);
  const found = txs.filter((t) => match(`${t.description} ${t.rawLabel ?? ""} ${t.notes ?? ""}`) || (amount !== null && [t.amount, t.splitTotal].some((v) => v !== null && Math.abs(v - Math.abs(amount)) < 0.005)));
  return {
    transactions: await loadByIds(found.slice(0, 5).map((t) => t.id)), found: found.length,
    holdings: holdings.filter((h) => match(`${h.name} ${h.symbol}`)).slice(0, 5).map((h) => ({ id: h.id, name: h.name, symbol: h.symbol, portfolio: h.portfolio.name, portfolioId: h.portfolioId })),
    accounts: accounts.filter((a) => match(`${a.name} ${a.institution ?? ""}`)).slice(0, 5).map((a) => ({ id: a.id, name: a.name, balance: a.balance, currency: a.currency })),
    categories: categories.filter((c) => match(c.name)).slice(0, 5).map((c) => ({ id: c.id, name: c.name, kind: c.kind, icon: c.icon, color: c.color })),
  };
});
