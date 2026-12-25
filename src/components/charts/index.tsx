"use client";

import * as React from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDay, formatDayShort, formatMonth, formatMonthShort, formatMonthTick, monthTicks } from "@/lib/dates";
import { formatPercent } from "@/lib/money";
import { useMoney } from "@/components/privacy";
import { cn } from "@/lib/utils";

const axis = { stroke: "var(--line)", tick: { fill: "var(--muted)", fontSize: 12 }, tickLine: false, axisLine: false } as const;
const cursorLine = { stroke: "var(--line-strong)", strokeWidth: 1 };

/** Graduations rondes. L'axe s'arrête aux données, pas à la graduation d'après. `fit` : sans partir de zéro. */
function scale(values: number[], { count = 4, fit = false } = {}) {
  let max = Math.max(...values, ...(fit ? [] : [0])), min = Math.min(...values, ...(fit ? [] : [0]));
  if (fit) { const room = (max - min) * 0.15 || Math.abs(max) * 0.05 || 50; max += room; min -= room; count = 5; }
  if (max === min) return { ticks: [0, 100], domain: [0, 100] };
  const raw = (max - min) / count, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((x) => x >= raw)!;
  const room = fit ? 0 : (max - min) * 0.06, domain = [min < 0 || fit ? min - room : 0, max > 0 || fit ? max + room : 0];
  const first = Math.ceil(domain[0] / step), last = Math.floor(domain[1] / step);
  return { ticks: Array.from({ length: last - first + 1 }, (_, i) => Math.round((first + i) * step * 100) / 100), domain };
}

const useAxis = () => {
  const m = useMoney();
  return (...p: Parameters<typeof scale>) => { const s = scale(...p); return { ...s, tickFormatter: m.axis(s.ticks) }; };
};

interface Item { name?: unknown; value?: unknown; color?: string; dataKey?: unknown }
interface TipProps { active?: boolean; payload?: readonly Item[]; label?: unknown }

function TipBox({ title, rows, footer }: { title: string; rows: { name: string; value: string; color?: string; strong?: boolean }[]; footer?: string }) {
  return (
    <div className="min-w-40 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm shadow-pop">
      <p className="mb-1 font-medium">{title}</p>
      {rows.map((r) => <p key={r.name} className={cn("flex items-center gap-2", r.strong && "mt-1 border-t border-line pt-1 font-medium")}>{r.color && <span className="h-0.5 w-3 rounded" style={{ background: r.color }} />}<span className={r.strong ? "" : "text-muted"}>{r.name}</span><span className="num ml-auto pl-4">{r.value}</span></p>)}
      {footer && <p className="mt-1 text-xs text-muted">{footer}</p>}
    </div>
  );
}

export function Legend({ items, className }: { items: { name: string; color: string; dashed?: boolean }[]; className?: string }) {
  return <ul className={cn("flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted", className)}>{items.map((i) => <li key={i.name} className="flex items-center gap-1.5"><span className={cn(i.dashed ? "h-0 w-3.5 border-t-2 border-dashed" : "size-2.5 rounded-[3px]")} style={i.dashed ? { borderColor: i.color } : { background: i.color }} />{i.name}</li>)}</ul>;
}

/** Les mêmes chiffres sous forme de tableau, pour les lecteurs d'écran et la copie. */
export function ChartTable({ caption, head, rows, label = "Voir les chiffres", className, onRow }: { onRow?: (index: number) => void; className?: string; label?: string; caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <details className={cn("px-5 pb-4 text-sm", className)}><summary className="w-fit rounded text-muted hover:text-ink">{label}</summary>
      <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-line"><table className="num w-full"><caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-sunken"><tr>{head.map((h, i) => <th key={h} className={cn("whitespace-nowrap px-3 py-2 font-medium", i ? "text-right" : "text-left")}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, k) => <tr key={r[0]} className="border-t border-line">{r.map((c, i) => <td key={i} className={cn("whitespace-nowrap px-3 py-1.5", i ? "text-right" : "text-left")}>{onRow && !i ? <button type="button" onClick={() => onRow(k)} className="rounded text-primary underline-offset-4 hover:underline">{c}</button> : c}</td>)}</tr>)}</tbody></table></div>
    </details>
  );
}

const Frame = ({ height, label, children }: { height: number; label: string; children: React.ReactElement }) => <div role="img" aria-label={label} style={{ height }} className="w-full min-w-0"><ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height }}>{children}</ResponsiveContainer></div>;

