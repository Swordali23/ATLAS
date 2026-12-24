"use client";

import { toast } from "sonner";
import { api, errorMessage, save } from "@/lib/client";
import { cleanLabel } from "@/lib/import/labels";
import { plural } from "@/lib/text";

/** Après un reclassement : propose de retenir la règle, et de corriger les opérations semblables. */
export async function offerRule(label: string, kind: "expense" | "income", category: string) {
  try {
    const { count } = await api<{ count: number }>("GET", `/api/transactions/similar?${new URLSearchParams({ label, kind, category })}`);
    toast(`Toujours classer « ${cleanLabel(label)} » dans ${category} ?`, {
      description: count ? `${plural(count, "autre opération semblable sera reclassée", "autres opérations semblables seront reclassées")}.` : "Atlas s’en souviendra au prochain import.",
      duration: 10_000,
      action: { label: "Oui", onClick: () => { save("POST", "/api/rules", { label, kind, category, applyToExisting: true }).then(() => toast.success("C’est retenu"), (e) => toast.error(errorMessage(e))); } },
    });
  } catch { /* simple suggestion : pas d'erreur à montrer */ }
}
