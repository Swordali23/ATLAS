"use client";

import * as React from "react";
import { Money, useMoney } from "@/components/privacy";
import { Card, CardHeader } from "@/components/ui/basics";
import { useApi } from "@/lib/client";
import { formatDay, today } from "@/lib/dates";
import { ifiBase, IFI_THRESHOLD, peaStatus, TAX_YEAR, yearlyTax } from "@/lib/tax";
import type { InvestmentsDto, RealEstateDto } from "@/lib/server/wealth";

/** Repères fiscaux de l'année. Rien ne s'affiche si rien ne s'applique. */
export function TaxCard({ data }: { data: InvestmentsDto }) {
  const m = useMoney(), now = today(), year = now.slice(0, 4);
  const { data: estates } = useApi<RealEstateDto[]>("/api/realestate");
  const y = yearlyTax(data.portfolios, year), base = ifiBase(estates ?? [], now), rows: { key: string; title: string; text: React.ReactNode; amount?: number }[] = [];
  if (y.sales || y.dividends) rows.push({ key: "cto", title: `Compte-titres en ${year}`, amount: y.tax, text: <>{y.sales !== 0 && <>{y.sales > 0 ? "Gains" : "Pertes"} sur vos ventes : <Money value={Math.abs(y.sales)} round />. </>}{y.dividends > 0 && <>Dividendes : <Money value={y.dividends} round />. </>}{y.tax > 0 && "Au taux forfaitaire de 31,4 %. "}{y.loss > 0 && "Une perte se déduit de vos gains de l’année et des dix suivantes."}</> });
  if (y.crypto) rows.push({ key: "crypto", title: `Cryptos en ${year}`, text: <>{y.crypto > 0 ? "Gains" : "Pertes"} sur vos ventes : <Money value={Math.abs(y.crypto)} round />, au prix de revient moyen de chaque crypto. Le calcul officiel porte sur l’ensemble de vos cryptos : le montant à déclarer peut différer.</> });
  for (const p of data.portfolios.filter((x) => x.type === "PEA")) {
    const s = peaStatus(p, now);
    rows.push(s ? { key: p.id, title: p.name, amount: s.tax, text: s.mature ? "Plus de 5 ans : un retrait ne supporte que les prélèvements sociaux de 18,6 % sur les gains." : `Un retrait avant le ${formatDay(s.matureOn)} serait taxé à 31,4 % sur les gains. Ensuite, 18,6 % seulement.` } : { key: p.id, title: p.name, text: "Indiquez sa date d’ouverture, dans « Modifier le portefeuille » : le PEA devient avantageux après 5 ans." });
  }
  if (base > IFI_THRESHOLD * 0.8) rows.push({ key: "ifi", title: "Fortune immobilière", text: <>Votre patrimoine immobilier net est proche de <Money value={base} round />, résidence principale comptée à 70 %. L’impôt sur la fortune immobilière concerne ceux qui dépassent {m.round(IFI_THRESHOLD)} au 1er janvier.</> });
  if (!rows.length) return null;
  return <Card className="pb-3"><CardHeader title="Impôts" hint={`Estimations d’après les règles de ${TAX_YEAR}. Seule votre déclaration fait foi.`} /><ul className="divide-y divide-line px-5 pt-2">{rows.map((r) => <li key={r.key} className="flex items-start justify-between gap-4 py-3"><div><p className="font-medium">{r.title}</p><p className="text-sm text-muted">{r.text}</p></div>{r.amount !== undefined && <span className="shrink-0 text-right"><Money value={r.amount} round className="block font-semibold" /><span className="text-sm text-muted">{r.key === "cto" ? "à prévoir" : "si vous retiriez tout"}</span></span>}</li>)}</ul></Card>;
}
