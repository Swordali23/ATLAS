// Parser CSV pour les formats des principales banques françaises
// Retourne un tableau de transactions normalisées

export interface ParsedRow {
  date: string;       // ISO YYYY-MM-DD
  libelle: string;
  amount: number;     // positif = crédit, négatif = débit
  raw: string;        // ligne originale
}

export type BankFormat = "boursorama" | "credit-agricole" | "bnp" | "lcl" | "generic";

// ─── Détection du format ──────────────────────────────────────────────────────

export function detectFormat(header: string): BankFormat {
  const h = header.toLowerCase();
  if (h.includes("boursorama") || (h.includes("dateop") && h.includes("libelle"))) return "boursorama";
  if (h.includes("credit agricole") || h.includes("n° de compte") || (h.includes("date") && h.includes("montant") && h.includes("libelle"))) return "credit-agricole";
  if (h.includes("bnp") || (h.includes("date operation") && h.includes("libelle"))) return "bnp";
  if (h.includes("lcl") || (h.includes("date") && h.includes("operation") && h.includes("debit") && h.includes("credit"))) return "lcl";
  return "generic";
}

// ─── Parsers par banque ───────────────────────────────────────────────────────

function parseDate(s: string): string {
  // Formats courants : DD/MM/YYYY, YYYY-MM-DD, DD-MM-YYYY
  s = s.trim().replace(/"/g, "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
    const [d, m, y] = s.split("/");
    return `${y}-${m}-${d}`;
  }
  if (/^\d{2}-\d{2}-\d{4}$/.test(s)) {
    const [d, m, y] = s.split("-");
    return `${y}-${m}-${d}`;
  }
  return s;
}

function parseAmount(s: string): number {
  // Gère "1 234,56" "1234.56" "-1234,56" "+1 234,56"
  return parseFloat(
    s.trim().replace(/"/g, "").replace(/\s/g, "").replace(",", ".")
  );
}

function splitCSVLine(line: string, sep = ";"): string[] {
  // Gère les champs entre guillemets
  const result: string[] = [];
  let cur = "";
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { inQuote = !inQuote; continue; }
    if (c === sep && !inQuote) { result.push(cur); cur = ""; continue; }
    cur += c;
  }
  result.push(cur);
  return result;
}

function detectSeparator(line: string): string {
  const counts = { ";": 0, ",": 0, "\t": 0, "|": 0 };
  for (const c of line) {
    if (c in counts) counts[c as keyof typeof counts]++;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
}

// ─── Parser principal ─────────────────────────────────────────────────────────

export function parseBankCSV(content: string): { rows: ParsedRow[]; format: BankFormat; errors: string[] } {
  const lines = content.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], format: "generic", errors: ["Fichier vide ou trop court"] };

  const sep = detectSeparator(lines[0]);
  const header = lines[0].toLowerCase();
  const format = detectFormat(header);
  const dataLines = lines.slice(1);
  const rows: ParsedRow[] = [];
  const errors: string[] = [];

  for (let i = 0; i < dataLines.length; i++) {
    const line = dataLines[i];
    if (!line.trim()) continue;
    const cols = splitCSVLine(line, sep);

    try {
      let row: ParsedRow | null = null;

      if (format === "boursorama") {
        // dateOp;dateval;libelle;montant;devise
        if (cols.length < 4) continue;
        row = { date: parseDate(cols[0]), libelle: cols[2].trim(), amount: parseAmount(cols[3]), raw: line };

      } else if (format === "credit-agricole") {
        // Date;Montant;Libellé
        if (cols.length < 3) continue;
        row = { date: parseDate(cols[0]), libelle: cols[2].trim(), amount: parseAmount(cols[1]), raw: line };

      } else if (format === "bnp") {
        // Date;Libellé;Montant;Devise
        if (cols.length < 3) continue;
        row = { date: parseDate(cols[0]), libelle: cols[1].trim(), amount: parseAmount(cols[2]), raw: line };

      } else if (format === "lcl") {
        // Date;Opération;Débit;Crédit
        if (cols.length < 4) continue;
        const debit  = cols[2]?.trim() ? parseAmount(cols[2]) : 0;
        const credit = cols[3]?.trim() ? parseAmount(cols[3]) : 0;
        const amount = credit !== 0 ? credit : -Math.abs(debit);
        row = { date: parseDate(cols[0]), libelle: cols[1].trim(), amount, raw: line };

      } else {
        // Generic : cherche colonnes date/libellé/montant par nom ou position
        const hCols = splitCSVLine(lines[0], sep).map((c) => c.toLowerCase().trim().replace(/"/g, ""));
        const iDate   = hCols.findIndex((c) => c.includes("date"));
        const iLib    = hCols.findIndex((c) => c.includes("libelle") || c.includes("label") || c.includes("operation") || c.includes("description"));
        const iAmt    = hCols.findIndex((c) => c.includes("montant") || c.includes("amount") || c.includes("solde") || c.includes("credit") || c.includes("debit"));
        const iDebit  = hCols.findIndex((c) => c === "debit" || c === "débit");
        const iCredit = hCols.findIndex((c) => c === "credit" || c === "crédit");
        if (iDate < 0 || iLib < 0) { errors.push(`Ligne ${i + 2} ignorée : colonnes introuvables`); continue; }
        let amount = 0;
        if (iAmt >= 0) {
          amount = parseAmount(cols[iAmt] ?? "0");
        } else if (iDebit >= 0 && iCredit >= 0) {
          const d = parseAmount(cols[iDebit] ?? "0");
          const c2 = parseAmount(cols[iCredit] ?? "0");
          amount = c2 !== 0 ? c2 : -Math.abs(d);
        }
        row = { date: parseDate(cols[iDate] ?? ""), libelle: (cols[iLib] ?? "").trim(), amount, raw: line };
      }

      if (row && row.date && row.libelle && !isNaN(row.amount)) {
        rows.push(row);
      }
    } catch {
      errors.push(`Ligne ${i + 2} ignorée : format invalide`);
    }
  }

  return { rows, format, errors };
}
