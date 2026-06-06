"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, RadialBarChart, RadialBar,
} from "recharts";
import { AlertTriangle, CheckCircle2, Info, TrendingUp, TrendingDown, Globe, Target, Settings2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatCurrency, formatPercent } from "@/lib/utils";
import { MACRO_SIGNALS } from "@/lib/market-context";
import type { MacroSignal } from "@/lib/market-context";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Holding {
  symbol: string; name: string; quantity: number; averagePrice: number;
  currency: string; assetType: string;
}
interface Portfolio {
  id: string; name: string; type: string;
  holdings: Holding[];
  assuranceVie: { versementsTotal: number; valeurRachat: number } | null;
}
interface Account { balance: number }
interface MarketQuote { price: number; changePercent: number; currency: string }

// ─── Helpers géographiques ────────────────────────────────────────────────────

function getGeo(symbol: string): string {
  if (symbol.endsWith("-EUR") || symbol.endsWith("-USD")) return "Crypto";
  if (symbol.endsWith(".PA") || symbol.endsWith(".NX")) return "France";
  if (symbol.endsWith(".L"))  return "UK";
  if (symbol.endsWith(".DE") || symbol.endsWith(".F")) return "Allemagne";
  if (symbol.endsWith(".MC") || symbol.endsWith(".MI")) return "Europe";
  if (!symbol.includes("."))  return "USA";
  return "Autre";
}

function isWorldETF(symbol: string, name: string): boolean {
  const s = symbol.toUpperCase();
  const n = name.toUpperCase();
  return ["CW8", "IWDA", "MSCI WORLD", "ACWI", "WORLD", "PAEEM", "ESE"].some(
    (k) => s.includes(k) || n.includes(k)
  );
}

// ─── Score de diversification ─────────────────────────────────────────────────

interface ScoreDetail { label: string; points: number; max: number; ok: boolean }

function computeDiversificationScore(
  holdings: Holding[],
  classDist: Record<string, number>,
  geoDist: Record<string, number>
): { score: number; details: ScoreDetail[] } {
  const details: ScoreDetail[] = [];

  // Nombre de lignes
  const lines = holdings.length;
  const linesPts = lines >= 10 ? 25 : lines >= 5 ? 15 : lines >= 2 ? 8 : 3;
  details.push({ label: `${lines} position${lines > 1 ? "s" : ""} distinctes`, points: linesPts, max: 25, ok: lines >= 5 });

  // Mix classes d'actifs
  const classCount = Object.keys(classDist).length;
  const classPts = classCount >= 4 ? 25 : classCount >= 3 ? 18 : classCount >= 2 ? 10 : 3;
  details.push({ label: `${classCount} classe${classCount > 1 ? "s" : ""} d'actifs`, points: classPts, max: 25, ok: classCount >= 3 });

  // Mix géographique (pas de concentration > 70%)
  const geoValues = Object.values(geoDist);
  const maxGeoShare = geoValues.length > 0 ? Math.max(...geoValues) : 0;
  const geoPts = maxGeoShare < 0.5 ? 25 : maxGeoShare < 0.7 ? 15 : 5;
  details.push({ label: `Concentration max ${Math.round(maxGeoShare * 100)}%`, points: geoPts, max: 25, ok: maxGeoShare < 0.7 });

  // ETF world
  const hasWorld = holdings.some((h) => isWorldETF(h.symbol, h.name));
  const worldPts = hasWorld ? 25 : 0;
  details.push({ label: hasWorld ? "ETF diversifié détecté" : "Aucun ETF mondial", points: worldPts, max: 25, ok: hasWorld });

  const score = details.reduce((s, d) => s + d.points, 0);
  return { score, details };
}

// ─── Couleurs ─────────────────────────────────────────────────────────────────

const CLASS_COLORS: Record<string, string> = {
  "Liquidités":    "#60a5fa",
  "Actions & ETF": "#10b981",
  "Crypto":        "#f59e0b",
  "Assurance Vie": "#14b8a6",
  "Obligations":   "#8b5cf6",
};
const GEO_COLORS: Record<string, string> = {
  "USA":       "#6366f1",
  "France":    "#3b82f6",
  "UK":        "#0ea5e9",
  "Allemagne": "#06b6d4",
  "Europe":    "#10b981",
  "Crypto":    "#f59e0b",
  "Autre":     "#94a3b8",
};

