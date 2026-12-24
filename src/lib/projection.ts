/** Patrimoine année par année, versement mensuel et rendement annuel net composé chaque mois. */
export function project({ start, monthly, annualRate, years }: { start: number; monthly: number; annualRate: number; years: number }) {
  const r = Math.pow(1 + annualRate / 100, 1 / 12) - 1;
  const points = [{ year: 0, total: start, contributed: start }];
  let total = start;
  let contributed = start;
  for (let m = 1; m <= years * 12; m++) {
    total = total * (1 + r) + monthly;
    contributed += monthly;
    if (m % 12 === 0) points.push({ year: m / 12, total: Math.round(total), contributed: Math.round(contributed) });
  }
  return points;
}

/** Versement mensuel nécessaire pour atteindre un capital. */
export function requiredMonthly({ start, target, annualRate, years }: { start: number; target: number; annualRate: number; years: number }): number {
  const n = years * 12;
  if (n <= 0) return 0;
  const r = Math.pow(1 + annualRate / 100, 1 / 12) - 1;
  const growth = Math.pow(1 + r, n);
  const missing = target - start * growth;
  if (missing <= 0) return 0;
  return r === 0 ? missing / n : (missing * r) / (growth - 1);
}

/** Mois nécessaires pour atteindre un objectif sans rendement. */
export function monthsToGoal(current: number, target: number, monthly: number): number | null {
  if (current >= target) return 0;
  return monthly > 0 ? Math.ceil((target - current) / monthly) : null;
}
