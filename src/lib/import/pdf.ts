import { isValidDay, monthsBetween, monthOf, type Day } from "@/lib/dates";
import { round2, sum } from "@/lib/money";
import { normalize } from "@/lib/text";
import type { Cell } from "./csv";

/** Un morceau de texte posé sur la page. `y` augmente vers le bas. */
export interface PdfItem { text: string; x: number; right: number; y: number; size: number }
/** Contrôle du relevé par ses propres soldes. `gap` : ce qui manque pour tomber juste. */
export interface PdfCheck { opening: number | null; closing: number | null; gap: number | null }
/** Un compte du relevé : un même PDF peut en réunir plusieurs. */
export interface PdfStatement { name: string; table: Cell[][]; count: number; check: PdfCheck }

interface Piece { text: string; x: number; right: number }
interface Line { pieces: Piece[]; text: string; y: number; size: number; page: number }

const AMOUNT = /^[-+−]?\s?(?:\d{1,3}(?:[\s.\u00a0\u202f]\d{3})+|\d+),\d{2}(?:\s?[-+−])?\s?(?:€|EUR)?\s?[*¨þ]?$/;
const TRAILING = /(?:^|\s)([-+−]?\s?(?:\d{1,3}(?:[\s.\u00a0\u202f]\d{3})+|\d+),\d{2}(?:\s?[-+−])?\s?(?:€|EUR)?\s?[*¨þ]?)$/;
/** « 05/12 », « 05.12.2026 », « 05 12 ». Avec des espaces, deux chiffres de plus sont l'année sauf si une date de valeur suit : « 05 12 06 12 ». */
const DAY = /^(\d{2})(?:[./-](\d{2})(?:[./-](\d{4}|\d{2}))?|\s(\d{2})(?:\s(\d{4}|2\d(?!\s\d{2}\s)))?)(?=\s|$)/;
const MONTHS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

/** « 1 234,56- » ou « −12,00 € » en nombre. */
export function pdfAmount(s: string): number {
  const n = Number(s.replace(/[^\d,]/g, "").replace(",", "."));
  return /[-−]/.test(s) ? -n : n;
}

/** Regroupe les morceaux par ligne, puis les mots proches en colonnes. */
export function pdfLines(pages: PdfItem[][]): Line[] {
  return pages.flatMap((items, page) => {
    const rows: PdfItem[][] = [];
    for (const it of items.filter((i) => i.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
      const row = rows.at(-1);
      if (row && Math.abs(row[0].y - it.y) <= Math.max(2, it.size * 0.3)) row.push(it); else rows.push([it]);
    }
    return rows.map((row) => {
      const pieces: Piece[] = [], size = Math.max(...row.map((r) => r.size));
      for (const it of row.sort((a, b) => a.x - b.x)) {
        const last = pieces.at(-1), gap = last ? it.x - last.right : 0;
        // « 99887 » et « 771,36 » qui se touchent sont deux textes, pas un nombre.
        const glued = last && gap <= size * 0.12 && /\d$/.test(last.text) && AMOUNT.test(it.text.trim());
        if (last && !glued && gap <= size * 0.9) { last.text += (gap > size * 0.12 && !/\s$/.test(last.text) ? " " : "") + it.text; last.right = Math.max(last.right, it.right); }
        else pieces.push({ text: it.text, x: it.x, right: it.right });
      }
      for (const p of pieces) p.text = p.text.replace(/\s+/g, " ").trim();
      // Un libellé long peut toucher son montant : on les sépare.
      const split = pieces.flatMap((p) => { const m = p.text.match(TRAILING); if (!m || AMOUNT.test(p.text)) return [p]; const cut = p.right - ((p.right - p.x) * m[1].length) / p.text.length; return [{ text: p.text.slice(0, -m[1].length).trim(), x: p.x, right: cut }, { text: m[1], x: cut, right: p.right }]; });
      return { pieces: split, text: split.map((p) => p.text).join(" "), y: row[0].y, size, page };
    });
  });
}

interface Columns { debit: Piece | null; credit: Piece | null; amount: Piece | null; balance: Piece | null }
function columnsOf(l: Line): Columns | null {
  const find = (re: RegExp) => l.pieces.find((p) => p.text.length < 30 && re.test(normalize(p.text))) ?? null;
  const c = { debit: find(/^(montant )?(au )?debits?\b/), credit: find(/^(montant )?(au )?credits?\b/), amount: find(/^(montant|somme)/), balance: find(/^solde/) };
  if (c.debit && c.credit) return { ...c, amount: null };
  return c.amount && l.pieces.some((p) => /\bdate\b/.test(normalize(p.text))) ? { ...c, debit: null, credit: null } : null;
}

/** Colonne dont le bord droit, ou le centre, est le plus proche du montant. */
function columnAt(p: Piece, c: Columns): keyof Columns | null {
  let best: [keyof Columns, number] | null = null;
  for (const key of ["debit", "credit", "amount", "balance"] as const) {
    const h = c[key];
    if (!h) continue;
    const far = Math.min(Math.abs(h.right - p.right), Math.abs((h.x + h.right) / 2 - (p.x + p.right) / 2));
    if (!best || far < best[1]) best = [key, far];
  }
  return best?.[0] ?? null;
}

/** Toutes les dates complètes d'un texte, écrites en chiffres ou en lettres. */
function fullDates(s: string): Day[] {
  const out: Day[] = [];
  for (const m of s.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/g)) out.push(`${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`);
  for (const m of normalize(s).matchAll(/\b(\d{1,2})(?:er)? ([a-z]+) (\d{4})\b/g)) { const k = MONTHS.indexOf(m[2]); if (k >= 0) out.push(`${m[3]}-${String(k + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`); }
  return out.filter(isValidDay);
}

