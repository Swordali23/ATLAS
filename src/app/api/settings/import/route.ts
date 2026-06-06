import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

interface BackupAccount {
  id: string; name: string; type: string; balance: number;
  currency: string; color: string; icon: string; isArchived: boolean;
}
interface BackupTransaction {
  id: string; accountId: string; toAccountId?: string | null; type: string;
  amount: number; description: string; category: string; date: string; notes?: string;
}
interface BackupBudget {
  id: string; name: string; monthlyLimit: number; color: string; icon: string;
}
interface BackupRecurring {
  id: string; accountId: string; type: string; amount: number; description: string;
  category?: string; frequency: string; startDate: string; nextDue: string;
  lastApplied?: string | null; isActive: boolean; notes?: string;
}
interface BackupGoal {
  id: string; name: string; targetAmount: number; currentAmount: number;
  deadline?: string | null; color: string; icon: string; accountId?: string | null;
}
interface BackupHolding {
  id: string; portfolioId: string; symbol: string; name: string;
  quantity: number; averagePrice: number; currency: string; assetType: string;
}
interface BackupPortfolio {
  id: string; name: string; type: string; description?: string;
  currency: string; color: string; isArchived: boolean;
  holdings: BackupHolding[];
  assuranceVie?: {
    assureur: string; dateOuverture: string; versementsTotal: number;
    valeurRachat: number; tauxRendement?: number | null; typeFond: string; fraisGestion: number;
  } | null;
}
interface BackupData {
  version?: string;
  accounts?: BackupAccount[];
  transactions?: BackupTransaction[];
  budgets?: BackupBudget[];
  recurring?: BackupRecurring[];
  goals?: BackupGoal[];
  portfolios?: BackupPortfolio[];
}

export async function POST(request: Request) {
  try {
    const body: BackupData = await request.json();

    const accountIdMap: Record<string, string>   = {};
    const portfolioIdMap: Record<string, string> = {};
    const counts = { accounts: 0, transactions: 0, budgets: 0, recurring: 0, goals: 0, portfolios: 0, holdings: 0 };

    await prisma.$transaction(async (tx) => {
      // 1. Accounts
      for (const a of body.accounts ?? []) {
        const created = await tx.account.create({
          data: {
            name: a.name, type: a.type, balance: a.balance,
            currency: a.currency, color: a.color, icon: a.icon,
            isArchived: a.isArchived ?? false,
          },
        });
        accountIdMap[a.id] = created.id;
        counts.accounts++;
      }

      // 2. Transactions (requires accountIdMap)
      for (const t of body.transactions ?? []) {
        const newAccountId = accountIdMap[t.accountId];
        if (!newAccountId) continue; // skip orphaned transactions
        await tx.transaction.create({
          data: {
            accountId: newAccountId,
            toAccountId: t.toAccountId ? (accountIdMap[t.toAccountId] ?? null) : null,
            type: t.type, amount: t.amount,
            description: t.description, category: t.category,
            date: new Date(t.date), notes: t.notes ?? null,
          },
        });
        counts.transactions++;
      }

      // 3. Budgets
      for (const b of body.budgets ?? []) {
        await tx.budgetCategory.create({
          data: { name: b.name, monthlyLimit: b.monthlyLimit, color: b.color, icon: b.icon ?? "tag" },
        });
        counts.budgets++;
      }

      // 4. Recurring transactions
      for (const r of body.recurring ?? []) {
        const newAccountId = accountIdMap[r.accountId];
        if (!newAccountId) continue;
        await tx.recurringTransaction.create({
          data: {
            accountId: newAccountId, type: r.type, amount: r.amount,
            description: r.description, category: r.category ?? null,
            frequency: r.frequency, startDate: new Date(r.startDate),
            nextDue: new Date(r.nextDue),
            lastApplied: r.lastApplied ? new Date(r.lastApplied) : null,
            isActive: r.isActive, notes: r.notes ?? null,
          },
        });
        counts.recurring++;
      }

      // 5. Goals
      for (const g of body.goals ?? []) {
        await tx.savingsGoal.create({
          data: {
            name: g.name, targetAmount: g.targetAmount, currentAmount: g.currentAmount,
            deadline: g.deadline ? new Date(g.deadline) : null,
            color: g.color, icon: g.icon ?? "target",
            accountId: g.accountId ? (accountIdMap[g.accountId] ?? null) : null,
          },
        });
        counts.goals++;
      }

      // 6. Portfolios + holdings + assurance vie
      for (const p of body.portfolios ?? []) {
        const created = await tx.portfolio.create({
          data: {
            name: p.name, type: p.type, description: p.description ?? null,
            currency: p.currency, color: p.color, isArchived: p.isArchived ?? false,
          },
        });
        portfolioIdMap[p.id] = created.id;
        counts.portfolios++;

        for (const h of p.holdings ?? []) {
          try {
            await tx.holding.create({
              data: {
                portfolioId: created.id, symbol: h.symbol, name: h.name,
                quantity: h.quantity, averagePrice: h.averagePrice,
                currency: h.currency, assetType: h.assetType,
              },
            });
            counts.holdings++;
          } catch { /* skip duplicate symbol in same portfolio */ }
        }

        if (p.assuranceVie) {
          await tx.assuranceVie.create({
            data: {
              portfolioId: created.id,
              assureur: p.assuranceVie.assureur,
              dateOuverture: new Date(p.assuranceVie.dateOuverture),
              versementsTotal: p.assuranceVie.versementsTotal,
              valeurRachat: p.assuranceVie.valeurRachat,
              tauxRendement: p.assuranceVie.tauxRendement ?? null,
              typeFond: p.assuranceVie.typeFond,
              fraisGestion: p.assuranceVie.fraisGestion,
            },
          });
        }
      }
    }, { timeout: 30000 });

    return NextResponse.json({ success: true, counts });
  } catch (e) {
    console.error("Import error:", e);
    return NextResponse.json({ error: "Erreur lors de l'import" }, { status: 500 });
  }
}
