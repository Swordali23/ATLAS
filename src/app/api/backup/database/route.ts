import { route } from "@/lib/server/api";
import { restoreDatabase } from "@/lib/server/backup";

export const POST = route(async ({ bytes }) => restoreDatabase(await bytes()));
