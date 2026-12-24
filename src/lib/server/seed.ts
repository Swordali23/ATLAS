import "server-only";
import { DEFAULT_CATEGORIES } from "@/lib/categories";
import { currentMonth } from "@/lib/dates";
import { nearestColor } from "@/lib/palette";
import { prisma } from "@/lib/prisma";

const g = globalThis as unknown as { atlasSeed?: Promise<void> };

/** Une seule fois par démarrage : catégories par défaut et reprise d'une base plus ancienne. */
export function ensureSeed(): Promise<void> {
  g.atlasSeed ??= seed().catch((e) => { g.atlasSeed = undefined; throw e; });
  return g.atlasSeed;
}
export const resetSeed = () => { g.atlasSeed = undefined; };

async function seed() {
  const done = await prisma.setting.findUnique({ where: { key: "seeded" } });
  if (done) return;

  await prisma.$transaction(async (tx) => {
    const existing = new Set((await tx.category.findMany()).map((c) => `${c.kind}:${c.name}`));
    let order = 0;
    for (const c of DEFAULT_CATEGORIES) {
      order++;
      if (!existing.has(`${c.kind}:${c.name}`)) { await tx.category.create({ data: { ...c, sortOrder: order } }); existing.add(`${c.kind}:${c.name}`); }
    }
    // Catégories déjà utilisées dans les opérations et les récurrents.
    const used = [
      ...(await tx.transaction.findMany({ distinct: ["category", "type"], select: { category: true, type: true } })),
      ...(await tx.recurringTransaction.findMany({ distinct: ["category", "type"], select: { category: true, type: true } })),
    ];
    for (const { category, type } of used) {
      if (!category || type === "transfer" || existing.has(`${type}:${category}`)) continue;
      await tx.category.create({ data: { name: category, kind: type, sortOrder: ++order } });
      existing.add(`${type}:${category}`);
    }
    // Anciens budgets mensuels.
    for (const b of await tx.budgetCategory.findMany({ orderBy: { createdAt: "asc" } })) {
      const category = await tx.category.upsert({
        where: { name_kind: { name: b.name, kind: "expense" } },
        update: {}, create: { name: b.name, kind: "expense", color: nearestColor(b.color), sortOrder: ++order },
      });
      const month = currentMonth();
      await tx.budget.upsert({
        where: { categoryId_month: { categoryId: category.id, month } },
        update: { amount: b.monthlyLimit }, create: { categoryId: category.id, month, amount: b.monthlyLimit },
      });
    }
    await tx.setting.create({ data: { key: "seeded", value: new Date().toISOString() } });
  }, { timeout: 30_000 });
}
