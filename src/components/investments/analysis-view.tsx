"use client";

import { ArrowRight, CircleCheck, Lightbulb, SlidersHorizontal, TriangleAlert } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { Money, useMoney } from "@/components/privacy";
import { Badge, Card, CardHeader, ErrorState, Meter, Skeleton } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/dialog";
import { AmountInput, Field, fromNumber, toNumber } from "@/components/ui/fields";
import { save, useApi } from "@/lib/client";
import type { advice, ScorePart } from "@/lib/analysis";
import { formatPercent, formatShare, sum } from "@/lib/money";
import { FUNDS, UNKNOWN } from "@/lib/sectors";
import { cn } from "@/lib/utils";

interface Analysis {
  classes: Record<string, number>; target: Record<string, number> | null; regions: { name: string; value: number; share: number }[]; sectors: { name: string; value: number; share: number }[]; score: number; parts: ScorePart[];
  performance: { symbol: string; name: string; gain: number; percent: number }[]; advice: ReturnType<typeof advice>; count: number;
}
const CLASSES = ["Liquidités", "Actions et fonds", "Obligations", "Assurance vie", "Crypto", "Immobilier", "Autres placements", "Autres biens"];

export function AnalysisView() {
  const { data: a, error, mutate } = useApi<Analysis>("/api/analysis");
  const m = useMoney();
  const [edit, setEdit] = React.useState(false);
  if (error && !a) return <Card><ErrorState error={error} retry={() => mutate()} /></Card>;
  if (!a) return <><Skeleton className="h-56 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" /></>;
  const total = sum(Object.values(a.classes).filter((v) => v > 0));
  const rows = CLASSES.map((name) => ({ name, value: Math.max(0, a.classes[name] ?? 0), target: a.target?.[name] ?? 0 })).filter((r) => r.value > 0 || r.target > 0);
  const verdict = a.score >= 70 ? ["Bien réparti", "text-good"] : a.score >= 40 ? ["Réparti en partie", "text-warn"] : ["Concentré", "text-bad"];
  return (
    <>
      <Card><CardHeader title="À retenir" hint="Des repères généraux calculés sur vos chiffres, pas un conseil en investissement." />
        <ul className="grid gap-x-8 gap-y-1 p-3 lg:grid-cols-2">{a.advice.map((x) => { const Icon = x.tone === "warn" ? TriangleAlert : x.tone === "good" ? CircleCheck : Lightbulb; return <li key={x.id} className="flex gap-3 rounded-xl p-3"><Icon className={cn("mt-0.5 size-5 shrink-0", x.tone === "warn" ? "text-warn" : x.tone === "good" ? "text-good" : "text-primary")} /><div><p className="font-semibold">{x.title}</p><p className="text-muted">{x.amount === undefined ? x.text : x.text.replace("{montant}", m.round(x.amount))}</p><Link href={x.href} className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">{x.action}<ArrowRight className="size-3.5" /></Link></div></li>; })}</ul></Card>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {a.count > 0 && <Card className="p-5"><h2 className="text-lg font-semibold">Diversification de vos placements</h2><p className="mt-1 flex items-baseline gap-3"><span className="display text-5xl font-semibold">{a.score}</span><span className="text-muted">sur 100</span><strong className={cn("font-semibold", verdict[1])}>{verdict[0]}</strong></p>
          <ul className="mt-4 space-y-3.5">{a.parts.map((p) => <li key={p.label}><p className="flex justify-between gap-3"><span className="font-medium">{p.label}</span><span className="num text-sm text-muted">{p.points}/{p.max}</span></p><Meter className="my-1.5 h-1.5" label={p.label} value={p.points} max={p.max} tone={p.points / p.max < 0.35 ? "warn" : "ok"} /><p className="text-sm text-muted">{p.hint}</p></li>)}</ul></Card>}
        <Card className="pb-4"><CardHeader title="Répartition"><Button size="sm" variant="secondary" onClick={() => setEdit(true)}><SlidersHorizontal />{a.target ? "Changer la cible" : "Fixer une cible"}</Button></CardHeader>
          {rows.length ? <ul className="space-y-4 px-5 pt-4">{rows.map((r) => { const share = total > 0 ? r.value / total : 0, gap = share - r.target / 100, off = a.target && Math.abs(gap) > 0.1; return <li key={r.name}><p className="flex items-baseline justify-between gap-3"><span className="font-medium">{r.name}{off && <Badge tone="warn" className="ml-2">{gap > 0 ? "Trop" : "Pas assez"}</Badge>}</span><span className="num"><strong className="font-semibold">{formatShare(share)}</strong>{a.target && <span className="text-sm text-muted"> pour {r.target} % visés</span>}</span></p><Meter className="mt-1.5 h-2" label={`${r.name} : ${formatShare(share)}`} value={share} max={1} mark={a.target ? r.target / 100 : undefined} />{off && <p className="mt-1 text-sm text-muted">{gap > 0 ? "Environ" : "Il manque environ"} {m.round(Math.abs(gap) * total)}{gap > 0 && " au-dessus de votre cible"}</p>}</li>; })}</ul> : <p className="px-5 pt-3 text-muted">Rien à répartir pour l’instant.</p>}</Card>
      </div>
      {a.count > 0 && <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card className="pb-5"><CardHeader title="Zones géographiques" hint="Un fonds compte pour ce qu’il contient, d’après son nom." /><ul className="space-y-3.5 px-5 pt-4">{a.regions.map((r) => <li key={r.name}><p className="flex justify-between"><span>{r.name}</span><span className="num font-semibold">{formatShare(r.share)}</span></p><Meter className="mt-1.5 h-2" label={r.name} value={r.share} max={1} /></li>)}</ul></Card>
        {a.sectors.some((s) => s.name !== FUNDS && s.name !== UNKNOWN) && <Card className="pb-5"><CardHeader title="Secteurs" hint="Vos actions selon l’activité de l’entreprise. Un fonds en couvre plusieurs." /><ul className="space-y-3.5 px-5 pt-4">{a.sectors.map((r) => <li key={r.name}><p className="flex justify-between"><span>{r.name}</span><span className="num font-semibold">{formatShare(r.share)}</span></p><Meter className="mt-1.5 h-2" label={r.name} value={r.share} max={1} /></li>)}</ul></Card>}
        <Performance list={a.performance} /></div>}
      {edit && <TargetDialog target={a.target} onOpenChange={setEdit} />}
    </>
  );
}

function Performance({ list }: { list: Analysis["performance"] }) {
  const up = list.filter((p) => p.gain > 0).length;
  const shown = list.length <= 6 ? list : [...list.slice(0, 3), ...list.slice(-3)];
  return <Card className="pb-4"><CardHeader title={list.length <= 6 ? "Performances" : "Les meilleures et les moins bonnes"} hint={`${up} sur ${list.length} en gain`} /><ul className="px-5 pt-3">{shown.map((p, i) => <li key={p.symbol} className={cn("flex items-baseline gap-3 py-1.5", list.length > 6 && i === 3 && "mt-2 border-t border-line pt-3.5")}><span className="min-w-0 flex-1 truncate">{p.name}</span><Money value={p.gain} sign round className="text-sm text-muted" /><span className={cn("num w-20 text-right font-semibold", p.percent > 0 ? "text-good" : p.percent < 0 ? "text-bad" : "")}>{formatPercent(p.percent, { sign: true })}</span></li>)}</ul></Card>;
}

function TargetDialog({ target, onOpenChange }: { target: Record<string, number> | null; onOpenChange: (v: boolean) => void }) {
  const [v, set] = React.useState<Record<string, string>>(() => Object.fromEntries(CLASSES.map((c) => [c, fromNumber(target?.[c] || null)])));
  const total = sum(CLASSES.map((c) => toNumber(v[c]) ?? 0));
  const submit = async () => {
    if (Math.abs(total - 100) > 0.01) throw new Error(`Le total doit faire 100 %. Il est à ${total.toLocaleString("fr-FR")} %.`);
    await save("PUT", "/api/settings", { key: "allocation:target", value: Object.fromEntries(CLASSES.map((c) => [c, toNumber(v[c]) ?? 0])) });
    toast.success("Cible enregistrée");
  };
  return <FormDialog open onOpenChange={onOpenChange} title="Répartition visée" description="Atlas vous signale un écart de plus de 10 points." submitLabel="Enregistrer" onSubmit={submit} deleteLabel="Retirer la cible" onDelete={target ? () => { void save("PUT", "/api/settings", { key: "allocation:target", value: null }).then(() => onOpenChange(false)); } : undefined}>
    <div className="grid grid-cols-2 gap-4">{CLASSES.map((c) => <Field key={c} label={c}><AmountInput suffix="%" placeholder="0" value={v[c]} onValue={(x) => set((s) => ({ ...s, [c]: x }))} /></Field>)}</div>
    <p className={cn("flex justify-between rounded-xl bg-sunken px-4 py-3 font-medium", Math.abs(total - 100) > 0.01 && "text-warn")}><span>Total</span><span className="num">{total.toLocaleString("fr-FR")} %</span></p></FormDialog>;
}
