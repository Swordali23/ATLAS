import { route } from "@/lib/server/api";
import { getInvestments } from "@/lib/server/wealth";
export const GET = route(async () => getInvestments());
