"use client";

import { FileDown } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client";
import { currentMonth, monthEnd, monthStart, today } from "@/lib/dates";
import type { ReportDto } from "@/lib/server/queries";
import type { AccountDto, InvestmentsDto, AssetDto, LoanDto, NetWorthDto, RealEstateDto } from "@/lib/server/wealth";

export function PdfButton({ onError, disabled }: { onError: (e: unknown) => void; disabled?: boolean }) {
  const [pending, setPending] = React.useState(false);
  const run = async () => {
    setPending(true);
    try {
      const month = currentMonth();
      const [net, accounts, investments, loans, estates, assets, report, { pdf }, { WealthReport }] = await Promise.all([
        api<NetWorthDto>("GET", "/api/networth"), api<AccountDto[]>("GET", "/api/accounts"), api<InvestmentsDto>("GET", "/api/investments"), api<LoanDto[]>("GET", "/api/loans"), api<RealEstateDto[]>("GET", "/api/realestate"), api<AssetDto[]>("GET", "/api/assets"),
        api<ReportDto>("GET", `/api/report?from=${monthStart(month)}&to=${monthEnd(month)}`), import("@react-pdf/renderer"), import("./wealth-report"),
      ]);
      const blob = await pdf(<WealthReport {...{ net, accounts, investments, loans, estates, assets, report }} />).toBlob();
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement("a"), { href: url, download: `atlas-patrimoine-${today()}.pdf` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { onError(e); } finally { setPending(false); }
  };
  return <Button variant="secondary" pending={pending} disabled={disabled} onClick={run}><FileDown />Rapport PDF</Button>;
}
