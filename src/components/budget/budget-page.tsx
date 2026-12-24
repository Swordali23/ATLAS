"use client";

import { CalendarDays, CircleAlert, Ellipsis, List, Pencil, Plus, Repeat, SlidersHorizontal, Sparkles } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { FlowBars, FLOW, Legend } from "@/components/charts";
import { IconTile } from "@/components/icon";
import { Page } from "@/components/layout/page";
import { MonthNav } from "@/components/month-nav";
import { Money, useMoney } from "@/components/privacy";
import { Badge, Card, CardHeader, Empty, ErrorState, Meter, Segmented, Skeleton, Tip } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { AmountInput, Field, fromNumber, toNumber } from "@/components/ui/fields";
import { Menu, MenuItem, Popover } from "@/components/ui/menu";
import { errorMessage, save, replaceUrl, useApi } from "@/lib/client";
import { currentMonth, isValidMonth, formatMonth, formatMonthName, monthEnd, monthStart } from "@/lib/dates";
import { plural } from "@/lib/text";
import type { BudgetDto } from "@/lib/server/queries";
import { cn } from "@/lib/utils";
import { AllocateDialog } from "./allocate-dialog";
import { CategoryDialog } from "./category-dialog";

type Item = BudgetDto["items"][number];

export function BudgetPage() {
  const params = useSearchParams();
  const asked = params.get("mois"), month = asked && isValidMonth(asked) ? asked : currentMonth();
  const setMonth = (m: string) => replaceUrl(m === currentMonth() ? "/budget" : `/budget?mois=${m}`);
  const { data, error, mutate } = useApi<BudgetDto>(`/api/budget?month=${month}`);
  const [allocate, setAllocate] = React.useState(false);
  const [category, setCategory] = React.useState<{ open: boolean; item: Item | null }>({ open: false, item: null });
  const edit = (item: Item) => setCategory({ open: true, item });

  const withBudget = data?.items.filter((c) => (c.budget > 0 || c.carry !== 0) && !c.isNeutral) ?? [];
  const without = data?.items.filter((c) => c.budget === 0 && c.carry === 0 && !c.isNeutral) ?? [];
  const aside = data?.items.filter((c) => c.isNeutral && (c.budget > 0 || (c.slug === "Épargne" && (data.allocated > 0 || data.expense > 0 || data.hasHistory)))) ?? [];
  const used = without.filter((c) => c.spent !== 0).sort((a, b) => b.spent - a.spent);
  const idle = without.filter((c) => c.spent === 0);

  return (
    <Page title="Budget" actions={<><MonthNav value={month} onChange={setMonth} className="max-sm:w-full" />{data && data.allocated > 0 && <Button variant="secondary" className="max-sm:flex-1" onClick={() => setAllocate(true)}><SlidersHorizontal />Répartir</Button>}<Button variant="secondary" className="max-sm:flex-1" onClick={() => setCategory({ open: true, item: null })}><Plus />Catégorie</Button></>}>
      {error && !data ? <Card><ErrorState error={error} retry={() => mutate()} /></Card> : !data ? <Loading /> : (
        <>
          {withBudget.length > 0 ? <Summary budget={data} /> : (
            <Card><Empty icon={SlidersHorizontal} title="Donnez une limite à chaque catégorie" action={<><Button onClick={() => setAllocate(true)}>{data.hasHistory ? <Sparkles /> : <SlidersHorizontal />}{data.hasHistory ? "Proposer un budget" : "Répartir mon budget"}</Button>{!data.hasHistory && data.expense === 0 && <Button asChild variant="secondary"><Link href="/import">Importer un relevé d’abord</Link></Button>}</>}>
              {data.hasHistory ? "Atlas a déjà vu vos dépenses des mois passés : il peut partir de vos moyennes, vous ajustez ensuite." : "Nourriture, voyages, loisirs… Vous décidez combien, Atlas vous dit combien il reste."}
            </Empty></Card>
          )}
          {withBudget.length > 0 && <Card><CardHeader title="Mes enveloppes" hint="Cliquez sur un montant pour le changer." /><ul className="px-2 py-3">{withBudget.map((c) => <Envelope key={c.id} c={c} budget={data} onEdit={edit} />)}</ul></Card>}
          {used.length > 0 && <Card><CardHeader title="Dépenses sans budget" hint="Fixez une limite pour les suivre avec le reste." /><ul className="px-2 py-3">{used.map((c) => <Envelope key={c.id} c={c} budget={data} onEdit={edit} />)}</ul></Card>}
          {aside.length > 0 && <Card><CardHeader title="Argent mis de côté" hint="Compté à part : épargner n’est pas dépenser." /><ul className="px-2 py-3">{aside.map((c) => <Envelope key={c.id} c={c} budget={data} onEdit={edit} saving />)}</ul></Card>}
          {data.series.filter((s) => s.income || s.expense).length > 1 && <Card className="pb-4"><CardHeader title="Les derniers mois"><Legend items={[{ name: "Revenus", color: FLOW.income }, { name: "Dépenses", color: FLOW.expense }]} /></CardHeader><div className="px-3 pt-3 sm:px-5"><FlowBars data={data.series} /></div></Card>}
          {idle.length > 0 && <details className="group rounded-2xl border border-line bg-surface"><summary className="px-5 py-4 font-medium">{plural(idle.length, "catégorie non utilisée", "catégories non utilisées")} ce mois-ci</summary><ul className="px-2 pb-3">{idle.map((c) => <Envelope key={c.id} c={c} budget={data} onEdit={edit} />)}</ul></details>}
          <AllocateDialog open={allocate} onOpenChange={setAllocate} budget={data} />
        </>
      )}
      <CategoryDialog open={category.open} category={category.item} month={month} onOpenChange={(open) => setCategory((s) => ({ ...s, open }))} />
    </Page>
  );
}

