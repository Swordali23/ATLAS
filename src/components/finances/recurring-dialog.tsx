"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

interface Account { id: string; name: string; color: string; }

interface InitialRecurring {
  id: string;
  type: "income" | "expense";
  amount: number;
  description: string;
  category: string | null;
  frequency: string;
  nextDue: string;
  accountId: string;
  notes?: string | null;
}

interface RecurringDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
  categories: string[];
  incomeCategories?: string[];
  onSuccess: () => void;
  initialData?: InitialRecurring;
}

const FREQUENCY_LABELS: Record<string, string> = {
  daily: "Quotidien", weekly: "Hebdomadaire", biweekly: "Bimensuel (2 sem.)",
  monthly: "Mensuel", quarterly: "Trimestriel", yearly: "Annuel",
};

const blank = (today: string) => ({
  accountId: "", type: "expense" as "income" | "expense",
  amount: "", description: "", category: "", frequency: "monthly",
  startDate: today, notes: "",
});

export function RecurringDialog({ open, onOpenChange, accounts, categories, incomeCategories, onSuccess, initialData }: RecurringDialogProps) {
  const [loading, setLoading] = useState(false);
  const today = new Date().toISOString().split("T")[0];
  const isEdit = !!initialData;
  const [form, setForm] = useState(blank(today));

  useEffect(() => {
    if (open && initialData) {
      setForm({
        accountId:   initialData.accountId,
        type:        initialData.type,
        amount:      String(initialData.amount),
        description: initialData.description,
        category:    initialData.category ?? "",
        frequency:   initialData.frequency,
        startDate:   initialData.nextDue.split("T")[0],
        notes:       initialData.notes ?? "",
      });
    } else if (open && !initialData) {
      setForm({ ...blank(today), accountId: accounts.length === 1 ? accounts[0].id : "" });
    }
  }, [open, initialData, today, accounts]);

  const handleSubmit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    if (!form.accountId) { toast.error("Sélectionnez un compte"); return; }
    setLoading(true);
    try {
      const payload = {
        accountId:   form.accountId,
        type:        form.type,
        amount:      parseFloat(form.amount),
        description: form.description,
        category:    form.category || undefined,
        frequency:   form.frequency,
        notes:       form.notes || undefined,
      };

      if (isEdit && initialData) {
        const res = await fetch(`/api/recurring/${initialData.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, nextDue: new Date(form.startDate) }),
        });
        if (!res.ok) throw new Error();
        toast.success("Transaction récurrente modifiée");
      } else {
        const res = await fetch("/api/recurring", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, startDate: form.startDate }),
        });
        if (!res.ok) throw new Error();
        toast.success("Transaction récurrente créée");
        setForm(blank(today));
      }
      onSuccess();
    } catch {
      toast.error("Erreur lors de la sauvegarde");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Modifier la récurrence" : "Transaction récurrente"}</DialogTitle>
          <DialogDescription>
            {isEdit ? "Modifiez les paramètres de cette transaction." : "Sera automatiquement appliquée à chaque échéance."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(["income", "expense"] as const).map((t) => (
              <button key={t} type="button" onClick={() => setForm({ ...form, type: t, category: "" })}
                className={`py-2 rounded-lg text-sm font-medium border transition-colors ${
                  form.type === t
                    ? t === "income" ? "bg-emerald-600 text-white border-emerald-600" : "bg-red-500 text-white border-red-500"
                    : "border-input hover:bg-accent"
                }`}>
                {t === "income" ? "Revenu" : "Dépense"}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <Label htmlFor="r-desc">Description</Label>
            <Input id="r-desc" placeholder="ex : Salaire, Netflix, Loyer…"
              value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="r-amount">Montant (€)</Label>
              <Input id="r-amount" type="number" step="0.01" min="0.01" placeholder="0.00"
                value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
            </div>
            <div className="space-y-2">
              <Label>Fréquence</Label>
              <Select value={form.frequency} onValueChange={(v) => setForm({ ...form, frequency: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(FREQUENCY_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Compte</Label>
              <Select value={form.accountId} onValueChange={(v) => setForm({ ...form, accountId: v })}>
                <SelectTrigger><SelectValue placeholder="Choisir…" /></SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Catégorie</Label>
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger><SelectValue placeholder="Optionnel" /></SelectTrigger>
                <SelectContent>
                  {(form.type === "income" && incomeCategories ? incomeCategories : categories).map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="r-start">{isEdit ? "Prochaine échéance" : "Première échéance"}</Label>
            <Input id="r-start" type="date" value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={loading || !form.description || !form.amount || !form.accountId}>
              {loading ? "Sauvegarde…" : isEdit ? "Modifier" : "Créer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
