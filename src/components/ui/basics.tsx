"use client";

import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { Check, CircleAlert, Minus, RefreshCw } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export const Card = ({ className, ...p }: React.ComponentProps<"section">) => <section className={cn("rounded-2xl border border-line bg-surface shadow-card", className)} {...p} />;

export function CardHeader({ title, hint, children, className }: { title: React.ReactNode; hint?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pt-5", className)}>
      <div className="min-w-0"><h2 className="text-lg font-semibold leading-snug">{title}</h2>{hint && <p className="text-sm text-muted">{hint}</p>}</div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("animate-pulse rounded-lg bg-sunken", className)} />;

export const Badge = ({ tone = "neutral", className, ...p }: React.ComponentProps<"span"> & { tone?: "neutral" | "good" | "bad" | "warn" | "primary" }) => (
  <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium [&_svg]:size-3", {
    neutral: "bg-sunken text-muted", good: "bg-good-soft text-good", bad: "bg-bad-soft text-bad", warn: "bg-warn-soft text-warn", primary: "bg-primary-soft text-primary",
  }[tone], className)} {...p} />
);

export function Empty({ icon: Icon, title, children, action }: { icon: React.ComponentType<{ className?: string }>; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-xl bg-primary-soft text-primary"><Icon className="size-6" /></span>
      <h3 className="text-lg font-semibold">{title}</h3>
      {children && <p className="mt-1 max-w-md text-muted">{children}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: Error; retry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <CircleAlert className="size-7 text-bad" /><p className="max-w-md">{error.message}</p>
      {retry && <Button variant="secondary" size="sm" onClick={retry}><RefreshCw />Réessayer</Button>}
    </div>
  );
}

export function Notice({ tone = "neutral", icon: Icon, children, className }: { tone?: "neutral" | "warn" | "bad" | "good" | "primary"; icon?: React.ComponentType<{ className?: string }>; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start gap-3 rounded-xl px-4 py-3 text-sm", { neutral: "bg-sunken", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad", good: "bg-good-soft text-good", primary: "bg-primary-soft text-primary" }[tone], className)}>
      {Icon && <Icon className="mt-0.5 size-4 shrink-0" />}<div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export const Switch = (p: React.ComponentProps<typeof SwitchPrimitive.Root>) => (
  <SwitchPrimitive.Root {...p} className={cn("relative h-6 w-10 shrink-0 rounded-full bg-line-strong transition-colors data-[state=checked]:bg-primary disabled:opacity-50", p.className)}>
    <SwitchPrimitive.Thumb className="block size-5 translate-x-0.5 rounded-full bg-surface shadow transition-transform data-[state=checked]:translate-x-[18px]" />
  </SwitchPrimitive.Root>
);

/** Interrupteur avec son texte, toute la ligne est cliquable. */
export function SwitchRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = React.useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="flex-1"><span className="font-medium">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export const Checkbox = ({ className, ...p }: React.ComponentProps<typeof CheckboxPrimitive.Root>) => (
  <CheckboxPrimitive.Root {...p} className={cn("relative grid size-5 shrink-0 place-items-center rounded-md after:absolute after:-inset-2.5 border-[1.5px] border-line-strong bg-surface text-on-primary data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary", className)}>
    <CheckboxPrimitive.Indicator>{p.checked === "indeterminate" ? <Minus className="size-3.5" strokeWidth={3} /> : <Check className="size-3.5" strokeWidth={3} />}</CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
);

export const TooltipProvider = TooltipPrimitive.Provider;
export function Tip({ text, children }: { text: React.ReactNode; children: React.ReactNode }) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal><TooltipPrimitive.Content sideOffset={6} collisionPadding={8} className="z-[70] max-w-64 animate-fade rounded-lg bg-ink px-2.5 py-1.5 text-xs text-bg shadow-pop">{text}</TooltipPrimitive.Content></TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

/** Choix exclusif court, tout visible. */
export function Segmented<T extends string>({ value, onChange, options, label, className, size = "md" }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode }[]; label: string; className?: string; size?: "sm" | "md" }) {
  const move = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = (i + d + options.length) % options.length;
    onChange(options[next].value);
    (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
  };
  // Sur un petit écran, le choix actif peut être hors du cadre.
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { const el = box.current, on = el?.querySelector<HTMLElement>("[aria-checked=true]"); if (el && on && el.scrollWidth > el.clientWidth) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; }, [value]);
  return (
    <div ref={box} role="radiogroup" aria-label={label} className={cn("relative inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-sunken p-1", className)}>
      {options.map((o, i) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} tabIndex={value === o.value ? 0 : -1} onClick={() => onChange(o.value)} onKeyDown={(e) => move(e, i)}
          className={cn("flex-1 whitespace-nowrap rounded-lg font-medium transition-colors", size === "sm" ? "px-2.5 py-1 text-sm" : "px-2.5 py-1.5 sm:px-3.5", value === o.value ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink")}>{o.label}</button>
      ))}
    </div>
  );
}

/** Jauge. `mark` place un repère, par exemple la part du mois écoulée. */
export function Meter({ value, max, tone = "ok", color, mark, className, label }: { value: number; max: number; tone?: "ok" | "warn" | "over" | "none"; color?: string; mark?: number; className?: string; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : value > 0 ? 100 : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} className={cn("relative h-2", className)}>
      <div className="h-full overflow-hidden rounded-full bg-sunken">
        <div className={cn("h-full rounded-full transition-[width] duration-500", tone === "over" ? "bg-bad-fill" : tone === "warn" ? "bg-warn-fill" : "bg-primary")} style={{ width: `${pct}%`, ...(color && tone !== "over" && tone !== "warn" ? { background: color } : {}) }} />
      </div>
      {mark !== undefined && mark > 0 && mark < 1 && <span aria-hidden className="absolute -top-0.5 h-[calc(100%+4px)] w-0.5 rounded bg-ink/60" style={{ left: `${mark * 100}%` }} />}
    </div>
  );
}
