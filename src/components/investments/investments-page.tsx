"use client";

import { BellRing, CalendarClock, ClipboardCopy, CloudOff, Ellipsis, HandCoins, Pencil, Plus, RefreshCw, ShieldCheck, TrendingUp } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import * as React from "react";
import { ChartTable, MonthBars, NetCurve, Sparkline } from "@/components/charts";
import { CopyDialog } from "@/components/copy-dialog";
import { Dot } from "@/components/icon";
import { Page } from "@/components/layout/page";
import { Money, useMoney } from "@/components/privacy";
import { Badge, Card, CardHeader, Empty, ErrorState, Notice, Segmented, Skeleton, Tip } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem } from "@/components/ui/menu";
import { replaceUrl, useApi } from "@/lib/client";
import { formatDay, formatDayShort, formatMonth, today } from "@/lib/dates";
import { lifeInsurance } from "@/lib/holdings";
import { formatMoneyRound, formatPercent, formatPrice, sum } from "@/lib/money";
import { PORTFOLIO_LABELS } from "@/lib/portfolios";
import { investmentsSummary } from "@/lib/summary";
import { plural } from "@/lib/text";
import type { HoldingDto, InvestmentsDto, NetWorthDto, PortfolioDto } from "@/lib/server/wealth";
import { cn } from "@/lib/utils";
import { AnalysisView } from "./analysis-view";
import { HoldingDialog, OperationDialog, PortfolioDialog } from "./dialogs";
import { HoldingPanel, OperationList, SOURCE_NOTE } from "./holding-panel";

type View = "portefeuilles" | "dividendes" | "analyse";
type Open = { kind: "portfolio"; portfolio: PortfolioDto | null } | { kind: "holding" | "operation" | "panel"; portfolio: PortfolioDto; holding: HoldingDto | null } | null;

