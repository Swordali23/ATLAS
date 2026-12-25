"use client";

import * as React from "react";
import { toast } from "sonner";
import { useCategories } from "@/components/category-picker";
import { ICON_LABELS, ICONS, IconTile } from "@/components/icon";
import { SwitchRow } from "@/components/ui/basics";
import { Dialog, DialogBody, DialogFooter, FormDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AmountInput, Field, Input, Select, toNumber } from "@/components/ui/fields";
import { errorMessage, save } from "@/lib/client";
import { COLOR_LABELS, COLORS, cssColor } from "@/lib/palette";
import { isBuiltIn } from "@/lib/categories";
import type { Month } from "@/lib/dates";
import { plural } from "@/lib/text";
import type { CategoryDto } from "@/lib/server/queries";
import { cn } from "@/lib/utils";

const PICKABLE = Object.keys(ICONS).filter((k) => !["target", "vacation", "education", "emergency", "retire"].includes(k));

export function IconColorPicker({ icon, color, onIcon, onColor }: { icon: string; color: string; onIcon: (v: string) => void; onColor: (v: string) => void }) {
  return (
    <>
      <fieldset><legend className="mb-1.5 text-sm font-medium">Couleur</legend><div className="flex flex-wrap gap-1.5">{COLORS.map((c) => <button key={c} type="button" aria-label={COLOR_LABELS[c]} aria-pressed={c === color} title={COLOR_LABELS[c]} onClick={() => onColor(c)} className={cn("size-8 rounded-lg border-[3px] border-surface", c === color && "ring-2 ring-ink")} style={{ background: cssColor(c) }} />)}</div></fieldset>
      <fieldset><legend className="mb-1.5 text-sm font-medium">Icône</legend><div className="grid max-h-40 grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1 overflow-y-auto rounded-xl bg-sunken p-1.5">{PICKABLE.map((k) => { const I = ICONS[k]; return <button key={k} type="button" aria-label={ICON_LABELS[k] ?? k} title={ICON_LABELS[k]} aria-pressed={k === icon} onClick={() => onIcon(k)} className={cn("grid h-10 place-items-center rounded-lg [&_svg]:size-5", k === icon ? "bg-surface text-primary shadow-sm" : "text-muted hover:text-ink")}><I /></button>; })}</div></fieldset>
    </>
  );
}

export function CategoryDialog({ open, onOpenChange, category, kind = "expense", month }: { open: boolean; onOpenChange: (v: boolean) => void; category?: Pick<CategoryDto, "id" | "name" | "icon" | "color" | "isNeutral" | "rollover"> | null; kind?: "expense" | "income"; month?: Month }) {
  return open ? <Form key={category?.id ?? "new"} {...{ onOpenChange, kind, month }} category={category ?? null} /> : null;
}

