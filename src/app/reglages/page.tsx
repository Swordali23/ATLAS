import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsPage } from "@/components/settings/settings-page";

export const metadata: Metadata = { title: "Réglages" };

export default function Page() {
  return <Suspense><SettingsPage /></Suspense>;
}
