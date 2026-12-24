"use client";

import { Command } from "cmdk";
import { Check, ChevronDown, Plus, Undo2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { useField } from "@/components/ui/fields";
import { errorMessage, save, useApi } from "@/lib/client";
import { COLORS } from "@/lib/palette";
import { normalize } from "@/lib/text";
import type { CategoryDto } from "@/lib/server/queries";
import { cn } from "@/lib/utils";
import { IconTile } from "./icon";
import { Popover } from "./ui/menu";

export const useCategories = () => {
  const { data } = useApi<CategoryDto[]>("/api/categories");
  return React.useMemo(() => {
    const all = data ?? [];
    const index = new Map(all.map((c) => [`${c.kind}:${c.name}`, c]));
    return { all, loaded: !!data, find: (name: string, kind: string) => index.get(`${kind}:${name}`), of: (kind: "expense" | "income") => all.filter((c) => c.kind === kind && !c.isArchived) };
  }, [data]);
};

/** Le nom exact d'abord, puis le début d'un mot : « sport » trouve Sport avant Transport. */
const rank = (value: string, search: string) => {
  const v = normalize(value).replace(/^rembourse /, ""), s = normalize(search);
  return v === s ? 1 : v.startsWith(s) ? 0.8 : v.includes(` ${s}`) ? 0.6 : v.includes(s) ? 0.3 : 0;
};

/**
 * Liste de catégories avec recherche ; taper un nom inconnu propose de le créer.
 * `refund` présent : une rentrée d'argent peut aussi venir en déduction d'une catégorie de dépense.
 */
export function CategoryPicker({ kind, value, onChange, trigger, className, compact, refund }: { refund?: boolean; kind: "expense" | "income"; value: string; onChange: (name: string, refund: boolean) => void; trigger?: React.ReactNode; className?: string; compact?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const field = useField();
  const { of, all, find } = useCategories();
  const current = find(value, refund ? "expense" : kind);
  const refundable = kind === "income" && refund !== undefined ? of("expense").filter((c) => !c.isNeutral) : [];
  const exact = [...all.filter((c) => c.kind === kind), ...refundable].some((c) => c.name.toLowerCase() === q.trim().toLowerCase());
  const pick = (name: string, back = false) => { setOpen(false); setQ(""); if (name !== value || back !== !!refund) onChange(name, back); };
  const line = (c: CategoryDto, back = false) => (
    <Command.Item key={c.id} value={back ? `rembourse ${c.name}` : c.name} onSelect={() => pick(c.name, back)} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 data-[selected=true]:bg-sunken">
      <IconTile icon={c.icon} color={c.color} size="sm" /><span className="flex-1 truncate">{c.name}</span>{c.name === value && back === !!refund && <Check className="size-4 text-primary" />}
    </Command.Item>);
  const create = async () => {
    try {
      const c = await save<CategoryDto>("POST", "/api/categories", { name: q.trim(), kind, color: COLORS[all.length % 15] });
      toast.success(`Catégorie « ${c.name} » créée`);
      pick(c.name);
    } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (!v) setQ(""); }} className="w-72 p-0" trigger={trigger ?? (
      <button type="button" id={field.id} aria-label={`${field.label ?? "Catégorie"} : ${value || "à choisir"}`} aria-describedby={field.describedBy} className={cn(compact
        ? "flex max-w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-sm hover:bg-sunken"
        : "flex h-10 w-full items-center gap-2 rounded-lg border border-line-strong/60 bg-surface pl-2 pr-3 text-left hover:border-line-strong", !current && "pl-3", className)}>
        {current && <IconTile icon={current.icon} color={current.color} size="sm" />}
        <span className={cn("truncate", !value && "text-muted")}>{value || "Choisir une catégorie"}</span>{refund && <Undo2 className="size-3.5 shrink-0 text-muted" aria-label="Remboursement" />}
        <ChevronDown className="ml-auto size-4 shrink-0 text-muted" />
      </button>
    )}>
      <Command filter={rank}>
        <div className="border-b border-line p-2"><Command.Input value={q} onValueChange={setQ} placeholder="Chercher ou créer…" aria-label="Chercher ou créer une catégorie" className="h-9 w-full rounded-lg bg-sunken px-3 outline-none placeholder:text-muted" /></div>
        <Command.List className="max-h-72 overflow-y-auto p-1">
          {of(kind).map((c) => line(c))}
          {refundable.length > 0 && <Command.Group heading="Rembourse une dépense" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-sm [&_[cmdk-group-heading]]:text-muted">{refundable.map((c) => line(c, true))}</Command.Group>}
          {q.trim().length > 1 && !exact && <Command.Item forceMount value={`créer ${q}`} onSelect={create} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-primary data-[selected=true]:bg-primary-soft"><Plus className="size-4" />Créer « {q.trim()} »</Command.Item>}
        </Command.List>
      </Command>
    </Popover>
  );
}
