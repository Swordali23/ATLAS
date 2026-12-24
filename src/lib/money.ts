export const round2 = (n: number) => {
  const r = Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100;
  return r === 0 ? 0 : r;
};
export const sum = (values: number[]) => round2(values.reduce((s, v) => s + v, 0));

const cache = new Map<string, Intl.NumberFormat>();
function nf(currency: string, digits: number) {
  const key = `${currency}:${digits}`;
  let f = cache.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat("fr-FR", { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits });
    } catch {
      f = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
    }
    cache.set(key, f);
  }
  return f;
}

/** Le vrai signe moins, de la largeur du plus. */
const minus = (s: string) => s.replace(/-/g, "−");

export const formatMoney = (n: number, currency = "EUR") => minus(nf(currency, 2).format(round2(n)));
/** Sans centimes, pour les gros montants et les axes. */
export const formatMoneyRound = (n: number, currency = "EUR") => minus(nf(currency, 0).format(Math.round(n) || 0));
/** Cours de bourse : garde les décimales utiles des petits prix. */
export const formatPrice = (n: number, currency = "EUR") => minus(nf(currency, Math.abs(n) > 0 && Math.abs(n) < 1 ? 4 : 2).format(n));
export const formatQuantity = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 8 }).format(n);

export function formatPercent(n: number, { sign = false, digits = 1 } = {}) {
  return minus(new Intl.NumberFormat("fr-FR", {
    style: "percent", maximumFractionDigits: digits, minimumFractionDigits: 0,
    signDisplay: sign ? "exceptZero" : "auto",
  }).format(n));
}
/** Part d'un total : une petite part n'est pas « 0 % ». */
export const formatShare = (n: number) => (n > 0 && n < 0.005 ? "< 1\u00a0%" : formatPercent(n, { digits: 0 }));

/** Étiquettes d'un axe : même unité partout, et assez de décimales pour ne pas répéter un nombre. */
export function axisFormat(ticks: number[]): (n: number) => string {
  const top = Math.max(0, ...ticks.map(Math.abs));
  const [unit, name] = top >= 1_000_000 ? [1_000_000, "M€"] : top >= 10_000 ? [1_000, "k€"] : [1, "€"];
  const digits = [0, 1, 2, 3].find((d) => ticks.every((t) => Math.abs((t / unit) * 10 ** d - Math.round((t / unit) * 10 ** d)) < 1e-6)) ?? 3;
  const f = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits });
  return (n) => (n === 0 ? "0\u00a0€" : `${minus(f.format(n / unit))}\u00a0${name}`);
}

/** Texte saisi, avec ses espaces de milliers : « 400000 » → « 400 000 ». Autre chose qu'un nombre reste tel quel. */
export const groupDigits = (s: string) => (/^-?\d{4,}(,\d*)?$/.test(s) ? s.replace(/^-?\d+/, (whole) => whole.replace(/\B(?=(\d{3})+$)/g, "\u202f")) : s);

/**
 * Lit un montant tapé à la main ou venant d'un relevé : « 1 234,56 € », « -1.234,56 »,
 * « 1,234.56 », « (12,50) », « 12,50- ». Renvoie null si ce n'est pas un montant.
 *
 * Dans un relevé, « 1.234 » vaut 1234 ; dans un champ de saisie (`decimalOnly`), 1,234.
 */
export function parseAmount(input: unknown, { decimalOnly = false } = {}): number | null {
  if (typeof input === "number") return Number.isFinite(input) ? input : null;
  if (typeof input !== "string") return null;
  let s = input.replace(/[\s\u00a0\u202f\u2009'’"]/g, "").replace(/[−–—]/g, "-").replace(/(eur|usd|gbp|chf|€|\$|£)/gi, "");
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  if (/^[+-]/.test(s)) { negative = negative || s[0] === "-"; s = s.slice(1); }
  else if (/[+-]$/.test(s)) { negative = negative || s.endsWith("-"); s = s.slice(0, -1); }
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;

  const comma = s.lastIndexOf(",");
  const dot = s.lastIndexOf(".");
  let normalized: string;
  if (comma >= 0 && dot >= 0) {
    const dec = comma > dot ? "," : ".";
    const other = dec === "," ? "." : ",";
    if (s.indexOf(dec) !== s.lastIndexOf(dec)) return null;
    normalized = s.split(other).join("").replace(dec, ".");
  } else if (comma >= 0 || dot >= 0) {
    const sep = comma >= 0 ? "," : ".";
    const parts = s.split(sep);
    // « 1.234.567 » ou « 1.234 » : séparateur de milliers. « 0,123 » reste décimal.
    const grouped = !(decimalOnly && parts.length === 2) && parts.slice(1).every((p) => p.length === 3) && /^[1-9]\d{0,2}$/.test(parts[0]);
    if (grouped) normalized = parts.join("");
    else if (parts.length === 2) normalized = parts.join(".");
    else return null;
  } else normalized = s;
  const n = Number(normalized);
  return Number.isFinite(n) ? (negative ? -n : n) : null;
}

/** Comme parseAmount, mais accepte un petit calcul : « 12,50+8 » ou « 90/3 ». */
export function parseAmountExpression(input: string): number | null {
  const direct = parseAmount(input, { decimalOnly: true });
  if (direct !== null) return direct;
  const s = input.replace(/[\s\u00a0\u202f€]/g, "").replace(/,/g, ".").replace(/×|x/gi, "*").replace(/÷/g, "/");
  if (!/^\d+(\.\d+)?([+\-*/]\d+(\.\d+)?)+$/.test(s)) return null;
  const tokens = s.match(/\d+(?:\.\d+)?|[+\-*/]/g)!;
  const terms: number[] = [Number(tokens[0])];
  for (let i = 1; i < tokens.length; i += 2) {
    const v = Number(tokens[i + 1]);
    const op = tokens[i];
    if (op === "*") terms[terms.length - 1] *= v;
    else if (op === "/") { if (v === 0) return null; terms[terms.length - 1] /= v; }
    else terms.push(op === "-" ? -v : v);
  }
  return Math.round(terms.reduce((a, b) => a + b, 0) * 1e8) / 1e8;
}
