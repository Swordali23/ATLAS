import { z } from "zod";
import { toDay } from "@/lib/dates";
import { shareBalances } from "@/lib/goals";
import { f, route, withDates } from "@/lib/server/api";
import { averageMonthly, euroConverter } from "@/lib/server/queries";
import { prisma } from "@/lib/prisma";

export const GET = route(async () => {
  const [goals, average, euros] = await Promise.all([prisma.savingsGoal.findMany({ include: { account: { select: { name: true, balance: true, currency: true } } }, orderBy: { createdAt: "asc" } }), averageMonthly(), euroConverter()]);
  const shares = shareBalances(goals.map((g) => ({ ...g, balance: g.account ? euros(g.account.balance, g.account.currency) : 0 })));
  return { items: goals.map((g) => ({ ...g, deadline: g.deadline ? toDay(g.deadline) : null, ...shares.get(g.id)! })), monthlySavings: average.net };
});

const schema = z.object({ name: f.text.max(60), targetAmount: f.positive, currentAmount: f.zeroPlus.default(0), deadline: f.day.nullish(), color: f.color.default("blue"), icon: f.icon.default("target"), accountId: f.id.nullish() });
export const POST = route(async ({ body }) => prisma.savingsGoal.create({ data: withDates(await body(schema), "deadline") }));
