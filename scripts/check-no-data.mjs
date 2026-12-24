// Garde-fou : refuse tout fichier de données personnelles dans le dépôt.
// Lancé avant chaque commit (.githooks/pre-commit) et par `npm test`.
import { execFileSync } from "node:child_process";

const staged = process.argv.includes("--staged");
const args = staged ? ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"] : ["ls-files", "-z"];
const files = execFileSync("git", args, { encoding: "utf8" }).split("\0").filter(Boolean);

const DATA = /\.(db|db-journal|db-wal|db-shm|sqlite3?|csv|tsv|xlsx?|ods|ofx|qif|pdf|bak)$/i;
const ENV = /(^|\/)\.env(\.|$)/;
const BACKUP = /(^|\/)(backups|data|exports)\/|atlas-(backup|export|sauvegarde).*\.json$/i;
// Relevés fictifs utilisés par les tests.
const ALLOWED = /^(tests\/fixtures\/|\.env\.example$)/;

const bad = files.filter((f) => !ALLOWED.test(f) && (DATA.test(f) || ENV.test(f) || BACKUP.test(f)));
if (bad.length) {
  console.error("\nCommit refusé : ces fichiers peuvent contenir des données personnelles.\n");
  for (const f of bad) console.error(`  - ${f}`);
  console.error("\nLe dépôt ne contient que du code. Retirez-les avec : git reset HEAD <fichier>\n");
  process.exit(1);
}