export const STRATA = [
  { key: "cash", name: "Liquidités", color: "var(--stratum-1)" },
  { key: "investments", name: "Placements", color: "var(--stratum-2)" },
  { key: "realEstate", name: "Immobilier", color: "var(--stratum-3)" },
  { key: "others", name: "Autres biens", color: "var(--stratum-4)" },
] as const;

/** Avec des crédits, le net passe au milieu des couches : il lui faut sa ligne. */
export const NET_LINE = "var(--ochre)";
export const debtLegend = [{ name: "Crédits", color: "var(--stratum-debt)" }, { name: "Net", color: NET_LINE }];

export interface StrataPoint { month: string; cash: number; investments: number; realEstate: number; others: number; debts: number; net: number; estimated?: boolean }

/** Le relief du patrimoine : les couches s'empilent, les dettes creusent sous la surface. */
export function Relief({ data, height = 260, name = "Patrimoine net" }: { data: StrataPoint[]; height?: number; name?: string }) {
  const m = useMoney(), axisY = useAxis();
  const rows = data.map((d) => ({ ...d, below: -d.debts }));
  const layers = [...STRATA].reverse().filter((s) => data.some((d) => d[s.key] > 0));
  const debts = data.some((d) => d.debts > 0);
  return (
    <Frame height={height} label={`Évolution : ${name.toLowerCase()}, de ${m.round(data[0]?.net ?? 0)} à ${m.round(data.at(-1)?.net ?? 0)}`}>
      <ComposedChart data={rows} stackOffset="sign" margin={{ top: 12, right: 14, bottom: 0, left: 0 }}>
        <CartesianGrid syncWithTicks vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="month" {...axis} tickFormatter={formatMonthTick} ticks={monthTicks(rows.map((d) => d.month))} interval="equidistantPreserveStart" />
        <YAxis {...axis} width={62} {...axisY(data.flatMap((d) => [Math.max(0, d.cash) + d.investments + d.realEstate + d.others, d.net, -d.debts]))} />
        <Tooltip cursor={cursorLine} content={({ active, label }: TipProps) => {
          const d = data.find((x) => x.month === label);
          if (!active || !d) return null;
          return <TipBox title={formatMonth(d.month)} footer={d.estimated ? "Reconstitué à partir de vos opérations" : undefined} rows={[...STRATA.filter((s) => d[s.key] !== 0).map((s) => ({ name: s.name, value: m.round(d[s.key]), color: s.color })), ...(d.debts ? [{ name: "Crédits", value: m.round(-d.debts), color: "var(--stratum-debt)" }] : []), { name, value: m.round(d.net), strong: true, color: debts ? NET_LINE : undefined }]} />;
        }} />
        {layers.map((s) => <Area key={s.key} dataKey={s.key} name={s.name} stackId="s" type="monotone" stroke="var(--surface)" strokeWidth={2} fill={s.color} fillOpacity={1} isAnimationActive={false} activeDot={false} />)}
        {debts && <Area dataKey="below" name="Crédits" stackId="below" type="monotone" stroke="var(--surface)" strokeWidth={2} fill="var(--stratum-debt)" fillOpacity={1} isAnimationActive={false} activeDot={false} />}
        {debts && <ReferenceLine y={0} stroke="var(--line-strong)" />}
        {debts && <Line dataKey="net" name="Patrimoine net" type="monotone" stroke={NET_LINE} strokeWidth={2.5} dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2, fill: NET_LINE }} isAnimationActive={false} />}
      </ComposedChart>
    </Frame>
  );
}

/** Une seule courbe, cadrée sur ses variations : le patrimoine net, ou les placements. */
export function NetCurve({ data, field = "net", height = 260 }: { data: StrataPoint[]; field?: "net" | "investments"; height?: number }) {
  const m = useMoney(), axisY = useAxis(), id = React.useId();
  const y = axisY(data.map((d) => d[field]), { fit: true }), name = field === "net" ? "Patrimoine net" : "Placements";
  return (
    <Frame height={height} label={`${name}, de ${m.round(data[0]?.[field] ?? 0)} à ${m.round(data.at(-1)?.[field] ?? 0)}`}>
      <AreaChart data={data} margin={{ top: 12, right: 14, bottom: 0, left: 0 }}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--primary)" stopOpacity={0.22} /><stop offset="1" stopColor="var(--primary)" stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid syncWithTicks vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="month" {...axis} tickFormatter={formatMonthTick} ticks={monthTicks(data.map((d) => d.month))} interval="equidistantPreserveStart" />
        <YAxis {...axis} width={62} {...y} />
        <Tooltip cursor={cursorLine} content={({ active, label }: TipProps) => {
          const d = data.find((x) => x.month === label);
          return active && d ? <TipBox title={formatMonth(d.month)} footer={d.estimated ? "Reconstitué à partir de vos opérations" : undefined} rows={field === "net" ? [...STRATA.filter((s) => d[s.key] !== 0).map((s) => ({ name: s.name, value: m.round(d[s.key]) })), ...(d.debts ? [{ name: "Crédits", value: m.round(-d.debts) }] : []), { name, value: m.round(d.net), strong: true, color: "var(--primary)" }] : [{ name, value: m.round(d[field]), color: "var(--primary)" }]} /> : null;
        }} />
        <Area dataKey={field} baseValue={y.domain[0]} type="monotone" stroke="var(--primary)" strokeWidth={2.5} fill={`url(#${id})`} activeDot={{ r: 5, stroke: "var(--surface)", strokeWidth: 2, fill: "var(--primary)" }} isAnimationActive={false} />
      </AreaChart>
    </Frame>
  );
}