function Loading() { return <><Skeleton className="h-52 rounded-2xl" /><Skeleton className="h-96 rounded-2xl" /></>; }

function Summary({ budget: b }: { budget: BudgetDto }) {
  const m = useMoney();
  const over = b.left < 0;
  const current = b.days > 0 && b.progress > 0;
  const income = Math.max(b.income, b.averageIncome);
  // En avance si la part dépensée dépasse nettement la part du mois écoulée.
  const pace = b.available > 0 ? b.spent / b.available - b.progress : 0;
  const facts = [
    { label: "Prévu", value: b.available }, { label: "Dépensé", value: b.spent },
    ...(b.unbudgeted !== 0 ? [{ label: "Hors budget", value: b.unbudgeted }] : []),
    ...(income > 0 ? [{ label: income - b.allocated >= 0 ? "Revenu non réparti" : "Réparti en trop", value: Math.abs(income - b.allocated) }] : []),
  ];
  return (
    <Card className="p-5 sm:p-7">
      <p className="text-muted">{over ? "Budget dépassé de" : current ? `Il vous reste en ${formatMonthName(b.month)}` : b.days > 0 ? "Disponible" : `Il restait fin ${formatMonthName(b.month)}`}</p>
      <p className={cn("display text-5xl font-semibold sm:text-6xl", over && "text-bad")}>{m.round(Math.abs(b.left))}</p>
      {current && <p className="mt-2 flex flex-wrap items-center gap-x-2 text-muted"><CalendarDays className="size-4" />{over
        ? <>Encore {plural(b.days, "jour")} avant la fin du mois.</>
        : <span><strong className="font-semibold text-ink">{m.round(b.perDay)} par jour</strong> pendant {plural(b.days, "jour")}{b.upcoming > 0 && <>, une fois payés les {m.round(b.upcoming)} déjà prévus</>}.</span>}
        {!over && pace > 0.1 && <Badge tone="warn"><CircleAlert />Rythme rapide</Badge>}</p>}
      <Meter className="mt-5 h-3" label="Part du budget dépensée" value={b.spent} max={b.available} tone={b.state} mark={current ? b.progress : undefined} />
      {current && <p className="mt-1.5 text-xs text-muted">Le trait marque où en est le mois.</p>}
      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-5 sm:flex sm:gap-10">{facts.map((f) => <div key={f.label}><dt className="text-sm text-muted">{f.label}</dt><dd className="text-lg font-semibold"><Money value={f.value} round /></dd></div>)}</dl>
    </Card>
  );
}

