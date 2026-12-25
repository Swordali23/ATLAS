import { round2, sum } from "@/lib/money";

/** Secteurs tels que Yahoo Finance les nomme. */
export const SECTORS: Record<string, string> = {
  Technology: "Technologie", "Financial Services": "Banque et assurance", Healthcare: "Santé", "Consumer Cyclical": "Consommation et loisirs", "Consumer Defensive": "Alimentation et quotidien",
  Industrials: "Industrie", Energy: "Énergie", "Basic Materials": "Matériaux et chimie", "Communication Services": "Médias et télécoms", Utilities: "Eau, gaz, électricité", "Real Estate": "Immobilier coté",
};
export const FUNDS = "Fonds (plusieurs secteurs)", UNKNOWN = "Non déterminé";

/** Actions par secteur ; un fonds en réunit plusieurs et reste à part. Cryptos et titres sans secteur exclus. */
export function sectorShares(positions: { symbol: string; assetType: string; value: number }[], sectors: Record<string, string>) {
  const kept = positions.filter((p) => p.assetType === "stock" || p.assetType === "etf"), total = sum(kept.map((p) => p.value)), by = new Map<string, number>();
  for (const p of kept) { const name = p.assetType === "etf" ? FUNDS : SECTORS[sectors[p.symbol]] ?? UNKNOWN; by.set(name, (by.get(name) ?? 0) + p.value); }
  return [...by].map(([name, value]) => ({ name, value: round2(value), share: total > 0 ? value / total : 0 })).sort((a, b) => b.value - a.value);
}
