"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Search, Loader2 } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

interface HoldingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  portfolioId: string;
  portfolioType: string;
  onSuccess: () => void;
  initialData?: {
    id: string;
    symbol: string;
    name: string;
    quantity: number;
    averagePrice: number;
    currency: string;
    assetType: string;
  };
}

interface SearchResult {
  symbol: string;
  name: string;
  type: string;
  exchange: string;
}

const ASSET_TYPE_BY_PORTFOLIO: Record<string, string> = {
  PEA: "stock", CTO: "stock", CRYPTO: "crypto", EPARGNE: "other", OTHER: "other",
};

const CRYPTO_SUGGESTIONS = [
  { symbol: "BTC-EUR", name: "Bitcoin" },
  { symbol: "ETH-EUR", name: "Ethereum" },
  { symbol: "BNB-EUR", name: "Binance Coin" },
  { symbol: "SOL-EUR", name: "Solana" },
  { symbol: "ADA-EUR", name: "Cardano" },
  { symbol: "XRP-EUR", name: "Ripple" },
  { symbol: "DOT-EUR", name: "Polkadot" },
  { symbol: "AVAX-EUR", name: "Avalanche" },
  { symbol: "MATIC-EUR", name: "Polygon" },
  { symbol: "LINK-EUR", name: "Chainlink" },
];

const STOCK_SUGGESTIONS = [
  { symbol: "AI.PA",    name: "Air Liquide" },
  { symbol: "AIR.PA",   name: "Airbus" },
  { symbol: "MC.PA",    name: "LVMH" },
  { symbol: "TTE.PA",   name: "TotalEnergies" },
  { symbol: "SAN.PA",   name: "Sanofi" },
  { symbol: "BNP.PA",   name: "BNP Paribas" },
  { symbol: "OR.PA",    name: "L'Oréal" },
  { symbol: "DG.PA",    name: "Vinci" },
  { symbol: "CS.PA",    name: "AXA" },
  { symbol: "MSFT",     name: "Microsoft" },
  { symbol: "AAPL",     name: "Apple" },
  { symbol: "NVDA",     name: "Nvidia" },
  { symbol: "AMZN",     name: "Amazon" },
  { symbol: "CW8.PA",   name: "Lyxor MSCI World (ETF)" },
  { symbol: "PAEEM.PA", name: "Amundi MSCI Em. Mkts (ETF)" },
];

