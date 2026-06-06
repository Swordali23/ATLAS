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

interface AssuranceVie {
  assureur: string;
  dateOuverture: string;
  versementsTotal: number;
  valeurRachat: number;
  tauxRendement: number | null;
  typeFond: string;
  fraisGestion: number;
}

interface InitialPortfolio {
  id: string;
  name: string;
  type: string;
  description?: string;
  currency: string;
  color: string;
  assuranceVie?: AssuranceVie | null;
}

interface PortfolioDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  initialData?: InitialPortfolio;
}

const COLORS = [
  "#10b981", "#3b82f6", "#8b5cf6", "#f59e0b",
  "#ef4444", "#6366f1", "#0ea5e9", "#14b8a6",
];

const PORTFOLIO_TYPES = [
  { value: "PEA",           label: "PEA — Plan d'Épargne en Actions",   description: "Actions et ETF européens, avantage fiscal" },
  { value: "CTO",           label: "CTO — Compte-Titres Ordinaire",      description: "Tous actifs financiers, sans plafond" },
  { value: "ASSURANCE_VIE", label: "Assurance Vie",                      description: "Enveloppe fiscale avantageuse après 8 ans" },
  { value: "CRYPTO",        label: "Crypto",                             description: "Actifs numériques (Bitcoin, Ethereum…)" },
  { value: "EPARGNE",       label: "Épargne entreprise",                 description: "PEE, PERCO, PERCOL" },
  { value: "OTHER",         label: "Autre",                              description: "SCPI, obligations, etc." },
];

