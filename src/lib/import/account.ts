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
