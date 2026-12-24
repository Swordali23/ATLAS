"use client";

import { Split, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { CategoryPicker, useCategories } from "@/components/category-picker";
import { IconTile } from "@/components/icon";
import { useTxEditor } from "@/components/layout/shell";
import { Money, useMoney } from "@/components/privacy";
import { Checkbox } from "@/components/ui/basics";
import { errorMessage, save } from "@/lib/client";
import { formatDayShort } from "@/lib/dates";
import { categoryKind } from "@/lib/report";
import type { TxDto } from "@/lib/server/queries";
import { cn } from "@/lib/utils";
import { offerRule } from "./learn";

export function TransactionRow({ tx, selected, onSelect, showDate, accounts }: { tx: TxDto; selected?: boolean; onSelect?: (v: boolean) => void; showDate?: boolean; accounts?: Map<string, string> }) {
  const { edit } = useTxEditor();
  const { find } = useCategories();
  const c = find(tx.category, categoryKind(tx));
  const transfer = tx.type === "transfer";
  // Avec un seul compte, son nom sur chaque ligne n'apprend rien.
  const where = !accounts || accounts.size > 1 || transfer ? `${tx.account.name}${transfer && tx.toAccountId ? ` vers ${accounts?.get(tx.toAccountId) ?? "un autre compte"}` : ""}` : "";
  const m = useMoney(), part = `Partie d’un paiement de ${m.full(tx.splitTotal ?? tx.amount, tx.account.currency)}`;
  const signed = tx.type === "income" ? tx.amount : -tx.amount;
  const change = async (category: string, refund: boolean) => {
    try { await save("PATCH", `/api/transactions/${tx.id}`, { category, refund }); if (!transfer && !refund && !tx.splitId) void offerRule(tx.rawLabel ?? tx.description, tx.type as "income" | "expense", category); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <li className={cn("group flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-sunken/60", selected && "bg-primary-soft hover:bg-primary-soft")}>
      {onSelect && <Checkbox checked={!!selected} onCheckedChange={(v) => onSelect(v === true)} aria-label={`Sélectionner ${tx.description}`} />}
      <IconTile icon={transfer ? "arrow-left-right" : c?.icon ?? "tag"} color={transfer ? "gray" : c?.color ?? "gray"} className={onSelect ? "hidden sm:grid" : undefined} />
      <button type="button" onClick={() => edit(tx)} className="min-w-0 flex-1 rounded text-left"><span className="flex items-center gap-1.5"><span className="truncate font-medium">{tx.description}</span>{tx.splitId && <span title={part} className="shrink-0 text-muted"><Split className="size-3.5" aria-hidden /><span className="sr-only">{part}</span></span>}</span><span className="block truncate text-sm text-muted">{showDate && formatDayShort(tx.date)}{!transfer && <span className="sm:hidden">{showDate && ", "}{tx.category === "Autre" ? <span className="font-medium text-warn">À classer</span> : tx.refund ? `${tx.category}, remboursé` : tx.category}</span>}{where && <span className={cn(showDate && !transfer && "hidden sm:inline")}>{showDate ? ", " : !transfer && <span className="sm:hidden">, </span>}{where}</span>}</span></button>
      <div className="hidden w-40 shrink-0 sm:block">{!transfer && <CategoryPicker compact kind={tx.type as "income" | "expense"} refund={tx.type === "income" ? tx.refund : undefined} value={tx.category} onChange={change} className={tx.category === "Autre" ? "text-warn" : "text-muted"} trigger={<button type="button" aria-label={`Changer la catégorie, actuellement ${tx.category}${tx.refund ? ", remboursement" : ""}`} className={cn("flex max-w-full items-center gap-1.5 rounded-lg px-2 py-1 text-sm hover:bg-surface hover:text-ink", tx.category === "Autre" ? "bg-warn-soft font-medium text-warn" : "text-muted")}><span className="truncate">{tx.category === "Autre" ? "À classer" : tx.category}</span>{tx.refund && <Undo2 className="size-3.5 shrink-0" />}</button>} />}</div>
      <Money value={transfer ? tx.amount : signed} sign={!transfer} currency={tx.account.currency} className={cn("min-w-24 shrink-0 text-right font-semibold", tx.type === "income" && "text-good", (transfer || c?.isNeutral) && "font-medium text-muted")} />
    </li>
  );
}
