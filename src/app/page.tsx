import type { Metadata } from "next";
import { Suspense } from "react";
import { HomePage } from "@/components/home/home-page";

export const metadata: Metadata = { title: "Accueil" };

export default function Page() {
  return <Suspense><HomePage /></Suspense>;
}
