import { describe, expect, it } from "vitest";
import { advice, diversification, regionOf } from "@/lib/analysis";
import { budgetChanges, budgetFor, budgetState, carryOver, daysLeft, monthProgress, nextChange, suggestBudget } from "@/lib/budget";
import { addMonthsToDay, formatPeriod, isValidDay, monthRange, monthTicks } from "@/lib/dates";
import { monthlyNeed, shareBalances } from "@/lib/goals";
import { applyOperation, lifeInsurance, revertOperation } from "@/lib/holdings";
import { borrowable, loanStatus, monthlyPayment, schedule } from "@/lib/loans";
import { parseAmount, parseAmountExpression, round2, sum } from "@/lib/money";
import { monthsToGoal, project, requiredMonthly } from "@/lib/projection";
import { detectRecurring, dueDates, forecast, nextDue, pendingDates, resumeOn, type Occurrence } from "@/lib/recurring";
import { asSaving, asSpending, biggestExpenses, byCategory, cumulative, isCovered, previousPeriod, samePoint, totals, type ReportTx, trend, categoryMonths, joinSplits } from "@/lib/report";

describe("budget", () => {
  const lines = [{ month: "2026-03", amount: 300 }, { month: "2026-06", amount: 400 }];
  it("suit la dernière ligne en vigueur, et la première pour le passé", () => {
    expect(["2026-01", "2026-03", "2026-05", "2026-06", "2027-01"].map((m) => budgetFor(lines, m))).toEqual([300, 300, 300, 400, 400]);
  });
  const apply = (l: typeof lines, m: string, a: number, scope: "from" | "only") => { const map = new Map(l.map((x) => [x.month, x.amount])); for (const c of budgetChanges(l, m, a, scope)) map.set(c.month, c.amount); return [...map].map(([month, amount]) => ({ month, amount })); };
  it("« seulement ce mois » ne déborde ni avant ni après", () => {
    const next = apply(lines, "2026-04", 999, "only");
    expect(["2026-02", "2026-03", "2026-04", "2026-05", "2026-06"].map((m) => budgetFor(next, m))).toEqual([300, 300, 999, 300, 400]);
    const first = apply([], "2026-04", 50, "only");
    expect(["2026-03", "2026-04", "2026-05"].map((m) => budgetFor(first, m))).toEqual([0, 50, 0]);
  });
  it("« chaque mois » garde les mois réglés autrement", () => {
    // Octobre seulement à 200, janvier seulement à 300, 100 le reste du temps.
    const mixed = [{ month: "2026-08", amount: 100 }, { month: "2026-10", amount: 200 }, { month: "2026-11", amount: 100 }, { month: "2027-01", amount: 300 }, { month: "2027-02", amount: 100 }];
    const next = apply(mixed, "2026-09", 60, "from");
    expect(["2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"].map((m) => budgetFor(next, m))).toEqual([100, 60, 200, 60, 60, 300, 60]);
    expect([nextChange(next, "2026-09"), nextChange(next, "2027-02")]).toEqual([{ month: "2026-10", amount: 200 }, null]);
  });
  it("reporte le reste et les dépassements", () => {
    expect(carryOver(lines, { "2026-03": 250, "2026-04": 380, "2026-05": 300 }, "2026-06")).toBe(-30);
    expect(carryOver([], {}, "2026-06")).toBe(0);
  });
  it("ne reporte rien d'un mois jamais importé", () => {
    expect(carryOver(lines, { "2026-03": 250, "2026-05": 300 }, "2026-06", new Set(["2026-03", "2026-05"]))).toBe(50);
    expect(carryOver(lines, { "2026-03": 250 }, "2026-06", new Set(["2026-03", "2026-04"]))).toBe(350);
  });
  it("qualifie l'état", () => {
    expect([budgetState(50, 100), budgetState(90, 100), budgetState(100, 100), budgetState(101.5, 100), budgetState(5, 0), budgetState(0, 0)]).toEqual(["ok", "warn", "ok", "over", "over", "none"]);
  });
  it("compte les jours restants, aujourd'hui compris", () => {
    expect([daysLeft("2026-12", "2026-12-31"), daysLeft("2026-12", "2026-12-24"), daysLeft("2026-11", "2026-12-24"), daysLeft("2027-02", "2026-12-24")]).toEqual([1, 8, 0, 28]);
    expect(monthProgress("2026-12", "2026-12-31")).toBe(1);
  });
  it("propose un montant rond qui couvre la moyenne", () => {
    expect([suggestBudget([]), suggestBudget([0, 0]), suggestBudget([12]), suggestBudget([212, 188]), suggestBudget([890, 890])]).toEqual([0, 0, 15, 200, 900]);
  });
});

