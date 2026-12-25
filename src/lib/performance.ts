import type { Month } from "@/lib/dates";

/** Un mois sans cours reprend le dernier connu : une série trouée ferait croire à un saut. */
export function carryForward(byMonth: Record<Month, number>, months: Month[]): Record<Month, number> {
  const known = Object.keys(byMonth).sort(), out: Record<Month, number> = {};
  let i = 0, last: number | undefined;
  for (const m of months) { while (i < known.length && known[i] <= m) last = byMonth[known[i++]]; if (last !== undefined) out[m] = last; }
  return out;
}

/** Une ligne détenue : quantité à la fin de chaque mois, cours en euros de fin de mois, dividendes reçus dans le mois. */
export interface HeldLine { quantity: number[]; price: (number | undefined)[]; income: number[] }

/**
 * Performance cumulée, base 1, neutre aux versements : chaque mois compte la variation des titres
 * déjà détenus à la fin du mois d'avant. Un achat ou une vente ne la fait donc pas bouger.
 */
export function performanceIndex(length: number, lines: HeldLine[]): (number | null)[] {
  const out: (number | null)[] = [];
  let index: number | null = null;
  for (let i = 0; i < length; i++) {
    let start = 0, end = 0;
    if (i > 0) for (const l of lines) {
      const q = l.quantity[i - 1], a = l.price[i - 1], b = l.price[i];
      if (q > 1e-9 && a && b) { start += q * a; end += q * b + l.income[i]; }
    }
    if (start > 0) {
      if (index === null) { index = 1; out[i - 1] = 1; }
      index *= end / start;
    }
    out[i] = index;
  }
  return out;
}

export interface PerformancePoint { month: Month; own: number | null; [index: string]: number | string | null }

/** Ramène chaque série à 0 % au premier mois où toutes deux existent. */
export function comparison(points: PerformancePoint[], key: string): { month: Month; own: number; index: number }[] {
  const both = points.filter((p) => typeof p.own === "number" && typeof p[key] === "number");
  if (!both.length) return [];
  const own = both[0].own as number, index = both[0][key] as number;
  return both.map((p) => ({ month: p.month, own: (p.own as number) / own - 1, index: (p[key] as number) / index - 1 }));
}

/** Indices de comparaison, suivis par un fonds coté en euros qui réinvestit ses dividendes. */
export const INDEXES = { monde: { name: "MSCI World", symbol: "IWDA.AS" }, sp500: { name: "S&P 500", symbol: "SXR8.DE" }, cac: { name: "CAC 40", symbol: "CACC.PA" } } as const;
export type IndexKey = keyof typeof INDEXES;
