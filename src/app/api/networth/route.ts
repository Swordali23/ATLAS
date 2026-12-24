import { route } from "@/lib/server/api";
import { getNetWorth } from "@/lib/server/wealth";
export const GET = route(async () => getNetWorth());
