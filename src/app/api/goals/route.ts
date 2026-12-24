import { z } from "zod";
import { toDay } from "@/lib/dates";
import { f, route, withDates } from "@/lib/server/api";
import { averageMonthly } from "@/lib/server/queries";
import { prisma } from "@/lib/prisma";

export const GET = route(async () => {
  const [goals, average] = await Promise.all([prisma.savingsGoal.findMany({ include: { account: { select: { name: true, balance: true } } }, orderBy: { createdAt: "asc" } }), averageMonthly()]);
  return { items: goals.map((g) => ({ ...g, deadline: g.deadline ? toDay(g.deadline) : null, current: g.account ? Math.max(0, g.account.balance) : g.currentAmount })), monthlySavings: average.net };
});

const schema = z.object({ name: f.text.max(60), targetAmount: f.positive, currentAmount: f.zeroPlus.default(0), deadline: f.day.nullish(), color: f.color.default("blue"), icon: f.icon.default("target"), accountId: f.id.nullish() });
export const POST = route(async ({ body }) => prisma.savingsGoal.create({ data: withDates(await body(schema), "deadline") }));
