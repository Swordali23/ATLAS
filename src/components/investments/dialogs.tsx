"use client";

import { X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { useMoney } from "@/components/privacy";
import { Segmented, SwitchRow } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { FormDialog, useConfirm } from "@/components/ui/dialog";
import { AmountInput, Field, fromNumber, Input, Select, toNumber } from "@/components/ui/fields";
import { ColorRow, CURRENCIES } from "@/components/wealth/account-dialog";
import { save, useApi } from "@/lib/client";
import { today } from "@/lib/dates";
import { formatPrice } from "@/lib/money";
import { PORTFOLIO_LABELS } from "@/lib/portfolios";
import type { HoldingDto, PortfolioDto } from "@/lib/server/wealth";
import { ASSET_LABELS, SymbolSearch } from "./symbol-search";

type Form = Record<string, string>;
const useForm = (init: () => Form) => React.useReducer((a: Form, b: Form) => ({ ...a, ...b }), null, init);
const zeroPlus = (s: string, what: string) => { if (!s.trim()) return 0; const n = toNumber(s); if (n === null || n < 0) throw new Error(`${what} : ce nombre n’est pas lisible.`); return n; };
const positive = (s: string, what: string) => { const n = toNumber(s); if (n === null || n <= 0) throw new Error(`${what} : indiquez un nombre supérieur à zéro.`); return n; };
const symbolOf = (c: string) => ({ EUR: "€", USD: "$", GBP: "£" })[c] ?? c;
const assetOptions = Object.entries(ASSET_LABELS).map(([value, label]) => ({ value, label }));

export function PortfolioDialog({ portfolio, onOpenChange, onCreated }: { portfolio: PortfolioDto | null; onOpenChange: (v: boolean) => void; onCreated?: (id: string) => void }) {
  const confirm = useConfirm();
  const av = portfolio?.assuranceVie;
  const [s, set] = useForm(() => ({
    name: portfolio?.name ?? "", type: portfolio?.type ?? "PEA", cash: fromNumber(portfolio?.cash || null), currency: portfolio?.currency ?? "EUR", color: portfolio?.color ?? "green", opened: portfolio?.openedAt ?? av?.dateOuverture ?? "",
    insurer: av?.assureur ?? "", paid: fromNumber(av?.versementsTotal || null), value: fromNumber(av?.valeurRachat || null), rate: fromNumber(av?.tauxRendement), fund: av?.typeFond ?? "mixte", fees: fromNumber(av?.fraisGestion ?? 0.8),
  }));
  const life = s.type === "ASSURANCE_VIE";
  // Les espèces d'une vente restent dans le contrat : elles se voient et se corrigent, même en assurance vie.
  const withCash = !life || (portfolio?.cash ?? 0) > 0;
  const submit = async () => {
    if (life && !s.insurer.trim()) throw new Error("Indiquez l’assureur.");
    if (life && !s.opened) throw new Error("Indiquez la date d’ouverture : elle détermine la fiscalité.");
    if (life && (toNumber(s.fees) ?? 0) > 10) throw new Error("Les frais ne peuvent pas dépasser 10 % par an.");
    if (life && Math.abs(toNumber(s.rate) ?? 0) > 100) throw new Error("Le rendement ne peut pas dépasser 100 % par an.");
    const name = s.name.trim() || PORTFOLIO_LABELS[s.type];
    const body = {
      name, type: s.type, currency: life ? "EUR" : s.currency, color: s.color, ...(withCash && { cash: zeroPlus(s.cash, "Espèces") }), openedAt: s.opened || null,
      ...(life && { assuranceVie: { assureur: s.insurer.trim(), dateOuverture: s.opened, versementsTotal: zeroPlus(s.paid, "Versements"), valeurRachat: zeroPlus(s.value, "Valeur"), tauxRendement: s.rate.trim() ? toNumber(s.rate) : null, typeFond: s.fund, fraisGestion: zeroPlus(s.fees, "Frais") } }),
    };
    const saved = await save<{ id: string }>(portfolio ? "PATCH" : "POST", portfolio ? `/api/portfolios/${portfolio.id}` : "/api/portfolios", body);
    toast.success(portfolio ? "Portefeuille modifié" : `${name} ajouté`);
    if (!portfolio) onCreated?.(saved.id);
  };
  return (
    <FormDialog open onOpenChange={onOpenChange} title={portfolio ? "Modifier le portefeuille" : "Nouveau portefeuille"} submitLabel={portfolio ? "Enregistrer" : "Ajouter"} onSubmit={submit} onDelete={portfolio ? () => confirm({ title: `Supprimer « ${portfolio.name} » ?`, text: "Ses positions, ses opérations et ses alertes seront supprimées définitivement.", action: "Supprimer", run: async () => { await save("DELETE", `/api/portfolios/${portfolio.id}`); onOpenChange(false); toast.success("Portefeuille supprimé"); } }) : undefined}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Type"><Select value={s.type} onChange={(type) => set({ type })} options={Object.entries(PORTFOLIO_LABELS).map(([value, label]) => ({ value, label }))} /></Field><Field label="Nom"><Input value={s.name} onChange={(e) => set({ name: e.target.value })} placeholder={PORTFOLIO_LABELS[s.type]} maxLength={60} /></Field></div>
      {life ? <>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Assureur"><Input value={s.insurer} onChange={(e) => set({ insurer: e.target.value })} maxLength={60} /></Field><Field label="Date d’ouverture"><Input type="date" max={today()} value={s.opened} onChange={(e) => set({ opened: e.target.value })} /></Field></div>
        <div className="grid grid-cols-2 gap-4"><Field label="Total versé"><AmountInput value={s.paid} onValue={(paid) => set({ paid })} /></Field><Field label="Valeur actuelle" hint={!s.value.trim() ? "Vide : calculée avec vos lignes." : undefined}><AmountInput value={s.value} onValue={(value) => set({ value })} /></Field></div>
        {withCash && <Field label="Espèces du contrat" hint={s.value.trim() ? "Déjà comprises dans la valeur actuelle." : "L’argent des ventes, pas encore replacé."}><AmountInput value={s.cash} onValue={(cash) => set({ cash })} placeholder="0,00" /></Field>}
        <div className="grid gap-4 sm:grid-cols-3"><Field label="Supports"><Select value={s.fund} onChange={(fund) => set({ fund })} options={[{ value: "euros", label: "Fonds euros" }, { value: "UC", label: "Unités de compte" }, { value: "mixte", label: "Les deux" }]} /></Field><Field label="Frais par an"><AmountInput suffix="%" value={s.fees} onValue={(fees) => set({ fees })} /></Field><Field label="Rendement" optional><AmountInput suffix="%" value={s.rate} onValue={(rate) => set({ rate })} /></Field></div>
      </> : <>
        <div className="grid grid-cols-2 gap-4"><Field label="Espèces disponibles" optional><AmountInput suffix={symbolOf(s.currency)} value={s.cash} onValue={(cash) => set({ cash })} placeholder="0,00" /></Field><Field label="Devise"><Select value={s.currency} onChange={(currency) => set({ currency })} options={CURRENCIES} /></Field></div>
        {(s.type === "PEA" || s.type === "PER") && <Field label="Date d’ouverture" optional hint={s.type === "PEA" ? "Les gains d’un PEA sont exonérés d’impôt sur le revenu après 5 ans." : undefined}><Input type="date" max={today()} value={s.opened} onChange={(e) => set({ opened: e.target.value })} /></Field>}
      </>}
      <ColorRow value={s.color} onChange={(color) => set({ color })} />
    </FormDialog>
  );
}

/** Le titre choisi, ou la recherche tant qu'il n'y en a pas. */
function Asset({ s, set, locked }: { s: Form; set: (f: Form) => void; locked?: boolean }) {
  const [manual, setManual] = React.useState(false);
  if (s.symbol && !manual) return <div className="flex items-center gap-3 rounded-xl bg-sunken px-4 py-3"><div className="min-w-0 flex-1"><p className="truncate font-medium">{s.name}</p><p className="text-sm text-muted">{s.symbol}, {ASSET_LABELS[s.assetType].toLowerCase()}</p></div>{!locked && <Button size="icon-sm" variant="ghost" aria-label="Choisir un autre titre" onClick={() => set({ symbol: "", name: "" })}><X /></Button>}</div>;
  if (manual) return (
    <div className="space-y-4"><Field label="Nom"><Input autoFocus value={s.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} placeholder="SCPI, parts non cotées, or…" /></Field>
      <div className="grid grid-cols-2 gap-4"><Field label="Code ou abréviation"><Input value={s.symbol} onChange={(e) => set({ symbol: e.target.value.toUpperCase().replace(/\s/g, "") })} maxLength={30} /></Field><Field label="Nature"><Select value={s.assetType} onChange={(assetType) => set({ assetType })} options={assetOptions} /></Field></div>
      <Button variant="link" size="inline" className="text-sm" onClick={() => { setManual(false); set({ symbol: "", name: "" }); }}>Revenir à la recherche</Button></div>
  );
  return <div><p className="mb-1.5 text-sm font-medium">Titre</p><SymbolSearch autoFocus onPick={(r) => set({ symbol: r.symbol, name: r.name, assetType: r.type })} /><Button variant="link" size="inline" className="mt-2 text-sm" onClick={() => { setManual(true); set({ symbol: "", name: "", assetType: "other", manual: "1" }); }}>Saisir un titre non coté</Button></div>;
}

/** Dernier cours du titre choisi, pour aider à la saisie. */
const useQuote = (symbol: string, enabled = true) => useApi<{ quote: { price: number; currency: string } | null }>(enabled && symbol ? `/api/market/history?range=1mo&quote=1&symbol=${encodeURIComponent(symbol)}` : null, { keepPreviousData: false }).data?.quote ?? null;

export function HoldingDialog({ holding, portfolioId, onOpenChange }: { holding: HoldingDto | null; portfolioId: string; onOpenChange: (v: boolean) => void }) {
  const confirm = useConfirm();
  const [s, set] = useForm(() => ({ symbol: holding?.symbol ?? "", name: holding?.name ?? "", assetType: holding?.assetType ?? "stock", quantity: fromNumber(holding?.quantity), average: fromNumber(holding?.averagePrice), currency: holding?.currency ?? "", price: fromNumber(holding?.manualPrice), manual: holding?.manualPrice != null ? "1" : "" }));
  const quote = useQuote(s.symbol, !s.manual);
  const currency = s.currency || quote?.currency || "EUR";
  const submit = async () => {
    if (!s.symbol.trim() || !s.name.trim()) throw new Error("Choisissez un titre.");
    const manualPrice = s.manual ? positive(s.price, "Prix actuel") : null;
    await save(holding ? "PATCH" : "POST", holding ? `/api/holdings/${holding.id}` : "/api/holdings", { ...(!holding && { portfolioId }), symbol: s.symbol.trim(), name: s.name.trim(), assetType: s.assetType, quantity: positive(s.quantity, "Quantité"), averagePrice: zeroPlus(s.average, "Prix de revient"), currency, manualPrice });
    toast.success(holding ? "Position modifiée" : `${s.name} ajouté`);
  };
  return (
    <FormDialog open onOpenChange={onOpenChange} title={holding ? "Modifier la position" : "Ajouter une position"} description={holding ? undefined : "Pour un titre que vous détenez déjà."} submitLabel={holding ? "Enregistrer" : "Ajouter"} onSubmit={submit} onDelete={holding ? () => confirm({ title: `Retirer ${holding.name} ?`, text: "La ligne et ses alertes seront supprimées. Les opérations passées restent dans l’historique.", action: "Retirer", run: async () => { await save("DELETE", `/api/holdings/${holding.id}`); onOpenChange(false); } }) : undefined}>
      <Asset s={s} set={set} locked={!!holding} />
      <div className="grid grid-cols-2 gap-4"><Field label="Quantité"><AmountInput suffix="" value={s.quantity} onValue={(quantity) => set({ quantity })} /></Field><Field label="Devise"><Select value={currency} onChange={(c) => set({ currency: c })} options={CURRENCIES} /></Field></div>
      <Field label="Prix de revient moyen" hint={quote ? `Par titre, frais compris. Cours actuel : ${formatPrice(quote.price, quote.currency)}.` : "Par titre, frais compris. Votre courtier l’appelle souvent « PRU »."}><AmountInput suffix={symbolOf(currency)} value={s.average} onValue={(average) => set({ average })} /></Field>
      <SwitchRow label="Fixer le prix moi-même" hint="Pour un titre non coté : Atlas ne cherchera pas son cours." checked={!!s.manual} onChange={(v) => set({ manual: v ? "1" : "" })} />
      {s.manual && <Field label="Prix actuel par titre"><AmountInput suffix={symbolOf(currency)} value={s.price} onValue={(price) => set({ price })} /></Field>}
    </FormDialog>
  );
}

type OpType = "buy" | "sell" | "dividend";
export function OperationDialog({ portfolio, holding, initialType = "buy", onOpenChange }: { portfolio: PortfolioDto; holding: HoldingDto | null; initialType?: OpType; onOpenChange: (v: boolean) => void }) {
  const m = useMoney();
  const [type, setType] = React.useState<OpType>(initialType);
  // Une vente laisse l’argent dans le portefeuille, sauf avis contraire : sans cela, il sortirait du patrimoine.
  const [cashChoice, setCash] = React.useState<boolean | null>(null);
  const [s, set] = useForm(() => ({ symbol: holding?.symbol ?? "", name: holding?.name ?? "", assetType: holding?.assetType ?? "stock", currency: "", quantity: "", price: "", fees: "", date: today(), manual: "" }));
  const owned = portfolio.holdings.find((h) => h.symbol === s.symbol);
  const quote = useQuote(s.symbol, !s.manual && !owned);
  const currency = owned?.currency ?? (s.currency || quote?.currency || portfolio.currency);
  const quantity = toNumber(s.quantity) ?? 0, price = toNumber(s.price) ?? 0, fees = toNumber(s.fees) ?? 0;
  const dividend = type === "dividend";
  const total = dividend ? price - fees : type === "buy" ? quantity * price + fees : quantity * price - fees;
  const cash = cashChoice ?? (type !== "buy" || (currency === portfolio.currency && portfolio.cash > 0 && portfolio.cash >= total));
  const submit = async () => {
    if (!s.symbol.trim() || !s.name.trim()) throw new Error("Choisissez un titre.");
    if (!s.date) throw new Error("Choisissez une date.");
    await save("POST", "/api/operations", { portfolioId: portfolio.id, type, symbol: s.symbol.trim(), name: s.name.trim(), assetType: s.assetType, currency, quantity: dividend ? 1 : positive(s.quantity, "Quantité"), price: positive(s.price, dividend ? "Montant" : "Prix"), fees: zeroPlus(s.fees, "Frais"), date: s.date, useCash: cash, unlisted: !!s.manual });
    toast.success({ buy: "Achat enregistré", sell: "Vente enregistrée", dividend: "Dividende enregistré" }[type]);
  };
  return (
    <FormDialog open onOpenChange={onOpenChange} title="Enregistrer une opération" description={portfolio.name} submitLabel="Enregistrer" onSubmit={submit}>
      <Segmented<OpType> label="Type d’opération" className="w-full" value={type} onChange={setType} options={[{ value: "buy", label: "Achat" }, { value: "sell", label: "Vente" }, { value: "dividend", label: "Dividende" }]} />
      {type === "buy" && !holding ? <Asset s={s} set={set} /> : holding ? <Asset s={s} set={set} locked /> : <Field label="Titre"><Select value={owned ? s.symbol : ""} onChange={(symbol) => { const h = portfolio.holdings.find((x) => x.symbol === symbol)!; set({ symbol, name: h.name, assetType: h.assetType }); }} options={portfolio.holdings.map((h) => ({ value: h.symbol, label: h.name, hint: m.quantity(h.quantity) }))} /></Field>}
      {dividend ? <div className="grid grid-cols-2 gap-4"><Field label="Montant reçu"><AmountInput suffix={symbolOf(currency)} value={s.price} onValue={(v) => set({ price: v })} /></Field><Field label="Date"><Input type="date" value={s.date} max={today()} onChange={(e) => set({ date: e.target.value })} /></Field></div> : <>
        <div className="grid grid-cols-2 gap-4"><Field label="Quantité" hint={type === "sell" && owned ? <button type="button" className="underline underline-offset-4" onClick={() => set({ quantity: fromNumber(owned.quantity) })}>Tout vendre ({m.quantity(owned.quantity)})</button> : undefined}><AmountInput suffix="" value={s.quantity} onValue={(v) => set({ quantity: v })} /></Field><Field label="Prix par titre"><AmountInput suffix={symbolOf(currency)} value={s.price} onValue={(v) => set({ price: v })} placeholder={quote ? fromNumber(quote.price) : undefined} /></Field></div>
        <div className="grid grid-cols-2 gap-4"><Field label="Frais" optional><AmountInput suffix={symbolOf(currency)} value={s.fees} onValue={(v) => set({ fees: v })} /></Field><Field label="Date"><Input type="date" value={s.date} max={today()} onChange={(e) => set({ date: e.target.value })} /></Field></div></>}
      {!owned && s.symbol && type === "buy" && <Field label="Devise du prix"><Select value={currency} onChange={(c) => set({ currency: c })} options={CURRENCIES} /></Field>}
      {total > 0 && <p className="flex justify-between rounded-xl bg-sunken px-4 py-3"><span className="text-muted">{type === "buy" ? "Total payé" : "Total reçu"}</span><strong className="num font-semibold">{m.full(total, currency)}</strong></p>}
      <SwitchRow label={type === "buy" ? "Payer avec les espèces du portefeuille" : "Verser sur les espèces du portefeuille"} hint={!cash && type !== "buy" ? "Éteint : cet argent ne comptera plus dans votre patrimoine, sauf si vous l’ajoutez à un compte." : `Disponible : ${m.full(portfolio.cash, portfolio.currency)}.${currency === portfolio.currency ? "" : " Converti au taux du jour."}`} checked={cash} onChange={setCash} />
    </FormDialog>
  );
}
