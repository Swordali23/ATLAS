import type { Metadata } from "next";
import { Suspense } from "react";
import { WealthPage } from "@/components/wealth/wealth-page";

export const metadata: Metadata = { title: "Patrimoine" };

export default function Page() {
  return <Suspense><WealthPage /></Suspense>;
}
