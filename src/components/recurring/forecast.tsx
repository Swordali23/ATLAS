"use client";

import { TriangleAlert } from "lucide-react";
import { Money } from "@/components/privacy";
import { Card, CardHeader } from "@/components/ui/basics";
import { useApi } from "@/lib/client";
import { addDays, daysBetween, formatDayShort, today } from "@/lib/dates";
import { forecast, type Forecast } from "@/lib/recurring";
import type { AccountDto } from "@/lib/server/wealth";
import { plural } from "@/lib/text";
import { cn } from "@/lib/utils";
import type { RecurringData } from "./recurring-page";

const DAYS = 30;
export type AccountForecast = Forecast & { account: AccountDto };

/** Comptes courants dont on connaît des échéances et un solde assez récent. `undefined` pendant le chargement. */
export function useForecasts(): AccountForecast[] | undefined {
  const { data: accounts, error: e1 } = useApi<AccountDto[]>("/api/accounts");
  const { data, error: e2 } = useApi<RecurringData>("/api/recurring");
  if ((!accounts && !e1) || (!data && !e2)) return undefined;
  const now = today();
  return (accounts ?? []).filter((a) => a.type === "checking" && (!a.lastDate || daysBetween(a.lastDate, now) <= 45))
    .map((account) => ({ account, ...forecast(account.balance, (data?.items ?? []).filter((i) => i.accountId === account.id), now, addDays(now, DAYS), account.lastDate && account.lastDate < now ? account.lastDate : now) }))
    .filter((f) => f.count > 0);
}

export const overdraft = (day: string) => (day <= today() ? "Risque de découvert dès maintenant" : `Risque de découvert le ${formatDayShort(day)}`);

function Row({ f, compact }: { f: AccountForecast; compact?: boolean }) {
  const danger = f.low < 0 && f.account.balance >= 0;
  return (
    <li className={compact ? "px-5 py-2" : "px-5 py-3"}>
      <div className="flex items-baseline justify-between gap-3"><span className="min-w-0 truncate font-medium">{f.account.name}</span><Money value={f.end} currency={f.account.currency} round className={cn("text-lg font-semibold", f.end < 0 && "text-bad")} /></div>
      <p className="text-sm text-muted">{f.overdue && f.account.lastDate ? <>Solde au {formatDayShort(f.account.lastDate)} : </> : "Aujourd’hui "}<Money value={f.account.balance} currency={f.account.currency} round />{f.overdue > 0 && <>, {plural(f.overdue, "échéance passée", "échéances passées")} depuis</>}{f.low < f.account.balance && <>, au plus bas <Money value={f.low} currency={f.account.currency} round /> <span className="whitespace-nowrap">le {formatDayShort(f.lowDate)}</span></>}</p>
      {danger && <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-warn"><TriangleAlert className="size-4 shrink-0" />{overdraft(f.lowDate)}</p>}
    </li>
  );
}

/** Solde prévu à un mois. `compact` : en bas d'une carte déjà titrée. */
export function ForecastList({ compact }: { compact?: boolean }) {
  const list = useForecasts();
  if (!list?.length) return null;
  if (compact) return <div className="mt-2 border-t border-line pt-3"><p className="px-5 text-sm text-muted">Solde prévu dans {DAYS} jours, hors dépenses courantes</p><ul>{list.slice(0, 2).map((f) => <Row key={f.account.id} f={f} compact />)}</ul></div>;
  return <Card className="pb-2"><CardHeader title={`Solde prévu dans ${DAYS} jours`} hint="D’après les échéances suivies, sans vos dépenses courantes." /><ul className="divide-y divide-line pt-1">{list.map((f) => <Row key={f.account.id} f={f} />)}</ul></Card>;
}
