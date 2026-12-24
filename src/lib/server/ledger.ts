import "server-only";
import type { Prisma } from "@prisma/client";
import { round2 } from "@/lib/money";
import { ApiError } from "./api";

export type Tx = Prisma.TransactionClient;
interface Entry { type: string; amount: number; accountId: string; toAccountId?: string | null }

/** Effet d'une opération sur les soldes. */
export function effects(e: Entry): [string, number][] {
  if (e.type === "income") return [[e.accountId, e.amount]];
  if (e.type === "expense") return [[e.accountId, -e.amount]];
  if (e.type === "transfer" && e.toAccountId) return [[e.accountId, -e.amount], [e.toAccountId, e.amount]];
  return [];
}

/** Applique des variations de solde, arrondies au centime. `sign = -1` annule. */
export async function moveBalances(tx: Tx, entries: Entry[], sign: 1 | -1 = 1) {
  const deltas = new Map<string, number>();
  for (const e of entries) for (const [id, d] of effects(e)) deltas.set(id, (deltas.get(id) ?? 0) + d * sign);
  for (const [id, delta] of deltas) await adjust(tx, id, delta);
}

export async function adjust(tx: Tx, accountId: string, delta: number) {
  if (round2(delta) === 0) return;
  const account = await tx.account.findUnique({ where: { id: accountId }, select: { balance: true } });
  if (!account) return; // compte supprimé depuis : plus de solde à corriger
  await tx.account.update({ where: { id: accountId }, data: { balance: round2(account.balance + delta) } });
}

export async function checkEntry(tx: Tx, e: Entry) {
  const from = await tx.account.findUnique({ where: { id: e.accountId } });
  if (!from) throw new ApiError("Ce compte n’existe plus.", 404);
  if (e.type === "transfer") {
    if (!e.toAccountId) throw new ApiError("Choisissez le compte qui reçoit le virement.");
    if (e.toAccountId === e.accountId) throw new ApiError("Un virement doit relier deux comptes différents.");
    const to = await tx.account.findUnique({ where: { id: e.toAccountId } });
    if (!to) throw new ApiError("Le compte qui reçoit le virement n’existe plus.", 404);
    if (to.currency !== from.currency) throw new ApiError(`Ces comptes n’ont pas la même devise (${from.currency} et ${to.currency}). Saisissez une dépense sur l’un et un revenu sur l’autre, dans la catégorie « Virement interne ».`);
  }
}
