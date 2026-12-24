"use client";

import { ErrorState, Card } from "@/components/ui/basics";
import { Page } from "@/components/layout/page";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <Page title="Un problème est survenu"><Card><ErrorState error={new Error("Cette page n’a pas pu s’afficher. Vos données sont intactes.")} retry={reset} /></Card></Page>;
}