describe("échéances", () => {
  it("reprend après une pause à la prochaine date, sans rattraper", () => {
    expect([resumeOn("2026-08-31", "monthly", "2026-12-24", 31), resumeOn("2026-12-24", "weekly", "2026-12-24"), resumeOn("2027-03-01", "yearly", "2026-12-24")]).toEqual(["2026-12-31", "2026-12-24", "2027-03-01"]);
  });
  it("garde le 31 malgré les mois courts", () => {
    expect(dueDates("2026-01-31", "monthly", "2026-05-31", 31)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31"]);
    expect(nextDue("2024-02-29", "yearly", 29)).toBe("2025-02-28");
    expect(addMonthsToDay("2026-11-30", 3)).toBe("2027-02-28");
  });
  const op = (date: string, amount: number, description: string, type = "expense"): Occurrence => ({ id: date + description, date, amount, description, category: "Autre", type, accountId: "a" });
  it("repère un abonnement et sa hausse, pas les courses", () => {
    const found = detectRecurring([op("2026-08-06", 13.49, "NETFLIX.COM"), op("2026-09-06", 13.49, "NETFLIX.COM"), op("2026-10-06", 13.49, "Netflix.com"), op("2026-11-06", 14.99, "NETFLIX.COM"),
      op("2026-10-02", 44, "CARREFOUR"), op("2026-10-05", 12, "CARREFOUR"), op("2026-10-19", 80, "CARREFOUR"), op("2026-11-15", 31, "CARREFOUR")], "2026-11-20");
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ frequency: "monthly", amount: 14.99, previousAmount: 13.49, nextDate: "2026-12-06" });
  });
  it("oublie un abonnement arrêté", () => {
    expect(detectRecurring(["2026-01-06", "2026-02-06", "2026-03-06"].map((d) => op(d, 10, "SPOTIFY")), "2026-11-20")).toEqual([]);
  });
});

describe("crédits", () => {
  it("calcule la mensualité, y compris à 0 %", () => {
    expect(round2(monthlyPayment(200_000, 3.5, 300))).toBe(1001.25);
    expect(monthlyPayment(12_000, 0, 12)).toBe(1000);
    expect(monthlyPayment(0, 3, 12)).toBe(0);
    expect(round2(borrowable(monthlyPayment(200_000, 3.5, 300), 3.5, 300))).toBe(200_000);
  });
  it("solde exactement le prêt", () => {
    for (const rate of [0, 1.6, 4.2]) { const rows = schedule({ initialAmount: 98_000, interestRate: rate, insurance: 14, startDate: "2021-09-05", durationMonths: 240 }); expect(rows.at(-1)!.remaining).toBe(0); expect(sum(rows.map((r) => r.principal))).toBe(98_000); }
  });
  it("suit l'avancement à la date du jour", () => {
    const loan = { initialAmount: 12_000, interestRate: 0, startDate: "2026-01-31", durationMonths: 12 };
    expect(loanStatus(loan, "2026-01-30")).toMatchObject({ paidMonths: 0, remaining: 12_000 });
    expect(loanStatus(loan, "2026-02-27")).toMatchObject({ paidMonths: 1, remaining: 11_000 });
    expect(loanStatus(loan, "2026-02-28").paidMonths).toBe(2);
    expect(loanStatus(loan, "2030-01-01")).toMatchObject({ finished: true, remaining: 0, progress: 1 });
  });
});

