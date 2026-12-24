import { ApiError, route } from "@/lib/server/api";
import { getHistory, getQuotes, RANGES, type Range } from "@/lib/server/market";
export const GET = route(async ({ query }) => {
  const symbol = query.get("symbol") ?? "", range = query.get("range") ?? "1mo";
  if (!symbol || symbol.length > 30 || !(range in RANGES)) throw new ApiError("Demande de cours invalide.");
  const [points, quotes] = await Promise.all([getHistory(symbol, range as Range), query.get("quote") ? getQuotes([symbol]) : null]);
  return { points, quote: quotes?.[symbol.toUpperCase()] ?? null };
});
