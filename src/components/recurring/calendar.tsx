"use client";

import { ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import * as React from "react";
import { ChartTable, MonthBars } from "@/components/charts";
import { Money, useMoney } from "@/components/privacy";
import { Card, CardHeader, SwitchRow } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/client";
import { addDays, addMonths, currentMonth, formatDay, formatMonth, monthEnd, monthOf, monthStart, toDate, today } from "@/lib/dates";
import { sum } from "@/lib/money";
import { monthCalendar, monthlyCost, yearForecast } from "@/lib/recurring";
import { cn } from "@/lib/utils";
import { useForecasts } from "./forecast";
import type { RecurringItem } from "./recurring-page";

const WEEK = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const total = (list: RecurringItem[], type: string) => sum(list.filter((i) => i.type === type).map((i) => i.euros));

export function RecurringCalendar({ items }: { items: RecurringItem[] }) {
  const m = useMoney(), now = today();
  const [month, setMonth] = React.useState(() => { const next = items.map((i) => i.nextDue).sort()[0], nowMonth = currentMonth(); return monthCalendar(items, nowMonth).size || !next || monthOf(next) < nowMonth ? nowMonth : monthOf(next); });
  const [picked, setPicked] = React.useState<string | null>(null);
  const due = monthCalendar(items, month), all = [...due.values()].flat(), start = monthStart(month), end = monthEnd(month);
  const days = Array.from({ length: Number(end.slice(8)) }, (_, i) => addDays(start, i)), shift = (toDate(start).getUTCDay() + 6) % 7;
  const move = (n: number) => { setMonth(addMonths(month, n)); setPicked(null); };
  const list = picked ? [[picked, due.get(picked) ?? []] as const] : [...due];
  return (
    <Card className="pb-3"><CardHeader title="Calendrier" hint={all.length ? <>{m.round(total(all, "expense"))} à payer{total(all, "income") > 0 && <>, {m.round(total(all, "income"))} à recevoir</>} en {formatMonth(month).toLowerCase()}</> : `Aucune échéance en ${formatMonth(month).toLowerCase()}`}>
      <div className="flex gap-1"><Button size="icon-sm" variant="ghost" aria-label="Mois précédent" onClick={() => move(-1)}><ChevronLeft /></Button><Button size="icon-sm" variant="ghost" aria-label="Mois suivant" onClick={() => move(1)}><ChevronRight /></Button></div></CardHeader>
      <div className="grid gap-x-6 gap-y-3 px-3 pt-3 sm:px-5 lg:grid-cols-[3fr_2fr]">
        <div className="grid grid-cols-7 gap-1 self-start">{WEEK.map((d) => <span key={d} className="pb-1 text-center text-xs text-muted"><span aria-hidden>{d.slice(0, 3)}</span><span className="sr-only">{d}</span></span>)}
          {days.map((d, i) => {
            const on = due.get(d), out = total(on ?? [], "expense"), inc = total(on ?? [], "income"), number = <span className={cn("num text-sm", d === now && "grid size-6 place-items-center rounded-full bg-primary text-on-primary")}>{i + 1}</span>;
            const box = "flex h-12 flex-col items-center gap-0.5 rounded-lg pt-1 sm:h-14", place = i === 0 ? { gridColumnStart: shift + 1 } : undefined;
            return on ? <button key={d} type="button" style={place} aria-pressed={picked === d} aria-label={`${formatDay(d)} : ${on.map((x) => x.description).join(", ")}`} onClick={() => setPicked(picked === d ? null : d)} className={cn(box, "bg-sunken hover:bg-line", picked === d && "ring-2 ring-primary")}>{number}<span className="hidden text-xs sm:block">{inc > out ? <Money value={inc - out} sign round className="text-good" /> : <Money value={inc - out} sign round />}</span><span aria-hidden className="flex gap-1 sm:hidden">{inc > 0 && <span className="size-1.5 rounded-full bg-good" />}{out > 0 && <span className="size-1.5 rounded-full bg-bad-fill" />}</span></button>
              : <div key={d} style={place} className={cn(box, "text-muted")}>{number}</div>;
          })}</div>
        <div className="min-w-0"><ul className="max-h-80 space-y-3 overflow-auto px-2" tabIndex={list.length > 5 ? 0 : undefined} aria-label={picked ? formatDay(picked) : `Échéances de ${formatMonth(month).toLowerCase()}`}>{list.map(([d, on]) => <li key={d}><p className="text-sm text-muted">{formatDay(d)}</p><ul>{on.map((x) => <li key={x.id} className="flex items-baseline justify-between gap-3"><span className="min-w-0 truncate font-medium">{x.description}</span><Money value={x.type === "income" ? x.amount : -x.amount} currency={x.account.currency} sign className={cn("font-semibold", x.type === "income" && "text-good")} /></li>)}</ul></li>)}</ul>
          {picked && <Button variant="link" size="inline" className="ml-2 mt-2 text-sm" onClick={() => setPicked(null)}>Voir tout le mois</Button>}</div>
      </div></Card>
  );
}

/** Solde des comptes courants suivis, à la fin de chacun des douze prochains mois. */
export function YearAhead({ items }: { items: RecurringItem[] }) {
  const m = useMoney(), forecasts = useForecasts();
  const { data } = useApi<{ average: { expense: number } }>("/api/analysis");
  const [living, setLiving] = React.useState(true);
  const accounts = (forecasts ?? []).map((f) => f.account).filter((a) => a.currency === "EUR"), ids = new Set(accounts.map((a) => a.id)), followed = items.filter((i) => i.isActive && ids.has(i.accountId));
  // Sans rentrée régulière connue, la courbe ne ferait que descendre.
  if (!data || !followed.some((i) => i.type === "income")) return null;
  const usual = Math.max(0, data.average.expense - sum(followed.filter((i) => i.type === "expense").map((i) => monthlyCost(i.euros, i.frequency))));
  const points = yearForecast({ balance: sum(accounts.map((a) => a.balance)), items: followed, today: today(), living: living ? usual : 0 }), below = points.find((p) => p.amount < 0), last = points[points.length - 1];
  return (
    <Card className="pb-2"><CardHeader title="Solde prévu sur 12 mois" hint={<>À la fin de chaque mois, {accounts.length > 1 ? "tous comptes suivis réunis" : accounts[0].name}. {m.round(last.amount)} fin {formatMonth(last.month).toLowerCase()}.</>} />
      {below && <p className="flex items-center gap-1.5 px-5 pt-3 text-sm font-medium text-warn"><TriangleAlert className="size-4 shrink-0" />Le solde passerait sous zéro en {formatMonth(below.month).toLowerCase()}.</p>}
      <div className="px-3 pt-4 sm:px-5"><MonthBars data={points} name="Solde prévu" /></div>
      {usual >= 1 && <div className="px-5 pt-2"><SwitchRow label="Compter mes dépenses courantes" hint={`Environ ${m.round(usual)} par mois en plus des échéances, d’après vos six derniers mois.`} checked={living} onChange={setLiving} /></div>}
      <ChartTable className="pt-3" caption="Solde prévu par mois" head={["Mois", "Solde"]} rows={points.map((p) => [formatMonth(p.month), m.round(p.amount)])} /></Card>
  );
}
