import { regionOf } from "@/lib/analysis";
import { fillAmounts, type Check, type Subscription } from "@/lib/checks";
import { formatDay, formatPeriod, type Day } from "@/lib/dates";
import { formatMoneyRound, formatPercent, formatPrice, formatQuantity, sum } from "@/lib/money";

interface Line { symbol: string; name: string; assetType: string; quantity: number; averagePrice: number; currency: string; price: number; priceCurrency: string; source: string; value: number; gain: number; gainPercent: number }
interface Operation { date: Day; type: string; symbol: string; name: string; quantity: number; price: number; currency: string }
interface Portfolio { name: string; whole: boolean; type: string; openedAt: Day | null; value: number; cost: number; gain: number; gainPercent: number; cash: number; currency: string; assuranceVie: { dateOuverture: Day; valeurRachat: number } | null; holdings: Line[]; operations: Operation[] }
export interface SummaryInput { value: number; cost: number; gain: number; gainPercent: number; realized: number; dividends: number; portfolios: Portfolio[] }

const TYPES: Record<string, string> = { stock: "Action", etf: "Fonds", crypto: "Crypto", bond: "Obligation", other: "Autre" };
const SOURCES: Record<string, string> = { last: "dernier cours connu", manual: "prix saisi à la main", cost: "prix d’achat, faute de cours" };
const KINDS: Record<string, string> = { buy: "Achat", sell: "Vente", dividend: "Dividende", coupon: "Coupon" };
const MAX_OPERATIONS = 40;

