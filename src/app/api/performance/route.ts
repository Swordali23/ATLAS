import { route } from "@/lib/server/api";
import { getPerformance } from "@/lib/server/performance";
export const GET = route(async () => getPerformance());
