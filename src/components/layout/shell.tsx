"use client";

import { ChartPie, CircleGauge, Ellipsis, Eye, EyeOff, FileUp, House, List, Moon, Mountain, Plus, Repeat, Search, Settings, Sun, Target, Telescope, TrendingUp, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeProvider, useTheme } from "next-themes";
import * as React from "react";
import { Toaster, toast } from "sonner";
import { usePrivacy } from "@/components/privacy";
import { TransactionDialog, type TxDraft } from "@/components/transactions/transaction-dialog";
import { Tip, TooltipProvider } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { ConfirmProvider, Dialog, DialogBody } from "@/components/ui/dialog";
import { api, refresh, useApi } from "@/lib/client";
import { plural } from "@/lib/text";
import type { TxDto } from "@/lib/server/queries";
import { cn } from "@/lib/utils";
import { CommandPalette } from "./command-palette";
import { Logo } from "./logo";
import { StoppedNotice } from "./stopped";

interface NavItem { href: string; label: string; icon: LucideIcon }
export const NAV: { title: string; items: NavItem[] }[] = [
  { title: "Au quotidien", items: [
    { href: "/", label: "Accueil", icon: House }, { href: "/budget", label: "Budget", icon: CircleGauge }, { href: "/transactions", label: "Opérations", icon: List },
    { href: "/bilan", label: "Bilan", icon: ChartPie }, { href: "/recurrents", label: "Abonnements", icon: Repeat },
  ] },
  { title: "Long terme", items: [
    { href: "/patrimoine", label: "Patrimoine", icon: Mountain }, { href: "/investissements", label: "Investissements", icon: TrendingUp }, { href: "/objectifs", label: "Objectifs", icon: Target }, { href: "/simulateurs", label: "Simulateurs", icon: Telescope },
  ] },
];
const SETTINGS: NavItem = { href: "/reglages", label: "Réglages", icon: Settings };

// ─── Ajout rapide, depuis n'importe quelle page ──────────────────────────────

interface Editor { create: (draft?: TxDraft) => void; edit: (tx: TxDto) => void }
const EditorContext = React.createContext<Editor>({ create: () => {}, edit: () => {} });
export const useTxEditor = () => React.useContext(EditorContext);

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider delayDuration={250}><ConfirmProvider><Frame>{children}</Frame></ConfirmProvider></TooltipProvider>
    </ThemeProvider>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const [editor, setEditor] = React.useState<{ open: boolean; tx: TxDto | null; draft: TxDraft | null }>({ open: false, tx: null, draft: null });
  const [search, setSearch] = React.useState(false);
  const actions = React.useMemo<Editor>(() => ({ create: (draft) => setEditor({ open: true, tx: null, draft: draft ?? null }), edit: (tx) => setEditor({ open: true, tx, draft: null }) }), []);
  const { resolvedTheme } = useTheme();

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest("input, textarea, select, [contenteditable], [role=combobox]") || document.querySelector("[role=dialog], [role=menu], [role=listbox]");
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch((s) => !s); }
      else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "n") { e.preventDefault(); actions.create(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [actions]);

  // Échéances automatiques arrivées à terme, une fois par ouverture.
  const applied = React.useRef(false);
  React.useEffect(() => {
    if (applied.current) return;
    applied.current = true;
    api<{ applied: number }>("POST", "/api/recurring/apply").then((r) => { if (r.applied) { void refresh(); toast.success(`${plural(r.applied, "échéance enregistrée", "échéances enregistrées")} automatiquement`); } }).catch(() => {});
  }, []);

  return (
    <EditorContext.Provider value={actions}>
      <a href="#contenu" className="sr-only z-[80] rounded-lg bg-primary px-4 py-2 text-on-primary focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Aller au contenu</a>
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15rem_minmax(0,1fr)]">
        <Sidebar onSearch={() => setSearch(true)} />
        <MobileTop onSearch={() => setSearch(true)} />
        <main id="contenu" tabIndex={-1} className="min-w-0 outline-none">{children}</main>
        <MobileTabs />
      </div>
      <TransactionDialog open={editor.open} tx={editor.tx} draft={editor.draft} onOpenChange={(open) => setEditor((e) => ({ ...e, open }))} />
      <CommandPalette open={search} onOpenChange={setSearch} />
      <StoppedNotice />
      <Toaster position="bottom-right" theme={resolvedTheme === "dark" ? "dark" : "light"} mobileOffset={{ bottom: 84 }} toastOptions={{ classNames: { toast: "!rounded-xl !border-line !bg-surface !text-ink !shadow-pop !font-sans", description: "!text-muted", actionButton: "!bg-primary !text-on-primary !rounded-lg", error: "[&_[data-icon]]:!text-bad", success: "[&_[data-icon]]:!text-good" } }} />
    </EditorContext.Provider>
  );
}

const useBadges = () => useApi<{ alerts: number; unsorted: number }>("/api/badges").data;
const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

