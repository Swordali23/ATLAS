"use client";

import * as React from "react";
import { mutate } from "swr";
import { Card } from "@/components/ui/basics";
import { toNumber } from "@/components/ui/fields";
import { api } from "@/lib/client";

export type Form = Record<string, string>;

/** Formulaire dont les valeurs sont enregistrées, avec un petit délai. */
export function useSaved(key: "mortgage" | "retirement" | "outlook", saved: Form | null, defaults: Form) {
  const [form, setForm] = React.useState<Form>(() => ({ ...defaults, ...saved }));
  const waiting = React.useRef<Form | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const store = React.useCallback(() => { clearTimeout(timer.current); if (waiting.current) api("PUT", "/api/settings", { key, value: waiting.current }).catch(() => {}); waiting.current = null; }, [key]);
  // Changer d'onglet ou de page juste après une frappe ne perd rien.
  React.useEffect(() => store, [store]);
  const set = (changes: Form) => {
    const value = { ...form, ...changes };
    setForm(value);
    waiting.current = value;
    void mutate(`/api/settings?key=${key}`, { value }, false);
    clearTimeout(timer.current);
    timer.current = setTimeout(store, 600);
  };
  return [form, set] as const;
}
export const num = (s: string, max = 1e10) => Math.min(max, Math.max(0, toNumber(s) ?? 0));
/** Ce qui empêche de calculer avec cette valeur, ou rien. Jamais de correction en silence. */
export const problem = (s: string, max = 1e10, unit = "") => { if (!s.trim()) return null; const n = toNumber(s); return n === null || n < 0 ? "Nombre non valide" : n > max ? `${max.toLocaleString("fr-FR")}${unit && ` ${unit}`} au maximum` : null; };
export const wrongs = (s: Form, limits: Record<string, [number, string] | []>): Record<string, string | null> => Object.fromEntries(Object.entries(limits).map(([k, [max, unit]]) => [k, problem(s[k] ?? "", max, unit)]));

export const Fix = () => <Card className="grid min-h-48 place-items-center p-6 text-center text-muted">Corrigez la valeur signalée pour voir le résultat.</Card>;
