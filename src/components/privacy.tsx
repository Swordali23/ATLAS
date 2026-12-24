"use client";

import * as React from "react";
import { axisFormat, formatMoney, formatMoneyRound, formatPrice, formatQuantity } from "@/lib/money";
import { cn } from "@/lib/utils";

const KEY = "atlas-privacy";
const listeners = new Set<() => void>();
const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
const subscribe = (l: () => void) => { listeners.add(l); window.addEventListener("storage", l); return () => { listeners.delete(l); window.removeEventListener("storage", l); }; };

/** Mode discret : remplace tous les montants par des points. */
export function usePrivacy() {
  const hidden = React.useSyncExternalStore(subscribe, read, () => false);
  const toggle = React.useCallback(() => { try { localStorage.setItem(KEY, read() ? "0" : "1"); } catch { /* stockage bloqué */ } listeners.forEach((l) => l()); }, []);
  return { hidden, toggle };
}

const DOTS = "••••";
export function useMoney() {
  const { hidden } = usePrivacy();
  return React.useMemo(() => ({
    full: (n: number, currency?: string) => (hidden ? DOTS : formatMoney(n, currency)),
    round: (n: number, currency?: string) => (hidden ? DOTS : formatMoneyRound(n, currency)),
    axis: (ticks: number[]) => (hidden ? () => DOTS : axisFormat(ticks)),
    quantity: (n: number) => (hidden ? DOTS : formatQuantity(n)),
    price: (n: number, currency?: string) => formatPrice(n, currency),
    hidden,
  }), [hidden]);
}

/** Montant. `sign` ajoute + ou −, `tone` colore selon le signe. */
export function Money({ value, currency, sign, tone, round, className }: { value: number; currency?: string; sign?: boolean; tone?: boolean; round?: boolean; className?: string }) {
  const m = useMoney();
  const text = (round ? m.round : m.full)(sign ? Math.abs(value) : value, currency);
  return <span className={cn("num whitespace-nowrap", tone && value > 0 && "text-good", tone && value < 0 && "text-bad", className)}>{sign && !m.hidden && (value > 0 ? "+" : value < 0 ? "−" : "")}{text}</span>;
}