export function InvestmentsPage() {
  const params = useSearchParams(), path = usePathname();
  const view = (["dividendes", "analyse"].includes(params.get("vue") ?? "") ? params.get("vue") : "portefeuilles") as View;
  const m = useMoney();
  const { data, error, mutate, isValidating } = useApi<InvestmentsDto>("/api/investments", { refreshInterval: 120_000 });
  const [open, setOpen] = React.useState<Open>(null);
  const [copying, setCopying] = React.useState(false);
  const close = () => setOpen(null);
  // La fenêtre ouverte suit les données : après un achat, elle montre la nouvelle position.
  const live = (o: NonNullable<Open>) => { const p = data?.portfolios.find((x) => x.id === o.portfolio?.id) ?? null; return { p, h: o.kind !== "portfolio" ? p?.holdings.find((x) => x.id === o.holding?.id) ?? null : null }; };
  const title = params.get("titre");
  const linked = title && data ? data.portfolios.flatMap((p) => p.holdings.map((h) => ({ p, h }))).find((x) => x.h.id === title) : undefined;
  const current: Open = open ?? (linked ? { kind: "panel", portfolio: linked.p, holding: linked.h } : null);
  const closePanel = () => { close(); if (title) replaceUrl(path); };
  const ready = !!data;
  React.useEffect(() => { if (ready && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView(); }, [ready]);
  const target = current ? live(current) : null;

  return (
    <Page title="Investissements" actions={<><Button variant="ghost" size="icon" aria-label="Actualiser les cours" onClick={() => mutate()}><RefreshCw className={cn(isValidating && "animate-spin")} /></Button>{(!data || data.portfolios.length > 0) && <Button variant="secondary" disabled={!data} aria-label="Copier pour Claude" onClick={() => setCopying(true)}><ClipboardCopy />Copier<span className="-ml-1 hidden sm:inline">pour Claude</span></Button>}<Button onClick={() => setOpen({ kind: "portfolio", portfolio: null })}><Plus />Portefeuille</Button></>}>
      {error && !data ? <Card><ErrorState error={error} retry={() => mutate()} /></Card> : !data ? <><Skeleton className="h-36 rounded-2xl" /><Skeleton className="h-80 rounded-2xl" /></> : !data.portfolios.length ? (
        <Card><Empty icon={TrendingUp} title="Ajoutez votre premier portefeuille" action={<Button onClick={() => setOpen({ kind: "portfolio", portfolio: null })}><Plus />Ajouter un portefeuille</Button>}>PEA, compte-titres, crypto, assurance vie : vous indiquez vos lignes, Atlas suit les cours et calcule vos gains.</Empty></Card>
      ) : (
        <>
          <Card className="flex flex-wrap items-end justify-between gap-6 p-5 sm:p-7">
            <div><p className="text-muted">Valeur totale</p><p className="display text-5xl font-semibold sm:text-6xl">{m.round(data.value)}</p>{Math.abs(data.dayGain) >= 0.01 && <p className="mt-1 text-muted"><Money value={data.dayGain} sign tone className="font-semibold" /> ({formatPercent(data.dayPercent, { sign: true })}) aujourd’hui</p>}</div>
            <dl className="grid grid-cols-2 gap-x-10 gap-y-4 sm:flex"><div><dt className="text-sm text-muted">Gain ou perte</dt><dd className="text-xl font-semibold"><Money value={data.gain} sign tone round /> <span className="text-base font-normal text-muted">{formatPercent(data.gainPercent, { sign: true })}</span></dd></div>
              {data.realized !== 0 && <div><dt className="text-sm text-muted">Gains réalisés sur vos ventes</dt><dd className="text-xl font-semibold"><Money value={data.realized} sign tone round /></dd></div>}
              {data.dividends > 0 && <div><dt className="text-sm text-muted">Dividendes reçus</dt><dd className="text-xl font-semibold"><Money value={data.dividends} round /></dd></div>}</dl>
          </Card>
          {data.refreshing ? null : data.offline ? <Notice tone="warn" icon={CloudOff}>Les cours ne sont pas accessibles pour le moment. Atlas affiche les derniers prix connus ; la courbe d’évolution reviendra avec la connexion.</Notice> : data.missing.length > 0 && <Notice tone="warn" icon={CloudOff}>Pas de cours pour {data.missing.join(", ")}. Vérifiez le symbole, ou fixez le prix vous-même.</Notice>}
          {data.missingRates.length > 0 && <Notice tone="warn" icon={CloudOff}>Taux de change indisponible pour {data.missingRates.join(", ")} : ces montants sont comptés un pour un.</Notice>}
          <Segmented<View> label="Vue" value={view} onChange={(v) => replaceUrl(v === "portefeuilles" ? path : `${path}?vue=${v}`)} options={[{ value: "portefeuilles", label: "Portefeuilles" }, { value: "dividendes", label: "Dividendes" }, { value: "analyse", label: "Analyse" }]} />
          {view === "analyse" ? <AnalysisView /> : view === "dividendes" ? <DividendsView /> : <><Evolution />{data.portfolios.map((p) => <PortfolioCard key={p.id} p={p} onOpen={(kind, holding) => setOpen(kind === "portfolio" ? { kind, portfolio: p } : { kind, portfolio: p, holding })} />)}</>}
        </>
      )}
      {copying && data && <CopyDialog build={(amounts) => investmentsSummary(data, { today: today(), amounts, labels: PORTFOLIO_LABELS })} onOpenChange={setCopying} />}
      {current?.kind === "portfolio" && <PortfolioDialog key={current.portfolio?.id} portfolio={target?.p ?? null} onOpenChange={close} />}
      {current?.kind === "holding" && target?.p && <HoldingDialog key={current.holding?.id} holding={target.h} portfolioId={target.p.id} onOpenChange={close} />}
      {current?.kind === "operation" && target?.p && <OperationDialog portfolio={target.p} holding={target.h} onOpenChange={close} />}
      {current?.kind === "panel" && target?.p && target.h && <HoldingPanel holding={target.h} portfolio={target.p} onOpenChange={closePanel} onEdit={() => setOpen({ kind: "holding", portfolio: target.p!, holding: target.h })} onOperate={() => setOpen({ kind: "operation", portfolio: target.p!, holding: target.h })} />}
    </Page>
  );
}

/** Valeur des placements mois par mois. Rien à montrer tant qu'il n'y a pas quelques mois. */
function Evolution() {
  const m = useMoney();
  const { data: net, error } = useApi<NetWorthDto>("/api/networth");
  if (!net && !error) return <Skeleton className="h-[21rem] rounded-2xl" />;
  const first = net?.history.findIndex((d) => d.investments > 0) ?? -1;
  const data = first < 0 ? [] : net!.history.slice(first);
  // Sans les cours passés, la courbe serait plate et fausse.
  if (data.length < 3 || (net?.offline && !net.refreshing)) return null;
  return <Card><CardHeader title="Évolution" hint="Valeur de tous vos placements, versements compris." /><div className="px-3 pt-4 sm:px-5"><NetCurve data={data} field="investments" height={220} /></div><ChartTable className="pt-2" caption="Valeur des placements par mois" head={["Mois", "Valeur"]} rows={[...data].reverse().map((d) => [formatMonth(d.month), m.round(d.investments)])} /></Card>;
}

function PortfolioCard({ p, onOpen }: { p: PortfolioDto; onOpen: (kind: "portfolio" | "holding" | "operation" | "panel", h: HoldingDto | null) => void }) {
  const [history, setHistory] = React.useState(false);
  const life = p.assuranceVie;
  const sorted = [...p.holdings].sort((a, b) => b.value - a.value);
  const lines = sum(p.holdings.map((h) => h.value));
  return (
    <Card id={p.id} className="scroll-mt-20 pb-2">
      <CardHeader title={<span className="flex items-center gap-2"><Dot color={p.color} />{p.name}{p.name !== PORTFOLIO_LABELS[p.type] && <Badge>{PORTFOLIO_LABELS[p.type] ?? p.type}</Badge>}</span>}
        hint={<><Money value={p.value} className="font-semibold text-ink" />{p.cost > 0 && <>, <Money value={p.gain} sign tone /> ({formatPercent(p.gainPercent, { sign: true })})</>}{!p.whole && p.cash > 0 && <>, dont <Money value={p.cash} currency={p.currency} /> d’espèces</>}</>}>
        {!life && <Button size="sm" variant="secondary" onClick={() => onOpen("operation", null)}><HandCoins />Opération</Button>}
        <Menu trigger={<Button size="icon-sm" variant="ghost" aria-label={`Actions pour ${p.name}`}><Ellipsis /></Button>}><MenuItem onSelect={() => onOpen("holding", null)}><Plus />Ajouter une position</MenuItem>{life && <MenuItem onSelect={() => onOpen("operation", null)}><HandCoins />Enregistrer une opération</MenuItem>}<MenuItem onSelect={() => onOpen("portfolio", null)}><Pencil />Modifier le portefeuille</MenuItem></Menu>
      </CardHeader>
      {life && <LifeInsurance p={p} />}
      {sorted.length ? <ul className="px-2 pt-3">{sorted.map((h) => <HoldingRow key={h.id} h={h} share={lines > 0 ? h.value / lines : 0} onOpen={() => onOpen("panel", h)} />)}</ul>
        : !life && <div className="px-5 py-5"><p className="text-muted">Aucune ligne pour l’instant.</p><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" onClick={() => onOpen("holding", null)}><Plus />Ajouter une position</Button></div></div>}
      {p.operations.length > 0 && <div className="px-5 py-3"><Button variant="link" size="inline" className="text-sm" aria-expanded={history} onClick={() => setHistory(!history)}>{history ? "Masquer l’historique" : plural(p.operations.length, "opération enregistrée", "opérations enregistrées")}</Button>{history && <OperationList operations={p.operations} named />}</div>}
    </Card>
  );
}

function HoldingRow({ h, share, onOpen }: { h: HoldingDto; share: number; onOpen: () => void }) {
  const m = useMoney();
  const { data } = useApi<{ points: { close: number }[] }>(h.source === "manual" ? null : `/api/market/history?symbol=${encodeURIComponent(h.symbol)}&range=1mo`, { revalidateIfStale: false });
  const points = data?.points.map((x) => x.close) ?? [];
  const note = SOURCE_NOTE[h.source];
  const hit = h.alerts.some((a) => a.triggered);
  return (
    <li><button type="button" onClick={onOpen} className="flex w-full items-center gap-4 rounded-xl px-3 py-2.5 text-left hover:bg-sunken/60">
      <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="truncate font-medium">{h.name}</span>{hit && <Badge tone="warn"><BellRing />Alerte</Badge>}</span>
        <span className="block truncate text-sm text-muted">{m.quantity(h.quantity)} × {formatPrice(h.price, h.priceCurrency)}{h.changePercent !== null && <span className={cn("ml-1.5", h.changePercent >= 0 ? "text-good" : "text-bad")}>{formatPercent(h.changePercent, { sign: true })}</span>}{note && `, ${note.toLowerCase()}`}</span></span>
      <Tip text="Cours sur 30 jours"><span className="hidden md:block"><Sparkline points={points} up={points.length > 1 && points[points.length - 1] >= points[0]} /></span></Tip>
      <span className="num hidden w-14 text-right text-sm text-muted sm:block" title="Part du portefeuille">{formatPercent(share, { digits: 0 })}</span>
      <span className="w-28 shrink-0 text-right"><Money value={h.value} className="block font-semibold" /><span className="text-sm"><Money value={h.gain} sign tone round /> <span className="text-muted">{formatPercent(h.gainPercent, { sign: true, digits: 0 })}</span></span></span>
    </button></li>
  );
}

function LifeInsurance({ p }: { p: PortfolioDto }) {
  const m = useMoney();
  const av = p.assuranceVie!;
  const t = lifeInsurance({ openedAt: av.dateOuverture, paid: av.versementsTotal, value: p.value, today: today() });
  const left = 96 - t.months;
  const facts: [string, string][] = [["Assureur", av.assureur], ["Ouvert le", formatDay(av.dateOuverture)], ["Total versé", m.round(av.versementsTotal)], ["Frais de gestion", `${m.round((p.value * av.fraisGestion) / 100)} par an`], ...(av.tauxRendement ? [["Rendement", `${av.tauxRendement.toLocaleString("fr-FR")} % par an`] as [string, string]] : []), ["Impôt si vous retiriez tout", m.round(t.tax)]];
  return (
    <div className="px-5 pb-3 pt-4"><dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">{facts.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
      <Notice className="mt-4" tone={t.mature ? "good" : "neutral"} icon={t.mature ? ShieldCheck : CalendarClock}>{t.mature ? `Contrat de plus de 8 ans : ${m.round(t.allowance)} de gains retirés par an sont exonérés d’impôt sur le revenu (le double pour un couple).` : `Encore ${left >= 12 ? plural(Math.floor(left / 12), "an") : ""}${left >= 12 && left % 12 ? " et " : ""}${left % 12 ? `${left % 12} mois` : ""} avant les 8 ans, qui ouvrent droit à l’abattement de ${formatMoneyRound(4600)} par an sur les gains.`}</Notice></div>
  );
}

interface Dividends { months: { month: string; amount: number }[]; upcoming: { symbol: string; name: string; date: string; perShare: number; currency: string; amount: number }[]; received: { id: string; name: string; date: string; amount: number; portfolio: string }[]; yearly: number; yieldRate: number; unknown: string[]; known: number }
function DividendsView() {
  const { data: d, error, mutate } = useApi<Dividends>("/api/dividends");
  const m = useMoney();
  const [all, setAll] = React.useState(false);
  if (error && !d) return <Card><ErrorState error={error} retry={() => mutate()} /></Card>;
  if (!d) return <Skeleton className="h-80 rounded-2xl" />;
  // Sans connexion, on ne sait pas : ne pas annoncer zéro.
  const blind = !d.known && d.unknown.length > 0;
  if (!blind && !d.yearly && !d.received.length) return <Card><Empty icon={HandCoins} title="Aucun dividende en vue">Vos titres n’en ont pas versé sur les douze derniers mois. Les fonds dits « capitalisants » les réinvestissent directement.</Empty></Card>;
  return (
    <>
      {blind ? <Card><Empty icon={CloudOff} title="Prévision indisponible" action={<Button variant="secondary" onClick={() => void mutate()}><RefreshCw />Réessayer</Button>}>Les dividendes à venir se calculent d’après les versements de l’an dernier, qu’Atlas n’a pas pu consulter. Vérifiez votre connexion.</Empty></Card> : <Card className="pb-4"><div className="flex flex-wrap items-end gap-x-10 gap-y-3 px-5 pt-5"><div><p className="text-muted">Attendus sur douze mois</p><p className="display text-4xl font-semibold">{m.round(d.yearly)}</p></div><p className="pb-1 text-muted">soit {formatPercent(d.yieldRate)} de vos titres cotés, {m.round(d.yearly / 12)} par mois en moyenne</p></div><div className="px-3 pt-4 sm:px-5"><MonthBars data={d.months} name="Dividendes attendus" /></div><p className="px-5 pt-2 text-sm text-muted">Estimation : les versements de l’an dernier, avec vos quantités d’aujourd’hui, avant impôt.{d.unknown.length > 0 && ` Sans ${d.unknown.join(", ")}, introuvable pour le moment.`}</p></Card>}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {d.upcoming.length > 0 && <Card className="pb-3"><CardHeader title="Prochains versements" /><ul className="px-5 pt-2">{d.upcoming.slice(0, all ? undefined : 12).map((u) => <li key={`${u.symbol}${u.date}`} className="flex items-baseline gap-3 py-1.5"><span className="num w-28 shrink-0 whitespace-nowrap text-sm text-muted">vers le {formatDayShort(u.date)}</span><span className="min-w-0 flex-1 truncate">{u.name}</span><Money value={u.amount} className="font-semibold" /></li>)}</ul>{!all && d.upcoming.length > 12 && <Button variant="link" size="inline" className="mx-5 mt-2 text-sm" onClick={() => setAll(true)}>Voir les {d.upcoming.length - 12} suivants</Button>}</Card>}
        <Card className="pb-3"><CardHeader title="Reçus" hint="Ceux que vous enregistrez dans vos portefeuilles." />{d.received.length ? <ul className="px-5 pt-2">{d.received.slice(0, 20).map((r) => <li key={r.id} className="flex items-baseline gap-3 py-1.5"><span className="num w-20 shrink-0 text-sm text-muted">{formatDayShort(r.date)}</span><span className="min-w-0 flex-1 truncate">{r.name}</span><Money value={r.amount} className="font-semibold" /></li>)}</ul> : <p className="px-5 py-3 text-muted">Aucun pour l’instant.</p>}</Card>
      </div>
    </>
  );
}
