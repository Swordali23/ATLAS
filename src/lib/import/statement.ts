import { isValidDay, type Day } from "@/lib/dates";
import { parseAmount, round2 } from "@/lib/money";
import { categorize } from "@/lib/categorize";
import { normalize } from "@/lib/text";
import type { Cell } from "./csv";
import { isGeneric, merchantKey } from "./labels";

export type DateOrder = "dmy" | "mdy";

export interface ColumnMapping {
  date: number;
  dateFallback: number | null;
  label: number;
  details: number[];
  amount: number | null;
  debit: number | null;
  credit: number | null;
  direction: number | null; // colonne « D/C » quand le montant n'a pas de signe
  fee: number | null;
  balance: number | null;
  currency: number | null;
  status: number | null;
  dateOrder: DateOrder;
  invert: boolean;          // relevé où les dépenses sont positives
}

export interface StatementRow {
  line: number;
  date: Day;
  label: string;
  details: string;
  amount: number;           // négatif = dépense
  balance: number | null;
  currency: string | null;
}

export interface Statement {
  header: string[] | null;
  headerIndex: number;      // -1 : fichier sans en-tête
  mapping: ColumnMapping | null;
  rows: StatementRow[];
  ignored: { line: number; reason: string; text: string }[];
  /** Solde écrit hors du tableau : « Solde au 30/11/2026 ; 1 500,00 ». */
  stated: number | null;
  signature: string;        // même banque, mêmes colonnes → même signature
}

// ─── Reconnaissance des colonnes ─────────────────────────────────────────────

type Role = "date" | "valueDate" | "label" | "details" | "amount" | "debit" | "credit" | "direction" | "fee" | "balance" | "currency" | "status" | "kind" | "other";

function classify(cell: Cell): { role: Role; weight: number } {
  const h = normalize(String(cell ?? "")).replace(/\b(en )?(eur|euro|euros)\b/g, "").replace(/\s+/g, " ").trim();
  const is = (...names: string[]) => names.includes(h);
  const has = (...words: string[]) => words.some((w) => new RegExp(`\\b${w}\\b`).test(h));
  if (!h || h.length > 45) return { role: "other", weight: 0 };

  if (has("solde", "balance", "accountbalance", "saldo")) return { role: "balance", weight: 1 };
  if (is("net", "montant net", "net amount")) return { role: "amount", weight: 6 };
  if (is("avant commission", "brut", "gross", "montant brut", "gross amount")) return { role: "amount", weight: 5 };
  if (is("source amount after fees")) return { role: "amount", weight: 4 };
  if (is("sens", "direction", "debit credit", "credit debit", "d c", "type d c", "credit debit indicator")) return { role: "direction", weight: 1 };
  if (is("created on", "buchung", "buchungstag", "buchungsdatum")) return { role: "date", weight: 4 };
  if (is("finished on", "valuta", "wertstellung", "wertstellungsdatum", "valutadatum")) return { role: "valueDate", weight: 1 };
  if (/\b(date|jour)\b|^date[a-z]*$/.test(h) && !has("naissance")) {
    if (has("valeur", "val", "value") || is("dateval")) return { role: "valueDate", weight: 1 };
    if (has("operation", "op", "transaction", "achat", "booking", "completed") || is("dateop")) return { role: "date", weight: 4 };
    if (has("comptabilisation", "comptable", "started")) return { role: "date", weight: 2 };
    return { role: "date", weight: 3 };
  }
  if (has("frais", "fee", "fees", "commission")) return { role: "fee", weight: 1 };
  if (has("debit", "debits", "depense", "depenses", "sortie", "sorties", "retrait", "retraits", "paid out", "money out")) return { role: "debit", weight: 1 };
  if (has("credit", "credits", "recette", "recettes", "entree", "entrees", "versement", "versements", "depot", "paid in", "money in")) return { role: "credit", weight: 1 };
  if (has("montant", "amount", "somme", "valeur", "betrag") || is("montants")) {
    return { role: "amount", weight: has("devise", "foreign", "original", "origine", "francs", "local") ? 1 : 3 };
  }
  if (is("devise", "currency", "monnaie", "wahrung", "source currency")) return { role: "currency", weight: 1 };
  if (is("state", "statut", "status", "etat")) return { role: "status", weight: 1 };
  if (is("libelle", "label", "description", "libelle simplifie", "libelle de l operation", "nature de l operation", "libelle court", "intitule", "wording", "auftraggeber empfanger", "beguenstigter zahlungspflichtiger", "zahlungsempfanger", "target name")) return { role: "label", weight: 5 };
  if (has("libelle", "description")) return { role: "label", weight: 4 };
  if (is("operation", "operations", "nature", "transaction", "payee", "partner name", "beneficiaire", "tiers", "marchand", "commercant", "merchant", "nom", "name", "counterparty", "contrepartie", "emetteur destinataire", "nom de la contrepartie")) return { role: "label", weight: 3 };
  if (has("motif", "communication", "reference", "payment reference", "detail", "details", "informations", "commentaire", "comment", "memo", "verwendungszweck", "buchungstext")) return { role: "details", weight: 1 };
  if (is("type", "type d operation", "type de transaction", "type operation", "transaction type")) return { role: "kind", weight: 1 };
  return { role: "other", weight: 0 };
}

