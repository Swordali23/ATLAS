import "server-only";
import { daysIn, toDay, type Day } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export interface Quote { price: number; currency: string; changePercent: number | null; name: string | null; high52w: number | null; low52w: number | null; at: string }

const HEADERS = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36", Accept: "application/json" };
const YAHOO = "https://query1.finance.yahoo.com";

// Identifiants CoinGecko des cryptos courantes ; les autres passent par Yahoo.
const COINS: Record<string, string> = {
  BTC: "bitcoin", ETH: "ethereum", BNB: "binancecoin", SOL: "solana", ADA: "cardano", DOT: "polkadot", AVAX: "avalanche-2", POL: "polygon-ecosystem-token",
  LINK: "chainlink", XRP: "ripple", DOGE: "dogecoin", LTC: "litecoin", TRX: "tron", ATOM: "cosmos", UNI: "uniswap", XLM: "stellar", NEAR: "near",
  USDC: "usd-coin", USDT: "tether", TON: "the-open-network", SUI: "sui", AAVE: "aave", XMR: "monero", BCH: "bitcoin-cash", ALGO: "algorand",
};
const coinOf = (symbol: string) => { const m = symbol.match(/^([A-Z0-9]+)-(EUR|USD)$/); return m && COINS[m[1]] ? { id: COINS[m[1]], currency: m[2] } : null; };

// ─── Cache mémoire ───────────────────────────────────────────────────────────

interface Entry { at: number; ttl: number; value: unknown; failed: boolean }
const memory = globalThis as unknown as { atlasMarket?: Map<string, Entry>; atlasFlying?: Map<string, Promise<unknown>> };
const store = (memory.atlasMarket ??= new Map()), flying = (memory.atlasFlying ??= new Map());

/** Heure limite avant d'afficher les derniers cours connus. La recherche continue, l'écran se met à jour ensuite. */
export const soon = () => Date.now() + 500;
/** Des cours sont en route. Pas après un échec : sans réseau, on le dit et on ne fait pas patienter. */
export const refreshing = () => [...flying.keys()].some((k) => !store.get(k)?.failed);

/** `until` : passé cette heure, rend la dernière valeur connue (ou rien) sans arrêter la recherche. */
async function cached<T>(key: string, ttl: number, load: () => Promise<T | null>, until?: number): Promise<T | null> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.value as T | null;
  const last = (hit?.value as T | undefined) ?? null;
  // Deux écrans qui demandent la même chose partagent la même requête.
  let search = flying.get(key) as Promise<T | null> | undefined;
  if (!search) {
    search = load().catch(() => null).then((value) => {
      // Un échec garde la dernière bonne valeur et n'est retenté qu'après 30 secondes.
      store.set(key, value === null ? { at: Date.now(), ttl: 30_000, value: last, failed: true } : { at: Date.now(), ttl, value, failed: false });
      return value ?? last;
    }).finally(() => flying.delete(key));
    flying.set(key, search);
  }
  return until === undefined ? search : Promise.race([search, new Promise<T | null>((done) => setTimeout(() => done(last), Math.max(0, until - Date.now())))]);
}

async function getJson(url: string): Promise<unknown> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(5000), cache: "no-store" });
      if (r.ok) return await r.json();
      if (r.status !== 429 && r.status < 500) return null;
    } catch { /* réseau absent ou trop lent */ }
    if (attempt === 0) await new Promise((res) => setTimeout(res, 400));
  }
  return null;
}

/** Londres cote en pence, Tel-Aviv en agorot, Johannesburg en cents. */
function unit(price: number, currency: string): { price: number; currency: string } {
  if (currency === "GBp" || currency === "GBX") return { price: price / 100, currency: "GBP" };
  if (currency === "ILA") return { price: price / 100, currency: "ILS" };
  if (currency === "ZAc") return { price: price / 100, currency: "ZAR" };
  return { price, currency: currency.toUpperCase() };
}

