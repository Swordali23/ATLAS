import { today } from "@/lib/dates";
import { route } from "@/lib/server/api";
import { dump, restore, transactionsCsv, wipe } from "@/lib/server/backup";
import { z } from "zod";

const download = (body: string, name: string, type: string) => new Response(body, { headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });

export const GET = route(async ({ query }) => query.get("format") === "csv"
  ? download(await transactionsCsv(), `atlas-operations-${today()}.csv`, "text/csv; charset=utf-8")
  : download(JSON.stringify(await dump()), `atlas-sauvegarde-${today()}.json`, "application/json"));

export const POST = route(async ({ body }) => restore(await body(z.unknown())));

export const DELETE = route(async ({ body }) => { await body(z.object({ confirm: z.literal("EFFACER") })); return wipe(); });
