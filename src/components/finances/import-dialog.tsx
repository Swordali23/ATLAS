"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { toast } from "sonner";
import { Upload, FileText, CheckSquare, Square, AlertTriangle, X } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { parseBankCSV } from "@/lib/parse-bank-csv";
import { categorize } from "@/lib/categorize";
import { formatCurrency } from "@/lib/utils";

interface Account { id: string; name: string }

interface ImportRow {
  date: string; libelle: string; amount: number;
  category: string; type: "income" | "expense";
  selected: boolean; raw: string;
}

const ALL_CATEGORIES = [
  // Dépenses
  "Alimentation", "Transport", "Logement", "Santé", "Loisirs",
  "Vêtements", "Restaurants", "Voyages", "Abonnements", "Épargne",
  "Éducation", "Sport", "Cadeaux", "Impôts",
  // Revenus
  "Salaire", "Freelance", "Dividendes", "Intérêts", "Loyer perçu",
  "Remboursement", "Allocations", "Prime", "Vente",
  // Divers
  "Autre",
];

const FORMAT_LABELS: Record<string, string> = {
  "boursorama":     "Boursorama",
  "credit-agricole": "Crédit Agricole",
  "bnp":            "BNP Paribas",
  "lcl":            "LCL",
  "generic":        "Format générique",
};

