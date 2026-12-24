"use client";

import { LoaderCircle, Search } from "lucide-react";
import * as React from "react";
import { Badge } from "@/components/ui/basics";
import { Input } from "@/components/ui/fields";
import { useApi } from "@/lib/client";
import type { SearchResult } from "@/lib/server/market";
import { cn } from "@/lib/utils";

export const ASSET_LABELS: Record<string, string> = { stock: "Action", etf: "Fonds, ETF", crypto: "Crypto", bond: "Obligation", other: "Autre" };

/** Recherche d'un titre par nom, ISIN ou symbole. */
export function SymbolSearch({ onPick, autoFocus }: { onPick: (r: SearchResult) => void; autoFocus?: boolean }) {
  const [text, setText] = React.useState("");
  const [q, setQ] = React.useState("");
  const [active, setActive] = React.useState(0);
  React.useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setActive(0); }, 250); return () => clearTimeout(t); }, [text]);
  const { data, isLoading } = useApi<{ items: SearchResult[]; offline: boolean }>(q.length >= 2 ? `/api/market/search?q=${encodeURIComponent(q)}` : null, { keepPreviousData: false });
  const items = data?.items ?? [];
  return (
    <div>
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <Input autoFocus={autoFocus} value={text} onChange={(e) => setText(e.target.value)} placeholder="Nom, symbole ou code ISIN" aria-label="Rechercher un titre" className="pl-9" autoComplete="off"
          onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, Math.min(items.length - 1, a + (e.key === "ArrowDown" ? 1 : -1)))); } else if (e.key === "Enter") { e.preventDefault(); if (items[active]) onPick(items[active]); } }} />
        {isLoading && <LoaderCircle className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted" />}</div>
      {q.length >= 2 && data && <ul className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-line p-1">
        {items.map((r, i) => <li key={r.symbol}><button type="button" onClick={() => onPick(r)} onMouseEnter={() => setActive(i)} className={cn("flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left", i === active && "bg-sunken")}><span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.name}</span><span className="block truncate text-sm text-muted">{r.symbol}{r.exchange && `, ${r.exchange}`}</span></span><Badge>{ASSET_LABELS[r.type]}</Badge></button></li>)}
        {!items.length && <li className="px-3 py-4 text-sm text-muted">{data.offline ? "La recherche est indisponible sans connexion. Vous pouvez saisir le titre à la main." : "Aucun titre trouvé. Vous pouvez le saisir à la main."}</li>}
      </ul>}
    </div>
  );
}
