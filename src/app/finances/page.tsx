"use client";

import { Fragment, useState, useEffect, useCallback, useMemo } from "react";
import {
  Plus, Wallet, ArrowUpCircle, ArrowDownCircle, Target, ArrowRight,
  RepeatIcon, PlayCircle, PauseCircle, Trash2, Pencil, Upload, Search, X,
  ChevronLeft, ChevronRight, Download,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { formatCurrency, formatDate } from "@/lib/utils";
import { AccountDialog } from "@/components/finances/account-dialog";
import { TransactionDialog } from "@/components/finances/transaction-dialog";
import { BudgetDialog } from "@/components/finances/budget-dialog";
import { RecurringDialog } from "@/components/finances/recurring-dialog";
import { ImportDialog } from "@/components/finances/import-dialog";

interface Account {
  id: string; name: string; type: string; balance: number; currency: string; color: string;
  _count: { transactions: number };
}

interface Transaction {
  id: string;
  type: "income" | "expense" | "transfer";
  amount: number;
  description: string;
  category: string;
  date: string;
  accountId: string;
  toAccountId?: string | null;
  notes?: string;
  account: { name: string; color: string };
}

interface BudgetCategory {
  id: string; name: string; monthlyLimit: number; color: string; icon: string;
}

interface RecurringTransaction {
  id: string;
  type: "income" | "expense";
  amount: number;
  description: string;
  category: string | null;
  frequency: string;
  nextDue: string;
  lastApplied: string | null;
  isActive: boolean;
  account: { id: string; name: string; color: string };
}

const accountTypeLabels: Record<string, string> = {
  checking: "Courant", savings: "Épargne", credit: "Crédit", cash: "Espèces",
};

const FREQUENCY_LABELS: Record<string, string> = {
  daily: "Quotidien", weekly: "Hebdo.", biweekly: "Bimensuel",
  monthly: "Mensuel", quarterly: "Trimestriel", yearly: "Annuel",
};

const EXPENSE_CATEGORIES = [
  "Alimentation", "Transport", "Logement", "Santé", "Loisirs",
  "Vêtements", "Restaurants", "Voyages", "Abonnements", "Épargne",
  "Éducation", "Sport", "Cadeaux", "Impôts", "Autre",
];

const INCOME_CATEGORIES = [
  "Salaire", "Freelance", "Dividendes", "Intérêts", "Loyer perçu",
  "Remboursement", "Allocations", "Prime", "Vente", "Autre",
];

export default function FinancesPage() {
  const [accounts, setAccounts]             = useState<Account[]>([]);
  const [transactions, setTransactions]     = useState<Transaction[]>([]);
  const [budgets, setBudgets]               = useState<BudgetCategory[]>([]);
  const [budgetSpending, setBudgetSpending]         = useState<Record<string, number>>({});
  const [prevBudgetSpending, setPrevBudgetSpending] = useState<Record<string, number>>({});
  const [recurring, setRecurring]           = useState<RecurringTransaction[]>([]);
  const [loading, setLoading]               = useState(true);

  const [showAccountDialog, setShowAccountDialog]           = useState(false);
  const [editingAccount, setEditingAccount]                 = useState<Account | null>(null);
  const [showTransactionDialog, setShowTransactionDialog]   = useState(false);
  const [showBudgetDialog, setShowBudgetDialog]             = useState(false);
  const [editingBudget, setEditingBudget]                   = useState<BudgetCategory | null>(null);
  const [showRecurringDialog, setShowRecurringDialog]       = useState(false);
  const [showImportDialog, setShowImportDialog]             = useState(false);
  const [editingTransaction, setEditingTransaction]         = useState<Transaction | null>(null);
  const [editingRecurring, setEditingRecurring]             = useState<RecurringTransaction | null>(null);
  const [txSearch, setTxSearch]         = useState("");
  const [txTypeFilter, setTxTypeFilter] = useState<"all" | "income" | "expense" | "transfer">("all");
  const [txAccountFilter, setTxAccountFilter] = useState<string>("all");
  const [txCategoryFilter, setTxCategoryFilter] = useState<string>("all");
  const [confirmDeleteTxId, setConfirmDeleteTxId]             = useState<string | null>(null);
  const [confirmDeleteBudgetId, setConfirmDeleteBudgetId]     = useState<string | null>(null);
  const [confirmDeleteRecurringId, setConfirmDeleteRecurringId] = useState<string | null>(null);

  const now = new Date();
  const [viewMonth, setViewMonth] = useState(now.getMonth() + 1);
  const [viewYear,  setViewYear]  = useState(now.getFullYear());

  const isCurrentMonth = viewMonth === now.getMonth() + 1 && viewYear === now.getFullYear();

  const navMonth = (dir: -1 | 1) => {
    setViewMonth((m) => {
      const next = m + dir;
      if (next < 1) { setViewYear((y) => y - 1); return 12; }
      if (next > 12) { setViewYear((y) => y + 1); return 1; }
      return next;
    });
    setTxSearch("");
    setTxTypeFilter("all");
    setTxAccountFilter("all");
    setTxCategoryFilter("all");
  };

  const loadData = useCallback(async () => {
    try {
      const [accountsRes, txRes, budgetsRes, recurringRes] = await Promise.all([
        fetch("/api/accounts"),
        fetch(`/api/transactions?month=${viewMonth}&year=${viewYear}&limit=200`),
        fetch("/api/budgets"),
        fetch("/api/recurring"),
      ]);
      // Also fetch previous month for budget comparison
      const prevMonth = viewMonth === 1 ? 12 : viewMonth - 1;
      const prevYear  = viewMonth === 1 ? viewYear - 1 : viewYear;
      const [accs, txs, bdgs, recs, prevTxs] = await Promise.all([
        accountsRes.json(), txRes.json(), budgetsRes.json(), recurringRes.json(),
        fetch(`/api/transactions?month=${prevMonth}&year=${prevYear}&limit=200`).then((r) => r.json()),
      ]);
      setAccounts(accs);
      setTransactions(txs);
      setBudgets(bdgs);
      setRecurring(recs);

      const spending: Record<string, number> = {};
      txs.forEach((tx: Transaction) => {
        if (tx.type === "expense") spending[tx.category] = (spending[tx.category] || 0) + tx.amount;
      });
      setBudgetSpending(spending);

      const prevSpending: Record<string, number> = {};
      (prevTxs as Transaction[]).forEach((tx) => {
        if (tx.type === "expense") prevSpending[tx.category] = (prevSpending[tx.category] || 0) + tx.amount;
      });
      setPrevBudgetSpending(prevSpending);
    } catch {
      toast.error("Erreur lors du chargement des données");
    } finally {
      setLoading(false);
    }
  }, [viewMonth, viewYear]);

  // Reload when viewing month changes
  useEffect(() => { loadData(); }, [loadData]);

  // Auto-apply recurring only on initial mount (current month)
  useEffect(() => {
    fetch("/api/recurring/apply", { method: "POST" })
      .then((r) => r.json())
      .then(({ applied }: { applied: number }) => {
        if (applied > 0) {
          toast.success(`${applied} transaction${applied > 1 ? "s" : ""} récurrente${applied > 1 ? "s" : ""} appliquée${applied > 1 ? "s" : ""}`);
          loadData();
        }
      })
      .catch(() => null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalBalance    = accounts.reduce((sum, a) => sum + a.balance, 0);
  const monthlyIncome   = transactions.filter((t) => t.type === "income").reduce((sum, t) => sum + t.amount, 0);
  const monthlyExpenses = transactions.filter((t) => t.type === "expense").reduce((sum, t) => sum + t.amount, 0);

  const txCategories = useMemo(() => {
    const cats = Array.from(new Set(transactions.filter((t) => t.type !== "transfer").map((t) => t.category)));
    return cats.sort();
  }, [transactions]);

  const hasTransfers = useMemo(() => transactions.some((t) => t.type === "transfer"), [transactions]);
  const hasActiveFilters = txSearch || txTypeFilter !== "all" || txAccountFilter !== "all" || txCategoryFilter !== "all";

  const clearFilters = () => {
    setTxSearch("");
    setTxTypeFilter("all");
    setTxAccountFilter("all");
    setTxCategoryFilter("all");
  };

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (txTypeFilter !== "all" && tx.type !== txTypeFilter) return false;
      if (txAccountFilter !== "all" && tx.accountId !== txAccountFilter) return false;
      if (txCategoryFilter !== "all" && tx.category !== txCategoryFilter) return false;
      if (q && !tx.description.toLowerCase().includes(q) && !tx.category.toLowerCase().includes(q) && !(tx.notes?.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [transactions, txSearch, txTypeFilter, txAccountFilter, txCategoryFilter]);

  const filteredStats = useMemo(() => ({
    income:   filteredTransactions.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0),
    expenses: filteredTransactions.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0),
  }), [filteredTransactions]);

  const accountMonthlyStats = useMemo(() => {
    const stats: Record<string, { income: number; expenses: number }> = {};
    transactions.forEach((tx) => {
      if (!stats[tx.accountId]) stats[tx.accountId] = { income: 0, expenses: 0 };
      if (tx.type === "income") stats[tx.accountId].income += tx.amount;
      else if (tx.type === "expense") stats[tx.accountId].expenses += tx.amount;
    });
    return stats;
  }, [transactions]);

  const dateGroups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of filteredTransactions) {
      const key = tx.date.split("T")[0];
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(tx);
    }
    return Array.from(map.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [filteredTransactions]);

  const handleDeleteTransaction = async (id: string) => {
    if (confirmDeleteTxId !== id) { setConfirmDeleteTxId(id); return; }
    setConfirmDeleteTxId(null);
    await fetch(`/api/transactions/${id}`, { method: "DELETE" });
    toast.success("Transaction supprimée");
    loadData();
  };

  const handleDeleteBudget = async (id: string) => {
    if (confirmDeleteBudgetId !== id) { setConfirmDeleteBudgetId(id); return; }
    setConfirmDeleteBudgetId(null);
    await fetch(`/api/budgets/${id}`, { method: "DELETE" });
    toast.success("Budget supprimé");
    loadData();
  };

  const handleToggleRecurring = async (id: string, isActive: boolean) => {
    await fetch(`/api/recurring/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive }),
    });
    toast.success(isActive ? "Transaction activée" : "Transaction mise en pause");
    loadData();
  };

  const handleDeleteRecurring = async (id: string) => {
    if (confirmDeleteRecurringId !== id) { setConfirmDeleteRecurringId(id); return; }
    setConfirmDeleteRecurringId(null);
    await fetch(`/api/recurring/${id}`, { method: "DELETE" });
    toast.success("Transaction récurrente supprimée");
    loadData();
  };

  const handleExportCSV = () => {
    const rows = [
      ["Date", "Description", "Catégorie", "Type", "Montant", "Compte", "Notes"],
      ...filteredTransactions.map((tx) => [
        tx.date.split("T")[0],
        `"${tx.description.replace(/"/g, '""')}"`,
        tx.category,
        tx.type === "income" ? "Revenu" : tx.type === "expense" ? "Dépense" : "Virement",
        tx.type === "income" ? tx.amount : -tx.amount,
        `"${tx.account.name.replace(/"/g, '""')}"`,
        tx.notes ? `"${tx.notes.replace(/"/g, '""')}"` : "",
      ]),
    ];
    const csv = rows.map((r) => r.join(";")).join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const monthLabel = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(
      new Date(viewYear, viewMonth - 1)
    );
    a.href = url;
    a.download = `transactions-${monthLabel}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleApplyNow = async () => {
    const res  = await fetch("/api/recurring/apply", { method: "POST" });
    const { applied } = await res.json();
    if (applied > 0) {
      toast.success(`${applied} transaction${applied > 1 ? "s" : ""} appliquée${applied > 1 ? "s" : ""}`);
      loadData();
    } else {
      toast.info("Aucune échéance à appliquer pour l'instant");
    }
  };

  const todayStr     = new Date().toISOString().split("T")[0];
  const yesterdayStr = new Date(Date.now() - 86400000).toISOString().split("T")[0];

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-7 w-32 rounded-lg bg-muted animate-pulse" />
            <div className="h-4 w-56 rounded bg-muted animate-pulse" />
          </div>
          <div className="flex gap-2">
            <div className="h-9 w-36 rounded-lg bg-muted animate-pulse" />
            <div className="h-9 w-44 rounded-lg bg-muted animate-pulse" />
          </div>
        </div>
        {/* KPI cards */}
        <div className="grid grid-cols-3 gap-4">
          {[1,2,3].map((i) => (
            <div key={i} className="rounded-xl border border-border p-5 space-y-3">
              <div className="flex justify-between">
                <div className="h-3 w-24 rounded bg-muted animate-pulse" />
                <div className="h-4 w-4 rounded bg-muted animate-pulse" />
              </div>
              <div className="h-6 w-28 rounded bg-muted animate-pulse" />
            </div>
          ))}
        </div>
        {/* Tabs + content */}
        <div className="rounded-xl border border-border overflow-hidden">
          <div className="p-4 border-b border-border flex gap-2">
            {[1,2,3,4].map((i) => <div key={i} className="h-8 w-28 rounded-lg bg-muted animate-pulse" />)}
          </div>
          <div className="p-4 space-y-3">
            {[1,2,3,4,5].map((i) => (
              <div key={i} className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-full bg-muted animate-pulse" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-36 rounded bg-muted animate-pulse" />
                  <div className="h-3 w-20 rounded bg-muted animate-pulse" />
                </div>
                <div className="h-5 w-20 rounded bg-muted animate-pulse" />
                <div className="h-7 w-7 rounded bg-muted animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Finances</h1>
          <p className="text-muted-foreground text-sm mt-1">Gérez vos comptes, transactions et budget</p>
        </div>
        <div className="flex items-center gap-3">
          {/* Month navigator */}
          <div className="flex items-center gap-1 border border-border rounded-lg px-1 py-0.5">
            <button onClick={() => navMonth(-1)}
              className="p-1 rounded hover:bg-accent transition-colors text-muted-foreground hover:text-foreground">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-medium px-2 min-w-[110px] text-center capitalize">
              {new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(new Date(viewYear, viewMonth - 1))}
            </span>
            <button onClick={() => navMonth(1)} disabled={isCurrentMonth}
              className="p-1 rounded hover:bg-accent transition-colors text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {!isCurrentMonth && (
            <button
              onClick={() => { setViewMonth(now.getMonth() + 1); setViewYear(now.getFullYear()); setTxSearch(""); setTxTypeFilter("all"); setTxAccountFilter("all"); setTxCategoryFilter("all"); }}
              className="text-xs text-primary hover:underline font-medium px-1"
            >
              Aujourd&apos;hui
            </button>
          )}
          <Button variant="outline" onClick={() => setShowImportDialog(true)}>
            <Upload className="h-4 w-4" />Importer CSV
          </Button>
          <Button onClick={() => { setEditingTransaction(null); setShowTransactionDialog(true); }}>
            <Plus className="h-4 w-4" />Ajouter une transaction
          </Button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-4">
        <Card><CardContent className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10"><Wallet className="h-5 w-5 text-primary" /></div>
            <div><p className="text-sm text-muted-foreground">Solde total</p><p className="text-xl font-bold">{formatCurrency(totalBalance)}</p></div>
          </div>
        </CardContent></Card>
        <Card><CardContent className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-900/30"><ArrowUpCircle className="h-5 w-5 text-emerald-600" /></div>
            <div><p className="text-sm text-muted-foreground">Revenus {isCurrentMonth ? "ce mois" : new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(new Date(viewYear, viewMonth - 1))}</p><p className="text-xl font-bold text-emerald-600">{formatCurrency(monthlyIncome)}</p></div>
          </div>
        </CardContent></Card>
        <Card><CardContent className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30"><ArrowDownCircle className="h-5 w-5 text-red-500" /></div>
            <div><p className="text-sm text-muted-foreground">Dépenses {isCurrentMonth ? "ce mois" : new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(new Date(viewYear, viewMonth - 1))}</p><p className="text-xl font-bold text-red-500">{formatCurrency(monthlyExpenses)}</p></div>
          </div>
        </CardContent></Card>
      </div>

      <Tabs defaultValue="accounts">
        <TabsList>
          <TabsTrigger value="accounts">Comptes ({accounts.length})</TabsTrigger>
          <TabsTrigger value="transactions">Transactions ({transactions.length})</TabsTrigger>
          <TabsTrigger value="budget">Budget</TabsTrigger>
          <TabsTrigger value="recurring">
            Récurrents
            {recurring.filter((r) => r.isActive).length > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 text-xs rounded-full bg-primary/10 text-primary font-medium">
                {recurring.filter((r) => r.isActive).length}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        {/* ── COMPTES ── */}
        <TabsContent value="accounts" className="mt-4">
          <div className="flex justify-end mb-4">
            <Button variant="outline" onClick={() => setShowAccountDialog(true)}>
              <Plus className="h-4 w-4" />Ajouter un compte
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {accounts.length === 0 ? (
              <div className="col-span-2 text-center py-12 text-muted-foreground">Aucun compte. Ajoutez votre premier compte.</div>
            ) : accounts.map((account) => (
              <Card key={account.id}><CardContent className="p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full flex items-center justify-center text-white text-sm font-bold"
                      style={{ backgroundColor: account.color }}>{account.name[0].toUpperCase()}</div>
                    <div>
                      <p className="font-semibold">{account.name}</p>
                      <Badge variant="secondary" className="text-xs mt-0.5">{accountTypeLabels[account.type] || account.type}</Badge>
                    </div>
                  </div>
                  <div className="text-right flex flex-col items-end gap-1">
                    <p className="font-bold text-lg">{formatCurrency(account.balance, account.currency)}</p>
                    <p className="text-xs text-muted-foreground">{account._count.transactions} transaction{account._count.transactions !== 1 ? "s" : ""}</p>
                    {accountMonthlyStats[account.id] && (
                      <div className="flex items-center gap-2 text-xs">
                        {accountMonthlyStats[account.id].income > 0 && (
                          <span className="text-emerald-600">+{formatCurrency(accountMonthlyStats[account.id].income)}</span>
                        )}
                        {accountMonthlyStats[account.id].expenses > 0 && (
                          <span className="text-red-500">-{formatCurrency(accountMonthlyStats[account.id].expenses)}</span>
                        )}
                      </div>
                    )}
                    <button
                      onClick={() => { setEditingAccount(account); setShowAccountDialog(true); }}
                      className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      title="Modifier le compte"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </CardContent></Card>
            ))}
          </div>
        </TabsContent>

        {/* ── TRANSACTIONS ── */}
        <TabsContent value="transactions" className="mt-4">
          {/* Search + filter bar */}
          <div className="flex gap-2 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="Rechercher par description, catégorie ou notes…"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                className="pl-9 pr-8"
              />
              {txSearch && (
                <button onClick={() => setTxSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            {(["all", "income", "expense", ...(hasTransfers ? (["transfer"] as const) : [])] as const).map((f) => (
              <Button key={f} variant={txTypeFilter === f ? "default" : "outline"} size="sm"
                onClick={() => setTxTypeFilter(f as "all" | "income" | "expense" | "transfer")}>
                {f === "all" ? "Tout" : f === "income" ? "Revenus" : f === "expense" ? "Dépenses" : "Virements"}
              </Button>
            ))}
            {accounts.length > 1 && (
              <Select value={txAccountFilter} onValueChange={setTxAccountFilter}>
                <SelectTrigger className="h-9 w-36 text-sm">
                  <SelectValue placeholder="Tous les comptes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les comptes</SelectItem>
                  {accounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full inline-block" style={{ backgroundColor: acc.color }} />
                        {acc.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {txCategories.length > 1 && (
              <Select value={txCategoryFilter} onValueChange={setTxCategoryFilter}>
                <SelectTrigger className="h-9 w-36 text-sm">
                  <SelectValue placeholder="Catégorie" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes catégories</SelectItem>
                  {txCategories.map((cat) => (
                    <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {filteredTransactions.length > 0 && (
              <Button variant="outline" size="sm" onClick={handleExportCSV} title="Exporter en CSV">
                <Download className="h-4 w-4" />
              </Button>
            )}
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="text-muted-foreground hover:text-foreground gap-1">
                <X className="h-3.5 w-3.5" />Effacer
              </Button>
            )}
          </div>
          {filteredTransactions.length > 0 && (
            <div className="flex items-center gap-4 px-1 pb-2 border-b border-border text-sm text-muted-foreground">
              <span>{filteredTransactions.length} transaction{filteredTransactions.length > 1 ? "s" : ""}</span>
              {filteredStats.income > 0 && (
                <span className="text-emerald-600 font-medium">+{formatCurrency(filteredStats.income)}</span>
              )}
              {filteredStats.expenses > 0 && (
                <span className="text-red-500 font-medium">-{formatCurrency(filteredStats.expenses)}</span>
              )}
              {filteredStats.income > 0 && filteredStats.expenses > 0 && (
                <span className={`font-medium ml-auto ${filteredStats.income - filteredStats.expenses >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                  Net : {filteredStats.income - filteredStats.expenses >= 0 ? "+" : ""}{formatCurrency(filteredStats.income - filteredStats.expenses)}
                </span>
              )}
            </div>
          )}
          <div className="space-y-2">
            {filteredTransactions.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                {transactions.length === 0 ? "Aucune transaction ce mois." : "Aucun résultat pour cette recherche."}
              </div>
            ) : dateGroups.map(([dateKey, txs]) => (
              <Fragment key={dateKey}>
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    {dateKey === todayStr ? "Aujourd'hui"
                      : dateKey === yesterdayStr ? "Hier"
                      : new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date(dateKey + "T12:00:00"))}
                  </span>
                  <div className="flex-1 h-px bg-border" />
                </div>
                {txs.map((tx) => (
                  <div key={tx.id}
                    className="flex items-center justify-between p-4 rounded-lg border border-border bg-card hover:bg-accent/50 transition-colors group">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-full ${
                        tx.type === "income"   ? "bg-emerald-100 dark:bg-emerald-900/30"
                        : tx.type === "transfer" ? "bg-blue-100 dark:bg-blue-900/30"
                        : "bg-red-100 dark:bg-red-900/30"
                      }`}>
                        {tx.type === "income"    ? <ArrowUpCircle className="h-4 w-4 text-emerald-600" />
                        : tx.type === "transfer"  ? <ArrowRight className="h-4 w-4 text-blue-500" />
                        : <ArrowDownCircle className="h-4 w-4 text-red-500" />}
                      </div>
                      <div>
                        <p className="font-medium text-sm">{tx.description}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          {tx.type !== "transfer" && (
                            <>
                              <span className="text-xs text-muted-foreground">{tx.category}</span>
                              <span className="text-xs text-muted-foreground">•</span>
                            </>
                          )}
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <span className="h-2 w-2 rounded-full flex-shrink-0" style={{ backgroundColor: tx.account.color }} />
                            {tx.account.name}
                            {tx.type === "transfer" && tx.toAccountId && (() => {
                              const toAcc = accounts.find((a) => a.id === tx.toAccountId);
                              return toAcc ? (
                                <>
                                  <ArrowRight className="h-3 w-3 mx-0.5" />
                                  <span className="h-2 w-2 rounded-full flex-shrink-0" style={{ backgroundColor: toAcc.color }} />
                                  {toAcc.name}
                                </>
                              ) : null;
                            })()}
                          </span>
                        </div>
                        {tx.notes && (
                          <p className="text-xs text-muted-foreground/70 italic mt-0.5 truncate max-w-xs" title={tx.notes}>{tx.notes}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`font-semibold ${
                        tx.type === "income" ? "text-emerald-600"
                        : tx.type === "transfer" ? "text-blue-500"
                        : "text-red-500"
                      }`}>
                        {tx.type === "income" ? "+" : tx.type === "transfer" ? "" : "-"}{formatCurrency(tx.amount)}
                      </span>
                      <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-all">
                        <button onClick={() => { setEditingTransaction(tx); setShowTransactionDialog(true); setConfirmDeleteTxId(null); }}
                          className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent transition-colors" title="Modifier">
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {confirmDeleteTxId === tx.id ? (
                          <button onClick={() => handleDeleteTransaction(tx.id)}
                            className="px-2 py-0.5 rounded text-xs font-medium bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors">
                            Confirmer
                          </button>
                        ) : (
                          <button onClick={() => handleDeleteTransaction(tx.id)}
                            className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-accent transition-colors" title="Supprimer">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </Fragment>
            ))}
          </div>
        </TabsContent>

        {/* ── BUDGET ── */}
        <TabsContent value="budget" className="mt-4">
          <div className="flex justify-end mb-4">
            <Button variant="outline" onClick={() => setShowBudgetDialog(true)}>
              <Target className="h-4 w-4" />Ajouter une catégorie
            </Button>
          </div>
          {budgets.length > 1 && (() => {
            const totalSpent = budgets.reduce((s, b) => s + (budgetSpending[b.name] || 0), 0);
            const totalLimit = budgets.reduce((s, b) => s + b.monthlyLimit, 0);
            const totalPct   = totalLimit > 0 ? Math.min((totalSpent / totalLimit) * 100, 100) : 0;
            const totalOver  = totalSpent > totalLimit;
            return (
              <div className="flex items-center justify-between px-1 pb-3 border-b border-border mb-2">
                <p className="text-sm font-medium text-muted-foreground">Total budgets</p>
                <div className="flex items-center gap-3">
                  <div className="w-32 h-2 rounded-full bg-muted overflow-hidden">
                    <div className={`h-full rounded-full ${totalOver ? "bg-red-500" : "bg-primary"}`} style={{ width: `${totalPct}%` }} />
                  </div>
                  <span className="text-sm font-semibold">
                    <span className={totalOver ? "text-red-500" : ""}>{formatCurrency(totalSpent)}</span>
                    <span className="text-muted-foreground font-normal"> / {formatCurrency(totalLimit)}</span>
                  </span>
                </div>
              </div>
            );
          })()}
          <div className="space-y-4">
            {budgets.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">Aucune catégorie de budget.</div>
            ) : budgets.map((budget) => {
              const spent  = budgetSpending[budget.name] || 0;
              const pct    = Math.min((spent / budget.monthlyLimit) * 100, 100);
              const isOver = spent > budget.monthlyLimit;
              const prev   = prevBudgetSpending[budget.name] || 0;
              const trend  = prev > 0 ? ((spent - prev) / prev) * 100 : null;
              return (
                <Card key={budget.id}><CardContent className="p-5">
                  <div className="flex items-center justify-between mb-3">
                    <p className="font-medium">{budget.name}</p>
                    <div className="flex items-center gap-2">
                      {trend !== null && (
                        <span className={`text-xs font-medium px-1.5 py-0.5 rounded-full ${
                          trend > 10 ? "bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400"
                          : trend < -10 ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400"
                          : "bg-muted text-muted-foreground"
                        }`}>
                          {trend >= 0 ? "+" : ""}{Math.round(trend)}% vs M-1
                        </span>
                      )}
                      <div className="text-sm text-right">
                        <span className={isOver ? "text-red-500 font-semibold" : "font-semibold"}>{formatCurrency(spent)}</span>
                        <span className="text-muted-foreground"> / {formatCurrency(budget.monthlyLimit)}</span>
                      </div>
                      <button
                        onClick={() => { setEditingBudget(budget); setShowBudgetDialog(true); setConfirmDeleteBudgetId(null); }}
                        className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                        title="Modifier"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {confirmDeleteBudgetId === budget.id ? (
                        <button onClick={() => handleDeleteBudget(budget.id)}
                          className="px-2 py-0.5 rounded text-xs font-medium bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors">
                          Confirmer
                        </button>
                      ) : (
                        <button onClick={() => handleDeleteBudget(budget.id)}
                          className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-muted transition-colors"
                          title="Supprimer">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <Progress value={pct} className={isOver ? "[&>div]:bg-red-500" : ""} />
                  <p className="text-xs text-muted-foreground mt-1">
                    {isOver ? `Dépassement de ${formatCurrency(spent - budget.monthlyLimit)}` : `Reste ${formatCurrency(budget.monthlyLimit - spent)}`}
                    {prev > 0 && <span className="ml-2 opacity-60">({formatCurrency(prev)} le mois précédent)</span>}
                  </p>
                </CardContent></Card>
              );
            })}
          </div>
        </TabsContent>

        {/* ── RÉCURRENTS ── */}
        <TabsContent value="recurring" className="mt-4">
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm text-muted-foreground">Appliqués automatiquement à chaque ouverture de l&apos;app.</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={handleApplyNow}>
                <PlayCircle className="h-4 w-4" />Appliquer maintenant
              </Button>
              <Button variant="outline" size="sm" onClick={() => { setEditingRecurring(null); setShowRecurringDialog(true); }}>
                <Plus className="h-4 w-4" />Ajouter
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            {recurring.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">Aucune transaction récurrente.</div>
            ) : recurring.map((r) => {
              const msUntilDue  = new Date(r.nextDue).getTime() - new Date().getTime();
              const daysUntilDue = Math.ceil(msUntilDue / (1000 * 60 * 60 * 24));
              const isDueToday   = daysUntilDue === 0;
              const isOverdue    = daysUntilDue < 0;
              return (
                <div key={r.id}
                  className={`flex items-center justify-between p-4 rounded-lg border bg-card transition-colors ${!r.isActive ? "opacity-50" : ""}`}>
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-full ${r.type === "income" ? "bg-emerald-100 dark:bg-emerald-900/30" : "bg-red-100 dark:bg-red-900/30"}`}>
                      <RepeatIcon className={`h-4 w-4 ${r.type === "income" ? "text-emerald-600" : "text-red-500"}`} />
                    </div>
                    <div>
                      <p className="font-medium text-sm">{r.description}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <Badge variant="secondary" className="text-xs">{FREQUENCY_LABELS[r.frequency] ?? r.frequency}</Badge>
                        <span className="text-xs text-muted-foreground">{r.account.name}</span>
                        {r.category && <><span className="text-xs text-muted-foreground">•</span><span className="text-xs text-muted-foreground">{r.category}</span></>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className={`font-semibold ${r.type === "income" ? "text-emerald-600" : "text-red-500"}`}>
                        {r.type === "income" ? "+" : "-"}{formatCurrency(r.amount)}
                      </p>
                      <p className={`text-xs ${
                        isOverdue && r.isActive ? "text-amber-500 font-medium"
                        : isDueToday && r.isActive ? "text-blue-500 font-medium"
                        : "text-muted-foreground"
                      }`}>
                        {isDueToday && r.isActive
                          ? "Aujourd'hui"
                          : `Prochaine : ${formatDate(r.nextDue)}`}
                        {isOverdue && r.isActive ? ` ⚠ J+${Math.abs(daysUntilDue)}` : ""}
                      </p>
                      {r.lastApplied && (
                        <p className="text-xs text-muted-foreground">Appliqué : {formatDate(r.lastApplied)}</p>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => { setEditingRecurring(r); setShowRecurringDialog(true); }}
                        className="p-1.5 rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-foreground" title="Modifier">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button onClick={() => handleToggleRecurring(r.id, !r.isActive)}
                        className="p-1.5 rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-foreground"
                        title={r.isActive ? "Mettre en pause" : "Activer"}>
                        {r.isActive ? <PauseCircle className="h-4 w-4" /> : <PlayCircle className="h-4 w-4" />}
                      </button>
                      {confirmDeleteRecurringId === r.id ? (
                        <button onClick={() => handleDeleteRecurring(r.id)}
                          className="px-2 py-0.5 rounded text-xs font-medium bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors">
                          Confirmer
                        </button>
                      ) : (
                        <button onClick={() => handleDeleteRecurring(r.id)}
                          className="p-1.5 rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-red-500" title="Supprimer">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>

      <AccountDialog
        open={showAccountDialog}
        onOpenChange={(open) => { setShowAccountDialog(open); if (!open) setEditingAccount(null); }}
        initialData={editingAccount ?? undefined}
        onSuccess={() => { loadData(); setShowAccountDialog(false); setEditingAccount(null); }}
      />

      <TransactionDialog
        open={showTransactionDialog}
        onOpenChange={(open) => { setShowTransactionDialog(open); if (!open) setEditingTransaction(null); }}
        accounts={accounts}
        categories={EXPENSE_CATEGORIES}
        incomeCategories={INCOME_CATEGORIES}
        initialData={editingTransaction ?? undefined}
        onSuccess={() => { loadData(); setShowTransactionDialog(false); setEditingTransaction(null); }}
      />

      <BudgetDialog
        open={showBudgetDialog}
        onOpenChange={(open) => { setShowBudgetDialog(open); if (!open) setEditingBudget(null); }}
        initialData={editingBudget ?? undefined}
        onSuccess={() => { loadData(); setShowBudgetDialog(false); setEditingBudget(null); }}
      />

      <RecurringDialog
        open={showRecurringDialog}
        onOpenChange={(open) => { setShowRecurringDialog(open); if (!open) setEditingRecurring(null); }}
        accounts={accounts}
        categories={EXPENSE_CATEGORIES}
        incomeCategories={INCOME_CATEGORIES}
        initialData={editingRecurring ? {
          id:          editingRecurring.id,
          type:        editingRecurring.type,
          amount:      editingRecurring.amount,
          description: editingRecurring.description,
          category:    editingRecurring.category,
          frequency:   editingRecurring.frequency,
          nextDue:     editingRecurring.nextDue,
          accountId:   editingRecurring.account.id,
        } : undefined}
        onSuccess={() => { loadData(); setShowRecurringDialog(false); setEditingRecurring(null); }}
      />

      <ImportDialog
        open={showImportDialog}
        onOpenChange={setShowImportDialog}
        accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
        onSuccess={() => { loadData(); setShowImportDialog(false); }}
      />
    </div>
  );
}