// Espaces et signe moins ordinaires : ils se collent mieux.
const finish = (parts: string[]) => parts.join("\n\n").replace(/[\u00a0\u202f]/g, " ").replace(/−/g, "-");
const row = (cells: string[]) => `| ${cells.map((c) => c.replace(/\s*[|\n]\s*/g, " ")).join(" | ")} |`;
const table = (head: string[], rows: string[][]) => [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");

/**
 * Texte à coller dans une conversation avec Claude. Uniquement les investissements : ni compte
 * bancaire, ni dépense, ni note. Sans `amounts`, seuls les pourcentages et les cours publics restent.
 */
export function investmentsSummary(d: SummaryInput, { today, amounts, labels }: { today: Day; amounts: boolean; labels: Record<string, string> }): string {
  const signed = (n: number) => formatPercent(n, { sign: true });
  const share = (v: number) => (d.value > 0 ? formatPercent(v / d.value) : "0 %");
  const lines = d.portfolios.flatMap((p) => p.holdings);
  const split = (key: (h: Line) => string) => {
    const by = new Map<string, number>();
    const add = (k: string, v: number) => by.set(k, (by.get(k) ?? 0) + v);
    for (const h of lines) add(key(h), h.value);
    // Espèces et contrats sans détail : sans eux, les parts ne feraient pas 100 %.
    for (const p of d.portfolios) { const rest = p.value - p.holdings.reduce((t, h) => t + h.value, 0); if (rest >= 0.5) add(p.assuranceVie ? "Assurance vie (sans détail)" : "Espèces", rest); }
    return [...by].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${share(v)}`).join(", ");
  };
  const out = [
    `Voici un résumé de mes investissements, préparé par Atlas le ${formatDay(today)}. Dis-moi simplement si c’est bien réparti, quels sont les principaux risques et ce que je devrais regarder. Appuie-toi sur ces chiffres sans en inventer, et demande-moi ce qui te manque.`,
    "## Vue d’ensemble",
    [
      ...(amounts ? [`- Valeur : ${formatMoneyRound(d.value)}, pour ${formatMoneyRound(d.cost)} investis`, `- Gain ou perte : ${formatMoneyRound(d.gain)} (${signed(d.gainPercent)})`] : [`- Gain ou perte : ${signed(d.gainPercent)}`]),
      ...(amounts && d.realized ? [`- Gains réalisés sur les ventes : ${formatMoneyRound(d.realized)}`] : []),
      ...(amounts && d.dividends ? [`- Dividendes reçus : ${formatMoneyRound(d.dividends)}`] : []),
      ...(d.value > 0 ? [`- Par type : ${split((h) => TYPES[h.assetType] ?? "Autre")}`, `- Par zone : ${split(regionOf)}`] : []),
    ].join("\n"),
  ];
  for (const p of d.portfolios) {
    const opened = p.assuranceVie?.dateOuverture ?? p.openedAt;
    const label = labels[p.type] ?? p.type;
    const insured = p.whole;
    out.push(`## ${p.name}${label !== p.name ? ` (${label})` : ""}`);
    out.push([
      `- ${share(p.value)} du total${opened ? `, ouvert le ${formatDay(opened)}` : ""}`,
      `- ${amounts ? `Valeur : ${formatMoneyRound(p.value)}, gain ou perte : ${formatMoneyRound(p.gain)} (${signed(p.gainPercent)})` : `Gain ou perte : ${signed(p.gainPercent)}`}`,
      ...(amounts && !insured && p.cash > 0 ? [`- Espèces : ${formatMoneyRound(p.cash, p.currency)}`] : []),
    ].join("\n"));
    if (!p.holdings.length) continue;
    out.push(table(
      ["Titre", "Symbole", "Type", "Zone", "Part du total", "Cours", "Gain ou perte", ...(amounts ? ["Quantité", "Prix de revient", "Valeur"] : [])],
      [...p.holdings].sort((a, b) => b.value - a.value).map((h) => [
        h.name, h.symbol, TYPES[h.assetType] ?? "Autre", regionOf(h), share(h.value), `${formatPrice(h.price, h.priceCurrency)}${SOURCES[h.source] ? ` (${SOURCES[h.source]})` : ""}`, signed(h.gainPercent),
        ...(amounts ? [formatQuantity(h.quantity), formatPrice(h.averagePrice, h.currency), formatMoneyRound(h.value)] : []),
      ]),
    ));
  }
  const operations = d.portfolios.flatMap((p) => p.operations.map((o) => ({ ...o, portfolio: p.name }))).sort((a, b) => b.date.localeCompare(a.date));
  if (amounts && operations.length) {
    out.push(operations.length > MAX_OPERATIONS ? `## Les ${MAX_OPERATIONS} dernières opérations, sur ${operations.length}` : "## Opérations");
    out.push(table(["Date", "Portefeuille", "Type", "Titre", "Quantité", "Prix"], operations.slice(0, MAX_OPERATIONS).map((o) => [o.date, o.portfolio, KINDS[o.type] ?? o.type, o.name, formatQuantity(o.quantity), formatPrice(o.price, o.currency)])));
  }
  return finish(out);
}

export interface ExpenseSummaryInput {
  from: Day; to: Day; pastMonths: number;
  totals: { income: number; expense: number; saved: number; net: number; savingsRate: number | null };
  previous: { from: Day; to: Day; expense: number; hasData: boolean; partial: boolean };
  expenses: { name: string; total: number; count: number; share: number; previous: number }[];
  merchants: { name: string; total: number; count: number; category: string }[];
  biggest: { date: Day; description: string; amount: number; category: string; times: number }[];
  subscriptions: Subscription[]; checks: Check[];
}

/** Dépenses d'une période, à coller dans Claude. Ni solde, ni nom de compte, ni note. */
export function expensesSummary(r: ExpenseSummaryInput, { amounts }: { amounts: boolean }): string {
  const t = r.totals, p = r.previous;
  const spent = Math.max(t.expense, sum(r.expenses.map((c) => Math.max(0, c.total)))); // sans les catégories remboursées
  const share = (v: number) => (v <= 0 ? "remboursé" : spent > 0 ? formatPercent(v / spent) : "0 %");
  const change = (now: number, before: number) => (now <= 0 ? "remboursé" : before > 0 ? formatPercent(now / before - 1, { sign: true, digits: 0 }) : "nouveau");
  const period = formatPeriod(r.from, r.to);
  const out = [
    `Voici mes dépenses, préparées par Atlas (période : ${period.charAt(0).toLowerCase()}${period.slice(1)}). Aide-moi à voir où je peux économiser, quelles dépenses semblent inutiles et ce qui paraît anormal. Classe tes idées de la plus rentable à la moins rentable, appuie-toi sur ces chiffres sans en inventer, et pose-moi des questions si tu as besoin de mieux comprendre.`,
    "## Vue d’ensemble",
    [
      ...(amounts ? [`- Dépensé : ${formatMoneyRound(t.expense)}`, ...(t.income ? [`- Revenus : ${formatMoneyRound(t.income)}`] : []), ...(t.saved > 0 ? [`- Mis de côté : ${formatMoneyRound(t.saved)}`] : [])] : []),
      ...(t.savingsRate !== null ? [`- ${t.savingsRate >= 0 ? `Part du revenu non dépensée : ${formatPercent(t.savingsRate, { digits: 0 })}` : "Dépenses supérieures aux revenus"}`] : []),
      ...(p.hasData && p.expense > 0 ? [`- Évolution des dépenses : ${change(t.expense, p.expense)} par rapport à ${p.partial ? "la même date de " : ""}la période d’avant (${formatPeriod(p.from, p.to).toLowerCase()})`] : []),
    ].join("\n") || "- Aucun chiffre sur cette période",
  ];
  if (r.expenses.length) out.push("## Par catégorie", table(["Catégorie", "Part", "Opérations", ...(p.hasData ? ["Évolution"] : []), ...(amounts ? ["Montant"] : [])], r.expenses.map((c) => [c.name, share(c.total), String(c.count), ...(p.hasData ? [change(c.total, c.previous)] : []), ...(amounts ? [formatMoneyRound(c.total)] : [])])));
  if (r.merchants.length) out.push("## Commerçants les plus coûteux", table(["Commerçant", "Catégorie", "Part", "Fois", ...(amounts ? ["Montant"] : [])], r.merchants.map((m) => [m.name, m.category, share(m.total), String(m.count), ...(amounts ? [formatMoneyRound(m.total)] : [])])));
  if (r.subscriptions.length) out.push("## Ce qui revient régulièrement", table(["Nom", "Rythme", ...(amounts ? ["Par mois"] : [])], r.subscriptions.map((s) => [s.name, s.frequency, ...(amounts ? [formatPrice(s.monthly)] : [])])));
  if (amounts && r.biggest.length) out.push("## Plus grosses dépenses", table(["Date", "Libellé", "Catégorie", "Montant"], r.biggest.map((b) => [b.date, b.times > 1 ? `${b.description} (${b.times} fois)` : b.description, b.category, formatPrice(b.amount)])));
  // Sans les montants, le texte d'un point n'a plus de sens : on garde son titre.
  if (r.checks.length) out.push("## Déjà repéré par Atlas", r.checks.map((c) => `- ${c.title}${amounts ? `. ${fillAmounts(c, formatPrice)}` : ""}`).join("\n"));
  return finish(out);
}