interface YahooChart {
  chart?: { result?: { meta?: Record<string, unknown>; timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] }; events?: { dividends?: Record<string, { amount: number; date: number }> } }[] };
}
const chart = async (symbol: string, params: string) =>
  ((await getJson(`${YAHOO}/v8/finance/chart/${encodeURIComponent(symbol)}?${params}`)) as YahooChart | null)?.chart?.result?.[0] ?? null;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

async function yahooQuote(symbol: string): Promise<Quote | null> {
  const r = await chart(symbol, "interval=1d&range=1d");
  const raw = num(r?.meta?.regularMarketPrice);
  if (!r?.meta || raw === null || raw <= 0) return null;
  const currency = typeof r.meta.currency === "string" ? r.meta.currency : "EUR";
  const previous = num(r.meta.chartPreviousClose) ?? num(r.meta.previousClose);
  const conv = (v: number | null) => (v === null ? null : unit(v, currency).price);
  return {
    ...unit(raw, currency), changePercent: previous ? raw / previous - 1 : null,
    name: String(r.meta.longName ?? r.meta.shortName ?? "") || null,
    high52w: conv(num(r.meta.fiftyTwoWeekHigh)), low52w: conv(num(r.meta.fiftyTwoWeekLow)), at: new Date().toISOString(),
  };
}

