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

interface Account { id: string; name: string }

interface GoalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
  onSuccess: () => void;
  initialData?: {
    id: string; name: string; targetAmount: number; currentAmount: number;
    deadline: string | null; color: string; icon: string; accountId: string | null;
  };
}

const GOAL_COLORS = [
  "#6366f1", "#10b981", "#3b82f6", "#f59e0b",
  "#ef4444", "#8b5cf6", "#14b8a6", "#f97316",
];

const GOAL_ICONS = [
  { value: "target",    label: "🎯 Objectif" },
  { value: "home",      label: "🏠 Immobilier" },
  { value: "car",       label: "🚗 Véhicule" },
  { value: "vacation",  label: "✈️ Voyage" },
  { value: "education", label: "🎓 Études" },
  { value: "emergency", label: "🛡️ Urgence" },
  { value: "retire",    label: "🌅 Retraite" },
  { value: "gift",      label: "🎁 Cadeau" },
];

export function GoalDialog({ open, onOpenChange, accounts, onSuccess, initialData }: GoalDialogProps) {
  const [loading, setLoading] = useState(false);
  const isEdit = !!initialData;

  const [form, setForm] = useState({
    name: "", targetAmount: "", currentAmount: "0",
    deadline: "", color: GOAL_COLORS[0], icon: "target", accountId: "",
  });

  useEffect(() => {
    if (open) {
      if (initialData) {
        setForm({
          name:          initialData.name,
          targetAmount:  String(initialData.targetAmount),
          currentAmount: String(initialData.currentAmount),
          deadline:      initialData.deadline ? initialData.deadline.split("T")[0] : "",
          color:         initialData.color,
          icon:          initialData.icon || "target",
          accountId:     initialData.accountId ?? "",
        });
      } else {
        setForm({ name: "", targetAmount: "", currentAmount: "0", deadline: "", color: GOAL_COLORS[0], icon: "target", accountId: "" });
      }
    }
  }, [open, initialData]);

  const handleSubmit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    setLoading(true);
    try {
      const body = {
        name:          form.name,
        targetAmount:  parseFloat(form.targetAmount),
        currentAmount: parseFloat(form.currentAmount) || 0,
        deadline:      form.deadline || null,
        color:         form.color,
        icon:          form.icon,
        accountId:     form.accountId && form.accountId !== "none" ? form.accountId : null,
      };
      const url  = isEdit ? `/api/goals/${initialData!.id}` : "/api/goals";
      const method = isEdit ? "PATCH" : "POST";
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error();
      toast.success(isEdit ? "Objectif modifié" : "Objectif créé");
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
          <DialogTitle>{isEdit ? "Modifier l'objectif" : "Nouvel objectif d'épargne"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Nom de l&apos;objectif</Label>
            <Input placeholder="ex : Apport immobilier, Voiture, Voyage…"
              value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Montant cible (€)</Label>
              <Input type="number" step="any" min="0.01" placeholder="10000"
                value={form.targetAmount} onChange={(e) => setForm({ ...form, targetAmount: e.target.value })} required />
            </div>
            <div className="space-y-2">
              <Label>Montant actuel (€)</Label>
              <Input type="number" step="any" min="0" placeholder="0"
                value={form.currentAmount}
                disabled={!!(form.accountId && form.accountId !== "none")}
                onChange={(e) => setForm({ ...form, currentAmount: e.target.value })} />
              {form.accountId && form.accountId !== "none" && (
                <p className="text-xs text-muted-foreground">Solde du compte lié utilisé automatiquement</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Échéance (optionnel)</Label>
              <Input type="date" value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Compte lié (optionnel)</Label>
              <Select value={form.accountId} onValueChange={(v) => setForm({ ...form, accountId: v })}>
                <SelectTrigger><SelectValue placeholder="Aucun" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Aucun</SelectItem>
                  {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Icône</Label>
            <div className="flex flex-wrap gap-2">
              {GOAL_ICONS.map((ic) => (
                <button key={ic.value} type="button" onClick={() => setForm({ ...form, icon: ic.value })}
                  className={`text-sm px-2.5 py-1 rounded-lg border transition-colors ${form.icon === ic.value ? "border-primary bg-primary/10 font-medium" : "border-input hover:bg-accent"}`}>
                  {ic.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Couleur</Label>
            <div className="flex gap-2">
              {GOAL_COLORS.map((color) => (
                <button key={color} type="button" onClick={() => setForm({ ...form, color })}
                  className={`h-7 w-7 rounded-full transition-transform ${form.color === color ? "scale-125 ring-2 ring-ring ring-offset-2" : ""}`}
                  style={{ backgroundColor: color }} />
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={loading || !form.name || !form.targetAmount}>
              {loading ? "Sauvegarde…" : isEdit ? "Modifier" : "Créer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
