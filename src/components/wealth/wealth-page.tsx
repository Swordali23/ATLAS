"use client";

import { Building2, Car, ChevronRight, HandCoins, Landmark, Link2, Pencil, Plus, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { ChartTable, debtLegend, Legend, Relief, STRATA } from "@/components/charts";
import { IconTile } from "@/components/icon";
import { Page } from "@/components/layout/page";
import { Money, useMoney } from "@/components/privacy";
import { Badge, Card, CardHeader, Empty, ErrorState, Meter, Segmented, Skeleton } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody } from "@/components/ui/dialog";
import { Menu, MenuItem } from "@/components/ui/menu";
import { ASSET_KINDS, type AssetKind } from "@/lib/assets";
import { errorMessage, refresh, useApi } from "@/lib/client";
import { formatDay, formatMonth, monthOf, today } from "@/lib/dates";
import { schedule } from "@/lib/loans";
import { formatPercent, formatShare, sum } from "@/lib/money";
import { changes, periodsFor, sliceOf, viewOf, type Period, type WealthView } from "@/lib/networth";
import { PORTFOLIO_LABELS } from "@/lib/portfolios";
import { plural } from "@/lib/text";
import type { AccountDto, AssetDto, InvestmentsDto, LoanDto, NetWorthDto, RealEstateDto } from "@/lib/server/wealth";
import { ACCOUNT_TYPES, AccountDialog } from "./account-dialog";
import { AssetDialog } from "./asset-dialog";
import { PdfButton } from "./pdf-button";
import { ESTATE_TYPES, EstateDialog, LOAN_TYPES, LoanDialog } from "./estate-loan-dialogs";

/** Mêmes couleurs que la courbe : tous les placements sont des nuances de la même couche. */
const shade = (part: number) => `color-mix(in oklab, var(--stratum-2) ${part}%, var(--surface))`;
const CLASS_COLOR: Record<string, string> = { "Liquidités": "var(--stratum-1)", "Immobilier": "var(--stratum-3)", "Actions et fonds": "var(--stratum-2)", "Assurance vie": shade(72), "Obligations": shade(58), "Crypto": shade(46), "Autres placements": shade(34), "Autres biens": "var(--stratum-4)" };
const TANGIBLE = ["Immobilier", "Autres biens"];
const VIEWS: { value: WealthView; label: string }[] = [{ value: "net", label: "Net" }, { value: "brut", label: "Brut" }, { value: "financier", label: "Financier" }];
const VIEW_TEXT: Record<WealthView, [string, string]> = { net: ["Patrimoine net", "Tout ce que vous possédez, moins vos crédits."], brut: ["Patrimoine brut", "Tout ce que vous possédez, sans déduire vos crédits."], financier: ["Patrimoine financier", "Vos comptes et vos placements, sans l’immobilier, les autres biens ni les crédits."] };
const PART_NAME = { cash: "Liquidités", investments: "Placements", realEstate: "Immobilier", others: "Autres biens", debts: "Crédits remboursés" };

type Open = { kind: "account"; item: AccountDto | null } | { kind: "loan"; item: LoanDto | null } | { kind: "estate"; item: RealEstateDto | null } | { kind: "asset"; item: AssetDto | null } | { kind: "schedule"; item: LoanDto } | null;

