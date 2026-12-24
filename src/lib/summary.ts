import { regionOf } from "@/lib/analysis";
import { formatDay, type Day } from "@/lib/dates";
import { formatMoneyRound, formatPercent, formatPrice, formatQuantity } from "@/lib/money";

interface Line { symbol: string; name: string; assetType: string; quantity: number; averagePrice: number; currency: string; price: number; priceCurrency: string; source: string; value: number; gain: number; gainPercent: number }
interface Operation { date: Day; type: string; symbol: string; name: string; quantity: number; price: number; currency: string }
interface Portfolio { name: string; type: string; openedAt: Day | null; value: number; cost: number; gain: number; gainPercent: number; cash: number; currency: string; assuranceVie: { dateOuverture: Day; valeurRachat: number } | null; holdings: Line[]; operations: Operation[] }
export interface SummaryInput { value: number; cost: number; gain: number; gainPercent: number; realized: number; dividends: number; portfolios: Portfolio[] }

const TYPES: Record<string, string> = { stock: "Action", etf: "Fonds", crypto: "Crypto", bond: "Obligation", other: "Autre" };
const SOURCES: Record<string, string> = { last: "dernier cours connu", manual: "prix saisi à la main", cost: "prix d’achat, faute de cours" };
const KINDS: Record<string, string> = { buy: "Achat", sell: "Vente", dividend: "Dividende", coupon: "Coupon" };
const MAX_OPERATIONS = 40;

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
      ...(amounts && d.realized ? [`- Gains déjà encaissés en ventes : ${formatMoneyRound(d.realized)}`] : []),
      ...(amounts && d.dividends ? [`- Dividendes reçus : ${formatMoneyRound(d.dividends)}`] : []),
      ...(d.value > 0 ? [`- Par type : ${split((h) => TYPES[h.assetType] ?? "Autre")}`, `- Par zone : ${split(regionOf)}`] : []),
    ].join("\n"),
  ];
  for (const p of d.portfolios) {
    const opened = p.assuranceVie?.dateOuverture ?? p.openedAt;
    const label = labels[p.type] ?? p.type;
    const insured = !!p.assuranceVie && p.assuranceVie.valeurRachat > 0;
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
  // Espaces ordinaires : les espaces insécables se collent mal.
  return out.join("\n\n").replace(/[\u00a0\u202f]/g, " ");
}
