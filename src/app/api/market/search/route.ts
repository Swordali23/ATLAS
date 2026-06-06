import { NextResponse } from "next/server";

const YF_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "application/json",
};

interface YFQuoteResult {
  symbol: string;
  longname?: string;
  shortname?: string;
  quoteType?: string;
  exchange?: string;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();
  if (!q || q.length < 2) return NextResponse.json([]);

  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&lang=en-US&quotesCount=8&newsCount=0`,
      { headers: YF_HEADERS }
    );
    if (!res.ok) return NextResponse.json([]);
    const data = await res.json();

    const ALLOWED_TYPES = ["EQUITY", "ETF", "MUTUALFUND"];
    const quotes = ((data.quotes as YFQuoteResult[]) || [])
      .filter((item) => ALLOWED_TYPES.includes(item.quoteType ?? ""))
      .map((item) => ({
        symbol: item.symbol,
        name: item.longname || item.shortname || item.symbol,
        type: item.quoteType,
        exchange: item.exchange,
      }));

    return NextResponse.json(quotes);
  } catch {
    return NextResponse.json([]);
  }
}
