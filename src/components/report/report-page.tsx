"use client";

import { ArrowDownRight, ArrowUpRight, CalendarRange, ChevronLeft, ChevronRight, CircleCheck, ClipboardCopy, FileUp, SlidersHorizontal, Tag } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as React from "react";
import { useCategories } from "@/components/category-picker";
import { ChartTable, FLOW, FlowBars, Legend, SpendCurve } from "@/components/charts";
import { CopyDialog } from "@/components/copy-dialog";
import { IconTile } from "@/components/icon";
import { Page } from "@/components/layout/page";
import { MonthNav } from "@/components/month-nav";
import { Money, useMoney } from "@/components/privacy";
import { Badge, Card, CardHeader, Empty, ErrorState, Meter, Notice, Skeleton } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/fields";
import { replaceUrl, useApi } from "@/lib/client";
import { addMonths, currentMonth, formatDay, formatDayShort, formatMonth, formatPeriod, isValidDay, monthEnd, monthOf, monthStart, today } from "@/lib/dates";
import { formatPercent, formatShare } from "@/lib/money";
import { expensesSummary } from "@/lib/summary";
import { plural } from "@/lib/text";
import type { BudgetDto, ReportDto } from "@/lib/server/queries";
import type { AccountDto } from "@/lib/server/wealth";
import { cn } from "@/lib/utils";
import { ChecksCards } from "./checks";
import { CategoryMonths } from "./category-months";

type Preset = "month" | "3m" | "6m" | "year" | "12m" | "custom";
const PRESETS: { value: Preset; label: string }[] = [{ value: "month", label: "Un mois" }, { value: "3m", label: "3 derniers mois" }, { value: "6m", label: "6 derniers mois" }, { value: "year", label: "Une année" }, { value: "12m", label: "12 derniers mois" }, { value: "custom", label: "Autre période" }];

