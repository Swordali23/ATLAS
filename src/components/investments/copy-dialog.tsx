"use client";

import { ClipboardCopy } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { usePrivacy } from "@/components/privacy";
import { Notice, SwitchRow } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/fields";
import { today } from "@/lib/dates";
import type { InvestmentsDto } from "@/lib/server/wealth";
import { investmentsSummary } from "@/lib/summary";
import { PORTFOLIO_LABELS } from "./dialogs";

/** Résumé à coller dans Claude. Atlas n'envoie rien : la personne voit le texte et le copie elle-même. */
export function CopyDialog({ data, onOpenChange }: { data: InvestmentsDto; onOpenChange: (v: boolean) => void }) {
  const { hidden } = usePrivacy();
  const [amounts, setAmounts] = React.useState(!hidden);
  const [failed, setFailed] = React.useState(false);
  const box = React.useRef<HTMLTextAreaElement>(null);
  const text = investmentsSummary(data, { today: today(), amounts, labels: PORTFOLIO_LABELS });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Résumé copié", { description: "Collez-le dans une conversation avec Claude." });
      onOpenChange(false);
    } catch { setFailed(true); box.current?.select(); }
  };
  return (
    <Dialog open onOpenChange={onOpenChange} title="Copier pour Claude" description="Collez ce résumé dans l’application Claude pour lui poser vos questions." className="sm:max-w-2xl">
      <DialogBody>
        <SwitchRow label="Inclure les montants" hint="Sinon, seulement les pourcentages et les cours." checked={amounts} onChange={setAmounts} />
        <Field label="Ce qui sera copié" hint="Atlas n’envoie rien : ce texte ne part que si vous le collez quelque part."><Textarea ref={box} readOnly rows={12} value={text} className="font-mono text-xs" /></Field>
        {failed && <Notice tone="warn"><span role="alert">Votre navigateur bloque la copie. Le texte est sélectionné : faites Ctrl C.</span></Notice>}
      </DialogBody>
      <DialogFooter><Button variant="secondary" onClick={() => onOpenChange(false)}>Annuler</Button><Button onClick={copy}><ClipboardCopy />Copier</Button></DialogFooter>
    </Dialog>
  );
}
