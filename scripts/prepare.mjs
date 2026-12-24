// Prépare la base locale avant chaque lancement :
// 1. crée .env si besoin  2. sauvegarde la base  3. applique le schéma.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const KEEP = 30;

function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const line = readFileSync(join(root, ".env"), "utf8").split(/\r?\n/).find((l) => l.startsWith("DATABASE_URL="));
  return line ? line.slice("DATABASE_URL=".length).trim().replace(/^["']|["']$/g, "") : "file:./dev.db";
}

function backup(url) {
  const path = url.replace(/^file:/, "").split("?")[0];
  const db = isAbsolute(path) ? path : join(root, "prisma", path);
  if (!existsSync(db) || statSync(db).size === 0) return;
  // Base de test ou de démonstration : pas de sauvegarde.
  if (db !== join(root, "prisma", "dev.db")) return;
  const dir = join(root, "backups");
  mkdirSync(dir, { recursive: true });
  const files = readdirSync(dir).filter((f) => /^atlas-\d{4}-.*\.db$/.test(f)).sort();
  const last = files.at(-1);
  if (last && statSync(join(dir, last)).mtimeMs >= statSync(db).mtimeMs) return;
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  const name = `atlas-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.db`;
  copyFileSync(db, join(dir, name));
  console.log(`  Sauvegarde : backups/${name}`);
  for (const old of [...files, name].slice(0, -KEEP)) unlinkSync(join(dir, old));
}

export function prepare() {
  if (!process.env.DATABASE_URL && !existsSync(join(root, ".env"))) {
    copyFileSync(join(root, ".env.example"), join(root, ".env"));
  }
  const url = databaseUrl();
  backup(url);
  const push = spawnSync(process.execPath, [join(root, "node_modules", "prisma", "build", "index.js"), "db", "push", "--skip-generate"], {
    cwd: root, encoding: "utf8", env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1", CHECKPOINT_DISABLE: "1" },
  });
  if (push.status !== 0) {
    console.error(push.stdout, push.stderr);
    console.error("\n  La base n'a pas pu être mise à jour. Rien n'a été effacé ; la dernière sauvegarde est dans backups/.\n");
    process.exit(1);
  }
  // Active le garde-fou qui empêche d'envoyer des données dans le dépôt.
  if (existsSync(join(root, ".git"))) spawnSync("git", ["config", "core.hooksPath", ".githooks"], { cwd: root });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) prepare();
