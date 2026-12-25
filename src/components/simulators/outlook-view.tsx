"use client";

import { Plus, X } from "lucide-react";
import * as React from "react";
import { ChartTable, Legend, OutlookChart } from "@/components/charts";
import { Money, useMoney } from "@/components/privacy";
import { Card, ErrorState, Notice, Segmented, Skeleton } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/dialog";
import { AmountInput, Field, fromNumber, Input, toNumber } from "@/components/ui/fields";
import { useApi } from "@/lib/client";
import { addMonthsToDay, today } from "@/lib/dates";
import { loanStatus } from "@/lib/loans";
import { sum } from "@/lib/money";
import { freedomCapital, freedomYear, outlook, SCENARIOS, shifted, type Project, type Scenario } from "@/lib/outlook";
import type { AssetDto, LoanDto, NetWorthDto } from "@/lib/server/wealth";
import { Fix, num, useSaved, wrongs, type Form } from "./shared";

const parse = (s: string): Project[] => { try { const v: unknown = JSON.parse(s || "[]"); return Array.isArray(v) ? (v as Project[]).filter((p) => p && typeof p.name === "string" && Number.isFinite(p.year) && Number.isFinite(p.amount)) : []; } catch { return []; } };
const DEFAULTS: Form = { monthly: "", invested: "50", years: "20", rateInvest: "5", rateCash: "1,5", rateEstate: "1", inflation: "2", expense: "", projects: "[]" };