function NavLink({ item, badge, onClick }: { item: NavItem; badge?: number; onClick?: () => void }) {
  const active = isActive(usePathname(), item.href);
  return (
    <Link href={item.href} onClick={onClick} aria-current={active ? "page" : undefined} className={cn("flex h-10 items-center gap-3 rounded-lg px-3 font-medium transition-colors", active ? "bg-primary-soft text-primary" : "text-muted hover:bg-sunken hover:text-ink")}>
      <item.icon className="size-[18px]" strokeWidth={active ? 2.25 : 2} />{item.label}
      {!!badge && <span className="num ml-auto rounded-md bg-warn-soft px-1.5 text-xs font-semibold text-warn">{badge > 99 ? "99+" : badge}</span>}
    </Link>
  );
}

function Toggles() {
  const { hidden, toggle } = usePrivacy();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = React.useSyncExternalStore(() => () => {}, () => true, () => false);
  const dark = mounted && resolvedTheme === "dark";
  return (
    <>
      <Tip text={hidden ? "Afficher les montants" : "Masquer les montants"}><Button variant="ghost" size="icon-sm" onClick={toggle} aria-pressed={hidden} aria-label="Masquer les montants">{hidden ? <EyeOff /> : <Eye />}</Button></Tip>
      <Tip text={dark ? "Passer en clair" : "Passer en sombre"}><Button variant="ghost" size="icon-sm" onClick={() => setTheme(dark ? "light" : "dark")} aria-label={dark ? "Passer en clair" : "Passer en sombre"}>{dark ? <Sun /> : <Moon />}</Button></Tip>
    </>
  );
}

function Sidebar({ onSearch }: { onSearch: () => void }) {
  const { create } = useTxEditor();
  const badges = useBadges();
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface lg:flex">
      <Link href="/" className="flex items-center gap-2.5 px-5 pb-5 pt-6"><Logo className="size-8" /><span className="display text-xl font-semibold">Atlas</span></Link>
      <div className="space-y-2 px-3">
        <Button className="w-full" onClick={() => create()}><Plus />Ajouter une opération</Button>
        <Button asChild variant="secondary" className="w-full"><Link href="/import"><FileUp />Importer un relevé</Link></Button>
        <button type="button" onClick={onSearch} className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-muted hover:bg-sunken hover:text-ink"><Search className="size-[18px]" />Rechercher<kbd className="ml-auto rounded border border-line px-1.5 font-sans text-xs">Ctrl K</kbd></button>
      </div>
      <nav aria-label="Navigation principale" className="mt-4 flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {NAV.map((g) => <div key={g.title}><p className="px-3 pb-1 text-sm text-muted">{g.title}</p>{g.items.map((i) => <NavLink key={i.href} item={i} badge={i.href === "/investissements" ? badges?.alerts : i.href === "/transactions" ? badges?.unsorted : undefined} />)}</div>)}
      </nav>
      <div className="flex items-center gap-1 border-t border-line p-3"><div className="flex-1"><NavLink item={SETTINGS} /></div><Toggles /></div>
    </aside>
  );
}

function MobileTop({ onSearch }: { onSearch: () => void }) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-1 border-b border-line bg-surface/95 px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur lg:hidden">
      <Link href="/" className="mr-auto flex items-center gap-2"><Logo className="size-7" /><span className="display text-lg font-semibold">Atlas</span></Link>
      <Button variant="ghost" size="icon-sm" onClick={onSearch} aria-label="Rechercher"><Search /></Button><Toggles />
    </header>
  );
}

function MobileTabs() {
  const path = usePathname();
  const { create } = useTxEditor();
  const [more, setMore] = React.useState(false);
  const [home, budget, list] = NAV[0].items;
  const tab = (i: NavItem) => { const a = isActive(path, i.href); return <Link key={i.href} href={i.href} aria-current={a ? "page" : undefined} className={cn("flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-medium", a ? "text-primary" : "text-muted")}><i.icon className="size-5" />{i.label}</Link>; };
  return (
    <>
      <nav aria-label="Navigation" className="fixed inset-x-0 bottom-0 z-40 flex items-center border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {tab(home)}{tab(budget)}
        <div className="px-1"><Button size="icon" className="size-12 rounded-full" onClick={() => create()} aria-label="Ajouter une opération"><Plus className="!size-5" /></Button></div>
        {tab(list)}
        <button type="button" onClick={() => setMore(true)} className="flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-medium text-muted"><Ellipsis className="size-5" />Plus</button>
      </nav>
      <Dialog open={more} onOpenChange={setMore} title="Toutes les pages"><DialogBody className="space-y-1 pb-8">
        <NavLink item={{ href: "/import", label: "Importer un relevé", icon: FileUp }} onClick={() => setMore(false)} />
        {[...NAV.flatMap((g) => g.items).filter((i) => ![home, budget, list].includes(i)), SETTINGS].map((i) => <NavLink key={i.href} item={i} onClick={() => setMore(false)} />)}
      </DialogBody></Dialog>
    </>
  );
}
