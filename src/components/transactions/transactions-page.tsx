"use client";

import { FileUp, ListFilter, Plus, Search, Tag, Trash2, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { CategoryPicker, useCategories } from "@/components/category-picker";
import { ChartTable, MonthBars } from "@/components/charts";
import { Page } from "@/components/layout/page";
import { useTxEditor } from "@/components/layout/shell";
import { Money, useMoney } from "@/components/privacy";
import { MonthNav } from "@/components/month-nav";
import { Card, CardHeader, Checkbox, Empty, ErrorState, Notice, Skeleton } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/fields";
import { errorMessage, save, useApi } from "@/lib/client";
import { formatDayHeading, formatMonth, formatPeriod, monthEnd, monthOf, monthStart } from "@/lib/dates";
import { sum } from "@/lib/money";
import { asSpending, type Trend } from "@/lib/report";
import { plural } from "@/lib/text";
import type { TxDto } from "@/lib/server/queries";
import type { AccountDto } from "@/lib/server/wealth";
import { removeTransactions } from "./remove";
import { TransactionRow } from "./transaction-row";

interface Result { items: TxDto[]; total: number; hasMore: boolean; totals: { income: number; expense: number; saved: number; net: number }; trend: Trend | null }
const PAGE = 100, MAX = 2000;

export function TransactionsPage() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const { create } = useTxEditor();
  const confirm = useConfirm();
  const { of } = useCategories();
  const { data: accounts } = useApi<AccountDto[]>("/api/accounts");
  const accountNames = React.useMemo(() => new Map(accounts?.map((a) => [a.id, a.name])), [accounts]);

  const f = { from: params.get("du") ?? "", to: params.get("au") ?? "", account: params.get("compte") ?? "", category: params.get("categorie") ?? "", type: params.get("type") ?? "", q: params.get("q") ?? "", batch: params.get("import") ?? "" };
  // Saisie en cours. Si l'adresse change d'ailleurs (menu, Ctrl K, retour), c'est elle qui gagne.
  const [draft, setDraft] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(f.q);
  const [seen, setSeen] = React.useState(f.q);
  if (seen !== f.q) { setSeen(f.q); if (f.q !== sent) setDraft(null); }
  const text = draft ?? f.q;
  const [size, setSize] = React.useState(PAGE);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());

  const set = React.useCallback((changes: Record<string, string>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(changes)) if (v) next.set(k, v); else next.delete(k);
    setSelected(new Set()); setSize(PAGE);
    router.replace(next.size ? `${path}?${next}` : path, { scroll: false });
  }, [router, path, setSelected, setSize]);
  React.useEffect(() => { const q = draft?.trim(); if (q === undefined || q === f.q) return; const t = setTimeout(() => { setSent(q); set({ q }); }, 250); return () => clearTimeout(t); }, [draft, f.q, set]);

  const query = new URLSearchParams(Object.entries({ from: f.from, to: f.to, account: f.account, category: f.category, type: f.type, q: f.q, batch: f.batch, size: String(size) }).filter(([, v]) => v));
  const { data, error, mutate, isLoading } = useApi<Result>(`/api/transactions?${query}`);
  const month = f.from && f.from === monthStart(monthOf(f.from)) && f.to === monthEnd(monthOf(f.from)) ? monthOf(f.from) : null;
  const filtered = !!(f.from || f.to || f.account || f.category || f.type || f.q || f.batch);
  const days = React.useMemo(() => { const map = new Map<string, TxDto[]>(); for (const t of data?.items ?? []) map.set(t.date, [...(map.get(t.date) ?? []), t]); return [...map]; }, [data]);
  const picked = (data?.items ?? []).filter((t) => selected.has(t.id));
  const kinds = new Set(picked.map((t) => t.type));
  const kind = kinds.size === 1 && !kinds.has("transfer") ? ([...kinds][0] as "income" | "expense") : null;

  const recategorize = async (category: string, refund: boolean) => {
    if (!kind) return;
    try { const r = await save<{ updated: number }>("PATCH", "/api/transactions", { ids: picked.map((t) => t.id), category, kind, refund }); toast.success(`${plural(r.updated, "opération classée", "opérations classées")} dans ${category}`); setSelected(new Set()); } catch (e) { toast.error(errorMessage(e)); }
  };
  const remove = async () => {
    const drop = async () => { await removeTransactions(picked.map((t) => t.id)); setSelected(new Set()); };
    if (picked.length > 20) return confirm({ title: `Supprimer ${plural(picked.length, "opération")} ?`, text: "Elles seront retirées et le solde des comptes ajusté. Vous aurez dix secondes pour annuler.", action: "Supprimer", run: drop });
    try { await drop(); } catch (e) { toast.error(errorMessage(e)); }
  };

  return (
    <Page title="Opérations" intro={data ? `${plural(data.total, "opération")}${f.from && f.to ? `, ${formatPeriod(f.from, f.to).toLowerCase()}` : ""}` : undefined}
      actions={<><Button asChild variant="secondary"><Link href="/import"><FileUp />Importer</Link></Button><Button onClick={() => create()} className="hidden sm:inline-flex"><Plus />Ajouter</Button></>}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" /><Input type="search" value={text} onChange={(e) => setDraft(e.target.value)} placeholder="Libellé, montant, note…" aria-label="Rechercher une opération" className="pl-9" /></div>
        <MonthNav value={month} label={f.from ? formatPeriod(f.from, f.to || f.from) : "Toutes les dates"} onChange={(m) => set({ du: monthStart(m), au: monthEnd(m) })} onAll={() => set({ du: "", au: "" })} />
        <Select label="Compte" className="w-auto min-w-36 max-w-52" value={f.account || "all"} onChange={(v) => set({ compte: v === "all" ? "" : v })} options={[{ value: "all", label: "Tous les comptes" }, ...(accounts ?? []).map((a) => ({ value: a.id, label: a.name }))]} />
        <Select label="Type" className="w-auto min-w-32" value={f.type || "all"} onChange={(v) => set({ type: v === "all" ? "" : v, categorie: "" })} options={[{ value: "all", label: "Tout" }, { value: "expense", label: "Dépenses" }, { value: "income", label: "Revenus" }, { value: "transfer", label: "Virements" }]} />
        <Select label="Catégorie" className="w-auto min-w-40 max-w-52" value={f.category || "all"} onChange={(v) => set({ categorie: v === "all" ? "" : v })} options={[{ value: "all", label: "Toutes les catégories" }, ...[...new Set([...(f.type === "income" ? [] : of("expense")), ...(f.type === "expense" ? [] : of("income"))].map((c) => c.name).concat(f.category || []))].map((n) => ({ value: n, label: n === "Autre" ? "Autre (à classer)" : n }))]} />
        {filtered && <Button variant="ghost" onClick={() => { setDraft(null); set({ du: "", au: "", compte: "", categorie: "", type: "", q: "", import: "" }); }}><X />Effacer</Button>}
      </div>
      {f.batch && <Notice icon={ListFilter}>Vous voyez uniquement les opérations d’un import.</Notice>}
      {data?.trend && <TrendCard trend={data.trend} title={f.category || `« ${f.q} »`} current={month} onSelect={(m) => set({ du: monthStart(m), au: monthEnd(m) })} />}
      {error && !data ? <Card><ErrorState error={error} retry={() => mutate()} /></Card> : !data ? <Skeleton className="h-[32rem] rounded-2xl" /> : !data.total ? (
        <Card>{filtered ? <Empty icon={Search} title="Aucune opération ne correspond">Essayez une autre période, ou retirez un filtre.</Empty> : <Empty icon={FileUp} title="Vos opérations apparaîtront ici" action={<><Button asChild><Link href="/import">Importer un relevé</Link></Button><Button variant="secondary" onClick={() => create()}>Saisir une opération</Button></>}>Importez le fichier CSV ou Excel de votre banque : Atlas reconnaît les colonnes et classe les dépenses.</Empty>}</Card>
      ) : (
        <Card className="overflow-clip" aria-busy={isLoading}>
          <div className="sticky top-12 z-20 flex min-h-14 flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-surface px-5 py-2.5 lg:top-0">
            <Checkbox aria-label="Tout sélectionner" checked={picked.length === 0 ? false : picked.length === data.items.length ? true : "indeterminate"} onCheckedChange={() => setSelected(picked.length ? new Set() : new Set(data.items.map((t) => t.id)))} />
            {picked.length ? (
              <><span className="font-medium">{plural(picked.length, "sélectionnée")}</span><div className="ml-auto flex gap-2">{kind ? <CategoryPicker kind={kind} refund={kind === "income" ? false : undefined} value="" onChange={recategorize} trigger={<Button size="sm" variant="soft"><Tag />Classer</Button>} /> : <span className="self-center text-sm text-muted">Pour classer, choisissez un seul type</span>}<Button size="sm" variant="secondary" className="text-bad" onClick={remove}><Trash2 />Supprimer</Button></div></>
            ) : (
              <dl className="flex flex-1 flex-wrap gap-x-6 text-sm">{[["Dépenses", data.totals.expense], ["Revenus", data.totals.income], ...(data.totals.saved ? [["Mis de côté", data.totals.saved]] : [])].map(([l, v]) => <div key={l} className="flex gap-1.5"><dt className="text-muted">{l}</dt><dd className="font-semibold"><Money value={v as number} /></dd></div>)}</dl>
            )}
          </div>
          <div className="px-2 pb-3">
            {days.map(([day, list]) => { const spent = sum(list.map(asSpending).filter((t) => t.type === "expense").map((t) => t.amount)); return (
              <section key={day}><h2 className="flex justify-between px-3 pb-1 pt-4 font-sans text-sm font-medium text-muted"><span>{formatDayHeading(day)}</span>{list.length > 1 && spent > 0 && <Money value={-spent} sign />}</h2>
                <ul>{list.map((t) => <TransactionRow key={t.id} tx={t} accounts={accountNames} selected={selected.has(t.id)} onSelect={(v) => setSelected((s) => { const n = new Set(s); if (v) n.add(t.id); else n.delete(t.id); return n; })} />)}</ul></section>); })}
            {data.hasMore && size < MAX && <More busy={isLoading} onMore={() => setSize((s) => Math.min(MAX, s + 200))} />}
            {data.hasMore && size >= MAX && <p className="px-3 pt-3 text-center text-sm text-muted">{MAX.toLocaleString("fr-FR")} opérations affichées sur {data.total.toLocaleString("fr-FR")}. Choisissez une période pour voir les autres.</p>}
          </div>
        </Card>
      )}
    </Page>
  );
}