export function ReportPage() {
  const params = useSearchParams();
  const now = currentMonth();
  const day = (k: string, or: string) => { const v = params.get(k); return v && isValidDay(v) ? v : or; };
  const from = day("du", monthStart(now)), to = day("au", monthEnd(now));
  const account = params.get("compte") ?? "", imported = params.get("import") === "1";
  const wholeYear = from.slice(5) === "01-01" && to === `${from.slice(0, 4)}-12-31` ? Number(from.slice(0, 4)) : null;
  const wholeMonth = from === monthStart(monthOf(from)) && to === monthEnd(monthOf(from)) ? monthOf(from) : null;
  const range = (p: Preset): [string, string] | null => p === "month" ? [monthStart(now), monthEnd(now)] : p === "3m" ? [monthStart(addMonths(now, -2)), monthEnd(now)] : p === "6m" ? [monthStart(addMonths(now, -5)), monthEnd(now)] : p === "12m" ? [monthStart(addMonths(now, -11)), monthEnd(now)] : p === "year" ? [`${now.slice(0, 4)}-01-01`, `${now.slice(0, 4)}-12-31`] : null;
  const [custom, setCustom] = React.useState(false);
  const preset: Preset = custom ? "custom" : wholeMonth ? "month" : wholeYear ? "year" : PRESETS.find((p) => { const r = range(p.value); return r && r[0] === from && r[1] === to; })?.value ?? "custom";
  const go = (du: string, au: string, compte = account) => replaceUrl(`/bilan?${new URLSearchParams({ du, au, ...(compte && { compte }) })}`);

  const { data, error, mutate } = useApi<ReportDto>(from <= to ? `/api/report?from=${from}&to=${to}${account ? `&account=${account}` : ""}` : null);
  const { data: budget } = useApi<BudgetDto>(wholeMonth ? `/api/budget?month=${wholeMonth}` : null);
  const { data: accounts } = useApi<AccountDto[]>("/api/accounts");
  const [copying, setCopying] = React.useState(false);

  return (
    <Page title="Bilan" intro={formatPeriod(from, to)} actions={<>
      <Select label="Période" className="w-auto min-w-44 max-sm:min-w-0 max-sm:grow max-sm:basis-[calc(50%-0.25rem)]" value={preset} onChange={(p) => { const r = range(p); setCustom(p === "custom"); if (r) go(...r); }} options={PRESETS} />
      {(accounts?.length ?? 0) > 1 && <Select label="Compte" className="w-auto min-w-40 max-sm:min-w-0 max-sm:grow max-sm:basis-[calc(50%-0.25rem)]" value={account || "all"} onChange={(v) => go(from, to, v === "all" ? "" : v)} options={[{ value: "all", label: "Tous les comptes" }, ...accounts!.map((a) => ({ value: a.id, label: a.name }))]} />}
      {preset === "month" && wholeMonth && <MonthNav className="max-sm:flex-1" value={wholeMonth} onChange={(m) => go(monthStart(m), monthEnd(m))} />}
      {preset === "year" && wholeYear && <div className="inline-flex items-center justify-between rounded-lg border border-line bg-surface max-sm:flex-1">
        <Button variant="ghost" size="icon" aria-label="Année précédente" onClick={() => go(`${wholeYear - 1}-01-01`, `${wholeYear - 1}-12-31`)}><ChevronLeft /></Button><span className="num px-2 font-medium" aria-live="polite">{wholeYear}</span>
        <Button variant="ghost" size="icon" aria-label="Année suivante" disabled={wholeYear >= Number(now.slice(0, 4))} onClick={() => go(`${wholeYear + 1}-01-01`, `${wholeYear + 1}-12-31`)}><ChevronRight /></Button></div>}
      {!!data?.expenses.length && <Button variant="secondary" className="max-sm:flex-1" aria-label="Copier pour Claude" onClick={() => setCopying(true)}><ClipboardCopy />Copier<span className="-ml-1 hidden sm:inline">pour Claude</span></Button>}
    </>}>
      {copying && data && <CopyDialog build={(amounts) => expensesSummary(data, { amounts })} note="Relisez-le : le libellé d’un virement peut contenir le nom de quelqu’un." onOpenChange={setCopying} />}
      {preset === "custom" && <CustomPeriod from={from} to={to} onChange={go} />}
      {imported && data && <Notice tone="good" icon={CircleCheck}><div className="flex flex-wrap items-center justify-between gap-2"><span>Relevé importé. Voici où est passé votre argent.</span><Button asChild size="sm" variant="secondary"><Link href="/budget"><SlidersHorizontal />Fixer mes budgets</Link></Button></div></Notice>}
      {from > to ? <Card><Empty icon={CalendarRange} title="La date de début est après la date de fin">Corrigez l’une des deux dates pour voir le bilan.</Empty></Card> : error && !data ? <Card><ErrorState error={error} retry={() => mutate()} /></Card> : !data ? <><Skeleton className="h-36 rounded-2xl" /><Skeleton className="h-96 rounded-2xl" /></>
        : !data.count ? <Card><Empty icon={FileUp} title="Aucune opération sur cette période" action={<Button asChild><Link href="/import">Importer un relevé</Link></Button>}>Choisissez une autre période, ou importez le relevé correspondant.</Empty></Card>
        : <Content r={data} budget={!account && budget && budget.available > 0 ? budget.available : undefined} account={account} />}
    </Page>
  );
}

/** Les dates ne partent qu'une fois la saisie finie : au clavier, chaque chiffre donne une date provisoire. */
function CustomPeriod({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  const [draft, setDraft] = React.useState({ from, to });
  const [seen, setSeen] = React.useState(`${from}|${to}`);
  if (seen !== `${from}|${to}`) { setSeen(`${from}|${to}`); setDraft({ from, to }); }
  const valid = isValidDay(draft.from) && isValidDay(draft.to);
  const wrong = valid && draft.from > draft.to;
  const commit = () => { if (valid && !wrong && (draft.from !== from || draft.to !== to)) onChange(draft.from, draft.to); };
  const field = (k: "from" | "to") => <Input type="date" value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} onBlur={commit} />;
  return (
    <form className="flex flex-wrap items-start gap-3" onSubmit={(e) => { e.preventDefault(); commit(); }}>
      <Field label="Du" className="w-44">{field("from")}</Field>
      <Field label="Au" className="w-44" error={wrong ? "Choisissez une date après le début." : null}>{field("to")}</Field>
      <Button type="submit" variant="secondary" className="mt-[1.625rem]" disabled={!valid || wrong}>Afficher</Button>
    </form>
  );
}

