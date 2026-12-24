import { z } from "zod";
import { route } from "@/lib/server/api";
import { listCopies, restoreCopy } from "@/lib/server/backup";

export const GET = route(listCopies);

export const POST = route(async ({ body }) => restoreCopy((await body(z.object({ name: z.string().max(100) }))).name));