/** La suite se charge en approchant du bas ; le bouton reste pour le clavier. */
function More({ busy, onMore }: { busy: boolean; onMore: () => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (busy || !ref.current) return;
    const o = new IntersectionObserver((e) => { if (e[0].isIntersecting) onMore(); }, { rootMargin: "600px" });
    o.observe(ref.current);
    return () => o.disconnect();
  }, [busy, onMore]);
  return <div ref={ref} className="pt-3 text-center"><Button variant="secondary" pending={busy} onClick={onMore}>Afficher plus</Button></div>;
}

function TrendCard({ trend, title, current, onSelect }: { trend: Trend; title: string; current: string | null; onSelect: (month: string) => void }) {
  const m = useMoney();
  const { find } = useCategories();
  const category = find(title, trend.type);
  const name = trend.type === "income" ? "Revenus" : "Dépenses";
  const past = [...trend.months].reverse();
  return (
    <Card><CardHeader title={title} hint="Mois par mois. Cliquez sur un mois pour voir ses opérations.">{trend.average > 0 && <p className="sm:text-right"><span className="block text-sm text-muted">En moyenne</span><span className="font-semibold"><Money value={trend.average} round /> par mois</span></p>}</CardHeader>
      <div className="px-3 pt-3 sm:px-5"><MonthBars data={trend.months} name={name} height={150} color={category ? `var(--c-${category.color})` : undefined} average={trend.average} current={current} onSelect={onSelect} /></div>
      <ChartTable className="pt-1" caption={`${title}, mois par mois`} head={["Mois", name]} rows={past.map((x) => [formatMonth(x.month), m.full(x.amount)])} onRow={(i) => onSelect(past[i].month)} />
    </Card>
  );
}
