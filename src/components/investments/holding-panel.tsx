"use client";

import { Bell, BellRing, Pencil, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { PriceChart } from "@/components/charts";
import { Money, useMoney } from "@/components/privacy";
import { Segmented, Skeleton } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, useConfirm } from "@/components/ui/dialog";
import { AmountInput, Select, toNumber } from "@/components/ui/fields";
import { errorMessage, save, useApi } from "@/lib/client";
import { formatDay } from "@/lib/dates";
import { formatPercent, formatPrice } from "@/lib/money";
import type { HoldingDto, PortfolioDto } from "@/lib/server/wealth";
import { cn } from "@/lib/utils";

type Range = "1mo" | "6mo" | "1y" | "5y";
export const SOURCE_NOTE: Record<HoldingDto["source"], string | null> = { live: null, manual: "Prix saisi", last: "Dernier cours connu", cost: "Cours indisponible, prix de revient affiché" };

export function HoldingPanel({ holding: h, portfolio, onOpenChange, onEdit, onOperate }: { holding: HoldingDto; portfolio: PortfolioDto; onOpenChange: (v: boolean) => void; onEdit: () => void; onOperate: () => void }) {
  const m = useMoney();
  const [range, setRange] = React.useState<Range>("6mo");
  const { data, isLoading } = useApi<{ points: { date: string; close: number }[] }>(h.source === "manual" ? null : `/api/market/history?symbol=${encodeURIComponent(h.symbol)}&range=${range}`);
  const points = data?.points ?? [];
  const change = points.length > 1 ? points[points.length - 1].close / points[0].close - 1 : null;
  const operations = portfolio.operations.filter((o) => o.symbol === h.symbol);
  const facts: [string, React.ReactNode][] = [
    ["Valeur", <Money key="v" value={h.value} />], ["Gain ou perte", <span key="g"><Money value={h.gain} sign tone /> <span className="text-sm text-muted">{formatPercent(h.gainPercent, { sign: true })}</span></span>],
    ["Quantité", m.quantity(h.quantity)], ["Prix de revient", formatPrice(h.averagePrice, h.currency)],
    ...(h.low52w && h.high52w ? [["Sur un an", `${formatPrice(h.low52w, h.priceCurrency)} à ${formatPrice(h.high52w, h.priceCurrency)}`] as [string, string]] : []),
  ];
  return (
    <Dialog open onOpenChange={onOpenChange} title={h.name} description={`${h.symbol}, ${portfolio.name}`} className="sm:max-w-2xl">
      <DialogBody className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="display text-4xl font-semibold">{formatPrice(h.price, h.priceCurrency)}</p><p className="text-sm text-muted">{SOURCE_NOTE[h.source] ?? <>{h.changePercent !== null && <span className={cn("font-medium", h.changePercent >= 0 ? "text-good" : "text-bad")}>{formatPercent(h.changePercent, { sign: true })}</span>} aujourd’hui</>}</p></div>
          <div className="flex gap-2"><Button variant="secondary" size="sm" onClick={onEdit}><Pencil />Modifier</Button><Button size="sm" onClick={onOperate}><Plus />Opération</Button></div>
        </div>
        {h.source !== "manual" && <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><Segmented<Range> size="sm" label="Durée du graphique" value={range} onChange={setRange} options={[{ value: "1mo", label: "1 mois" }, { value: "6mo", label: "6 mois" }, { value: "1y", label: "1 an" }, { value: "5y", label: "5 ans" }]} />{change !== null && <span className={cn("num text-sm font-medium", change >= 0 ? "text-good" : "text-bad")}>{formatPercent(change, { sign: true })} sur la période</span>}</div>
          {points.length > 1 ? <PriceChart data={points} format={(n) => formatPrice(n, h.priceCurrency)} reference={h.averagePrice > 0 && h.currency === h.priceCurrency ? { value: h.averagePrice, label: "Prix de revient" } : undefined} /> : isLoading ? <Skeleton className="h-60" /> : <p className="grid h-32 place-items-center rounded-xl bg-sunken text-sm text-muted">Historique indisponible pour le moment.</p>}
        </div>}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">{facts.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="num font-semibold">{v}</dd></div>)}</dl>
        {h.source !== "manual" && <Alerts h={h} />}
        {operations.length > 0 && <section><h3 className="font-semibold">Opérations</h3><OperationList operations={operations} /></section>}
      </DialogBody>
    </Dialog>
  );
}

