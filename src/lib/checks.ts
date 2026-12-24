import { addDays, addMonths, daysBetween, formatDayShort, monthEnd, monthOf, monthRange, monthStart, type Day } from "@/lib/dates";
import { cleanLabel, isGeneric, merchantKey } from "@/lib/import/labels";
import { round2, sum } from "@/lib/money";
import { detectRecurring, FREQUENCIES, monthlyCost, type Detected } from "@/lib/recurring";
import { coveredMonths, joinSplits, push, type NeutralLookup, type ReportTx } from "@/lib/report";
import { normalize } from "@/lib/text";

/** Un point relevé dans les dépenses. `{0}` et `{1}` dans le texte sont remplacés par `amounts`, que l'écran sait masquer. */
export interface Check { id: string; group: "verify" | "save"; title: string; text: string; amounts: number[]; href: string; action: string }
export interface Subscription { name: string; monthly: number; frequency: string }
export interface Checks { list: Check[]; subscriptions: Subscription[]; months: number }

export interface CheckInput {
  /** Opérations en euros, y compris les mois d'avant la période. */
  txs: ReportTx[]; from: Day; to: Day; today: Day; isNeutral: NeutralLookup; account?: string;
  /** Noms actuels des catégories par défaut, qui ont pu être renommées. */
  names: { fees?: string; subscriptions: string[]; fallback: string };
}

const TIMES = ["", "", "deux", "trois", "quatre", "cinq"];
const FAMILIES: { id: string; title: string; advice: string; match: RegExp }[] = [
  { id: "music", title: "Plusieurs abonnements de musique", advice: "Un seul suffit peut-être.", match: /\b(spotify|deezer|apple music|youtube music|youtube premium|tidal|qobuz)\b/ },
  { id: "video", title: "Plusieurs abonnements de vidéo", advice: "En prendre un à la fois, à tour de rôle, coûte moins cher.", match: /\b(netflix|disney|prime video|primevideo|canal|paramount|apple tv|hbo|crunchyroll)\b/ },
];
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const listNames = (n: string[]) => (n.length < 2 ? n.join("") : `${n.slice(0, -1).join(", ")} et ${n[n.length - 1]}`);