async function coinQuotes(symbols: string[], until?: number): Promise<Record<string, Quote>> {
  const coins = symbols.map((s) => ({ s, coin: coinOf(s)! }));
  const ids = [...new Set(coins.map((c) => c.coin.id))].sort().join(",");
  const data = await cached(`coins:${ids}`, 60_000, async () =>
    (await getJson(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=eur,usd&include_24hr_change=true`)) as Record<string, Record<string, number>> | null, until);
  const out: Record<string, Quote> = {};
  for (const { s, coin } of coins) {
    const cur = coin.currency.toLowerCase();
    const price = num(data?.[coin.id]?.[cur]);
    if (price) out[s] = { price, currency: coin.currency, changePercent: (num(data![coin.id][`${cur}_24h_change`]) ?? 0) / 100, name: null, high52w: null, low52w: null, at: new Date().toISOString() };
  }
  return out;
}

/** Cours actuels. Un symbole absent du résultat n'a pas pu être récupéré. */
export async function getQuotes(symbols: string[], until?: number): Promise<Record<string, Quote>> {
  const unique = [...new Set(symbols.map((s) => s.toUpperCase()))];
  const crypto = unique.filter(coinOf), out: Record<string, Quote> = {};
  const yahoo = (list: string[]) => pool(list, until === undefined ? 6 : 20, async (s) => {
    const q = await cached(`quote:${s}`, 60_000, () => yahooQuote(s), until);
    if (q) out[s] = q;
  });
  await Promise.all([
    yahoo(unique.filter((s) => !coinOf(s))),
    crypto.length ? coinQuotes(crypto, until).then((found) => { Object.assign(out, found); return yahoo(crypto.filter((s) => !out[s])); }) : null,
  ]);
  return out;
}

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => { for (let x = queue.shift(); x !== undefined; x = queue.shift()) await fn(x); }));
}

const known = new Map<string, number>();
const rateOf = (c: string, until?: number) => cached(`fx:${c}`, 3_600_000, () => yahooQuote(`${c}EUR=X`), until);

/** Valeur en euros d'une unité de chaque devise. Une devise absente du résultat n'a aucun taux connu. */
export async function getRates(currencies: string[], until = soon()): Promise<Record<string, number>> {
  const rates: Record<string, number> = { EUR: 1 };
  const others = [...new Set(currencies.map((c) => c.toUpperCase()))].filter((c) => c !== "EUR" && /^[A-Z]{3}$/.test(c));
  if (!others.length) return rates;
  const fresh: [string, number][] = [];
  await pool(others, 4, async (c) => {
    const q = await rateOf(c, until);
    if (q) { rates[c] = q.price; fresh.push([c, q.price]); }
  });
  // Dernier taux connu, pour les jours sans réseau.
  for (const [c, rate] of fresh) if (known.get(c) !== rate) { known.set(c, rate); await prisma.setting.upsert({ where: { key: `rate:${c}` }, update: { value: String(rate) }, create: { key: `rate:${c}`, value: String(rate) } }); }
  const absent = others.filter((c) => !rates[c]);
  if (absent.length) for (const s of await prisma.setting.findMany({ where: { key: { in: absent.map((c) => `rate:${c}`) } } })) rates[s.key.slice(5)] = Number(s.value);
  // Devise jamais vue : mieux vaut attendre que compter un pour un.
  await Promise.all(absent.filter((c) => !rates[c]).map(async (c) => { const q = await rateOf(c); if (q) rates[c] = q.price; }));
  return rates;
}

export const RANGES = { "1mo": "1d", "3mo": "1d", "6mo": "1d", "1y": "1d", "5y": "1wk", "10y": "1mo", max: "1mo" } as const;
export type Range = keyof typeof RANGES;

export async function getHistory(symbol: string, range: Range, until?: number): Promise<{ date: Day; close: number }[]> {
  const s = symbol.toUpperCase();
  return (await cached(`history:${s}:${range}`, 3_600_000, async () => {
    const r = await chart(s, `interval=${RANGES[range]}&range=${range}`);
    if (!r?.timestamp) return null;
    const currency = String(r.meta?.currency ?? "EUR");
    const days = daysIn(String(r.meta?.exchangeTimezoneName ?? "UTC"), r.timestamp);
    const closes = r.indicators?.quote?.[0]?.close ?? [];
    return days.flatMap((date, i) => { const c = num(closes[i]); return c === null ? [] : [{ date, close: unit(c, currency).price }]; });
  }, until)) ?? [];
}

/** Dividendes versés par action sur les douze derniers mois, dans la devise du titre. */
export async function getDividends(symbol: string): Promise<{ currency: string; items: { date: Day; amount: number }[] } | null> {
  const s = symbol.toUpperCase();
  return cached(`dividends:${s}`, 12 * 3_600_000, async () => {
    const r = await chart(s, "interval=1mo&range=1y&events=div");
    if (!r) return null;
    const raw = String(r.meta?.currency ?? "EUR");
    return {
      currency: unit(1, raw).currency,
      items: Object.values(r.events?.dividends ?? {}).map((d) => ({ date: toDay(new Date(d.date * 1000)), amount: unit(d.amount, raw).price })).sort((a, b) => a.date.localeCompare(b.date)),
    };
  });
}

/** Secteur d'une société ; "" si Yahoo n'en donne pas. Ne demande que le symbole. */
export async function getSector(symbol: string, until?: number): Promise<string | null> {
  const s = symbol.toUpperCase();
  return cached(`sector:${s}`, 24 * 3_600_000, async () => {
    const data = (await getJson(`${YAHOO}/v1/finance/search?q=${encodeURIComponent(s)}&quotesCount=5&newsCount=0`)) as { quotes?: Record<string, string>[] } | null;
    return data ? data.quotes?.find((x) => x.symbol === s)?.sector ?? "" : null;
  }, until);
}

export interface SearchResult { symbol: string; name: string; type: "stock" | "etf" | "crypto" | "other"; exchange: string }

export async function searchMarket(q: string): Promise<SearchResult[] | null> {
  const data = (await getJson(`${YAHOO}/v1/finance/search?q=${encodeURIComponent(q)}&lang=fr-FR&region=FR&quotesCount=12&newsCount=0`)) as { quotes?: Record<string, string>[] } | null;
  if (!data) return null;
  const types: Record<string, SearchResult["type"]> = { EQUITY: "stock", ETF: "etf", MUTUALFUND: "etf", CRYPTOCURRENCY: "crypto" };
  return (data.quotes ?? []).filter((x) => x.symbol && types[x.quoteType]).map((x) => ({
    symbol: x.quoteType === "CRYPTOCURRENCY" ? x.symbol.replace(/-USD$/, "-EUR") : x.symbol,
    name: x.longname || x.shortname || x.symbol, type: types[x.quoteType], exchange: x.exchDisp || x.exchange || "",
  })).filter((x, i, a) => a.findIndex((y) => y.symbol === x.symbol) === i);
}