function Alerts({ h }: { h: HoldingDto }) {
  const [direction, setDirection] = React.useState<"above" | "below">("above");
  const [price, setPrice] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); } };
  const add = () => { const target = toNumber(price); if (!target || target <= 0) { toast.error("Indiquez un prix supérieur à zéro."); return; } void run(async () => { await save("POST", "/api/alerts", { holdingId: h.id, targetPrice: target, direction }); setPrice(""); toast.success("Alerte créée"); }); };
  return (
    <section><h3 className="font-semibold">Alertes de prix</h3>
      {h.alerts.length > 0 && <ul className="mt-2 space-y-1">{h.alerts.map((a) => <li key={a.id} className={cn("flex items-center gap-2 rounded-lg px-3 py-1.5", a.triggered ? "bg-warn-soft text-warn" : "bg-sunken")}>{a.triggered ? <BellRing className="size-4" /> : <Bell className="size-4 text-muted" />}<span className="flex-1">{a.direction === "above" ? "Au-dessus de" : "En dessous de"} {formatPrice(a.targetPrice, h.priceCurrency)}{a.triggered && ", atteinte"}</span><Button size="icon-sm" variant="ghost" aria-label="Supprimer l’alerte" disabled={busy} onClick={() => run(() => save("DELETE", `/api/alerts/${a.id}`))}><Trash2 /></Button></li>)}</ul>}
      <form className="mt-2 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); add(); }}><Select label="Sens de l’alerte" className="w-44" value={direction} onChange={setDirection} options={[{ value: "above", label: "Au-dessus de" }, { value: "below", label: "En dessous de" }]} /><div className="w-32"><AmountInput aria-label="Prix de l’alerte" suffix={h.priceCurrency === "EUR" ? "€" : h.priceCurrency === "USD" ? "$" : ""} value={price} onValue={setPrice} placeholder={String(Math.round(h.price))} /></div><Button type="submit" variant="secondary" pending={busy}><Bell />M’alerter</Button></form>
      <p className="mt-1.5 text-sm text-muted">Vérifiées à chaque ouverture d’Atlas.</p>
    </section>
  );
}

const OP = { buy: "Achat", sell: "Vente", dividend: "Dividende", coupon: "Coupon" } as const;
export function OperationList({ operations, named }: { operations: (PortfolioDto["operations"][number])[]; named?: boolean }) {
  const m = useMoney();
  const confirm = useConfirm();
  const remove = (o: PortfolioDto["operations"][number]) => confirm({ title: "Annuler cette opération ?", text: `${OP[o.type]} ${o.name} du ${formatDay(o.date)}. ${o.type === "buy" || o.type === "sell" ? "La quantité, le prix de revient et les espèces du portefeuille reviennent comme avant." : "Le montant ne comptera plus dans vos revenus."}`, action: "Annuler l’opération", run: async () => { await save("DELETE", `/api/operations/${o.id}`); toast.success("Opération annulée"); } });
  return (
    <ul className="mt-1 divide-y divide-line">{operations.map((o) => <li key={o.id} className="flex items-center gap-3 py-2"><span className="min-w-0 flex-1"><span className="block truncate"><span className="font-medium">{OP[o.type]}</span>{named && ` ${o.name}`}{(o.type === "buy" || o.type === "sell") && <span className="text-muted"> {m.quantity(o.quantity)} à {formatPrice(o.price, o.currency)}</span>}</span><span className="text-sm text-muted">{formatDay(o.date)}{o.realized !== null && <>, {o.realized < 0 ? "moins-value" : "plus-value"} <Money value={o.realized} currency={o.currency} sign tone /></>}</span></span>
      <Money value={o.type === "buy" ? -o.total : o.total} sign className="font-semibold" /><Button size="icon-sm" variant="ghost" aria-label={`Annuler : ${OP[o.type]} ${o.name} du ${formatDay(o.date)}`} onClick={() => remove(o)}><Trash2 /></Button></li>)}</ul>
  );
}
