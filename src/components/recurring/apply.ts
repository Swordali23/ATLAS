import { toast } from "sonner";
import { api, refresh } from "@/lib/client";
import { plural } from "@/lib/text";

/** Enregistre les échéances automatiques arrivées à terme et le dit. */
export async function applyDue() {
  const r = await api<{ applied: number }>("POST", "/api/recurring/apply");
  if (!r.applied) return;
  void refresh();
  toast.success(`${plural(r.applied, "échéance enregistrée", "échéances enregistrées")} automatiquement`);
}
