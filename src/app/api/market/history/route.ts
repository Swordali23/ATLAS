import { NextRequest, NextResponse } from "next/server";

const YF_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "application/json",
};

const VALID_RANGES = ["1d", "5d", "1mo", "3mo", "6mo", "1y"] as const;
type Range = typeof VALID_RANGES[number];

const INTERVAL_FOR_RANGE: Record<Range, string> = {
  "1d": "5m", "5d": "15m", "1mo": "1d", "3mo": "1d", "6mo": "1wk", "1y": "1wk",
};

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const symbol = searchParams.get("symbol");
  const range  = (searchParams.get("range") ?? "1mo") as Range;

  if (!symbol) {
    return NextResponse.json({ error: "Paramètre symbol requis" }, { status: 400 });
  }
  if (!VALID_RANGES.includes(range)) {
    return NextResponse.json({ error: `Range invalide. Valeurs : ${VALID_RANGES.join(", ")}` }, { status: 400 });
  }

  const interval = INTERVAL_FOR_RANGE[range];

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let res: Response;
    try {
      res = await fetch(url, { headers: YF_HEADERS, next: { revalidate: 300 }, signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }

    if (!res.ok) {
      return NextResponse.json({ error: `Yahoo Finance: ${res.status}` }, { status: res.status });
    }

    const data = await res.json();
    const result = data?.chart?.result?.[0];
    if (!result) {
      return NextResponse.json({ error: "Aucune donnée" }, { status: 404 });
    }

    const timestamps: number[] = result.timestamp ?? [];
    const closes: number[]     = result.indicators?.quote?.[0]?.close ?? [];

    const points = timestamps
      .map((ts: number, i: number) => ({
        date:  new Date(ts * 1000).toISOString().split("T")[0],
        close: closes[i] ?? null,
      }))
      .filter((p) => p.close !== null && !isNaN(p.close));

    return NextResponse.json(points);
  } catch {
    return NextResponse.json({ error: "Erreur réseau" }, { status: 500 });
  }
}