function Envelope({ c, budget, onEdit, saving }: { c: Item; budget: BudgetDto; onEdit: (c: Item) => void; saving?: boolean }) {
  const m = useMoney();
  const has = c.budget > 0 || c.carry !== 0;
  const href = `/transactions?categorie=${encodeURIComponent(c.name)}&type=expense&du=${monthStart(budget.month)}&au=${monthEnd(budget.month)}`;
  const tone = saving ? "ok" : c.state === "none" ? "none" : c.state;
  return (
    <li className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-sunken/60">
      <button type="button" onClick={() => onEdit(c)} aria-label={`Modifier la catégorie ${c.name}`}><IconTile icon={c.icon} color={c.color} /></button>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <Link href={href} className="flex min-w-0 items-center gap-1.5 font-medium underline-offset-4 hover:underline"><span className="truncate">{c.name}</span>{c.rollover && <Tip text={c.carry ? `Reporté des mois passés : ${m.full(c.carry)}` : "Le reste passe au mois suivant"}><Repeat className="size-3.5 shrink-0 text-muted" /></Tip>}</Link>
          <p className="num shrink-0 text-right">
            {has ? (saving ? <span className="font-semibold">{m.round(c.spent)}<span className="font-normal text-muted"> mis de côté</span></span> : <span className={cn("font-semibold", c.left < 0 && "text-bad")}>{c.left < 0 ? `${m.round(-c.left)} de trop` : <>{m.round(c.left)} <span className="font-normal text-muted">restants</span></>}</span>) : <span className="font-semibold">{m.full(c.spent)}</span>}
          </p>
        </div>
        {has && <Meter className="mt-1.5" label={`${c.name} : part dépensée`} value={c.spent} max={c.available} tone={tone} />}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted">
          {has && <span className="num">{m.round(c.spent)} sur</span>}
          <span className={has ? "-ml-2" : ""}><BudgetEditor c={c} month={budget.month} /></span>
          {c.carry !== 0 && <span className="num">{m.round(c.budget)} {c.carry > 0 ? `+ ${m.round(c.carry)} reportés` : `− ${m.round(-c.carry)} dépassés avant`}</span>}
          {c.upcoming > 0 && <span>{m.round(c.upcoming)} encore prévus</span>}
        </div>
      </div>
      <Menu trigger={<Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${c.name}`}><Ellipsis /></Button>}>
        <MenuItem asChild><Link href={href}><List />Voir les opérations</Link></MenuItem><MenuItem onSelect={() => onEdit(c)}><Pencil />Modifier la catégorie</MenuItem>
      </Menu>
    </li>
  );
}

function BudgetEditor({ c, month }: { c: Item; month: string }) {
  const m = useMoney();
  const [open, setOpen] = React.useState(false);
  const [value, setValue] = React.useState("");
  const [scope, setScope] = React.useState<"from" | "only">("from");
  const [pending, setPending] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = value.trim() === "" ? 0 : toNumber(value);
    if (amount === null || amount < 0) { toast.error("Indiquez un montant positif."); return; }
    setPending(true);
    try { const saved = await save<BudgetDto>("PUT", "/api/budget", { month, scope, items: [{ categoryId: c.id, amount }] });
      setOpen(false);
      const next = scope === "from" ? saved.items.find((x) => x.id === c.id)?.next : null, when = scope === "only" ? `en ${formatMonth(month).toLowerCase()}` : "par mois";
      toast.success(amount ? `${c.name} : ${m.round(amount)} ${when}` : scope === "only" ? `Pas de limite pour ${c.name} ${when}` : `Plus de limite pour ${c.name}`, next ? { description: `${formatMonth(next.month)} garde le montant déjà fixé : ${m.round(next.amount)}.` } : undefined);
    }
    catch (err) { toast.error(errorMessage(err)); } finally { setPending(false); }
  };
  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (v) { setValue(fromNumber(c.budget || c.suggestion || null)); setScope("from"); } }} className="w-72 p-4" trigger={
      c.budget > 0 || c.carry !== 0
        ? <button type="button" className="num rounded px-1 font-medium text-ink underline decoration-line-strong decoration-dotted underline-offset-4 hover:bg-primary-soft">{m.round(c.available)}</button>
        : <Button variant="link" size="inline" className="text-sm">Fixer un budget</Button>}>
      <form onSubmit={submit} className="space-y-3">
        <Field label={`Budget ${c.name}`} hint={[c.carry > 0 ? `Plus ${m.round(c.carry)} reportés des mois passés, soit ${m.round(c.available)} disponibles.` : c.carry < 0 ? `Moins ${m.round(-c.carry)} dépassés les mois passés, soit ${m.round(c.available)} disponibles.` : "", c.average > 0 ? `Vous y dépensez ${m.round(c.average)} par mois en moyenne.` : ""].filter(Boolean).join(" ") || undefined}><AmountInput autoFocus value={value} onValue={setValue} onFocus={(e) => e.target.select()} placeholder="0" /></Field>
        <Segmented size="sm" className="w-full" label="Portée" value={scope} onChange={setScope} options={[{ value: "from", label: "Chaque mois" }, { value: "only", label: "Ce mois seulement" }]} />
        <Button type="submit" className="w-full" pending={pending}>Enregistrer</Button>
      </form>
    </Popover>
  );
}
