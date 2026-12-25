import { addMonthsToDay, type Day } from "@/lib/dates";
import { round2, sum } from "@/lib/money";

/** Règles en vigueur en 2026 : 12,8 % d'impôt et 18,6 % de prélèvements sociaux hors PEA de plus de 5 ans. */
export const TAX_YEAR = 2026, FLAT = 0.314, SOCIAL = 0.186, IFI_THRESHOLD = 1_300_000;

interface Op { type: string; date: Day; gain: number | null; total: number }
interface Taxed { id: string; name: string; type: string; openedAt: Day | null; gain: number; whole: boolean; operations: Op[] }

/** Ventes et dividendes de l'année sur les comptes-titres. Une perte se déduit des gains, jamais des dividendes. */
export function yearlyTax(portfolios: Taxed[], year: string) {
  const ops = portfolios.filter((p) => p.type === "CTO" || p.type === "OTHER").flatMap((p) => p.operations.filter((o) => o.date.startsWith(year)));
  const sales = sum(ops.filter((o) => o.gain !== null).map((o) => o.gain!)), dividends = sum(ops.filter((o) => o.type === "dividend" || o.type === "coupon").map((o) => o.total));
  const crypto = sum(portfolios.filter((p) => p.type === "CRYPTO").flatMap((p) => p.operations.filter((o) => o.date.startsWith(year) && o.gain !== null).map((o) => o.gain!)));
  return { sales, dividends, crypto, loss: Math.max(0, round2(-sales)), tax: round2((Math.max(0, sales) + dividends) * FLAT) };
}

/** Ce que coûterait un retrait total d'un PEA, et la date des 5 ans. Les ventes et dividendes passés, restés dans le PEA, seraient taxés aussi. */
export function peaStatus(p: Pick<Taxed, "openedAt" | "gain" | "operations">, today: Day) {
  if (!p.openedAt) return null;
  const matureOn = addMonthsToDay(p.openedAt, 60), mature = today >= matureOn;
  const gain = p.gain + sum(p.operations.map((o) => o.gain ?? (o.type === "dividend" || o.type === "coupon" ? o.total : 0)));
  return { matureOn, mature, tax: round2(Math.max(0, gain) * (mature ? SOCIAL : FLAT)) };
}

/** Valeur nette retenue pour l'impôt sur la fortune immobilière : la résidence principale compte pour 70 %. */
export function ifiBase(estates: { type: string; owned: number; purchaseDate: Day; loan: { remaining: number } | null }[], today: Day) {
  const list = estates.filter((e) => e.purchaseDate <= today), taxed = (e: (typeof list)[number]) => (e.type === "residence_principale" ? 0.7 : 1);
  return round2(Math.max(0, sum(list.map((e) => (e.owned - (e.loan?.remaining ?? 0)) * taxed(e)))));
}