function Delta({ now, before, upIsBad }: { now: number; before: number; upIsBad?: boolean }) {
  const m = useMoney();
  if (!before || Math.abs(now - before) < 0.5) return null;
  const up = now > before;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return <span className={cn("inline-flex items-center gap-0.5 whitespace-nowrap text-sm font-medium", up === !!upIsBad ? "text-bad" : "text-good")}><Icon className="size-3.5" />{m.round(Math.abs(now - before))} de {up ? "plus" : "moins"}</span>;
}

function Content({ r, budget, account }: { r: ReportDto; budget?: number; account: string }) {
  const { find } = useCategories();
  const m = useMoney();
  const [all, setAll] = React.useState(false);
  const t = r.totals, p = r.previous;
  const link = (c: string, type: string) => `/transactions?${new URLSearchParams({ categorie: c, type, du: r.from, au: r.to, ...(account && { compte: account }) })}`;
  const max = Math.max(1, r.expenses[0]?.total ?? 0);
  const shown = all ? r.expenses : r.expenses.slice(0, 10);
  const top = r.expenses.find((c) => c.total > 0);
  return (
    <>
      <Card className="p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div><p className="text-muted">Vous avez dépensé</p><p className="display text-5xl font-semibold sm:text-6xl">{m.round(t.expense)}</p>
            <p className="mt-1 text-muted">{p.hasData ? <>{!p.expense && t.expense ? "Rien dépensé " : Math.abs(t.expense - p.expense) >= 0.5 ? <><Delta now={t.expense} before={p.expense} upIsBad /> {p.partial ? "qu’" : "que "}</> : p.partial ? "Autant qu’" : "Autant que "}{p.partial ? "à la même date de la période d’avant" : "sur la période d’avant"} ({formatPeriod(p.from, p.to).toLowerCase()})</> : top ? <>Premier poste : {top.name}, {formatPercent(top.share, { digits: 0 })} du total</> : null}</p></div>
          <dl className="grid grid-cols-2 gap-x-10 gap-y-4 sm:flex">
            <div><dt className="text-sm text-muted">Revenus</dt><dd className="text-xl font-semibold"><Money value={t.income} round /></dd></div>
            <div><dt className="text-sm text-muted">{t.net >= 0 ? "Reste" : "Manque"}</dt><dd className={cn("text-xl font-semibold", t.net < 0 && "text-bad")}><Money value={Math.abs(t.net)} round /></dd></div>
            {t.saved > 0 && <div><dt className="text-sm text-muted">Mis de côté</dt><dd className="text-xl font-semibold"><Money value={t.saved} round /></dd></div>}
            {t.savingsRate !== null && t.savingsRate > 0 && <div><dt className="text-sm text-muted">Revenu non dépensé</dt><dd className="text-xl font-semibold">{formatPercent(t.savingsRate, { digits: 0 })}</dd></div>}
          </dl>
        </div>
      </Card>
      {r.uncategorized > 0 && <Notice tone="warn" icon={Tag}><div className="flex flex-wrap items-center justify-between gap-2"><span>{plural(r.uncategorized, "opération n’est pas classée", "opérations ne sont pas classées")} : classez-les pour un bilan plus juste.</span><Button asChild size="sm" variant="secondary"><Link href={`/transactions?${new URLSearchParams({ categorie: "Autre", du: r.from, au: r.to, ...(account && { compte: account }) })}`}>Classer</Link></Button></div></Notice>}
      <ChecksCards checks={r.checks} pastMonths={r.pastMonths} />
      <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
        <Card><CardHeader title="Dépenses par catégorie" hint="Cliquez pour voir le détail." />
          <ul className="px-2 py-3">{shown.map((c) => { const k = find(c.name, "expense"); return (
            <li key={c.name}><Link href={link(c.name, "expense")} className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-sunken/60"><IconTile icon={k?.icon ?? "tag"} color={k?.color ?? "gray"} />
              <span className="min-w-0 flex-1"><span className="flex items-baseline justify-between gap-3"><span className="truncate font-medium">{c.name}</span><Money value={c.total} className="font-semibold" /></span>
                <Meter className="my-1.5 h-2" label={`${c.name}, ${formatPercent(c.share, { digits: 0 })} des dépenses`} value={c.total} max={max} color={`var(--c-${k?.color ?? "gray"})`} />
                <span className="flex justify-between gap-3 text-sm text-muted"><span>{c.total <= 0 ? "Remboursé" : formatShare(c.share)}, {plural(c.count, "opération")}</span>{p.hasData && (c.previous ? <Delta now={c.total} before={c.previous} upIsBad /> : !p.partial && <Badge>Nouveau</Badge>)}</span></span></Link></li>); })}</ul>
          {r.expenses.length > 10 && <div className="px-5 pb-4"><Button variant="ghost" size="sm" onClick={() => setAll(!all)}>{all ? "Voir moins" : `Voir les ${r.expenses.length} catégories`}</Button></div>}
          {!r.expenses.length && <p className="px-5 pb-6 text-muted">Aucune dépense sur cette période.</p>}
        </Card>
        <div className="space-y-5">
          {r.incomes.length > 0 && <Card className="pb-3"><CardHeader title="Revenus" /><ul className="px-2 pt-2">{r.incomes.map((c) => { const k = find(c.name, "income"); return <li key={c.name}><Link href={link(c.name, "income")} className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-sunken/60"><IconTile size="sm" icon={k?.icon ?? "tag"} color={k?.color ?? "gray"} /><span className="flex-1 truncate">{c.name}</span><Money value={c.total} className="font-semibold" /></Link></li>; })}</ul></Card>}
          <Card className="pb-3"><CardHeader title="Où l’argent est parti" hint="Les commerçants les plus coûteux." /><ul className="px-2 pt-2">{r.merchants.slice(0, 8).map((x) => <li key={x.key}><Link href={`/transactions?${new URLSearchParams({ q: x.key, type: "expense", du: r.from, au: r.to, ...(account && { compte: account }) })}`} className="flex items-baseline gap-3 rounded-xl px-3 py-1.5 hover:bg-sunken/60"><span className="min-w-0 flex-1 truncate">{x.name}</span>{x.count > 1 && <span className="num text-sm text-muted">{x.count} fois</span>}<Money value={x.total} className="font-semibold" /></Link></li>)}</ul></Card>
        </div>
      </div>
      {r.table && <CategoryMonths table={r.table} from={r.from} to={r.to} account={account} />}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {r.months.length > 1
          ? <Card><CardHeader title="Mois par mois"><Legend items={[{ name: "Revenus", color: FLOW.income }, { name: "Dépenses", color: FLOW.expense }]} /></CardHeader><div className="px-3 pb-3 pt-3 sm:px-5"><FlowBars data={r.months} /></div><ChartTable caption="Revenus et dépenses par mois" head={["Mois", "Revenus", "Dépenses"]} rows={r.months.map((x) => [formatMonth(x.month), m.full(x.income), m.full(x.expense)])} /></Card>
          : <Card className="pb-4"><CardHeader title="Le rythme des dépenses"><Legend items={[{ name: "Cette période", color: "var(--primary)" }, ...(p.hasData ? [{ name: "Période d’avant", color: "var(--line-strong)" }] : [])]} /></CardHeader><div className="px-3 pt-3 sm:px-5"><SpendCurve current={r.curve} previous={r.previousCurve} budget={budget} today={today()} /></div></Card>}
        <Card className="pb-3"><CardHeader title="Les plus grosses dépenses" /><ul className="px-2 pt-2">{r.biggest.map((x) => <li key={x.id} className="flex items-baseline gap-3 px-3 py-1.5"><span className="num w-16 shrink-0 text-sm text-muted" title={formatDay(x.date)}>{formatDayShort(x.date)}</span><span className="min-w-0 flex-1 truncate">{x.description}</span>{x.times > 1 && <span className="shrink-0 text-sm text-muted">{x.times} fois</span>}<Money value={x.amount} className="font-semibold" /></li>)}</ul></Card>
      </div>
    </>
  );
}
