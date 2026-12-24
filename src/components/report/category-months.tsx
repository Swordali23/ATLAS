"use client";

import Link from "next/link";
import * as React from "react";
import { useMoney } from "@/components/privacy";
import { Card, CardHeader } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { formatMonth, formatMonthShort, monthEnd, monthStart } from "@/lib/dates";
import type { MonthTable } from "@/lib/report";
import { cn } from "@/lib/utils";

const FEW = 10;
const cell = "whitespace-nowrap px-2.5 py-2 text-right";
/** La première colonne reste visible quand le tableau défile ; le fondu montre que la suite passe dessous. */
const name = "sticky left-0 z-10 bg-surface py-2 pl-5 pr-2 text-left after:pointer-events-none after:absolute after:inset-y-0 after:left-full after:w-5 after:bg-linear-to-r after:from-surface after:to-transparent";
const average = "hidden text-muted sm:table-cell";

/** Chaque catégorie, mois par mois. La teinte compare les mois d'une même ligne. */
export function CategoryMonths({ table: { months, rows, totals }, from, to, account }: { table: MonthTable; from: string; to: string; account: string }) {
  const m = useMoney();
  const [all, setAll] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  // Le mois le plus récent d'abord sous les yeux.
  React.useEffect(() => { const b = box.current; if (b) b.scrollLeft = b.scrollWidth; }, [months.length]);
  const href = (c: string, month: string) => `/transactions?${new URLSearchParams({ categorie: c, type: "expense", du: [monthStart(month), from].sort()[1], au: [monthEnd(month), to].sort()[0], ...(account && { compte: account }) })}`;
  const years = new Set(months.map((x) => x.slice(0, 4))).size > 1;
  const averages = rows.every((r) => r.average !== null);
  return (
    <Card className="pb-3">
      <CardHeader title="Chaque catégorie, mois par mois" hint="Plus la case est teintée, plus le mois a coûté pour cette catégorie. Cliquez pour voir les opérations." />
      <div ref={box} className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Dépenses par catégorie et par mois">
        <table className="num w-full border-separate border-spacing-0 text-sm">
          <thead className="text-muted"><tr><th scope="col" className={cn(name, "font-normal")}>Catégorie</th>{months.map((x) => <th key={x} scope="col" title={formatMonth(x)} className={cn(cell, "font-normal")}>{formatMonthShort(x)}{years && ` ${x.slice(2, 4)}`}</th>)}
            {averages && <th scope="col" className={cn(cell, average, "font-normal")}>Moyenne</th>}<th scope="col" className={cn(cell, "pr-5 font-normal")}>Total</th></tr></thead>
          <tbody>{(all ? rows : rows.slice(0, FEW)).map((r) => { const max = Math.max(...r.amounts); return (
            <tr key={r.name}><th scope="row" className={cn(name, "font-medium")} title={r.name}><span className="block max-w-28 truncate sm:max-w-56">{r.name}</span></th>
              {r.amounts.map((v, i) => <td key={months[i]} className="p-px text-right">{v ? <Link href={href(r.name, months[i])} aria-label={`${r.name}, ${formatMonth(months[i])} : ${m.round(v)}`} className="block whitespace-nowrap rounded-md px-2.5 py-2 hover:outline hover:outline-1 hover:outline-primary" style={m.hidden || v < 0 ? undefined : { background: `color-mix(in oklab, var(--primary) ${Math.round((v / max) * 26)}%, transparent)` }}>{m.round(v)}</Link> : <span className="block px-2.5 py-2 text-muted" aria-label="Rien">–</span>}</td>)}
              {averages && <td className={cn(cell, average)}>{m.round(r.average!)}</td>}<td className={cn(cell, "pr-5 font-semibold")}>{m.round(r.total)}</td></tr>); })}</tbody>
          <tfoot className="font-semibold"><tr><th scope="row" className={cn(name, "border-t border-line font-semibold")}>Total</th>{totals.map((v, i) => <td key={months[i]} className={cn(cell, "border-t border-line")}>{m.round(v)}</td>)}
            {averages && <td className={cn(cell, average, "border-t border-line text-ink")}>{m.round(rows.reduce((a, r) => a + r.average!, 0))}</td>}<td className={cn(cell, "border-t border-line pr-5")}>{m.round(totals.reduce((a, v) => a + v, 0))}</td></tr></tfoot>
        </table>
      </div>
      {rows.length > FEW && <div className="px-5 pt-1"><Button variant="ghost" size="sm" onClick={() => setAll(!all)}>{all ? "Voir moins" : `Voir les ${rows.length} catégories`}</Button></div>}
    </Card>
  );
}