describe("placements", () => {
  it("achète, vend et annule sans dérive", () => {
    const a = applyOperation(null, { type: "buy", quantity: 10, price: 100, fees: 5 }).position!;
    expect(a).toEqual({ quantity: 10, averagePrice: 100.5 });
    const b = applyOperation(a, { type: "buy", quantity: 10, price: 200, fees: 0 }).position!;
    expect(b.averagePrice).toBeCloseTo(150.25);
    const s = applyOperation(b, { type: "sell", quantity: 5, price: 180, fees: 2 });
    expect(s.realized).toBe(146.75);
    expect(revertOperation(s.position, { type: "sell", quantity: 5, price: 180, fees: 2, realized: s.realized })).toEqual(b);
    expect(revertOperation(b, { type: "buy", quantity: 10, price: 200, fees: 0, realized: null })!.averagePrice).toBeCloseTo(100.5);
  });
  it("retrouve le prix de revient après l'annulation d'une vente totale", () => {
    const s = applyOperation({ quantity: 3, averagePrice: 50 }, { type: "sell", quantity: 3, price: 70, fees: 1 });
    expect(s.position).toBeNull();
    expect(revertOperation(null, { type: "sell", quantity: 3, price: 70, fees: 1, realized: s.realized })!.averagePrice).toBeCloseTo(50);
  });
  it("refuse de vendre plus que détenu", () => { expect(() => applyOperation({ quantity: 1, averagePrice: 1 }, { type: "sell", quantity: 2, price: 1, fees: 0 })).toThrow(RangeError); });
  it("applique la fiscalité de l'assurance vie", () => {
    expect(lifeInsurance({ openedAt: "2018-12-24", paid: 10_000, value: 16_000, today: "2026-12-23" })).toMatchObject({ mature: false, months: 95 });
    expect(lifeInsurance({ openedAt: "2018-12-24", paid: 10_000, value: 16_000, today: "2026-12-24" })).toMatchObject({ mature: true, allowance: 4600, tax: 1137 });
    // 300 000 € versés : la moitié du gain à 7,5 % après abattement, l'autre à 12,8 %.
    expect(lifeInsurance({ openedAt: "2010-01-01", paid: 300_000, value: 340_000, today: "2026-12-24" }).tax).toBe(10_595);
    expect(lifeInsurance({ openedAt: "2010-01-01", paid: 300_000, value: 304_000, today: "2026-12-24" }).tax).toBe(688);
    expect(lifeInsurance({ openedAt: "2024-01-01", paid: 10_000, value: 9000, today: "2026-12-24" }).tax).toBe(0);
  });
});

describe("projection", () => {
  it("retrouve le versement nécessaire", () => {
    const monthly = requiredMonthly({ start: 5000, target: 100_000, annualRate: 4, years: 15 });
    expect(project({ start: 5000, monthly, annualRate: 4, years: 15 }).at(-1)!.total).toBeCloseTo(100_000, -1);
    expect(requiredMonthly({ start: 0, target: 1200, annualRate: 0, years: 1 })).toBe(100);
    expect(requiredMonthly({ start: 500, target: 100, annualRate: 0, years: 1 })).toBe(0);
  });
  it("estime les mois restants", () => { expect([monthsToGoal(0, 100, 30), monthsToGoal(100, 100, 0), monthsToGoal(0, 100, 0)]).toEqual([4, 0, null]); });
});

