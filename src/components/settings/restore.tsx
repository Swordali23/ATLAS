"use client";

import { History } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { ErrorState, Skeleton } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, useConfirm } from "@/components/ui/dialog";
import { errorMessage, save, useApi } from "@/lib/client";
import { formatDayHeading, today } from "@/lib/dates";
import { plural } from "@/lib/text";

interface Restored { accounts: number; transactions: number }
const done = (r: Restored) => toast.success("Vos données sont de retour", { description: `${plural(r.accounts, "compte")} et ${plural(r.transactions, "opération")}.` });
const WARNING = "Une copie de vos données actuelles est gardée avant.";

/** Bouton qui reprend une sauvegarde (.json) ou une base Atlas (.db). `empty` : rien à remplacer, donc rien à confirmer. */
export function RestoreButton({ empty, children, ...props }: Omit<React.ComponentProps<typeof Button>, "onClick"> & { empty?: boolean }) {
  const confirm = useConfirm();
  const input = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  const read = async (file: File) => {
    const database = (await file.slice(0, 15).text()) === "SQLite format 3";
    let json: unknown;
    if (!database) try { json = JSON.parse(await file.text()); } catch { toast.error("Ce fichier n’est pas une sauvegarde Atlas."); return; }
    const run = async () => done(database ? await save<Restored>("POST", "/api/backup/database", file) : await save<Restored>("POST", "/api/backup", json));
    if (!empty) return confirm({ title: "Remplacer toutes vos données ?", text: `Le contenu de « ${file.name} » remplacera ce qui est dans Atlas. ${WARNING}`, action: "Remplacer", run });
    setBusy(true);
    try { await run(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <><Button variant="secondary" pending={busy} {...props} onClick={() => input.current?.click()}>{children}</Button>
      <input ref={input} type="file" accept=".json,.db,application/json" className="hidden" aria-label="Fichier de sauvegarde" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void read(f); }} /></>
  );
}

const time = (iso: string) => { const d = new Date(iso); return `${formatDayHeading(today(d))} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`; };

/** Copies faites toutes seules à chaque lancement et avant chaque remplacement. */
export function CopiesDialog({ onOpenChange }: { onOpenChange: (v: boolean) => void }) {
  const { data, error, mutate } = useApi<{ name: string; before: boolean; savedAt: string }[]>("/api/backup/copies");
  const confirm = useConfirm();
  const pick = (name: string, when: string) => confirm({ title: "Revenir à cette copie ?", text: `Atlas reprendra vos données telles qu’elles étaient : ${when.toLowerCase()}. ${WARNING}`, action: "Revenir à cette copie", run: async () => { done(await save<Restored>("POST", "/api/backup/copies", { name })); onOpenChange(false); } });
  return (
    <Dialog open onOpenChange={onOpenChange} title="Copies automatiques" description="Une à chaque lancement, si quelque chose a changé, et une avant chaque remplacement.">
      <DialogBody className="px-3 sm:px-4">
        {error && !data ? <ErrorState error={error} retry={() => mutate()} /> : !data ? <Skeleton className="h-40 rounded-xl" /> : !data.length ? <p className="px-2 py-6 text-center text-muted">Pas encore de copie. La première sera faite au prochain lancement.</p>
          : <ul>{data.map((c) => <li key={c.name} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-sunken/60"><History className="size-[18px] shrink-0 text-muted" /><span className="min-w-0 flex-1">{time(c.savedAt)}{c.before && <span className="block text-sm text-muted">Avant un remplacement ou un effacement</span>}</span><Button size="sm" variant="secondary" aria-label={`Reprendre la copie : ${time(c.savedAt)}`} onClick={() => pick(c.name, time(c.savedAt))}>Reprendre</Button></li>)}</ul>}
      </DialogBody>
    </Dialog>
  );
}
