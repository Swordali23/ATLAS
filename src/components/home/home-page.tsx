"use client";

import { ArrowRight, BellRing, Check, CircleAlert, CloudOff, DatabaseBackup, FileUp, ScanSearch, SlidersHorizontal, Tag, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { useCategories } from "@/components/category-picker";
import { ChartTable, NetCurve, STRATA } from "@/components/charts";
import { IconTile } from "@/components/icon";
import { Page } from "@/components/layout/page";
import { useTxEditor } from "@/components/layout/shell";
import { Money, useMoney } from "@/components/privacy";
import { ForecastList, overdraft, useForecasts } from "@/components/recurring/forecast";
import { dueLabel, type RecurringData } from "@/components/recurring/recurring-page";
import { RestoreButton } from "@/components/settings/restore";
import { TransactionRow } from "@/components/transactions/transaction-row";
import { Card, CardHeader, ErrorState, Meter, Segmented, Skeleton } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { AccountDialog } from "@/components/wealth/account-dialog";
import { useApi } from "@/lib/client";
import { statementsDue } from "@/lib/import/due";
import { addDays, currentMonth, formatMonth, formatMonthName, monthEnd, monthStart, today } from "@/lib/dates";
import { formatPercent } from "@/lib/money";
import { periodsFor, sliceOf, type Period } from "@/lib/networth";
import { plural } from "@/lib/text";
import type { BudgetDto, ReportDto, TxDto } from "@/lib/server/queries";
import type { AccountDto, NetWorthDto } from "@/lib/server/wealth";
import { cn } from "@/lib/utils";

interface Recent { items: TxDto[]; total: number }

export function HomePage() {
  const month = currentMonth();
  const { data: net, error, mutate } = useApi<NetWorthDto>("/api/networth");
  const { data: budget } = useApi<BudgetDto>(`/api/budget?month=${month}`);
  const { data: recent, error: listError, mutate: retryList } = useApi<Recent>("/api/transactions?size=6");
  const { data: accounts } = useApi<AccountDto[]>("/api/accounts");
  const names = React.useMemo(() => new Map(accounts?.map((a) => [a.id, a.name])), [accounts]);
  if (error && !net) return <Page title="Accueil"><Card><ErrorState error={error} retry={() => mutate()} /></Card></Page>;
  if (listError && !recent) return <Page title="Accueil"><Card><ErrorState error={listError} retry={() => retryList()} /></Card></Page>;
  if (!net || !recent) return (
    <Page title="Accueil">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)]"><Skeleton className="h-[32rem] rounded-2xl sm:h-[29rem]" /><div className="flex flex-col gap-5"><Skeleton className="h-48 rounded-2xl" /><Skeleton className="h-40 flex-1 rounded-2xl" /></div></div>
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]"><Skeleton className="h-96 rounded-2xl" /><Skeleton className="h-96 rounded-2xl" /></div>
    </Page>
  );
  if (net.empty && !recent.total) return <Welcome />;
  return (
    <Page title="Accueil">
      <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)]">
        <NetWorthCard net={net} />
        <div className="flex flex-col gap-5"><MonthCard budget={budget} /><Todo budget={budget} recent={recent} net={net} /></div>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
        <Card className="pb-3"><CardHeader title="Dernières opérations"><Button asChild variant="link" size="inline"><Link href="/transactions">Tout voir<ArrowRight /></Link></Button></CardHeader>
          {recent.items.length ? <ul className="px-2 pt-2">{recent.items.map((t) => <TransactionRow key={t.id} tx={t} showDate accounts={names} />)}</ul> : <p className="px-5 py-6 text-muted">Aucune opération pour l’instant. <Link href="/import" className="text-primary underline underline-offset-4">Importer un relevé</Link></p>}</Card>
        <Upcoming />
      </div>
    </Page>
  );
}

function NetWorthCard({ net }: { net: NetWorthDto }) {
  const m = useMoney();
  const [period, setPeriod] = React.useState<Period>("12");
  const periods = periodsFor(net.history).filter((p) => p.value !== "year"), span = periods.some((p) => p.value === period) ? period : periods.at(-1)?.value ?? "all";
  const data = sliceOf(net.history, span);
  const previous = net.history.at(-2);
  const change = previous ? net.net - previous.net : 0;
  const present = STRATA.filter((s) => data.some((d) => d[s.key] !== 0));
  return (
    <Card className="flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-4 px-5 pt-5 sm:px-7 sm:pt-6">
        <div><p className="text-muted">Patrimoine net</p><p className="display text-5xl font-semibold sm:text-6xl">{m.round(net.net)}</p>
          {previous && Math.abs(change) >= 1 && <p className="mt-1 text-muted"><Money value={change} sign tone round className="font-semibold" />{previous.net > 0 && ` (${formatPercent(change / previous.net, { sign: true })})`} depuis fin {formatMonthName(previous.month)}</p>}</div>
        {periods.length > 1 && <Segmented<Period> size="sm" label="Durée" value={span} onChange={setPeriod} options={periods} />}
      </div>
      {data.length > 1 ? <><div className="mt-4 flex-1 px-3 sm:px-5"><NetCurve data={data} height={290} /></div><ChartTable className="pt-3 sm:px-7" caption="Patrimoine par mois" head={["Mois", ...present.map((x) => x.name), ...(net.debts ? ["Crédits"] : []), "Net"]} rows={[...data].reverse().map((d) => [formatMonth(d.month), ...present.map((s) => m.round(d[s.key])), ...(net.debts ? [m.round(-d.debts)] : []), m.round(d.net)])} /></>
        : <p className="px-5 pb-6 pt-4 text-muted sm:px-7">Votre courbe se dessinera au fil des mois, ou dès que vous importez un relevé plus ancien.</p>}
    </Card>
  );
}

