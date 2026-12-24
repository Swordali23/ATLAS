"use client";

import { ArrowRight, Check as CheckIcon, CircleCheck, PiggyBank, ScanSearch, type LucideIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { useMoney } from "@/components/privacy";
import { Card, CardHeader } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { fillAmounts, type Check } from "@/lib/checks";
import { errorMessage, save } from "@/lib/client";
import { cn } from "@/lib/utils";

/** Ce qui peut clocher et où économiser, d'après les règles fixes de `lib/checks.ts`. */
export function ChecksCards({ checks, pastMonths }: { checks: Check[]; pastMonths: number }) {
  const verify = checks.filter((c) => c.group === "verify"), economy = checks.filter((c) => c.group === "save");
  return (
    <div className={cn("grid items-start gap-5", economy.length > 0 && "lg:grid-cols-2")}>
      <Group id="a-verifier" title="À vérifier" hint="Doublons, hausses et montants inhabituels, repérés par des règles de calcul." icon={ScanSearch} tone="text-warn" list={verify}
        empty={pastMonths >= 3 ? "Rien d’anormal sur cette période." : "Rien repéré pour l’instant. Avec au moins trois mois d’opérations avant cette période, Atlas saura aussi comparer à vos habitudes."} />
      {economy.length > 0 && <Group title="Où économiser" hint="Des pistes : vous seul savez ce qui vous est utile." icon={PiggyBank} tone="text-primary" list={economy} />}
    </div>
  );
}

function Group({ id, title, hint, icon: Icon, tone, list, empty }: { id?: string; title: string; hint: string; icon: LucideIcon; tone: string; list: Check[]; empty?: string }) {
  const m = useMoney();
  const [busy, setBusy] = React.useState<string | null>(null);
  const mark = async (check: Check, dismissed: boolean) => {
    setBusy(check.id);
    try {
      await save("POST", "/api/checks", { id: check.id, dismissed });
      if (dismissed) toast.success("Noté, ce point ne reviendra plus", { action: { label: "Annuler", onClick: () => void mark(check, false) } });
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };
  return (
    <Card id={id} className="scroll-mt-20 pb-3"><CardHeader title={title} hint={hint} />
      {list.length ? <ul className="px-5 pt-1">{list.map((c) => (
        <li key={c.id} className="flex gap-3 border-b border-line py-3.5 last:border-0"><Icon className={cn("mt-0.5 size-5 shrink-0", tone)} />
          <div className="min-w-0 flex-1"><p className="break-words font-medium">{c.title}</p><p className="text-sm text-muted">{fillAmounts(c, m.full)}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1"><Link href={c.href} className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">{c.action}<ArrowRight className="size-3.5" /></Link>
              <Button size="inline" variant="ghost" className="rounded px-1 text-sm" disabled={busy === c.id} aria-label={`C’est normal : ${c.title}`} onClick={() => mark(c, true)}><CheckIcon />C’est normal</Button></div></div></li>))}</ul>
        : <p className="flex items-start gap-2 px-5 pb-2 pt-3 text-muted"><CircleCheck className="mt-0.5 size-4 shrink-0 text-good" />{empty}</p>}
    </Card>
  );
}
