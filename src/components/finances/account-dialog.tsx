"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

interface InitialAccount {
  id: string;
  name: string;
  type: string;
  currency: string;
  color: string;
}

interface AccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  initialData?: InitialAccount;
}

const COLORS = [
  "#6366f1", "#8b5cf6", "#ec4899", "#ef4444",
  "#f97316", "#eab308", "#22c55e", "#14b8a6",
  "#3b82f6", "#0ea5e9",
];

type AccountType = "checking" | "savings" | "credit" | "cash";

export function AccountDialog({ open, onOpenChange, onSuccess, initialData }: AccountDialogProps) {
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: "",
    type: "checking" as AccountType,
    balance: "0",
    currency: "EUR",
    color: COLORS[0],
  });

  const isEdit = !!initialData;

  useEffect(() => {
    if (open && initialData) {
      setForm({
        name:     initialData.name,
        type:     initialData.type as AccountType,
        balance:  "0",
        currency: initialData.currency,
        color:    initialData.color,
      });
    } else if (open && !initialData) {
      setForm({ name: "", type: "checking", balance: "0", currency: "EUR", color: COLORS[0] });
    }
  }, [open, initialData]);

  const handleSubmit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error("Le nom est requis"); return; }
    setLoading(true);
    try {
      if (isEdit && initialData) {
        const res = await fetch(`/api/accounts/${initialData.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name.trim(),
            type: form.type,
            currency: form.currency,
            color: form.color,
          }),
        });
        if (!res.ok) throw new Error();
        toast.success("Compte mis à jour");
      } else {
        const res = await fetch("/api/accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            name: form.name.trim(),
            balance: parseFloat(form.balance) || 0,
          }),
        });
        if (!res.ok) throw new Error();
        toast.success("Compte créé avec succès");
      }
      onSuccess();
      onOpenChange(false);
    } catch {
      toast.error(isEdit ? "Erreur lors de la mise à jour" : "Erreur lors de la création du compte");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Modifier le compte" : "Nouveau compte"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="acc-name">Nom du compte</Label>
            <Input
              id="acc-name"
              placeholder="ex : Compte courant BNP"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as AccountType })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="checking">Courant</SelectItem>
                  <SelectItem value="savings">Épargne</SelectItem>
                  <SelectItem value="credit">Crédit</SelectItem>
                  <SelectItem value="cash">Espèces</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Devise</Label>
              <Select value={form.currency} onValueChange={(v) => setForm({ ...form, currency: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="EUR">EUR €</SelectItem>
                  <SelectItem value="USD">USD $</SelectItem>
                  <SelectItem value="GBP">GBP £</SelectItem>
                  <SelectItem value="CHF">CHF</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {!isEdit && (
            <div className="space-y-2">
              <Label htmlFor="acc-balance">Solde initial</Label>
              <Input
                id="acc-balance"
                type="number"
                step="0.01"
                placeholder="0.00"
                value={form.balance}
                onChange={(e) => setForm({ ...form, balance: e.target.value })}
              />
            </div>
          )}

          <div className="space-y-2">
            <Label>Couleur</Label>
            <div className="flex gap-2 flex-wrap">
              {COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setForm({ ...form, color })}
                  className={`h-7 w-7 rounded-full transition-transform ${
                    form.color === color ? "scale-125 ring-2 ring-ring ring-offset-2" : ""
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={loading || !form.name}>
              {loading ? (isEdit ? "Mise à jour…" : "Création…") : (isEdit ? "Enregistrer" : "Créer le compte")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
