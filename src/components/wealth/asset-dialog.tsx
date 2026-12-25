"use client";

import * as React from "react";
import { toast } from "sonner";
import { useMoney } from "@/components/privacy";
import { FormDialog, useConfirm } from "@/components/ui/dialog";
import { AmountInput, Field, fromNumber, Input, Select, toNumber } from "@/components/ui/fields";
import { ASSET_KINDS, valueOn, type AssetKind } from "@/lib/assets";
import { save } from "@/lib/client";
import { addMonthsToDay, today } from "@/lib/dates";
import type { AssetDto } from "@/lib/server/wealth";
import { readShare } from "./estate-loan-dialogs";

const KINDS = (Object.entries(ASSET_KINDS) as [AssetKind, (typeof ASSET_KINDS)[AssetKind]][]).map(([value, k]) => ({ value, label: k.label }));

export function AssetDialog({ asset, onOpenChange }: { asset: AssetDto | null; onOpenChange: (v: boolean) => void }) {
  const confirm = useConfirm(), m = useMoney();
  const [s, set] = React.useReducer((a: Record<string, string>, b: Record<string, string>) => ({ ...a, ...b }), null, () => ({
    name: asset?.name ?? "", type: asset?.type ?? "vehicule", price: fromNumber(asset?.purchasePrice), date: asset?.purchaseDate ?? "", value: fromNumber(asset?.value),
    change: fromNumber(asset ? asset.yearlyChange : ASSET_KINDS.vehicule.change), share: fromNumber(asset?.share ?? 100), notes: asset?.notes ?? "",
  }));
  const [ownChange, setOwnChange] = React.useState(!!asset);
  const value = toNumber(s.value) ?? toNumber(s.price), change = toNumber(s.change) ?? 0, now = today();
  const later = value && change ? valueOn({ purchasePrice: value, purchaseDate: now, currentValue: value, valuedAt: now, yearlyChange: Math.max(-90, Math.min(50, change)) }, addMonthsToDay(now, 12)) : null;
  const submit = async () => {
    const read = (x: string, what: string) => { const n = toNumber(x); if (n === null || n < 0) throw new Error(`${what} : indiquez un montant.`); return n; };
    if (!s.name.trim()) throw new Error("Donnez un nom à ce bien.");
    const price = read(s.price, "Prix d’achat"), current = s.value.trim() ? read(s.value, "Valeur actuelle") : price;
    if (!s.date) throw new Error("Indiquez la date d’achat.");
    if (change < -90 || change > 50) throw new Error("L’évolution par an doit être comprise entre −90 % et +50 %.");
    // Valeur inchangée : l'estimation garde sa date, et l'évolution continue depuis ce jour-là.
    const kept = asset && current === asset.value && change === asset.yearlyChange;
    const body = { name: s.name.trim(), type: s.type, purchasePrice: price, purchaseDate: s.date, currentValue: kept ? asset.currentValue : current, valuedAt: kept ? asset.valuedAt : now, yearlyChange: change, share: readShare(s.share), notes: s.notes.trim() || null };
    await save(asset ? "PATCH" : "POST", asset ? `/api/assets/${asset.id}` : "/api/assets", body);
    toast.success(asset ? "Bien modifié" : "Bien ajouté");
  };
  return (
    <FormDialog open onOpenChange={onOpenChange} title={asset ? "Modifier le bien" : "Nouveau bien"} submitLabel={asset ? "Enregistrer" : "Ajouter le bien"} onSubmit={submit} onDelete={asset ? () => confirm({ title: `Supprimer « ${asset.name} » ?`, text: "Il ne comptera plus dans votre patrimoine.", action: "Supprimer", run: async () => { await save("DELETE", `/api/assets/${asset.id}`); onOpenChange(false); } }) : undefined}>
      <Field label="Nature"><Select value={s.type} onChange={(type) => set({ type, ...(!ownChange && { change: fromNumber(ASSET_KINDS[type as AssetKind].change) }) })} options={KINDS} /></Field>
      <Field label="Nom"><Input autoFocus={!asset} value={s.name} onChange={(e) => set({ name: e.target.value })} placeholder="Peugeot 208, lingot, parts de la SARL…" maxLength={60} /></Field>
      <div className="grid grid-cols-2 gap-4"><Field label="Prix d’achat"><AmountInput value={s.price} onValue={(price) => set({ price })} /></Field><Field label="Date d’achat"><Input type="date" value={s.date} onChange={(e) => set({ date: e.target.value })} /></Field>
        <Field label="Valeur aujourd’hui" hint="Votre estimation."><AmountInput value={s.value} onValue={(v) => set({ value: v })} placeholder={s.price || "0"} /></Field><Field label="Votre part" hint={(toNumber(s.share) ?? 100) < 100 ? "Prix et valeur : ceux du bien entier." : undefined}><AmountInput value={s.share} onValue={(share) => set({ share })} suffix="%" /></Field></div>
      <Field label="Évolution par an" hint={later !== null ? `Atlas suivra ce rythme : ${m.round(later)} dans un an. Mettez 0 pour garder la valeur fixe.` : "Moins 15 pour un bien qui perd 15 % par an, 0 pour garder la valeur fixe."}><AmountInput value={s.change} onValue={(v) => { setOwnChange(true); set({ change: v }); }} suffix="%" /></Field>
      <Field label="Note" optional><Input value={s.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={200} placeholder="Numéro de série, assurance…" /></Field>
    </FormDialog>
  );
}
