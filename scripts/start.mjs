// Lancement en un geste : installe, prépare la base, compile si le code a changé,
// démarre Atlas sur cette machine uniquement et ouvre le navigateur.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PORT) || 3000;
const url = `http://localhost:${port}`;
const [major, minor] = process.versions.node.split(".").map(Number);

function fail(message) {
  console.error(`\n  ${message}\n`);
  process.exit(1);
}

function run(label, command, args) {
  console.log(`  ${label}`);
  // Le détail technique ne s'affiche qu'en cas d'échec.
  const r = spawnSync(command, args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: "1", CHECKPOINT_DISABLE: "1", NEXT_TELEMETRY_DISABLED: "1" }, shell: process.platform === "win32" && command === "npm" });
  if (r.status !== 0) console.error(r.stdout ?? "", r.stderr ?? "", r.error ?? "");
  if (r.status !== 0) fail(`« ${label} » a échoué. Le détail est affiché juste au-dessus.`);
}

function hash(paths) {
  const h = createHash("sha256");
  const visit = (p) => {
    const full = join(root, p);
    if (!existsSync(full)) return;
    if (statSync(full).isDirectory()) for (const f of readdirSync(full).sort()) visit(join(p, f));
    else h.update(p).update(readFileSync(full));
  };
  paths.forEach(visit);
  return h.digest("hex");
}

const isSame = (file, value) => existsSync(file) && readFileSync(file, "utf8") === value;

async function atlasIsRunning() {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1500) });
    return (await r.json()).app === "atlas";
  } catch {
    return false;
  }
}

function openBrowser() {
  if (process.env.ATLAS_NO_OPEN) return;
  const [cmd, args] =
    process.platform === "win32" ? ["cmd", ["/c", "start", "", url]]
    : process.platform === "darwin" ? ["open", [url]]
    : ["xdg-open", [url]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

if (major < 20 || (major === 20 && minor < 9)) {
  fail(`Atlas a besoin de Node.js 20.9 ou plus récent (version trouvée : ${process.versions.node}). À télécharger sur https://nodejs.org`);
}

console.log("\n  Atlas\n");

if (await atlasIsRunning()) {
  console.log(`  Déjà lancé : ${url}\n`);
  openBrowser();
  process.exit(0);
}

const deps = hash(["package-lock.json"]);
const depsMark = join(root, "node_modules", ".atlas-deps");
if (!isSame(depsMark, deps)) {
  run("Installation (quelques minutes la première fois)…", "npm", ["ci", "--no-audit", "--no-fund"]);
  run("Préparation du moteur de base de données…", process.execPath, [join(root, "node_modules", "prisma", "build", "index.js"), "generate"]);
  writeFileSync(depsMark, deps);
}

const { prepare } = await import("./prepare.mjs");
prepare();

const next = join(root, "node_modules", "next", "dist", "bin", "next");
const code = hash(["src", "public", "prisma/schema.prisma", "next.config.ts", "package-lock.json", "postcss.config.mjs"]);
const codeMark = join(root, ".next", "atlas-build");
if (!isSame(codeMark, code)) {
  run("Mise à jour de la base…", process.execPath, [join(root, "node_modules", "prisma", "build", "index.js"), "generate"]);
  run("Compilation (une minute environ, seulement après une mise à jour)…", process.execPath, [next, "build"]);
  writeFileSync(codeMark, code);
}

const server = spawn(process.execPath, [next, "start", "-H", "127.0.0.1", "-p", String(port)], {
  cwd: root, stdio: ["ignore", "ignore", "inherit"],
});
server.on("exit", (c) => process.exit(c ?? 0));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => server.kill(s));

for (let i = 0; i < 60; i++) {
  if (await atlasIsRunning()) {
    console.log(`\n  Atlas est prêt : ${url}\n  Laissez cette fenêtre ouverte. Pour arrêter : fermez-la.\n`);
    openBrowser();
    break;
  }
  if (i === 59) fail(`Atlas ne répond pas. Le port ${port} est peut-être déjà utilisé par un autre programme.`);
  await new Promise((r) => setTimeout(r, 500));
}
