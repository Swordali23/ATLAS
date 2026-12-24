"use client";

import { useSearchParams } from "next/navigation";
import * as React from "react";
import { mutate } from "swr";
import { ChartTable, Legend, ProjectionChart } from "@/components/charts";
import { Page } from "@/components/layout/page";
import { Money, useMoney } from "@/components/privacy";
import { Badge, Card, ErrorState, Segmented, Skeleton } from "@/components/ui/basics";
import { AmountInput, Field, fromNumber, Input, Select, toNumber } from "@/components/ui/fields";
import { api, refresh, replaceUrl, useApi } from "@/lib/client";
import { currentMonth, today } from "@/lib/dates";
import { borrowable, monthlyPayment, schedule } from "@/lib/loans";
import { formatPercent, sum } from "@/lib/money";
import { project, requiredMonthly } from "@/lib/projection";
import type { NetWorthDto } from "@/lib/server/wealth";
import { cn } from "@/lib/utils";

type Tab = "immobilier" | "epargne" | "retraite";
type Form = Record<string, string>;
interface Average { average: { income: number; expense: number; net: number } }

export function SimulatorsPage() {
  const params = useSearchParams();
  const tab = (["epargne", "retraite"].includes(params.get("vue") ?? "") ? params.get("vue") : "immobilier") as Tab;
  const { data: net, error: e1 } = useApi<NetWorthDto>("/api/networth");
  const { data: a, error: e2 } = useApi<Average>("/api/analysis");
  const { data: mortgage, error: e3 } = useApi<{ value: Form | null }>("/api/settings?key=mortgage");
  const { data: retirement, error: e4 } = useApi<{ value: Form | null }>("/api/settings?key=retirement");
  const ready = net && a && mortgage && retirement, error = e1 ?? e2 ?? e3 ?? e4;
  return (
    <Page title="Simulateurs" intro="Changez une valeur, le résultat suit. Vos réglages sont retenus.">
      <Segmented<Tab> label="Simulateur" value={tab} onChange={(v) => replaceUrl(`/simulateurs?vue=${v}`)} options={[{ value: "immobilier", label: "Achat immobilier" }, { value: "epargne", label: "Épargne" }, { value: "retraite", label: "Retraite" }]} />
      {!ready && error ? <Card><ErrorState error={error} retry={() => void refresh()} /></Card> : !ready ? <Skeleton className="h-[32rem] rounded-2xl" /> : tab === "immobilier" ? <Mortgage saved={mortgage.value} income={a.average.income} /> : <Projection key={tab} kind={tab} saved={retirement.value} start={Math.max(0, net.net - net.realEstate + net.debts)} monthly={Math.max(0, a.average.net)} expense={a.average.expense} />}
    </Page>
  );
}

/** Formulaire dont les valeurs sont enregistrées, avec un petit délai. */
function useSaved(key: "mortgage" | "retirement", saved: Form | null, defaults: Form) {
  const [form, setForm] = React.useState<Form>(() => ({ ...defaults, ...saved }));
  const waiting = React.useRef<Form | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const store = React.useCallback(() => { clearTimeout(timer.current); if (waiting.current) api("PUT", "/api/settings", { key, value: waiting.current }).catch(() => {}); waiting.current = null; }, [key]);
  // Changer d'onglet ou de page juste après une frappe ne perd rien.
  React.useEffect(() => store, [store]);
  const set = (changes: Form) => {
    const value = { ...form, ...changes };
    setForm(value);
    waiting.current = value;
    void mutate(`/api/settings?key=${key}`, { value }, false);
    clearTimeout(timer.current);
    timer.current = setTimeout(store, 600);
  };
  return [form, set] as const;
}
const num = (s: string, max = 1e10) => Math.min(max, Math.max(0, toNumber(s) ?? 0));
/** Ce qui empêche de calculer avec cette valeur, ou rien. Jamais de correction en silence. */
const problem = (s: string, max = 1e10, unit = "") => { if (!s.trim()) return null; const n = toNumber(s); return n === null || n < 0 ? "Nombre non valide" : n > max ? `${max.toLocaleString("fr-FR")}${unit && ` ${unit}`} au maximum` : null; };
const wrongs = (s: Form, limits: Record<string, [number, string] | []>): Record<string, string | null> => Object.fromEntries(Object.entries(limits).map(([k, [max, unit]]) => [k, problem(s[k] ?? "", max, unit)]));
const Row = ({ label, children, strong }: { label: React.ReactNode; children: React.ReactNode; strong?: boolean }) => <div className={cn("flex items-baseline justify-between gap-4 py-2", strong && "border-t border-line pt-3 font-semibold")}><dt className={strong ? "" : "text-muted"}>{label}</dt><dd className="num font-semibold">{children}</dd></div>;

