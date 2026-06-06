"use client";

import { useState, useEffect, useCallback } from "react";
import { Plus, TrendingUp, TrendingDown, RefreshCw, Pencil, Trash2, ShieldCheck, Download } from "lucide-react";
import { Sparkline } from "@/components/investments/sparkline";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatPercent } from "@/lib/utils";
import { PortfolioDialog } from "@/components/investments/portfolio-dialog";
import { HoldingDialog } from "@/components/investments/holding-dialog";
import type { MarketQuote } from "@/types";

interface Holding {
  id: string; portfolioId: string; symbol: string; name: string;
  quantity: number; averagePrice: number; currency: string; assetType: string;
}

interface AssuranceVie {
  assureur: string;
  dateOuverture: string;
  versementsTotal: number;
  valeurRachat: number;
  tauxRendement: number | null;
  typeFond: string;
  fraisGestion: number;
}

interface Portfolio {
  id: string; name: string; type: string; currency: string; color: string;
  holdings: Holding[];
  assuranceVie: AssuranceVie | null;
}

const PORTFOLIO_TYPE_COLORS: Record<string, string> = {
  PEA:           "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  CTO:           "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
  CRYPTO:        "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  EPARGNE:       "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400",
  ASSURANCE_VIE: "bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-400",
  OTHER:         "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400",
};

function getAncienneteAV(dateOuverture: string): { years: number; months: number; avantageActif: boolean } {
  const now = new Date();
  const open = new Date(dateOuverture);
  const diffMs = now.getTime() - open.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  const years = Math.floor(diffDays / 365.25);
  const months = Math.floor((diffDays % 365.25) / 30.44);
  return { years, months, avantageActif: years >= 8 };
}

