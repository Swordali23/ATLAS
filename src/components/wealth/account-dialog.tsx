"use client";

import { useMoney } from "@/components/privacy";
import * as React from "react";
import { toast } from "sonner";
import { FormDialog, useConfirm } from "@/components/ui/dialog";
import { AmountInput, Field, fromNumber, Input, Select, toNumber } from "@/components/ui/fields";
import { save } from "@/lib/client";
import { COLORS, COLOR_LABELS, cssColor } from "@/lib/palette";
import { plural } from "@/lib/text";
import type { AccountDto } from "@/lib/server/wealth";
import { cn } from "@/lib/utils";

export const ACCOUNT_TYPES = { checking: "Compte courant", savings: "Livret ou épargne", credit: "Carte à débit différé", cash: "Espèces" } as const;
export const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "CAD", "JPY", "MAD", "TND", "PLN", "SEK"].map((c) => ({ value: c, label: c }));

export function ColorRow({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <fieldset><legend className="mb-1.5 text-sm font-medium">Couleur</legend><div className="flex flex-wrap gap-1.5">{COLORS.slice(0, 14).map((c) => <button key={c} type="button" aria-label={COLOR_LABELS[c]} aria-pressed={c === value} onClick={() => onChange(c)} className={cn("size-8 rounded-lg border-[3px] border-surface", c === value && "ring-2 ring-ink")} style={{ background: cssColor(c) }} />)}</div></fieldset>;
}

export function AccountDialog({ account, onOpenChange }: { account: AccountDto | null; onOpenChange: (v: boolean) => void }) {
  const confirm = useConfirm();
  const m = useMoney();
  const [name, setName] = React.useState(account?.name ?? "");
  const [type, setType] = React.useState<AccountDto["type"]>(account?.type ?? "checking");
  const [balance, setBalance] = React.useState(fromNumber(account?.balance));
  const [currency, setCurrency] = React.useState(account?.currency ?? "EUR");
  const [institution, setInstitution] = React.useState(account?.institution ?? "");
  const [rate, setRate] = React.useState(fromNumber(account?.interestRate));
  const [color, setColor] = React.useState(account?.color ?? "blue");
  const submit = async () => {
    if (!name.trim()) throw new Error("Donnez un nom au compte.");
    const b = balance.trim() ? toNumber(balance) : 0;
    if (b === null) throw new Error("Le solde n’est pas lisible.");
    const r = type === "savings" && rate.trim() ? toNumber(rate) : null;
    if (r !== null && (r < 0 || r > 100)) throw new Error("Le taux doit être compris entre 0 et 100 %.");
    await save(account ? "PATCH" : "POST", account ? `/api/accounts/${account.id}` : "/api/accounts", { name: name.trim(), type, balance: b, currency, institution: institution.trim() || null, interestRate: r, color });
    toast.success(account ? "Compte modifié" : "Compte ajouté");
  };
  return (
    <FormDialog open onOpenChange={onOpenChange} title={account ? "Modifier le compte" : "Nouveau compte"} submitLabel={account ? "Enregistrer" : "Ajouter le compte"} onSubmit={submit} onDelete={account ? () => confirm({
      title: `Supprimer « ${account.name} » ?`, text: [
        account.count ? `Le compte et ${account.count < 2 ? "son opération" : `ses ${plural(account.count, "opération")}`} seront supprimés définitivement.` : "Le compte sera supprimé définitivement.",
        account.balance ? `Son solde de ${m.full(account.balance, account.currency)} sortira de votre patrimoine.` : "",
        account.received ? `${account.received < 2 ? "Le virement reçu restera" : `Les ${plural(account.received, "virement")} reçus resteront`} sur l’autre compte, sans destination.` : "",
        account.recurring ? `${account.recurring < 2 ? "Son échéance prévue sera supprimée" : `Ses ${plural(account.recurring, "échéance prévue", "échéances prévues")} seront supprimées`} aussi.` : "",
        account.goals.length ? `${account.goals.length < 2 ? "L’objectif" : "Les objectifs"} ${account.goals.map((g) => `« ${g} »`).join(", ")} ${account.goals.length < 2 ? "garde son montant actuel, mais ne suivra" : "gardent leur montant actuel, mais ne suivront"} plus ce compte.` : "",
      ].filter(Boolean).join(" "), action: "Supprimer le compte",
      run: async () => { await save("DELETE", `/api/accounts/${account.id}`); onOpenChange(false); toast.success("Compte supprimé"); } }) : undefined}>
      <Field label="Nom"><Input autoFocus={!account} value={name} onChange={(e) => setName(e.target.value)} placeholder="Compte joint, Livret A…" maxLength={60} /></Field>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Type"><Select value={type} onChange={setType} options={Object.entries(ACCOUNT_TYPES).map(([value, label]) => ({ value: value as AccountDto["type"], label }))} /></Field><Field label="Banque" optional><Input value={institution} onChange={(e) => setInstitution(e.target.value)} maxLength={60} /></Field></div>
      <div className="grid grid-cols-2 gap-4"><Field label="Solde actuel" hint={account ? "Corrige le solde sans créer d’opération." : undefined}><AmountInput value={balance} onValue={setBalance} suffix="" placeholder="0,00" /></Field><Field label="Devise"><Select value={currency} onChange={setCurrency} options={CURRENCIES} /></Field></div>
      {type === "savings" && <Field label="Taux d’intérêt annuel" optional><AmountInput value={rate} onValue={setRate} suffix="%" placeholder="2,4" /></Field>}
      <ColorRow value={color} onChange={setColor} />
    </FormDialog>
  );
}
