import { formatPercent } from "@/lib/money";
import { normalize } from "@/lib/text";

export interface Position { symbol: string; name: string; assetType: string; value: number }

const WORLD = /\b(msci world|world|acwi|all country|all world|monde|global|cw8|ewld|iwda|vwce|wpea|dcam)\b/;
const REGIONS: [string, RegExp][] = [
  ["États-Unis", /\b(s&p|sp 500|s p 500|nasdaq|usa|us|dow jones|russell|united states|america)\b/],
  ["Émergents", /\b(emerging|emergents|em|china|chine|india|inde|brazil|taiwan)\b/],
  ["Europe", /\b(europe|euro stoxx|stoxx|eurozone|emu|zone euro|dax|cac)\b/],
  ["Asie-Pacifique", /\b(japan|japon|topix|nikkei|pacific|asia|asie|korea)\b/],
];
const SUFFIX: Record<string, string> = {
  PA: "France", L: "Royaume-Uni", DE: "Europe", F: "Europe", AS: "Europe", BR: "Europe", MI: "Europe", MC: "Europe", LS: "Europe", SW: "Europe",
  ST: "Europe", CO: "Europe", HE: "Europe", OL: "Europe", VI: "Europe", IR: "Europe", T: "Asie-Pacifique", HK: "Asie-Pacifique", AX: "Asie-Pacifique",
  KS: "Asie-Pacifique", SS: "Émergents", SZ: "Émergents", NS: "Émergents", BO: "Émergents", SA: "Émergents", TO: "Canada", V: "Canada",
};

export const isWorldFund = (p: { symbol: string; name: string; assetType: string }) => p.assetType === "etf" && WORLD.test(normalize(`${p.symbol} ${p.name}`));

/** Zone d'une position. Un fonds est classé par ce qu'il contient, pas par sa place de cotation. */
export function regionOf(p: { symbol: string; name: string; assetType: string }): string {
  if (p.assetType === "crypto") return "Crypto";
  if (p.assetType === "etf") {
    const s = normalize(`${p.symbol} ${p.name}`);
    if (WORLD.test(s) && !/\bex usa?\b/.test(s)) return "Monde";
    const r = REGIONS.find(([, re]) => re.test(s));
    return r ? r[0] : "Non déterminé";
  }
  if (p.assetType !== "stock") return "Non déterminé";
  const suffix = p.symbol.match(/\.([A-Z]+)$/)?.[1];
  return suffix ? SUFFIX[suffix] ?? "Non déterminé" : "États-Unis";
}

export interface ScorePart { label: string; points: number; max: number; hint: string }

/** Score de diversification sur 100 : quatre critères de 25 points. */
export function diversification(positions: Position[], classes: Record<string, number>): { score: number; parts: ScorePart[] } {
  const total = positions.reduce((s, p) => s + p.value, 0);
  const world = positions.some(isWorldFund);
  const biggest = [...positions].sort((a, b) => b.value - a.value)[0];
  // Un fonds mondial contient déjà des centaines de sociétés : il n'est pas une concentration.
  const biggestShare = biggest && total > 0 && !isWorldFund(biggest) ? biggest.value / total : 0;
  const regions = new Map<string, number>();
  for (const p of positions) { const r = regionOf(p); if (r !== "Monde") regions.set(r, (regions.get(r) ?? 0) + p.value); }
  const [topRegion, topValue] = [...regions].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  const regionShare = total > 0 ? topValue / total : 0;
  const n = positions.length;
  // Une classe à 1 % du patrimoine ne répartit rien.
  const wealth = Object.values(classes).reduce((s, v) => s + Math.max(0, v), 0);
  const classCount = Object.values(classes).filter((v) => v > 0 && v / wealth >= 0.05).length;
  const parts: ScorePart[] = [
    { label: "Nombre de lignes", max: 25, points: world ? 25 : n >= 15 ? 25 : n >= 10 ? 20 : n >= 5 ? 12 : n >= 2 ? 5 : 0, hint: world ? "Un fonds mondial suffit à répartir sur des centaines d’entreprises" : `${n} ligne${n > 1 ? "s" : ""} détenue${n > 1 ? "s" : ""}` },
    { label: "Poids de la plus grosse ligne", max: 25, points: !n ? 0 : biggestShare < 0.1 ? 25 : biggestShare < 0.2 ? 18 : biggestShare < 0.35 ? 10 : 3, hint: biggestShare > 0 ? `${biggest.name} : ${formatPercent(biggestShare, { digits: 0 })}` : "Aucune ligne isolée ne domine" },
    { label: "Répartition géographique", max: 25, points: !n ? 0 : regionShare < 0.4 ? 25 : regionShare < 0.6 ? 16 : regionShare < 0.8 ? 8 : 2, hint: topRegion ? `${topRegion} : ${formatPercent(regionShare, { digits: 0 })}` : "Exposition mondiale" },
    { label: "Classes d’actifs", max: 25, points: classCount >= 4 ? 25 : classCount === 3 ? 19 : classCount === 2 ? 11 : 4, hint: `${classCount} classe${classCount > 1 ? "s pèsent" : " pèse"} au moins 5 % du patrimoine` },
  ];
  return { score: parts.reduce((s, p) => s + p.points, 0), parts };
}