export function HoldingDialog({ open, onOpenChange, portfolioId, portfolioType, onSuccess, initialData }: HoldingDialogProps) {
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const today = new Date().toISOString().split("T")[0];
  const defaultAssetType = ASSET_TYPE_BY_PORTFOLIO[portfolioType] || "stock";
  const isCrypto = portfolioType === "CRYPTO";
  const isEdit = !!initialData;

  const [form, setForm] = useState({
    symbol: "", name: "", quantity: "", averagePrice: "",
    currency: "EUR", assetType: defaultAssetType, date: today,
  });

  useEffect(() => {
    if (open) {
      if (initialData) {
        setForm({
          symbol:       initialData.symbol,
          name:         initialData.name,
          quantity:     String(initialData.quantity),
          averagePrice: String(initialData.averagePrice),
          currency:     initialData.currency,
          assetType:    initialData.assetType,
          date:         today,
        });
      } else {
        setForm({ symbol: "", name: "", quantity: "", averagePrice: "", currency: "EUR", assetType: defaultAssetType, date: today });
      }
      setSearchQuery("");
      setSearchResults([]);
    }
  }, [open, initialData, defaultAssetType, today]);

  useEffect(() => {
    if (isCrypto || isEdit || searchQuery.length < 2) { setSearchResults([]); return; }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/market/search?q=${encodeURIComponent(searchQuery)}`);
        setSearchResults(await res.json());
      } finally { setSearching(false); }
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery, isCrypto, isEdit]);

  const handlePick = (s: { symbol: string; name: string }) => {
    const isUS = !s.symbol.includes(".") || s.symbol.endsWith(".US");
    setForm({ ...form, symbol: s.symbol, name: s.name, currency: isUS ? "USD" : "EUR" });
    setSearchQuery("");
    setSearchResults([]);
  };

  const handleSubmit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isEdit && initialData) {
        const res = await fetch(`/api/holdings/${initialData.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            symbol:       form.symbol.toUpperCase(),
            name:         form.name,
            quantity:     parseFloat(form.quantity),
            averagePrice: parseFloat(form.averagePrice),
            currency:     form.currency,
            assetType:    form.assetType,
          }),
        });
        if (!res.ok) throw new Error();
        toast.success("Position modifiée");
      } else {
        const holdingRes = await fetch("/api/holdings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            portfolioId,
            symbol:       form.symbol.toUpperCase(),
            name:         form.name,
            quantity:     parseFloat(form.quantity),
            averagePrice: parseFloat(form.averagePrice),
            currency:     form.currency,
            assetType:    form.assetType,
          }),
        });
        if (!holdingRes.ok) throw new Error();
        await fetch(`/api/portfolios/${portfolioId}/transactions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            symbol: form.symbol.toUpperCase(), name: form.name, type: "buy",
            quantity: parseFloat(form.quantity), price: parseFloat(form.averagePrice), fees: 0, date: form.date,
          }),
        }).catch(() => null);
        toast.success("Position ajoutée");
      }
      onSuccess();
    } catch {
      toast.error("Erreur lors de la sauvegarde");
    } finally { setLoading(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Modifier la position" : "Ajouter une position"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Modifiez les informations de cette position."
              : isCrypto
                ? "Choisissez une crypto ou entrez le symbole manuellement."
                : "Recherchez n'importe quelle action ou ETF par nom ou ticker."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">

          {/* Search (stocks, create mode only) */}
          {!isCrypto && !isEdit && (
            <div className="space-y-2">
              <Label>Rechercher une action / ETF</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input placeholder="ex : Air Liquide, LVMH, MSCI World…" value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)} className="pl-9" />
                {searching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />}
              </div>
              {searchResults.length > 0 && (
                <div className="border border-border rounded-lg overflow-hidden max-h-40 overflow-y-auto">
                  {searchResults.map((r) => (
                    <button key={r.symbol} type="button" onClick={() => handlePick(r)}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-accent transition-colors flex items-center justify-between">
                      <span>
                        <span className="font-mono font-semibold">{r.symbol}</span>
                        <span className="text-muted-foreground ml-2">{r.name}</span>
                      </span>
                      <span className="text-xs text-muted-foreground">{r.exchange}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {STOCK_SUGGESTIONS.map((s) => (
                  <button key={s.symbol} type="button" onClick={() => handlePick(s)}
                    className={`text-xs px-2 py-1 rounded-lg border transition-colors ${
                      form.symbol === s.symbol ? "border-primary bg-primary/10 text-primary font-medium" : "border-input hover:bg-accent"
                    }`}>
                    <span className="font-mono">{s.symbol}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Crypto suggestions (create mode only) */}
          {isCrypto && !isEdit && (
            <div>
              <Label className="text-xs text-muted-foreground mb-2 block">Suggestions</Label>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {CRYPTO_SUGGESTIONS.map((s) => (
                  <button key={s.symbol} type="button" onClick={() => handlePick(s)}
                    className={`text-xs px-2 py-1 rounded-lg border transition-colors ${
                      form.symbol === s.symbol ? "border-primary bg-primary/10 text-primary font-medium" : "border-input hover:bg-accent"
                    }`}>
                    <span className="font-mono">{s.symbol}</span>
                    <span className="text-muted-foreground ml-1">{s.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="h-symbol">Symbole / Ticker</Label>
              <Input id="h-symbol" placeholder={isCrypto ? "BTC-EUR" : "AI.PA"}
                value={form.symbol} onChange={(e) => setForm({ ...form, symbol: e.target.value.toUpperCase() })} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="h-name">Nom</Label>
              <Input id="h-name" placeholder={isCrypto ? "Bitcoin" : "Air Liquide"}
                value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label htmlFor="h-qty">Quantité</Label>
              <Input id="h-qty" type="number" step="any" min="0.000001"
                placeholder={isCrypto ? "0.5" : "10"} value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="h-price">Prix moyen d&apos;achat</Label>
              <Input id="h-price" type="number" step="any" min="0.000001" placeholder="0.00"
                value={form.averagePrice} onChange={(e) => setForm({ ...form, averagePrice: e.target.value })} required />
            </div>
            <div className="space-y-2">
              <Label>Devise</Label>
              <Select value={form.currency} onValueChange={(v) => setForm({ ...form, currency: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="EUR">EUR €</SelectItem>
                  <SelectItem value="USD">USD $</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Type d&apos;actif</Label>
              <Select value={form.assetType} onValueChange={(v) => setForm({ ...form, assetType: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="stock">Action</SelectItem>
                  <SelectItem value="etf">ETF</SelectItem>
                  <SelectItem value="crypto">Crypto</SelectItem>
                  <SelectItem value="bond">Obligation</SelectItem>
                  <SelectItem value="other">Autre</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {!isEdit && (
              <div className="space-y-2">
                <Label htmlFor="h-date">Date d&apos;achat</Label>
                <Input id="h-date" type="date" value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={loading || !form.symbol || !form.name || !form.quantity || !form.averagePrice}>
              {loading ? "Sauvegarde…" : isEdit ? "Modifier" : "Ajouter"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
