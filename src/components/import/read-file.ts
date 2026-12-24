import { decodeText, tableFromText, type Cell } from "@/lib/import";

const MAX = 20 * 1024 * 1024;

/** Lit un relevé CSV, Excel, OFX ou QIF dans le navigateur : le fichier ne quitte pas la machine. */
export async function readFile(file: File): Promise<Cell[][]> {
  if (file.size > MAX) throw new Error("Ce fichier est trop gros pour un relevé (20 Mo au maximum).");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!bytes.length) throw new Error("Ce fichier est vide.");
  const starts = (...b: number[]) => b.every((x, i) => bytes[i] === x);
  if (starts(0x25, 0x50, 0x44, 0x46)) throw new Error("C’est un PDF. Sur le site de votre banque, choisissez plutôt l’export CSV, Excel ou OFX : il est bien plus fiable.");
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) throw new Error("C’est un ancien fichier Excel (.xls). Ouvrez-le puis enregistrez-le en .xlsx ou en CSV.");
  if (starts(0x50, 0x4b)) {
    const { readSheet } = await import("read-excel-file/browser");
    try { return (await readSheet(file)) as Cell[][]; } catch { throw new Error("Ce fichier Excel n’a pas pu être lu. Essayez de l’enregistrer en CSV."); }
  }
  const text = decodeText(bytes);
  // Certaines banques nomment « .xls » une page web.
  if (/^\s*(<!doctype html|<html|<table|<\?xml)/i.test(text)) {
    const doc = new DOMParser().parseFromString(text, "text/html");
    const rows = [...doc.querySelectorAll("tr")].map((tr) => [...tr.querySelectorAll("td,th")].map((td) => td.textContent?.trim() ?? ""));
    if (rows.length > 1) return rows;
  }
  return tableFromText(text);
}
