import "server-only";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isValidDay, isValidMonth, toDate } from "@/lib/dates";
import { ensureSeed } from "./seed";

z.config(z.locales.fr());

/** Erreur dont le message est destiné à l'utilisateur. */
export class ApiError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}
export const notFound = (what = "Élément") => new ApiError(`${what} introuvable. La page n’est peut-être plus à jour.`, 404);

type Params = Record<string, string>;
interface Context {
  params: Params; query: URLSearchParams;
  body: <T extends z.ZodType>(schema: T) => Promise<z.output<T>>;
  /** Fichier envoyé tel quel. */
  bytes: () => Promise<Buffer>;
  /** Champs envoyés seulement : un champ absent garde sa valeur, sans valeur par défaut. */
  patch: <T extends z.ZodObject>(schema: T) => Promise<Partial<z.output<T>>>;
}

/** Enveloppe commune des routes : premier lancement, validation, erreurs lisibles. */
export function route(fn: (ctx: Context) => Promise<unknown>) {
  return async (request: Request, { params }: { params: Promise<Params> }) => {
    try {
      await ensureSeed();
      const read = async () => { try { return (await request.json()) as unknown; } catch { throw new ApiError("Requête illisible."); } };
      const result = await fn({
        params: (await params) ?? {},
        query: new URL(request.url).searchParams,
        body: async (schema) => schema.parse(await read()),
        bytes: async () => Buffer.from(await request.arrayBuffer()),
        patch: async <T extends z.ZodObject>(schema: T) => {
          const json = await read();
          const data = schema.partial().parse(json) as Record<string, unknown>;
          return Object.fromEntries(Object.entries(data).filter(([k]) => k in (json as object))) as Partial<z.output<T>>;
        },
      });
      return result instanceof Response ? result : NextResponse.json(result ?? { ok: true });
    } catch (error) {
      if (error instanceof ApiError) return NextResponse.json({ error: error.message }, { status: error.status });
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: explain(error.issues[0]) }, { status: 400 });
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2025") return NextResponse.json({ error: notFound().message }, { status: 404 });
        if (error.code === "P2002") return NextResponse.json({ error: "Cet élément existe déjà." }, { status: 409 });
        if (error.code === "P2003") return NextResponse.json({ error: "L’élément lié n’existe plus." }, { status: 409 });
      }
      console.error(error);
      return NextResponse.json({ error: "Une erreur inattendue s’est produite. Rien n’a été enregistré." }, { status: 500 });
    }
  };
}

/** Les formulaires vérifient avant d'envoyer : ce message ne sert que de filet, sans nom de champ technique. */
function explain(issue: z.core.$ZodIssue): string {
  if (issue.code === "too_big") return issue.origin === "string" ? `Un texte est trop long : ${issue.maximum} caractères au maximum.` : issue.origin === "array" ? `Trop d’éléments à la fois : ${issue.maximum} au maximum.` : `Un nombre est trop grand : ${Number(issue.maximum).toLocaleString("fr-FR")} au maximum.`;
  if (issue.code === "too_small") return issue.origin === "string" ? "Un champ obligatoire est vide." : issue.origin === "array" ? "Rien à enregistrer." : `Un nombre est trop petit : ${issue.inclusive ? "" : "plus de "}${Number(issue.minimum).toLocaleString("fr-FR")}${issue.inclusive ? " au minimum" : ""}.`;
  if (issue.code === "custom") return `Une valeur n’est pas acceptée : ${issue.message}.`;
  return "Une valeur manque ou n’est pas lisible. Vérifiez votre saisie.";
}

// ─── Types de champs ─────────────────────────────────────────────────────────

const MAX = 1_000_000_000;
export const f = {
  text: z.string().trim().min(1).max(200),
  longText: z.string().trim().max(2000),
  money: z.number().min(-MAX).max(MAX),
  positive: z.number().positive().max(MAX),
  amount: z.number().min(0.005, "montant trop petit").max(MAX),
  zeroPlus: z.number().min(0).max(MAX),
  day: z.string().refine(isValidDay, "date attendue"),
  month: z.string().refine(isValidMonth, "mois attendu"),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "code de devise à 3 lettres attendu"),
  color: z.string().max(30),
  icon: z.string().max(40),
  id: z.string().min(1).max(60),
};

/** Remplace les jours « AAAA-MM-JJ » par des dates pour Prisma ; laisse null et undefined. */
export function withDates<T extends object, K extends keyof T>(data: T, ...keys: K[]) {
  const out = { ...data } as Record<string, unknown>;
  for (const k of keys) { const v = data[k]; if (typeof v === "string") out[k as string] = toDate(v); }
  return out as { [P in keyof T]: P extends K ? (T[P] extends string ? Date : Exclude<T[P], string> | Date) : T[P] };
}
