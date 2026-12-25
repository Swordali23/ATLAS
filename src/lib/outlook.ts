import { round2 } from "@/lib/money";

export interface Rates { cash: number; investments: number; realEstate: number; others: number }
export interface Project { name: string; year: number; amount: number }
export interface OutlookInput {
  cash: number; investments: number; realEstate: number; others: number;
  /** Capital restant dû et mensualités, à la fin de chaque année à venir ; l'indice 0 est aujourd'hui. */
  debts: number[]; payments: number[];
  /** Mis de côté chaque mois, et part placée (0 à 1) ; le reste va sur les comptes. */
  monthly: number; invested: number; rates: Rates; inflation: number; projects: Project[]; startYear: number; years: number;
}
export interface OutlookPoint { year: number; cash: number; investments: number; realEstate: number; others: number; debts: number; net: number; financial: number }

/** Prudent et favorable : le même calcul, avec des rendements plus bas ou plus hauts. L'épargne sur les comptes ne varie pas. */
export const SCENARIOS = { prudent: { name: "Prudent", investments: -3, realEstate: -1.5 }, central: { name: "Central", investments: 0, realEstate: 0 }, favorable: { name: "Favorable", investments: 2, realEstate: 1 } } as const;
export type Scenario = keyof typeof SCENARIOS;
export const shifted = (r: Rates, s: Scenario): Rates => ({ ...r, investments: r.investments + SCENARIOS[s].investments, realEstate: r.realEstate + SCENARIOS[s].realEstate });

/**
 * Patrimoine année par année, en euros d'aujourd'hui. Une mensualité de crédit qui s'arrête est mise de côté.
 * Un projet se paie d'abord avec les comptes, puis avec les placements ; ce qui manque laisse les comptes en négatif.
 */
export function outlook(i: OutlookInput): OutlookPoint[] {
  const month = (rate: number) => Math.pow(1 + Math.max(-99, rate) / 100, 1 / 12);
  let { cash, investments, realEstate, others } = i;
  const at = (y: number): OutlookPoint => {
    const d = Math.pow(1 + i.inflation / 100, y), p = { cash: cash / d, investments: investments / d, realEstate: realEstate / d, others: others / d, debts: (i.debts[y] ?? 0) / d };
    return { year: i.startYear + y, cash: round2(p.cash), investments: round2(p.investments), realEstate: round2(p.realEstate), others: round2(p.others), debts: round2(p.debts), net: round2(p.cash + p.investments + p.realEstate + p.others - p.debts), financial: round2(p.cash + p.investments) };
  };
  const out = [at(0)];
  for (let y = 1; y <= i.years; y++) {
    // L'épargne et les projets suivent l'inflation : saisis en euros d'aujourd'hui.
    const saved = i.monthly * Math.pow(1 + i.inflation / 100, y - 1) + Math.max(0, (i.payments[0] ?? 0) - (i.payments[y] ?? 0));
    for (let m = 0; m < 12; m++) {
      cash = (cash > 0 ? cash * month(i.rates.cash) : cash) + saved * (1 - i.invested);
      investments = investments * month(i.rates.investments) + saved * i.invested;
    }
    realEstate *= 1 + i.rates.realEstate / 100;
    others *= 1 + i.rates.others / 100;
    // Un projet de l'année en cours reste devant nous ; un projet passé ne compte plus.
    for (const p of i.projects) if (p.year === i.startYear + y || (y === 1 && p.year === i.startYear)) cash += p.amount * Math.pow(1 + i.inflation / 100, y);
    if (cash < 0 && investments > 0) { const taken = Math.min(investments, -cash); investments -= taken; cash += taken; }
    if (investments < 0) { cash += investments; investments = 0; }
    out.push(at(y));
  }
  return out;
}

/** Capital qui couvre les dépenses en en retirant 4 % par an. */
export const freedomCapital = (monthlyExpense: number) => (monthlyExpense * 12) / 0.04;
/** Première année où comptes et placements couvrent les dépenses, ou null. */
export const freedomYear = (points: OutlookPoint[], monthlyExpense: number) => (monthlyExpense > 0 ? points.find((p) => p.financial >= freedomCapital(monthlyExpense))?.year ?? null : null);
