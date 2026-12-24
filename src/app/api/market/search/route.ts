import { route } from "@/lib/server/api";
import { searchMarket } from "@/lib/server/market";
export const GET = route(async ({ query }) => {
  const q = query.get("q")?.trim() ?? "";
  if (q.length < 2) return { items: [], offline: false };
  const items = await searchMarket(q);
  return { items: items ?? [], offline: items === null };
});
