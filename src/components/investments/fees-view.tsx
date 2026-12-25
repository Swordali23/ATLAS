"use client";

import { Pencil, Receipt } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Money, useMoney } from "@/components/privacy";
import { Badge, Card, CardHeader, Empty, Notice } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/dialog";
import { AmountInput, Field, fromNumber, toNumber } from "@/components/ui/fields";
import { save } from "@/lib/client";
import { today } from "@/lib/dates";
import { feeCost, feeSummary, type FeeLine } from "@/lib/fees";
import type { InvestmentsDto, PortfolioDto } from "@/lib/server/wealth";

const GROWTH = 5;
const rateText = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;

export function FeesView({ data }: { data: InvestmentsDto }) {
  const m = useMoney();
  const [edit, setEdit] = React.useState<FeeLine | null>(null);
  const f = feeSummary(data.portfolios, today());
  // Des frais inconnus ne sont pas des frais nuls.
  const unknown = f.unknown > 0 && f.lines.every((l) => l.rate === null);
  const others = data.portfolios.filter((p) => !p.assuranceVie && !p.feeRate);
  if (!f.lines.length && !f.orders) return <><Card><Empty icon={Receipt} title="Aucun frais annuel">Vos actions et vos cryptos n’ont pas de frais de gestion. Un fonds ou une assurance vie apparaîtra ici.</Empty></Card><Envelopes list={others} onEdit={setEdit} />{edit && <FeeDialog key={edit.id} line={edit} onOpenChange={() => setEdit(null)} />}</>;
  return (
    <>
      <Card className="p-5 sm:p-7"><p className="text-muted">Frais par an</p><p className="display text-5xl font-semibold">{unknown ? "À compléter" : m.round(f.yearly)}</p>
        <p className="mt-1 text-muted">{unknown ? "Aucun taux renseigné pour l’instant" : `${rateText(f.rate)} de vos placements`}{f.orders > 0 && <>, et <Money value={f.orders} className="font-semibold" /> de frais d’ordres cette année</>}</p>
        {f.unknown > 0 && <Notice className="mt-4" tone="warn">{f.unknown === 1 ? "Un fonds n’a pas ses frais renseignés" : `${f.unknown} fonds n’ont pas leurs frais renseignés`} : le total est donc incomplet. Vous les trouverez dans le document d’informations clés du fonds, à la ligne <span className="whitespace-nowrap">« Frais de gestion »</span>.</Notice>}
        {f.yearly > 0 && <div className="mt-6"><h2 className="font-semibold">Ce qu’ils vous coûtent avec le temps</h2><dl className="mt-3 grid grid-cols-3 gap-4">{[10, 20, 30].map((y) => <div key={y}><dt className="text-sm text-muted">En {y} ans</dt><dd className="text-xl font-semibold sm:text-2xl">{m.round(feeCost(f.value, f.rate, GROWTH, y))}</dd></div>)}</dl><p className="mt-3 text-sm text-muted">Ce que vous auriez en plus sans aucun frais, avec un rendement supposé de {GROWTH} % par an et sans nouveau versement.</p></div>}
      </Card>
      {f.lines.length > 0 && <Card className="pb-2"><CardHeader title="Détail" hint="Les frais d’un fonds sont déjà déduits de son cours : vous ne les voyez jamais passer." /><ul className="px-2 pt-2">{f.lines.map((l) => <li key={`${l.kind}${l.id}`}><div className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-sunken/60">
        <div className="min-w-0 flex-1"><p className="truncate font-medium">{l.name}</p><p className="truncate text-sm text-muted">{l.portfolio}, {m.round(l.value)}</p></div>
        {l.rate === null ? <Badge tone="warn">À renseigner</Badge> : <span className="text-right"><Money value={l.yearly} round className="block font-semibold" /><span className="text-sm text-muted">{rateText(l.rate)} par an</span></span>}
        <Button variant="ghost" size="icon-sm" aria-label={`Modifier les frais : ${l.name}, ${l.portfolio}`} onClick={() => setEdit(l)}><Pencil /></Button></div></li>)}</ul></Card>}
      <Envelopes list={others} onEdit={setEdit} />
      {edit && <FeeDialog key={edit.id} line={edit} insurance={data.portfolios.find((p) => p.id === edit.id)?.assuranceVie} onOpenChange={() => setEdit(null)} />}
    </>
  );
}

function Envelopes({ list, onEdit }: { list: PortfolioDto[]; onEdit: (l: FeeLine) => void }) {
  if (!list.length) return null;
  return <Card className="p-5"><h2 className="font-semibold">Votre banque prend des frais sur un portefeuille ?</h2><p className="mt-1 text-muted">Droits de garde, gestion d’un PER : ajoutez-les pour un total juste.</p><div className="mt-3 flex flex-wrap gap-2">{list.map((p) => <Button key={p.id} size="sm" variant="secondary" onClick={() => onEdit({ id: p.id, kind: "portfolio", name: "Frais du portefeuille", portfolio: p.name, value: p.value, rate: null, yearly: 0 })}>{p.name}</Button>)}</div></Card>;
}

function FeeDialog({ line, insurance, onOpenChange }: { line: FeeLine; insurance?: PortfolioDto["assuranceVie"]; onOpenChange: (v: boolean) => void }) {
  const m = useMoney();
  const [rate, setRate] = React.useState(fromNumber(line.rate));
  const n = toNumber(rate);
  const submit = async () => {
    if (rate.trim() && (n === null || n < 0 || n > 10)) throw new Error("Indiquez un pourcentage par an, entre 0 et 10.");
    if (line.kind === "insurance" && n === null) throw new Error("Indiquez les frais du contrat, ou 0 s’il n’y en a pas.");
    if (line.kind === "holding") await save("PATCH", `/api/holdings/${line.id}`, { feeRate: n });
    else await save("PATCH", `/api/portfolios/${line.id}`, line.kind === "insurance" ? { assuranceVie: { ...insurance, fraisGestion: n } } : { feeRate: n });
    toast.success("Frais enregistrés");
  };
  return <FormDialog open onOpenChange={onOpenChange} title={line.kind === "holding" ? line.name : `${line.name} : ${line.portfolio}`} submitLabel="Enregistrer" onSubmit={submit}>
    <Field label="Frais par an" hint={n && n > 0 && n <= 10 ? `Soit ${m.full((line.value * n) / 100)} par an.` : "En pourcentage. Par exemple 0,2 pour un fonds indiciel qui coûte 0,2 % par an."}><AmountInput autoFocus suffix="%" value={rate} onValue={setRate} /></Field></FormDialog>;
}
