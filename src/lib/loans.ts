import { addMonthsToDay, monthsBetween, monthOf, type Day } from "@/lib/dates";
import { round2 } from "@/lib/money";

/** Mensualité hors assurance. */
export function monthlyPayment(principal: number, annualRate: number, months: number): number {
  if (months <= 0 || principal <= 0) return 0;
  const r = annualRate / 100 / 12;
  return r === 0 ? principal / months : (principal * r) / (1 - Math.pow(1 + r, -months));
}

/** Capital empruntable pour une mensualité donnée. */
export function borrowable(payment: number, annualRate: number, months: number): number {
  if (payment <= 0 || months <= 0) return 0;
  const r = annualRate / 100 / 12;
  return r === 0 ? payment * months : (payment * (1 - Math.pow(1 + r, -months))) / r;
}

export interface LoanInput { initialAmount: number; interestRate: number; insurance?: number; startDate: Day; durationMonths: number }

/** Jour où l'argent est versé : l'achat du bien lié (sauf rachat de crédit, bien plus tard), sinon un mois avant la première échéance. */
export function releasedOn(startDate: Day, purchases: Day[]): Day {
  return [addMonthsToDay(startDate, -1), ...purchases.filter((p) => p > addMonthsToDay(startDate, -36))].sort()[0];
}

export interface LoanRow { index: number; date: Day; payment: number; interest: number; principal: number; insurance: number; remaining: number }

export function schedule(loan: LoanInput): LoanRow[] {
  const { initialAmount, interestRate, startDate, durationMonths } = loan;
  const insurance = loan.insurance ?? 0;
  const payment = round2(monthlyPayment(initialAmount, interestRate, durationMonths));
  const rows: LoanRow[] = [];
  let remaining = initialAmount;
  for (let i = 0; i < durationMonths; i++) {
    const interest = round2((remaining * interestRate) / 100 / 12);
    // La dernière échéance solde les arrondis.
    const principal = i === durationMonths - 1 ? round2(remaining) : Math.min(round2(payment - interest), remaining);
    remaining = Math.max(0, round2(remaining - principal));
    rows.push({ index: i + 1, date: addMonthsToDay(startDate, i), payment: round2(principal + interest + insurance), interest, principal, insurance, remaining });
  }
  return rows;
}

export interface LoanStatus { payment: number; paidMonths: number; remaining: number; repaid: number; progress: number; interestLeft: number; totalCost: number; endDate: Day; finished: boolean }

export function loanStatus(loan: LoanInput, today: Day): LoanStatus {
  const rows = schedule(loan);
  let paid = Math.max(0, Math.min(rows.length, monthsBetween(monthOf(loan.startDate), monthOf(today)) + 1));
  while (paid > 0 && rows[paid - 1].date > today) paid--;
  const remaining = paid === 0 ? loan.initialAmount : rows[paid - 1].remaining;
  const total = (list: LoanRow[], f: (r: LoanRow) => number) => round2(list.reduce((s, r) => s + f(r), 0));
  return {
    payment: rows[0]?.payment ?? 0, paidMonths: paid, remaining, repaid: round2(loan.initialAmount - remaining),
    progress: loan.initialAmount > 0 ? 1 - remaining / loan.initialAmount : 1,
    interestLeft: total(rows.slice(paid), (r) => r.interest + r.insurance),
    totalCost: total(rows, (r) => r.interest + r.insurance),
    endDate: rows.at(-1)?.date ?? loan.startDate, finished: paid >= rows.length,
  };
}
