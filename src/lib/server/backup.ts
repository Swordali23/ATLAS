import "server-only";
import { copyFile, mkdir, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";
import { copyDate } from "@/lib/copies";
import { toDay } from "@/lib/dates";
import { ApiError } from "@/lib/server/api";
import { resetSeed } from "@/lib/server/seed";
import { prisma } from "@/lib/prisma";

// Dans l'ordre des dépendances : un parent est toujours créé avant ses enfants.
const TABLES = ["Setting", "Category", "Budget", "CategoryRule", "BudgetCategory", "Account", "ImportBatch", "Transaction", "RecurringTransaction", "SavingsGoal", "Portfolio", "AssuranceVie", "Holding", "InvestmentTransaction", "PriceAlert", "Loan", "RealEstate", "Asset", "Snapshot"] as const;
type Table = (typeof TABLES)[number];
type Row = Record<string, unknown>;
export type Dump = Partial<Record<Table, Row[]>>;

interface Delegate { findMany(): Promise<Row[]>; deleteMany(): Promise<unknown>; createMany(a: { data: Row[] }): Promise<unknown>; count(): Promise<number> }
const table = (client: unknown, name: Table) => (client as Record<string, Delegate>)[name.charAt(0).toLowerCase() + name.slice(1)];

export async function dump() {
  const data: Dump = {};
  for (const t of TABLES) data[t] = await table(prisma, t).findMany();
  return { app: "atlas", version: 2, exportedAt: new Date().toISOString(), data };
}

// Next compile ce fichier : le chemin est résolu depuis le dossier du projet.
const projectRoot = () => /* turbopackIgnore: true */ process.cwd();
const copiesDir = () => path.join(projectRoot(), "backups");

/** Copie de sécurité de la base avant toute opération qui efface. */
export async function safetyCopy() {
  const url = (process.env.DATABASE_URL ?? "file:./dev.db").replace(/^file:/, "").split("?")[0];
  const db = path.isAbsolute(url) ? url : path.join(projectRoot(), "prisma", url);
  try { await stat(db); } catch { return null; }
  const dir = copiesDir();
  await mkdir(dir, { recursive: true });
  const name = `atlas-avant-remplacement-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.db`;
  await copyFile(db, path.join(dir, name));
  return name;
}

const models = new Map(Prisma.dmmf.datamodel.models.map((m) => [m.name, m.fields.filter((x) => x.kind === "scalar")]));

/** Ne garde que les colonnes connues, au bon type. */
function clean(name: Table, row: unknown): Row {
  if (typeof row !== "object" || row === null) throw new ApiError("Ce fichier de sauvegarde est abîmé.");
  const out: Row = {};
  for (const field of models.get(name)!) {
    const v = (row as Row)[field.name];
    if (v === undefined || (v === null && field.isRequired)) continue;
    if (v !== null && field.type === "DateTime") {
      const d = new Date(typeof v === "bigint" ? Number(v) : (v as string));
      if (Number.isNaN(d.getTime())) throw new ApiError(`Date illisible dans la sauvegarde (${name}).`);
      out[field.name] = d;
    } else if (typeof v === "bigint" || (field.type === "Boolean" && typeof v === "number")) out[field.name] = field.type === "Boolean" ? Number(v) === 1 : Number(v);
    else out[field.name] = v;
  }
  return out;
}

/** Sauvegardes de l'ancienne version (« fintrack-backup »). */
function fromLegacy(b: Record<string, unknown>): Dump {
  const list = (k: string) => (Array.isArray(b[k]) ? (b[k] as Row[]) : []);
  const portfolios = list("portfolios");
  const accounts = new Set(list("accounts").map((a) => a.id));
  return {
    Account: list("accounts"),
    Transaction: list("transactions").filter((t) => accounts.has(t.accountId)),
    BudgetCategory: list("budgets"),
    RecurringTransaction: list("recurring").filter((t) => accounts.has(t.accountId)),
    SavingsGoal: list("goals").map((g) => ({ ...g, accountId: accounts.has(g.accountId) ? g.accountId : null })),
    Portfolio: portfolios,
    Holding: portfolios.flatMap((p) => (Array.isArray(p.holdings) ? (p.holdings as Row[]) : [])),
    AssuranceVie: portfolios.flatMap((p) => (p.assuranceVie ? [p.assuranceVie as Row] : [])),
  };
}

export async function restore(input: unknown) {
  if (typeof input !== "object" || input === null) throw new ApiError("Ce fichier n’est pas une sauvegarde Atlas.");
  const b = input as Record<string, unknown>;
  const data: Dump | null = b.app === "atlas" && b.data ? (b.data as Dump) : Array.isArray(b.accounts) && Array.isArray(b.portfolios) ? fromLegacy(b) : null;
  if (!data) throw new ApiError("Ce fichier n’est pas une sauvegarde Atlas.");
  if (Object.values(data).some((v) => v !== undefined && !Array.isArray(v))) throw new ApiError("Ce fichier de sauvegarde est abîmé.");
  const rows = TABLES.map((t) => [t, (data[t] ?? []).map((r) => clean(t, r))] as const);
  const copy = await safetyCopy();
  await prisma.$transaction(async (tx) => {
    for (const t of [...TABLES].reverse()) await table(tx, t).deleteMany();
    for (const [t, list] of rows) for (let i = 0; i < list.length; i += 200) await table(tx, t).createMany({ data: list.slice(i, i + 200) });
  }, { timeout: 120_000 }).catch((e) => { console.error(e); throw new ApiError("La sauvegarde n’a pas pu être lue en entier. Vos données actuelles sont intactes."); });
  resetSeed();
  return { copy, accounts: data.Account?.length ?? 0, transactions: data.Transaction?.length ?? 0, portfolios: data.Portfolio?.length ?? 0 };
}

/** Lit une base Atlas (`dev.db` ou une copie automatique), même d'une version plus ancienne. */
async function readDatabase(file: string): Promise<Dump> {
  const db = new PrismaClient({ datasourceUrl: `file:${file.replace(/\\/g, "/")}?connection_limit=1`, log: [] });
  try {
    const present = new Set((await db.$queryRaw<{ name: string }[]>`SELECT name FROM sqlite_master WHERE type = 'table'`).map((t) => t.name));
    if (!["Account", "Transaction", "Portfolio"].every((t) => present.has(t))) throw new ApiError("Ce fichier n’est pas une base Atlas.");
    const data: Dump = {};
    for (const t of TABLES) if (present.has(t)) data[t] = await db.$queryRawUnsafe<Row[]>(`SELECT * FROM "${t}"`);
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error(e);
    throw new ApiError("Ce fichier est abîmé ou n’est pas une base Atlas. Vos données actuelles sont intactes.");
  } finally { await db.$disconnect(); }
}

/** Reprend un fichier `.db` envoyé par l'écran. On travaille sur un double, jamais sur l'original. */
export async function restoreDatabase(bytes: Buffer) {
  if (bytes.subarray(0, 15).toString("latin1") !== "SQLite format 3") throw new ApiError("Ce fichier n’est pas une base Atlas.");
  const dir = await mkdtemp(path.join(tmpdir(), "atlas-"));
  try {
    const file = path.join(dir, "reprise.db");
    await writeFile(file, bytes);
    return await restore({ app: "atlas", data: await readDatabase(file) });
  } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

/** Copies faites toutes seules, de la plus récente à la plus ancienne. */
export async function listCopies() {
  const names = await readdir(copiesDir()).catch(() => [] as string[]);
  return names.flatMap((name) => { const at = copyDate(name); return at ? [{ name, before: name.includes("avant-remplacement"), savedAt: at.toISOString() }] : []; })
    .sort((x, y) => y.savedAt.localeCompare(x.savedAt));
}

export async function restoreCopy(name: string) {
  if (!copyDate(name)) throw new ApiError("Cette copie n’existe pas.");
  const file = path.join(copiesDir(), name);
  try { await stat(file); } catch { throw new ApiError("Cette copie n’existe plus.", 404); }
  return restore({ app: "atlas", data: await readDatabase(file) });
}

export async function wipe() {
  const copy = await safetyCopy();
  await prisma.$transaction(async (tx) => { for (const t of [...TABLES].reverse()) await table(tx, t).deleteMany(); }, { timeout: 60_000 });
  resetSeed();
  return { copy };
}

const cell = (v: unknown) => { const s = String(v ?? ""); const safe = /^[=+\-@\t]/.test(s) && !/^-?\d+(,\d+)?$/.test(s) ? `'${s}` : s; return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };

/** Export lisible dans Excel : point-virgule, virgule décimale, marque UTF-8. */
export async function transactionsCsv() {
  const txs = await prisma.transaction.findMany({ include: { account: true }, orderBy: { date: "desc" } });
  const lines = txs.map((t) => [toDay(t.date), t.account.name, t.description, t.category, t.type === "transfer" ? "Virement" : t.refund ? "Remboursement" : t.type === "income" ? "Revenu" : "Dépense", ((t.type === "income" ? 1 : -1) * t.amount).toFixed(2).replace(".", ","), t.notes].map(cell).join(";"));
  return `\ufeff${["Date;Compte;Libellé;Catégorie;Type;Montant;Note", ...lines].join("\r\n")}\r\n`;
}
