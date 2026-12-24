"use client";

import { ArrowDown, ArrowUp, DatabaseBackup, Download, FileSpreadsheet, Monitor, Moon, Plus, Search, Sun, Trash2, Upload } from "lucide-react";
import { useTheme } from "next-themes";
import * as React from "react";
import { toast } from "sonner";
import { CategoryDialog } from "@/components/budget/category-dialog";
import { useCategories } from "@/components/category-picker";
import { IconTile } from "@/components/icon";
import { Page } from "@/components/layout/page";
import { usePrivacy } from "@/components/privacy";
import { Badge, Card, CardHeader, Segmented, Skeleton, SwitchRow } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { FormDialog, useConfirm } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/fields";
import { errorMessage, save, useApi } from "@/lib/client";
import { normalize, plural } from "@/lib/text";
import type { CategoryDto } from "@/lib/server/queries";

const noop = () => () => {};
export function SettingsPage() {
  return <Page title="Réglages"><Appearance /><Categories /><Rules /><Data /></Page>;
}

function Appearance() {
  const { theme, setTheme } = useTheme();
  const mounted = React.useSyncExternalStore(noop, () => true, () => false);
  const { hidden, toggle } = usePrivacy();
  return (
    <Card className="p-5"><h2 className="text-lg font-semibold">Affichage</h2>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><span className="font-medium">Thème</span>{mounted ? <Segmented label="Thème" value={theme ?? "system"} onChange={setTheme} options={[{ value: "system", label: <span className="flex items-center gap-2"><Monitor className="hidden size-4 sm:block" />Automatique</span> }, { value: "light", label: <span className="flex items-center gap-2"><Sun className="hidden size-4 sm:block" />Clair</span> }, { value: "dark", label: <span className="flex items-center gap-2"><Moon className="hidden size-4 sm:block" />Sombre</span> }]} /> : <Skeleton className="h-11 w-72" />}</div>
      <div className="mt-4"><SwitchRow label="Masquer les montants" hint="Pratique quand quelqu’un regarde votre écran." checked={hidden} onChange={toggle} /></div></Card>
  );
}

