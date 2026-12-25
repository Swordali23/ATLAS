import { z } from "zod";
import { round2 } from "@/lib/money";
import { today, toDate } from "@/lib/dates";
import { f, route } from "@/lib/server/api";
import { listAccounts } from "@/lib/server/wealth";
import { prisma } from "@/lib/prisma";

export const GET = route(async () => listAccounts());

const schema = z.object({
  name: f.text.max(60), type: z.enum(["checking", "savings", "credit", "cash"]), balance: f.money.default(0), currency: f.currency.default("EUR"),
  color: f.color.default("blue"), icon: f.icon.default("wallet"), institution: f.text.max(60).nullish(), interestRate: z.number().min(0).max(100).nullish(),
});

export const POST = route(async ({ body }) => { const data = await body(schema); return prisma.account.create({ data: { ...data, balance: round2(data.balance), balanceAt: toDate(today()) } }); });
