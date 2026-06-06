"use client";

import { useEffect, useState } from "react";
import { LineChart, Line, ResponsiveContainer, Tooltip } from "recharts";
import { formatCurrency } from "@/lib/utils";

interface SparklineProps {
  symbol: string;
  currency?: string;
}

interface Point { date: string; close: number }

export function Sparkline({ symbol, currency = "€" }: SparklineProps) {
  const [data, setData]       = useState<Point[]>([]);
  const [status, setStatus]   = useState<"loading" | "ok" | "error">("loading");

  useEffect(() => {
    if (!symbol) return;
    let cancelled = false;
    setStatus("loading");
    fetch(`/api/market/history?symbol=${encodeURIComponent(symbol)}&range=1mo`)
      .then((r) => r.json())
      .then((d: Point[]) => {
        if (!cancelled) { setData(Array.isArray(d) ? d : []); setStatus("ok"); }
      })
      .catch(() => { if (!cancelled) setStatus("error"); });
    return () => { cancelled = true; };
  }, [symbol]);

  if (status === "loading") {
    return <div className="h-[60px] w-[90px] flex items-center justify-center"><div className="h-1 w-8 rounded-full bg-muted animate-pulse" /></div>;
  }

  if (status === "error" || data.length < 2) {
    return <div className="h-[60px] w-[90px] flex items-center justify-center text-xs text-muted-foreground">—</div>;
  }

  const first = data[0].close;
  const last  = data[data.length - 1].close;
  const color = last >= first ? "#10b981" : "#ef4444";

  return (
    <div style={{ width: 90, height: 60 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 4, right: 2, bottom: 4, left: 2 }}>
          <Line type="monotone" dataKey="close" stroke={color} strokeWidth={1.5} dot={false} />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as Point;
              return (
                <div className="bg-popover border border-border rounded px-2 py-1 text-xs shadow-sm">
                  <p className="text-muted-foreground">{p.date}</p>
                  <p className="font-medium">{formatCurrency(p.close, currency === "USD" || currency === "$" ? "USD" : "EUR")}</p>
                </div>
              );
            }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