const SCORE_COLOR = (s: number) => s >= 70 ? "#10b981" : s >= 40 ? "#f59e0b" : "#ef4444";
const SCORE_LABEL = (s: number) => s >= 70 ? "Bien diversifié" : s >= 40 ? "Diversification modérée" : "Concentration élevée";

// ─── Recommandations ──────────────────────────────────────────────────────────

interface Recommendation {
  id: string; type: "warning" | "info" | "success";
  title: string; description: string; href?: string;
}

function computeRecommendations(
  portfolios: Portfolio[],
  accounts: Account[],
  classDist: Record<string, number>,
  monthlyExpenses: number
): Recommendation[] {
  const recs: Recommendation[] = [];
  const totalPatrimoine = Object.values(classDist).reduce((s, v) => s + v, 0);
  const cryptoShare = (classDist["Crypto"] ?? 0) / (totalPatrimoine || 1);
  const cashTotal = accounts.reduce((s, a) => s + a.balance, 0);

  if (cryptoShare > 0.2)
    recs.push({ id: "crypto-high", type: "warning", title: "Exposition crypto élevée",
      description: `Votre exposition crypto représente ${Math.round(cryptoShare * 100)}% du patrimoine. Envisagez un rééquilibrage vers des actifs moins volatils.`,
      href: "/investissements" });

  const allHoldings = portfolios.flatMap((p) => p.holdings);
  const hasWorld = allHoldings.some((h) => isWorldETF(h.symbol, h.name));
  if (!hasWorld)
    recs.push({ id: "no-etf", type: "info", title: "Aucun ETF mondial détecté",
      description: "Un ETF comme CW8.PA (Lyxor MSCI World) offre une diversification instantanée sur 1 500+ entreprises mondiales.",
      href: "/investissements" });

  const hasAV = portfolios.some((p) => p.type === "ASSURANCE_VIE");
  if (!hasAV)
    recs.push({ id: "no-av", type: "info", title: "Pas d'assurance vie",
      description: "L'assurance vie est une enveloppe fiscale avantageuse : les plus-values sont exonérées d'impôt jusqu'à 4 600€/an après 8 ans.",
      href: "/investissements" });

  if (monthlyExpenses > 0 && cashTotal < monthlyExpenses * 3)
    recs.push({ id: "low-cash", type: "warning", title: "Épargne de précaution insuffisante",
      description: `Votre solde bancaire (${formatCurrency(cashTotal)}) couvre moins de 3 mois de dépenses. Cible recommandée : ${formatCurrency(monthlyExpenses * 3)}.`,
      href: "/finances" });

  const hasPEA = portfolios.some((p) => p.type === "PEA");
  const hasCTOStocks = portfolios.some(
    (p) => p.type === "CTO" && p.holdings.some((h) => h.assetType === "stock" && getGeo(h.symbol) !== "USA")
  );
  if (!hasPEA && hasCTOStocks)
    recs.push({ id: "no-pea", type: "info", title: "Actions européennes en CTO",
      description: "Vous détenez des actions éligibles PEA en CTO. Le PEA est plus avantageux fiscalement pour les actions européennes (exonération après 5 ans).",
      href: "/investissements" });

  if (recs.length === 0)
    recs.push({ id: "all-good", type: "success", title: "Bonne santé patrimoniale",
      description: "Votre portefeuille est bien structuré. Continuez à épargner régulièrement et rééquilibrez annuellement." });

  return recs;
}

// ─── Composant principal ──────────────────────────────────────────────────────

const DEFAULT_TARGET: Record<string, number> = {
  "Liquidités":    15,
  "Actions & ETF": 60,
  "Crypto":        5,
  "Assurance Vie": 15,
  "Obligations":   5,
};

const LS_KEY = "fintrack-target-alloc";

