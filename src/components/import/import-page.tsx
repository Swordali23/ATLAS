"use client";

import { ArrowLeft, Check, CircleAlert, CircleCheck, Copy, FileSpreadsheet, FileUp, Lock, Tag, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { CategoryPicker, useCategories } from "@/components/category-picker";
import { IconTile } from "@/components/icon";
import { Page } from "@/components/layout/page";
import { Money, useMoney } from "@/components/privacy";
import { Badge, Card, CardHeader, Checkbox, Notice, Segmented, Skeleton, Tip } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/dialog";
import { AmountInput, Field, fromNumber, Input, Select, toNumber } from "@/components/ui/fields";
import { api, errorMessage, refresh, save, useApi } from "@/lib/client";
import { formatDay, formatDayShort, formatPeriod } from "@/lib/dates";
import { accountFor, closingBalance, merchantKey, readStatement, savingsName, type Cell, type ColumnMapping, type PdfStatement, type Statement, type StatementRow } from "@/lib/import";
import { round2, sum } from "@/lib/money";
import { plural } from "@/lib/text";
import type { AccountDto } from "@/lib/server/wealth";
import { cn } from "@/lib/utils";
import { MappingEditor } from "./mapping-editor";
import { readFile } from "./read-file";

interface Row extends StatementRow { description: string; category: string; guessed: "learned" | "keyword" | "none"; duplicate: boolean; similar: string | null; include: boolean; edited?: boolean; refund?: boolean; livret: string | null }
interface Loaded { name: string; table: Cell[][]; statement: Statement; format: string; pdf?: PdfStatement[] }
interface SavedMapping { mapping: ColumnMapping; headerIndex: number }
const mappingKey = (format: string) => `mapping:${format}`.slice(0, 2000);
interface Batch { id: string; fileName: string; count: number; periodStart: string; periodEnd: string; createdAt: string; account: { name: string } }

const NEW = "__new__";
const usual = (list: AccountDto[]) => list.find((a) => a.type === "checking")?.id ?? list[0]?.id ?? NEW;
const kindOf = (r: { amount: number }) => (r.amount < 0 ? "expense" as const : "income" as const);

export function ImportPage() {
  const router = useRouter();
  const { data: accounts } = useApi<AccountDto[]>("/api/accounts");
  const [files, setFiles] = React.useState<Loaded[]>([]);
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [mapping, setMapping] = React.useState<number | null>(null);
  const [accountChoice, setAccount] = React.useState("");
  const [newName, setNewName] = React.useState("Compte courant");
  const account = accountChoice || (accounts ? usual(accounts) : "");

  /** Demande au serveur catégories et doublons pour ces lignes. */
  const prepare = async (loaded: Loaded[], accountId: string, keep: Row[] = []) => {
    const all = loaded.flatMap((l) => l.statement.rows);
    if (!all.length) { setRows(null); return; }
    const info = await api<Pick<Row, "description" | "category" | "duplicate" | "similar" | "refund" | "livret">[] & { source: Row["guessed"] }[]>("POST", "/api/import/preview", { accountId: accountId === NEW ? null : accountId, rows: all.map(({ date, label, details, amount }) => ({ date, label, details, amount })) });
    // Même relevé, autre compte : les corrections déjà faites restent.
    const same = keep.length === all.length;
    setRows(all.map((r, i) => {
      const old = same ? keep[i] : undefined, auto = !info[i].duplicate && !info[i].similar;
      const chosen = old && old.include !== (!old.duplicate && !old.similar);
      return { ...r, description: old?.edited ? old.description : info[i].description, category: old?.edited ? old.category : info[i].category, edited: old?.edited, refund: old?.edited ? old.refund : info[i].refund, guessed: info[i].source, duplicate: info[i].duplicate, similar: info[i].similar, livret: info[i].livret, include: chosen ? old.include : auto };
    }));
  };

  const run = async (fn: () => Promise<void>) => { setBusy(true); setError(null); try { await fn(); } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); } };

  /** Compte qui va avec la partie choisie d'un PDF : celui du même nom, ou un nouveau. */
  const target = async (l: Loaded) => {
    const found = accountFor(l.pdf!.find((x) => x.table === l.table)?.name ?? "", accounts ?? (await api<AccountDto[]>("GET", "/api/accounts")));
    setAccount(found.id ?? NEW); setNewName(found.name);
    return found.id ?? NEW;
  };

  const open = (list: FileList | File[]) => run(async () => {
    const loaded: Loaded[] = [];
    for (const file of [...list]) {
      const { table, pdf } = await readFile(file);
      let statement = readStatement(table);
      // Correspondance déjà corrigée à la main pour ce même format.
      const format = statement.signature;
      const { value: saved } = await api<{ value: SavedMapping | null }>("GET", `/api/settings?key=${encodeURIComponent(mappingKey(format))}`);
      if (saved) statement = readStatement(table, saved.mapping, saved.headerIndex);
      loaded.push({ name: file.name, table, statement, format, pdf });
    }
    setFiles(loaded);
    const broken = loaded.findIndex((l) => !l.statement.rows.length);
    setMapping(broken >= 0 ? broken : null);
    // Fichier déposé avant l'arrivée de la liste des comptes : on la demande.
    const several = loaded.length === 1 && (loaded[0].pdf?.length ?? 0) > 1;
    if (broken < 0) await prepare(loaded, several ? await target(loaded[0]) : account || usual(await api<AccountDto[]>("GET", "/api/accounts"))); else setRows(null);
  });

  /** Un PDF de plusieurs comptes : on importe celui que l'on choisit. */
  const changeSection = (file: number, section: number) => run(async () => {
    const next = files.map((l, i) => { if (i !== file) return l; const table = l.pdf![section].table; return { ...l, table, statement: readStatement(table) }; });
    setFiles(next);
    await prepare(next, await target(next[file]));
  });

  const changeAccount = (id: string) => { setAccount(id); if (files.length) void run(() => prepare(files, id, rows ?? [])); };
  const reset = () => { setFiles([]); setRows(null); setMapping(null); setError(null); };

  const applyMapping = (m: ColumnMapping, headerIndex: number) => run(async () => {
    const i = mapping!;
    const statement = readStatement(files[i].table, m, headerIndex);
    if (!statement.rows.length) throw new Error("Avec ces colonnes, aucune opération n’est lisible. Vérifiez la date et le montant.");
    await api("PUT", "/api/settings", { key: mappingKey(files[i].format), value: { mapping: m, headerIndex } satisfies SavedMapping });
    const next = files.map((l, k) => (k === i ? { ...l, statement } : l));
    setFiles(next);
    const broken = next.findIndex((l) => !l.statement.rows.length);
    setMapping(broken >= 0 ? broken : null);
    if (broken < 0) await prepare(next, account);
  });

  if (!files.length) return <Page title="Importer un relevé" intro="Déposez l’export de votre banque, Atlas s’occupe du reste."><DropZone onFiles={open} busy={busy} error={error} /><History /></Page>;

  return (
    <Page title="Vérifier l’import" intro={files.map((f) => f.name).join(", ")} actions={<Button variant="secondary" onClick={reset}><ArrowLeft />Autre fichier</Button>}>
      {error && <Notice tone="bad" icon={CircleAlert}><span role="alert">{error}</span></Notice>}
      {mapping !== null && files.length > 1 && <Field label="Fichier à corriger" className="max-w-sm"><Select value={String(mapping)} onChange={(v) => setMapping(Number(v))} options={files.map((l, i) => ({ value: String(i), label: l.name, hint: plural(l.statement.rows.length, "opération lue", "opérations lues") }))} /></Field>}
      {mapping === null && rows && files.map((f, i) => (f.pdf && f.pdf.length > 1 ? <Card key={`compte-${i}`} className="p-5"><Field label="Ce relevé réunit plusieurs comptes. Lequel importer ?" hint="Importez ensuite le même fichier pour les autres."><Select value={String(f.pdf.findIndex((x) => x.table === f.table))} onChange={(v) => void changeSection(i, Number(v))} options={f.pdf.map((x, k) => ({ value: String(k), label: x.name || `Compte ${k + 1}`, hint: plural(x.count, "opération") }))} /></Field></Card> : null))}
      {mapping !== null ? <MappingEditor key={mapping} file={files[mapping].name} table={files[mapping].table} statement={files[mapping].statement} busy={busy} onApply={applyMapping} onCancel={files[mapping].statement.rows.length ? () => setMapping(null) : undefined} />
        : !rows ? <Skeleton className="h-96 rounded-2xl" />
        : <Review key={files.map((f) => f.pdf?.findIndex((x) => x.table === f.table) ?? 0).join()} {...{ rows, files, accounts: accounts ?? [], account, newName, setNewName, busy }} setRows={(fn) => setRows((r) => (r ? fn(r) : r))} onAccount={changeAccount} onColumns={() => setMapping(0)}
            onImport={(balance, linked) => run(async () => {
              const chosen = rows.filter((r) => r.include);
              let accountId = account;
              if (account === NEW) { if (!newName.trim()) throw new Error("Donnez un nom au compte."); accountId = (await api<{ id: string }>("POST", "/api/accounts", { name: newName.trim(), type: savingsName(newName) ? "savings" : "checking" })).id; setAccount(accountId); }
              const r = await api<{ imported: number; from: string; to: string }>("POST", "/api/import", { accountId, fileName: files.map((f) => f.name).join(", ").slice(0, 300), balance, rows: chosen.map((c) => ({ date: c.date, description: c.description.trim() || c.label.slice(0, 200), rawLabel: c.label.slice(0, 1000), category: c.category, amount: c.amount, refund: !!c.refund, livret: linked(c) })) });
              await refresh();
              toast.success(`${plural(r.imported, "opération importée", "opérations importées")}`);
              router.push(`/bilan?du=${r.from}&au=${r.to}&import=1`);
            })} />}
    </Page>
  );
}