export function ImportDialog({ open, onOpenChange, accounts, onSuccess }: {
  open: boolean; onOpenChange: (open: boolean) => void;
  accounts: Account[]; onSuccess: () => void;
}) {
  const [accountId, setAccountId] = useState<string>("");
  const [rows, setRows]           = useState<ImportRow[]>([]);

  useEffect(() => {
    if (open && accounts.length === 1) setAccountId(accounts[0].id);
    if (!open) setAccountId("");
  }, [open, accounts]);
  const [detectedFormat, setDetectedFormat] = useState<string>("");
  const [parseErrors, setParseErrors]       = useState<string[]>([]);
  const [loading, setLoading]   = useState(false);
  const [step, setStep]         = useState<"upload" | "preview">("upload");
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      const { rows: parsed, format, errors } = parseBankCSV(content);
      setDetectedFormat(format);
      setParseErrors(errors);
      const importRows: ImportRow[] = parsed.map((r) => {
        const { category, type } = categorize(r.libelle);
        return {
          date:     r.date, libelle: r.libelle,
          amount:   Math.abs(r.amount),
          type:     r.amount >= 0 ? "income" : type === "income" ? "income" : "expense",
          category, selected: true, raw: r.raw,
        };
      });
      setRows(importRows);
      setStep("preview");
    };
    reader.readAsText(file, "UTF-8");
  }, []);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const toggleAll = (val: boolean) => setRows((r) => r.map((row) => ({ ...row, selected: val })));
  const toggleRow = (i: number) => setRows((r) => r.map((row, idx) => idx === i ? { ...row, selected: !row.selected } : row));
  const updateCategory = (i: number, category: string) => setRows((r) => r.map((row, idx) => idx === i ? { ...row, category } : row));

  const selected = rows.filter((r) => r.selected);
  const totalCredit = selected.filter((r) => r.type === "income").reduce((s, r) => s + r.amount, 0);
  const totalDebit  = selected.filter((r) => r.type === "expense").reduce((s, r) => s + r.amount, 0);

  const handleImport = async () => {
    if (!accountId) { toast.error("Sélectionnez un compte"); return; }
    if (selected.length === 0) { toast.error("Sélectionnez au moins une transaction"); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/transactions/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId,
          transactions: selected.map((r) => ({
            date: r.date, description: r.libelle,
            amount: r.amount, category: r.category, type: r.type,
          })),
        }),
      });
      if (!res.ok) throw new Error();
      const { imported } = await res.json();
      toast.success(`${imported} transaction${imported > 1 ? "s" : ""} importée${imported > 1 ? "s" : ""}`);
      setRows([]); setStep("upload"); setDetectedFormat("");
      onSuccess();
    } catch {
      toast.error("Erreur lors de l'import");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setRows([]); setStep("upload"); setDetectedFormat(""); setParseErrors([]);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Importer des transactions</DialogTitle>
          <DialogDescription>
            Formats supportés : CSV Boursorama, Crédit Agricole, BNP, LCL, ou générique.
          </DialogDescription>
        </DialogHeader>

        {step === "upload" && (
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Compte de destination</Label>
              <Select value={accountId} onValueChange={setAccountId}>
                <SelectTrigger><SelectValue placeholder="Choisir un compte…" /></SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div
              onDrop={(e) => { setDragOver(false); handleDrop(e); }}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onClick={() => fileRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-colors group ${dragOver ? "border-primary bg-primary/5 scale-[1.01]" : "border-border hover:border-primary/50"}`}>
              <Upload className={`h-10 w-10 mx-auto transition-colors mb-3 ${dragOver ? "text-primary" : "text-muted-foreground group-hover:text-primary"}`} />
              <p className="text-sm font-medium">Glissez un fichier CSV ici</p>
              <p className="text-xs text-muted-foreground mt-1">ou cliquez pour parcourir</p>
              <input ref={fileRef} type="file" accept=".csv,.txt" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
            </div>
          </div>
        )}

        {step === "preview" && (
          <div className="flex flex-col gap-3 flex-1 min-h-0">
            <div className="flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">{FORMAT_LABELS[detectedFormat] ?? "Format inconnu"}</span>
                <Badge variant="outline">{rows.length} lignes</Badge>
                {parseErrors.length > 0 && (
                  <span className="flex items-center gap-1 text-xs text-amber-600">
                    <AlertTriangle className="h-3 w-3" />{parseErrors.length} ignorée(s)
                  </span>
                )}
              </div>
              <button onClick={() => { setRows([]); setStep("upload"); setDetectedFormat(""); }}
                className="p-1 rounded hover:bg-accent transition-colors text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-3 flex-shrink-0 text-sm">
              <div className="space-y-1">
                <Label>Compte</Label>
                <Select value={accountId} onValueChange={setAccountId}>
                  <SelectTrigger className="w-48 h-8 text-xs"><SelectValue placeholder="Choisir un compte…" /></SelectTrigger>
                  <SelectContent>
                    {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2 ml-auto text-xs text-muted-foreground">
                <span className="text-emerald-600 font-medium">+{formatCurrency(totalCredit)}</span>
                <span className="text-red-500 font-medium">-{formatCurrency(totalDebit)}</span>
                <span>{selected.length} sélectionnée{selected.length > 1 ? "s" : ""}</span>
              </div>
            </div>

            <div className="overflow-auto flex-1 border rounded-lg">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-background border-b">
                  <tr>
                    <th className="px-3 py-2 text-left w-8">
                      <button onClick={() => toggleAll(selected.length < rows.length)}>
                        {selected.length === rows.length
                          ? <CheckSquare className="h-3.5 w-3.5 text-primary" />
                          : <Square className="h-3.5 w-3.5 text-muted-foreground" />}
                      </button>
                    </th>
                    <th className="px-3 py-2 text-left text-muted-foreground font-medium">Date</th>
                    <th className="px-3 py-2 text-left text-muted-foreground font-medium">Libellé</th>
                    <th className="px-3 py-2 text-left text-muted-foreground font-medium">Catégorie</th>
                    <th className="px-3 py-2 text-right text-muted-foreground font-medium">Montant</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i} className={`border-b border-border/50 cursor-pointer transition-colors ${row.selected ? "hover:bg-accent/40" : "opacity-40 hover:bg-accent/20"}`}
                      onClick={() => toggleRow(i)}>
                      <td className="px-3 py-2">
                        {row.selected
                          ? <CheckSquare className="h-3.5 w-3.5 text-primary" />
                          : <Square className="h-3.5 w-3.5 text-muted-foreground" />}
                      </td>
                      <td className="px-3 py-2 tabular-nums whitespace-nowrap">{row.date}</td>
                      <td className="px-3 py-2 max-w-xs truncate" title={row.libelle}>{row.libelle}</td>
                      <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                        <Select value={row.category} onValueChange={(v) => updateCategory(i, v)}>
                          <SelectTrigger className="h-6 text-xs border-0 bg-muted/60 hover:bg-muted px-1.5 py-0 w-28 rounded-full focus:ring-0">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ALL_CATEGORIES.map((cat) => (
                              <SelectItem key={cat} value={cat} className="text-xs">{cat}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className={`px-3 py-2 text-right tabular-nums font-medium ${row.type === "income" ? "text-emerald-600" : "text-red-500"}`}>
                        {row.type === "income" ? "+" : "-"}{formatCurrency(row.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <DialogFooter className="flex-shrink-0 pt-2">
          <Button variant="outline" onClick={handleClose}>Annuler</Button>
          {step === "preview" && (
            <Button onClick={handleImport} disabled={loading || selected.length === 0 || !accountId}>
              {loading ? "Import…" : `Importer ${selected.length} transaction${selected.length > 1 ? "s" : ""}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
