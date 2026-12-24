import type { Metadata } from "next";
import { Suspense } from "react";
import { TransactionsPage } from "@/components/transactions/transactions-page";

export const metadata: Metadata = { title: "Opérations" };

export default function Page() {
  return <Suspense><TransactionsPage /></Suspense>;
}
