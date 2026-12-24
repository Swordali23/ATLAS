"use client";

import { Split } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { CategoryPicker, useCategories } from "@/components/category-picker";
import { Notice, Segmented } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/dialog";
import { AmountInput, Field, fromNumber, Input, Select, Textarea, toNumber } from "@/components/ui/fields";
import { categorize, slugNames } from "@/lib/categorize";
import { errorMessage, save, useApi } from "@/lib/client";
import { today } from "@/lib/dates";
import { useMoney } from "@/components/privacy";
import type { TxDto } from "@/lib/server/queries";
import type { AccountDto } from "@/lib/server/wealth";
import { AccountDialog } from "@/components/wealth/account-dialog";
import { offerRule } from "./learn";
import { removeTransactions } from "./remove";
import { SplitDialog } from "./split-dialog";

type Type = "expense" | "income" | "transfer";
export type TxDraft = Partial<Pick<TxDto, "type" | "amount" | "description" | "category" | "date" | "accountId" | "toAccountId" | "refund">>;

export function TransactionDialog({ open, onOpenChange, tx, draft }: { open: boolean; onOpenChange: (v: boolean) => void; tx?: TxDto | null; draft?: TxDraft | null }) {
  return open ? <Form key={tx?.id ?? "new"} onOpenChange={onOpenChange} tx={tx ?? null} draft={draft ?? null} /> : null;
}

const LAST = "atlas-last-account";

