import { route, withDates } from "@/lib/server/api";
import { realEstateSchema } from "@/lib/server/schemas";
import { listRealEstate } from "@/lib/server/wealth";
import { prisma } from "@/lib/prisma";
export const GET = route(async () => listRealEstate());
export const POST = route(async ({ body }) => prisma.realEstate.create({ data: withDates(await body(realEstateSchema), "purchaseDate") }));
