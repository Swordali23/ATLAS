import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportPage } from "@/components/report/report-page";

export const metadata: Metadata = { title: "Bilan" };

export default function Page() {
  return <Suspense><ReportPage /></Suspense>;
}
