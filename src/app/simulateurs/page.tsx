import type { Metadata } from "next";
import { Suspense } from "react";
import { SimulatorsPage } from "@/components/simulators/simulators-page";

export const metadata: Metadata = { title: "Simulateurs" };

export default function Page() {
  return <Suspense><SimulatorsPage /></Suspense>;
}
