import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const now = new Date();

  const [accounts, allTxs, allInvestTxs] = await Promise.all([
    prisma.account.findMany({ where: { isArchived: false }, select: { balance: true } }),
    prisma.transaction.findMany({ select: { type: true, amount: true, date: true } }),
    prisma.investmentTransaction.findMany({ select: { type: true, quantity: true, price: true, fees: true, date: true } }),
  ]);

  const currentAccountBalance = accounts.reduce((s, a) => s + a.balance, 0);

  const months: Date[] = [];
  for (let i = 11; i >= 0; i--) {
    months.push(new Date(now.getFullYear(), now.getMonth() - i, 1));
  }

  const result = months.map((monthStart) => {
    const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0, 23, 59, 59, 999);

    // Account balance at end of month: current balance minus transactions that happened AFTER this month
    const deltaAfter = allTxs
      .filter((tx) => new Date(tx.date) > monthEnd)
      .reduce((sum, tx) => {
        if (tx.type === "income")  return sum - tx.amount;
        if (tx.type === "expense") return sum + tx.amount;
        return sum;
      }, 0);
    const comptes = currentAccountBalance + deltaAfter;

    // Investment cost basis at end of month
    const investissements = allInvestTxs
      .filter((tx) => new Date(tx.date) <= monthEnd)
      .reduce((sum, tx) => {
        const amount = tx.quantity * tx.price + tx.fees;
        if (tx.type === "buy")  return sum + amount;
        if (tx.type === "sell") return sum - amount;
        return sum;
      }, 0);

    const comptesValue = Math.round(Math.max(0, comptes));
    const investValue  = Math.round(Math.max(0, investissements));
    return {
      month: new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit" }).format(monthStart),
      comptes:         comptesValue,
      investissements: investValue,
      total:           comptesValue + investValue,
    };
  });

  return NextResponse.json(result);
}
