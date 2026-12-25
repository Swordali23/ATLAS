import { daysBetween, type Day } from "@/lib/dates";
import { normalize } from "@/lib/text";

/** Livrets et plans courants, du plus précis au plus général. */
const SAVINGS: [name: string, match: RegExp][] = [
  ["Livret A", /\blivret a\b/], ["Livret jeune", /\blivret jeune\b/], ["LDDS", /\b(ldds?|developpement durable)\b/], ["LEP", /\b(lep|epargne populaire)\b/],
  ["PEL", /\b(pel|plan d? ?epargne logement)\b/], ["CEL", /\b(cel|compte d? ?epargne logement)\b/], ["PEA", /\b(pea|epargne en actions)\b/], ["Livret", /\b(livret|compte sur livret|csl)\b/], ["Épargne", /\bepargne\b/],
];
/** « Livret A n° 123 » donne « Livret A » ; `null` pour un compte courant. */
export const savingsName = (title: string) => { const n = normalize(title); return SAVINGS.find(([, match]) => match.test(n))?.[0] ?? null; };

/** Compte d'Atlas qui correspond au titre lu dans un relevé, ou le nom à donner au nouveau. */
export function accountFor(title: string, accounts: { id: string; name: string; type: string }[]): { id: string | null; name: string } {
  const saving = savingsName(title), n = normalize(title);
  // Un livret ne tombe jamais par défaut sur un autre compte : ses opérations et son solde s'y mélangeraient.
  if (saving) return { id: accounts.find((a) => a.type !== "checking" && savingsName(a.name) === saving)?.id ?? null, name: saving };
  const checking = accounts.filter((a) => a.type === "checking");
  return { id: (checking.find((a) => normalize(a.name).length > 5 && n.includes(normalize(a.name))) ?? checking[0])?.id ?? null, name: "Compte courant" };
}

export interface Livret { id: string; name: string; balanceAt: Day }
const VAGUE = new Set(["Livret", "Épargne"]);

/**
 * Livret concerné par chaque ligne d'un relevé de compte courant, ou `null`.
 * Ni les virements déjà compris dans le solde du livret (`balanceAt`), ni ceux que son propre relevé a déjà apportés (`known`, vus du livret).
 */
export function livretLinks(rows: { date: Day; label: string; amount: number }[], livrets: Livret[], known: { accountId: string; date: Day; amount: number }[]): (string | null)[] {
  const left = [...known];
  return rows.map((r) => {
    const kind = savingsName(r.label);
    const n = normalize(r.label), named = livrets.filter((l) => normalize(l.name).length > 3 && n.includes(normalize(l.name)));
    // « VIR EPARGNE » ne dit pas lequel : évident seulement s'il n'y en a qu'un.
    const found = named.length ? named : !kind ? [] : VAGUE.has(kind) ? livrets : livrets.filter((l) => savingsName(l.name) === kind);
    if (found.length !== 1) return null;
    const twin = left.findIndex((k) => k.accountId === found[0].id && Math.abs(k.amount + r.amount) < 0.005 && Math.abs(daysBetween(k.date, r.date)) <= 3);
    if (twin >= 0) { left.splice(twin, 1); return null; }
    return r.date > found[0].balanceAt ? found[0].id : null;
  });
}