export default function InvestissementsPage() {
  const [portfolios, setPortfolios]           = useState<Portfolio[]>([]);
  const [quotes, setQuotes]                   = useState<Record<string, MarketQuote | null>>({});
  const [loading, setLoading]                 = useState(true);
  const [refreshing, setRefreshing]           = useState(false);
  const [showPortfolioDialog, setShowPortfolioDialog] = useState(false);
  const [showHoldingDialog, setShowHoldingDialog]     = useState(false);
  const [selectedPortfolioId, setSelectedPortfolioId] = useState<string | null>(null);
  const [editingHolding, setEditingHolding]           = useState<Holding | null>(null);
  const [editingPortfolio, setEditingPortfolio]       = useState<Portfolio | null>(null);
  const [confirmDeleteId, setConfirmDeleteId]         = useState<string | null>(null);
  const [displayCurrency, setDisplayCurrency]         = useState<"EUR" | "USD">("EUR");
  const [holdingSort, setHoldingSort] = useState<{ field: "symbol" | "gainLossPercent" | "currentValue" | "dayChange"; dir: "asc" | "desc" }>({ field: "currentValue", dir: "desc" });

  const eurUsdRate = (quotes["EURUSD=X"] as MarketQuote | null | undefined)?.price ?? 1.0;

  function toDisplay(price: number, holdingCurrency: string): number {
    if (holdingCurrency === displayCurrency) return price;
    if (holdingCurrency === "EUR" && displayCurrency === "USD") return price * eurUsdRate;
    if (holdingCurrency === "USD" && displayCurrency === "EUR") return price / eurUsdRate;
    return price;
  }

  const loadPortfolios = useCallback(async () => {
    try {
      const res = await fetch("/api/portfolios");
      const data = await res.json();
      setPortfolios(data);
      return data as Portfolio[];
    } catch {
      toast.error("Erreur lors du chargement des portefeuilles");
      return [];
    }
  }, []);

  const fetchQuotes = useCallback(async (data: Portfolio[]) => {
    const symbols = Array.from(new Set(data.flatMap((p) => p.holdings.map((h) => h.symbol))));
    const allSymbols = [...symbols, "EURUSD=X"];
    setRefreshing(true);
    try {
      const res = await fetch(`/api/market?symbols=${allSymbols.join(",")}`);
      setQuotes(await res.json());
    } catch {
      toast.error("Erreur lors de la récupération des cours");
    } finally { setRefreshing(false); }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const data = await loadPortfolios();
    await fetchQuotes(data);
    setLoading(false);
  }, [loadPortfolios, fetchQuotes]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const handleRefresh = async () => {
    const data = await loadPortfolios();
    await fetchQuotes(data);
  };

  const handleDeleteHolding = async (id: string) => {
    if (confirmDeleteId !== id) { setConfirmDeleteId(id); return; }
    setConfirmDeleteId(null);
    await fetch(`/api/holdings/${id}`, { method: "DELETE" });
    toast.success("Position supprimée");
    loadAll();
  };

  const getHoldingValue = (holding: Holding) => {
    const quote = quotes[holding.symbol];
    const rawPrice      = quote?.price ?? holding.averagePrice;
    const currentPrice  = toDisplay(rawPrice, holding.currency);
    const avgPriceDisp  = toDisplay(holding.averagePrice, holding.currency);
    const currentValue  = holding.quantity * currentPrice;
    const investedValue = holding.quantity * avgPriceDisp;
    const gainLoss      = currentValue - investedValue;
    const gainLossPercent = investedValue > 0 ? (gainLoss / investedValue) * 100 : 0;
    return { currentPrice, currentValue, investedValue, gainLoss, gainLossPercent };
  };

  const getPortfolioSummary = (portfolio: Portfolio) => {
    let totalValue = 0, totalInvested = 0;
    portfolio.holdings.forEach((h) => {
      const { currentValue, investedValue } = getHoldingValue(h);
      totalValue   += currentValue;
      totalInvested += investedValue;
    });
    const gainLoss = totalValue - totalInvested;
    const gainLossPercent = totalInvested > 0 ? (gainLoss / totalInvested) * 100 : 0;
    return { totalValue, totalInvested, gainLoss, gainLossPercent };
  };

  const toggleSort = (field: typeof holdingSort.field) => {
    setHoldingSort((s) => s.field === field ? { field, dir: s.dir === "asc" ? "desc" : "asc" } : { field, dir: "desc" });
  };

  const sortHoldings = (holdings: Holding[]) => {
    return [...holdings].sort((a, b) => {
      const av = getHoldingValue(a), bv = getHoldingValue(b);
      const qa = quotes[a.symbol], qb = quotes[b.symbol];
      let diff = 0;
      if (holdingSort.field === "symbol")          diff = a.symbol.localeCompare(b.symbol);
      else if (holdingSort.field === "gainLossPercent") diff = av.gainLossPercent - bv.gainLossPercent;
      else if (holdingSort.field === "currentValue")    diff = av.currentValue - bv.currentValue;
      else if (holdingSort.field === "dayChange")       diff = (qa?.changePercent ?? 0) - (qb?.changePercent ?? 0);
      return holdingSort.dir === "asc" ? diff : -diff;
    });
  };

  const handleExportCSV = () => {
    const rows = [
      ["Portefeuille", "Type", "Symbole", "Nom", "Quantité", "PRU", "Prix actuel", "Valeur", "+/- Value", "+/- Value %", "Var. jour %"],
      ...portfolios.flatMap((p) =>
        p.holdings.map((h) => {
          const { currentPrice, currentValue, gainLoss, gainLossPercent } = getHoldingValue(h);
          const quote = quotes[h.symbol];
          return [
            p.name, p.type, h.symbol, h.name,
            h.quantity, toDisplay(h.averagePrice, h.currency).toFixed(4),
            currentPrice.toFixed(4), currentValue.toFixed(2),
            gainLoss.toFixed(2), gainLossPercent.toFixed(2),
            quote?.changePercent != null ? quote.changePercent.toFixed(2) : "",
          ];
        })
      ),
    ];
    const csv = rows.map((r) => r.join(";")).join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `portefeuilles-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const SortIcon = ({ field }: { field: typeof holdingSort.field }) => {
    if (holdingSort.field !== field) return <span className="text-muted-foreground/40 ml-0.5">↕</span>;
    return <span className="text-primary ml-0.5">{holdingSort.dir === "asc" ? "↑" : "↓"}</span>;
  };

  const globalSummary = portfolios.reduce(
    (acc, p) => { const s = getPortfolioSummary(p); acc.totalValue += s.totalValue; acc.totalInvested += s.totalInvested; return acc; },
    { totalValue: 0, totalInvested: 0 }
  );
  const globalGainLoss = globalSummary.totalValue - globalSummary.totalInvested;
  const globalGainLossPercent = globalSummary.totalInvested > 0 ? (globalGainLoss / globalSummary.totalInvested) * 100 : 0;

  const globalDayPnL = portfolios.reduce((acc, portfolio) => {
    portfolio.holdings.forEach((h) => {
      const quote = quotes[h.symbol];
      if (quote?.changePercent != null) {
        const price = toDisplay(quote.price, h.currency);
        acc += (quote.changePercent / 100) * h.quantity * price;
      }
    });
    return acc;
  }, 0);
  const hasLiveQuotes = portfolios.some((p) => p.holdings.some((h) => quotes[h.symbol]?.changePercent != null));
  const fmt = (v: number) => formatCurrency(v, displayCurrency);

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-7 w-48 rounded-lg bg-muted animate-pulse" />
            <div className="h-4 w-64 rounded bg-muted animate-pulse" />
          </div>
          <div className="flex gap-2">
            <div className="h-9 w-20 rounded-lg bg-muted animate-pulse" />
            <div className="h-9 w-9 rounded-lg bg-muted animate-pulse" />
            <div className="h-9 w-40 rounded-lg bg-muted animate-pulse" />
          </div>
        </div>
        {/* KPI cards */}
        <div className="grid grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-xl border border-border p-6 space-y-3">
              <div className="h-3 w-24 rounded bg-muted animate-pulse" />
              <div className="h-7 w-32 rounded bg-muted animate-pulse" />
              <div className="h-3 w-20 rounded bg-muted animate-pulse" />
            </div>
          ))}
        </div>
        {/* Portfolio card skeleton */}
        <div className="rounded-xl border border-border overflow-hidden">
          {/* Tabs */}
          <div className="p-3 border-b border-border flex gap-2">
            {[1, 2, 3].map((i) => <div key={i} className="h-8 w-28 rounded-lg bg-muted animate-pulse" />)}
          </div>
          {/* Portfolio summary card */}
          <div className="p-5 border-b border-border">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <div className="h-5 w-40 rounded bg-muted animate-pulse" />
                <div className="h-3 w-32 rounded bg-muted animate-pulse" />
              </div>
              <div className="flex items-center gap-6">
                <div className="space-y-1.5 text-right">
                  <div className="h-3 w-16 rounded bg-muted animate-pulse" />
                  <div className="h-5 w-24 rounded bg-muted animate-pulse" />
                </div>
                <div className="space-y-1.5 text-right">
                  <div className="h-3 w-16 rounded bg-muted animate-pulse" />
                  <div className="h-5 w-20 rounded bg-muted animate-pulse" />
                </div>
                <div className="h-8 w-20 rounded-lg bg-muted animate-pulse" />
              </div>
            </div>
          </div>
          {/* Holdings table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  {["Actif", "Qté", "Prix achat", "Prix actuel", "Valeur", "+/- value", "30j"].map((col) => (
                    <th key={col} className="px-4 py-3 text-left">
                      <div className="h-3 w-16 rounded bg-muted animate-pulse" />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[1, 2, 3, 4, 5].map((i) => (
                  <tr key={i} className="px-4">
                    <td className="px-4 py-3">
                      <div className="space-y-1.5">
                        <div className="h-3 w-24 rounded bg-muted animate-pulse" />
                        <div className="h-2.5 w-32 rounded bg-muted animate-pulse" />
                      </div>
                    </td>
                    <td className="px-4 py-3"><div className="h-3 w-12 rounded bg-muted animate-pulse" /></td>
                    <td className="px-4 py-3"><div className="h-3 w-16 rounded bg-muted animate-pulse" /></td>
                    <td className="px-4 py-3"><div className="h-3 w-16 rounded bg-muted animate-pulse" /></td>
                    <td className="px-4 py-3"><div className="h-3 w-20 rounded bg-muted animate-pulse" /></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-3 w-14 rounded bg-muted animate-pulse" />
                        <div className="h-5 w-12 rounded-full bg-muted animate-pulse" />
                      </div>
                    </td>
                    <td className="px-4 py-3"><div className="h-8 w-16 rounded bg-muted animate-pulse" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  const editPortfolioType = editingHolding
    ? portfolios.find((p) => p.holdings.some((h) => h.id === editingHolding.id))?.type ?? "CTO"
    : selectedPortfolioId ? portfolios.find((p) => p.id === selectedPortfolioId)?.type ?? "CTO" : "CTO";

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Investissements</h1>
          <p className="text-muted-foreground text-sm mt-1">Suivi de vos portefeuilles en temps réel</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setDisplayCurrency((prev) => prev === "EUR" ? "USD" : "EUR")}
            className="px-3 py-1.5 rounded-lg border border-input text-sm font-semibold hover:bg-accent transition-colors">
            {displayCurrency === "EUR" ? "€ EUR" : "$ USD"}
          </button>
          <Button variant="outline" size="icon" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </Button>
          {portfolios.some((p) => p.holdings.length > 0) && (
            <Button variant="outline" size="icon" onClick={handleExportCSV} title="Exporter CSV">
              <Download className="h-4 w-4" />
            </Button>
          )}
          <Button onClick={() => setShowPortfolioDialog(true)}>
            <Plus className="h-4 w-4" />Nouveau portefeuille
          </Button>
        </div>
      </div>

      {/* Global summary */}
      <div className="grid grid-cols-4 gap-4">
        <Card><CardContent className="p-6">
          <p className="text-sm text-muted-foreground">Valeur totale</p>
          <p className="text-2xl font-bold mt-1">{fmt(globalSummary.totalValue)}</p>
        </CardContent></Card>
        <Card><CardContent className="p-6">
          <p className="text-sm text-muted-foreground">Investi</p>
          <p className="text-2xl font-bold mt-1">{fmt(globalSummary.totalInvested)}</p>
        </CardContent></Card>
        <Card><CardContent className="p-6">
          <p className="text-sm text-muted-foreground">Plus-value totale</p>
          <div className="flex items-center gap-2 mt-1">
            <p className={`text-2xl font-bold ${globalGainLoss >= 0 ? "text-emerald-600" : "text-red-500"}`}>{fmt(globalGainLoss)}</p>
            <Badge variant={globalGainLoss >= 0 ? "success" : "destructive"} className="text-xs">{formatPercent(globalGainLossPercent)}</Badge>
          </div>
        </CardContent></Card>
        <Card><CardContent className="p-6">
          <p className="text-sm text-muted-foreground">Variation du jour</p>
          {hasLiveQuotes ? (
            <div className="flex items-center gap-2 mt-1">
              <p className={`text-2xl font-bold ${globalDayPnL >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                {globalDayPnL >= 0 ? "+" : ""}{fmt(globalDayPnL)}
              </p>
              <div className="flex flex-col items-start">
                {globalDayPnL >= 0
                  ? <TrendingUp className="h-4 w-4 text-emerald-600" />
                  : <TrendingDown className="h-4 w-4 text-red-500" />}
                {globalSummary.totalValue > 0 && (
                  <span className={`text-xs font-medium ${globalDayPnL >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                    {globalDayPnL >= 0 ? "+" : ""}{formatPercent((globalDayPnL / globalSummary.totalValue) * 100)}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <p className="text-2xl font-bold text-muted-foreground mt-1">—</p>
          )}
        </CardContent></Card>
      </div>

      {portfolios.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">Aucun portefeuille. Créez votre premier portefeuille.</CardContent></Card>
      ) : (
        <Tabs defaultValue={portfolios[0]?.id}>
          <TabsList className="h-auto flex-wrap gap-1">
            {portfolios.map((p) => (
              <TabsTrigger key={p.id} value={p.id} className="gap-2">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                {p.name}
                <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${PORTFOLIO_TYPE_COLORS[p.type]}`}>{p.type}</span>
                {p.holdings.length > 0 && (
                  <span className="text-xs text-muted-foreground">({p.holdings.length})</span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>

          {portfolios.map((portfolio) => {
            const summary  = getPortfolioSummary(portfolio);
            const isAV     = portfolio.type === "ASSURANCE_VIE";
            const av       = portfolio.assuranceVie;
            const anciennete = av ? getAncienneteAV(av.dateOuverture) : null;
            const plusValue = av ? av.valeurRachat - av.versementsTotal : 0;
            const fraisEstimes = av ? (av.valeurRachat * av.fraisGestion) / 100 : 0;
            return (
              <TabsContent key={portfolio.id} value={portfolio.id} className="mt-4">
                {/* Carte résumé portefeuille */}
                <Card className="mb-4"><CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-lg">{portfolio.name}</p>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${PORTFOLIO_TYPE_COLORS[portfolio.type] ?? PORTFOLIO_TYPE_COLORS.OTHER}`}>{portfolio.type}</span>
                          {isAV && anciennete?.avantageActif && (
                            <span className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400 font-medium">
                              <ShieldCheck className="h-3 w-3" />Avantage fiscal actif
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground mt-0.5">
                          {isAV && av
                            ? `${av.assureur} · ${anciennete?.years}a ${anciennete?.months}m d'ancienneté`
                            : `${portfolio.holdings.length} position${portfolio.holdings.length !== 1 ? "s" : ""}`
                          }
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-6">
                      {isAV && av ? (
                        <>
                          <div className="text-right">
                            <p className="text-sm text-muted-foreground">Valeur de rachat</p>
                            <p className="font-bold">{fmt(av.valeurRachat)}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm text-muted-foreground">Plus-value</p>
                            <p className={`font-bold ${plusValue >= 0 ? "text-emerald-600" : "text-red-500"}`}>{fmt(plusValue)}</p>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-right">
                            <p className="text-sm text-muted-foreground">Valeur</p>
                            <p className="font-bold">{fmt(summary.totalValue)}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm text-muted-foreground">+/- value</p>
                            <div className="flex items-center gap-1 justify-end">
                              <p className={`font-bold ${summary.gainLoss >= 0 ? "text-emerald-600" : "text-red-500"}`}>{fmt(summary.gainLoss)}</p>
                              <Badge variant={summary.gainLoss >= 0 ? "success" : "destructive"}>{formatPercent(summary.gainLossPercent)}</Badge>
                            </div>
                          </div>
                        </>
                      )}
                      <Button size="sm" variant="outline" onClick={() => { setEditingPortfolio(portfolio); setShowPortfolioDialog(true); }}>
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button size="sm" onClick={() => { setSelectedPortfolioId(portfolio.id); setEditingHolding(null); setShowHoldingDialog(true); }}>
                        <Plus className="h-3 w-3" />Ajouter
                      </Button>
                    </div>
                  </div>
                </CardContent></Card>

                {/* Panneau détails Assurance Vie */}
                {isAV && av && (
                  <div className="grid grid-cols-4 gap-3 mb-4">
                    <Card><CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">Versements cumulés</p>
                      <p className="font-semibold mt-1">{fmt(av.versementsTotal)}</p>
                    </CardContent></Card>
                    <Card><CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">Type de fonds</p>
                      <p className="font-semibold mt-1 capitalize">{av.typeFond === "euros" ? "Fonds euros" : av.typeFond === "UC" ? "Unités de compte" : "Mixte"}</p>
                      {av.tauxRendement && <p className="text-xs text-teal-600 dark:text-teal-400">{av.tauxRendement}% / an</p>}
                    </CardContent></Card>
                    <Card><CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">Frais de gestion</p>
                      <p className="font-semibold mt-1">{av.fraisGestion}% / an</p>
                      <p className="text-xs text-muted-foreground">≈ {fmt(fraisEstimes)} / an</p>
                    </CardContent></Card>
                    <Card><CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">Abattement fiscal</p>
                      {anciennete?.avantageActif ? (
                        <>
                          <p className="font-semibold mt-1 text-teal-600 dark:text-teal-400">4 600€ / an</p>
                          <p className="text-xs text-muted-foreground">Actif depuis {anciennete.years} ans</p>
                        </>
                      ) : (
                        <>
                          <p className="font-semibold mt-1 text-muted-foreground">Non actif</p>
                          <p className="text-xs text-muted-foreground">{anciennete ? `Dans ${8 - anciennete.years} ans` : "—"}</p>
                        </>
                      )}
                    </CardContent></Card>
                  </div>
                )}

                {/* Tableau des positions */}
                {portfolio.holdings.length === 0 ? (
                  <Card><CardContent className="py-10 text-center space-y-3">
                    <p className="text-sm text-muted-foreground">
                      {isAV ? "Aucune unité de compte configurée." : "Aucune position dans ce portefeuille."}
                    </p>
                    <Button size="sm" variant="outline" onClick={() => { setSelectedPortfolioId(portfolio.id); setEditingHolding(null); setShowHoldingDialog(true); }}>
                      <Plus className="h-3.5 w-3.5" />{isAV ? "Ajouter un fonds" : "Ajouter une position"}
                    </Button>
                  </CardContent></Card>
                ) : (
                  <Card>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border">
                            <th className="px-4 py-3 font-medium text-muted-foreground text-left cursor-pointer select-none hover:text-foreground transition-colors" onClick={() => toggleSort("symbol")}>
                              {isAV ? "Actif" : "Actif"}<SortIcon field="symbol" />
                            </th>
                            <th className="px-4 py-3 font-medium text-muted-foreground text-right">Quantité</th>
                            <th className="px-4 py-3 font-medium text-muted-foreground text-right">PRU</th>
                            <th className="px-4 py-3 font-medium text-muted-foreground text-right">{isAV ? "Valeur rachat" : "Cours actuel"}</th>
                            <th className="px-4 py-3 font-medium text-muted-foreground text-right cursor-pointer select-none hover:text-foreground transition-colors" onClick={() => toggleSort("dayChange")}>
                              Var. jour<SortIcon field="dayChange" />
                            </th>
                            <th className="px-4 py-3 font-medium text-muted-foreground text-right cursor-pointer select-none hover:text-foreground transition-colors" onClick={() => toggleSort("currentValue")}>
                              Valeur<SortIcon field="currentValue" />
                            </th>
                            <th className="px-4 py-3 font-medium text-muted-foreground text-right cursor-pointer select-none hover:text-foreground transition-colors" onClick={() => toggleSort("gainLossPercent")}>
                              +/- Value<SortIcon field="gainLossPercent" />
                            </th>
                            <th className="px-4 py-3 font-medium text-muted-foreground text-right">30j</th>
                            <th className="px-4 py-3"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {sortHoldings(portfolio.holdings).map((holding) => {
                            const { currentPrice, currentValue, gainLoss, gainLossPercent } = getHoldingValue(holding);
                            const quote        = quotes[holding.symbol];
                            const dayChange    = quote?.changePercent;
                            const avgPriceDisp = toDisplay(holding.averagePrice, holding.currency);
                            return (
                              <tr key={holding.id} className="border-b border-border/50 hover:bg-accent/50 transition-colors group">
                                <td className="px-4 py-3">
                                  <p className="font-semibold">{holding.symbol}</p>
                                  <p className="text-xs text-muted-foreground">{holding.name}</p>
                                </td>
                                <td className="px-4 py-3 text-right">{holding.quantity}</td>
                                <td className="px-4 py-3 text-right">{fmt(avgPriceDisp)}</td>
                                <td className="px-4 py-3 text-right font-medium">{fmt(currentPrice)}</td>
                                <td className="px-4 py-3 text-right">
                                  {!isAV && dayChange !== undefined ? (
                                    <span className={`flex items-center justify-end gap-1 ${dayChange >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                                      {dayChange >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                                      {formatPercent(dayChange)}
                                    </span>
                                  ) : <span className="text-muted-foreground">—</span>}
                                </td>
                                <td className="px-4 py-3 text-right font-medium">
                                  {fmt(currentValue)}
                                  {summary.totalValue > 0 && (
                                    <p className="text-xs text-muted-foreground">
                                      {((currentValue / summary.totalValue) * 100).toFixed(1)}%
                                    </p>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <p className={`font-semibold ${gainLoss >= 0 ? "text-emerald-600" : "text-red-500"}`}>{fmt(gainLoss)}</p>
                                  <p className={`text-xs ${gainLoss >= 0 ? "text-emerald-600" : "text-red-500"}`}>{formatPercent(gainLossPercent)}</p>
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {!isAV ? <Sparkline symbol={holding.symbol} currency={displayCurrency} /> : <span className="text-muted-foreground text-xs">—</span>}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <div className="opacity-0 group-hover:opacity-100 flex items-center justify-end gap-1 transition-all">
                                    <button onClick={() => { setEditingHolding(holding); setSelectedPortfolioId(portfolio.id); setShowHoldingDialog(true); setConfirmDeleteId(null); }}
                                      className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent transition-colors" title="Modifier">
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    {confirmDeleteId === holding.id ? (
                                      <button onClick={() => handleDeleteHolding(holding.id)}
                                        className="px-2 py-0.5 rounded text-xs font-medium bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors">
                                        Confirmer
                                      </button>
                                    ) : (
                                      <button onClick={() => handleDeleteHolding(holding.id)}
                                        className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-accent transition-colors" title="Supprimer">
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                )}
              </TabsContent>
            );
          })}
        </Tabs>
      )}

      <PortfolioDialog
        open={showPortfolioDialog}
        onOpenChange={(open) => { setShowPortfolioDialog(open); if (!open) setEditingPortfolio(null); }}
        initialData={editingPortfolio ?? undefined}
        onSuccess={() => { loadAll(); setShowPortfolioDialog(false); setEditingPortfolio(null); }}
      />

      {(selectedPortfolioId || editingHolding) && (
        <HoldingDialog
          open={showHoldingDialog}
          onOpenChange={(open) => { setShowHoldingDialog(open); if (!open) { setSelectedPortfolioId(null); setEditingHolding(null); } }}
          portfolioId={selectedPortfolioId ?? portfolios.find((p) => p.holdings.some((h) => h.id === editingHolding?.id))?.id ?? ""}
          portfolioType={editPortfolioType}
          initialData={editingHolding ?? undefined}
          onSuccess={() => { loadAll(); setShowHoldingDialog(false); setSelectedPortfolioId(null); setEditingHolding(null); }}
        />
      )}
    </div>
  );
}
