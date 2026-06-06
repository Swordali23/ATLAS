"use client";

import { useState, useMemo, Fragment, useEffect } from "react";
import { RotateCcw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";

type TypeAchat = "RP" | "locatif";
type AncienneteAchat = "ancien" | "neuf";

interface SimInput {
  revenus:            string;
  chargesExistantes:  string;
  prixAchat:          string;
  apport:             string;
  typeAchat:          TypeAchat;
  anciennete:         AncienneteAchat;
  tauxInteret:        string;
  duree:              string;
  tauxAssurance:      string;
  loyerEstime:        string;
}

const defaults: SimInput = {
  revenus:           "4000",
  chargesExistantes: "0",
  prixAchat:         "250000",
  apport:            "25000",
  typeAchat:         "RP",
  anciennete:        "ancien",
  tauxInteret:       "3.5",
  duree:             "25",
  tauxAssurance:     "0.35",
  loyerEstime:       "900",
};

function computeMensualite(principal: number, tauxAnnuel: number, dureeAns: number): number {
  const r = tauxAnnuel / 100 / 12;
  const n = dureeAns * 12;
  if (r === 0) return principal / n;
  return (principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
}

function computeMaxEmprunt(maxMensualite: number, tauxAnnuel: number, dureeAns: number): number {
  const r = tauxAnnuel / 100 / 12;
  const n = dureeAns * 12;
  if (r === 0) return maxMensualite * n;
  return maxMensualite * (1 - Math.pow(1 + r, -n)) / r;
}

function fraisNotaire(prix: number, anciennete: AncienneteAchat): number {
  return prix * (anciennete === "ancien" ? 0.08 : 0.03);
}

interface AmortRow {
  mois:    number;
  capital: number;
  interet: number;
  solde:   number;
}

function amortTable(principal: number, tauxAnnuel: number, dureeAns: number): AmortRow[] {
  const r = tauxAnnuel / 100 / 12;
  const n = dureeAns * 12;
  const m = computeMensualite(principal, tauxAnnuel, dureeAns);
  const rows: AmortRow[] = [];
  let solde = principal;
  for (let i = 1; i <= n; i++) {
    const interet = solde * r;
    const capital = m - interet;
    solde = Math.max(0, solde - capital);
    rows.push({ mois: i, capital, interet, solde });
  }
  return rows;
}

function pct(v: number) { return v.toFixed(1) + " %"; }
function cur(v: number) { return formatCurrency(Math.round(v)); }

const LS_SIM_KEY = "fintrack-simulateur-form";

export default function SimulateurPage() {
  const [form, setForm] = useState<SimInput>(() => {
    try {
      const saved = localStorage.getItem(LS_SIM_KEY);
      if (saved) return { ...defaults, ...JSON.parse(saved) };
    } catch { /* ignore */ }
    return defaults;
  });
  const set = (k: keyof SimInput, v: string) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    try { localStorage.setItem(LS_SIM_KEY, JSON.stringify(form)); } catch { /* ignore */ }
  }, [form]);

  const r = useMemo(() => {
    const revenus           = parseFloat(form.revenus)           || 0;
    const chargesExist      = parseFloat(form.chargesExistantes) || 0;
    const prix              = parseFloat(form.prixAchat)         || 0;
    const apport            = parseFloat(form.apport)            || 0;
    const taux              = parseFloat(form.tauxInteret)       || 0;
    const duree             = parseInt(form.duree)               || 1;
    const tauxAssurance     = parseFloat(form.tauxAssurance)     || 0;
    const loyer             = parseFloat(form.loyerEstime)       || 0;

    const frais             = fraisNotaire(prix, form.anciennete);
    const montantEmprunt    = Math.max(0, prix + frais - apport);

    const mensualiteCapInt  = computeMensualite(montantEmprunt, taux, duree);
    const assuranceMens     = montantEmprunt * tauxAssurance / 100 / 12;
    const mensualiteTotale  = mensualiteCapInt + assuranceMens;

    const tauxEndettement   = revenus > 0
      ? ((chargesExist + mensualiteTotale) / revenus) * 100 : 0;

    const maxMensualite     = Math.max(0, revenus * 0.35 - chargesExist);
    const maxEmprunt        = computeMaxEmprunt(maxMensualite - assuranceMens, taux, duree);
    const maxPrix           = maxEmprunt + apport - fraisNotaire(apport, form.anciennete);

    const n                 = duree * 12;
    const totalRembourse    = mensualiteCapInt * n;
    const totalInterets     = totalRembourse - montantEmprunt;
    const totalAssurance    = assuranceMens * n;
    const coutTotal         = prix + frais + totalInterets + totalAssurance;

    const rendementBrut     = prix > 0 ? (loyer * 12 / prix) * 100 : 0;
    const cashflow          = loyer - mensualiteTotale;

    const canAfford         = tauxEndettement <= 35;
    const rows              = amortTable(montantEmprunt, taux, duree);

    return {
      frais, montantEmprunt, mensualiteCapInt, assuranceMens, mensualiteTotale,
      tauxEndettement, maxMensualite, maxEmprunt, maxPrix,
      totalRembourse, totalInterets, totalAssurance, coutTotal,
      rendementBrut, cashflow, canAfford, rows, n, revenus,
    };
  }, [form]);

  // Show first 3 years + last year of amortization table
  const tableRows = r.rows.length > 0
    ? [...r.rows.slice(0, 36), ...(r.rows.length > 36 ? r.rows.slice(-12) : [])]
    : [];
  const hasGap = r.rows.length > 48;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Simulateur Immobilier</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Calculez votre capacité d&apos;emprunt et le coût de votre projet
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setForm(defaults)} title="Réinitialiser les valeurs">
          <RotateCcw className="h-4 w-4" />Réinitialiser
        </Button>
      </div>

      <div className="grid grid-cols-5 gap-6">
        {/* ── INPUTS ── */}
        <div className="col-span-2 space-y-5">

          {/* Ma situation */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Ma situation financière
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="s-revenus">Revenus nets mensuels (€)</Label>
                <Input id="s-revenus" type="number" min="0" value={form.revenus}
                  onChange={(e) => set("revenus", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-charges">Charges mensuelles existantes (€)</Label>
                <Input id="s-charges" type="number" min="0" value={form.chargesExistantes}
                  onChange={(e) => set("chargesExistantes", e.target.value)}
                  placeholder="Autres crédits en cours…" />
              </div>
            </CardContent>
          </Card>

          {/* Le bien */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Le bien
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {(["RP", "locatif"] as TypeAchat[]).map((t) => (
                  <button key={t} type="button"
                    onClick={() => set("typeAchat", t)}
                    className={`py-2 rounded-lg text-sm font-medium border transition-colors ${
                      form.typeAchat === t ? "bg-primary text-primary-foreground border-primary" : "border-input hover:bg-accent"
                    }`}
                  >
                    {t === "RP" ? "Résidence principale" : "Locatif"}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(["ancien", "neuf"] as AncienneteAchat[]).map((a) => (
                  <button key={a} type="button"
                    onClick={() => set("anciennete", a)}
                    className={`py-1.5 rounded-lg text-sm border transition-colors ${
                      form.anciennete === a ? "bg-primary/10 text-primary border-primary/30 font-medium" : "border-input hover:bg-accent"
                    }`}
                  >
                    {a === "ancien" ? "Ancien (~8% frais)" : "Neuf (~3% frais)"}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-prix">Prix d&apos;achat (€)</Label>
                <Input id="s-prix" type="number" min="0" value={form.prixAchat}
                  onChange={(e) => set("prixAchat", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-apport">Apport personnel (€)</Label>
                <Input id="s-apport" type="number" min="0" value={form.apport}
                  onChange={(e) => set("apport", e.target.value)} />
              </div>
              {form.typeAchat === "locatif" && (
                <div className="space-y-1.5">
                  <Label htmlFor="s-loyer">Loyer estimé / mois (€)</Label>
                  <Input id="s-loyer" type="number" min="0" value={form.loyerEstime}
                    onChange={(e) => set("loyerEstime", e.target.value)} />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Le crédit */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Le crédit
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="s-taux">Taux d&apos;intérêt (%/an)</Label>
                  <Input id="s-taux" type="number" step="0.01" min="0" value={form.tauxInteret}
                    onChange={(e) => set("tauxInteret", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="s-duree">Durée (années)</Label>
                  <Input id="s-duree" type="number" min="1" max="30" value={form.duree}
                    onChange={(e) => set("duree", e.target.value)} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-assurance">Taux assurance (%/an)</Label>
                <Input id="s-assurance" type="number" step="0.01" min="0" value={form.tauxAssurance}
                  onChange={(e) => set("tauxAssurance", e.target.value)} />
                <p className="text-xs text-muted-foreground">Taux standard : 0.25% – 0.50%</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ── RESULTS ── */}
        <div className="col-span-3 space-y-4">

          {/* Verdict */}
          <Card className={`border-2 ${r.canAfford ? "border-emerald-500/40" : "border-red-500/40"}`}>
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm text-muted-foreground">Mensualité totale</p>
                  <p className="text-3xl font-bold mt-0.5">{cur(r.mensualiteTotale)}<span className="text-base font-normal text-muted-foreground">/mois</span></p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Capital+intérêts {cur(r.mensualiteCapInt)} + Assurance {cur(r.assuranceMens)}
                  </p>
                </div>
                <Badge variant={r.canAfford ? "success" : "destructive"} className="text-sm px-3 py-1">
                  {r.canAfford ? "Finançable" : "Taux dépassé"}
                </Badge>
              </div>

              {/* Endettement bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Taux d&apos;endettement</span>
                  <span className={r.tauxEndettement > 35 ? "text-red-500 font-semibold" : "font-semibold"}>
                    {pct(r.tauxEndettement)} <span className="text-muted-foreground font-normal">(limite 35%)</span>
                  </span>
                </div>
                <div className="h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${r.tauxEndettement <= 35 ? "bg-emerald-500" : "bg-red-500"}`}
                    style={{ width: `${Math.min(r.tauxEndettement, 100)}%` }}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* KPIs */}
          <div className="grid grid-cols-2 gap-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Montant emprunté</p>
                <p className="text-lg font-bold mt-1">{cur(r.montantEmprunt)}</p>
                <p className="text-xs text-muted-foreground mt-0.5">Frais de notaire : {cur(r.frais)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Coût total du projet</p>
                <p className="text-lg font-bold mt-1">{cur(r.coutTotal)}</p>
                <p className="text-xs text-muted-foreground mt-0.5">dont intérêts : {cur(r.totalInterets)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Capacité max d&apos;emprunt</p>
                <p className="text-lg font-bold mt-1">{cur(r.maxEmprunt)}</p>
                <p className="text-xs text-muted-foreground mt-0.5">Mensualité max : {cur(r.maxMensualite)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Total remboursé (crédit)</p>
                <p className="text-lg font-bold mt-1">{cur(r.totalRembourse + r.totalAssurance)}</p>
                <p className="text-xs text-muted-foreground mt-0.5">dont assurance : {cur(r.totalAssurance)}</p>
              </CardContent>
            </Card>
          </div>

          {/* Locatif */}
          {form.typeAchat === "locatif" && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Rendement locatif</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="text-2xl font-bold text-emerald-600">{pct(r.rendementBrut)}</p>
                    <p className="text-xs text-muted-foreground">Rendement brut</p>
                  </div>
                  <div>
                    <p className={`text-2xl font-bold ${r.cashflow >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                      {cur(r.cashflow)}
                    </p>
                    <p className="text-xs text-muted-foreground">Cash-flow / mois</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{cur(parseFloat(form.loyerEstime || "0") * 12)}</p>
                    <p className="text-xs text-muted-foreground">Revenus locatifs / an</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Amortization table */}
          {r.montantEmprunt > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Tableau d&apos;amortissement (3 premières années)</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="text-left py-2 px-2">Mois</th>
                        <th className="text-right py-2 px-2">Capital</th>
                        <th className="text-right py-2 px-2">Intérêts</th>
                        <th className="text-right py-2 px-2">Mensualité</th>
                        <th className="text-right py-2 px-2">Capital restant</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tableRows.map((row, i) => {
                        const showGap = hasGap && i === 36;
                        return (
                          <Fragment key={row.mois}>
                            {showGap && (
                              <tr className="text-muted-foreground">
                                <td colSpan={5} className="text-center py-2 italic text-xs">… dernière année …</td>
                              </tr>
                            )}
                            <tr className="border-b border-border/40 hover:bg-accent/30">
                              <td className="py-1.5 px-2 font-medium">{row.mois}</td>
                              <td className="py-1.5 px-2 text-right text-emerald-600">{cur(row.capital)}</td>
                              <td className="py-1.5 px-2 text-right text-red-400">{cur(row.interet)}</td>
                              <td className="py-1.5 px-2 text-right font-medium">{cur(row.capital + row.interet)}</td>
                              <td className="py-1.5 px-2 text-right text-muted-foreground">{cur(row.solde)}</td>
                            </tr>
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
