import { toast } from "sonner";
import { errorMessage, save } from "@/lib/client";

/** Supprime tout de suite, et laisse dix secondes pour revenir en arrière. */
export async function removeTransactions(ids: string[]) {
  const { removed } = await save<{ removed: { id: string }[] }>("DELETE", "/api/transactions", { ids });
  const many = removed.length > 1;
  const restore = async () => {
    try { await save("POST", "/api/transactions/restore", { items: removed }); toast.success(many ? "Opérations remises en place" : "Opération remise en place"); } catch (e) { toast.error(errorMessage(e)); }
  };
  toast.success(many ? `${removed.length} opérations supprimées` : "Opération supprimée", { duration: 10_000, action: { label: "Annuler", onClick: () => void restore() } });
}
