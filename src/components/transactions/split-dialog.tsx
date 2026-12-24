"use client";

import { Plus, X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { CategoryPicker } from "@/components/category-picker";
import { useMoney } from "@/components/privacy";
import { ErrorState, Skeleton } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, FormDialog } from "@/components/ui/dialog";
import { AmountInput, Field, fromNumber, toNumber } from "@/components/ui/fields";
import { api, save } from "@/lib/client";
import { round2, sum } from "@/lib/money";
import { plural } from "@/lib/text";
import type { TxDto } from "@/lib/server/queries";
import { cn } from "@/lib/utils";

interface Split { total: number; currency: string; kind: "expense" | "income"; parts: { id: string; category: string; amount: number }[] }

/** Un paiement, plusieurs catégories : un ticket avec des courses et des vêtements, par exemple. */
export function SplitDialog({ tx, onOpenChange }: { tx: TxDto; onOpenChange: (v: boolean) => void }) {
  // Lecture directe, sans `useApi` : une répartition gardée en mémoire serait périmée et écraserait la bonne.
  const [ready, setReady] = React.useState<Split | null>(null);
  const [error, setError] = React.useState<Error | null>(null);
  const read = React.useCallback(() => api<Split>("GET", `/api/transactions/${tx.id}/split`).then(setReady, setError), [tx.id]);
  React.useEffect(() => { void read(); }, [read]);
  if (ready) return <Form tx={tx} split={ready} onOpenChange={onOpenChange} />;
  return <Dialog open onOpenChange={onOpenChange} title="Répartir le paiement"><DialogBody>{error ? <ErrorState error={error} retry={() => { setError(null); void read(); }} /> : <Skeleton className="h-40 rounded-xl" />}</DialogBody></Dialog>;
}

function Form({ tx, split: { total, currency, kind, parts }, onOpenChange }: { tx: TxDto; split: Split; onOpenChange: (v: boolean) => void }) {
  const m = useMoney();
  const next = React.useRef(0);
  const row = (category = "", amount = "") => ({ id: next.current++, part: undefined as string | undefined, category, amount });
  const [main, setMain] = React.useState(parts[0].category);
  const [others, setOthers] = React.useState(() => (parts.length > 1 ? parts.slice(1).map((p, i) => ({ id: -1 - i, part: p.id as string | undefined, category: p.category, amount: fromNumber(p.amount) })) : [{ id: -1, part: undefined, category: "", amount: "" }]));
  const [tried, setTried] = React.useState(false);
  const set = (id: number, change: { category?: string; amount?: string }) => setOthers((l) => l.map((o) => (o.id === id ? { ...o, ...change } : o)));

  const filled = others.filter((o) => o.category || o.amount.trim());
  const rest = round2(total - sum(filled.map((o) => toNumber(o.amount) ?? 0)));
  const missing = (o: { category: string; amount: string }) => !o.category || !((toNumber(o.amount) ?? 0) > 0);
  const names = [main, ...filled.map((o) => o.category)].filter(Boolean);
  const problem = rest <= 0 ? "Les autres parties dépassent le montant payé." : new Set(names).size < names.length ? "Une catégorie est choisie deux fois : réunissez les deux montants." : null;

  const submit = async () => {
    setTried(true);
    if (filled.some(missing)) throw new Error("Choisissez une catégorie et un montant pour chaque partie.");
    if (problem) throw new Error(problem);
    if (!filled.length && parts.length < 2) throw new Error("Ajoutez au moins une partie avec son montant.");
    await save("PUT", `/api/transactions/${tx.id}/split`, { parts: [{ id: parts[0].id, category: main, amount: rest }, ...filled.map((o) => ({ id: o.part, category: o.category, amount: round2(toNumber(o.amount)!) }))] });
    toast.success(filled.length ? `Paiement réparti en ${plural(filled.length + 1, "catégorie")}` : "Le paiement est de nouveau d’un seul bloc");
  };

  return (
    <FormDialog open onOpenChange={onOpenChange} title="Répartir le paiement" description={`${tx.description}, ${m.full(total, currency)}`} submitLabel="Enregistrer" onSubmit={submit}>
      <div className="space-y-3">
        {others.map((o, i) => (
          <div key={o.id} className="grid grid-cols-[minmax(0,1fr)_7.5rem_auto] items-start gap-2">
            <Field label={i ? `Catégorie ${i + 1}` : "Mettre dans"} className={cn(i > 0 && "[&_label]:sr-only")}><CategoryPicker kind={kind} value={o.category} onChange={(category) => set(o.id, { category })} /></Field>
            <Field label={i ? `Montant ${i + 1}` : "Montant"} className={cn(i > 0 && "[&_label]:sr-only")}><AmountInput value={o.amount} onValue={(amount) => set(o.id, { amount })} placeholder="0,00" aria-invalid={(tried && filled.includes(o) && missing(o)) || undefined} /></Field>
            <Button variant="ghost" size="icon" className={cn(i === 0 && "mt-[1.625rem]")} aria-label={`Retirer la partie ${i + 1}`} onClick={() => setOthers((l) => l.filter((x) => x.id !== o.id))}><X /></Button>
          </div>
        ))}
        {others.length < 9 && <Button variant="ghost" size="sm" onClick={() => setOthers((l) => [...l, row()])}><Plus />Ajouter une partie</Button>}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4 border-t border-line pt-4">
        <Field label="Le reste va dans"><CategoryPicker kind={kind} value={main} onChange={setMain} /></Field>
        <p className={cn("num pb-2 text-lg font-semibold", rest <= 0 && "text-bad")} aria-live="polite">{m.full(rest, currency)}</p>
      </div>
      {problem && <p className="text-sm text-bad" role="alert">{problem}</p>}
    </FormDialog>
  );
}