function DropZone({ onFiles, busy, error }: { onFiles: (f: FileList) => void; busy: boolean; error: string | null }) {
  const [over, setOver] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null);
  return (
    <Card className={cn("border-2 border-dashed p-6 transition-colors sm:p-12", over ? "border-primary bg-primary-soft" : "border-line-strong/50")} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files); }}>
      <div className="flex flex-col items-center text-center">
        <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary"><FileSpreadsheet className="size-7" /></span>
        <h2 className="text-xl font-semibold">Déposez votre relevé ici</h2>
        <p className="mt-1 max-w-md text-muted">Fichier CSV, Excel (.xlsx), OFX, QIF ou PDF, de n’importe quelle banque et sur la période de votre choix. Plusieurs fichiers du même compte à la fois, c’est possible.</p>
        <Button size="lg" className="mt-6" pending={busy} onClick={() => input.current?.click()}><FileUp />Choisir un fichier</Button>
        <input ref={input} type="file" multiple accept=".csv,.tsv,.txt,.xlsx,.xls,.ofx,.qfx,.qif,.pdf" className="hidden" aria-label="Fichier de relevé" onChange={(e) => { if (e.target.files?.length) onFiles(e.target.files); e.target.value = ""; }} />
        {error && <Notice tone="bad" icon={CircleAlert} className="mt-5 max-w-lg text-left"><span role="alert">{error}</span></Notice>}
        <p className="mt-6 flex items-center gap-2 text-sm text-muted"><Lock className="size-4 shrink-0" />Le fichier est lu sur votre ordinateur et n’est envoyé nulle part.</p>
      </div>
    </Card>
  );
}

