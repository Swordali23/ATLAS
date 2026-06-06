import { NextResponse } from "next/server";

const YF_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "application/json",
};

const COINGECKO_IDS: Record<string, string> = {
  "BTC-EUR": "bitcoin",
  "ETH-EUR": "ethereum",
  "BNB-EUR": "binancecoin",
  "SOL-EUR": "solana",
  "ADA-EUR": "cardano",
  "DOT-EUR": "polkadot",
  "AVAX-EUR": "avalanche-2",
  "MATIC-EUR": "matic-network",
  "LINK-EUR": "chainlink",
  "XRP-EUR": "ripple",
  "BTC-USD": "bitcoin",
  "ETH-USD": "ethereum",
  "SOL-USD": "solana",
  "XRP-USD": "ripple",
};

async function fetchYahooQuote(symbol: string) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let res: Response;
    try {
      res = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`,
        { headers: YF_HEADERS, next: { revalidate: 60 }, signal: controller.signal }
      );
    } finally {
      clearTimeout(timeout);
    }
    if (!res.ok) return null;
    const data = await res.json();
    const meta = data.chart?.result?.[0]?.meta;
    if (!meta || meta.regularMarketPrice == null) return null;

    const prevClose = meta.chartPreviousClose ?? meta.regularMarketPrice;
    const change = meta.regularMarketPrice - prevClose;
    const changePercent = prevClose > 0 ? (change / prevClose) * 100 : 0;

    return {
      symbol,
      name: meta.shortName || meta.longName || symbol,
      price: meta.regularMarketPrice as number,
      change,
      changePercent,
      currency: (meta.currency as string) ?? "EUR",
      volume: (meta.regularMarketVolume as number) ?? null,
      high52w: (meta.fiftyTwoWeekHigh as number) ?? null,
      low52w: (meta.fiftyTwoWeekLow as number) ?? null,
      lastUpdated: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function fetchCoinGeckoQuote(symbol: string, coinId: string) {
  try {
    const currency = symbol.endsWith("-USD") ? "usd" : "eur";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let res: Response;
    try {
      res = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=${currency}&include_24hr_change=true&include_market_cap=true&include_24hr_vol=true`,
        { next: { revalidate: 60 }, signal: controller.signal }
      );
    } finally {
      clearTimeout(timeout);
    }
    const data = await res.json();
    const coin = data[coinId];
    if (!coin) return null;

    const price = (coin[currency] as number) ?? 0;
    const changePercent = (coin[`${currency}_24h_change`] as number) ?? 0;
    const change = (price * changePercent) / (100 + changePercent);

    return {
      symbol,
      name: symbol.replace("-EUR", "").replace("-USD", ""),
      price,
      change,
      changePercent,
      currency: currency.toUpperCase(),
      volume: (coin[`${currency}_24h_vol`] as number) ?? null,
      marketCap: (coin[`${currency}_market_cap`] as number) ?? null,
      lastUpdated: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbolsParam = searchParams.get("symbols");

  if (!symbolsParam) {
    return NextResponse.json({ error: "symbols requis" }, { status: 400 });
  }

  const symbols = symbolsParam
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  const quotes = await Promise.all(
    symbols.map(async (symbol) => {
      const cgId = COINGECKO_IDS[symbol];
      if (cgId) return fetchCoinGeckoQuote(symbol, cgId);
      return fetchYahooQuote(symbol);
    })
  );

  const result = Object.fromEntries(
    symbols.map((symbol, i) => [symbol, quotes[i]])
  );

  return NextResponse.json(result);
}
