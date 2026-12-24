import type { Metadata } from "next";
import { Suspense } from "react";
import { GoalsPage } from "@/components/goals/goals-page";

export const metadata: Metadata = { title: "Objectifs" };

export default function Page() {
  return <Suspense><GoalsPage /></Suspense>;
}
