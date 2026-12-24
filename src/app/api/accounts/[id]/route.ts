import { z } from "zod";
import { round2 } from "@/lib/money";
import { f, route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  name: f.text.max(60), type: z.enum(["checking", "savings", "credit", "cash"]), balance: f.money, currency: f.currency, color: f.color, icon: f.icon,
  institution: f.text.max(60).nullable(), interestRate: z.number().min(0).max(100).nullable(), isArchived: z.boolean(),
}).partial();

export const PATCH = route(async ({ params, body }) => { const data = await body(schema); return prisma.account.update({ where: { id: params.id }, data: { ...data, ...(data.balance !== undefined && { balance: round2(data.balance) }) } }); });

export const DELETE = route(async ({ params }) => {
  await prisma.$transaction([
    // Les virements vers ce compte restent côté émetteur, comme de simples sorties d'argent.
    prisma.transaction.updateMany({ where: { toAccountId: params.id }, data: { type: "expense", category: "Virement interne", toAccountId: null } }),
    prisma.account.delete({ where: { id: params.id } }),
  ]);
});
