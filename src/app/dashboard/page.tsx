"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Wallet, TrendingUp, TrendingDown, ArrowUpCircle, ArrowDownCircle, PiggyBank, Plus, Pencil, Trash2, RepeatIcon, ArrowRight, Check, Eye, EyeOff,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell,
} from "recharts";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency, formatDate } from "@/lib/utils";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import { GoalDialog } from "@/components/finances/goal-dialog";
import { DownloadPDFButton } from "@/components/pdf/download-button";

interface RecentTx {
  id: string;
  type: string;
  amount: number;
  description: string;
  category: string;
  date: string;
  accountId: string;
  toAccountId?: string | null;
  account: { name: string };
}

interface PatrimoinePoint {
  month: string;
  comptes: number;
  investissements: number;
  total: number;
}

interface SavingsGoal {
  id: string; name: string; targetAmount: number; currentAmount: number;
  deadline: string | null; color: string; icon: string; accountId: string | null;
  account: { id: string; name: string; balance: number } | null;
}

interface AccountSummary { id: string; name: string }

interface BudgetAlert {
  name: string;
  spent: number;
  limit: number;
  color: string;
  pct: number;
}

interface RecurringItem {
  id: string;
  type: "income" | "expense";
  amount: number;
  description: string;
  nextDue: string;
  isActive: boolean;
  account: { name: string };
}

const GOAL_ICON_MAP: Record<string, string> = {
  target: "🎯", home: "🏠", car: "🚗", vacation: "✈️",
  education: "🎓", emergency: "🛡️", retire: "🌅", gift: "🎁",
};

const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#0ea5e9"];

