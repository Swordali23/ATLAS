"use client";

import { useState, useEffect, useCallback } from "react";
import { Trash2, AlertTriangle, Download, Database, Upload, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/utils";

interface Account { id: string; name: string; type: string; balance: number }
interface Portfolio { id: string; name: string; type: string }
interface BudgetCategory { id: string; name: string; monthlyLimit: number }

type ConfirmTarget = { type: "account" | "portfolio" | "budget"; id: string; name: string } | null;

export default function SettingsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [budgets, setBudgets] = useState<BudgetCategory[]>([]);
  const [confirm, setConfirm] = useState<ConfirmTarget>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ counts: Record<string, number> } | null>(null);

  const loadAll = useCallback(async () => {
    const [a, p, b] = await Promise.all([
      fetch("/api/accounts").then((r) => r.json()),
      fetch("/api/portfolios").then((r) => r.json()),
      fetch("/api/budgets").then((r) => r.json()),
    ]);
    setAccounts(a);
    setPortfolios(p);
    setBudgets(b);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const handleExportJSON = async () => {
    setExporting(true);
    try {
      const [accounts, portfolios, transactions, budgets, recurring, goals] = await Promise.all([
        fetch("/api/accounts").then((r) => r.json()),
        fetch("/api/portfolios").then((r) => r.json()),
        fetch("/api/transactions?limit=99999").then((r) => r.json()),
        fetch("/api/budgets").then((r) => r.json()),
        fetch("/api/recurring").then((r) => r.json()),
        fetch("/api/goals").then((r) => r.json()),
      ]);
      const backup = {
        exportDate: new Date().toISOString(),
        version: "1.0",
        accounts,
        portfolios,
        transactions,
        budgets,
        recurring,
        goals,
      };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const date = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `fintrack-backup-${date}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Sauvegarde exportée");
    } catch {
      toast.error("Erreur lors de l'export");
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirm) return;
    const { type, id } = confirm;
    const urls = { account: `/api/accounts/${id}`, portfolio: `/api/portfolios/${id}`, budget: `/api/budgets/${id}` };
    const msgs = { account: "Compte supprimé", portfolio: "Portefeuille supprimé", budget: "Catégorie supprimée" };
    await fetch(urls[type], { method: "DELETE" });
    toast.success(msgs[type]);
    setConfirm(null);
    loadAll();
  };

  const handleImportJSON = async (file: File) => {
    setImporting(true);
    setImportResult(null);
    try {
      const text = await file.text();
      const backup = JSON.parse(text);
      const res = await fetch("/api/settings/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(backup),
      });
      if (!res.ok) throw new Error();
      const { counts } = await res.json();
      setImportResult({ counts });
      loadAll();
    } catch {
      toast.error("Erreur lors de l'import — vérifiez que le fichier est un backup FinTrack valide");
    } finally {
      setImporting(false);
    }
  };

  const accountTypeLabels: Record<string, string> = {
    checking: "Courant", savings: "Épargne", credit: "Crédit", cash: "Espèces",
  };

  return (
    <div className="p-6 space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold">Paramètres</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Gérez vos comptes, portefeuilles et catégories de budget
        </p>
      </div>

      {/* Accounts */}
      <Card>
        <CardHeader>
          <CardTitle>Comptes bancaires</CardTitle>
          <CardDescription>{accounts.length} compte{accounts.length !== 1 ? "s" : ""}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {accounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun compte</p>
          ) : (
            accounts.map((acc) => (
              <div key={acc.id} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-medium text-sm">{acc.name}</p>
                  <div className="flex gap-2 mt-0.5">
                    <Badge variant="secondary" className="text-xs">
                      {accountTypeLabels[acc.type] || acc.type}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {formatCurrency(acc.balance)}
                    </span>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-destructive h-8 w-8"
                  onClick={() => setConfirm({ type: "account", id: acc.id, name: acc.name })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Portfolios */}
      <Card>
        <CardHeader>
          <CardTitle>Portefeuilles</CardTitle>
          <CardDescription>{portfolios.length} portefeuille{portfolios.length !== 1 ? "s" : ""}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {portfolios.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun portefeuille</p>
          ) : (
            portfolios.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-medium text-sm">{p.name}</p>
                  <Badge variant="secondary" className="text-xs mt-0.5">{p.type}</Badge>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-destructive h-8 w-8"
                  onClick={() => setConfirm({ type: "portfolio", id: p.id, name: p.name })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Budgets */}
      <Card>
        <CardHeader>
          <CardTitle>Catégories de budget</CardTitle>
          <CardDescription>{budgets.length} catégorie{budgets.length !== 1 ? "s" : ""}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {budgets.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune catégorie</p>
          ) : (
            budgets.map((b) => (
              <div key={b.id} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-medium text-sm">{b.name}</p>
                  <span className="text-xs text-muted-foreground">
                    Limite : {formatCurrency(b.monthlyLimit)}/mois
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-destructive h-8 w-8"
                  onClick={() => setConfirm({ type: "budget", id: b.id, name: b.name })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Données & Sauvegarde */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-muted-foreground" />
            <CardTitle>Données & Sauvegarde</CardTitle>
          </div>
          <CardDescription>Exportez toutes vos données pour les sauvegarder ou les migrer</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50 border border-border">
            <div>
              <p className="text-sm font-medium">Exporter toutes les données</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Comptes, transactions, portefeuilles, budgets, récurrents, objectifs — format JSON
              </p>
            </div>
            <Button variant="outline" onClick={handleExportJSON} disabled={exporting}>
              <Download className="h-4 w-4" />
              {exporting ? "Export…" : "Télécharger"}
            </Button>
          </div>
          <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50 border border-border">
            <div>
              <p className="text-sm font-medium">Restaurer une sauvegarde</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Importe un fichier JSON FinTrack — les données existantes sont conservées (ajout uniquement)
              </p>
            </div>
            <label className="cursor-pointer">
              <input
                type="file" accept=".json" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImportJSON(f); e.target.value = ""; }}
              />
              <Button variant="outline" asChild disabled={importing}>
                <span>
                  <Upload className="h-4 w-4" />
                  {importing ? "Import…" : "Choisir un fichier"}
                </span>
              </Button>
            </label>
          </div>
          {importResult && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">Import réussi</p>
                <p className="text-xs text-emerald-600 dark:text-emerald-500 mt-0.5">
                  {Object.entries(importResult.counts)
                    .filter(([, v]) => v > 0)
                    .map(([k, v]) => `${v} ${k}`)
                    .join(" · ")}
                </p>
              </div>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            💡 Conservez une copie régulière — les données sont stockées localement et ne sont pas synchronisées dans le cloud.
          </p>
        </CardContent>
      </Card>

      <Separator />

      {/* Danger zone */}
      <Card className="border-destructive/30">
        <CardHeader>
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-destructive" />
            <CardTitle className="text-destructive">Zone dangereuse</CardTitle>
          </div>
          <CardDescription>Actions irréversibles</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-3">
            La suppression d&apos;un compte ou portefeuille supprime aussi toutes ses données associées.
          </p>
        </CardContent>
      </Card>

      {/* Confirmation dialog */}
      <Dialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-4 w-4" />
              Confirmer la suppression
            </DialogTitle>
            <DialogDescription>
              Supprimer <strong>&quot;{confirm?.name}&quot;</strong> ?
              {confirm?.type === "account" && " Toutes les transactions associées seront également supprimées."}
              {confirm?.type === "portfolio" && " Toutes les positions et l'historique seront supprimés."}
              {" "}Cette action est irréversible.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setConfirm(null)}>Annuler</Button>
            <Button variant="destructive" onClick={handleConfirmDelete}>Supprimer définitivement</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