function MonthCard({ budget: b }: { budget: BudgetDto | undefined }) {
  const m = useMoney();
  if (!b) return <Skeleton className="h-48 rounded-2xl" />;
  const has = b.available > 0;
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3"><h2 className="text-lg font-semibold">{formatMonth(b.month)}</h2><Button asChild variant="link" size="inline"><Link href="/budget">Budget<ArrowRight /></Link></Button></div>
      {has ? <><p className={cn("display mt-2 text-4xl font-semibold", b.left < 0 && "text-bad")}>{m.round(Math.abs(b.left))}</p><p className="text-muted">{b.left < 0 ? "au-dessus du budget" : <>à dépenser, soit <strong className="font-semibold text-ink">{m.round(b.perDay)} par jour</strong></>}</p><Meter className="mt-4 h-2.5" label="Budget dépensé" value={b.spent} max={b.available} tone={b.state} mark={b.progress} /></>
        : <><p className="display mt-2 text-4xl font-semibold">{m.round(b.expense)}</p><p className="text-muted">dépensés, pour {m.round(b.income)} de revenus</p><Button asChild variant="soft" size="sm" className="mt-4"><Link href="/budget"><SlidersHorizontal />Définir mon budget</Link></Button></>}
    </Card>
  );
}

function Todo({ budget, recent, net }: { budget: BudgetDto | undefined; recent: Recent; net: NetWorthDto }) {
  const { data: badges, error: e1 } = useApi<{ alerts: number; unsorted: number }>("/api/badges");
  const { data: imports, error: e2 } = useApi<{ accountId: string; periodEnd: string; createdAt: string; account: { name: string } }[]>("/api/imports");
  const forecasts = useForecasts();
  const month = currentMonth();
  const { data: report, error: e3 } = useApi<ReportDto>(`/api/report?from=${monthStart(month)}&to=${monthEnd(month)}`);
  // Tout arrive ensemble : pas de « Tout est à jour » affiché trop tôt, ni de liste qui s’allonge sous les yeux.
  const ready = budget && forecasts && (badges || e1) && (imports || e2) && (report || e3);
  const odd = report?.checks.filter((c) => c.group === "verify").length ?? 0;
  const items: { icon: LucideIcon; text: string; href: string; tone?: "warn" }[] = [];
  if (net.missingRates.length) items.push({ icon: CloudOff, text: `Taux de change inconnu pour ${net.missingRates.join(", ")} : ces montants sont comptés un pour un`, href: "/patrimoine" });
  if (net.offline && !net.refreshing) items.push({ icon: CloudOff, text: "Cours indisponibles : derniers prix connus utilisés", href: "/investissements" });
  if (badges?.alerts) items.push({ icon: BellRing, text: `${plural(badges.alerts, "alerte de prix atteinte", "alertes de prix atteintes")}`, href: "/investissements", tone: "warn" });
  const over = budget?.items.filter((x) => x.state === "over" && !x.isNeutral && x.budget > 0) ?? [];
  if (over.length) items.push({ icon: CircleAlert, text: over.length > 2 ? `${over.length} budgets dépassés` : over.length === 2 ? `Budgets ${over[0].name} et ${over[1].name} dépassés` : `Budget ${over[0].name} dépassé`, href: "/budget", tone: "warn" });
  if (odd) items.push({ icon: ScanSearch, text: `${plural(odd, "point", "points")} à vérifier dans vos dépenses`, href: "/bilan", tone: "warn" });
  if (badges?.unsorted) items.push({ icon: Tag, text: plural(badges.unsorted, "opération à classer", "opérations à classer"), href: "/transactions?categorie=Autre" });
  for (const f of forecasts ?? []) if (f.low < 0 && f.account.balance >= 0) items.unshift({ icon: CircleAlert, text: `${f.account.name} : ${overdraft(f.lowDate).toLowerCase()}`, href: "/recurrents", tone: "warn" });
  const due = statementsDue((imports ?? []).map((i) => ({ accountId: i.accountId, accountName: i.account.name, periodEnd: i.periodEnd, importedOn: today(new Date(i.createdAt)) })), today());
  if (due.length > 2) items.push({ icon: FileUp, text: `${due.length} comptes ont un relevé à importer`, href: "/import" });
  else for (const d of due) { const name = formatMonthName(d.month).toLowerCase(); items.push({ icon: FileUp, text: d.since === d.month ? `${d.account} : relevé ${/^[aeio]/.test(name) ? "d’" : "de "}${name} à importer` : `${d.account} : relevés à importer depuis ${formatMonthName(d.since).toLowerCase()}`, href: "/import" }); }
  if (!recent.total) items.push({ icon: FileUp, text: "Importer un premier relevé", href: "/import" });
  return (
    <Card className="flex-1 pb-3"><CardHeader title="À regarder" />
      {!ready ? <div className="space-y-3 px-5 pb-2 pt-4" aria-busy>{["w-3/4", "w-2/3", "w-4/5"].map((w) => <Skeleton key={w} className={cn("h-7", w)} />)}</div> : items.length ? <ul className="px-2 pt-2">{items.map((i) => <li key={i.text}><Link href={i.href} className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-sunken/60"><i.icon className={cn("size-[18px] shrink-0", i.tone === "warn" ? "text-warn" : "text-muted")} /><span className="flex-1">{i.text}</span><ArrowRight className="size-4 text-muted" /></Link></li>)}</ul>
        : <p className="flex items-center gap-2 px-5 py-4 text-muted"><Check className="size-5 text-good" />Tout est à jour.</p>}
    </Card>
  );
}

function Upcoming() {
  const { data, error, mutate } = useApi<RecurringData>("/api/recurring");
  const { find } = useCategories();
  const soon = data?.items.filter((i) => i.isActive && i.nextDue <= addDays(today(), 31)).slice(0, 6) ?? [];
  return (
    <Card className="pb-3"><CardHeader title="Prochaines échéances"><Button asChild variant="link" size="inline"><Link href="/recurrents">Tout voir<ArrowRight /></Link></Button></CardHeader>
      {error && !data ? <ErrorState error={error} retry={() => mutate()} /> : !data ? <Skeleton className="mx-5 mt-4 h-24" /> : soon.length ? <ul className="px-2 pt-2">{soon.map((i) => { const c = find(i.category ?? "Autre", i.type); return <li key={i.id} className="flex items-center gap-3 px-3 py-2"><IconTile icon={c?.icon ?? "repeat"} color={c?.color ?? "gray"} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{i.description}</span><span className="text-sm text-muted">{dueLabel(i.nextDue)}</span></span><Money value={i.type === "income" ? i.amount : -i.amount} sign currency={i.account.currency} className={cn("font-semibold", i.type === "income" && "text-good")} /></li>; })}</ul>
        : <p className="px-5 py-4 text-muted">{data?.detected.length ? <>{plural(data.detected.length, "abonnement repéré", "abonnements repérés")} dans vos opérations. <Link href="/recurrents" className="text-primary underline underline-offset-4">Les vérifier</Link></> : "Rien de prévu dans les 30 prochains jours."}</p>}
      <ForecastList compact />
    </Card>
  );
}

function Welcome() {
  const { create } = useTxEditor();
  const [account, setAccount] = React.useState(false);
  const steps: { icon: LucideIcon; title: string; text: string; action: React.ReactNode }[] = [
    { icon: FileUp, title: "Importez un relevé", text: "Le fichier PDF, CSV, Excel ou OFX de votre banque. Atlas trie les dépenses et fait le bilan de la période.", action: <Button asChild><Link href="/import">Importer un relevé</Link></Button> },
    { icon: Wallet, title: "Ou ajoutez vos comptes", text: "Compte courant, livret, espèces : indiquez simplement le solde du jour.", action: <Button variant="secondary" onClick={() => setAccount(true)}>Ajouter un compte</Button> },
    { icon: TrendingUp, title: "Suivez vos placements", text: "PEA, compte-titres, crypto, assurance vie : les cours se mettent à jour tout seuls.", action: <Button asChild variant="secondary"><Link href="/investissements">Ajouter un portefeuille</Link></Button> },
  ];
  return (
    <Page title="Bienvenue dans Atlas" intro="Vos dépenses, votre budget et vos placements au même endroit. Tout reste sur cet ordinateur.">
      <Card className="divide-y divide-line">{steps.map((s) => <div key={s.title} className="flex flex-wrap items-center gap-x-5 gap-y-3 p-5 sm:p-6"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><s.icon className="size-6" /></span><div className="min-w-56 flex-1"><h2 className="text-lg font-semibold">{s.title}</h2><p className="text-muted">{s.text}</p></div>{s.action}</div>)}</Card>
      <Card className="flex flex-wrap items-center gap-x-5 gap-y-3 p-5"><div className="min-w-56 flex-1"><h2 className="font-semibold">Vous aviez déjà Atlas ?</h2><p className="text-sm text-muted">Choisissez votre sauvegarde (.json), ou le fichier « dev.db » du dossier « prisma » de l’ancien Atlas.</p></div><RestoreButton empty><DatabaseBackup />Reprendre mes données</RestoreButton></Card>
      <p className="text-sm text-muted">Vous pouvez aussi <button type="button" onClick={() => create()} className="text-primary underline underline-offset-4">saisir une opération à la main</button> une fois un compte créé.</p>
      {account && <AccountDialog onOpenChange={setAccount} account={null} />}
    </Page>
  );
}
