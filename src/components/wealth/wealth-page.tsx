"use client";

import { Building2, ChevronRight, HandCoins, Landmark, Link2, Pencil, Plus, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { ChartTable, debtLegend, Legend, Relief, STRATA } from "@/components/charts";
import { IconTile } from "@/components/icon";
import { Page } from "@/components/layout/page";
import { Money, useMoney } from "@/components/privacy";
import { Badge, Card, CardHeader, Empty, ErrorState, Meter, Skeleton } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody } from "@/components/ui/dialog";
import { Menu, MenuItem } from "@/components/ui/menu";
import { errorMessage, refresh, useApi } from "@/lib/client";
import { formatDay, formatMonth, monthOf, today } from "@/lib/dates";
import { schedule } from "@/lib/loans";
import { formatPercent, formatShare, sum } from "@/lib/money";
import { PORTFOLIO_LABELS } from "@/lib/portfolios";
import { plural } from "@/lib/text";
import type { AccountDto, InvestmentsDto, LoanDto, NetWorthDto, RealEstateDto } from "@/lib/server/wealth";
import { ACCOUNT_TYPES, AccountDialog } from "./account-dialog";
import { PdfButton } from "./pdf-button";
import { ESTATE_TYPES, EstateDialog, LOAN_TYPES, LoanDialog } from "./estate-loan-dialogs";

/** Mêmes couleurs que la courbe : tous les placements sont des nuances de la même couche. */
const shade = (part: number) => `color-mix(in oklab, var(--stratum-2) ${part}%, var(--surface))`;
const CLASS_COLOR: Record<string, string> = { "Liquidités": "var(--stratum-1)", "Immobilier": "var(--stratum-3)", "Actions et fonds": "var(--stratum-2)", "Assurance vie": shade(72), "Obligations": shade(58), "Crypto": shade(46), "Autres placements": shade(34) };

type Open = { kind: "account"; item: AccountDto | null } | { kind: "loan"; item: LoanDto | null } | { kind: "estate"; item: RealEstateDto | null } | { kind: "schedule"; item: LoanDto } | null;