describe("bilan", () => {
  const tx = (date: string, type: string, amount: number, category: string): ReportTx => ({ id: date + amount, date, type, amount, category, description: category });
  const neutral = (c: string) => (c === "Épargne" ? "savings" as const : c === "Virement interne");
  it("met l'épargne et les virements à part", () => {
    expect(totals([tx("2026-12-01", "income", 2000, "Salaire"), tx("2026-12-02", "expense", 500, "Logement"), tx("2026-12-03", "expense", 300, "Épargne"), tx("2026-12-04", "transfer", 999, "Autre")], neutral)).toEqual({ income: 2000, expense: 500, saved: 300, net: 1500, savingsRate: 0.75 });
    expect(totals([], neutral).savingsRate).toBeNull();
  });
  it("compare à la période équivalente", () => {
    expect(previousPeriod("2026-03-01", "2026-03-31")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(previousPeriod("2026-01-01", "2026-12-31")).toEqual({ from: "2025-01-01", to: "2025-12-31" });
    expect(previousPeriod("2026-03-10", "2026-03-19")).toEqual({ from: "2026-02-28", to: "2026-03-09" });
  });
  it("réunit les parties d'un paiement réparti", () => {
    const part = (id: string, amount: number, category: string, splitId: string | null = "s") => ({ id, amount, category, splitId });
    expect(joinSplits([part("a", 60, "Courses"), part("x", 5, "Loisirs", null), part("b", 25.5, "Vêtements"), part("c", 0.1, "Loisirs", "autre")]))
      .toEqual([part("a", 85.5, "Courses"), part("x", 5, "Loisirs", null), part("c", 0.1, "Loisirs", "autre")]);
    expect(joinSplits([part("a", 10, "Courses"), part("b", 30, "Vêtements")])).toEqual([part("a", 40, "Vêtements")]);
  });
  it("range chaque catégorie mois par mois", () => {
    const list = [tx("2026-02-03", "expense", 100, "Courses"), tx("2026-04-03", "expense", 50, "Courses"), tx("2026-04-04", "expense", 20, "Loisirs"), tx("2026-05-01", "expense", 10, "Courses"), tx("2026-05-02", "expense", 99, "Épargne"), tx("2026-05-02", "income", 900, "Salaire")];
    // Rien avant février, rien après le mois en cours ; mars, jamais importé, ne compte pas dans la moyenne.
    expect(categoryMonths(list, "2026-01", "2026-12", "2026-05", neutral)).toEqual({ months: ["2026-02", "2026-03", "2026-04", "2026-05"], totals: [100, 0, 70, 10], rows: [{ name: "Courses", amounts: [100, 0, 50, 10], total: 160, average: 75 }, { name: "Loisirs", amounts: [0, 0, 20, 0], total: 20, average: 10 }] });
    expect(categoryMonths(list.slice(0, 1), "2026-02", "2026-02", "2026-05", neutral)).toBeNull();
    expect(categoryMonths([], "2026-01", "2026-12", "2026-05", neutral)).toBeNull();
  });
  it("place les repères d'un axe de mois", () => {
    expect(monthTicks(monthRange("2024-01", "2026-12"))).toEqual(["2024-01", "2024-07", "2025-01", "2025-07", "2026-01", "2026-07"]);
    expect(monthTicks(monthRange("2016-03", "2026-03"))).toHaveLength(5);
    expect(monthTicks(monthRange("2025-12", "2026-11"))).toEqual(["2026-01", "2026-03", "2026-05", "2026-07", "2026-09", "2026-11"]);
    expect(monthTicks(["2026-05", "2026-06"])).toEqual(["2026-05", "2026-06"]);
  });
  it("cumule les dépenses", () => { expect(cumulative([tx("2026-12-02", "expense", 10, "A"), tx("2026-12-03", "expense", 5.5, "A")], "2026-12-01", "2026-12-04", neutral).map((x) => x.total)).toEqual([0, 10, 15.5, 15.5]); });
});

describe("analyse", () => {
  const p = (symbol: string, name: string, assetType: string, value: number) => ({ symbol, name, assetType, value });
  it("situe les titres", () => {
    expect([p("AI.PA", "Air Liquide", "stock", 1), p("AAPL", "Apple", "stock", 1), p("CW8.PA", "Amundi MSCI World", "etf", 1), p("PE500.PA", "Amundi PEA S&P 500", "etf", 1), p("BTC-EUR", "Bitcoin", "crypto", 1), p("X", "SCPI", "other", 1)].map(regionOf)).toEqual(["France", "États-Unis", "Monde", "États-Unis", "Crypto", "Non déterminé"]);
  });
  it("note entre 0 et 100", () => {
    expect(diversification([], {}).score).toBeLessThan(15);
    expect(diversification([p("AAPL", "Apple", "stock", 100)], { "Actions et fonds": 100 }).score).toBeLessThan(40);
    expect(diversification([p("CW8.PA", "Amundi MSCI World", "etf", 100)], { "Liquidités": 50, "Actions et fonds": 100, Immobilier: 90, "Assurance vie": 40 }).score).toBe(100);
    // Une classe minuscule ne compte pas : presque tout est en liquidités.
    expect(diversification([p("CW8.PA", "Amundi MSCI World", "etf", 100)], { "Liquidités": 9000, "Actions et fonds": 100, Crypto: 50, "Assurance vie": 90 }).score).toBe(79);
  });
  it("alerte sur la trésorerie et la crypto", () => {
    const ids = advice({ classes: { "Liquidités": 1000, Crypto: 900 }, positions: [{ ...p("BTC-EUR", "Bitcoin", "crypto", 900), portfolioType: "CRYPTO" }], portfolioTypes: ["CRYPTO"], cash: 1000, monthlyExpense: 900, hasBudget: true, debts: 0 }).map((a) => a.id);
    expect(ids).toContain("cash-low"); expect(ids).toContain("crypto");
  });
});

describe("nombres et dates", () => {
  it("lit les montants saisis", () => {
    expect(["1 234,56", "12,50+8", "1.234,56", "1,234.56", "-3,2", "abc", "", "10/4", "2*3,5"].map(parseAmountExpression)).toEqual([1234.56, 20.5, 1234.56, 1234.56, -3.2, null, null, 2.5, 7]);
    expect(parseAmount("(12,00)")).toBe(-12);
  });
  it("arrondit sans surprise", () => { expect([round2(1.005), round2(-1.005), round2(0.1 + 0.2), sum([0.1, 0.2, 0.3])]).toEqual([1.01, -1.01, 0.3, 0.6]); });
  it("valide les jours", () => { expect([isValidDay("2026-02-29"), isValidDay("2024-02-29"), isValidDay("2026-13-01"), isValidDay("26-1-1")]).toEqual([false, true, false, false]); });
  it("nomme les périodes", () => { expect(formatPeriod("2026-12-01", "2026-12-31")).toBe("Décembre 2026"); });
});

describe("solde prévu", () => {
  const item = (nextDue: string, amount: number, type = "expense", over = {}) => ({ type, amount, frequency: "monthly" as const, startDate: nextDue, nextDue, isActive: true, ...over });
  it("suit les échéances et retient le point le plus bas", () => {
    const f = forecast(500, [item("2026-12-28", 890), item("2026-12-31", 2850, "income"), item("2027-01-05", 60)], "2026-12-24", "2027-01-23");
    expect(f).toEqual({ end: 2400, low: -390, lowDate: "2026-12-28", count: 3, overdue: 0 });
  });
  it("compense un salaire et un loyer du même jour, et ignore ce qui est en pause ou plus loin", () => {
    const f = forecast(100, [item("2027-01-01", 890), item("2027-01-01", 2850, "income"), item("2026-12-30", 500, "expense", { isActive: false }), item("2027-02-10", 700)], "2026-12-24", "2027-01-23");
    expect(f).toEqual({ end: 2060, low: 100, lowDate: "2026-12-24", count: 2, overdue: 0 });
  });
  it("relevé arrêté avant l'échéance : le loyer passé compte quand même", () => {
    const rent = item("2027-01-05", 890, "expense", { startDate: "2026-06-05" });
    expect(forecast(900, [rent], "2026-12-24", "2027-01-23", "2026-11-25")).toEqual({ end: -880, low: -880, lowDate: "2027-01-05", count: 2, overdue: 1 });
    expect(forecast(900, [rent], "2026-12-24", "2027-01-23", "2026-12-20").overdue).toBe(0);
    expect(forecast(900, [{ ...rent, autoApply: true }], "2026-12-24", "2027-01-23", "2026-11-25").overdue).toBe(0);
    expect(forecast(900, [item("2027-01-05", 890)], "2026-12-24", "2027-01-23", "2026-11-25").overdue).toBe(0); // suivi depuis janvier seulement
  });
  it("le matin du 1er janvier, le loyer du jour reste à payer", () => {
    const rent = { frequency: "monthly" as const, startDate: "2026-06-01", nextDue: "2027-02-01", autoApply: false };
    expect(pendingDates({ ...rent, lastSeen: "2026-12-01" }, "2027-01-01", "2027-01-31", "2026-12-24")).toEqual(["2027-01-01"]);
    expect(pendingDates({ ...rent, lastSeen: "2026-12-30" }, "2027-01-01", "2027-01-31", "2026-12-31")).toEqual([]); // prélevé avant le jour férié
    expect(pendingDates({ ...rent, lastSeen: "2027-01-02" }, "2027-01-05", "2027-01-31", "2027-01-04")).toEqual([]);
  });
  it("ne compte pas deux fois un salaire versé quelques jours plus tôt", () => {
    const pay = (lastSeen: string) => forecast(100, [item("2026-12-28", 2850, "income", { startDate: "2026-06-28", lastSeen })], "2026-12-24", "2027-01-23", "2026-12-23").count;
    expect(pay("2026-12-23")).toBe(0);
    expect(pay("2026-11-28")).toBe(1);
  });
  it("compte chaque semaine et garde la fin de mois", () => {
    expect(forecast(100, [item("2026-12-25", 10, "expense", { frequency: "weekly" })], "2026-12-24", "2027-01-23").count).toBe(5);
    expect(forecast(100, [item("2026-02-28", 10, "expense", { startDate: "2026-01-31" })], "2026-02-01", "2026-03-31").count).toBe(2);
  });
});

describe("évolution d'une catégorie", () => {
  const t = (date: string, amount: number, type = "expense") => ({ date, amount, type });
  it("laisse les mois jamais importés hors de la moyenne", () => {
    const list = ["08", "09", "10"].map((m) => t(`2026-${m}-10`, 300));
    expect(trend(list, "2026-12", "2026-12", undefined, new Set(["2026-08", "2026-09", "2026-10"]))!.average).toBe(300);
    expect(trend(list, "2026-12", "2026-12")!.average).toBe(225);
  });
  it("remplit les mois vides et ne compte pas le mois en cours dans la moyenne", () => {
    const r = trend([t("2026-09-10", 100), t("2026-11-02", 50), t("2026-12-05", 10), t("2026-12-06", 5, "income")], "2026-12", "2026-12")!;
    expect(r.months).toEqual([{ month: "2026-09", amount: 100 }, { month: "2026-10", amount: 0 }, { month: "2026-11", amount: 50 }, { month: "2026-12", amount: 10 }]);
    expect(r.type).toBe("expense");
    expect(r.average).toBe(50);
  });
  it("garde douze mois, et rien s'il n'y a qu'un mois", () => {
    expect(trend([t("2024-01-01", 5), t("2026-03-01", 5), t("2026-12-01", 5)], "2026-12", "2026-12")!.months).toHaveLength(12);
    expect(trend([t("2026-12-01", 5), t("2026-12-20", 5)], "2026-12", "2026-12")).toBeNull();
    expect(trend([], "2026-12", "2026-12")).toBeNull();
  });
});

describe("remboursements", () => {
  const none = () => false;
  const row = (type: string, amount: number, category: string, refund = false): ReportTx => asSpending({ id: `${type}${amount}`, date: "2026-12-10", type, amount, category, description: "Boutique Exemple", refund });
  const list = [row("expense", 200, "Shopping"), row("expense", 60, "Alimentation"), row("income", 150, "Shopping", true), row("income", 2000, "Salaire")];
  it("baissent la dépense sans gonfler les revenus, pour le même solde", () => {
    const with_ = totals(list, none), without = totals(list.map((t) => (t.amount < 0 ? { ...t, type: "income", amount: -t.amount } : t)), none);
    expect(with_).toMatchObject({ income: 2000, expense: 110, net: 1890 });
    expect(without).toMatchObject({ income: 2150, expense: 260, net: 1890 });
  });
  it("sont déduits de leur catégorie, qui reste cohérente avec le total", () => {
    const c = byCategory(list, "expense", none);
    expect(c.map((x) => [x.name, x.total])).toEqual([["Alimentation", 60], ["Shopping", 50]]);
    expect(byCategory(list, "income", none).map((x) => x.name)).toEqual(["Salaire"]);
  });
  it("une catégorie plus remboursée que dépensée ne fausse pas les parts", () => {
    const c = byCategory([row("expense", 100, "Alimentation"), row("income", 80, "Santé", true)], "expense", none);
    expect(c.map((x) => [x.name, x.total, x.share])).toEqual([["Alimentation", 100, 1], ["Santé", -80, 0]]);
  });
  it("une dépense marquée par erreur reste une dépense", () => expect(row("expense", 10, "Shopping", true)).toMatchObject({ type: "expense", amount: 10 }));
});

describe("argent mis de côté", () => {
  const rule = { category: "Épargne", accounts: new Set(["livret", "ldds"]) };
  const move = (accountId: string, toAccountId: string | null, type = "transfer") => asSaving({ type, amount: 400, category: "Virement interne", accountId, toAccountId }, rule);
  it("compte un virement vers un livret, et reprend au retour", () => {
    expect(move("courant", "livret")).toMatchObject({ type: "expense", category: "Épargne", amount: 400 });
    expect(move("livret", "courant")).toMatchObject({ type: "expense", category: "Épargne", amount: -400 });
  });
  it("laisse le reste tranquille", () => {
    for (const t of [move("courant", "joint"), move("livret", "ldds"), move("courant", null), move("courant", "livret", "expense")]) expect(t.category).toBe("Virement interne");
    expect(asSaving({ type: "transfer", amount: 1, category: "x", accountId: "courant", toAccountId: "livret" }, null).type).toBe("transfer");
  });
  it("s’ajoute à l’épargne sans toucher aux dépenses", () => {
    const tx = (t: Partial<ReportTx> & { toAccountId?: string }) => asSaving({ id: "1", date: "2026-12-01", description: "x", type: "expense", amount: 100, category: "Courses", accountId: "courant", ...t }, rule);
    const t = totals([tx({}), tx({ type: "transfer", amount: 400, toAccountId: "livret" }), tx({ type: "transfer", amount: 150, accountId: "livret", toAccountId: "courant" })], (c) => (c === "Épargne" ? "savings" : false));
    expect([t.expense, t.saved]).toEqual([100, 250]);
  });
});

describe("comparaison avec la période d'avant", () => {
  it("s'arrête au même jour du mois", () => {
    expect([samePoint("2026-12-01", "2026-12-31", "2026-12-24"), samePoint("2026-07-01", "2026-12-31", "2026-12-24"), samePoint("2026-03-01", "2026-03-31", "2026-03-31"), samePoint("2026-12-10", "2026-12-29", "2026-12-12")]).toEqual(["2026-11-24", "2026-06-24", "2026-02-28", "2026-11-22"]);
  });
  it("demande des relevés sur toute la période", () => {
    const on = (...d: string[]) => d.map((date) => ({ date }));
    expect(isCovered(on("2026-01-03", "2026-02-10", "2026-03-09"), "2026-01-01", "2026-03-31")).toBe(true);
    expect(isCovered(on("2026-01-03", "2026-03-09"), "2026-01-01", "2026-03-31")).toBe(false);
    expect(isCovered(on("2026-05-20"), "2026-05-01", "2026-05-31")).toBe(false);
    expect(isCovered(on("2025-11-02", "2026-05-20"), "2026-05-01", "2026-05-31")).toBe(true);
  });
  it("met un loyer répété sur une ligne", () => {
    const op = (date: string, description: string, amount: number): ReportTx => ({ id: date + description, date, description, amount, category: "Logement", type: "expense" });
    const list = biggestExpenses([op("2026-10-02", "Loyer octobre", 890), op("2026-11-02", "Loyer novembre", 890), op("2026-11-09", "Fnac", 400), op("2026-11-19", "Fnac", 320)], () => false, 6);
    expect(list.map((x) => [x.description, x.amount, x.times])).toEqual([["Loyer novembre", 890, 2], ["Fnac", 400, 1], ["Fnac", 320, 1]]);
  });
});

describe("objectifs", () => {
  it("partage le solde d'un livret suivi par plusieurs objectifs", () => {
    const goal = (id: string, targetAmount: number, accountId: string | null = "livret") => ({ id, name: id, targetAmount, accountId, currentAmount: 50, balance: 9200 });
    const shares = shareBalances([goal("précaution", 5000), goal("voiture", 3000), goal("cadeau", 100, null), goal("japon", 4000)]);
    expect([...shares.values()].map((s) => s.current)).toEqual([5000, 3000, 50, 1200]);
    expect(shares.get("japon")!.after).toEqual(["précaution", "voiture"]);
    expect(shareBalances([goal("seul", 4000)]).get("seul")!.current).toBe(9200);
    expect(shareBalances([{ ...goal("rouge", 4000), balance: -20 }]).get("rouge")!.current).toBe(0);
  });
  it("calcule l'effort mensuel jusqu'à la date", () => {
    const g = { current: 1000, targetAmount: 4000 };
    expect(["2027-06-15", "2026-12-31", "2026-11-01", null].map((deadline) => monthlyNeed({ ...g, deadline }, "2026-12-24"))).toEqual([500, 3000, 0, 0]);
    expect(monthlyNeed({ current: 4000, targetAmount: 4000, deadline: "2027-06-15" }, "2026-12-24")).toBe(0);
  });
});