export function WealthPage() {
  const m = useMoney();
  const [open, setOpen] = React.useState<Open>(null);
  const { data: net, error: e1 } = useApi<NetWorthDto>("/api/networth");
  const { data: accounts, error: e2 } = useApi<AccountDto[]>("/api/accounts");
  const { data: inv } = useApi<InvestmentsDto>("/api/investments");
  const { data: loans, error: e3 } = useApi<LoanDto[]>("/api/loans");
  const { data: estates, error: e4 } = useApi<RealEstateDto[]>("/api/realestate");
  const { data: assets, error: e5 } = useApi<AssetDto[]>("/api/assets");
  const [view, setView] = React.useState<WealthView>("net");
  const [period, setPeriod] = React.useState<Period>("12");
  const ready = net && accounts && loans && estates && assets, error = e1 ?? e2 ?? e3 ?? e4 ?? e5;
  const close = () => setOpen(null);
  const add = <Menu trigger={<Button><Plus />Ajouter</Button>}><MenuItem onSelect={() => setOpen({ kind: "account", item: null })}><Wallet />Un compte ou un livret</MenuItem><MenuItem asChild><Link href="/investissements"><TrendingUp />Un placement</Link></MenuItem><MenuItem onSelect={() => setOpen({ kind: "estate", item: null })}><Building2 />Un bien immobilier</MenuItem><MenuItem onSelect={() => setOpen({ kind: "loan", item: null })}><HandCoins />Un crédit</MenuItem><MenuItem onSelect={() => setOpen({ kind: "asset", item: null })}><Car />Un autre bien : voiture, montre, or…</MenuItem></Menu>;
  const classes = net ? Object.entries(net.classes).filter(([k, v]) => v > 0 && (view !== "financier" || !TANGIBLE.includes(k))).sort((a, b) => b[1] - a[1]) : [];
  const total = sum(classes.map(([, v]) => v));
  const overdrawn = net ? Object.entries(net.classes).filter(([, v]) => v < 0) : []; // un découvert se soustrait, il n'a pas de part
  // Le choix ne sert que s'il change quelque chose.
  const views = net ? VIEWS.filter((v) => v.value === "net" || (v.value === "brut" ? net.debts > 0 : net.realEstate > 0 || net.others > 0)) : [];
  const periods = net ? periodsFor(net.history) : [], span = periods.some((p) => p.value === period) ? period : periods.at(-1)?.value ?? "all";
  const history = net ? sliceOf(net.history, span).map((p) => viewOf(p, view)) : [];
  const shown = history.at(-1), first = history[0], delta = shown && first ? shown.net - first.net : 0;
  const parts = shown && first && history.length > 1 ? changes(first, shown).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)) : [];
  const legend = [...STRATA.filter((s) => history.some((d) => d[s.key] !== 0)).map((s) => ({ name: s.name, color: s.color })), ...(history.some((d) => d.debts > 0) ? debtLegend : [])];

  return (
    <Page title="Patrimoine" actions={<>{!net?.empty && <PdfButton disabled={!net} onError={(e) => toast.error(errorMessage(e))} />}{add}</>}>
      {error && !ready ? <Card><ErrorState error={error} retry={() => void refresh()} /></Card> : !ready ? <><Skeleton className="h-80 rounded-2xl" /><Skeleton className="h-64 rounded-2xl" /></> : net.empty ? (
        <Card><Empty icon={Landmark} title="Commencez par vos comptes" action={<Button onClick={() => setOpen({ kind: "account", item: null })}><Plus />Ajouter un compte</Button>}>Comptes, livrets, placements, immobilier et crédits : Atlas calcule ce que vous possédez vraiment.</Empty></Card>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-end justify-between gap-6 px-5 pt-5 sm:px-7 sm:pt-6">
              <div><p className="text-muted">{VIEW_TEXT[view][0]}</p><p className="display text-5xl font-semibold sm:text-6xl">{m.round(shown?.net ?? net.net)}</p>{history.length > 1 && first && Math.abs(delta) >= 1 && <p className="mt-1 text-muted"><Money value={delta} sign tone round className="font-semibold" />{first.net > 0 && ` (${formatPercent(delta / first.net, { sign: true })})`} depuis {formatMonth(first.month).toLowerCase()}</p>}</div>
              {view === "net" && net.debts > 0 && <dl className="flex gap-10"><div><dt className="text-sm text-muted">Ce que vous possédez</dt><dd className="text-xl font-semibold"><Money value={net.gross} round /></dd></div><div><dt className="text-sm text-muted">Ce que vous devez</dt><dd className="text-xl font-semibold"><Money value={net.debts} round /></dd></div></dl>}
            </div>
            {(views.length > 1 || periods.length > 1) && <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 pt-5 sm:px-7">{views.length > 1 && <Segmented<WealthView> size="sm" label="Vue du patrimoine" value={view} onChange={setView} options={views} />}{periods.length > 1 && <Segmented<Period> size="sm" label="Période" value={span} onChange={setPeriod} options={periods} />}<p className="basis-full text-sm text-muted">{VIEW_TEXT[view][1]}</p></div>}
            {total > 0 && <div className="px-5 pt-5 sm:px-7"><div role="img" aria-label={`Répartition : ${classes.map(([k, v]) => `${k} ${formatShare(v / total)}`).join(", ")}`} className="flex h-7 gap-0.5 overflow-hidden rounded-lg">{classes.map(([k, v]) => <div key={k} title={`${k} : ${m.round(v)}`} className="min-w-1 rounded-[4px]" style={{ flexGrow: v, flexBasis: 0, background: CLASS_COLOR[k] ?? "var(--c-gray)" }} />)}</div>
              <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-3">{classes.map(([k, v]) => <li key={k}><span className="flex items-center gap-1.5 text-sm text-muted"><span className="size-2.5 rounded-[3px]" style={{ background: CLASS_COLOR[k] ?? "var(--c-gray)" }} />{k}</span><span className="font-semibold"><Money value={v} round /> <span className="font-normal text-muted">{formatShare(v / total)}</span></span></li>)}{overdrawn.map(([k, v]) => <li key={k}><span className="block text-sm text-muted">{k}, à découvert</span><span className="font-semibold text-bad"><Money value={v} round /></span></li>)}</ul></div>}
            {history.length > 1 ? <><div className="mt-5 border-t border-line px-3 pt-4 sm:px-5"><Relief data={history} name={VIEW_TEXT[view][0]} /></div><div className="px-5 pb-2 pt-3 sm:px-7">{legend.length > 1 && <Legend items={legend} />}</div>{parts.length > 1 && <div className="border-t border-line px-5 py-4 sm:px-7"><h2 className="font-semibold">D’où vient cette variation</h2><ul className="mt-2 grid gap-x-10 gap-y-1.5 sm:grid-cols-2">{parts.map((p) => <li key={p.key} className="flex items-baseline justify-between gap-3"><span className="text-muted">{p.key === "debts" && p.amount < 0 ? "Nouveaux crédits" : PART_NAME[p.key]}</span><Money value={p.amount} sign tone round className="font-semibold" /></li>)}</ul></div>}<ChartTable className="sm:px-7" caption={`${VIEW_TEXT[view][0]} par mois`} head={["Mois", VIEWS.find((v) => v.value === view)!.label]} rows={[...history].reverse().map((d) => [formatMonth(d.month), m.round(d.net)])} /></> : <div className="h-6" />}
          </Card>

          <Card><CardHeader title="Comptes et livrets"><Money value={net.cash} round className="text-lg font-semibold" /><Button size="icon-sm" variant="ghost" aria-label="Ajouter un compte" onClick={() => setOpen({ kind: "account", item: null })}><Plus /></Button></CardHeader>
            <ul className="px-2 py-3">{accounts.map((a) => <li key={a.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-sunken/60"><IconTile icon={a.type === "savings" ? "piggy-bank" : a.type === "credit" ? "credit-card" : a.type === "cash" ? "banknote" : "wallet"} color={a.color} />
              <Link href={`/transactions?compte=${a.id}`} className="min-w-0 flex-1"><span className="line-clamp-2 break-words font-medium leading-tight">{a.name}</span><span className="block truncate text-sm text-muted">{a.institution ?? ACCOUNT_TYPES[a.type]}{a.interestRate ? `, ${a.interestRate.toLocaleString("fr-FR")} % par an` : ""}{a.count > 0 && `, ${plural(a.count, "opération")}`}</span></Link>
              <Money value={a.balance} currency={a.currency} className="font-semibold" /><Button variant="ghost" size="icon-sm" aria-label={`Modifier ${a.name}`} onClick={() => setOpen({ kind: "account", item: a })}><Pencil /></Button></li>)}
              {!accounts.length && <li className="px-3 py-3 text-muted">Aucun compte. Ajoutez-en un pour suivre vos opérations.</li>}</ul></Card>

          {!!inv?.portfolios.length && <Card><CardHeader title="Placements"><Money value={inv.value} round className="text-lg font-semibold" /></CardHeader><ul className="px-2 py-3">{inv.portfolios.map((p) => <li key={p.id}><Link href={`/investissements#${p.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-sunken/60"><IconTile icon="trending-up" color={p.color} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span><span className="text-sm text-muted">{[PORTFOLIO_LABELS[p.type], p.holdings.length ? plural(p.holdings.length, "ligne") : ""].filter((x) => x && x !== p.name).join(", ")}</span></span><span className="text-right"><Money value={p.value} className="block font-semibold" />{p.cost > 0 && <Money value={p.gain} sign tone className="text-sm" />}</span><ChevronRight className="size-4 text-muted" /></Link></li>)}</ul></Card>}

          <Card><CardHeader title="Immobilier">{estates.length > 0 && <Money value={net.realEstate} round className="text-lg font-semibold" />}<Button size="icon-sm" variant="ghost" aria-label="Ajouter un bien" onClick={() => setOpen({ kind: "estate", item: null })}><Plus /></Button></CardHeader>
            {estates.length ? <ul className="px-2 py-3">{estates.map((e) => <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-sunken/60"><IconTile icon={e.type === "locatif" ? "key" : "home"} color="magenta" />
              <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 font-medium">{e.name}<Badge>{ESTATE_TYPES[e.type as keyof typeof ESTATE_TYPES] ?? "Autre"}</Badge>{e.share < 100 && <Badge>Votre part : {e.share.toLocaleString("fr-FR")} %</Badge>}{e.purchaseDate > today() && <Badge tone="warn">À venir</Badge>}</p>
              <span className="text-right"><Money value={e.owned} round className="block font-semibold" /><Money value={e.gain} sign tone round className="text-sm" /></span><Button variant="ghost" size="icon-sm" aria-label={`Modifier ${e.name}`} onClick={() => setOpen({ kind: "estate", item: e })}><Pencil /></Button>
                <div className="-mt-1 basis-full space-y-0.5 sm:-mt-3 sm:pl-11"><p className="text-sm text-muted">{e.purchaseDate > today() ? "Achat prévu à" : "Acheté"} {m.round(e.purchasePrice)} en {formatMonth(monthOf(e.purchaseDate)).toLowerCase()}{e.surface ? `, ${m.round(e.currentValue / e.surface)}/m²` : ""}{e.loan && e.loan.remaining > 0 && <>, il reste {m.round(e.loan.remaining)} à rembourser</>}</p>
                {e.grossYield !== null && <p className="text-sm text-muted">Rendement {formatPercent(e.grossYield)} brut, {formatPercent(e.netYield ?? 0)} après charges. {e.cashflow !== null && <><Money value={e.cashflow} sign tone round /> par mois</>}</p>}</div></li>)}</ul>
              : <p className="px-5 pb-5 pt-2 text-muted">Résidence principale, location, SCI : suivez leur valeur et leur rendement.</p>}</Card>

          <Card><CardHeader title="Autres biens">{assets.length > 0 && <Money value={net.others} round className="text-lg font-semibold" />}<Button size="icon-sm" variant="ghost" aria-label="Ajouter un autre bien" onClick={() => setOpen({ kind: "asset", item: null })}><Plus /></Button></CardHeader>
            {assets.length ? <ul className="px-2 py-3">{assets.map((a) => { const kind = ASSET_KINDS[a.type as AssetKind] ?? ASSET_KINDS.autre; return <li key={a.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-sunken/60"><IconTile icon={kind.icon} color={kind.color} />
              <div className="min-w-0 flex-1"><p className="flex flex-wrap items-center gap-x-2 font-medium">{a.name}{a.share < 100 && <Badge>Votre part : {a.share.toLocaleString("fr-FR")} %</Badge>}{a.coming && <Badge tone="warn">À venir</Badge>}</p><p className="text-sm text-muted">{kind.label}, {a.coming ? "achat prévu" : "acheté"} {m.round(a.purchasePrice)} en {formatMonth(monthOf(a.purchaseDate)).toLowerCase()}{a.yearlyChange !== 0 && `, ${formatPercent(a.yearlyChange / 100, { sign: true })} par an`}</p></div>
              <span className="text-right"><Money value={a.coming ? a.value : a.owned} round className="block font-semibold" />{!a.coming && a.purchasePrice > 0 && <Money value={a.gain} sign tone round className="text-sm" />}</span><Button variant="ghost" size="icon-sm" aria-label={`Modifier ${a.name}`} onClick={() => setOpen({ kind: "asset", item: a })}><Pencil /></Button></li>; })}</ul>
              : <p className="px-5 pb-5 pt-2 text-muted">Voiture, montre, or, œuvre d’art, parts de société : ajoutez ce qui a de la valeur, Atlas suit son évolution.</p>}</Card>

          <Card><CardHeader title="Crédits">{loans.length > 0 && <Money value={-net.debts} round className="text-lg font-semibold" />}<Button size="icon-sm" variant="ghost" aria-label="Ajouter un crédit" onClick={() => setOpen({ kind: "loan", item: null })}><Plus /></Button></CardHeader>
            {loans.length ? <ul className="px-2 py-3">{loans.map((l) => <li key={l.id} className="rounded-xl px-3 py-3 hover:bg-sunken/60"><div className="flex flex-wrap items-center gap-3"><IconTile icon="landmark" color="brown" /><p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 font-medium">{l.name}{l.finished && <Badge tone="good">Remboursé</Badge>}{l.releasedOn > today() && <Badge tone="warn">À venir</Badge>}{l.realEstates[0] && <Badge><Link2 />{l.realEstates[0].name}</Badge>}</p>
              <span className="text-right"><Money value={l.remaining} round className="block font-semibold" /><span className="text-sm text-muted">{l.releasedOn > today() ? "à emprunter" : "à rembourser"}</span></span><Button variant="ghost" size="icon-sm" aria-label={`Modifier ${l.name}`} onClick={() => setOpen({ kind: "loan", item: l })}><Pencil /></Button><p className="-mt-1 basis-full sm:-mt-3 sm:pl-11 text-sm text-muted">{l.lender || LOAN_TYPES[l.type as keyof typeof LOAN_TYPES]}, {l.interestRate.toLocaleString("fr-FR")} %, {l.finished ? "terminé en" : <>{m.full(l.payment)} par mois {l.startDate > today() && <>à partir de {formatMonth(monthOf(l.startDate)).toLowerCase()} et </>}jusqu’en</>} {formatMonth(monthOf(l.endDate)).toLowerCase()}</p></div>
              <Meter className="mt-3" label={`${l.name} : part remboursée`} value={l.repaid} max={l.initialAmount} /><p className="mt-1.5 flex flex-wrap justify-between gap-2 text-sm text-muted"><span>{formatPercent(l.progress, { digits: 0 })} du capital remboursé{l.interestLeft > 0 && <>, encore {m.round(l.interestLeft)} d’intérêts et d’assurance</>}</span><Button variant="link" size="inline" className="text-sm" onClick={() => setOpen({ kind: "schedule", item: l })}>Tableau d’amortissement</Button></p></li>)}</ul>
              : <p className="px-5 pb-5 pt-2 text-muted">Ajoutez vos crédits : le capital restant dû se met à jour chaque mois.</p>}</Card>
        </>
      )}
      {open?.kind === "account" && <AccountDialog key={open.item?.id} account={open.item} onOpenChange={close} />}
      {open?.kind === "loan" && <LoanDialog key={open.item?.id} loan={open.item} onOpenChange={close} />}
      {open?.kind === "estate" && <EstateDialog key={open.item?.id} estate={open.item} loans={loans ?? []} onOpenChange={close} />}
      {open?.kind === "asset" && <AssetDialog key={open.item?.id} asset={open.item} onOpenChange={close} />}
      {open?.kind === "schedule" && <ScheduleDialog loan={open.item} onOpenChange={close} />}
    </Page>
  );
}

function ScheduleDialog({ loan, onOpenChange }: { loan: LoanDto; onOpenChange: (v: boolean) => void }) {
  const m = useMoney();
  const rows = schedule(loan);
  return (
    <Dialog open onOpenChange={onOpenChange} title="Tableau d’amortissement" description={`${loan.name}. Coût total du crédit : ${m.round(loan.totalCost)}.`} className="sm:max-w-2xl"><DialogBody className="p-0 sm:px-0">
      <table className="num w-full text-sm"><thead className="sticky top-0 bg-sunken"><tr>{["Échéance", "Mensualité", "Capital", "Intérêts", "Reste dû"].map((h, i) => <th key={h} className={`px-4 py-2.5 font-medium ${i ? "text-right" : "text-left"} ${i === 1 || i === 3 ? "hidden sm:table-cell" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.index} className={`border-t border-line ${r.index <= loan.paidMonths ? "text-muted" : ""} ${r.index === loan.paidMonths + 1 ? "bg-primary-soft" : ""}`}><td className="px-4 py-1.5">{formatDay(r.date)}</td><td className="hidden px-4 text-right sm:table-cell">{m.full(r.payment)}</td><td className="px-4 text-right">{m.full(r.principal)}</td><td className="hidden px-4 text-right sm:table-cell">{m.full(r.interest)}</td><td className="px-4 text-right">{m.full(r.remaining)}</td></tr>)}</tbody></table>
    </DialogBody></Dialog>
  );
}
