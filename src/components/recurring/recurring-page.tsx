"use client";

import { ArrowUpRight, Check, Ellipsis, Pause, Pencil, Play, Plus, Repeat, Sparkles, Trash2, X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { CategoryPicker, useCategories } from "@/components/category-picker";
import { IconTile } from "@/components/icon";
import { Page } from "@/components/layout/page";
import { Money, useMoney } from "@/components/privacy";
import { Badge, Card, CardHeader, Empty, ErrorState, Segmented, Skeleton, SwitchRow } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { FormDialog, useConfirm } from "@/components/ui/dialog";
import { AmountInput, Field, fromNumber, Input, Select, toNumber } from "@/components/ui/fields";
import { Menu, MenuItem } from "@/components/ui/menu";
import { categorize, slugNames } from "@/lib/categorize";
import { errorMessage, save, useApi } from "@/lib/client";
import { daysBetween, formatDay, formatDayShort, today } from "@/lib/dates";
import { sum } from "@/lib/money";
import { dueDates, FREQUENCIES, monthlyCost, type Detected, type Frequency } from "@/lib/recurring";
import { plural } from "@/lib/text";
import type { AccountDto } from "@/lib/server/wealth";
import { cn } from "@/lib/utils";
import { applyDue } from "./apply";
import { RecurringCalendar, YearAhead } from "./calendar";
import { ForecastList, useForecasts } from "./forecast";

export interface RecurringItem { id: string; accountId: string; type: "income" | "expense"; amount: number; euros: number; description: string; category: string | null; frequency: Frequency; startDate: string; nextDue: string; lastSeen: string | null; isActive: boolean; autoApply: boolean; account: { name: string; currency: string } }
export interface RecurringData { items: RecurringItem[]; detected: Detected[] }
type Draft = Partial<Omit<RecurringItem, "id" | "account" | "lastSeen" | "euros">>;

export const dueLabel = (day: string) => { const d = daysBetween(today(), day); return d < 0 ? `En retard, prévu le ${formatDayShort(day)}` : d === 0 ? "Aujourd’hui" : d === 1 ? "Demain" : d < 14 ? `Dans ${d} jours` : `Le ${formatDayShort(day)}`; };

export function RecurringPage() {
  const { data, error, mutate } = useApi<RecurringData>("/api/recurring");
  const forecasts = useForecasts();
  const [dialog, setDialog] = React.useState<{ open: boolean; item: RecurringItem | null; draft: Draft | null }>({ open: false, item: null, draft: null });
  const m = useMoney();
  const active = data?.items.filter((i) => i.isActive) ?? [];
  const cost = (type: string) => sum(active.filter((i) => i.type === type).map((i) => monthlyCost(i.euros, i.frequency)));
  const out = cost("expense"), incoming = cost("income");
  const confirm = useConfirm();
  const [busy, setBusy] = React.useState<string | null>(null);
  const act = async (fn: () => Promise<unknown>, ok: string, id = "") => { if (busy !== null) return; setBusy(id); try { await fn(); toast.success(ok); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); } };
  const accept = (d: Detected) => act(() => save("POST", "/api/recurring", { accountId: d.accountId, type: d.type, amount: d.amount, description: d.description, category: d.category, frequency: d.frequency, startDate: d.nextDate, autoApply: false }), `${d.description} est suivi`, d.key);

  return (
    <Page title="Abonnements et échéances" intro="Tout ce qui revient régulièrement : loyer, factures, salaire." actions={<Button onClick={() => setDialog({ open: true, item: null, draft: null })}><Plus />Ajouter</Button>}>
      {error && !data ? <Card><ErrorState error={error} retry={() => mutate()} /></Card> : !data || !forecasts ? <Skeleton className="h-96 rounded-2xl" /> : (
        <>
          {active.length > 0 && <Card className="flex flex-wrap items-end gap-x-12 gap-y-4 p-5 sm:p-7">
            <div><p className="text-muted">Chaque mois, il part d’office</p><p className="display text-5xl font-semibold">{m.round(out)}</p><p className="mt-1 text-muted">soit {m.round(out * 12)} par an</p></div>
            {incoming > 0 && <div><p className="text-sm text-muted">Il rentre</p><p className="text-xl font-semibold">{m.round(incoming)}</p></div>}
            {incoming > 0 && <div><p className="text-sm text-muted">Il reste pour vivre et épargner</p><p className={cn("text-xl font-semibold", incoming < out && "text-bad")}>{m.round(incoming - out)}</p></div>}
          </Card>}
          <ForecastList />
          {active.length > 0 && <RecurringCalendar items={active} />}
          <YearAhead items={active} />
          {data.detected.length > 0 && <Card><CardHeader title={<span className="flex items-center gap-2"><Sparkles className="size-5 text-ochre" />Repérés dans vos opérations</span>} hint="Confirmez ceux que vous voulez suivre." />
            <ul className="px-2 py-3">{data.detected.map((d) => <Line {...{ ...d, key: undefined }} key={d.key} wide right={<div className="flex w-full gap-1 pl-12 sm:w-auto sm:pl-0"><Button size="sm" variant="soft" pending={busy === d.key} disabled={busy !== null} onClick={() => accept(d)}><Check />Suivre</Button><Button size="icon-sm" variant="ghost" aria-label={`Ignorer ${d.description}`} disabled={busy !== null} onClick={() => act(() => save("POST", "/api/recurring/dismiss", { key: d.key }), "Ignoré")}><X /></Button></div>}
              note={<>{d.count} fois, dernière le {formatDayShort(d.lastDate)}{d.previousAmount !== null && d.amount > d.previousAmount && <Badge tone="warn" className="ml-2"><ArrowUpRight />Était à {m.full(d.previousAmount)}</Badge>}</>} />)}</ul></Card>}
          {data.items.length > 0 ? <Card><CardHeader title="Suivis" hint="Classés par date." /><ul className="px-2 py-3">{data.items.map((i) => (
            <Line key={i.id} {...i} category={i.category ?? "Autre"} muted={!i.isActive} currency={i.account.currency} note={i.isActive ? <>{dueLabel(i.nextDue)}<span className="hidden sm:inline">, {i.account.name}</span>{i.autoApply && ", enregistrée automatiquement"}</> : "En pause"} right={
              <Menu trigger={<Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${i.description}`}><Ellipsis /></Button>}>
                <MenuItem onSelect={() => setDialog({ open: true, item: i, draft: null })}><Pencil />Modifier</MenuItem>
                <MenuItem onSelect={() => act(() => save("PATCH", `/api/recurring/${i.id}`, { isActive: !i.isActive }), i.isActive ? "Mis en pause" : "Réactivé")}>{i.isActive ? <Pause /> : <Play />}{i.isActive ? "Mettre en pause" : "Réactiver"}</MenuItem>
                <MenuItem danger onSelect={() => confirm({ title: `Supprimer « ${i.description} » ?`, text: "Les opérations déjà enregistrées restent en place.", action: "Supprimer", run: async () => { await save("DELETE", `/api/recurring/${i.id}`); toast.success("Échéance supprimée"); } })}><Trash2 />Supprimer</MenuItem></Menu>} />))}</ul></Card>
            : !data.detected.length && <Card><Empty icon={Repeat} title="Rien de régulier pour l’instant" action={<Button onClick={() => setDialog({ open: true, item: null, draft: null })}><Plus />Ajouter une échéance</Button>}>Avec trois mois de relevés importés, Atlas repère tout seul vos abonnements, votre loyer et votre salaire.</Empty></Card>}
        </>
      )}
      {dialog.open && <RecurringForm key={dialog.item?.id ?? "new"} item={dialog.item} onOpenChange={(open) => setDialog((s) => ({ ...s, open }))} />}
    </Page>
  );
}

function Line({ description, category, type, amount, frequency, note, right, muted, currency, wide }: { description: string; category: string; type: string; amount: number; frequency: Frequency; note: React.ReactNode; right: React.ReactNode; muted?: boolean; currency?: string; wide?: boolean }) {
  const { find } = useCategories();
  const c = find(category, type);
  return (
    <li className={cn("flex items-center gap-x-3 gap-y-2 rounded-xl px-3 py-2.5 hover:bg-sunken/60", wide && "flex-wrap sm:flex-nowrap", muted && "opacity-60")}><IconTile icon={c?.icon ?? "repeat"} color={c?.color ?? "gray"} />
      <div className="min-w-0 flex-1"><p className="truncate font-medium">{description}</p><p className="text-sm text-muted">{note}</p></div>
      <div className="text-right"><Money value={type === "income" ? amount : -amount} sign currency={currency} className={cn("font-semibold", type === "income" && "text-good")} /><p className="text-sm text-muted">{FREQUENCIES[frequency].label.toLowerCase()}</p></div>{right}</li>
  );
}

function RecurringForm({ item, onOpenChange }: { item: RecurringItem | null; onOpenChange: (v: boolean) => void }) {
  const { data: accounts } = useApi<AccountDto[]>("/api/accounts");
  const confirm = useConfirm();
  const [type, setType] = React.useState<"expense" | "income">(item?.type ?? "expense");
  const [amount, setAmount] = React.useState(fromNumber(item?.amount));
  const [description, setDescription] = React.useState(item?.description ?? "");
  const [picked, setCategory] = React.useState(item?.category ?? "");
  const { all, find } = useCategories();
  // Tant que rien n’est choisi, la catégorie suit le libellé.
  const guess = !picked && description.trim().length > 2 ? categorize(description, type, { names: slugNames(all, type) }).category : "";
  const category = picked || (guess && find(guess, type) ? guess : "");
  const [frequency, setFrequency] = React.useState<Frequency>(item?.frequency ?? "monthly");
  const [date, setDate] = React.useState(item?.nextDue ?? today());
  const [accountChoice, setAccount] = React.useState(item?.accountId ?? "");
  const [auto, setAuto] = React.useState(item?.autoApply ?? false);
  const account = accountChoice || accounts?.[0]?.id || "";
  const past = auto && date ? dueDates(date, frequency, today()).length : 0;
  const submit = async () => {
    const value = toNumber(amount);
    if (!value || value <= 0) throw new Error("Indiquez un montant supérieur à zéro.");
    if (!description.trim()) throw new Error("Indiquez un libellé.");
    if (!date) throw new Error("Choisissez la prochaine date.");
    if (!account) throw new Error("Ajoutez d’abord un compte.");
    const base = { type, amount: value, description: description.trim(), category: category || "Autre", frequency, accountId: account, autoApply: auto };
    await save(item ? "PATCH" : "POST", item ? `/api/recurring/${item.id}` : "/api/recurring", item ? { ...base, nextDue: date, ...(date !== item.nextDue && { startDate: date }) } : { ...base, startDate: date });
    toast.success(item ? "Échéance modifiée" : "Échéance ajoutée");
    if (past) await applyDue();
  };
  return (
    <FormDialog open onOpenChange={onOpenChange} title={item ? "Modifier l’échéance" : "Nouvelle échéance"} submitLabel={item ? "Enregistrer" : "Ajouter"} onSubmit={submit} onDelete={item ? () => confirm({ title: "Supprimer cette échéance ?", text: "Les opérations déjà enregistrées restent en place.", action: "Supprimer", run: async () => { await save("DELETE", `/api/recurring/${item.id}`); onOpenChange(false); } }) : undefined}>
      <Segmented label="Type" className="w-full" value={type} onChange={(t) => { setType(t); setCategory(""); }} options={[{ value: "expense", label: "Dépense" }, { value: "income", label: "Revenu" }]} />
      <Field label="Libellé"><Input autoFocus={!item} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Loyer, téléphone, salaire…" maxLength={200} /></Field>
      <div className="grid grid-cols-2 gap-4"><Field label="Montant"><AmountInput value={amount} onValue={setAmount} placeholder="0,00" /></Field><Field label="Fréquence"><Select value={frequency} onChange={setFrequency} options={(Object.keys(FREQUENCIES) as Frequency[]).map((k) => ({ value: k, label: FREQUENCIES[k].label }))} /></Field></div>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Prochaine date" hint={date ? formatDay(date) : undefined}><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field><Field label="Compte"><Select value={account} onChange={setAccount} options={(accounts ?? []).map((a) => ({ value: a.id, label: a.name }))} /></Field></div>
      <Field label="Catégorie"><CategoryPicker kind={type} value={category} onChange={setCategory} /></Field>
      <SwitchRow label="Enregistrer l’opération automatiquement" hint={past ? `${plural(past, "opération sera enregistrée", "opérations seront enregistrées")} tout de suite, jusqu’à aujourd’hui.` : "À laisser éteint si vous importez vos relevés : l’opération y sera déjà."} checked={auto} onChange={setAuto} />
    </FormDialog>
  );
}
