import { isValidDay } from "@/lib/dates";
import { ApiError, route } from "@/lib/server/api";
import { getReport } from "@/lib/server/queries";

export const GET = route(async ({ query }) => {
  const from = query.get("from") ?? "", to = query.get("to") ?? "";
  if (!isValidDay(from) || !isValidDay(to) || from > to) throw new ApiError("Période invalide.");
  return getReport(from, to, query.get("account") || undefined);
});