export const FLOW = { income: "var(--stratum-2)", expense: "var(--c-orange)" };

export function FlowBars({ data, height = 220 }: { data: { month: string; income: number; expense: number }[]; height?: number }) {
  const m = useMoney(), axisY = useAxis();
  return (
    <Frame height={height} label="Revenus et dépenses par mois">
      <BarChart data={data} barGap={2} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
        <CartesianGrid syncWithTicks vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="month" {...axis} tickFormatter={formatMonthTick} ticks={monthTicks(data.map((d) => d.month), 12)} interval="equidistantPreserveStart" />
        <YAxis {...axis} width={62} {...axisY(data.flatMap((d) => [d.income, d.expense]))} />
        <Tooltip cursor={{ fill: "var(--sunken)", opacity: 0.6 }} content={({ active, label }: TipProps) => {
          const d = data.find((x) => x.month === label);
          return active && d ? <TipBox title={formatMonth(d.month)} rows={[{ name: "Revenus", value: m.full(d.income), color: FLOW.income }, { name: "Dépenses", value: m.full(d.expense), color: FLOW.expense }, { name: "Reste", value: m.full(d.income - d.expense), strong: true }]} /> : null;
        }} />
        <Bar dataKey="income" name="Revenus" fill={FLOW.income} radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} />
        <Bar dataKey="expense" name="Dépenses" fill={FLOW.expense} radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} />
      </BarChart>
    </Frame>
  );
}

/** Dépenses cumulées, face à la période précédente et au budget. */
export function SpendCurve({ current, previous, budget, today, height = 220 }: { current: { date: string; total: number }[]; previous: { total: number }[]; budget?: number; today: string; height?: number }) {
  const m = useMoney(), axisY = useAxis();
  const n = Math.max(current.length, previous.length);
  const data = Array.from({ length: n }, (_, i) => ({ i, date: current[i]?.date ?? null, now: current[i] && current[i].date <= today ? current[i].total : null, before: previous[i]?.total ?? null }));
  const top = Math.max(budget ?? 0, ...current.map((c) => c.total), ...previous.map((c) => c.total));
  return (
    <Frame height={height} label="Dépenses cumulées jour par jour">
      <LineChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid syncWithTicks vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="i" type="number" domain={[0, Math.max(1, n - 1)]} {...axis} tickFormatter={(i: number) => (data[i]?.date ? formatDayShort(data[i].date!) : "")} minTickGap={36} allowDecimals={false} />
        <YAxis {...axis} width={62} {...axisY([top * 1.03])} />
        <Tooltip cursor={cursorLine} content={({ active, label }: TipProps) => {
          const d = data[Number(label)];
          return active && d ? <TipBox title={d.date ? formatDay(d.date) : `Jour ${d.i + 1}`} rows={[...(d.now !== null ? [{ name: "Cette période", value: m.full(d.now), color: "var(--primary)" }] : []), ...(d.before !== null ? [{ name: "Période d’avant", value: m.full(d.before), color: "var(--line-strong)" }] : [])]} /> : null;
        }} />
        {budget ? <ReferenceLine y={budget} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 4" label={{ value: `Budget ${m.round(budget)}`, position: "insideTopLeft", fill: "var(--muted)", fontSize: 12, dy: -16 }} /> : null}
        <Line dataKey="before" stroke="var(--line-strong)" strokeOpacity={0.7} strokeWidth={2} dot={false} activeDot={false} isAnimationActive={false} />
        <Line dataKey="now" stroke="var(--primary)" strokeWidth={2.5} dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} isAnimationActive={false} />
      </LineChart>
    </Frame>
  );
}