export function WealthPage() {
  const m = useMoney();
  const [open, setOpen] = React.useState<Open>(null);
  const { data: net, error: e1 } = useApi<NetWorthDto>("/api/networth");
  const { data: accounts, error: e2 } = useApi<AccountDto[]>("/api/accounts");
  const { data: inv } = useApi<InvestmentsDto>("/api/investments");
  const { data: loans, error: e3 } = useApi<LoanDto[]>("/api/loans");
  const { data: estates, error: e4 } = useApi<RealEstateDto[]>("/api/realestate");
  const ready = net && accounts && loans && estates, error = e1 ?? e2 ?? e3 ?? e4;
  const close = () => setOpen(null);
  const add = <Menu trigger={<Button><Plus />Ajouter</Button>}><MenuItem onSelect={() => setOpen({ kind: "account", item: null })}><Wallet />Un compte ou un livret</MenuItem><MenuItem asChild><Link href="/investissements"><TrendingUp />Un placement</Link></MenuItem><MenuItem onSelect={() => setOpen({ kind: "estate", item: null })}><Building2 />Un bien immobilier</MenuItem><MenuItem onSelect={() => setOpen({ kind: "loan", item: null })}><HandCoins />Un crédit</MenuItem></Menu>;
  const classes = net ? Object.entries(net.classes).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]) : [];
  const total = sum(classes.map(([, v]) => v));
  const overdrawn = net ? Object.entries(net.classes).filter(([, v]) => v < 0) : []; // un découvert se soustrait, il n'a pas de part
  const legend = net ? [...STRATA.filter((s) => net.history.some((d) => d[s.key] !== 0)).map((s) => ({ name: s.name, color: s.color })), ...(net.debts ? debtLegend : [])] : [];

  return (
    <Page title="Patrimoine" actions={<>{!net?.empty && <PdfButton disabled={!net} onError={(e) => toast.error(errorMessage(e))} />}{add}</>}>
      {error && !ready ? <Card><ErrorState error={error} retry={() => void refresh()} /></Card> : !ready ? <><Skeleton className="h-80 rounded-2xl" /><Skeleton className="h-64 rounded-2xl" /></> : net.empty ? (
        <Card><Empty icon={Landmark} title="Commencez par vos comptes" action={<Button onClick={() => setOpen({ kind: "account", item: null })}><Plus />Ajouter un compte</Button>}>Comptes, livrets, placements, immobilier et crédits : Atlas calcule ce que vous possédez vraiment.</Empty></Card>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-end justify-between gap-6 px-5 pt-5 sm:px-7 sm:pt-6">
              <div><p className="text-muted">Patrimoine net</p><p className="display text-5xl font-semibold sm:text-6xl">{m.round(net.net)}</p></div>
              {net.debts > 0 && <dl className="flex gap-10"><div><dt className="text-sm text-muted">Ce que vous possédez</dt><dd className="text-xl font-semibold"><Money value={net.gross} round /></dd></div><div><dt className="text-sm text-muted">Ce que vous devez</dt><dd className="text-xl font-semibold"><Money value={net.debts} round /></dd></div></dl>}
            </div>
            {total > 0 && <div className="px-5 pt-6 sm:px-7"><div role="img" aria-label={`Répartition : ${classes.map(([k, v]) => `${k} ${formatShare(v / total)}`).join(", ")}`} className="flex h-7 gap-0.5 overflow-hidden rounded-lg">{classes.map(([k, v]) => <div key={k} title={`${k} : ${m.round(v)}`} className="min-w-1 rounded-[4px]" style={{ flexGrow: v, flexBasis: 0, background: CLASS_COLOR[k] ?? "var(--c-gray)" }} />)}</div>
              <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-3">{classes.map(([k, v]) => <li key={k}><span className="flex items-center gap-1.5 text-sm text-muted"><span className="size-2.5 rounded-[3px]" style={{ background: CLASS_COLOR[k] ?? "var(--c-gray)" }} />{k}</span><span className="font-semibold"><Money value={v} round /> <span className="font-normal text-muted">{formatShare(v / total)}</span></span></li>)}{overdrawn.map(([k, v]) => <li key={k}><span className="block text-sm text-muted">{k}, à découvert</span><span className="font-semibold text-bad"><Money value={v} round /></span></li>)}</ul></div>}
            {net.history.length > 1 ? <><div className="mt-5 border-t border-line px-3 pt-4 sm:px-5"><Relief data={net.history} /></div><div className="px-5 pb-2 pt-3 sm:px-7">{legend.length > 1 && <Legend items={legend} />}</div><ChartTable className="sm:px-7" caption="Patrimoine net par mois" head={["Mois", "Net"]} rows={[...net.history].reverse().map((d) => [formatMonth(d.month), m.round(d.net)])} /></> : <div className="h-6" />}
          </Card>

          <Card><CardHeader title="Comptes et livrets"><Money value={net.cash} round className="text-lg font-semibold" /><Button size="icon-sm" variant="ghost" aria-label="Ajouter un compte" onClick={() => setOpen({ kind: "account", item: null })}><Plus /></Button></CardHeader>
            <ul className="px-2 py-3">{accounts.map((a) => <li key={a.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-sunken/60"><IconTile icon={a.type === "savings" ? "piggy-bank" : a.type === "credit" ? "credit-card" : a.type === "cash" ? "banknote" : "wallet"} color={a.color} />
              <Link href={`/transactions?compte=${a.id}`} className="min-w-0 flex-1"><span className="line-clamp-2 break-words font-medium leading-tight">{a.name}</span><span className="block truncate text-sm text-muted">{a.institution ?? ACCOUNT_TYPES[a.type]}{a.interestRate ? `, ${a.interestRate.toLocaleString("fr-FR")} % par an` : ""}{a.count > 0 && `, ${plural(a.count, "opération")}`}</span></Link>
              <Money value={a.balance} currency={a.currency} className="font-semibold" /><Button variant="ghost" size="icon-sm" aria-label={`Modifier ${a.name}`} onClick={() => setOpen({ kind: "account", item: a })}><Pencil /></Button></li>)}
              {!accounts.length && <li className="px-3 py-3 text-muted">Aucun compte. Ajoutez-en un pour suivre vos opérations.</li>}</ul></Card>

          {!!inv?.portfolios.length && <Card><CardHeader title="Placements"><Money value={inv.value} round className="text-lg font-semibold" /></CardHeader><ul className="px-2 py-3">{inv.portfolios.map((p) => <li key={p.id}><Link href={`/investissements#${p.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-sunken/60"><IconTile icon="trending-up" color={p.color} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span><span className="text-sm text-muted">{[PORTFOLIO_LABELS[p.type], p.holdings.length ? plural(p.holdings.length, "ligne") : ""].filter((x) => x && x !== p.name).join(", ")}</span></span><span className="text-right"><Money value={p.value} className="block font-semibold" />{p.cost > 0 && <Money value={p.gain} sign tone className="text-sm" />}</span><ChevronRight className="size-4 text-muted" /></Link></li>)}</ul></Card>}

          <Card><CardHeader title="Immobilier">{estates.length > 0 && <Money value={net.realEstate} round className="text-lg font-semibold" />}<Button size="icon-sm" variant="ghost" aria-label="Ajouter un bien" onClick={() => setOpen({ kind: "estate", item: null })}><Plus /></Button></CardHeader>
            {estates.length ? <ul className="px-2 py-3">{estates.map((e) => <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-sunken/60"><IconTile icon={e.type === "locatif" ? "key" : "home"} color="magenta" />
              <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 font-medium">{e.name}<Badge>{ESTATE_TYPES[e.type as keyof typeof ESTATE_TYPES] ?? "Autre"}</Badge>{e.purchaseDate > today() && <Badge tone="warn">À venir</Badge>}</p>
              <span className="text-right"><Money value={e.currentValue} round className="block font-semibold" /><Money value={e.gain} sign tone round className="text-sm" /></span><Button variant="ghost" size="icon-sm" aria-label={`Modifier ${e.name}`} onClick={() => setOpen({ kind: "estate", item: e })}><Pencil /></Button>
                <div className="-mt-1 basis-full space-y-0.5 sm:-mt-3 sm:pl-11"><p className="text-sm text-muted">{e.purchaseDate > today() ? "Achat prévu à" : "Acheté"} {m.round(e.purchasePrice)} en {formatMonth(monthOf(e.purchaseDate)).toLowerCase()}{e.surface ? `, ${m.round(e.currentValue / e.surface)}/m²` : ""}{e.loan && e.loan.remaining > 0 && <>, il reste {m.round(e.loan.remaining)} à rembourser</>}</p>
                {e.grossYield !== null && <p className="text-sm text-muted">Rendement {formatPercent(e.grossYield)} brut, {formatPercent(e.netYield ?? 0)} après charges. {e.cashflow !== null && <><Money value={e.cashflow} sign tone round /> par mois</>}</p>}</div></li>)}</ul>
              : <p className="px-5 pb-5 pt-2 text-muted">Résidence principale, location, SCI : suivez leur valeur et leur rendement.</p>}</Card>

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
