import { merchantKey } from "@/lib/import";
import { route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

/** Opérations du même commerçant classées ailleurs. */
export const GET = route(async ({ query }) => {
  const label = query.get("label") ?? "", kind = query.get("kind") ?? "expense", category = query.get("category") ?? "";
  const key = merchantKey(label);
  const txs = await prisma.transaction.findMany({ where: { type: kind, refund: false, splitId: null, NOT: { category } }, select: { id: true, description: true, category: true } });
  const ids = txs.filter((t) => merchantKey(t.description) === key).map((t) => t.id);
  return { key, count: ids.length };
});
