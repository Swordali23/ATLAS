import { z } from "zod";
import { f, route, withDates } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

const schema = z.object({ name: f.text.max(60), targetAmount: f.positive, currentAmount: f.zeroPlus, deadline: f.day.nullable(), color: f.color, icon: f.icon, accountId: f.id.nullable() }).partial();
export const PATCH = route(async ({ params, body }) => prisma.savingsGoal.update({ where: { id: params.id }, data: withDates(await body(schema), "deadline") }));
export const DELETE = route(async ({ params }) => { await prisma.savingsGoal.delete({ where: { id: params.id } }); });