function mapHeader(row: Cell[]): Omit<ColumnMapping, "dateOrder" | "invert"> | null {
  const roles = row.map(classify);
  const all = (role: Role) => roles.map((r, i) => ({ ...r, i })).filter((r) => r.role === role).sort((a, b) => b.weight - a.weight || a.i - b.i).map((r) => r.i);
  const dates = [...all("date"), ...all("valueDate")];
  const labels = [...all("label"), ...all("details")];
  const amounts = all("amount");
  const debit = all("debit")[0] ?? null;
  const credit = all("credit")[0] ?? null;
  const split = debit !== null && credit !== null;
  // « Net » : la commission est déjà déduite.
  const net = !split && roles[amounts[0]]?.weight === 6;
  if (!dates.length || !labels.length || (!amounts.length && !split)) return null;
  return {
    date: dates[0], dateFallback: dates[1] ?? null,
    label: labels[0], details: [...labels.slice(1), ...all("kind")], // « Virement bancaire » : mieux que rien si le nom manque
    amount: split ? null : amounts[0],
    debit: split ? debit : null, credit: split ? credit : null,
    direction: all("direction")[0] ?? null, fee: net ? null : all("fee")[0] ?? null, balance: all("balance")[0] ?? null,
    currency: all("currency")[0] ?? null, status: all("status")[0] ?? null,
  };
}

// ─── Dates ───────────────────────────────────────────────────────────────────

const MONTHS: [RegExp, number][] = [
  [/^jan/, 1], [/^f[e]v|^feb/, 2], [/^mar/, 3], [/^av[r]|^apr/, 4], [/^mai|^may/, 5], [/^juin|^jun/, 6],
  [/^juil|^jul/, 7], [/^ao|^aug/, 8], [/^sep/, 9], [/^oct/, 10], [/^nov/, 11], [/^dec/, 12],
];

