"use client";

import * as M from "@radix-ui/react-dropdown-menu";
import * as P from "@radix-ui/react-popover";
import * as React from "react";
import { cn } from "@/lib/utils";

const panel = "z-[60] animate-fade rounded-xl border border-line bg-surface shadow-pop outline-none";

// Une action part une fois le menu refermé : la fenêtre qu'elle ouvre garde alors le curseur.
const Later = React.createContext<(fn: () => void) => void>((fn) => fn());

export function Menu({ trigger, children, align = "end" }: { trigger: React.ReactNode; children: React.ReactNode; align?: "start" | "end" }) {
  const next = React.useRef<(() => void) | null>(null);
  const later = React.useCallback((fn: () => void) => { next.current = fn; }, []);
  return <Later.Provider value={later}><M.Root><M.Trigger asChild>{trigger}</M.Trigger><M.Portal><M.Content onCloseAutoFocus={() => { const fn = next.current; next.current = null; if (fn) setTimeout(fn); }} align={align} sideOffset={4} collisionPadding={8} className={cn(panel, "min-w-48 p-1")}>{children}</M.Content></M.Portal></M.Root></Later.Provider>;
}
export function MenuItem({ danger, className, onSelect, ...p }: Omit<React.ComponentProps<typeof M.Item>, "onSelect"> & { danger?: boolean; onSelect?: () => void }) {
  const later = React.useContext(Later);
  return <M.Item {...p} onSelect={() => { if (onSelect) later(onSelect); }} className={cn("flex cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 py-2 outline-none data-[highlighted]:bg-sunken [&_svg]:size-4 [&_svg]:text-muted", danger && "text-bad data-[highlighted]:bg-bad-soft [&_svg]:text-bad", className)} />;
}
export const MenuSeparator = () => <M.Separator className="my-1 h-px bg-line" />;

export function Popover({ open, onOpenChange, trigger, children, align = "start", className }: { open?: boolean; onOpenChange?: (v: boolean) => void; trigger: React.ReactNode; children: React.ReactNode; align?: "start" | "end" | "center"; className?: string }) {
  return <P.Root open={open} onOpenChange={onOpenChange}><P.Trigger asChild>{trigger}</P.Trigger><P.Portal><P.Content align={align} sideOffset={4} collisionPadding={8} className={cn(panel, className)}>{children}</P.Content></P.Portal></P.Root>;
}
