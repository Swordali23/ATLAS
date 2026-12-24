"use client";

import { Sparkles } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { IconTile } from "@/components/icon";
import { useMoney } from "@/components/privacy";
import { Meter } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/dialog";
import { AmountInput, Field, fromNumber, toNumber } from "@/components/ui/fields";
import { save } from "@/lib/client";
import { formatMonth } from "@/lib/dates";
import { round2, sum } from "@/lib/money";
import type { BudgetDto } from "@/lib/server/queries";
import { cn } from "@/lib/utils";

/** Répartit le revenu du mois entre les catégories, avec le reste à répartir toujours visible. */
export function AllocateDialog({ open, onOpenChange, budget }: { open: boolean; onOpenChange: (v: boolean) => void; budget: BudgetDto }) {
  return open ? <Form onOpenChange={onOpenChange} budget={budget} /> : null;
}

function Form({ onOpenChange, budget }: { onOpenChange: (v: boolean) => void; budget: BudgetDto }) {
  const m = useMoney();
  const items = budget.items.filter((c) => (!c.isArchived || c.budget > 0) && (!c.isNeutral || c.slug === "Épargne"));
  const first = budget.allocated === 0;
  const [income, setIncome] = React.useState(fromNumber(Math.round(Math.max(budget.income, budget.averageIncome)) || null));
  const [values, setValues] = React.useState<Record<string, string>>(() => Object.fromEntries(items.map((c) => [c.id, fromNumber((first ? c.suggestion : c.budget) || null)])));
  const total = sum(items.map((c) => Math.max(0, toNumber(values[c.id] ?? "") ?? 0)));
  const base = toNumber(income) ?? 0;
  const rest = round2(base - total);
  const suggest = () => setValues(Object.fromEntries(items.map((c) => [c.id, c.suggestion ? fromNumber(c.suggestion) : values[c.id] ?? ""])));
  const submit = async () => {
    const changed = items.map((c) => ({ categoryId: c.id, amount: values[c.id]?.trim() ? toNumber(values[c.id]) : 0, before: c.budget, name: c.name }));
    const bad = changed.find((c) => c.amount === null || c.amount < 0);
    if (bad) throw new Error(`Le montant de « ${bad.name} » n’est pas lisible.`);
    const list = changed.filter((c) => c.amount !== c.before).map((c) => ({ categoryId: c.categoryId, amount: c.amount! }));
    if (list.length) await save("PUT", "/api/budget", { month: budget.month, scope: "from", items: list });
    toast.success("Budget enregistré");
  };
  return (
    <FormDialog open onOpenChange={onOpenChange} title="Répartir mon budget" description={`Appliqué à partir de ${formatMonth(budget.month).toLowerCase()}, jusqu’au prochain changement.`} submitLabel="Enregistrer le budget" onSubmit={submit} className="sm:max-w-xl">
      <div className="sticky -top-4 z-10 -mx-5 -mt-4 space-y-3 border-b border-line bg-surface px-5 py-4 sm:-mx-6 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <Field label="Revenu du mois" className="w-40"><AmountInput value={income} onValue={setIncome} placeholder="0" /></Field>
          <p className="text-right"><span className="block text-sm text-muted">{rest < 0 ? "Vous dépassez de" : "Reste à répartir"}</span><span className={cn("num text-2xl font-semibold", rest < 0 && "text-bad")}>{m.round(Math.abs(rest))}</span></p>
        </div>
        <Meter label="Part du revenu répartie" value={total} max={base} tone={rest < 0 ? "over" : "ok"} />
      </div>
      {budget.hasHistory && <Button variant="soft" size="sm" onClick={suggest}><Sparkles />Reprendre mes moyennes, arrondies</Button>}
      <ul className="space-y-1">
        {items.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-1">
            <IconTile icon={c.icon} color={c.color} />
            <label htmlFor={`b-${c.id}`} className="min-w-0 flex-1 truncate font-medium">{c.name}{c.average > 0 && <span className="block text-sm font-normal text-muted">Moyenne : {m.round(c.average)}</span>}</label>
            <div className="w-32"><AmountInput id={`b-${c.id}`} value={values[c.id] ?? ""} onValue={(v) => setValues((s) => ({ ...s, [c.id]: v }))} placeholder="0" className="text-right" /></div>
          </li>
        ))}
      </ul>
    </FormDialog>
  );
}
