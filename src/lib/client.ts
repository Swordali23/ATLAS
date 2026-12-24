"use client";

import { useEffect } from "react";
import useSWR, { mutate, type SWRConfiguration } from "swr";

export async function api<T = unknown>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method, ...(body instanceof Blob ? { headers: { "Content-Type": "application/octet-stream" }, body } : body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
  } catch {
    throw new Error("Atlas ne répond plus. Vérifiez que sa fenêtre de lancement est toujours ouverte.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data as { error?: string } | null)?.error ?? "Une erreur inattendue s’est produite.");
  return data as T;
}

const fetcher = (url: string) => api("GET", url);

export function useApi<T>(url: string | null, options?: SWRConfiguration<T>) {
  const r = useSWR<T, Error>(url, fetcher as (u: string) => Promise<T>, { revalidateOnFocus: false, keepPreviousData: true, ...options });
  // Réponse avec les derniers cours connus : les nouveaux sont en route, on redemande.
  const waiting = !!(r.data as { refreshing?: boolean } | undefined)?.refreshing, reload = r.mutate;
  useEffect(() => { if (!waiting) return; const t = setInterval(() => void reload(), 1000); return () => clearInterval(t); }, [waiting, reload]);
  return r;
}

/** Change l'adresse sans repasser par le serveur : onglet, mois ou filtre immédiat. */
export const replaceUrl = (url: string) => window.history.replaceState(null, "", url);

/** Après une modification, tout ce qui est affiché se remet à jour. */
export const refresh = () => mutate((key) => typeof key === "string" && key.startsWith("/api/") && !key.startsWith("/api/market"));

/** Enregistre puis rafraîchit l'écran. */
export async function save<T = unknown>(method: "POST" | "PUT" | "PATCH" | "DELETE", url: string, body?: unknown): Promise<T> {
  const r = await api<T>(method, url, body);
  await refresh();
  return r;
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Une erreur inattendue s’est produite.");