const BALANCE = /\b(solde|ancien solde|nouveau solde)\b/, OPENING = /\b(ancien|precedent|initial|depart|anterieur|debut|report)\b/, CLOSING = /\b(nouveau|final|actuel|fin de)\b/, TOTAL = /\b(total|totaux|sous total|report|a reporter)\b/;

/**
 * Tableaux d'opérations tirés d'un relevé PDF, un par compte, prêts pour `readStatement`. Vide si
 * aucune opération n'est reconnue. Les montants gardent la colonne où ils sont imprimés.
 */
export function readPdf(pages: PdfItem[][]): PdfStatement[] {
  const lines = pdfLines(pages);
  // Date du relevé : la plus récente citée hors des lignes d'opérations.
  const cited = lines.filter((l) => !DAY.test(l.text)).flatMap((l) => (/(naissance|depuis le|loi du|en vigueur)/.test(normalize(l.text)) ? [] : /\b(au|arrete|solde|periode|releve)\b/.test(normalize(l.text)) ? fullDates(l.text) : []));
  const inRows = lines.filter((l) => DAY.test(l.text)).flatMap((l) => fullDates(l.text));
  const ref = [...(cited.length ? cited : inRows)].sort().at(-1) ?? null;
  const dated = (m: RegExpMatchArray): Day | null => {
    const d = m[1], mo = m[2] ?? m[4], y = m[3] ?? m[5];
    if (y) { const day = `${y.length === 2 ? `20${y}` : y}-${mo}-${d}`; return isValidDay(day) ? day : null; }
    if (!ref) return null;
    // Sans année : la dernière fois que ce jour est passé avant la fin du relevé, à un mois près.
    for (const year of [Number(ref.slice(0, 4)) + 1, Number(ref.slice(0, 4)), Number(ref.slice(0, 4)) - 1]) { const day = `${year}-${mo}-${d}`; if (isValidDay(day) && monthsBetween(monthOf(ref), monthOf(day)) <= 0) return day; }
    return null;
  };

  interface Op { date: Day; label: string; details: string[]; amount: number; y: number; page: number; x: number; size: number }
  interface Section { name: string; opening: number | null; closing: number | null; ops: Op[] }
  const sections: Section[] = [{ name: "", opening: null, closing: null, ops: [] }];
  let columns: Columns | null = null, open: Op | null = null, name = "", settled = false;
  for (const l of lines) {
    const head = columnsOf(l);
    if (head) { columns = head; open = null; continue; }
    const now = sections[sections.length - 1];
    const n = normalize(l.text), amounts = l.pieces.filter((p) => AMOUNT.test(p.text));
    const sign = (p: Piece) => { const v = pdfAmount(p.text), at = columns && columnAt(p, columns); return at === "debit" ? -Math.abs(v) : at === "credit" ? Math.abs(v) : v; };
    // « VIR SOLDE DE TOUT COMPTE » est une opération, « 30/11 SOLDE PRECEDENT » n'en est pas une.
    const named = normalize(l.text.replace(DAY, "").trim().replace(DAY, "").trim());
    if (BALANCE.test(n) && (!DAY.test(l.text) || /^(ancien |nouveau )?solde\b(?! de tout compte)/.test(named))) {
      open = null;
      const p = amounts.at(-1);
      if (!p) continue;
      const v = /\bdebiteur\b/.test(n) ? -Math.abs(pdfAmount(p.text)) : /\bcrediteur\b/.test(n) ? Math.abs(pdfAmount(p.text)) : sign(p);
      const first = OPENING.test(n) && !CLOSING.test(n);
      if (!now.ops.length && now.opening === null && !CLOSING.test(n)) { now.opening = v; now.name = name; }
      // Un compte soldé, puis un autre solde de départ : le relevé passe au compte suivant. Le même solde redit n'y change rien.
      else if (settled && v !== now.closing && (first || !CLOSING.test(n))) { sections.push({ name, opening: v, closing: null, ops: [] }); settled = false; }
      else if (!first) { now.closing = v; settled = true; }
      continue;
    }
    if (TOTAL.test(n) && amounts.length && !DAY.test(l.text)) { open = null; continue; }
    const m = l.text.match(DAY), date = m && l.pieces[0].x < 260 ? dated(m) : null;
    const moved = amounts.filter((p) => !columns || columnAt(p, columns) !== "balance");
    if (date && moved.length && columns) {
      const paid = moved[moved.length - 1], amount = sign(paid), first = l.pieces.indexOf(paid);
      // La date d'opération, puis souvent la date de valeur, avant ou après le libellé.
      const words = l.pieces.slice(0, first).filter((p, i) => !i || p.text.replace(DAY, "")).map((p) => p.text).join(" ").replace(DAY, "").trim().replace(DAY, "").trim().replace(/\s\d{2}[./-]\d{2}[./-]\d{2,4}$/, "").trim();
      const start = l.pieces.find((p) => !DAY.test(p.text) && !AMOUNT.test(p.text)) ?? l.pieces[0];
      open = amount ? { date, label: words, details: [], amount, y: l.y, page: l.page, x: start.x, size: l.size } : null;
      if (open) { now.ops.push(open); settled = false; if (!now.name) now.name = name; }
    } else if (open && !amounts.length && !date && l.page === open.page && l.y - open.y < open.size * 2.4 && open.details.length < 5 && Math.abs(l.pieces[0].x - open.x) < 40) {
      open.details.push(l.text);
      open.y = l.y;
    } else {
      open = null;
      if (!amounts.length && l.text.length < 90 && /^(votre |vos )?(compte|livret|ldd|pel|cel|plan|epargne)\b/.test(n)) name = l.text.slice(0, 60);
    }
  }
  const french = (d: Day) => d.split("-").reverse().join("/");
  return sections.filter((x) => x.ops.length).map(({ name, opening, closing, ops }) => {
    const gap = opening !== null && closing !== null ? round2(closing - opening - sum(ops.map((o) => o.amount))) : null, end = ref ?? ops.map((o) => o.date).sort().at(-1)!;
    return {
      // Le solde d'arrivée n'est repris que si le relevé tombe juste.
      name, table: [...(gap === 0 ? [[`Solde au ${french(end)}`, closing!] as Cell[]] : []), ["Date", "Libellé", "Détails", "Montant"], ...ops.map((o): Cell[] => [french(o.date), o.label || o.details[0] || "Opération sans libellé", o.details.join(" "), o.amount])],
      count: ops.length, check: { opening, closing, gap },
    };
  });
}
