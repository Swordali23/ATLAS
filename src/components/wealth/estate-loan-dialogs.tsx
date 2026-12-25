"use client";

import * as React from "react";
import { toast } from "sonner";
import { useMoney } from "@/components/privacy";
import { FormDialog, useConfirm } from "@/components/ui/dialog";
import { AmountInput, Field, fromNumber, Input, Select, toNumber } from "@/components/ui/fields";
import { save } from "@/lib/client";
import { today } from "@/lib/dates";
import { monthlyPayment } from "@/lib/loans";
import type { LoanDto, RealEstateDto } from "@/lib/server/wealth";

export const LOAN_TYPES = { immobilier: "Crédit immobilier", consommation: "Crédit à la consommation", auto: "Crédit auto", etudiant: "Prêt étudiant", autre: "Autre crédit" } as const;
export const ESTATE_TYPES = { residence_principale: "Résidence principale", secondaire: "Résidence secondaire", locatif: "Location", sci: "SCI", autre: "Autre" } as const;
const options = <T extends string>(o: Record<T, string>) => (Object.entries(o) as [T, string][]).map(([value, label]) => ({ value, label }));
const need = (s: string, what: string) => { const n = toNumber(s); if (n === null || n <= 0) throw new Error(`${what} : indiquez un nombre supérieur à zéro.`); return n; };
const maybe = (s: string, what: string) => { if (!s.trim()) return null; const n = toNumber(s); if (n === null || n < 0) throw new Error(`${what} : ce nombre n’est pas lisible.`); return n; };

/** Bien partagé avec un conjoint ou un associé. */
export const readShare = (s: string) => { const n = s.trim() ? toNumber(s) : 100; if (n === null || n <= 0 || n > 100) throw new Error("Votre part : indiquez un pourcentage entre 1 et 100."); return n; };

export function LoanDialog({ loan, onOpenChange }: { loan: LoanDto | null; onOpenChange: (v: boolean) => void }) {
  const confirm = useConfirm();
  const m = useMoney();
  const [s, set] = React.useReducer((a: Record<string, string>, b: Record<string, string>) => ({ ...a, ...b }), null, () => ({
    name: loan?.name ?? "", type: loan?.type ?? "immobilier", lender: loan?.lender ?? "", amount: fromNumber(loan?.initialAmount), rate: fromNumber(loan?.interestRate), insurance: fromNumber(loan?.insurance || null), start: loan?.startDate ?? today(),
    years: loan ? fromNumber(loan.durationMonths / 12) : "",
  }));
  const months = Math.round((toNumber(s.years) ?? 0) * 12);
  const payment = monthlyPayment(toNumber(s.amount) ?? 0, toNumber(s.rate) ?? 0, months);
  const submit = async () => {
    if (!s.name.trim()) throw new Error("Donnez un nom au crédit.");
    need(s.years, "Durée");
    if (months > 480) throw new Error("La durée ne peut pas dépasser 40 ans.");
    if (months < 1) throw new Error("La durée est d’un mois au minimum. Pour six mois, écrivez 0,5.");
    if ((toNumber(s.rate) ?? 0) > 50) throw new Error("Le taux ne peut pas dépasser 50 %.");
    if (!s.start) throw new Error("Indiquez la date de la première échéance.");
    const body = { name: s.name.trim(), type: s.type, lender: s.lender.trim(), initialAmount: need(s.amount, "Montant emprunté"), interestRate: maybe(s.rate, "Taux") ?? 0, insurance: maybe(s.insurance, "Assurance") ?? 0, startDate: s.start, durationMonths: months };
    await save(loan ? "PATCH" : "POST", loan ? `/api/loans/${loan.id}` : "/api/loans", body);
    toast.success(loan ? "Crédit modifié" : "Crédit ajouté");
  };
  return (
    <FormDialog open onOpenChange={onOpenChange} title={loan ? "Modifier le crédit" : "Nouveau crédit"} submitLabel={loan ? "Enregistrer" : "Ajouter le crédit"} onSubmit={submit} onDelete={loan ? () => confirm({ title: `Supprimer « ${loan.name} » ?`, text: "Il ne sera plus déduit de votre patrimoine.", action: "Supprimer", run: async () => { await save("DELETE", `/api/loans/${loan.id}`); onOpenChange(false); } }) : undefined}>
      <Field label="Nom"><Input autoFocus={!loan} value={s.name} onChange={(e) => set({ name: e.target.value })} placeholder="Appartement, voiture…" maxLength={60} /></Field>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Type"><Select value={s.type} onChange={(type) => set({ type })} options={options(LOAN_TYPES)} /></Field><Field label="Organisme" optional><Input value={s.lender} onChange={(e) => set({ lender: e.target.value })} maxLength={60} /></Field></div>
      <div className="grid grid-cols-2 gap-4"><Field label="Montant emprunté"><AmountInput value={s.amount} onValue={(amount) => set({ amount })} /></Field><Field label="Taux, hors assurance"><AmountInput value={s.rate} onValue={(rate) => set({ rate })} suffix="%" /></Field>
        <Field label="Durée totale"><AmountInput value={s.years} onValue={(years) => set({ years })} suffix="ans" className="pr-12" /></Field><Field label="Assurance par mois" optional><AmountInput value={s.insurance} onValue={(insurance) => set({ insurance })} /></Field></div>
      <Field label="Première échéance" hint={payment > 0 ? `Mensualité calculée : ${m.full(payment + (toNumber(s.insurance) ?? 0))}.` : undefined}><Input type="date" value={s.start} onChange={(e) => set({ start: e.target.value })} /></Field>
    </FormDialog>
  );
}

