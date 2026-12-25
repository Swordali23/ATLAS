import { addDays, addMonths, daysBetween, monthEnd, monthOf, type Day, type Month } from "@/lib/dates";

export interface ImportedPeriod { accountId: string; accountName: string; periodEnd: Day; importedOn: Day }

/**
 * Relevés à importer : dès le 3 du mois, les comptes dont le mois d'avant n'est pas couvert.
 * Un compte sans nouvelles depuis quatre mois n'est plus rappelé, sauf s'il est le seul suivi.
 */
export function statementsDue(imports: ImportedPeriod[], today: Day): { account: string; month: Month; since: Month }[] {
  if (Number(today.slice(8)) < 3) return [];
  const month = addMonths(monthOf(today), -1), end = monthEnd(month);
  const accounts = [...new Set(imports.map((i) => i.accountId))].map((id) => {
    const mine = imports.filter((i) => i.accountId === id);
    return {
      account: mine[0].accountName, last: mine.map((i) => i.periodEnd).sort().at(-1)!,
      // Fin de mois calme : un fichier téléchargé après la fin du mois le couvre en entier.
      covered: mine.some((i) => i.periodEnd >= addDays(end, -3) || (monthOf(i.periodEnd) === month && i.importedOn > end)),
    };
  });
  return accounts.filter((a) => !a.covered && (accounts.length === 1 || daysBetween(a.last, today) <= 120)).map((a) => {
    const reached = monthOf(a.last);
    return { account: a.account, month, since: reached < month && a.last >= addDays(monthEnd(reached), -3) ? addMonths(reached, 1) : reached };
  });
}