export default function AnalysePage() {
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [accounts,   setAccounts]   = useState<Account[]>([]);
  const [quotes,     setQuotes]     = useState<Record<string, MarketQuote | null>>({});
  const [monthlyExpenses, setMonthlyExpenses] = useState(0);
  const [loading, setLoading] = useState(true);
  const [targetAlloc, setTargetAlloc] = useState<Record<string, number>>(DEFAULT_TARGET);
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetDraft, setTargetDraft] = useState<Record<string, number>>(DEFAULT_TARGET);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const now = new Date();
      const [pRes, aRes, txRes] = await Promise.all([
        fetch("/api/portfolios"),
        fetch("/api/accounts"),
        fetch(`/api/transactions?month=${now.getMonth() + 1}&year=${now.getFullYear()}&limit=500`),
      ]);
      const [pData, aData, txData] = await Promise.all([pRes.json(), aRes.json(), txRes.json()]);
      setPortfolios(pData);
      setAccounts(aData);
      const expenses = (txData as { type: string; amount: number }[])
        .filter((t) => t.type === "expense")
        .reduce((s, t) => s + t.amount, 0);
      setMonthlyExpenses(expenses);

      const symbols = Array.from(new Set(pData.flatMap((p: Portfolio) => p.holdings.map((h: Holding) => h.symbol))));
      if (symbols.length > 0) {
        const qRes = await fetch(`/api/market?symbols=${[...symbols, "EURUSD=X"].join(",")}`);
        setQuotes(await qRes.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, number>;
        setTargetAlloc(parsed);
        setTargetDraft(parsed);
      }
    } catch { /* ignore */ }
  }, []);

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <div className="space-y-2">
          <div className="h-7 w-28 rounded-lg bg-muted animate-pulse" />
          <div className="h-4 w-72 rounded bg-muted animate-pulse" />
        </div>
        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-xl border border-border p-6 space-y-4 flex flex-col items-center">
            <div className="h-3 w-40 rounded bg-muted animate-pulse" />
            <div className="h-36 w-36 rounded-full bg-muted animate-pulse" />
            <div className="h-5 w-28 rounded-full bg-muted animate-pulse" />
          </div>
          <div className="col-span-2 rounded-xl border border-border p-6 space-y-4">
            <div className="h-3 w-40 rounded bg-muted animate-pulse" />
            <div className="h-48 rounded-lg bg-muted animate-pulse" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="rounded-xl border border-border p-6 space-y-3">
              <div className="h-3 w-36 rounded bg-muted animate-pulse" />
              {[1, 2, 3].map((j) => (
                <div key={j} className="flex justify-between">
                  <div className="h-3 w-24 rounded bg-muted animate-pulse" />
                  <div className="h-3 w-16 rounded bg-muted animate-pulse" />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-border p-6 space-y-3">
          <div className="h-3 w-48 rounded bg-muted animate-pulse" />
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-muted/30">
              <div className="h-5 w-5 rounded-full bg-muted animate-pulse mt-0.5" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-48 rounded bg-muted animate-pulse" />
                <div className="h-2.5 w-full rounded bg-muted animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Calculs ──
  const eurUsd = (quotes["EURUSD=X"] as MarketQuote | null | undefined)?.price ?? 1.08;

  function toEur(price: number, currency: string): number {
    return currency === "USD" ? price / eurUsd : price;
  }

  const cashTotal = accounts.reduce((s, a) => s + a.balance, 0);
  const allHoldings = portfolios.flatMap((p) => p.holdings);

  // Valeur par classe
  const classDist: Record<string, number> = { "Liquidités": cashTotal };
  portfolios.forEach((p) => {
    if (p.type === "ASSURANCE_VIE" && p.assuranceVie) {
      classDist["Assurance Vie"] = (classDist["Assurance Vie"] ?? 0) + p.assuranceVie.valeurRachat;
      return;
    }
    p.holdings.forEach((h) => {
      const q = quotes[h.symbol] as MarketQuote | null | undefined;
      const price = toEur(q?.price ?? h.averagePrice, q?.currency ?? h.currency);
      const val = h.quantity * price;
      const cls = h.assetType === "crypto" ? "Crypto"
        : (h.assetType === "stock" || h.assetType === "etf") ? "Actions & ETF"
        : h.assetType === "bond" ? "Obligations"
        : "Autres";
      classDist[cls] = (classDist[cls] ?? 0) + val;
    });
  });
  const classData = Object.entries(classDist).filter(([, v]) => v > 0).map(([name, value]) => ({ name, value }));
  const totalPatrimoine = classData.reduce((s, d) => s + d.value, 0);

  // Répartition géo (holdings hors AV et crypto)
  const geoDist: Record<string, number> = {};
  allHoldings.forEach((h) => {
    const q = quotes[h.symbol] as MarketQuote | null | undefined;
    const price = toEur(q?.price ?? h.averagePrice, q?.currency ?? h.currency);
    const val = h.quantity * price;
    const geo = getGeo(h.symbol);
    geoDist[geo] = (geoDist[geo] ?? 0) + val;
  });
  const geoTotal = Object.values(geoDist).reduce((s, v) => s + v, 0);
  const geoData = Object.entries(geoDist).filter(([, v]) => v > 0).map(([name, value]) => ({ name, value }));
  const maxGeoShare = geoTotal > 0 ? Math.max(...Object.values(geoDist)) / geoTotal : 0;

  // Score
  const geoNorm: Record<string, number> = {};
  Object.entries(geoDist).forEach(([k, v]) => { geoNorm[k] = v / (geoTotal || 1); });
  const { score, details: scoreDetails } = computeDiversificationScore(allHoldings, classDist, geoNorm);

  // Positions perf
  const positionsPerf = allHoldings
    .map((h) => {
      const q = quotes[h.symbol] as MarketQuote | null | undefined;
      const currentPrice = toEur(q?.price ?? h.averagePrice, q?.currency ?? h.currency);
      const avgPrice = toEur(h.averagePrice, h.currency);
      const pnlPct = avgPrice > 0 ? ((currentPrice - avgPrice) / avgPrice) * 100 : 0;
      return { ...h, currentPrice, pnlPct, pnlAbs: h.quantity * (currentPrice - avgPrice) };
    })
    .sort((a, b) => b.pnlPct - a.pnlPct);
  const inProfit = positionsPerf.filter((h) => h.pnlPct >= 0).length;
  const positives = positionsPerf.filter((h) => h.pnlPct > 0).slice(0, 3);
  const negatives = [...positionsPerf].sort((a, b) => a.pnlPct - b.pnlPct).filter((h) => h.pnlPct < 0).slice(0, 3);
  const top3  = positives.length > 0 ? positives : positionsPerf.slice(0, Math.min(3, positionsPerf.length));
  const flop3 = negatives.length > 0 ? negatives : [];

  // Recommandations
  const recs = computeRecommendations(portfolios, accounts, classDist, monthlyExpenses);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Analyse</h1>
        <p className="text-muted-foreground text-sm mt-1">Diversification, signaux de marché et recommandations personnalisées</p>
      </div>

      {/* ── Score de diversification ── */}
      <div className="grid grid-cols-3 gap-4">
        <Card className="col-span-1">
          <CardContent className="p-6 flex flex-col items-center justify-center gap-3">
            <p className="text-sm font-medium text-muted-foreground">Score de diversification</p>
            <div className="relative flex items-center justify-center" style={{ width: 140, height: 140 }}>
              <ResponsiveContainer width={140} height={140}>
                <RadialBarChart cx="50%" cy="50%" innerRadius="70%" outerRadius="90%"
                  startAngle={180} endAngle={-180 + (score / 100) * 360}
                  data={[{ value: score, fill: SCORE_COLOR(score) }]}>
                  <RadialBar dataKey="value" cornerRadius={10} />
                </RadialBarChart>
              </ResponsiveContainer>
              <div className="absolute text-center">
                <p className="text-3xl font-bold" style={{ color: SCORE_COLOR(score) }}>{score}</p>
                <p className="text-xs text-muted-foreground">/100</p>
              </div>
            </div>
            <Badge className="text-xs" style={{ backgroundColor: SCORE_COLOR(score) + "22", color: SCORE_COLOR(score), border: `1px solid ${SCORE_COLOR(score)}44` }}>
              {SCORE_LABEL(score)}
            </Badge>
            <div className="w-full space-y-2 mt-1">
              {scoreDetails.map((d) => (
                <div key={d.label} className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground flex items-center gap-1">
                    {d.ok ? <CheckCircle2 className="h-3 w-3 text-emerald-500" /> : <AlertTriangle className="h-3 w-3 text-amber-500" />}
                    {d.label}
                  </span>
                  <span className="font-medium">{d.points}/{d.max}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* ── Répartition par classe ── */}
        <Card className="col-span-1">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Répartition par classe d&apos;actifs</CardTitle>
              <button
                onClick={() => { setTargetDraft({ ...targetAlloc }); setEditingTarget((v) => !v); }}
                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                title="Configurer les cibles"
              >
                <Settings2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </CardHeader>
          <CardContent>
            {editingTarget && (
              <div className="mb-4 p-3 rounded-lg bg-muted/50 border border-border space-y-2">
                <p className="text-xs font-medium text-muted-foreground mb-1">Allocation cible (%)</p>
                {Object.keys(DEFAULT_TARGET).map((cls) => (
                  <div key={cls} className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full flex-shrink-0" style={{ backgroundColor: CLASS_COLORS[cls] ?? "#94a3b8" }} />
                    <span className="text-xs text-muted-foreground w-24 flex-shrink-0">{cls}</span>
                    <Input
                      type="number" min="0" max="100" step="1"
                      value={targetDraft[cls] ?? 0}
                      onChange={(e) => setTargetDraft((d) => ({ ...d, [cls]: Number(e.target.value) }))}
                      className="h-6 text-xs w-16 px-2 py-0"
                    />
                    <span className="text-xs text-muted-foreground">%</span>
                  </div>
                ))}
                {(() => {
                  const total = Object.values(targetDraft).reduce((s, v) => s + (v || 0), 0);
                  return (
                    <p className={`text-xs font-medium ${total === 100 ? "text-emerald-600" : total > 100 ? "text-red-500" : "text-amber-500"}`}>
                      Total : {total}%{total !== 100 ? ` (${total > 100 ? "+" : ""}${total - 100}%)` : " ✓"}
                    </p>
                  );
                })()}
                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => {
                      setTargetAlloc(targetDraft);
                      try { localStorage.setItem(LS_KEY, JSON.stringify(targetDraft)); } catch { /* ignore */ }
                      setEditingTarget(false);
                    }}
                    className="text-xs px-2 py-1 rounded bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors"
                  >
                    Enregistrer
                  </button>
                  <button onClick={() => setEditingTarget(false)} className="text-xs px-2 py-1 rounded border border-input hover:bg-accent transition-colors">
                    Annuler
                  </button>
                </div>
              </div>
            )}
            {classData.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">Aucun actif</p>
            ) : (
              <>
                <ResponsiveContainer width="100%" height={150}>
                  <PieChart>
                    <Pie data={classData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} paddingAngle={2} dataKey="value">
                      {classData.map((d) => (
                        <Cell key={d.name} fill={CLASS_COLORS[d.name] ?? "#94a3b8"} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => typeof v === "number" ? formatCurrency(v) : String(v)} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-1.5 mt-1">
                  {classData.map((d) => {
                    const actualPct = totalPatrimoine > 0 ? (d.value / totalPatrimoine) * 100 : 0;
                    const target    = targetAlloc[d.name] ?? 0;
                    const deviation = target > 0 ? actualPct - target : null;
                    return (
                      <div key={d.name} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <div className="h-2 w-2 rounded-full" style={{ backgroundColor: CLASS_COLORS[d.name] ?? "#94a3b8" }} />
                          <span className="text-muted-foreground">{d.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-right">
                          <span className="font-medium">{formatPercent(actualPct)}</span>
                          {target > 0 && <span className="text-muted-foreground opacity-60">/ {target}%</span>}
                          {deviation !== null && Math.abs(deviation) >= 10 && (
                            <span className={`font-medium ${deviation > 0 ? "text-amber-500" : "text-blue-500"}`}>
                              {deviation > 0 ? "↑" : "↓"}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {classData.some((d) => {
                  const actual = totalPatrimoine > 0 ? (d.value / totalPatrimoine) * 100 : 0;
                  const target = targetAlloc[d.name] ?? 0;
                  return target > 0 && Math.abs(actual - target) >= 10;
                }) && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-2 pt-2 border-t border-border/50">
                    <AlertTriangle className="h-3 w-3" />
                    Certaines classes s&apos;écartent de ±10% de votre cible
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* ── Répartition géographique ── */}
        <Card className="col-span-1">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Diversification géographique</CardTitle>
              {maxGeoShare > 0.5 && (
                <span className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" />Concentration
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {geoData.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">Aucune position</p>
            ) : (
              <>
                <ResponsiveContainer width="100%" height={150}>
                  <PieChart>
                    <Pie data={geoData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} paddingAngle={2} dataKey="value">
                      {geoData.map((d) => (
                        <Cell key={d.name} fill={GEO_COLORS[d.name] ?? "#94a3b8"} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => typeof v === "number" ? formatCurrency(v) : String(v)} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-1.5 mt-1">
                  {geoData.sort((a, b) => b.value - a.value).map((d) => (
                    <div key={d.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <div className="h-2 w-2 rounded-full" style={{ backgroundColor: GEO_COLORS[d.name] ?? "#94a3b8" }} />
                        <span className="text-muted-foreground flex items-center gap-1"><Globe className="h-2.5 w-2.5" />{d.name}</span>
                      </div>
                      <span className="font-medium">{formatPercent(geoTotal > 0 ? (d.value / geoTotal) * 100 : 0)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Signaux de marché + Top/Flop ── */}
      <div className="grid grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-sm">Signaux de marché</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {/* Données live portefeuille */}
            <div className="grid grid-cols-2 gap-3 pb-3 border-b border-border">
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground">Positions en plus-value</p>
                <p className="text-lg font-bold text-emerald-600">{inProfit} / {positionsPerf.length}</p>
                {positionsPerf.length > 0 && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {Math.round((inProfit / positionsPerf.length) * 100)}% du portefeuille
                  </p>
                )}
              </div>
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground">Patrimoine total</p>
                <p className="text-lg font-bold">{formatCurrency(totalPatrimoine)}</p>
              </div>
            </div>
            {/* Contexte macro */}
            {MACRO_SIGNALS.map((sig: MacroSignal) => (
              <div key={sig.label} className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <p className="text-xs font-medium">{sig.label}</p>
                  {sig.detail && <p className="text-xs text-muted-foreground">{sig.detail}</p>}
                </div>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                  sig.sentiment === "positive" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                  : sig.sentiment === "negative" ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                  : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                }`}>{sig.value}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Top / Flop */}
        <Card>
          <CardHeader><CardTitle className="text-sm">Performances portefeuille</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {positionsPerf.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">Aucune position</p>
            ) : (
              <>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1"><TrendingUp className="h-3 w-3 text-emerald-500" />Top 3</p>
                  <div className="space-y-2">
                    {top3.map((h) => (
                      <div key={h.symbol} className="flex items-center justify-between">
                        <div>
                          <span className="text-xs font-mono font-semibold">{h.symbol}</span>
                          <span className="text-xs text-muted-foreground ml-1">{h.name}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-xs font-semibold text-emerald-600">{h.pnlPct >= 0 ? "+" : ""}{formatPercent(h.pnlPct)}</span>
                          <span className="text-xs text-muted-foreground ml-1">({formatCurrency(h.pnlAbs)})</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="border-t pt-3">
                  <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1"><TrendingDown className="h-3 w-3 text-red-500" />Flop 3</p>
                  {flop3.length === 0 ? (
                    <p className="text-xs text-emerald-600 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" />Toutes vos positions sont en plus-value
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {flop3.map((h) => (
                        <div key={h.symbol} className="flex items-center justify-between">
                          <div>
                            <span className="text-xs font-mono font-semibold">{h.symbol}</span>
                            <span className="text-xs text-muted-foreground ml-1">{h.name}</span>
                          </div>
                          <div className="text-right">
                            <span className="text-xs font-semibold text-red-500">{h.pnlPct >= 0 ? "+" : ""}{formatPercent(h.pnlPct)}</span>
                            <span className="text-xs text-muted-foreground ml-1">({formatCurrency(h.pnlAbs)})</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Recommandations personnalisées ── */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-primary" />
            <CardTitle className="text-sm">Recommandations personnalisées</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {recs.map((rec) => (
              <div key={rec.id} className={`flex gap-3 p-4 rounded-lg border ${
                rec.type === "warning" ? "border-amber-200 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-900/10"
                : rec.type === "success" ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-900/10"
                : "border-blue-200 bg-blue-50/50 dark:border-blue-800 dark:bg-blue-900/10"
              }`}>
                <div className="mt-0.5 flex-shrink-0">
                  {rec.type === "warning" ? <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                   : rec.type === "success" ? <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                   : <Info className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold">{rec.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{rec.description}</p>
                  {rec.href && (
                    <Link href={rec.href} className="text-xs text-primary font-medium mt-1.5 inline-block hover:underline">
                      En savoir plus →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
