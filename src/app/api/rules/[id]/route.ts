import { route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

export const DELETE = route(async ({ params }) => { await prisma.categoryRule.delete({ where: { id: params.id } }); });