export function EstateDialog({ estate, loans, onOpenChange }: { estate: RealEstateDto | null; loans: LoanDto[]; onOpenChange: (v: boolean) => void }) {
  const confirm = useConfirm();
  const [s, set] = React.useReducer((a: Record<string, string>, b: Record<string, string>) => ({ ...a, ...b }), null, () => ({
    name: estate?.name ?? "", type: estate?.type ?? "residence_principale", price: fromNumber(estate?.purchasePrice), value: fromNumber(estate?.currentValue), date: estate?.purchaseDate ?? "", surface: fromNumber(estate?.surface), address: estate?.address ?? "",
    loan: estate?.loanId ?? "none", rent: fromNumber(estate?.monthlyRent), charges: fromNumber(estate?.monthlyCharges), share: fromNumber(estate?.share ?? 100),
  }));
  const rented = s.type === "locatif" || s.type === "sci";
  const submit = async () => {
    if (!s.name.trim()) throw new Error("Donnez un nom au bien.");
    if (!s.date) throw new Error("Indiquez la date d’achat.");
    const price = need(s.price, "Prix d’achat");
    const body = { name: s.name.trim(), type: s.type, purchasePrice: price, currentValue: s.value.trim() ? need(s.value, "Valeur actuelle") : price, purchaseDate: s.date, surface: maybe(s.surface, "Surface") || null, address: s.address.trim() || null, loanId: s.loan === "none" ? null : s.loan, monthlyRent: rented ? maybe(s.rent, "Loyer") : null, monthlyCharges: rented ? maybe(s.charges, "Charges") : null, share: readShare(s.share) };
    await save(estate ? "PATCH" : "POST", estate ? `/api/realestate/${estate.id}` : "/api/realestate", body);
    toast.success(estate ? "Bien modifié" : "Bien ajouté");
  };
  return (
    <FormDialog open onOpenChange={onOpenChange} title={estate ? "Modifier le bien" : "Nouveau bien immobilier"} submitLabel={estate ? "Enregistrer" : "Ajouter le bien"} onSubmit={submit} onDelete={estate ? () => confirm({ title: `Supprimer « ${estate.name} » ?`, text: "Le crédit associé, s’il existe, est conservé.", action: "Supprimer", run: async () => { await save("DELETE", `/api/realestate/${estate.id}`); onOpenChange(false); } }) : undefined}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Nom"><Input autoFocus={!estate} value={s.name} onChange={(e) => set({ name: e.target.value })} placeholder="Appartement Lyon" maxLength={60} /></Field><Field label="Usage"><Select value={s.type} onChange={(type) => set({ type })} options={options(ESTATE_TYPES)} /></Field></div>
      <div className="grid grid-cols-2 gap-4"><Field label="Prix d’achat"><AmountInput value={s.price} onValue={(price) => set({ price })} /></Field><Field label="Valeur actuelle" hint="Votre estimation."><AmountInput value={s.value} onValue={(value) => set({ value })} /></Field>
        <Field label="Date d’achat"><Input type="date" value={s.date} onChange={(e) => set({ date: e.target.value })} /></Field><Field label="Surface" optional><AmountInput value={s.surface} onValue={(surface) => set({ surface })} suffix="m²" /></Field></div>
      {rented && <div className="grid grid-cols-2 gap-4"><Field label="Loyer mensuel"><AmountInput value={s.rent} onValue={(rent) => set({ rent })} /></Field><Field label="Charges mensuelles" hint="Copropriété, taxe foncière, gestion."><AmountInput value={s.charges} onValue={(charges) => set({ charges })} /></Field></div>}
      {loans.length > 0 && <Field label="Crédit associé"><Select value={s.loan} onChange={(loan) => set({ loan })} options={[{ value: "none", label: "Aucun" }, ...loans.map((l) => ({ value: l.id, label: l.name }))]} /></Field>}
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]"><Field label="Votre part"><AmountInput value={s.share} onValue={(share) => set({ share })} suffix="%" /></Field><Field label="Adresse" optional><Input value={s.address} onChange={(e) => set({ address: e.target.value })} maxLength={200} /></Field></div>
      {(toNumber(s.share) ?? 100) < 100 && <p className="text-sm text-muted">Seule votre part compte dans votre patrimoine. Si vous remboursez le crédit à plusieurs, saisissez-le pour le montant qui vous revient.</p>}
    </FormDialog>
  );
}