function Form({ onOpenChange, tx, draft }: { onOpenChange: (v: boolean) => void; tx: TxDto | null; draft: TxDraft | null }) {
  const { data: accounts } = useApi<AccountDto[]>("/api/accounts");
  const { find, all: categories } = useCategories();
  const m = useMoney();
  const init = tx ?? draft;
  const [type, setType] = React.useState<Type>(init?.type ?? "expense");
  const [amount, setAmount] = React.useState(fromNumber(init?.amount));
  const [description, setDescription] = React.useState(init?.description ?? "");
  const [picked, setPicked] = React.useState(init?.type === "transfer" ? "" : init?.category ?? "");
  const [refund, setRefund] = React.useState(init?.refund ?? false);
  const [date, setDate] = React.useState(init?.date ?? today());
  const [account, setAccount] = React.useState(init?.accountId ?? "");
  const [to, setTo] = React.useState(init?.toAccountId ?? "");
  const [notes, setNotes] = React.useState(tx?.notes ?? "");
  const [tried, setTried] = React.useState(false);
  const [newAccount, setNewAccount] = React.useState(false);
  const [splitting, setSplitting] = React.useState(false);

  const fallback = React.useMemo(() => { let last: string | null = null; try { last = localStorage.getItem(LAST); } catch { /* */ } return accounts?.find((a) => a.id === last)?.id ?? accounts?.[0]?.id ?? ""; }, [accounts]);
  const accountId = account || fallback;
  // Tant que rien n'est choisi, la catégorie suit le libellé.
  const guess = !picked && type !== "transfer" && description.trim().length > 2 ? categorize(description, type, { names: slugNames(categories, type) }).category : "";
  const category = picked || (guess && find(guess, type) ? guess : "");
  const value = toNumber(amount);
  // Deux comptes seulement : la destination est évidente.
  const others = (accounts ?? []).filter((a) => a.id !== accountId);
  const target = to && to !== accountId ? to : others.length === 1 ? others[0].id : "";
  const errors = {
    amount: value === null || value <= 0 ? "Indiquez un montant supérieur à zéro." : null,
    description: description.trim() || type === "transfer" ? null : "Indiquez un libellé.",
    to: type === "transfer" && !target ? "Choisissez un autre compte." : null,
    date: date ? null : "Choisissez une date.",
  };
  const show = (e: string | null) => (tried ? e : null);
  const options = (accounts ?? []).map((a) => ({ value: a.id, label: a.name, hint: m.full(a.balance, a.currency) }));

  // On répartit l'opération enregistrée : une modification en cours serait perdue.
  const dirty = !!tx && (type !== tx.type || value !== tx.amount || description !== tx.description || (picked && picked !== tx.category) || date !== tx.date || accountId !== tx.accountId || notes !== (tx.notes ?? ""));
  if (tx && splitting) return <SplitDialog tx={tx} onOpenChange={onOpenChange} />;

  const submit = async () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) throw new Error("Il manque une information : regardez les champs signalés.");
    if (!accountId) throw new Error("Ajoutez d’abord un compte dans la page Patrimoine.");
    const label = description.trim() || `Virement vers ${others.find((a) => a.id === target)?.name}`;
    const body = { type, amount: value!, description: label, category: type === "transfer" ? "Virement interne" : category || "Autre", date, accountId, toAccountId: type === "transfer" ? target : null, refund: type === "income" && refund, notes: notes.trim() || null };
    await save(tx ? "PATCH" : "POST", tx ? `/api/transactions/${tx.id}` : "/api/transactions", body);
    try { localStorage.setItem(LAST, accountId); } catch { /* */ }
    toast.success(tx ? "Opération modifiée" : `${{ expense: "Dépense", income: refund ? "Remboursement" : "Revenu", transfer: "Virement" }[type]} de ${m.full(value!, accounts?.find((a) => a.id === accountId)?.currency)} : c’est noté`);
    if (tx && type !== "transfer" && !body.refund && !tx.splitId && body.category !== tx.category) void offerRule(tx.rawLabel ?? body.description, type, body.category);
  };

  return (
    <FormDialog open onOpenChange={onOpenChange} title={tx ? "Modifier l’opération" : "Nouvelle opération"} submitLabel={tx ? "Enregistrer" : "Ajouter"} onSubmit={submit} canSubmit={!!accounts?.length}
      onDelete={tx ? async () => { try { await removeTransactions([tx.id]); onOpenChange(false); } catch (e) { toast.error(errorMessage(e)); } } : undefined}>
      {accounts && !accounts.length && <Notice><div className="flex flex-wrap items-center justify-between gap-2"><span>Il vous faut d’abord un compte.</span><Button size="sm" variant="secondary" onClick={() => setNewAccount(true)}>Créer un compte</Button></div></Notice>}
      {newAccount && <AccountDialog account={null} onOpenChange={setNewAccount} />}
      <Segmented label="Type d’opération" className="w-full" value={type} onChange={(t) => { setType(t); setPicked(""); setRefund(false); }} options={[{ value: "expense", label: "Dépense" }, { value: "income", label: "Revenu" }, { value: "transfer", label: "Virement" }]} />
      <div className="grid grid-cols-2 gap-4">
        <Field label="Montant" error={show(errors.amount)}><AmountInput autoFocus value={amount} onValue={setAmount} placeholder="0,00" className="text-lg font-semibold" /></Field>
        <Field label="Date" error={show(errors.date)} hint={date > today() ? "Date à venir : le solde du compte change dès maintenant." : undefined}><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      <Field label="Libellé" optional={type === "transfer"} error={show(errors.description)}><Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={type === "income" ? "Salaire de décembre" : type === "transfer" ? "Vers mon livret" : "Courses, restaurant…"} maxLength={200} /></Field>
      {type !== "transfer" && <Field label="Catégorie" hint={type === "income" && refund ? `Vient en déduction de vos dépenses « ${category} ».` : undefined}><CategoryPicker kind={type} refund={type === "income" ? refund : undefined} value={category} onChange={(name, back) => { setPicked(name); setRefund(back); }} /></Field>}
      {tx && tx.type === type && type !== "transfer" && !refund && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {tx.splitId && <span className="text-muted">Partie d’un paiement de {m.full(tx.splitTotal ?? tx.amount, tx.account.currency)}.</span>}
        <Button variant="link" size="inline" className="text-sm" disabled={dirty} onClick={() => setSplitting(true)}><Split />{tx.splitId ? "Modifier la répartition" : "Répartir entre plusieurs catégories"}</Button>
        {dirty && <span className="text-muted">Enregistrez d’abord vos changements.</span>}</div>}
      <div className={type === "transfer" ? "grid gap-4 sm:grid-cols-2" : ""}>
        <Field label={type === "transfer" ? "Depuis" : "Compte"}><Select value={accountId} onChange={setAccount} options={options} /></Field>
        {type === "transfer" && <Field label="Vers" error={show(errors.to)}><Select value={target} onChange={setTo} options={options.filter((o) => o.value !== accountId)} /></Field>}
      </div>
      <Field label="Note" optional><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} /></Field>
      {tx?.rawLabel && <p className="break-words text-xs text-muted">Libellé du relevé : {tx.rawLabel}</p>}
    </FormDialog>
  );
}
