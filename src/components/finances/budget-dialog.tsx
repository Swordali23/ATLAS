"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface InitialBudget {
  id: string;
  name: string;
  monthlyLimit: number;
  color: string;
}

interface BudgetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  initialData?: InitialBudget;
}

const COLORS = [
  "#6366f1", "#8b5cf6", "#ec4899", "#ef4444",
  "#f97316", "#eab308", "#22c55e", "#14b8a6",
  "#3b82f6", "#0ea5e9",
];

const SUGGESTIONS = [
  "Alimentation", "Transport", "Logement", "Santé", "Loisirs",
  "Vêtements", "Restaurants", "Voyages", "Abonnements",
];

export function BudgetDialog({ open, onOpenChange, onSuccess, initialData }: BudgetDialogProps) {
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: "", monthlyLimit: "", color: COLORS[0],
  });

  const isEdit = !!initialData;

  useEffect(() => {
    if (open && initialData) {
      setForm({
        name:         initialData.name,
        monthlyLimit: String(initialData.monthlyLimit),
        color:        initialData.color,
      });
    } else if (open && !initialData) {
      setForm({ name: "", monthlyLimit: "", color: COLORS[0] });
    }
  }, [open, initialData]);

  const handleSubmit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isEdit && initialData) {
        const res = await fetch(`/api/budgets/${initialData.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name:         form.name,
            monthlyLimit: parseFloat(form.monthlyLimit),
            color:        form.color,
          }),
        });
        if (!res.ok) throw new Error();
        toast.success("Budget mis à jour");
      } else {
        const res = await fetch("/api/budgets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            monthlyLimit: parseFloat(form.monthlyLimit),
          }),
        });
        if (!res.ok) throw new Error();
        toast.success("Catégorie de budget créée");
      }
      onSuccess();
      onOpenChange(false);
    } catch {
      toast.error(isEdit ? "Erreur lors de la mise à jour" : "Erreur lors de la création");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Modifier le budget" : "Nouvelle catégorie de budget"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Catégorie</Label>
            <Input
              placeholder="ex : Alimentation"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
            {!isEdit && (
              <div className="flex flex-wrap gap-1 mt-1">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setForm({ ...form, name: s })}
                    className="text-xs px-2 py-0.5 rounded-full border border-input hover:bg-accent transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="budget-limit">Budget mensuel (€)</Label>
            <Input
              id="budget-limit"
              type="number"
              step="1"
              min="1"
              placeholder="ex : 400"
              value={form.monthlyLimit}
              onChange={(e) => setForm({ ...form, monthlyLimit: e.target.value })}
              required
            />
          </div>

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
            <Button
              type="submit"
              disabled={loading || !form.name || !form.monthlyLimit}
            >
              {loading ? (isEdit ? "Mise à jour…" : "Création…") : (isEdit ? "Enregistrer" : "Créer")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