function avDateToInput(iso: string | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export function PortfolioDialog({ open, onOpenChange, onSuccess, initialData }: PortfolioDialogProps) {
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: "", type: "", description: "", currency: "EUR", color: COLORS[0],
  });
  const [avForm, setAvForm] = useState({
    assureur: "", dateOuverture: "", versementsTotal: "", valeurRachat: "",
    tauxRendement: "", typeFond: "mixte", fraisGestion: "0.8",
  });

  const isEdit = !!initialData;
  const isAV = form.type === "ASSURANCE_VIE";

  useEffect(() => {
    if (open && initialData) {
      setForm({
        name:        initialData.name,
        type:        initialData.type,
        description: initialData.description ?? "",
        currency:    initialData.currency,
        color:       initialData.color,
      });
      const av = initialData.assuranceVie;
      if (av) {
        setAvForm({
          assureur:        av.assureur,
          dateOuverture:   avDateToInput(av.dateOuverture),
          versementsTotal: String(av.versementsTotal),
          valeurRachat:    String(av.valeurRachat),
          tauxRendement:   av.tauxRendement != null ? String(av.tauxRendement) : "",
          typeFond:        av.typeFond,
          fraisGestion:    String(av.fraisGestion),
        });
      }
    } else if (open && !initialData) {
      setForm({ name: "", type: "", description: "", currency: "EUR", color: COLORS[0] });
      setAvForm({ assureur: "", dateOuverture: "", versementsTotal: "", valeurRachat: "", tauxRendement: "", typeFond: "mixte", fraisGestion: "0.8" });
    }
  }, [open, initialData]);

  const handleSubmit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    if (!form.type) { toast.error("Sélectionnez un type de portefeuille"); return; }
    if (isAV && (!avForm.assureur || !avForm.dateOuverture)) {
      toast.error("Renseignez l'assureur et la date d'ouverture");
      return;
    }
    setLoading(true);
    try {
      if (isEdit && initialData) {
        const res = await fetch(`/api/portfolios/${initialData.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name:        form.name,
            description: form.description,
            currency:    form.currency,
            color:       form.color,
          }),
        });
        if (!res.ok) throw new Error();
        if (isAV) {
          const avRes = await fetch(`/api/portfolios/${initialData.id}/assurance-vie`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              assureur:        avForm.assureur,
              dateOuverture:   avForm.dateOuverture,
              versementsTotal: parseFloat(avForm.versementsTotal) || 0,
              valeurRachat:    parseFloat(avForm.valeurRachat) || 0,
              tauxRendement:   avForm.tauxRendement ? parseFloat(avForm.tauxRendement) : null,
              typeFond:        avForm.typeFond,
              fraisGestion:    parseFloat(avForm.fraisGestion) || 0.8,
            }),
          });
          if (!avRes.ok) throw new Error();
        }
        toast.success("Portefeuille mis à jour");
      } else {
        const body = {
          ...form,
          ...(isAV && {
            assuranceVie: {
              assureur: avForm.assureur,
              dateOuverture: avForm.dateOuverture,
              versementsTotal: parseFloat(avForm.versementsTotal) || 0,
              valeurRachat:    parseFloat(avForm.valeurRachat) || 0,
              tauxRendement:   avForm.tauxRendement ? parseFloat(avForm.tauxRendement) : undefined,
              typeFond:        avForm.typeFond,
              fraisGestion:    parseFloat(avForm.fraisGestion) || 0.8,
            },
          }),
        };
        const res = await fetch("/api/portfolios", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error();
        toast.success("Portefeuille créé");
      }
      onSuccess();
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
          <DialogTitle>{isEdit ? "Modifier le portefeuille" : "Nouveau portefeuille"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Type de portefeuille</Label>
            <Select value={form.type} disabled={isEdit} onValueChange={(v) => {
              const preset = PORTFOLIO_TYPES.find((t) => t.value === v);
              setForm({ ...form, type: v, name: form.name || (preset?.value ?? "") });
            }}>
              <SelectTrigger><SelectValue placeholder="Choisir un type..." /></SelectTrigger>
              <SelectContent>
                {PORTFOLIO_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    <div>
                      <p className="font-medium">{t.label}</p>
                      <p className="text-xs text-muted-foreground">{t.description}</p>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isEdit && (
              <p className="text-xs text-muted-foreground">Le type ne peut pas être modifié.</p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Nom</Label>
            <Input placeholder="ex : Mon PEA Boursorama" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>

          <div className="space-y-2">
            <Label>Description (optionnel)</Label>
            <Input placeholder="ex : Ouvert en 2020, objectif retraite" value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>

          {/* Champs spécifiques Assurance Vie */}
          {isAV && (
            <div className="space-y-3 border border-teal-200 dark:border-teal-800 rounded-lg p-4 bg-teal-50/50 dark:bg-teal-900/10">
              <p className="text-sm font-semibold text-teal-700 dark:text-teal-400">Détails de l&apos;assurance vie</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Assureur</Label>
                  <Input placeholder="ex : Linxea, Boursorama…" value={avForm.assureur}
                    onChange={(e) => setAvForm({ ...avForm, assureur: e.target.value })} required={isAV} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Date d&apos;ouverture</Label>
                  <Input type="date" value={avForm.dateOuverture}
                    onChange={(e) => setAvForm({ ...avForm, dateOuverture: e.target.value })} required={isAV} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Versements cumulés (€)</Label>
                  <Input type="number" step="any" min="0" placeholder="0" value={avForm.versementsTotal}
                    onChange={(e) => setAvForm({ ...avForm, versementsTotal: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Valeur de rachat (€)</Label>
                  <Input type="number" step="any" min="0" placeholder="0" value={avForm.valeurRachat}
                    onChange={(e) => setAvForm({ ...avForm, valeurRachat: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Type de fonds</Label>
                  <Select value={avForm.typeFond} onValueChange={(v) => setAvForm({ ...avForm, typeFond: v })}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="euros">Fonds euros</SelectItem>
                      <SelectItem value="UC">Unités de compte</SelectItem>
                      <SelectItem value="mixte">Mixte</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Taux rendement (%)</Label>
                  <Input type="number" step="0.01" min="0" placeholder="3.5" value={avForm.tauxRendement}
                    onChange={(e) => setAvForm({ ...avForm, tauxRendement: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Frais gestion (%)</Label>
                  <Input type="number" step="0.01" min="0" placeholder="0.8" value={avForm.fraisGestion}
                    onChange={(e) => setAvForm({ ...avForm, fraisGestion: e.target.value })} />
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label>Couleur</Label>
            <div className="flex gap-2">
              {COLORS.map((color) => (
                <button key={color} type="button" onClick={() => setForm({ ...form, color })}
                  className={`h-7 w-7 rounded-full transition-transform ${
                    form.color === color ? "scale-125 ring-2 ring-ring ring-offset-2" : ""
                  }`}
                  style={{ backgroundColor: color }} />
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={loading || !form.name || !form.type}>
              {loading ? (isEdit ? "Mise à jour…" : "Création…") : (isEdit ? "Enregistrer" : "Créer")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
