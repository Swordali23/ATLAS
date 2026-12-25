import { round2, sum } from "@/lib/money";

/** Une ligne de frais annuels. `rate` à null : ils existent sans doute, mais ne sont pas renseignés. */
export interface FeeLine { id: string; kind: "holding" | "portfolio" | "insurance"; name: string; portfolio: string; value: number; rate: number | null; yearly: number }
interface Priced { id: string; name: string; value: number; holdings: { id: string; name: string; assetType: string; value: number; feeRate: number | null }[]; assuranceVie: { fraisGestion: number } | null; feeRate: number | null; operations: { date: string; costs: number }[] }

const line = (l: Omit<FeeLine, "yearly">): FeeLine => ({ ...l, yearly: round2((l.value * (l.rate ?? 0)) / 100) });
/** Une action ou une crypto n'a pas de frais de gestion ; un fonds en a toujours. */
const hasFees = (type: string) => type === "etf" || type === "other";

export function feeLines(portfolios: Priced[]): FeeLine[] {
  return portfolios.flatMap((p) => [
    ...(p.assuranceVie ? [line({ id: p.id, kind: "insurance", name: "Frais du contrat", portfolio: p.name, value: p.value, rate: p.assuranceVie.fraisGestion })]
      : p.feeRate ? [line({ id: p.id, kind: "portfolio", name: "Frais du portefeuille", portfolio: p.name, value: p.value, rate: p.feeRate })] : []),
    ...p.holdings.filter((h) => h.feeRate !== null || hasFees(h.assetType)).map((h) => line({ id: h.id, kind: "holding", name: h.name, portfolio: p.name, value: h.value, rate: h.feeRate })),
  ]).sort((a, b) => Number(a.rate !== null) - Number(b.rate !== null) || b.yearly - a.yearly);
}

export function feeSummary(portfolios: Priced[], today: string) {
  const lines = feeLines(portfolios), value = sum(portfolios.map((p) => p.value)), yearly = sum(lines.map((l) => l.yearly));
  const orders = sum(portfolios.flatMap((p) => p.operations.filter((o) => o.date.slice(0, 4) === today.slice(0, 4)).map((o) => o.costs)));
  return { lines, value, yearly, rate: value > 0 ? (yearly / value) * 100 : 0, orders, unknown: lines.filter((l) => l.rate === null).length };
}

/** Ce que les frais retirent au bout de `years` ans, à rendement brut et frais constants, sans nouveau versement. */
export function feeCost(value: number, rate: number, growth: number, years: number) {
  const gross = value * Math.pow(1 + growth / 100, years);
  return round2(gross - gross * Math.pow(1 - Math.min(100, rate) / 100, years));
}
