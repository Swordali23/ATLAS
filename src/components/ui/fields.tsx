"use client";

import * as S from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import * as React from "react";
import { groupDigits, parseAmountExpression } from "@/lib/money";
import { cn } from "@/lib/utils";

const box = "w-full rounded-lg border border-line-strong/60 bg-surface px-3 text-ink transition-colors placeholder:text-muted/70 hover:border-line-strong focus-visible:border-primary focus-visible:outline-offset-0 disabled:opacity-60 aria-invalid:border-bad-fill";

const FieldContext = React.createContext<{ id?: string; label?: string; describedBy?: string; invalid?: boolean }>({});
/** Pour un champ maison placé dans `Field` : son identifiant, son libellé, son aide. */
export const useField = () => React.useContext(FieldContext);

export function Field({ label, hint, error, optional, children, className }: { label: string; hint?: React.ReactNode; error?: string | null; optional?: boolean; children: React.ReactNode; className?: string }) {
  const id = React.useId();
  const note = error || hint;
  return (
    <FieldContext.Provider value={{ id, label, describedBy: note ? `${id}-n` : undefined, invalid: !!error }}>
      <div className={cn("min-w-0 space-y-1.5", className)}>
        <label htmlFor={id} className="block text-sm font-medium">{label}{optional && <span className="font-normal text-muted"> (facultatif)</span>}</label>
        {children}
        {note && <p id={`${id}-n`} className={cn("text-sm", error ? "text-bad" : "text-muted")}>{note}</p>}
      </div>
    </FieldContext.Provider>
  );
}

export function Input({ className, ...p }: React.ComponentProps<"input">) {
  const c = React.useContext(FieldContext);
  return <input id={c.id} aria-describedby={c.describedBy} aria-invalid={c.invalid || undefined} {...p} className={cn(box, "h-10", className)} />;
}

export function Textarea({ className, ...p }: React.ComponentProps<"textarea">) {
  const c = React.useContext(FieldContext);
  return <textarea id={c.id} aria-describedby={c.describedBy} rows={2} {...p} className={cn(box, "py-2", className)} />;
}

/** Texte saisi → nombre, ou null si vide ou illisible. */
export const toNumber = (s: string) => parseAmountExpression(s);
export const fromNumber = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(Math.round(n * 1e8) / 1e8).replace(".", ","));

/** Un montant s’écrit « 20,50 », un taux ou une quantité « 20,5 ». */
const fromAmount = (n: number, suffix: string) => { const s = fromNumber(n); return /^[€$£]$/.test(suffix) && /,\d$/.test(s) ? `${s}0` : s; };

/** Champ montant : accepte « 1 234,56 » et les petits calculs (« 12,50+8 »). */
export function AmountInput({ value, onValue, suffix = "€", className, onBlur, placeholder, ...p }: Omit<React.ComponentProps<"input">, "value" | "onChange"> & { value: string; onValue: (v: string) => void; suffix?: string }) {
  const c = React.useContext(FieldContext);
  // Le texte ne change jamais tout seul pendant la saisie : la sélection serait perdue.
  const [typing, setTyping] = React.useState(false);
  return (
    <div className="relative">
      <input id={c.id} aria-describedby={c.describedBy} aria-invalid={c.invalid || undefined} inputMode="decimal" autoComplete="off" placeholder={placeholder && groupDigits(placeholder)} {...p} value={typing ? value : groupDigits(value)} onChange={(e) => { setTyping(true); onValue(e.target.value); }}
        onBlur={(e) => { if (typing) { const v = e.target.value.replace(/\s/g, ""), n = toNumber(v); setTyping(false); onValue(n !== null && /[+*/×÷]|\d-/.test(v) ? fromAmount(n, suffix) : n !== null ? v : e.target.value); } onBlur?.(e); }}
        className={cn(box, "num h-10", suffix && "pr-9", className)} />
      {suffix && <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-muted">{suffix}</span>}
    </div>
  );
}

export interface Option<T extends string = string> { value: T; label: React.ReactNode; hint?: string }

export function Select<T extends string>({ value, onChange, options, placeholder = "Choisir", className, label, size = "md" }: { value: T | ""; onChange: (v: T) => void; options: Option<T>[]; placeholder?: string; className?: string; label?: string; size?: "sm" | "md" }) {
  const c = React.useContext(FieldContext);
  return (
    <S.Root value={value} onValueChange={(v) => onChange(v as T)}>
      <S.Trigger id={c.id} aria-label={label} aria-describedby={c.describedBy} aria-invalid={c.invalid || undefined} className={cn(box, "flex items-center justify-between gap-2 text-left data-[placeholder]:text-muted", size === "sm" ? "h-8 px-2.5 text-sm" : "h-10", className)}>
        <span className="truncate"><S.Value placeholder={placeholder} /></span><S.Icon><ChevronDown className="size-4 text-muted" /></S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" sideOffset={4} collisionPadding={8} className="z-[60] max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1rem)] animate-fade overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
          <S.Viewport className="p-1">
            {options.map((o) => (
              <S.Item key={o.value} value={o.value} className="flex cursor-pointer select-none items-center justify-between gap-3 rounded-lg px-2.5 py-2 outline-none data-[highlighted]:bg-sunken">
                <span className="min-w-0 truncate"><S.ItemText>{o.label}</S.ItemText></span>{o.hint && <span className="ml-auto shrink-0 text-sm text-muted">{o.hint}</span>}
                <S.ItemIndicator><Check className="size-4 text-primary" /></S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}