const Fix = () => <Card className="grid min-h-48 place-items-center p-6 text-center text-muted">Corrigez la valeur signalée pour voir le résultat.</Card>;

/** Tableau d'amortissement, une ligne par année. */
function byYear(loan: number, rate: number, insurance: number, months: number) {
  const rows = loan > 0 ? schedule({ initialAmount: loan, interestRate: rate, insurance, startDate: today(), durationMonths: months }) : [];
  return Array.from({ length: Math.ceil(rows.length / 12) }, (_, y) => {
    const r = rows.slice(y * 12, y * 12 + 12);
    return { year: y + 1, principal: sum(r.map((x) => x.principal)), interest: sum(r.map((x) => x.interest + x.insurance)), left: r[r.length - 1].remaining };
  });
}

function Mortgage({ saved, income }: { saved: Form | null; income: number }) {
  const m = useMoney();
  const [s, set] = useSaved("mortgage", saved, { income: "", charges: "", price: "250000", down: "30000", kind: "ancien", works: "", rate: "3,4", insurance: "0,3", years: "25", rent: "", costs: "" });
  const typical = Math.round(income) || 3000;
  const bad = wrongs(s, { income: [], charges: [], price: [], down: [], works: [], rate: [30, "%"], insurance: [5, "%"], rent: [], costs: [] });
  const price = num(s.price), down = num(s.down), works = num(s.works), asked = toNumber(s.years) ?? 0, badYears = asked < 1 ? "1 an au minimum" : asked > 30 ? "30 ans au maximum" : null, years = Math.min(30, Math.max(1, asked)), months = Math.round(years * 12), rate = num(s.rate, 30), insuranceRate = num(s.insurance, 5), earn = s.income.trim() ? num(s.income) : typical, charges = num(s.charges);
  const feeRate = s.kind === "neuf" ? 0.025 : 0.08, fees = price * feeRate;
  const loan = Math.max(0, price + fees + works - down);
  const insurance = (loan * insuranceRate) / 100 / 12, payment = monthlyPayment(loan, rate, months) + insurance;
  const ratio = earn > 0 ? (payment + charges) / earn : null;
  const interest = monthlyPayment(loan, rate, months) * months - loan;
  // Assurance proportionnelle au capital : on la retire de la mensualité maximale.
  const maxPayment = Math.max(0, earn * 0.35 - charges), unit = monthlyPayment(1, rate, months) + insuranceRate / 1200;
  const maxLoan = unit > 0 ? maxPayment / unit : borrowable(maxPayment, rate, months), maxPrice = Math.max(0, (maxLoan + down - works) / (1 + feeRate));
  const rent = num(s.rent), costs = num(s.costs), ok = ratio !== null && ratio <= 0.35;
  const yearly = byYear(loan, rate, insurance, months);
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[2fr_3fr]">
      <Card className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-4"><Field label="Revenus par mois" error={bad.income} hint={!s.income.trim() ? (income > 0 ? "Votre moyenne actuelle." : "Un exemple, à remplacer.") : undefined}><AmountInput value={s.income} onValue={(income) => set({ income })} placeholder={m.hidden ? "" : fromNumber(typical)} /></Field><Field label="Crédits en cours" error={bad.charges}><AmountInput value={s.charges} onValue={(charges) => set({ charges })} placeholder="0" /></Field></div>
        <hr className="border-line" />
        <div className="grid grid-cols-2 gap-4"><Field label="Prix du bien" error={bad.price}><AmountInput value={s.price} onValue={(price) => set({ price })} /></Field><Field label="Apport" error={bad.down}><AmountInput value={s.down} onValue={(down) => set({ down })} /></Field><Field label="Logement"><Select value={s.kind} onChange={(kind) => set({ kind })} options={[{ value: "ancien", label: "Ancien" }, { value: "neuf", label: "Neuf" }]} /></Field><Field label="Travaux" error={bad.works}><AmountInput value={s.works} onValue={(works) => set({ works })} placeholder="0" /></Field></div>
        <hr className="border-line" />
        <div className="grid grid-cols-3 gap-3"><Field label="Durée" error={badYears}><AmountInput suffix="ans" className="pr-11" value={s.years} onValue={(years) => set({ years })} /></Field><Field label="Taux" error={bad.rate}><AmountInput suffix="%" value={s.rate} onValue={(rate) => set({ rate })} /></Field><Field label="Assurance" error={bad.insurance}><AmountInput suffix="%" value={s.insurance} onValue={(insurance) => set({ insurance })} /></Field></div>
        <hr className="border-line" />
        <div className="grid grid-cols-2 gap-4"><Field label="Loyer, si location" error={bad.rent}><AmountInput value={s.rent} onValue={(rent) => set({ rent })} placeholder="0" /></Field><Field label="Charges par mois" error={bad.costs}><AmountInput value={s.costs} onValue={(costs) => set({ costs })} placeholder="0" /></Field></div>
      </Card>
      {badYears || Object.values(bad).some(Boolean) ? <Fix /> : <div className="space-y-5">
        <Card className="p-5 sm:p-6"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-muted">Mensualité, assurance comprise</p><p className="display text-5xl font-semibold">{m.round(payment)}</p></div>{ratio !== null && <div className="sm:text-right"><Badge tone={ok ? "good" : "bad"} className="px-2.5 py-1 text-sm">{ok ? "Dans les clous" : "Au-dessus de 35 %"}</Badge><p className="mt-1 text-muted">{formatPercent(ratio, { digits: 0 })} de vos revenus</p></div>}</div>
          <p className="mt-4 rounded-xl bg-sunken px-4 py-3">{maxPrice > 0 ? <>Avec ces revenus et cet apport, vous pouvez viser jusqu’à <strong className="font-semibold">{m.round(Math.floor(maxPrice / 1000) * 1000)}</strong> (limite usuelle des banques : 35 % d’endettement).</> : "Indiquez vos revenus pour connaître votre budget maximum."}</p></Card>
        <Card className="p-5 sm:p-6"><h2 className="mb-2 text-lg font-semibold">Ce que ça coûte</h2><dl><Row label="Prix du bien"><Money value={price} round /></Row><Row label={`Frais de notaire (environ ${(feeRate * 100).toLocaleString("fr-FR")} %)`}><Money value={fees} round /></Row>{works > 0 && <Row label="Travaux"><Money value={works} round /></Row>}<Row label="Intérêts"><Money value={interest} round /></Row><Row label="Assurance du prêt"><Money value={insurance * months} round /></Row><Row strong label="Coût total"><Money value={price + fees + works + interest + insurance * months} round /></Row><Row label="Dont emprunté"><Money value={loan} round /></Row></dl></Card>
        {rent > 0 && price > 0 && <Card className="p-5 sm:p-6"><h2 className="mb-2 text-lg font-semibold">En location</h2><dl><Row label="Rendement brut">{formatPercent((rent * 12) / price)}</Row><Row label="Rendement après charges, frais inclus">{formatPercent(((rent - costs) * 12) / (price + fees + works))}</Row><Row strong label="Reste chaque mois, avant impôt"><Money value={rent - costs - payment} sign tone round /></Row></dl></Card>}
        {yearly.length > 0 && <Card className="pt-4"><ChartTable label="Tableau d’amortissement par année" caption="Amortissement par année" head={["Année", "Capital", "Intérêts et assurance", "Reste dû"]} rows={yearly.map((y) => [`${y.year}`, m.round(y.principal), m.round(y.interest), m.round(y.left)])} /></Card>}
      </div>}
    </div>
  );
}

