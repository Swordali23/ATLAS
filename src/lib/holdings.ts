import { round2 } from "@/lib/money";

export interface Position { quantity: number; averagePrice: number }
export interface Operation { type: "buy" | "sell"; quantity: number; price: number; fees: number }

const EPS = 1e-9;

/**
 * Applique un achat ou une vente. Le prix de revient moyen inclut les frais d'achat ;
 * une vente ne le modifie pas et dégage une plus-value réalisée, frais déduits.
 */
export function applyOperation(p: Position | null, op: Operation): { position: Position | null; realized: number | null } {
  if (op.type === "buy") {
    const q = p?.quantity ?? 0;
    const quantity = q + op.quantity;
    return { position: { quantity, averagePrice: (q * (p?.averagePrice ?? 0) + op.quantity * op.price + op.fees) / quantity }, realized: null };
  }
  if (!p || op.quantity > p.quantity + EPS) throw new RangeError("Quantité vendue supérieure à la quantité détenue");
  const quantity = p.quantity - op.quantity;
  return {
    position: quantity <= EPS ? null : { quantity, averagePrice: p.averagePrice },
    realized: round2(op.quantity * (op.price - p.averagePrice) - op.fees),
  };
}

/** Annule une opération (la dernière saisie, en pratique). */
export function revertOperation(p: Position | null, op: Operation & { realized: number | null }): Position | null {
  if (op.type === "sell") {
    const quantity = (p?.quantity ?? 0) + op.quantity;
    // Prix de revient d'origine, retrouvé depuis la plus-value enregistrée.
    const cost = op.realized !== null ? op.price - (op.realized + op.fees) / op.quantity : op.price;
    return { quantity, averagePrice: p ? p.averagePrice : cost };
  }
  if (!p || p.quantity + EPS < op.quantity) throw new RangeError("Des titres de cet achat ont déjà été vendus");
  const quantity = p.quantity - op.quantity;
  if (quantity <= EPS) return null;
  return { quantity, averagePrice: Math.max(0, (p.quantity * p.averagePrice - op.quantity * op.price - op.fees) / quantity) };
}

type Recorded = Operation & { id: string; realized: number | null };

/**
 * Position une fois l'opération `id` retirée. `ops` est l'historique du titre dans l'ordre
 * de saisie : on remonte à la position de départ, puis on rejoue tout sans cette opération.
 * Les plus-values des ventes suivantes changent avec le prix de revient.
 */
export function removeOperation(p: Position | null, ops: Recorded[], id: string): { position: Position | null; realized: Map<string, number> } {
  const realized = new Map<string, number>();
  const target = ops.find((o) => o.id === id);
  if (!target) return { position: p, realized };
  let start: Position | null = p;
  try { for (const o of [...ops].reverse()) start = revertOperation(start, o); }
  // Position modifiée à la main entre-temps : on ne corrige que cette opération.
  catch { return { position: revertOperation(p, target), realized }; }
  for (const o of ops) {
    if (o.id === id) continue;
    const r = applyOperation(start, o);
    start = r.position;
    if (r.realized !== null && r.realized !== o.realized) realized.set(o.id, r.realized);
  }
  return { position: start, realized };
}

/** Fiscalité indicative d'une assurance vie : ancienneté et abattement après 8 ans. */
export function lifeInsurance({ openedAt, paid, value, today, couple = false }: { openedAt: string; paid: number; value: number; today: string; couple?: boolean }) {
  const [y1, m1, d1] = openedAt.split("-").map(Number);
  const [y2, m2, d2] = today.split("-").map(Number);
  let months = (y2 - y1) * 12 + (m2 - m1);
  if (d2 < d1) months--;
  months = Math.max(0, months);
  const mature = months >= 96;
  const gain = round2(value - paid);
  const allowance = mature ? (couple ? 9200 : 4600) : 0;
  const social = Math.max(0, gain) * 0.172;
  // Après 8 ans : 7,5 % sur les gains des 150 000 premiers euros versés, 12,8 % sur le reste. L'abattement se déduit d'abord des premiers.
  const low = mature ? Math.max(0, gain) * Math.min(1, paid > 0 ? 150_000 / paid : 1) : 0, high = Math.max(0, gain) - low;
  const income = Math.max(0, low - allowance) * 0.075 + Math.max(0, high - Math.max(0, allowance - low)) * 0.128;
  return { months, years: Math.floor(months / 12), mature, gain, allowance, tax: round2(social + income) };
}