function Form({ onOpenChange, category, kind, month }: { onOpenChange: (v: boolean) => void; category: Pick<CategoryDto, "id" | "name" | "icon" | "color" | "isNeutral" | "rollover"> | null; kind: "expense" | "income"; month?: Month }) {
  const { all } = useCategories();
  const [name, setName] = React.useState(category?.name ?? "");
  const [icon, setIcon] = React.useState(category?.icon ?? "tag");
  const [color, setColor] = React.useState<string>(category?.color ?? "blue");
  const [isNeutral, setNeutral] = React.useState(category?.isNeutral ?? false);
  const [rollover, setRollover] = React.useState(category?.rollover ?? false);
  const [amount, setAmount] = React.useState("");
  const [removing, setRemoving] = React.useState(false);
  const fixed = category?.name === "Autre";
  const known = all.find((c) => c.id === category?.id);
  const submit = async () => {
    if (!name.trim()) throw new Error("Donnez un nom à la catégorie.");
    const budget = toNumber(amount);
    if (amount && (budget === null || budget < 0)) throw new Error("Le budget doit être un montant positif.");
    const body = { name: name.trim(), icon, color, isNeutral, rollover };
    const saved = await save<CategoryDto>(category ? "PATCH" : "POST", category ? `/api/categories/${category.id}` : "/api/categories", category ? body : { ...body, kind });
    if (!category && budget && month) await save("PUT", "/api/budget", { month, items: [{ categoryId: saved.id, amount: budget }] });
    toast.success(category ? "Catégorie modifiée" : `Catégorie « ${saved.name} » créée`);
  };
  if (removing && category) return <RemoveCategory category={category} kind={kind} onClose={(done) => (done ? onOpenChange(false) : setRemoving(false))} count={known?.count ?? 0} />;
  return (
    <FormDialog open onOpenChange={onOpenChange} title={category ? "Modifier la catégorie" : kind === "expense" ? "Nouvelle catégorie" : "Nouvelle catégorie de revenu"} submitLabel={category ? "Enregistrer" : "Créer la catégorie"} onSubmit={submit} onDelete={known && !isBuiltIn(known) ? () => setRemoving(true) : undefined}>
      <div className="flex items-end gap-3"><IconTile icon={icon} color={color} size="lg" /><Field label="Nom" className="flex-1"><Input autoFocus={!category} value={name} disabled={fixed} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={kind === "expense" ? "Nourriture, voyages, mariage…" : "Pourboires, bourse, aide familiale…"} /></Field></div>
      {!category && kind === "expense" && month && <Field label="Budget par mois" optional><AmountInput value={amount} onValue={setAmount} placeholder="0" /></Field>}
      <IconColorPicker {...{ icon, color }} onIcon={setIcon} onColor={setColor} />
      {kind === "expense" && <SwitchRow label="Reporter le reste au mois suivant" hint="Utile pour les vacances ou les cadeaux : ce qui n’est pas dépensé s’accumule. Un dépassement est aussi reporté." checked={rollover} onChange={setRollover} />}
      <SwitchRow label={kind === "expense" ? "Ne pas compter comme une dépense" : "Ne pas compter comme un revenu"} hint="Pour l’argent que vous déplacez entre vos comptes ou mettez de côté." checked={isNeutral} onChange={setNeutral} />
    </FormDialog>
  );
}

function RemoveCategory({ category, kind, count, onClose }: { category: { id: string; name: string; isNeutral: boolean }; kind: "expense" | "income"; count: number; onClose: (done: boolean) => void }) {
  const { of } = useCategories();
  const others = of(kind).filter((c) => c.id !== category.id);
  const [target, setTarget] = React.useState((category.isNeutral && others.find((c) => c.isNeutral)?.name) || "Autre");
  // Changer de camp change les totaux des mois passés : le dire avant.
  const counted = !!others.find((c) => c.name === target)?.isNeutral === category.isNeutral ? "" : category.isNeutral ? ` Attention : ces montants compteront alors comme des ${kind === "expense" ? "dépenses" : "revenus"}.` : ` Attention : ces montants ne compteront plus comme des ${kind === "expense" ? "dépenses" : "revenus"}.`;
  const [pending, setPending] = React.useState(false);
  const run = async () => { setPending(true); try { await save("DELETE", `/api/categories/${category.id}?moveTo=${encodeURIComponent(target)}`); toast.success(`Catégorie « ${category.name} » supprimée`); onClose(true); } catch (e) { toast.error(errorMessage(e)); setPending(false); } };
  return (
    <Dialog open onOpenChange={() => onClose(false)} title={`Supprimer « ${category.name} » ?`} className="sm:max-w-md">
      <DialogBody>{count > 0 ? <Field label={`Où ranger ${count < 2 ? "son opération" : `ses ${plural(count, "opération")}`} ?`} hint={`Son budget, s’il y en a un, sera supprimé.${counted}`}><Select value={target} onChange={setTarget} options={others.map((c) => ({ value: c.name, label: c.name }))} /></Field> : <p className="text-muted">Aucune opération n’utilise cette catégorie. Son budget sera supprimé.</p>}</DialogBody>
      <DialogFooter><Button variant="secondary" onClick={() => onClose(false)}>Annuler</Button><Button variant="danger" pending={pending} onClick={run}>Supprimer</Button></DialogFooter>
    </Dialog>
  );
}