function Categories() {
  const { all, loaded } = useCategories();
  const [kind, setKind] = React.useState<"expense" | "income">("expense");
  const [dialog, setDialog] = React.useState<{ category: CategoryDto | null } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const list = all.filter((c) => c.kind === kind);
  const shown = list.filter((c) => !c.isArchived), archived = list.filter((c) => c.isArchived);
  const move = async (i: number, d: number) => {
    const ids = shown.map((c) => c.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    setBusy(true);
    try { await save("POST", "/api/categories/order", { ids: [...ids, ...archived.map((c) => c.id)] }); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Card id="categories" className="scroll-mt-20 pb-3"><CardHeader title="Catégories" hint="Renommer une catégorie met à jour toutes ses opérations."><Button size="sm" onClick={() => setDialog({ category: null })}><Plus />Nouvelle catégorie</Button></CardHeader>
      <div className="px-5 pt-3"><Segmented size="sm" label="Type de catégorie" value={kind} onChange={setKind} options={[{ value: "expense", label: "Dépenses" }, { value: "income", label: "Revenus" }]} /></div>
      {!loaded ? <Skeleton className="m-5 h-64" /> : <ul className="grid px-2 pt-2 md:grid-cols-2 md:gap-x-4">{[...shown, ...archived].map((c) => { const i = shown.indexOf(c); return (
        <li key={c.id} className="group flex items-center gap-1 rounded-xl px-1 hover:bg-sunken/60"><button type="button" onClick={() => setDialog({ category: c })} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 text-left"><IconTile icon={c.icon} color={c.color} /><span className="truncate font-medium">{c.name}</span>{c.isArchived && <Badge>Masquée</Badge>}{c.isNeutral && <Badge>Hors budget</Badge>}</button>
          {i >= 0 && <span className="flex transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"><Button size="icon-sm" variant="ghost" disabled={busy || i === 0} aria-label={`Monter ${c.name}`} onClick={() => move(i, -1)}><ArrowUp /></Button><Button size="icon-sm" variant="ghost" disabled={busy || i === shown.length - 1} aria-label={`Descendre ${c.name}`} onClick={() => move(i, 1)}><ArrowDown /></Button></span>}</li>); })}</ul>}
      {dialog && <CategoryDialog open onOpenChange={() => setDialog(null)} category={dialog.category} kind={kind} />}
    </Card>
  );
}

function Rules() {
  const { data } = useApi<{ id: string; pattern: string; kind: string; category: string }[]>("/api/rules");
  const { find } = useCategories();
  const [q, setQ] = React.useState("");
  if (!data?.length) return null;
  const shown = data.filter((r) => normalize(`${r.pattern} ${r.category}`).includes(normalize(q)));
  const remove = async (id: string) => { try { await save("DELETE", `/api/rules/${id}`); } catch (e) { toast.error(errorMessage(e)); } };
  return (
    <Card className="pb-3"><CardHeader title="Ce qu’Atlas a retenu" hint={`${plural(data.length, "commerçant classé", "commerçants classés")} automatiquement au prochain import.`} />
      {data.length > 10 && <div className="relative mx-5 mt-3"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" /><Input type="search" className="pl-9" placeholder="Rechercher" aria-label="Rechercher un commerçant" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      <ul className="max-h-96 overflow-y-auto px-2 pt-2">{shown.map((r) => { const c = find(r.category, r.kind); return <li key={r.id} className="flex items-center gap-3 rounded-xl px-3 py-1.5 hover:bg-sunken/60"><span className="min-w-0 flex-1 truncate first-letter:uppercase">{r.pattern}</span><span className="flex min-w-0 items-center gap-2 text-sm"><IconTile size="sm" icon={c?.icon ?? "tag"} color={c?.color ?? "gray"} /><span className="truncate">{r.category}</span></span><Button size="icon-sm" variant="ghost" aria-label={`Oublier ${r.pattern}`} onClick={() => remove(r.id)}><Trash2 /></Button></li>; })}</ul></Card>
  );
}

function Data() {
  const confirm = useConfirm();
  const input = React.useRef<HTMLInputElement>(null);
  const [wipe, setWipe] = React.useState(false);
  const restore = async (file: File) => {
    let json: unknown;
    try { json = JSON.parse(await file.text()); } catch { toast.error("Ce fichier n’est pas une sauvegarde Atlas."); return; }
    confirm({ title: "Remplacer toutes vos données ?", text: `Le contenu de « ${file.name} » remplacera ce qui est dans Atlas. Une copie de vos données actuelles est gardée dans le dossier « backups ».`, action: "Remplacer", run: async () => { const r = await save<{ accounts: number; transactions: number }>("POST", "/api/backup", json); toast.success("Sauvegarde restaurée", { description: `${plural(r.accounts, "compte")} et ${plural(r.transactions, "opération")}.` }); } });
  };
  const rows: { title: string; text: string; action: React.ReactNode }[] = [
    { title: "Sauvegarder", text: "Un fichier avec tout Atlas, à ranger où vous voulez.", action: <Button asChild variant="secondary"><a href="/api/backup" download><Download />Télécharger</a></Button> },
    { title: "Exporter les opérations", text: "Un tableau CSV, lisible dans Excel.", action: <Button asChild variant="secondary"><a href="/api/backup?format=csv" download><FileSpreadsheet />Exporter</a></Button> },
    { title: "Restaurer", text: "Reprend une sauvegarde d’Atlas, y compris celles de l’ancienne version.", action: <Button variant="secondary" onClick={() => input.current?.click()}><Upload />Choisir un fichier</Button> },
    { title: "Tout effacer", text: "Remet Atlas à zéro.", action: <Button variant="secondary" className="text-bad" onClick={() => setWipe(true)}><Trash2 />Effacer</Button> },
  ];
  return (
    <Card className="pb-2"><CardHeader title="Vos données" hint={<span className="flex items-start gap-2"><DatabaseBackup className="mt-0.5 size-4 shrink-0" />Tout est enregistré sur cet ordinateur. Atlas en garde aussi une copie automatique à chaque lancement.</span>} />
      <ul className="divide-y divide-line px-5 pt-2">{rows.map((r) => <li key={r.title} className="flex flex-wrap items-center justify-between gap-3 py-3.5"><div><p className="font-medium">{r.title}</p><p className="text-sm text-muted">{r.text}</p></div>{r.action}</li>)}</ul>
      <input ref={input} type="file" accept=".json,application/json" className="hidden" aria-label="Fichier de sauvegarde" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void restore(f); }} />
      {wipe && <WipeDialog onOpenChange={setWipe} />}
    </Card>
  );
}

function WipeDialog({ onOpenChange }: { onOpenChange: (v: boolean) => void }) {
  const [text, setText] = React.useState("");
  return (
    <FormDialog open onOpenChange={onOpenChange} title="Effacer toutes les données ?" description="Comptes, opérations, budgets et placements seront supprimés. Une copie est gardée dans le dossier « backups »." submitLabel="Tout effacer" canSubmit={text.trim().toUpperCase() === "EFFACER"} onSubmit={async () => { await save("DELETE", "/api/backup", { confirm: "EFFACER" }); toast.success("Atlas est remis à zéro"); }}>
      <Field label="Écrivez EFFACER pour confirmer"><Input autoFocus value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" /></Field>
    </FormDialog>
  );
}