/** Ce qui peut clocher et où économiser. Uniquement des règles fixes : mêmes données, même résultat. */
export function checkExpenses({ txs, from, to, today, isNeutral, account, names }: CheckInput): Checks {
  const end = to < today ? to : today;
  // `net` garde les remboursements (négatifs) pour les totaux ; les autres règles ne regardent que les paiements.
  const net = txs.filter((t) => t.type === "expense" && t.date <= end && !isNeutral(t.category, t.type)).sort((a, b) => a.date.localeCompare(b.date));
  const all = net.filter((t) => t.amount > 0);
  const inside = all.filter((t) => t.date >= from);
  const payments = joinSplits(all);
  const groups = new Map<string, ReportTx[]>();
  for (const t of payments) push(groups, merchantKey(t.description), t);
  const link = (p: Record<string, string>, period = true) => `/transactions?${new URLSearchParams({ ...p, type: "expense", ...(period && { du: from, au: to }), ...(account && { compte: account }) })}`;
  const list: Check[] = [];

  // Mois complets d'avant, pour savoir ce qui est habituel. Un premier mois entamé fausserait la moyenne.
  const start = all[0] ? (Number(all[0].date.slice(8)) > 5 ? addMonths(monthOf(all[0].date), 1) : monthOf(all[0].date)) : monthOf(from);
  const covered = coveredMonths(txs); // un mois jamais importé n'est pas un mois à 0 €
  const earliest = addMonths(monthOf(from), -6), lastBefore = addMonths(monthOf(from), -1);
  const past = (start > earliest ? start : earliest) <= lastBefore ? monthRange(start > earliest ? start : earliest, lastBefore).filter((m) => covered.has(m)) : [];
  const whole = from === monthStart(monthOf(from)) && to === monthEnd(monthOf(to));
  const length = whole ? Math.max(1, monthRange(monthOf(from), monthOf(end)).length) : (daysBetween(from, end) + 1) / 30.44; // le mois en cours compte entier : loyer et factures tombent au début

  // 1. Même commerçant, même montant, à trois jours d'écart au plus.
  for (const [key, items] of groups) {
    if (isGeneric(key)) continue;
    const byAmount = new Map<number, ReportTx[]>();
    for (const t of items) if (t.amount >= 10) push(byAmount, t.amount, t);
    const repeats: ReportTx[][] = [];
    for (const same of byAmount.values()) {
      // Cantine, parking : le même montant presque tous les jours. Seul un double le même jour étonne encore.
      const days = [...new Set(same.map((t) => t.date))];
      const near = days.filter((d, i) => i > 0 && daysBetween(days[i - 1], d) <= 3).length >= 3 ? 0 : 3;
      let run = [same[0]];
      for (const t of [...same.slice(1), null]) {
        if (t && daysBetween(run[run.length - 1].date, t.date) <= near) { run.push(t); continue; }
        if (run.length > 1) repeats.push(run);
        if (t) run = [t];
      }
    }
    // Déjà arrivé plusieurs fois avant : c'est une habitude, pas une erreur.
    if (repeats.filter((r) => r[r.length - 1].date < from).length >= 2) continue;
    for (const r of repeats.filter((x) => x[x.length - 1].date >= from)) {
      // L'un des deux a déjà été rendu.
      const back = net.filter((t) => t.amount === -r[0].amount && t.date >= r[0].date && daysBetween(r[0].date, t.date) <= 60 && merchantKey(t.description) === key).length;
      if (r.length - back < 2) continue;
      const days = [...new Set(r.map((t) => formatDayShort(t.date)))];
      list.push({ id: `double:${r.map((t) => t.id).sort().join(",")}`, group: "verify", title: `${cleanLabel(r[0].description)} : ${TIMES[r.length] ?? r.length} fois le même montant`, text: `Payé ou saisi en double ? {0} ${days.length === 1 ? `le ${days[0]}` : listNames(days.map((d) => `le ${d}`))}`, amounts: [r[0].amount], href: link({ q: key }, r[0].date >= from), action: "Voir les opérations" });
    }
  }

  // 2. Bien plus cher que d'habitude chez le même commerçant.
  const unusual = new Set<string>();
  for (const [key, items] of groups) {
    if (isGeneric(key)) continue;
    let known = 0, highest = 0; // paiements des jours d'avant, et le plus élevé d'entre eux
    for (const t of items) {
      while (items[known].date < t.date) highest = Math.max(highest, items[known++].amount);
      if (t.date < from || known < 4 || t.amount < highest * 1.5) continue;
      const usual = median(items.slice(0, known).map((x) => x.amount));
      if (t.amount < usual * 2.5 || t.amount - usual < 30) continue;
      unusual.add(t.id);
      list.push({ id: `unusual:${t.id}`, group: "verify", title: `${cleanLabel(t.description)} : montant inhabituel`, text: `{0} le ${formatDayShort(t.date)}, contre {1} d’habitude.`, amounts: [t.amount, usual], href: link({ q: key }, false), action: "Comparer" });
    }
  }

  // 3. Prélèvements réguliers : hausses récentes, abonnements à passer en revue, doublons.
  const recurring = detectRecurring(payments.map((t) => ({ ...t, accountId: t.accountId ?? "" })), end);
  const recent = [from, monthStart(addMonths(monthOf(end), -2))].sort()[0];
  for (const d of recurring) {
    if (d.previousAmount === null || d.amount - d.previousAmount < 0.5 || d.amount / d.previousAmount < 1.01) continue;
    if (d.raisedOn < recent || unusual.has(d.raisedId)) continue;
    const key = merchantKey(d.description);
    list.push({ id: `raise:${key}:${d.amount}`, group: "verify", title: `${cleanLabel(d.description)} a augmenté`, text: `De {0} à {1} depuis le ${formatDayShort(d.raisedOn)}, soit {2} de plus par an.`, amounts: [d.previousAmount, d.amount, round2((d.amount - d.previousAmount) * FREQUENCIES[d.frequency].perYear)], href: link({ q: key }, false), action: "Voir l’historique" });
  }

  // 4. Catégories nettement au-dessus de leur moyenne.
  if (past.length >= 3 && length >= 0.65) {
    const spikes = [...new Set(inside.map((t) => t.category))].filter((c) => c !== names.fallback && c !== names.fees).map((category) => {
      const usual = round2((sum(net.filter((t) => t.category === category && past.includes(monthOf(t.date))).map((t) => t.amount)) / past.length) * length);
      return { category, usual, total: sum(net.filter((t) => t.date >= from && t.category === category).map((t) => t.amount)) };
    }).filter((c) => c.usual > 0 && c.total > c.usual * 1.4 && c.total - c.usual >= 50).sort((a, b) => b.total - b.usual - (a.total - a.usual));
    for (const c of spikes.slice(0, 3)) list.push({ id: `spike:${c.category}:${monthOf(end)}`, group: "verify", title: `${c.category} : plus que d’habitude`, text: `{0} sur cette période, contre {1} en moyenne pour la même durée.`, amounts: [c.total, c.usual], href: link({ categorie: c.category }), action: "Voir le détail" });
  }

  // 5. Pistes d'économies.
  const fees = net.filter((t) => t.date >= from && t.category === names.fees);
  if (sum(fees.map((t) => t.amount)) >= 1) list.push({ id: `fees:${monthOf(end)}`, group: "save", title: "Frais bancaires", text: `{0} sur cette période, en ${fees.length} opération${fees.length > 1 ? "s" : ""}. Demandez à votre banque à quoi ils correspondent : certains se négocient.`, amounts: [sum(fees.map((t) => t.amount))], href: link({ categorie: names.fees! }), action: "Voir le détail" });
  const cost = (d: Detected) => monthlyCost(d.amount, d.frequency);
  const label = (d: Detected) => cleanLabel(d.description);
  for (const f of FAMILIES) {
    const found = recurring.filter((d) => f.match.test(normalize(d.description)));
    if (found.length > 1) list.push({ id: `family:${f.id}:${found.map((d) => d.key).sort().join(",")}`, group: "save", title: f.title, text: `${listNames(found.map(label))} : {0} par mois. ${f.advice}`, amounts: [sum(found.map(cost))], href: "/recurrents", action: "Voir les abonnements" });
  }
  const subscriptions = recurring.filter((d) => names.subscriptions.includes(d.category));
  if (subscriptions.length > 1) { const month = sum(subscriptions.map(cost)); list.push({ id: `subs:${subscriptions.map((d) => d.key).sort().join(",")}`, group: "save", title: `${subscriptions.length} abonnements en cours`, text: `{0} par mois, soit {1} par an : ${listNames(subscriptions.map(label))}. Les utilisez-vous tous ?`, amounts: [month, round2(month * 12)], href: "/recurrents", action: "Voir les abonnements" }); }
  const small = payments.filter((t) => t.date >= from && t.amount < 10);
  const smallTotal = sum(small.map((t) => t.amount));
  if (small.length / Math.max(1, length) >= 10 && smallTotal / Math.max(1, length) >= 40) {
    const by = new Map<string, number>();
    for (const t of small) by.set(cleanLabel(t.description), (by.get(cleanLabel(t.description)) ?? 0) + 1);
    const [top, times] = [...by].sort((a, b) => b[1] - a[1])[0];
    list.push({ id: `small:${monthOf(end)}`, group: "save", title: "Les petits achats s’additionnent", text: `${small.length} achats de moins de 10 € font {0} sur cette période${times > 2 ? `, surtout ${top} (${times} fois)` : ""}.`, amounts: [smallTotal], href: link({}), action: "Voir les opérations" });
  }
  return { list, subscriptions: recurring.map((d) => ({ name: label(d), monthly: cost(d), frequency: FREQUENCIES[d.frequency].label.toLowerCase() })), months: past.length };
}

/** Début de l'historique à lire : assez pour reconnaître un paiement annuel. */
export const historyStart = (from: Day): Day => addDays(from, -400);

export const fillAmounts = (c: Pick<Check, "text" | "amounts">, format: (n: number) => string) => c.text.replace(/\{(\d)\}/g, (_, i: string) => format(c.amounts[Number(i)] ?? 0));
