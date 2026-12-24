import { isOfx, isQif, tableFromOfx, tableFromQif } from "./ofx";

export type Cell = string | number | boolean | Date | null | undefined;

/** Décode un fichier texte bancaire : UTF-8, UTF-16 ou l'encodage Windows des vieux exports. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  // UTF-16 sans marque : un octet nul sur deux.
  if (bytes.length > 3 && bytes[1] === 0 && bytes[3] === 0) return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\ufeff/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Découpe un CSV (guillemets, guillemets doublés, retours à la ligne dans un champ). */
export function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let wasQuoted = false;
  const endField = () => { row.push(wasQuoted ? field : field.trim()); field = ""; wasQuoted = false; };
  const endRow = () => { endField(); if (row.some((c) => c.trim() !== "")) rows.push(row.map((c) => c.trim())); row = []; };

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"' && field.trim() === "") { quoted = true; wasQuoted = true; field = ""; }
    else if (c === delimiter) endField();
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; endRow(); }
    else field += c;
  }
  if (field || row.length) endRow();
  return rows;
}

const DELIMITERS = [";", "\t", ",", "|"];

/** Choisit le séparateur qui donne le plus de lignes de même largeur. */
export function detectDelimiter(text: string): string {
  const sample = text.slice(0, 60_000);
  let best = { d: ";", score: 0 };
  for (const d of DELIMITERS) {
    const rows = parseCsv(sample, d).slice(0, 80);
    const widths = new Map<number, number>();
    for (const r of rows) if (r.length > 1) widths.set(r.length, (widths.get(r.length) ?? 0) + 1);
    for (const [width, n] of widths) {
      const score = (n / rows.length) * Math.min(width, 8);
      if (score > best.score + 0.01) best = { d, score };
    }
  }
  return best.d;
}

export function tableFromText(text: string): string[][] {
  const clean = text.replace(/^\ufeff/, "");
  if (isOfx(clean)) return tableFromOfx(clean);
  if (isQif(clean)) return tableFromQif(clean);
  // Ligne « sep=; » ajoutée par Excel.
  const sep = clean.match(/^"?sep=(.)"?\r?\n/i);
  if (sep) return parseCsv(clean.slice(sep[0].length), sep[1]);
  return parseCsv(clean, detectDelimiter(clean));
}