export function PriceChart({ data, format, height = 240, reference }: { data: { date: string; close: number }[]; format: (n: number) => string; height?: number; reference?: { value: number; label: string } }) {
  const id = React.useId();
  return (
    <Frame height={height} label={`Cours, de ${format(data[0]?.close ?? 0)} à ${format(data.at(-1)?.close ?? 0)}`}>
      <AreaChart data={data} margin={{ top: 12, right: 0, bottom: 0, left: 0 }}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--primary)" stopOpacity={0.18} /><stop offset="1" stopColor="var(--primary)" stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid syncWithTicks vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="date" {...axis} tickFormatter={formatDayShort} minTickGap={48} />
        <YAxis {...axis} width={72} tickFormatter={format} domain={["auto", "auto"]} tickCount={5} />
        <Tooltip cursor={cursorLine} content={({ active, payload, label }: TipProps) => (active && payload?.length ? <TipBox title={formatDay(String(label))} rows={[{ name: "Cours", value: format(Number(payload[0].value)), color: "var(--primary)" }]} /> : null)} />
        {reference && <ReferenceLine y={reference.value} ifOverflow="extendDomain" stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 4" label={{ value: reference.label, position: "insideBottomLeft", fill: "var(--muted)", fontSize: 12 }} />}
        <Area dataKey="close" type="linear" stroke="var(--primary)" strokeWidth={2} fill={`url(#${id})`} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} isAnimationActive={false} />
      </AreaChart>
    </Frame>
  );
}

/** Projection : ce qui est versé, puis ce que les intérêts ajoutent. */
export function ProjectionChart({ data, labelOf, target, height = 280 }: { data: { year: number; total: number; contributed: number }[]; labelOf: (year: number) => string; target?: number; height?: number }) {
  const m = useMoney(), axisY = useAxis();
  const rows = data.map((d) => ({ ...d, paid: Math.min(d.contributed, d.total), growth: Math.max(0, d.total - d.contributed) }));
  return (
    <Frame height={height} label={`Projection jusqu’à ${m.round(data.at(-1)?.total ?? 0)}`}>
      <ComposedChart data={rows} margin={{ top: 16, right: 0, bottom: 0, left: 0 }}>
        <CartesianGrid syncWithTicks vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="year" {...axis} tickFormatter={labelOf} minTickGap={32} />
        <YAxis {...axis} width={62} {...axisY([...rows.map((r) => r.total), target ?? 0])} />
        <Tooltip cursor={cursorLine} content={({ active, label }: TipProps) => {
          const d = rows.find((r) => r.year === label);
          return active && d ? <TipBox title={labelOf(d.year)} rows={[{ name: "Versé", value: m.round(d.contributed), color: "var(--stratum-3)" }, { name: "Gains", value: m.round(d.total - d.contributed), color: "var(--stratum-1)" }, { name: "Total", value: m.round(d.total), strong: true }]} /> : null;
        }} />
        <Area dataKey="paid" stackId="p" stroke="var(--surface)" strokeWidth={2} fill="var(--stratum-3)" fillOpacity={1} isAnimationActive={false} activeDot={false} />
        <Area dataKey="growth" stackId="p" stroke="var(--surface)" strokeWidth={2} fill="var(--stratum-1)" fillOpacity={1} isAnimationActive={false} activeDot={false} />
        {target ? <ReferenceLine y={target} ifOverflow="extendDomain" stroke="var(--ochre)" strokeWidth={2} strokeDasharray="6 4" /> : null}
      </ComposedChart>
    </Frame>
  );
}

export function MonthBars({ data, height = 180, color = "var(--stratum-2)", name, average, current, onSelect }: { data: { month: string; amount: number }[]; height?: number; color?: string; name: string; average?: number; current?: string | null; onSelect?: (month: string) => void }) {
  const m = useMoney(), axisY = useAxis();
  return (
    <Frame height={height} label={name}>
      <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} className={onSelect && "[&_.recharts-surface]:cursor-pointer"} onClick={onSelect && ((e) => { if (typeof e.activeLabel === "string") onSelect(e.activeLabel); })}>
        <CartesianGrid syncWithTicks vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="month" {...axis} tickFormatter={formatMonthShort} />
        <YAxis {...axis} width={62} {...axisY(data.map((d) => d.amount), { count: 3 })} />
        <Tooltip cursor={{ fill: "var(--sunken)", opacity: 0.6 }} content={({ active, payload, label }: TipProps) => (active && payload?.length ? <TipBox title={formatMonth(String(label))} rows={[{ name, value: m.full(Number(payload[0].value)), color }]} footer={average ? `Moyenne : ${m.round(average)}` : undefined} /> : null)} />
        <Bar dataKey="amount" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} onClick={onSelect && ((_, i) => onSelect(data[i].month))}>{data.map((d) => <Cell key={d.month} fill={color} fillOpacity={!current || d.month === current ? 1 : 0.4} />)}</Bar>
        {average ? <ReferenceLine y={average} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 4" /> : null}
      </BarChart>
    </Frame>
  );
}