export function OutlookView({ saved, net, average }: { saved: Form | null; net: NetWorthDto; average: { expense: number; net: number } }) {
  const m = useMoney();
  const { data: loans, error: e1, mutate: m1 } = useApi<LoanDto[]>("/api/loans");
  const { data: assets, error: e2, mutate: m2 } = useApi<AssetDto[]>("/api/assets");
  const [s, set] = useSaved("outlook", saved, DEFAULTS);
  const [adding, setAdding] = React.useState(false);
  const [shown, setShown] = React.useState<"net" | "financial">("net");
  if ((e1 || e2) && !(loans && assets)) return <Card><ErrorState error={(e1 ?? e2)!} retry={() => { void m1(); void m2(); }} /></Card>;
  if (!loans || !assets) return <Skeleton className="h-[32rem] rounded-2xl" />;

  const now = today(), startYear = Number(now.slice(0, 4)), projects = parse(s.projects);
  const values = wrongs(s, { monthly: [], invested: [100, "%"], rateInvest: [15, "%"], rateCash: [10, "%"], rateEstate: [10, "%"], inflation: [15, "%"], expense: [] });
  const asked = toNumber(s.years) ?? 0, badYears = asked < 1 ? "1 an au minimum" : asked > 50 ? "50 ans au maximum" : !Number.isInteger(asked) ? "En années entières" : null;
  const years = Math.min(50, Math.max(1, Math.round(asked)));
  const typical = Math.max(0, Math.round(average.net)), monthly = s.monthly.trim() ? num(s.monthly) : typical, expense = s.expense.trim() ? num(s.expense) : Math.round(average.expense);
  const running = loans.filter((l) => l.releasedOn <= now), days = Array.from({ length: years + 1 }, (_, y) => addMonthsToDay(now, 12 * y));
  const states = days.map((d) => running.map((l) => loanStatus(l, d))), owned = sum(assets.map((a) => a.owned));
  const run = (k: Scenario) => outlook({
    cash: net.cash, investments: net.investments, realEstate: net.realEstate, others: net.others, debts: states.map((l) => sum(l.map((x) => x.remaining))), payments: states.map((l) => sum(l.filter((x) => !x.finished).map((x) => x.payment))),
    monthly, invested: num(s.invested, 100) / 100, inflation: num(s.inflation, 15), projects, startYear, years,
    rates: shifted({ cash: num(s.rateCash, 10), investments: num(s.rateInvest, 15), realEstate: num(s.rateEstate, 10), others: owned > 0 ? sum(assets.map((a) => a.owned * a.yearlyChange)) / owned : 0 }, k),
  });
  const low = run("prudent"), mid = run("central"), high = run("favorable"), end = mid[mid.length - 1];
  const short = mid.find((p) => p.cash < 0), free = freedomYear(mid, expense), freeLow = freedomYear(low, expense), freeHigh = freedomYear(high, expense), goal = freedomCapital(expense);
  const names = { low: SCENARIOS.prudent.name, mid: SCENARIOS.central.name, high: SCENARIOS.favorable.name };
  const save = (list: Project[]) => set({ projects: JSON.stringify([...list].sort((a, b) => a.year - b.year)) });
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_2fr]">
      <Card className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-4"><Field label="Mis de côté par mois" error={values.monthly} hint={!s.monthly.trim() ? "Votre moyenne actuelle." : undefined}><AmountInput value={s.monthly} onValue={(monthly) => set({ monthly })} placeholder={m.hidden ? "" : fromNumber(typical)} /></Field><Field label="Dont placé" error={values.invested} hint="Le reste va sur vos comptes."><AmountInput suffix="%" value={s.invested} onValue={(invested) => set({ invested })} /></Field></div>
        <Field label="Pendant" error={badYears}><AmountInput suffix="ans" className="pr-12" value={s.years} onValue={(v) => set({ years: v })} /></Field>
        <hr className="border-line" />
        <p className="font-medium">Évolution par an</p>
        <div className="grid grid-cols-2 gap-4"><Field label="Placements" error={values.rateInvest}><AmountInput suffix="%" value={s.rateInvest} onValue={(rateInvest) => set({ rateInvest })} /></Field><Field label="Comptes, livrets" error={values.rateCash}><AmountInput suffix="%" value={s.rateCash} onValue={(rateCash) => set({ rateCash })} /></Field><Field label="Immobilier" error={values.rateEstate}><AmountInput suffix="%" value={s.rateEstate} onValue={(rateEstate) => set({ rateEstate })} /></Field><Field label="Inflation" error={values.inflation}><AmountInput suffix="%" value={s.inflation} onValue={(inflation) => set({ inflation })} /></Field></div>
        <hr className="border-line" />
        <Field label="Dépenses par mois" error={values.expense} hint="Pour savoir quand vos placements pourraient les couvrir."><AmountInput value={s.expense} onValue={(v) => set({ expense: v })} placeholder={m.hidden ? "" : fromNumber(Math.round(average.expense))} /></Field>
        <hr className="border-line" />
        <div><div className="flex items-center justify-between gap-3"><p className="font-medium">Vos projets</p><Button size="sm" variant="secondary" onClick={() => setAdding(true)}><Plus />Ajouter</Button></div>
          {projects.length ? <ul className="mt-2">{projects.map((p, i) => <li key={`${p.name}${p.year}${i}`} className="flex items-center gap-3 py-1.5"><span className="min-w-0 flex-1 truncate">{p.name} <span className="text-sm text-muted">{p.year < startYear ? `prévu en ${p.year}, passé` : p.year > startYear + years ? `en ${p.year}, après la période` : `en ${p.year}`}</span></span><Money value={p.amount} sign tone round className="font-semibold" /><Button size="icon-sm" variant="ghost" aria-label={`Retirer ${p.name}`} onClick={() => save(projects.filter((_, k) => k !== i))}><X /></Button></li>)}</ul> : <p className="mt-1 text-sm text-muted">Travaux, voiture, héritage : une somme qui sort ou qui entre une année donnée.</p>}</div>
      </Card>
      {badYears || Object.values(values).some(Boolean) ? <Fix /> : <div className="space-y-5">
        <Card><div className="flex flex-wrap items-start justify-between gap-4 px-5 pt-5 sm:px-6"><div><p className="text-muted">En {end.year}, en euros d’aujourd’hui</p><p className="display text-5xl font-semibold">{m.round(end[shown])}</p><p className="mt-1 text-muted">entre {m.round(low[low.length - 1][shown])} et {m.round(high[high.length - 1][shown])} selon les marchés</p></div>
          <Segmented<"net" | "financial"> size="sm" label="Montant affiché" value={shown} onChange={setShown} options={[{ value: "net", label: "Net" }, { value: "financial", label: "Financier" }]} /></div>
          <div className="px-3 pt-4 sm:px-5"><OutlookChart names={names} data={mid.map((p, i) => ({ year: p.year, low: low[i][shown], mid: p[shown], high: high[i][shown] }))} /></div>
          <Legend className="px-5 pb-2 pt-3 sm:px-6" items={[{ name: "Scénario central", color: "var(--primary)" }, { name: "Du prudent au favorable", color: "color-mix(in srgb, var(--primary) 25%, var(--surface))" }]} />
          <ChartTable caption="Patrimoine projeté par année" head={["Année", names.low, names.mid, names.high]} rows={mid.map((p, i) => [p.year, m.round(low[i][shown]), m.round(p[shown]), m.round(high[i][shown])])} /></Card>
        {short && <Notice tone="warn">En {short.year}, il manquerait {m.round(-short.cash)} pour financer vos projets : décalez-en un, ou mettez davantage de côté.</Notice>}
        {expense > 0 && <Card className="p-5 sm:p-6"><h2 className="text-lg font-semibold">Vivre de vos placements</h2><p className="mt-1 text-lg">{free === startYear ? <>Vos comptes et placements couvrent <strong className="font-semibold text-good">déjà</strong> {m.round(expense)} de dépenses par mois.</> : free ? <>Vos dépenses de {m.round(expense)} par mois seraient couvertes en <strong className="font-semibold">{free}</strong>{freeHigh !== freeLow && <span className="text-muted"> ({freeHigh && freeHigh !== free ? `${freeHigh} si tout va bien, ` : ""}{freeLow ? `${freeLow} si les marchés déçoivent` : `après ${end.year} si les marchés déçoivent`})</span>}.</> : <>D’ici {end.year}, vos placements ne couvriraient pas encore {m.round(expense)} de dépenses par mois.</>}</p><p className="mt-2 text-sm text-muted">Il faut pour cela {m.round(goal)}, en retirant 4 % par an, un repère courant.</p></Card>}
        <Card className="pb-3"><h2 className="px-5 pt-5 text-lg font-semibold sm:px-6">De quoi il serait fait en {end.year}</h2><dl className="grid grid-cols-2 gap-4 px-5 py-4 sm:grid-cols-3 sm:px-6">{([["Comptes et livrets", end.cash], ["Placements", end.investments], ["Immobilier", end.realEstate], ["Autres biens", end.others], ["Crédits", -end.debts]] as const).filter(([, v]) => Math.abs(v) >= 1).map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="text-xl font-semibold">{m.round(v)}</dd></div>)}</dl></Card>
        <p className="text-sm text-muted">Le scénario prudent retire {-SCENARIOS.prudent.investments} points de rendement par an aux placements, le favorable en ajoute {SCENARIOS.favorable.investments}. La mensualité d’un crédit terminé est supposée mise de côté. Ce sont des hypothèses, pas des promesses ; impôts non déduits.</p>
      </div>}
      {adding && <ProjectDialog startYear={startYear} onOpenChange={setAdding} onAdd={(p) => save([...projects, p])} />}
    </div>
  );
}