/** `{montant}` dans le texte est remplacé par `amount` à l'écran, qui sait s'il doit être masqué. */
export interface Advice { id: string; tone: "warn" | "info" | "good"; title: string; text: string; amount?: number; href: string; action: string }

export interface AdviceInput {
  classes: Record<string, number>; positions: (Position & { portfolioType: string })[]; portfolioTypes: string[];
  cash: number; monthlyExpense: number; hasBudget: boolean; debts: number;
}

/** Repères généraux, calculés depuis la situation réelle. Ce ne sont pas des conseils personnalisés. */
export function advice(i: AdviceInput): Advice[] {
  const out: Advice[] = [];
  const financial = Object.entries(i.classes).filter(([k]) => k !== "Immobilier" && k !== "Autres biens").reduce((s, [, v]) => s + Math.max(0, v), 0);
  const months = i.monthlyExpense > 0 ? i.cash / i.monthlyExpense : null;
  if (months !== null && months < 3) out.push({ id: "cash-low", tone: "warn", title: "Épargne de précaution à renforcer", text: `Vos liquidités couvrent ${months < 1 ? "moins d’un mois" : `${months.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} mois`} de dépenses. Un repère courant est de 3 à 6 mois, soit {montant} au minimum.`, amount: i.monthlyExpense * 3, href: "/objectifs", action: "Créer un objectif" });
  if (months !== null && months > 12 && i.cash > 15_000) out.push({ id: "cash-high", tone: "info", title: "Beaucoup d’argent qui dort", text: `Vos liquidités couvrent ${Math.round(months)} mois de dépenses. Au-delà de 6 mois, l’inflation grignote ce qui n’est pas placé.`, href: "/simulateurs?vue=epargne", action: "Simuler un placement" });
  const crypto = i.classes["Crypto"] ?? 0;
  if (financial > 0 && crypto / financial > 0.2) out.push({ id: "crypto", tone: "warn", title: "Exposition crypto élevée", text: `Les cryptos pèsent ${formatPercent(crypto / financial, { digits: 0 })} de votre patrimoine financier. C’est la classe d’actifs la plus volatile.`, href: "/investissements", action: "Voir les positions" });
  const total = i.positions.reduce((s, p) => s + p.value, 0);
  const big = [...i.positions].sort((a, b) => b.value - a.value).find((p) => !isWorldFund(p));
  if (big && total > 0 && i.positions.length > 1 && big.value / total > 0.35) out.push({ id: "line", tone: "warn", title: "Une ligne domine le portefeuille", text: `${big.name} représente ${formatPercent(big.value / total, { digits: 0 })} de vos placements : sa baisse se verrait tout de suite.`, href: "/investissements", action: "Voir les positions" });
  if (i.positions.some((p) => p.assetType === "stock") && !i.positions.some(isWorldFund)) out.push({ id: "world", tone: "info", title: "Pas de fonds mondial", text: "Un fonds indiciel monde répartit le risque sur plus de mille entreprises, avec des frais faibles.", href: "/investissements", action: "Ajouter une position" });
  if (!i.portfolioTypes.includes("PEA") && i.positions.some((p) => p.portfolioType === "CTO" && /\.(PA|AS|BR|DE|MI|MC|LS)$/.test(p.symbol))) out.push({ id: "pea", tone: "info", title: "Des titres européens hors PEA", text: "Certains de vos titres en compte-titres semblent éligibles au PEA, dont les gains sont exonérés d’impôt sur le revenu après 5 ans.", href: "/investissements", action: "Voir les portefeuilles" });
  if (i.positions.length > 0 && !i.portfolioTypes.includes("ASSURANCE_VIE")) out.push({ id: "av", tone: "info", title: "Pas d’assurance vie", text: "Son avantage fiscal dépend de l’ancienneté du contrat : l’ouvrir tôt, même avec peu, fait démarrer le compteur des 8 ans.", href: "/investissements", action: "Ajouter un contrat" });
  if (!i.hasBudget && i.monthlyExpense > 0) out.push({ id: "budget", tone: "info", title: "Aucun budget défini", text: "Vous dépensez en moyenne {montant} par mois. Atlas peut proposer un budget à partir de vos habitudes.", amount: i.monthlyExpense, href: "/budget", action: "Définir mon budget" });
  if (!out.length) out.push({ id: "ok", tone: "good", title: "Rien à signaler", text: "Vos repères sont tous au vert.", href: "/patrimoine", action: "Voir le patrimoine" });
  return out;
}
