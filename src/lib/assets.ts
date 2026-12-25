import { daysBetween, type Day } from "@/lib/dates";
import { round2 } from "@/lib/money";

/** Biens sans cours de bourse. `change` : évolution annuelle proposée, à corriger selon le bien. */
export const ASSET_KINDS = {
  vehicule: { label: "Voiture, moto, bateau", icon: "car", color: "blue", change: -15 },
  montre: { label: "Montre ou bijou", icon: "star", color: "yellow", change: 0 },
  metal: { label: "Or et métaux précieux", icon: "coins", color: "olive", change: 0 },
  art: { label: "Art et collection", icon: "palette", color: "rose", change: 0 },
  societe: { label: "Parts de société", icon: "briefcase", color: "violet", change: 0 },
  financement: { label: "Crowdfunding, prêt accordé", icon: "hand-coins", color: "aqua", change: 0 },
  autre: { label: "Autre bien", icon: "tag", color: "gray", change: 0 },
} as const;
export type AssetKind = keyof typeof ASSET_KINDS;

export interface AssetValue { purchasePrice: number; purchaseDate: Day; currentValue: number; valuedAt: Day; yearlyChange: number; share: number }

/** Valeur entière d'un bien à une date : du prix d'achat à l'estimation, puis au rythme annuel prévu. */
export function valueOn(a: Omit<AssetValue, "share">, day: Day): number {
  if (day < a.purchaseDate) return 0;
  const valued = a.valuedAt < a.purchaseDate ? a.purchaseDate : a.valuedAt;
  if (day >= valued) return round2(a.currentValue * Math.pow(1 + Math.max(-100, a.yearlyChange) / 100, daysBetween(valued, day) / 365.25));
  return round2(a.purchasePrice + ((a.currentValue - a.purchasePrice) * daysBetween(a.purchaseDate, day)) / daysBetween(a.purchaseDate, valued));
}

/** La part qui vous revient. */
export const ownedPart = (value: number, share: number) => round2((value * share) / 100);