function ProjectDialog({ startYear, onOpenChange, onAdd }: { startYear: number; onOpenChange: (v: boolean) => void; onAdd: (p: Project) => void }) {
  const [kind, setKind] = React.useState<"out" | "in">("out");
  const [name, setName] = React.useState(""), [amount, setAmount] = React.useState(""), [year, setYear] = React.useState(String(startYear + 2));
  const submit = async () => {
    const n = toNumber(amount), y = Number(year);
    if (!name.trim()) throw new Error("Donnez un nom au projet.");
    if (n === null || n <= 0) throw new Error("Indiquez un montant supérieur à zéro.");
    if (!Number.isInteger(y) || y < startYear || y > startYear + 50) throw new Error(`Choisissez une année à partir de ${startYear}.`);
    onAdd({ name: name.trim(), year: y, amount: kind === "out" ? -n : n });
  };
  return <FormDialog open onOpenChange={onOpenChange} title="Nouveau projet" submitLabel="Ajouter" onSubmit={submit}>
    <Segmented<"out" | "in"> label="Sens" value={kind} onChange={setKind} options={[{ value: "out", label: "Une dépense" }, { value: "in", label: "Une rentrée d’argent" }]} />
    <Field label="Nom"><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={kind === "out" ? "Travaux, voiture, études…" : "Héritage, vente d’un bien…"} /></Field>
    <div className="grid grid-cols-2 gap-4"><Field label="Montant" hint="En euros d’aujourd’hui."><AmountInput value={amount} onValue={setAmount} /></Field><Field label="Année"><Input inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} maxLength={4} /></Field></div></FormDialog>;
}
