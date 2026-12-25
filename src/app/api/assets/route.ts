import { route, withDates } from "@/lib/server/api";
import { assetSchema } from "@/lib/server/schemas";
import { listAssets } from "@/lib/server/wealth";
import { prisma } from "@/lib/prisma";
export const GET = route(async () => listAssets());
export const POST = route(async ({ body }) => prisma.asset.create({ data: withDates(await body(assetSchema), "purchaseDate", "valuedAt") }));