/** Projection centrale, entourée de la zone entre le scénario prudent et le favorable. */
export function OutlookChart({ data, names, height = 300 }: { data: { year: number; low: number; mid: number; high: number }[]; names: { low: string; mid: string; high: string }; height?: number }) {
  const m = useMoney(), axisY = useAxis(), rows = data.map((d) => ({ ...d, band: [d.low, d.high] }));
  return (
    <Frame height={height} label={`Projection de ${m.round(data[0]?.mid ?? 0)} à ${m.round(data.at(-1)?.mid ?? 0)}`}>
      <ComposedChart data={rows} margin={{ top: 16, right: 14, bottom: 0, left: 0 }}>
        <CartesianGrid syncWithTicks vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="year" {...axis} minTickGap={32} />
        <YAxis {...axis} width={62} {...axisY(rows.flatMap((r) => [r.low, r.high]))} />
        <Tooltip cursor={cursorLine} content={({ active, label }: TipProps) => { const d = rows.find((r) => r.year === label); return active && d ? <TipBox title={String(d.year)} rows={[{ name: names.high, value: m.round(d.high) }, { name: names.mid, value: m.round(d.mid), color: "var(--primary)" }, { name: names.low, value: m.round(d.low) }]} /> : null; }} />
        <Area dataKey="band" stroke="none" fill="var(--primary)" fillOpacity={0.16} isAnimationActive={false} activeDot={false} />
        <Line dataKey="mid" stroke="var(--primary)" strokeWidth={2.5} dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} isAnimationActive={false} />
      </ComposedChart>
    </Frame>
  );
}

/** Deux performances cumulées, parties de zéro le même mois. Des pourcentages : rien à masquer. */
export function CompareChart({ data, names, height = 220 }: { data: { month: string; own: number; index: number }[]; names: [string, string]; height?: number }) {
  const percent = (n: number) => formatPercent(n, { sign: true, digits: 0 }), { ticks, domain } = scale(data.flatMap((d) => [d.own * 100, d.index * 100]));
  return (
    <Frame height={height} label={`${names[0]} : ${percent(data.at(-1)?.own ?? 0)}, ${names[1]} : ${percent(data.at(-1)?.index ?? 0)}`}>
      <LineChart data={data} margin={{ top: 12, right: 14, bottom: 0, left: 0 }}>
        <CartesianGrid syncWithTicks vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="month" {...axis} tickFormatter={formatMonthTick} ticks={monthTicks(data.map((d) => d.month))} interval="equidistantPreserveStart" />
        <YAxis {...axis} width={62} ticks={ticks.map((x) => x / 100)} domain={domain.map((x) => x / 100)} tickFormatter={percent} />
        <Tooltip cursor={cursorLine} content={({ active, label }: TipProps) => { const d = data.find((x) => x.month === label); return active && d ? <TipBox title={formatMonth(d.month)} rows={[{ name: names[0], value: formatPercent(d.own, { sign: true }), color: "var(--primary)" }, { name: names[1], value: formatPercent(d.index, { sign: true }), color: "var(--ochre)" }]} /> : null; }} />
        <ReferenceLine y={0} stroke="var(--line-strong)" />
        <Line dataKey="index" stroke="var(--ochre)" strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} isAnimationActive={false} />
        <Line dataKey="own" stroke="var(--primary)" strokeWidth={2.5} dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} isAnimationActive={false} />
      </LineChart>
    </Frame>
  );
}

/** Petite courbe sans axes, dessinée à la main : légère même à trente par page. */
export function Sparkline({ points, up, className }: { points: number[]; up: boolean; className?: string }) {
  if (points.length < 2) return <span className={cn("block h-8 w-24", className)} />;
  const min = Math.min(...points), max = Math.max(...points), span = max - min || 1;
  const d = points.map((p, i) => `${i ? "L" : "M"}${((i / (points.length - 1)) * 96).toFixed(1)} ${(29 - ((p - min) / span) * 26).toFixed(1)}`).join("");
  return <svg aria-hidden viewBox="0 0 96 32" className={cn("h-8 w-24", className)}><path d={d} fill="none" stroke={up ? "var(--good)" : "var(--bad-fill)"} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}
