import { route, withDates } from "@/lib/server/api";
import { assetSchema } from "@/lib/server/schemas";
import { prisma } from "@/lib/prisma";
export const PATCH = route(async ({ params, patch }) => prisma.asset.update({ where: { id: params.id }, data: withDates(await patch(assetSchema), "purchaseDate", "valuedAt") }));
export const DELETE = route(async ({ params }) => { await prisma.asset.delete({ where: { id: params.id } }); });