function History() {
  const { data } = useApi<Batch[]>("/api/imports");
  const confirm = useConfirm();
  if (!data?.length) return null;
  return (
    <Card><CardHeader title="Imports précédents" hint="Un import peut être annulé à tout moment." />
      <ul className="px-2 py-3">{data.map((b) => (
        <li key={b.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-sunken/60"><span className="min-w-0 flex-1"><Link href={`/bilan?du=${b.periodStart}&au=${b.periodEnd}`} className="block truncate font-medium underline-offset-4 hover:underline">{formatPeriod(b.periodStart, b.periodEnd)}</Link><span className="block truncate text-sm text-muted">{plural(b.count, "opération")} sur {b.account.name}, le {formatDay(b.createdAt)}. {b.fileName}</span></span>
          <Button size="sm" variant="ghost" aria-label={`Annuler l’import de ${b.fileName}`} onClick={() => confirm({ title: "Annuler cet import ?", text: `Les opérations de « ${b.fileName} » seront supprimées et le solde de ${b.account.name} rétabli.`, action: "Annuler l’import", run: async () => { await save("DELETE", `/api/imports/${b.id}`); toast.success("Import annulé"); } })}><Undo2 /><span className="hidden sm:inline">Annuler</span></Button></li>))}</ul>
    </Card>
  );
}

type View = "all" | "unsorted" | "skipped";
type BalanceMode = "add" | "keep" | "set";

function Review({ rows, setRows, files, accounts, account, newName, setNewName, busy, onAccount, onColumns, onImport }: {
  rows: Row[]; setRows: (fn: (r: Row[]) => Row[]) => void; files: Loaded[]; accounts: AccountDto[]; account: string; newName: string; setNewName: (v: string) => void; busy: boolean;
  onAccount: (id: string) => void; onColumns: () => void; onImport: (balance: { mode: "add" | "keep" } | { mode: "set"; value: number }, linked: (r: Row) => string | null) => void;
}) {
  const { find } = useCategories();
  const m = useMoney();
  const [view, setView] = React.useState<View>("all");
  const [limit, setLimit] = React.useState(150);
  const isUnsorted = (r: Row) => r.include && r.category === "Autre";
  const isSkipped = (r: Row) => r.duplicate || !!r.similar;
  const chosen = rows.filter((r) => r.include);
  const unsorted = rows.filter(isUnsorted).length, skipped = rows.filter(isSkipped).length;
  // Une ligne qu'on vient de classer reste visible dans « À classer ».
  const shown = rows.map((r, i) => ({ r, i })).filter(({ r }) => (view === "all" ? true : view === "unsorted" ? isUnsorted(r) || (r.include && r.edited) : isSkipped(r)));
  const dates = (chosen.length ? chosen : rows).map((r) => r.date).sort();
  const neutral = (r: Row) => !!find(r.category, r.refund ? "expense" : kindOf(r))?.isNeutral;
  const spent = sum(chosen.filter((r) => (r.amount < 0 || r.refund) && !neutral(r)).map((r) => -r.amount)), earned = sum(chosen.filter((r) => r.amount > 0 && !r.refund && !neutral(r)).map((r) => r.amount));
  const ignored = files.flatMap((f) => f.statement.ignored.map((i) => ({ ...i, file: f.name })));
  const foreign = [...new Set(rows.map((r) => r.currency).filter((c): c is string => !!c && /^[A-Z]{3}$/.test(c)))];

  const current = accounts.find((a) => a.id === account);
  // Solde final : celui du relevé le plus récent.
  const end = (f: Loaded) => f.statement.rows.reduce((d, r) => (r.date > d ? r.date : d), "");
  const latest = files.reduce((a, f) => (end(f) > end(a) ? f : a));
  const closing = closingBalance(latest.statement.rows) ?? latest.statement.stated;
  const total = sum(chosen.map((r) => r.amount));
  // Compte tout neuf avec un solde déjà saisi : ces opérations y sont sans doute déjà comptées.
  // Relevé plus ancien que le compte : son solde final n'est plus d'actualité.
  const older = !!current?.lastDate && end(latest) < current.lastDate;
  const auto: BalanceMode = older ? "keep" : closing !== null ? "set" : current && current.count === 0 && current.balance !== 0 ? "keep" : "add";
  const [modeChoice, setMode] = React.useState<BalanceMode | null>(null);
  const [exactChoice, setExact] = React.useState<string | null>(null);
  const mode = modeChoice ?? auto;
  const exact = exactChoice ?? fromNumber(closing);
  const currency = current?.currency ?? "EUR";
  const mismatch = foreign.length > 0 && foreign.some((c) => c !== currency) && !!current;

  // Virements vers un livret ou depuis lui, pas encore dans son solde. Classée ailleurs, la ligne n'en est plus un.
  const [left, setLeft] = React.useState<string[]>([]);
  const isLinked = (r: Row) => !!r.livret && !r.refund && neutral(r);
  const livrets = accounts.flatMap((a) => { const list = chosen.filter((r) => isLinked(r) && r.livret === a.id); return list.length ? [{ ...a, moves: list.length, delta: -sum(list.map((r) => r.amount)) }] : []; });

  const setCategory = (index: number, category: string, refund: boolean) => {
    const row = rows[index];
    // Un remboursement ne dit rien des autres : pas de règle retenue.
    if (refund) { setRows((list) => list.map((r, i) => (i === index ? { ...r, category, refund, edited: true } : r))); return; }
    const key = merchantKey(row.label), kind = kindOf(row);
    const same = rows.filter((r, i) => i !== index && kindOf(r) === kind && !r.refund && merchantKey(r.label) === key && r.category !== category).length;
    setRows((list) => list.map((r, i) => (i === index || (kindOf(r) === kind && !r.refund && merchantKey(r.label) === key) ? { ...r, category, refund: false, edited: true } : r)));
    api("POST", "/api/rules", { label: row.label.slice(0, 200), kind, category }).then(() => toast.success(same ? `${plural(same + 1, "opération classée", "opérations classées")} dans ${category}` : `Classé dans ${category}`, { description: `Retenu pour « ${row.description} ».` }), () => {});
  };

  return (
    <>
      {files.map((f, i) => { const check = f.pdf?.find((x) => x.table === f.table)?.check; if (!check) return null; const { gap, opening, closing } = check, name = files.length > 1 ? `${f.name} : ` : ""; return gap === 0
        ? <Notice key={i} tone="good" icon={CircleCheck}>{name}PDF vérifié. Le solde de départ, {m.full(opening!, currency)}, plus les opérations lues donne bien le solde d’arrivée, {m.full(closing!, currency)}.</Notice>
        : <Notice key={i} tone="warn" icon={CircleAlert}>{name}{gap === null ? "Ce PDF n’indique pas ses soldes de départ et d’arrivée : Atlas ne peut pas vérifier que tout a été lu. Comparez le nombre d’opérations et les totaux avec votre relevé." : `Il y a un écart de ${m.full(Math.abs(gap), currency)} entre les opérations lues et les soldes du relevé : une ligne manque ou a été mal lue. Vérifiez la liste, ou préférez l’export CSV de votre banque.`}</Notice>; })}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div><h2 className="display text-2xl font-semibold">{formatPeriod(dates[0], dates[dates.length - 1])}</h2><p className="text-muted">{plural(chosen.length, "opération à importer", "opérations à importer")}{rows.length > chosen.length && ` sur ${rows.length}`}</p></div>
          <dl className="flex gap-8"><div><dt className="text-sm text-muted">Dépenses</dt><dd className="text-xl font-semibold"><Money value={spent} currency={currency} /></dd></div><div><dt className="text-sm text-muted">Revenus</dt><dd className="text-xl font-semibold"><Money value={earned} currency={currency} /></dd></div></dl>
        </div>
        <div className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
          <div className="space-y-4"><Field label="Compte"><Select value={account} onChange={onAccount} options={[...accounts.map((a) => ({ value: a.id, label: a.name, hint: m.full(a.balance, a.currency) })), { value: NEW, label: "Créer un nouveau compte" }]} /></Field>
            {account === NEW && <Field label="Nom du nouveau compte"><Input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={60} /></Field>}</div>
          <div className="space-y-4"><Field label="Solde du compte après l’import" hint={mode === "set" && closing !== null && exact === fromNumber(closing) ? "Solde lu dans votre relevé." : mode === "keep" ? (older ? "Ce relevé est plus ancien que vos dernières opérations : votre solde en tient sûrement déjà compte." : "À choisir si le solde affiché compte déjà ces opérations.") : undefined}>
            <Select<BalanceMode> value={mode} onChange={setMode} options={[
              { value: "add", label: `Ajouter ces opérations : ${m.full(round2((current?.balance ?? 0) + total), currency)}` },
              ...(current ? [{ value: "keep" as const, label: `Garder le solde actuel : ${m.full(current.balance, currency)}` }] : []),
              { value: "set", label: "Indiquer le solde exact" }]} /></Field>
            {mode === "set" && <Field label="Solde exact"><AmountInput value={exact} onValue={setExact} placeholder="0,00" /></Field>}</div>
        </div>
        {livrets.map((l) => (
          <label key={l.id} className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl bg-sunken/60 px-4 py-3">
            <Checkbox className="mt-0.5" checked={!left.includes(l.id)} onCheckedChange={(v) => setLeft((x) => (v === true ? x.filter((id) => id !== l.id) : [...x, l.id]))} />
            <span className="min-w-0"><span className="block font-medium">Mettre aussi à jour « {l.name} » : <Money value={l.balance} currency={l.currency} /> → <Money value={round2(l.balance + l.delta)} currency={l.currency} /></span>
              <span className="block text-sm text-muted">{plural(l.moves, "virement")} de ce relevé, plus {l.moves > 1 ? "récents" : "récent"} que le solde que vous avez pour ce livret.</span></span>
          </label>))}
      </Card>

      {mismatch && <Notice tone="warn" icon={CircleAlert}>Le relevé est en {foreign.join(", ")} alors que ce compte est en {currency}. Vérifiez que c’est le bon compte.</Notice>}
      {ignored.length > 0 && <details className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn"><summary className="font-medium">{plural(ignored.length, "ligne non reprise", "lignes non reprises")} : voir pourquoi</summary><ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">{ignored.slice(0, 200).map((x) => <li key={`${x.file}-${x.line}`}>Ligne {x.line}, {x.reason.toLowerCase()}{x.text && ` : ${x.text}`}</li>)}</ul></details>}

      <Card className="overflow-clip">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <Segmented<View> size="sm" label="Afficher" value={view} onChange={(v) => { setView(v); setLimit(150); }} options={[{ value: "all", label: `Toutes (${rows.length})` }, { value: "unsorted", label: `À classer (${unsorted})` }, ...(skipped ? [{ value: "skipped" as const, label: `Déjà présentes (${skipped})` }] : [])]} />
          <Button variant="link" size="inline" className="text-sm" onClick={onColumns}>Les colonnes sont mal lues ?</Button>
        </div>
        {view === "skipped" && <p className="px-5 pt-3 text-sm text-muted">Ces opérations semblent déjà dans Atlas. Elles sont décochées pour ne pas compter deux fois.</p>}
        <ul className="px-2 py-2">
          {shown.slice(0, limit).map(({ r, i }) => { const c = find(r.category, r.refund ? "expense" : kindOf(r)); return (
            <li key={i} className={cn("flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-sunken/60", !r.include && "opacity-55")}>
              <Checkbox checked={r.include} onCheckedChange={(v) => setRows((l) => l.map((x, k) => (k === i ? { ...x, include: v === true } : x)))} aria-label={`Importer ${r.description}`} />
              <span className="num w-14 shrink-0 text-sm text-muted">{formatDayShort(r.date)}</span>
              <Tip text={r.label}><span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.description}</span>{r.duplicate ? <Badge><Copy />Déjà importée</Badge> : r.similar ? <Badge tone="warn"><Copy />Ressemble à « {r.similar} »</Badge> : null}<span className="sm:hidden"><Picker {...{ r, c }} onChange={(v, back) => setCategory(i, v, back)} /></span></span></Tip>
              <div className="hidden w-52 shrink-0 sm:block"><Picker {...{ r, c }} onChange={(v, back) => setCategory(i, v, back)} /></div>
              <Money value={r.amount} sign currency={currency} className={cn("shrink-0 text-right font-semibold sm:w-24", r.amount > 0 && "text-good")} />
            </li>); })}
          {!shown.length && <li className="flex items-center justify-center gap-2 px-3 py-10 text-muted"><Check className="size-5 text-good" />{view === "unsorted" ? "Tout est classé." : "Rien ici."}</li>}
        </ul>
        {shown.length > limit && <div className="pb-4 text-center"><Button variant="secondary" size="sm" onClick={() => setLimit((l) => l + 300)}>Afficher plus ({shown.length - limit})</Button></div>}
      </Card>

      <div data-bottom-bar className="sticky bottom-[72px] z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-5 py-3.5 shadow-pop lg:bottom-4">
        <p className="flex items-center gap-2 text-sm">{unsorted ? <><Tag className="size-4 text-warn" />{plural(unsorted, "opération sans catégorie", "opérations sans catégorie")}. Vous pourrez aussi les classer plus tard.</> : <><Check className="size-4 text-good" />Tout est classé.</>}</p>
        <Button pending={busy} disabled={!chosen.length} onClick={() => { const value = toNumber(exact); if (mode === "set" && value === null) { toast.error("Indiquez le solde exact du compte."); return; } onImport(mode === "set" ? { mode, value: value! } : { mode }, (r) => (isLinked(r) && !left.includes(r.livret!) ? r.livret : null)); }}>Importer {plural(chosen.length, "opération")}</Button>
      </div>
    </>
  );
}

const Picker = ({ r, c, onChange }: { r: Row; c: { icon: string; color: string } | undefined; onChange: (v: string, refund: boolean) => void }) => (
  <CategoryPicker compact kind={kindOf(r)} refund={kindOf(r) === "income" ? !!r.refund : undefined} value={r.category} onChange={onChange} trigger={
    <button type="button" aria-label={`Catégorie de ${r.description} : ${r.category}`} className={cn("flex max-w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-sm hover:bg-sunken", r.category === "Autre" && "bg-warn-soft font-medium text-warn")}>
      <IconTile size="sm" icon={c?.icon ?? "tag"} color={c?.color ?? "gray"} className="hidden sm:grid" /><span className="truncate">{r.category === "Autre" ? "À classer" : r.category}</span>{r.refund && <Undo2 className="size-3.5 shrink-0 text-muted" aria-label="Remboursement" />}</button>} />
);