export function parseDate(cell: Cell, order: DateOrder = "dmy"): Day | null {
  const make = (y: number, m: number, d: number) => {
    const year = y < 100 ? 2000 + y : y;
    const day = `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    return year >= 1990 && year < 2100 && isValidDay(day) ? day : null;
  };
  if (cell instanceof Date) return Number.isNaN(cell.getTime()) ? null : make(cell.getUTCFullYear(), cell.getUTCMonth() + 1, cell.getUTCDate());
  if (typeof cell === "number") {
    // Numéro de série Excel (jours depuis le 30/12/1899).
    if (cell > 32_000 && cell < 75_000) { const d = new Date(Math.round((cell - 25_569) * 86_400_000)); return make(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
    cell = String(cell);
  }
  if (typeof cell !== "string") return null;
  const s = cell.trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (m) return make(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:[,\s].*)?$/);
  if (m) return order === "dmy" ? make(+m[3], +m[2], +m[1]) : make(+m[3], +m[1], +m[2]);
  m = s.match(/^(20\d{2})(\d{2})(\d{2})$/);
  if (m) return make(+m[1], +m[2], +m[3]);
  m = normalize(s).match(/^(?:[a-z]+ )?(\d{1,2}) ([a-z]+) (\d{4}|\d{2})\b/);
  if (m) { const month = MONTHS.find(([re]) => re.test(m![2])); if (month) return make(+m[3], month[1], +m[1]); }
  m = normalize(s).match(/^([a-z]+) (\d{1,2}) (\d{4})\b/);
  if (m) { const month = MONTHS.find(([re]) => re.test(m![1])); if (month) return make(+m[3], month[1], +m[2]); }
  return null;
}

function detectDateOrder(cells: Cell[]): DateOrder {
  let dmy = 0, mdy = 0;
  for (const c of cells) {
    const m = typeof c === "string" ? c.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/) : null;
    if (!m) continue;
    if (+m[1] > 12) dmy++;
    else if (+m[2] > 12) mdy++;
  }
  return mdy > dmy ? "mdy" : "dmy";
}

// ─── Fichier sans en-tête : on regarde le contenu ────────────────────────────

function mapByContent(rows: Cell[][]): Omit<ColumnMapping, "dateOrder" | "invert"> | null {
  // Une ligne d’opération a une date ; les titres du compte et les totaux ne comptent pas.
  const dated = rows.filter((r) => r.some((c) => parseDate(c) || parseDate(c, "mdy")));
  const sample = (dated.length ? dated : rows).slice(0, 60);
  const width = Math.max(0, ...sample.map((r) => r.length));
  const stats = Array.from({ length: width }, (_, i) => {
    const cells = sample.map((r) => r[i]).filter((c) => c !== null && c !== undefined && String(c).trim() !== "");
    const n = cells.length || 1;
    const dates = cells.filter((c) => parseDate(c) || parseDate(c, "mdy")).length / n;
    const amounts = cells.filter((c) => parseAmount(c) !== null).length / n;
    const money = cells.filter((c) => typeof c === "number" ? !Number.isInteger(c) : /[.,]\d{2}\s*(€|eur)?-?$/i.test(String(c).trim()) || /^-/.test(String(c).trim())).length / n;
    const letters = cells.reduce<number>((s, c) => s + String(c).replace(/[^\p{L}]/gu, "").length, 0) / n;
    return { i, filled: cells.length / (sample.length || 1), dates, amounts, money, letters };
  });
  const dates = stats.filter((s) => s.dates > 0.8 && s.filled > 0.6);
  const amounts = stats.filter((s) => s.amounts > 0.9 && s.money > 0.5 && s.dates < 0.5 && s.filled > 0.02);
  const label = stats.filter((s) => s.dates < 0.3 && s.amounts < 0.3 && s.letters >= 3).sort((a, b) => b.letters * b.filled - a.letters * a.filled)[0];
  if (!dates.length || !amounts.length || !label) return null;
  const base = { date: dates[0].i, dateFallback: dates[1]?.i ?? null, label: label.i, details: [], direction: null, fee: null, currency: null, status: null };
  // Une colonne qui ne dit que « D » ou « C » donne le sens du montant.
  const side = stats.find((s) => s.filled > 0.8 && s.i !== label.i && sample.every((r) => { const w = normalize(text(r[s.i])) || text(r[s.i]); return !w || DEBIT_WORD.test(w) || CREDIT_WORD.test(w); }));
  if (side) return { ...base, direction: side.i, amount: amounts[0].i, debit: null, credit: null, balance: amounts[1]?.i ?? null };
  // Deux colonnes jamais remplies ensemble : débit et crédit.
  if (amounts.length >= 2) {
    const [a, b] = amounts;
    const both = sample.filter((r) => parseAmount(r[a.i]) && parseAmount(r[b.i])).length;
    if (both === 0 && a.filled < 0.99 && b.filled < 0.99) {
      return { ...base, amount: null, debit: a.i, credit: b.i, balance: amounts[2]?.i ?? null };
    }
  }
  // Que des débits, ou que des crédits : l'autre colonne est vide.
  const [one] = amounts, empty = (i: number) => stats[i]?.filled === 0;
  if (one.filled > 0.99 && sample.every((r) => (parseAmount(r[one.i]) ?? 0) >= 0)) {
    if (empty(one.i + 1)) return { ...base, amount: null, debit: one.i, credit: one.i + 1, balance: amounts[1]?.i ?? null };
    if (empty(one.i - 1)) return { ...base, amount: null, debit: one.i - 1, credit: one.i, balance: amounts[1]?.i ?? null };
  }
  const full = amounts.filter((a) => a.filled > 0.8);
  if (!full.length) return null;
  return { ...base, amount: full[0].i, debit: null, credit: null, balance: full[1]?.i ?? null };
}

// ─── Lecture ─────────────────────────────────────────────────────────────────

const text = (c: Cell) => (c === null || c === undefined ? "" : c instanceof Date ? c.toISOString().slice(0, 10) : String(c)).replace(/\s+/g, " ").trim();
const FAILED = /^(failed|reverted|declined|cancell?ed|echoue|refuse|annule|rejete|pending|en attente|en cours)/;
const DEBIT_WORD = /^(d|debit|dbit|out|sortant|sortie|depense|-)$/;
const CREDIT_WORD = /^(c|credit|crdt|in|entrant|entree|recette|\+)$/;

/** L’argent a bougé même si la banque ne dit pas pourquoi : l’écarter fausserait le solde. */
const UNNAMED = "Opération sans libellé";

const NOT_FINAL = /\b(beginning|start|starting|previous|initial|precedent|ancien|debut|depart|ouverture|previsionnel|avenir|a venir|opening)\b/;

/** Cherche un solde annoncé au-dessus ou au-dessous du tableau. */
function statedBalance(lines: Cell[][], order: DateOrder): number | null {
  let best: { date: Day; value: number } | null = null;
  for (const r of lines) {
    const all = r.map(text).filter(Boolean);
    const joined = all.join(" ");
    if (!/\b(solde|balance)\b/i.test(joined) || NOT_FINAL.test(normalize(joined))) continue;
    const day = joined.match(/\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}-\d{2}-\d{2}/)?.[0];
    const own = all.filter((c) => /\d/.test(c) && !/[a-z]{4,}/i.test(c) && !parseDate(c)).map((c) => parseAmount(c)).find((n) => n !== null);
    const inline = joined.replace(day ?? "", " ").match(/[-+−]?\s?\d[\d\s\u00a0\u202f.]*[.,]\d{2}(?!\d)/)?.[0];
    const value = own ?? (inline ? parseAmount(inline) : null);
    const date = (day && parseDate(day, order)) || "0000-00-00";
    if (value !== null && (!best || date > best.date)) best = { date, value };
  }
  return best?.value ?? null;
}

const EVERYDAY = new Set(["Alimentation", "Restaurants", "Transport", "Abonnements", "Shopping"]);
/** Des courses et des restaurants presque toujours en positif : les signes sont à l'envers. */
function looksInverted(rows: StatementRow[]): boolean {
  const everyday = rows.filter((r) => EVERYDAY.has(categorize(r.label, "expense").category));
  return everyday.length >= 3 && everyday.filter((r) => r.amount > 0).length / everyday.length >= 0.9;
}

export function readStatement(table: Cell[][], forced?: ColumnMapping | null, forcedHeaderIndex?: number): Statement {
  let headerIndex = -1;
  let base: Omit<ColumnMapping, "dateOrder" | "invert"> | null = null;

  if (forced) {
    headerIndex = forcedHeaderIndex ?? -1;
    base = forced;
  } else {
    let best = 0;
    for (let i = 0; i < Math.min(table.length, 40); i++) {
      const m = mapHeader(table[i]);
      if (!m) continue;
      const score = table[i].filter((c) => classify(c).role !== "other").length;
      if (score > best) { best = score; headerIndex = i; base = m; }
    }
    if (!base) base = mapByContent(table);
  }

  const header = headerIndex >= 0 ? table[headerIndex].map(text) : null;
  const signature = header ? header.map((h) => normalize(h)).join("|") : `sans-entete:${Math.max(0, ...table.slice(0, 20).map((r) => r.length))}`;
  const data = table.slice(headerIndex + 1);
  if (!base) return { header, headerIndex, mapping: null, rows: [], ignored: [], stated: null, signature };

  const mapping: ColumnMapping = {
    ...base,
    dateOrder: forced?.dateOrder ?? detectDateOrder(data.flatMap((r) => [r[base.date], base.dateFallback !== null ? r[base.dateFallback] : null])),
    invert: forced?.invert ?? false,
  };

  const rows: StatementRow[] = [];
  const ignored: Statement["ignored"] = [];
  data.forEach((r, k) => {
    const line = headerIndex + 2 + k;
    const skip = (reason: string) => ignored.push({ line, reason, text: r.map(text).filter(Boolean).join(" · ").slice(0, 160) });
    const date = parseDate(r[mapping.date], mapping.dateOrder)
      ?? (mapping.dateFallback !== null ? parseDate(r[mapping.dateFallback], mapping.dateOrder) : null);
    if (!date) return skip("Pas de date lisible");

    if (mapping.status !== null && FAILED.test(normalize(text(r[mapping.status])))) return skip("Opération non validée par la banque");

    let amount: number | null = null;
    if (mapping.amount !== null) amount = parseAmount(r[mapping.amount]);
    else {
      const debit = mapping.debit !== null ? parseAmount(r[mapping.debit]) : null;
      const credit = mapping.credit !== null ? parseAmount(r[mapping.credit]) : null;
      if (debit !== null || credit !== null) amount = Math.abs(credit ?? 0) - Math.abs(debit ?? 0);
    }
    if (amount === null) return skip("Pas de montant lisible");
    if (mapping.direction !== null) {
      const d = normalize(text(r[mapping.direction])) || text(r[mapping.direction]);
      if (DEBIT_WORD.test(d)) amount = -Math.abs(amount);
      else if (CREDIT_WORD.test(d)) amount = Math.abs(amount);
    }
    if (mapping.invert) amount = -amount;
    if (mapping.fee !== null) amount -= Math.abs(parseAmount(r[mapping.fee]) ?? 0);
    amount = round2(amount);
    if (amount === 0) return skip("Montant nul");

    const details = mapping.details.map((i) => text(r[i])).filter(Boolean);
    const label = text(r[mapping.label]) || details[0] || UNNAMED;
    if (/^(ancien |nouveau |total |report )?solde( (au|en|initial|final|precedent|crediteur|debiteur|anterieur|du compte|de debut|de fin)\b| \d|$)/.test(normalize(label))) return skip("Ligne de solde");

    rows.push({
      line, date, label, details: details.filter((d) => d !== label).join(" "), amount,
      balance: mapping.balance !== null ? parseAmount(r[mapping.balance]) : null,
      currency: mapping.currency !== null ? text(r[mapping.currency]).toUpperCase() || null : null,
    });
  });
  // American Express et d'autres cartes écrivent les dépenses en positif.
  if (!forced && mapping.amount !== null && mapping.direction === null && looksInverted(rows)) return readStatement(table, { ...mapping, invert: true }, headerIndex);
  // Certaines banques comptent déjà les frais dans le montant : l'enchaînement des soldes le dit.
  if (mapping.fee !== null && mapping.balance !== null) {
    const fees = rows.map((r) => Math.abs(parseAmount(table[r.line - 1][mapping.fee!]) ?? 0));
    const links = (extra: boolean) => rows.filter((r, i) => fees[i] > 0 && [rows[i - 1], rows[i + 1]].some((p) => p && p.balance !== null && r.balance !== null && Math.abs(p.balance + r.amount + (extra ? fees[i] : 0) - r.balance) < 0.011)).length;
    if (links(true) > links(false)) rows.forEach((r, i) => { r.amount = round2(r.amount + fees[i]); });
  }
  const outside = [...table.slice(0, Math.max(0, headerIndex)), ...ignored.map((i) => table[i.line - 1])];
  return { header, headerIndex, mapping, rows, ignored, stated: statedBalance(outside, mapping.dateOrder), signature };
}

/** Solde après la dernière opération, si le relevé le donne. */
export function closingBalance(rows: StatementRow[]): number | null {
  const withBalance = rows.filter((r) => r.balance !== null);
  if (withBalance.length < Math.max(1, rows.length * 0.8)) return null;
  const first = withBalance[0], last = withBalance[withBalance.length - 1];
  if (first.date === last.date && withBalance.length > 1) {
    // Même jour : le sens se déduit de l'enchaînement des soldes.
    const second = withBalance[1];
    return Math.abs(round2(first.balance! + second.amount) - second.balance!) < 0.01 ? last.balance : first.balance;
  }
  return first.date > last.date ? first.balance : last.balance;
}

/** Empreinte d'une opération, pour repérer celles déjà importées. */
export const fingerprint = (r: { date: Day; amount: number; label: string }) =>
  `${r.date}|${round2(r.amount).toFixed(2)}|${normalize(r.label).replace(/ /g, "")}`;

/**
 * Marque les doublons. Deux achats identiques le même jour sont légitimes :
 * on compare donc le nombre d'occurrences, pas la simple présence.
 */
export function markDuplicates<T extends { date: Day; amount: number; label: string }>(rows: T[], existing: string[]): boolean[] {
  const left = new Map<string, number>();
  for (const f of existing) left.set(f, (left.get(f) ?? 0) + 1);
  return rows.map((r) => {
    const f = fingerprint(r);
    const n = left.get(f) ?? 0;
    if (n > 0) { left.set(f, n - 1); return true; }
    return false;
  });
}

/**
 * Le même mois exporté dans un autre format (CSV puis OFX) : même jour, même montant, même commerçant,
 * mais un libellé coupé ou complété. Rend, pour chaque ligne, l'opération existante qui lui ressemble, ou -1.
 */
export function findCopies(rows: { date: Day; amount: number; label: string }[], duplicate: boolean[], existing: { date: Day; amount: number; label: string }[]): number[] {
  const day = (r: { date: Day; amount: number }) => `${r.date}|${round2(r.amount).toFixed(2)}`;
  const left = new Map<string, number[]>();
  existing.forEach((e, i) => left.set(day(e), [...(left.get(day(e)) ?? []), i]));
  const take = (r: (typeof rows)[number], match: (e: (typeof rows)[number]) => boolean) => {
    const list = left.get(day(r)) ?? [], k = list.findIndex((i) => match(existing[i]));
    return k < 0 ? -1 : list.splice(k, 1)[0];
  };
  // Les doublons exacts prennent d'abord leur place : deux achats identiques le même jour restent deux.
  rows.forEach((r, i) => { if (duplicate[i]) take(r, (e) => fingerprint(e) === fingerprint(r)); });
  const flat = (s: string) => normalize(s).replace(/ /g, "");
  return rows.map((r, i) => (duplicate[i] ? -1 : take(r, (e) => {
    const a = flat(r.label), b = flat(e.label), key = merchantKey(r.label);
    return (Math.min(a.length, b.length) >= 8 && (a.startsWith(b) || b.startsWith(a))) || (!isGeneric(key) && key === merchantKey(e.label));
  })));
}