export default function DashboardPage() {
  const [stats, setStats] = useState({
    totalBalance: 0, totalInvested: 0,
    monthlyIncome: 0, monthlyExpenses: 0, savings: 0,
  });
  const [recentTransactions, setRecentTransactions] = useState<RecentTx[]>([]);
  const [monthlyData, setMonthlyData]   = useState<{ month: string; revenus: number; dépenses: number }[]>([]);
  const [categoryData, setCategoryData] = useState<{ name: string; value: number }[]>([]);
  const [patrimoineData, setPatrimoineData] = useState<PatrimoinePoint[]>([]);
  const [goals, setGoals]               = useState<SavingsGoal[]>([]);
  const [accounts, setAccounts]         = useState<AccountSummary[]>([]);
  const [avgMonthlySavings, setAvgMonthlySavings] = useState(0);
  const [upcomingRecurring, setUpcomingRecurring] = useState<RecurringItem[]>([]);
  const [budgetAlerts, setBudgetAlerts]           = useState<BudgetAlert[]>([]);
  const [showGoalDialog, setShowGoalDialog]           = useState(false);
  const [editingGoal, setEditingGoal]                 = useState<SavingsGoal | null>(null);
  const [confirmDeleteGoalId, setConfirmDeleteGoalId] = useState<string | null>(null);
  const [quickDepositGoalId, setQuickDepositGoalId]   = useState<string | null>(null);
  const [quickDepositAmt, setQuickDepositAmt]         = useState("");
  const [loading, setLoading] = useState(true);
  const { privacy, toggle: togglePrivacy } = usePrivacyMode();

  const fmt = (v: number) => privacy ? "••••" : formatCurrency(v);
  const fmtTooltip = (value: unknown) => typeof value === "number" ? fmt(value) : String(value);

  const now = new Date();

  const loadDashboard = useCallback(async () => {
    try {
      const currentMonth = now.getMonth() + 1;
      const currentYear  = now.getFullYear();

      const [accountsRes, txRes, portfoliosRes, patrimoineRes, goalsRes, recurringRes, budgetsRes] = await Promise.all([
        fetch("/api/accounts"),
        fetch(`/api/transactions?month=${currentMonth}&year=${currentYear}&limit=200`),
        fetch("/api/portfolios"),
        fetch("/api/dashboard/patrimoine"),
        fetch("/api/goals"),
        fetch("/api/recurring"),
        fetch("/api/budgets"),
      ]);

      const [accountsData, txs, portfolios, patrimoine, goalsData, recurringData, budgetsData] = await Promise.all([
        accountsRes.json(), txRes.json(), portfoliosRes.json(), patrimoineRes.json(), goalsRes.json(), recurringRes.json(), budgetsRes.json(),
      ]);

      const totalBalance   = accountsData.reduce((s: number, a: { balance: number }) => s + a.balance, 0);
      const monthlyIncome  = txs.filter((t: RecentTx) => t.type === "income").reduce((s: number, t: RecentTx) => s + t.amount, 0);
      const monthlyExpenses= txs.filter((t: RecentTx) => t.type === "expense").reduce((s: number, t: RecentTx) => s + t.amount, 0);
      const totalInvested  = portfolios.reduce(
        (ps: number, p: { holdings: { quantity: number; averagePrice: number }[] }) =>
          ps + p.holdings.reduce((hs: number, h) => hs + h.quantity * h.averagePrice, 0), 0
      );

      setStats({ totalBalance, totalInvested, monthlyIncome, monthlyExpenses, savings: monthlyIncome - monthlyExpenses });
      setRecentTransactions(txs.slice(0, 8));
      setPatrimoineData(patrimoine);
      setGoals(goalsData);
      setAccounts(accountsData.map((a: { id: string; name: string }) => ({ id: a.id, name: a.name })));

      const in7Days = new Date(now); in7Days.setDate(in7Days.getDate() + 7);
      const upcoming = (recurringData as RecurringItem[])
        .filter((r) => r.isActive && new Date(r.nextDue) <= in7Days)
        .sort((a, b) => new Date(a.nextDue).getTime() - new Date(b.nextDue).getTime())
        .slice(0, 5);
      setUpcomingRecurring(upcoming);

      // Budget alerts: compute spending vs limit for current month
      if (Array.isArray(budgetsData) && budgetsData.length > 0) {
        const alerts: BudgetAlert[] = [];
        for (const budget of budgetsData as { name: string; monthlyLimit: number; color: string }[]) {
          const spent = (txs as RecentTx[])
            .filter((t) => t.type === "expense" && t.category === budget.name)
            .reduce((s, t) => s + t.amount, 0);
          const pct = budget.monthlyLimit > 0 ? (spent / budget.monthlyLimit) * 100 : 0;
          if (pct >= 80) {
            alerts.push({ name: budget.name, spent, limit: budget.monthlyLimit, color: budget.color, pct });
          }
        }
        setBudgetAlerts(alerts.sort((a, b) => b.pct - a.pct));
      }

      const catMap: Record<string, number> = {};
      txs.filter((t: RecentTx) => t.type === "expense")
         .forEach((t: RecentTx) => { catMap[t.category] = (catMap[t.category] || 0) + t.amount; });
      setCategoryData(Object.entries(catMap).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, value]) => ({ name, value })));

      const months = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(currentYear, currentMonth - 1 - i, 1);
        months.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
      }
      const monthlyResults = await Promise.all(
        months.map(({ year, month }) =>
          fetch(`/api/transactions?month=${month}&year=${year}&limit=500`)
            .then((r) => r.json())
            .then((data: RecentTx[]) => ({
              month: new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(new Date(year, month - 1)),
              revenus:  data.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0),
              dépenses: data.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0),
            }))
        )
      );
      setMonthlyData(monthlyResults);

      // Épargne moyenne sur les 3 derniers mois (pour projection objectifs)
      const last3 = monthlyResults.slice(-3);
      const avgSavings = last3.length > 0
        ? last3.reduce((s, m) => s + (m.revenus - m.dépenses), 0) / last3.length
        : 0;
      setAvgMonthlySavings(avgSavings);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const handleQuickDeposit = async (goal: SavingsGoal) => {
    const amount = parseFloat(quickDepositAmt);
    if (!amount || amount <= 0) { toast.error("Montant invalide"); return; }
    await fetch(`/api/goals/${goal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentAmount: goal.currentAmount + amount }),
    });
    toast.success(`+${formatCurrency(amount)} ajouté à "${goal.name}"`);
    setQuickDepositGoalId(null);
    setQuickDepositAmt("");
    loadDashboard();
  };

  const totalPatrimoine = stats.totalBalance + stats.totalInvested;

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="space-y-2">
            <div className="h-7 w-32 rounded-lg bg-muted animate-pulse" />
            <div className="h-4 w-64 rounded bg-muted animate-pulse" />
          </div>
          <div className="h-8 w-28 rounded-lg bg-muted animate-pulse" />
        </div>
        {/* KPI cards */}
        <div className="grid grid-cols-5 gap-4">
          {[1,2,3,4,5].map((i) => (
            <div key={i} className="rounded-xl border border-border p-5 space-y-3">
              <div className="flex justify-between">
                <div className="h-3 w-20 rounded bg-muted animate-pulse" />
                <div className="h-4 w-4 rounded bg-muted animate-pulse" />
              </div>
              <div className="h-6 w-24 rounded bg-muted animate-pulse" />
            </div>
          ))}
        </div>
        {/* Patrimoine chart */}
        <div className="rounded-xl border border-border p-6 space-y-4">
          <div className="h-4 w-48 rounded bg-muted animate-pulse" />
          <div className="h-48 w-full rounded-lg bg-muted animate-pulse" />
        </div>
        {/* Revenus/dépenses + catégories */}
        <div className="grid grid-cols-2 gap-4">
          {[1,2].map((i) => (
            <div key={i} className="rounded-xl border border-border p-6 space-y-4">
              <div className="h-4 w-36 rounded bg-muted animate-pulse" />
              <div className="h-40 w-full rounded-lg bg-muted animate-pulse" />
            </div>
          ))}
        </div>
        {/* Prochaines échéances */}
        <div className="rounded-xl border border-border p-5 space-y-3">
          <div className="h-4 w-56 rounded bg-muted animate-pulse" />
          {[1,2,3].map((i) => (
            <div key={i} className="flex items-center justify-between py-2 border-b border-border/50 last:border-0">
              <div className="flex items-center gap-3">
                <div className="h-7 w-7 rounded-full bg-muted animate-pulse" />
                <div className="space-y-1.5">
                  <div className="h-3 w-32 rounded bg-muted animate-pulse" />
                  <div className="h-2.5 w-24 rounded bg-muted animate-pulse" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-5 w-14 rounded-full bg-muted animate-pulse" />
                <div className="h-4 w-16 rounded bg-muted animate-pulse" />
              </div>
            </div>
          ))}
        </div>
        {/* Transactions récentes */}
        <div className="rounded-xl border border-border overflow-hidden">
          <div className="p-4 border-b border-border">
            <div className="h-4 w-40 rounded bg-muted animate-pulse" />
          </div>
          <div className="divide-y divide-border">
            {[1,2,3,4,5].map((i) => (
              <div key={i} className="flex items-center gap-4 p-4">
                <div className="h-9 w-9 rounded-full bg-muted animate-pulse" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-40 rounded bg-muted animate-pulse" />
                  <div className="h-3 w-24 rounded bg-muted animate-pulse" />
                </div>
                <div className="h-4 w-20 rounded bg-muted animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const lastMonthPatrimoine = patrimoineData.length >= 2 ? patrimoineData[patrimoineData.length - 2].total : 0;
  const patrimoineChange    = totalPatrimoine - lastMonthPatrimoine;
  const patrimoineChangePct = lastMonthPatrimoine > 0 ? (patrimoineChange / lastMonthPatrimoine) * 100 : null;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-wide">Patrimoine net</p>
          <div className="flex items-end gap-3 mt-1">
            <h1 className="text-4xl font-bold tabular-nums">{fmt(totalPatrimoine)}</h1>
            {patrimoineChangePct !== null && (
              <div className={`flex items-center gap-1 mb-1 text-sm font-semibold ${
                patrimoineChange >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"
              }`}>
                {patrimoineChange >= 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                <span>{patrimoineChange >= 0 ? "+" : ""}{fmt(patrimoineChange)}</span>
                <span className="opacity-70 font-normal">({patrimoineChange >= 0 ? "+" : ""}{Math.round(patrimoineChangePct)}% ce mois)</span>
              </div>
            )}
          </div>
          <p className="text-muted-foreground text-xs mt-1">
            {fmt(stats.totalBalance)} en liquidités · {fmt(stats.totalInvested)} investis
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={togglePrivacy}
            title={privacy ? "Afficher les montants" : "Masquer les montants"}
            className="text-muted-foreground"
          >
            {privacy ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </Button>
          <DownloadPDFButton />
        </div>
      </div>

      {/* KPI cards */}
      {(() => {
        const prevMonth = monthlyData.length >= 2 ? monthlyData[monthlyData.length - 2] : null;
        const incomeTrend  = prevMonth && prevMonth.revenus > 0
          ? ((stats.monthlyIncome - prevMonth.revenus) / prevMonth.revenus) * 100 : null;
        const expenseTrend = prevMonth && prevMonth.dépenses > 0
          ? ((stats.monthlyExpenses - prevMonth.dépenses) / prevMonth.dépenses) * 100 : null;
        const trendLabel = (pct: number | null) =>
          pct === null ? null : `${pct >= 0 ? "+" : ""}${Math.round(pct)}% vs mois préc.`;
        return (
      <div className="grid grid-cols-5 gap-4">
        {[
          { label: "Solde bancaire",   value: stats.totalBalance,    icon: <Wallet className="h-5 w-5" />,          color: "text-blue-600",    sub: null,                            trendOk: null },
          { label: "Investissements",  value: stats.totalInvested,   icon: <TrendingUp className="h-5 w-5" />,      color: "text-emerald-600", sub: null,                            trendOk: null },
          { label: "Revenus du mois",  value: stats.monthlyIncome,   icon: <ArrowUpCircle className="h-5 w-5" />,   color: "text-emerald-600", sub: trendLabel(incomeTrend),         trendOk: incomeTrend !== null ? incomeTrend >= 0 : null },
          { label: "Dépenses du mois", value: stats.monthlyExpenses, icon: <ArrowDownCircle className="h-5 w-5" />, color: "text-red-500",     sub: trendLabel(expenseTrend),        trendOk: expenseTrend !== null ? expenseTrend <= 0 : null },
          {
            label: "Épargne du mois",
            value: stats.savings,
            icon:  <PiggyBank className="h-5 w-5" />,
            color: stats.savings >= 0 ? "text-emerald-600" : "text-red-500",
            sub:   stats.monthlyIncome > 0
              ? `${Math.round((stats.savings / stats.monthlyIncome) * 100)}% des revenus`
              : null,
            trendOk: null,
          },
        ].map((card) => (
          <Card key={card.label}>
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs text-muted-foreground">{card.label}</p>
                <div className={`${card.color} opacity-70`}>{card.icon}</div>
              </div>
              <p className={`text-xl font-bold ${card.color}`}>{fmt(card.value)}</p>
              {card.sub && (
                <p className={`text-xs mt-1 ${
                  card.trendOk === null ? "text-muted-foreground"
                  : card.trendOk ? "text-emerald-600 dark:text-emerald-400"
                  : "text-red-500"
                }`}>{card.sub}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
        );
      })()}

      {/* Patrimoine total chart */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Patrimoine total (12 mois)</CardTitle>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded bg-primary inline-block" /> Total : {fmt(totalPatrimoine)}</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded bg-blue-400 inline-block" /> Comptes</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded bg-emerald-500 inline-block" /> Investi</span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={patrimoineData}>
              <defs>
                <linearGradient id="gTotal"  x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#6366f1" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gComptes" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#60a5fa" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#60a5fa" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gInvesti" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#10b981" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => privacy ? "" : `${Math.round(v / 1000)}k€`} />
              <Tooltip
                formatter={(value, name) => [
                  fmtTooltip(value),
                  name === "total" ? "Patrimoine total" : name === "comptes" ? "Comptes" : "Investissements",
                ]}
                contentStyle={{ backgroundColor: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: "8px" }}
              />
              <Area type="monotone" dataKey="total"          stroke="#6366f1" strokeWidth={2.5} fill="url(#gTotal)" />
              <Area type="monotone" dataKey="comptes"        stroke="#60a5fa" strokeWidth={1.5} fill="url(#gComptes)" strokeDasharray="4 2" />
              <Area type="monotone" dataKey="investissements" stroke="#10b981" strokeWidth={1.5} fill="url(#gInvesti)" strokeDasharray="4 2" />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Monthly + Pie */}
      <div className="grid grid-cols-3 gap-4">
        <Card className="col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Revenus vs Dépenses (6 mois)</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={monthlyData}>
                <defs>
                  <linearGradient id="colorRevenus" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#10b981" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorDepenses" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#ef4444" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => privacy ? "" : `${v}€`} />
                <Tooltip
                  formatter={(value) => fmtTooltip(value)}
                  contentStyle={{ backgroundColor: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: "8px" }}
                />
                <Area type="monotone" dataKey="revenus"  stroke="#10b981" strokeWidth={2} fill="url(#colorRevenus)" />
                <Area type="monotone" dataKey="dépenses" stroke="#ef4444" strokeWidth={2} fill="url(#colorDepenses)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Dépenses par catégorie</CardTitle>
          </CardHeader>
          <CardContent>
            {categoryData.length === 0 ? (
              <div className="flex items-center justify-center h-[220px] text-muted-foreground text-sm">Aucune dépense ce mois</div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height={150}>
                  <PieChart>
                    <Pie data={categoryData} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={2} dataKey="value">
                      {categoryData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v) => fmtTooltip(v)} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-1.5 mt-2">
                  {categoryData.map((cat, i) => (
                    <div key={cat.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <div className="h-2 w-2 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                        <span className="text-muted-foreground">{cat.name}</span>
                      </div>
                      <span className="font-medium">{fmt(cat.value)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Objectifs d'épargne */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Objectifs d&apos;épargne</CardTitle>
            <Button size="sm" variant="outline" onClick={() => { setEditingGoal(null); setShowGoalDialog(true); }}>
              <Plus className="h-3.5 w-3.5" />Ajouter
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {goals.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-muted-foreground mb-3">Aucun objectif défini. Commencez par en créer un.</p>
              <Button size="sm" variant="outline" onClick={() => { setEditingGoal(null); setShowGoalDialog(true); }}>
                <Plus className="h-3.5 w-3.5" />Créer un objectif
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {goals.map((goal) => {
                const effective = goal.account ? goal.account.balance : goal.currentAmount;
                const pct = goal.targetAmount > 0 ? Math.min((effective / goal.targetAmount) * 100, 100) : 0;
                const remaining = Math.max(goal.targetAmount - effective, 0);
                const monthsToGoal = avgMonthlySavings > 0 && remaining > 0
                  ? Math.ceil(remaining / avgMonthlySavings) : null;
                const deadlineDate = goal.deadline ? new Date(goal.deadline) : null;
                const deadlineLabel = deadlineDate
                  ? deadlineDate.toLocaleDateString("fr-FR", { month: "short", year: "numeric" }) : null;
                return (
                  <div key={goal.id} className="group p-4 rounded-xl border border-border hover:border-primary/30 transition-colors">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{GOAL_ICON_MAP[goal.icon] ?? "🎯"}</span>
                        <div>
                          <p className="text-sm font-semibold leading-tight">{goal.name}</p>
                          {goal.account && <p className="text-xs text-muted-foreground">{goal.account.name}</p>}
                        </div>
                      </div>
                      <div className="opacity-0 group-hover:opacity-100 flex gap-1 transition-all">
                        {!goal.account && pct < 100 && (
                          <button onClick={() => { setQuickDepositGoalId(goal.id); setQuickDepositAmt(""); }}
                            className="p-1 rounded text-muted-foreground hover:text-emerald-600 hover:bg-accent transition-colors" title="Ajouter des fonds">
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button onClick={() => { setEditingGoal(goal); setShowGoalDialog(true); }}
                          className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent transition-colors">
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {confirmDeleteGoalId === goal.id ? (
                          <button onClick={async () => {
                            setConfirmDeleteGoalId(null);
                            await fetch(`/api/goals/${goal.id}`, { method: "DELETE" });
                            setGoals((g) => g.filter((x) => x.id !== goal.id));
                          }} className="px-2 py-0.5 rounded text-xs font-medium bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors">
                            Confirmer
                          </button>
                        ) : (
                          <button onClick={() => setConfirmDeleteGoalId(goal.id)}
                            className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-accent transition-colors">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${pct}%`, backgroundColor: goal.color }} />
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">{fmt(effective)} / {fmt(goal.targetAmount)}</span>
                        <span className="font-semibold" style={{ color: goal.color }}>{Math.round(pct)}%</span>
                      </div>
                      {pct < 100 && (
                        <p className="text-xs text-muted-foreground">
                          {monthsToGoal !== null
                            ? `Atteint dans ≈ ${monthsToGoal} mois à votre rythme actuel`
                            : deadlineLabel ? `Échéance : ${deadlineLabel}` : `Il manque ${fmt(remaining)}`}
                        </p>
                      )}
                      {pct >= 100 && (
                        <p className="text-xs font-medium text-emerald-600">✓ Objectif atteint !</p>
                      )}
                      {quickDepositGoalId === goal.id && (
                        <form className="flex gap-1.5 mt-2" onSubmit={(e) => { e.preventDefault(); handleQuickDeposit(goal); }}>
                          <Input
                            type="number" step="0.01" min="0.01" placeholder="Montant €"
                            value={quickDepositAmt} onChange={(e) => setQuickDepositAmt(e.target.value)}
                            className="h-7 text-xs" autoFocus
                          />
                          <button type="submit"
                            className="px-2 py-1 rounded bg-emerald-600 text-white text-xs hover:bg-emerald-700 transition-colors flex items-center gap-1">
                            <Check className="h-3 w-3" />
                          </button>
                          <button type="button" onClick={() => setQuickDepositGoalId(null)}
                            className="px-2 py-1 rounded border border-border text-xs text-muted-foreground hover:bg-accent transition-colors">
                            ✕
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Budget alerts */}
      {budgetAlerts.length > 0 && (
        <Card className="border-amber-200 dark:border-amber-800/40">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <span className="text-amber-500">⚠</span> Alertes budget ce mois
              </CardTitle>
              <Link href="/finances" className="text-xs text-primary hover:underline">Gérer les budgets →</Link>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {budgetAlerts.map((alert) => {
                const isOver = alert.pct > 100;
                return (
                  <div key={alert.name}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium">{alert.name}</span>
                      <span className={`text-xs font-semibold ${isOver ? "text-red-500" : "text-amber-500"}`}>
                        {fmt(alert.spent)} / {fmt(alert.limit)}
                        {" "}<span className="opacity-70">({Math.round(alert.pct)}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${isOver ? "bg-red-500" : "bg-amber-400"}`}
                        style={{ width: `${Math.min(alert.pct, 100)}%` }}
                      />
                    </div>
                    {isOver && (
                      <p className="text-xs text-red-500 mt-0.5">
                        Dépassement de {fmt(alert.spent - alert.limit)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Upcoming recurring */}
      {upcomingRecurring.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><RepeatIcon className="h-4 w-4 text-primary" />Prochaines échéances (7 jours)</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {upcomingRecurring.map((r) => {
                const daysLeft = Math.ceil((new Date(r.nextDue).getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
                const isOverdue = daysLeft < 0;
                const isDueToday = daysLeft === 0;
                return (
                  <div key={r.id} className="flex items-center justify-between py-2 border-b border-border/50 last:border-0">
                    <div className="flex items-center gap-3">
                      <div className={`p-1.5 rounded-full ${r.type === "income" ? "bg-emerald-100 dark:bg-emerald-900/30" : "bg-red-100 dark:bg-red-900/30"}`}>
                        {r.type === "income" ? <ArrowUpCircle className="h-3.5 w-3.5 text-emerald-600" /> : <ArrowDownCircle className="h-3.5 w-3.5 text-red-500" />}
                      </div>
                      <div>
                        <p className="text-sm font-medium">{r.description}</p>
                        <p className="text-xs text-muted-foreground">{r.account.name} · {new Date(r.nextDue).toLocaleDateString("fr-FR")}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        isOverdue ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                        : isDueToday ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                        : "bg-muted text-muted-foreground"
                      }`}>
                        {isOverdue ? `En retard (J+${Math.abs(daysLeft)})` : isDueToday ? "Aujourd'hui" : `J-${daysLeft}`}
                      </span>
                      <span className={`text-sm font-semibold ${r.type === "income" ? "text-emerald-600" : "text-red-500"}`}>
                        {r.type === "income" ? "+" : "-"}{fmt(r.amount)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent transactions */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Transactions récentes</CardTitle>
            <Link href="/finances" className="text-xs text-primary hover:underline">Voir toutes →</Link>
          </div>
        </CardHeader>
        <CardContent>
          {recentTransactions.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">Aucune transaction ce mois</p>
          ) : (
            <div className="space-y-2">
              {recentTransactions.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between py-2 border-b border-border/50 last:border-0">
                  <div className="flex items-center gap-3">
                    <div className={`p-1.5 rounded-full ${
                      tx.type === "income" ? "bg-emerald-100 dark:bg-emerald-900/30"
                      : tx.type === "transfer" ? "bg-blue-100 dark:bg-blue-900/30"
                      : "bg-red-100 dark:bg-red-900/30"
                    }`}>
                      {tx.type === "income" ? <ArrowUpCircle className="h-3.5 w-3.5 text-emerald-600" />
                        : tx.type === "transfer" ? <ArrowRight className="h-3.5 w-3.5 text-blue-500" />
                        : <ArrowDownCircle className="h-3.5 w-3.5 text-red-500" />}
                    </div>
                    <div>
                      <p className="text-sm font-medium">{tx.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {tx.type === "transfer" ? (
                          <>
                            {tx.account.name}
                            {tx.toAccountId && accounts.find((a) => a.id === tx.toAccountId) && (
                              <> → {accounts.find((a) => a.id === tx.toAccountId)!.name}</>
                            )}
                          </>
                        ) : tx.category} · {tx.type !== "transfer" && <>{tx.account.name} · </>}{formatDate(tx.date)}
                      </p>
                    </div>
                  </div>
                  <span className={`text-sm font-semibold ${
                    tx.type === "income" ? "text-emerald-600"
                    : tx.type === "transfer" ? "text-blue-500"
                    : "text-red-500"
                  }`}>
                    {tx.type === "income" ? "+" : tx.type === "transfer" ? "" : "-"}{fmt(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      <GoalDialog
        open={showGoalDialog}
        onOpenChange={setShowGoalDialog}
        accounts={accounts}
        initialData={editingGoal ?? undefined}
        onSuccess={() => { setShowGoalDialog(false); setEditingGoal(null); loadDashboard(); }}
      />
    </div>
  );
}
