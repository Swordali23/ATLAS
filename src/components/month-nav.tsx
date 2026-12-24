"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import * as React from "react";
import { addMonths, currentMonth, formatMonth, type Month } from "@/lib/dates";
import { Button } from "./ui/button";
import { Popover } from "./ui/menu";
import { cn } from "@/lib/utils";

const NAMES = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export function MonthNav({ value, onChange, max }: { value: Month; onChange: (m: Month) => void; max?: Month }) {
  const [open, setOpen] = React.useState(false);
  const [year, setYear] = React.useState(Number(value.slice(0, 4)));
  const now = currentMonth();
  return (
    <div className="inline-flex items-center rounded-lg border border-line bg-surface">
      <Button variant="ghost" size="icon" onClick={() => onChange(addMonths(value, -1))} aria-label="Mois précédent"><ChevronLeft /></Button>
      <Popover open={open} onOpenChange={(v) => { setOpen(v); setYear(Number(value.slice(0, 4))); }} align="center" className="w-64 p-3" trigger={<button type="button" className="h-10 min-w-36 rounded-md px-2 font-medium hover:bg-sunken">{formatMonth(value)}</button>}>
        <div className="mb-2 flex items-center justify-between"><Button variant="ghost" size="icon-sm" onClick={() => setYear(year - 1)} aria-label="Année précédente"><ChevronLeft /></Button><span className="num font-semibold">{year}</span><Button variant="ghost" size="icon-sm" onClick={() => setYear(year + 1)} aria-label="Année suivante"><ChevronRight /></Button></div>
        <div className="grid grid-cols-3 gap-1">{NAMES.map((n, i) => { const m = `${year}-${String(i + 1).padStart(2, "0")}`; return <button key={m} type="button" disabled={!!max && m > max} onClick={() => { onChange(m); setOpen(false); }} className={cn("rounded-lg py-2 text-sm disabled:opacity-35", m === value ? "bg-primary font-medium text-on-primary" : m === now ? "bg-primary-soft text-primary" : "enabled:hover:bg-sunken")}>{n}</button>; })}</div>
      </Popover>
      <Button variant="ghost" size="icon" disabled={!!max && value >= max} onClick={() => onChange(addMonths(value, 1))} aria-label="Mois suivant"><ChevronRight /></Button>
    </div>
  );
}
