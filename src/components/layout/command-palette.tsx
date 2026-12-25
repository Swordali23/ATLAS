"use client";

import * as D from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import { ArrowRight, Download, FileUp, Plus, Search, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useCategories } from "@/components/category-picker";
import { IconTile } from "@/components/icon";
import { Money } from "@/components/privacy";
import { useApi } from "@/lib/client";
import { formatDay } from "@/lib/dates";
import { normalize, plural } from "@/lib/text";
import { categoryKind } from "@/lib/report";
import type { TxDto } from "@/lib/server/queries";
import { NAV, useTxEditor } from "./shell";

interface Results { transactions: TxDto[]; found: number; holdings: { id: string; name: string; symbol: string; portfolio: string; portfolioId: string }[]; accounts: { id: string; name: string; balance: number; currency: string }[]; categories: { id: string; name: string; kind: string; icon: string; color: string }[] }

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [q, setQ] = React.useState("");
  const [query, setQuery] = React.useState("");
  const router = useRouter();
  const { create, edit } = useTxEditor();
  const { find } = useCategories();
  React.useEffect(() => { const t = setTimeout(() => setQuery(q.trim()), 150); return () => clearTimeout(t); }, [q]);
  const { data, isLoading } = useApi<Results>(open && query.length > 1 ? `/api/search?q=${encodeURIComponent(query)}` : null);
  const close = (v: boolean) => { onOpenChange(v); if (!v) { setQ(""); setQuery(""); } };
  const go = (fn: () => void) => () => { close(false); fn(); };
  const pages = [...NAV.flatMap((g) => g.items), { href: "/reglages", label: "Réglages", icon: Search }].filter((p) => !q || normalize(p.label).includes(normalize(q)));
  const actions = [
    { id: "add", label: "Ajouter une opération", words: "nouvelle saisir depense revenu virement", icon: Plus, run: () => create() },
    { id: "import", label: "Importer un relevé", words: "csv excel ofx qif banque fichier", icon: FileUp, run: () => router.push("/import") },
    { id: "backup", label: "Sauvegarder ou restaurer mes données", words: "sauvegarde copie export effacer", icon: Download, run: () => router.push("/reglages") },
  ].filter((a) => !q || normalize(q).split(" ").every((w) => normalize(`${a.label} ${a.words}`).includes(w)));
  const r = query.length > 1 ? data : undefined;
  const item = "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 data-[selected=true]:bg-sunken [&_svg]:size-[18px] [&_svg]:text-muted";
  const group = "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-sm [&_[cmdk-group-heading]]:text-muted";
  return (
    <D.Root open={open} onOpenChange={close}><D.Portal>
      <D.Overlay className="fixed inset-0 z-50 animate-fade bg-overlay" />
      <D.Content aria-describedby={undefined} className="fixed inset-x-3 top-[10vh] z-50 mx-auto max-w-xl animate-in overflow-hidden rounded-2xl bg-surface shadow-pop outline-none">
        <D.Title className="sr-only">Rechercher</D.Title>
        <Command shouldFilter={false}>
          <div className="flex items-center gap-3 border-b border-line px-4"><Search className="size-5 text-muted" /><Command.Input autoFocus value={q} onValueChange={setQ} placeholder="Une opération, un montant, un titre, une page…" className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-muted" /></div>
          <Command.List className="max-h-[60vh] overflow-y-auto p-2">
            <Command.Empty className="px-3 py-8 text-center text-muted">{isLoading || q.trim() !== query ? "Recherche…" : <>Aucun résultat pour « {q} ».</>}</Command.Empty>
            {r && r.transactions.length > 0 && <Command.Group heading="Opérations" className={group}>{r.transactions.map((t) => { const c = find(t.category, categoryKind(t)); return (
              <Command.Item key={t.id} value={`t${t.id}`} onSelect={go(() => edit(t))} className={item}><IconTile size="sm" icon={c?.icon ?? "arrow-left-right"} color={c?.color ?? "gray"} /><span className="min-w-0 flex-1 truncate">{t.description}<span className="block text-sm text-muted">{formatDay(t.date)}</span></span><Money value={t.type === "expense" ? -t.amount : t.amount} sign={t.type !== "transfer"} currency={t.account.currency} /></Command.Item>); })}
              {r.found > r.transactions.length && <Command.Item value="toutes" onSelect={go(() => router.push(`/transactions?q=${encodeURIComponent(query)}`))} className={item}><ArrowRight />Voir les {plural(r.found, "opération")}</Command.Item>}</Command.Group>}
            {r && r.categories.length > 0 && <Command.Group heading="Catégories" className={group}>{r.categories.map((c) => <Command.Item key={c.id} value={`c${c.id}`} onSelect={go(() => router.push(`/transactions?categorie=${encodeURIComponent(c.name)}&type=${c.kind}`))} className={item}><IconTile size="sm" icon={c.icon} color={c.color} />{c.name}</Command.Item>)}</Command.Group>}
            {r && r.holdings.length > 0 && <Command.Group heading="Placements" className={group}>{r.holdings.map((h) => <Command.Item key={h.id} value={`h${h.id}`} onSelect={go(() => router.push(`/investissements?titre=${h.id}`))} className={item}><span className="flex-1 truncate">{h.name}</span><span className="text-sm text-muted">{h.symbol}, {h.portfolio}</span></Command.Item>)}</Command.Group>}
            {r && r.accounts.length > 0 && <Command.Group heading="Comptes" className={group}>{r.accounts.map((a) => <Command.Item key={a.id} value={`a${a.id}`} onSelect={go(() => router.push(`/transactions?compte=${a.id}`))} className={item}><Wallet /><span className="flex-1 truncate">{a.name}</span><Money value={a.balance} currency={a.currency} /></Command.Item>)}</Command.Group>}
            {actions.length > 0 && <Command.Group heading="Actions" className={group}>{actions.map((a) => <Command.Item key={a.id} value={a.id} onSelect={go(a.run)} className={item}><a.icon />{a.label}</Command.Item>)}</Command.Group>}
            {pages.length > 0 && <Command.Group heading="Pages" className={group}>{pages.map((p) => <Command.Item key={p.href} value={`p${p.href}`} onSelect={go(() => router.push(p.href))} className={item}><p.icon />{p.label}</Command.Item>)}</Command.Group>}
          </Command.List>
        </Command>
      </D.Content>
    </D.Portal></D.Root>
  );
}
