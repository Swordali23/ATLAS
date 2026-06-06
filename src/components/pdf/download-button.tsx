"use client";

import { useState } from "react";
import { FileDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface DownloadPDFButtonProps {
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm" | "lg" | "icon";
  className?: string;
}

export function DownloadPDFButton({ variant = "outline", size = "sm", className }: DownloadPDFButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleDownload = async () => {
    setLoading(true);
    try {
      const now = new Date();
      const generatedAt = new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit", month: "long", year: "numeric",
        hour: "2-digit", minute: "2-digit",
      }).format(now);

      // Fetch all data in parallel
      const [accountsRes, portfoliosRes, patrimoineRes, txRes, goalsRes] = await Promise.all([
        fetch("/api/accounts"),
        fetch("/api/portfolios"),
        fetch("/api/dashboard/patrimoine"),
        fetch(`/api/transactions?month=${now.getMonth() + 1}&year=${now.getFullYear()}&limit=500`),
        fetch("/api/goals"),
      ]);

      const [accounts, portfolios, patrimoine, txs, goals] = await Promise.all([
        accountsRes.json(), portfoliosRes.json(), patrimoineRes.json(), txRes.json(), goalsRes.json(),
      ]);

      // Fetch market quotes
      const symbols = Array.from(new Set(
        (portfolios as { holdings: { symbol: string }[] }[]).flatMap((p) => p.holdings.map((h) => h.symbol))
      )) as string[];
      let quotes: Record<string, { price: number; changePercent: number; currency: string } | null> = {};
      if (symbols.length > 0) {
        const qRes = await fetch(`/api/market?symbols=${[...symbols, "EURUSD=X"].join(",")}`);
        quotes = await qRes.json();
      }
      const eurUsd = quotes["EURUSD=X"]?.price ?? 1.08;

      // Compute stats
      const totalBalance = (accounts as { balance: number }[]).reduce((s, a) => s + a.balance, 0);
      const monthlyIncome = (txs as { type: string; amount: number }[]).filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
      const monthlyExpenses = (txs as { type: string; amount: number }[]).filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

      interface HoldingBase { symbol: string; quantity: number; averagePrice: number; currency: string }
      let totalValue = 0;
      (portfolios as { type: string; holdings: HoldingBase[]; assuranceVie: { valeurRachat: number } | null }[]).forEach((p) => {
        if (p.type === "ASSURANCE_VIE" && p.assuranceVie) {
          totalValue += p.assuranceVie.valeurRachat;
          return;
        }
        p.holdings.forEach((h) => {
          const q = quotes[h.symbol];
          const price = q?.currency === "USD" ? (q.price / eurUsd) : (q?.price ?? h.averagePrice);
          totalValue += h.quantity * price;
        });
      });

      // Build recommendations (same logic as analyse page)
      const recommendations: { id: string; type: "warning" | "info" | "success"; title: string; description: string }[] = [];
      const allHoldings = (portfolios as { type: string; holdings: HoldingBase[] }[]).flatMap((p) => p.holdings);
      const cryptoVal = allHoldings.filter((h) => h.symbol.endsWith("-EUR") || h.symbol.endsWith("-USD"))
        .reduce((s, h) => { const q = quotes[h.symbol]; return s + h.quantity * (q?.price ?? h.averagePrice); }, 0);
      const totalPat = totalBalance + totalValue;
      if (totalPat > 0 && cryptoVal / totalPat > 0.2)
        recommendations.push({ id: "crypto", type: "warning", title: "Exposition crypto élevée",
          description: `Crypto = ${Math.round(cryptoVal / totalPat * 100)}% du patrimoine. Envisagez un rééquilibrage.` });

      const worldKeywords = ["CW8", "IWDA", "MSCI WORLD", "ACWI", "WORLD", "PAEEM", "ESE"];
      const hasWorld = allHoldings.some((h) => worldKeywords.some((k) => h.symbol.toUpperCase().includes(k)));
      if (!hasWorld)
        recommendations.push({ id: "etf", type: "info", title: "Aucun ETF mondial",
          description: "Un ETF MSCI World (ex. CW8.PA) apporte une diversification instantanée sur 1 500+ entreprises." });

      const hasAV = (portfolios as { type: string }[]).some((p) => p.type === "ASSURANCE_VIE");
      if (!hasAV)
        recommendations.push({ id: "av", type: "info", title: "Pas d'assurance vie",
          description: "L'assurance vie offre un abattement de 4 600€/an sur les plus-values après 8 ans." });

      if (recommendations.length === 0)
        recommendations.push({ id: "ok", type: "success", title: "Bonne santé patrimoniale",
          description: "Votre portefeuille est bien structuré. Continuez à épargner régulièrement." });

      // Dynamic import to avoid SSR issues
      const [{ pdf }, { PatrimoineReport }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("./patrimoine-report"),
      ]);

      const { default: React } = await import("react");
      type DocumentProps = Parameters<typeof pdf>[0];

      const reportElement = React.createElement(PatrimoineReport, {
        data: {
          generatedAt,
          accounts,
          portfolios,
          patrimoine,
          recommendations,
          quotes,
          goals,
          stats: { totalBalance, totalInvested: totalValue, totalValue, monthlyIncome, monthlyExpenses, savings: monthlyIncome - monthlyExpenses },
        },
      }) as unknown as DocumentProps;

      const blob = await pdf(reportElement).toBlob();

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rapport-patrimonial-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("PDF generation error:", e);
      toast.error("Erreur lors de la génération du PDF");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button variant={variant} size={size} onClick={handleDownload} disabled={loading} className={className}>
      <FileDown className="h-4 w-4 mr-1.5" />
      {loading ? "Génération…" : "Exporter PDF"}
    </Button>
  );
}
