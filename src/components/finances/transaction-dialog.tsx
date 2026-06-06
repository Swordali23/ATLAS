"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { categorize } from "@/lib/categorize";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

interface Account { id: string; name: string; color: string; }

interface InitialTransaction {
  id: string;
  type: "income" | "expense" | "transfer";
  amount: number;
  description: string;
  category: string;
  date: string;
  accountId: string;
  toAccountId?: string | null;
  notes?: string;
}

interface TransactionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
  categories: string[];
  incomeCategories?: string[];
  onSuccess: () => void;
  initialData?: InitialTransaction;
}

const FREQ_LABELS: Record<string, string> = {
  daily: "Quotidien", weekly: "Hebdomadaire", biweekly: "Bimensuel",
  monthly: "Mensuel", quarterly: "Trimestriel", yearly: "Annuel",
};

const blank = (today: string) => ({
  type:        "expense" as "income" | "expense" | "transfer",
  amount:      "",
  description: "",
  category:    "",
  accountId:   "",
  toAccountId: "",
  date:        today,
  notes:       "",
});

export function TransactionDialog({
  open, onOpenChange, accounts, categories, incomeCategories, onSuccess, initialData,
}: TransactionDialogProps) {
  const today = new Date().toISOString().split("T")[0];
  const isEdit = !!initialData;

  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(blank(today));
  const [categoryManual, setCategoryManual] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringFreq, setRecurringFreq] = useState("monthly");
  const [recurringStart, setRecurringStart] = useState(today);

  // Pre-fill when editing
  useEffect(() => {
    if (open && initialData) {
      setForm({
        type:        initialData.type,
        amount:      String(initialData.amount),
        description: initialData.description,
        category:    initialData.category,
        accountId:   initialData.accountId,
        toAccountId: initialData.toAccountId ?? "",
        date:        initialData.date.split("T")[0],
        notes:       initialData.notes ?? "",
      });
    } else if (open && !initialData) {
      setForm({ ...blank(today), accountId: accounts.length === 1 ? accounts[0].id : "" });
      setIsRecurring(false);
      setCategoryManual(false);
    }
  }, [open, initialData, today, accounts]);

  const handleSubmit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    if (!form.accountId) { toast.error("Sélectionnez un compte source"); return; }
    if (form.type === "transfer" && !form.toAccountId) { toast.error("Sélectionnez un compte destinataire"); return; }
    if (form.type === "transfer" && form.toAccountId === form.accountId) { toast.error("Les comptes source et destinataire doivent être différents"); return; }
    const parsedAmount = parseFloat(form.amount);
    if (!form.amount || isNaN(parsedAmount) || parsedAmount <= 0) {
      toast.error("Le montant doit être supérieur à 0");
      return;
    }
    if (!form.description.trim()) { toast.error("La description est requise"); return; }
    setLoading(true);
    try {
      const payload = {
        ...form,
        amount:      parseFloat(form.amount),
        category:    form.type === "transfer" ? "Virement" : form.category,
        toAccountId: form.type === "transfer" ? form.toAccountId : null,
      };

      if (isEdit && initialData) {
        const res = await fetch(`/api/transactions/${initialData.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error();
        toast.success("Transaction modifiée");
      } else {
        const res = await fetch("/api/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error();
        toast.success("Transaction ajoutée");

        // Also create recurring entry if checked
        if (isRecurring && form.type !== "transfer") {
          await fetch("/api/recurring", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              accountId:   form.accountId,
              type:        form.type,
              amount:      parseFloat(form.amount),
              description: form.description,
              category:    form.category || undefined,
              frequency:   recurringFreq,
              startDate:   recurringStart,
              notes:       form.notes || undefined,
            }),
          }).catch(() => null);
          toast.success("Transaction récurrente créée");
        }
        setForm(blank(today));
        setIsRecurring(false);
      }
      onSuccess();
    } catch {
      toast.error("Erreur lors de la sauvegarde");
    } finally {
      setLoading(false);
    }
  };

  const isTransfer = form.type === "transfer";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Modifier la transaction" : "Nouvelle transaction"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Type */}
          <div className="grid grid-cols-3 gap-2">
            {(["expense", "income", "transfer"] as const).map((t) => (
              <button key={t} type="button"
                onClick={() => { setForm({ ...form, type: t, category: "" }); setCategoryManual(false); }}
                className={`py-2 px-3 rounded-lg text-sm font-medium border transition-colors ${
                  form.type === t
                    ? t === "income"  ? "bg-emerald-500 text-white border-emerald-500"
                    : t === "expense" ? "bg-red-500 text-white border-red-500"
                    :                   "bg-primary text-primary-foreground border-primary"
                    : "border-input hover:bg-accent"
                }`}
              >
                {t === "expense" ? "Dépense" : t === "income" ? "Revenu" : "Virement"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="tx-amount">Montant (€)</Label>
              <Input id="tx-amount" type="number" step="0.01" min="0.01" placeholder="0.00"
                value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tx-date">Date</Label>
              <Input id="tx-date" type="date" value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="tx-desc">Description</Label>
            <Input id="tx-desc" placeholder="ex : Courses Carrefour" value={form.description}
              onChange={(e) => {
                const desc = e.target.value;
                const update: typeof form = { ...form, description: desc };
                if (!categoryManual && desc.length >= 4 && form.type !== "transfer") {
                  const { category } = categorize(desc);
                  if (category !== "Autre") update.category = category;
                }
                setForm(update);
              }} required />
          </div>

          {isTransfer ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Compte source</Label>
                <Select value={form.accountId} onValueChange={(v) => setForm({ ...form, accountId: v })}>
                  <SelectTrigger><SelectValue placeholder="Depuis…" /></SelectTrigger>
                  <SelectContent>
                    {accounts.map((acc) => (
                      <SelectItem key={acc.id} value={acc.id} disabled={acc.id === form.toAccountId}>{acc.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Compte destinataire</Label>
                <Select value={form.toAccountId} onValueChange={(v) => setForm({ ...form, toAccountId: v })}>
                  <SelectTrigger><SelectValue placeholder="Vers…" /></SelectTrigger>
                  <SelectContent>
                    {accounts.map((acc) => (
                      <SelectItem key={acc.id} value={acc.id} disabled={acc.id === form.accountId}>{acc.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Catégorie</Label>
                <Select value={form.category} onValueChange={(v) => { setCategoryManual(true); setForm({ ...form, category: v }); }}>
                  <SelectTrigger><SelectValue placeholder="Choisir…" /></SelectTrigger>
                  <SelectContent>
                    {(form.type === "income" && incomeCategories ? incomeCategories : categories).map((cat) => (
                      <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Compte</Label>
                <Select value={form.accountId} onValueChange={(v) => setForm({ ...form, accountId: v })}>
                  <SelectTrigger><SelectValue placeholder="Choisir…" /></SelectTrigger>
                  <SelectContent>
                    {accounts.map((acc) => <SelectItem key={acc.id} value={acc.id}>{acc.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="tx-notes">Notes (optionnel)</Label>
            <Input id="tx-notes" placeholder="ex : Anniversaire, remboursement…" value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>

          {/* Recurring option — creation only, not for transfers */}
          {!isEdit && !isTransfer && (
            <div className="space-y-3 border-t pt-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-input accent-primary"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                />
                <span className="text-sm font-medium">Transaction récurrente</span>
              </label>
              {isRecurring && (
                <div className="grid grid-cols-2 gap-3 pl-6 border-l-2 border-primary/30">
                  <div className="space-y-1.5">
                    <Label>Fréquence</Label>
                    <Select value={recurringFreq} onValueChange={setRecurringFreq}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(FREQ_LABELS).map(([v, l]) => (
                          <SelectItem key={v} value={v}>{l}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="tx-rec-start">Prochaine échéance</Label>
                    <Input id="tx-rec-start" type="date" value={recurringStart}
                      onChange={(e) => setRecurringStart(e.target.value)} />
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit"
              disabled={loading || !form.amount || !form.description || (!isTransfer && !form.category) || !form.accountId || (isTransfer && !form.toAccountId)}>
              {loading ? "Sauvegarde…" : isEdit ? "Modifier" : "Ajouter"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