function Projection({ kind, saved, start, monthly, expense }: { kind: "epargne" | "retraite"; saved: Form | null; start: number; monthly: number; expense: number }) {
  const m = useMoney();
  const [s, set] = useSaved("retirement", saved, { start: "", monthly: "", rate: "4", years: "15", target: "", age: "35", retire: "64", need: "", inflation: "2" });
  const retire = kind === "retraite";
  // Vide : on reprend la situation réelle, qui évolue avec l'application.
  const from = s.start.trim() ? num(s.start) : Math.round(start), pay = s.monthly.trim() ? num(s.monthly) : Math.round(monthly), rate = num(s.rate, 20), age = Math.round(num(s.age, 99));
  const years = Math.min(60, retire ? Math.max(1, Math.round(num(s.retire, 100)) - age) : Math.max(1, Math.round(num(s.years, 60))));
  const leave = Math.round(num(s.retire, 100));
  const values = wrongs(s, { start: [], monthly: [], rate: [20, "%"], ...(retire ? { need: [], inflation: [15, "%"] } : { target: [] }) });
  const whole = (v: string) => Number.isInteger(toNumber(v) ?? 0);
  const bad = retire ? (age < 15 ? { age: "Indiquez votre âge." } : leave <= age ? { retire: "À choisir après votre âge actuel." } : {}) : (toNumber(s.years) ?? 0) < 1 ? { years: "1 an au minimum" } : (toNumber(s.years) ?? 0) > 60 ? { years: "60 ans au maximum" } : !whole(s.years) ? { years: "En années entières" } : {};
  const wrong = bad as { age?: string; retire?: string; years?: string };
  // Retraite : tout est exprimé en euros d'aujourd'hui, donc rendement moins inflation.
  const real = retire ? ((1 + rate / 100) / (1 + num(s.inflation, 15) / 100) - 1) * 100 : rate;
  const points = project({ start: from, monthly: pay, annualRate: real, years });
  const end = points[points.length - 1];
  const need = s.need.trim() ? num(s.need) : Math.round(expense), income = (end.total * 0.04) / 12;
  const target = retire ? (need > 0 ? (need * 12) / 0.04 : 0) : num(s.target);
  const required = target > 0 ? requiredMonthly({ start: from, target, annualRate: real, years }) : 0;
  const year = Number(currentMonth().slice(0, 4)), label = (y: number) => (retire ? `${age + y} ans` : String(year + y));
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_2fr]">
      <Card className="space-y-4 p-5">
        {retire && <div className="grid grid-cols-2 gap-4"><Field label="Votre âge" error={wrong.age}><Input inputMode="numeric" value={s.age} onChange={(e) => set({ age: e.target.value })} /></Field><Field label="Départ à" error={wrong.retire}><Input inputMode="numeric" value={s.retire} onChange={(e) => set({ retire: e.target.value })} /></Field></div>}
        <Field label="Capital de départ" error={values.start} hint={!s.start.trim() ? "Votre épargne et vos placements actuels." : undefined}><AmountInput value={s.start} onValue={(start) => set({ start })} placeholder={m.hidden ? "" : fromNumber(Math.round(start))} /></Field>
        <Field label="Versement par mois" error={values.monthly} hint={!s.monthly.trim() ? "Ce que vous dégagez en moyenne aujourd’hui." : undefined}><AmountInput value={s.monthly} onValue={(monthly) => set({ monthly })} placeholder={m.hidden ? "" : fromNumber(Math.round(monthly))} /></Field>
        <div className="grid grid-cols-2 gap-4"><Field label="Rendement par an" error={values.rate}><AmountInput suffix="%" value={s.rate} onValue={(rate) => set({ rate })} /></Field>{retire ? <Field label="Inflation" error={values.inflation}><AmountInput suffix="%" value={s.inflation} onValue={(inflation) => set({ inflation })} /></Field> : <Field label="Pendant" error={wrong.years}><AmountInput suffix="ans" className="pr-11" value={s.years} onValue={(years) => set({ years })} /></Field>}</div>
        {retire ? <Field label="Revenu complémentaire souhaité" error={values.need} hint="Par mois, en euros d’aujourd’hui, en plus de vos pensions."><AmountInput value={s.need} onValue={(need) => set({ need })} placeholder={m.hidden ? "" : fromNumber(Math.round(expense))} /></Field> : <Field label="Objectif" optional error={values.target}><AmountInput value={s.target} onValue={(target) => set({ target })} /></Field>}
      </Card>
      {Object.keys(wrong).length > 0 || Object.values(values).some(Boolean) ? <Fix /> : <div className="space-y-5">
        <Card><div className="flex flex-wrap items-end gap-x-10 gap-y-3 px-5 pt-5 sm:px-6"><div><p className="text-muted">{retire ? `À ${age + years} ans, en euros d’aujourd’hui` : `En ${year + years}`}</p><p className="display text-5xl font-semibold">{m.round(end.total)}</p></div>{retire ? <div className="pb-1"><p className="text-sm text-muted">Soit un revenu de</p><p className="text-xl font-semibold">{m.round(income)} par mois</p></div> : <div className="pb-1"><p className="text-sm text-muted">Dont gains</p><p className="text-xl font-semibold">{m.round(end.total - end.contributed)}</p></div>}</div>
          <div className="px-3 pt-4 sm:px-5"><ProjectionChart data={points} labelOf={label} target={target || undefined} /></div><div className="px-5 pb-2 pt-3 sm:px-6"><Legend items={[{ name: "Versé", color: "var(--stratum-3)" }, { name: "Gains", color: "var(--stratum-1)" }, ...(target ? [{ name: `Objectif ${m.round(target)}`, color: "var(--ochre)", dashed: true }] : [])]} /></div>
          <ChartTable caption="Projection par année" head={[retire ? "Âge" : "Année", "Versé", "Total"]} rows={points.map((p) => [label(p.year), m.round(p.contributed), m.round(p.total)])} /></Card>
        {target > 0 && <Card className="p-5 sm:p-6"><p className="text-lg">{end.total >= target ? <>À ce rythme, votre objectif est <strong className="font-semibold text-good">atteint</strong>, avec {m.round(end.total - target)} d’avance.</> : <>Il manquerait {m.round(target - end.total)}. Pour y arriver, versez <strong className="font-semibold">{m.round(required)} par mois</strong> au lieu de {m.round(pay)}.</>}</p></Card>}
        <p className="text-sm text-muted">{retire ? "Le revenu suppose de retirer 4 % du capital par an, un repère courant pour le faire durer une trentaine d’années. " : ""}Le rendement réel varie d’une année à l’autre et n’est jamais garanti. Impôts non déduits.</p>
      </div>}
    </div>
  );
}
