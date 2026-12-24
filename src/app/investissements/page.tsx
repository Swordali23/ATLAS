import type { Metadata } from "next";
import { Suspense } from "react";
import { InvestmentsPage } from "@/components/investments/investments-page";

export const metadata: Metadata = { title: "Investissements" };

export default function Page() {
  return <Suspense><InvestmentsPage /></Suspense>;
}
