import { route, withDates } from "@/lib/server/api";
import { realEstateSchema } from "@/lib/server/schemas";
import { prisma } from "@/lib/prisma";
export const PATCH = route(async ({ params, body }) => prisma.realEstate.update({ where: { id: params.id }, data: withDates(await body(realEstateSchema.partial()), "purchaseDate") }));
export const DELETE = route(async ({ params }) => { await prisma.realEstate.delete({ where: { id: params.id } }); });
