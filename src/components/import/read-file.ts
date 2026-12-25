import { decodeText, readPdf, tableFromText, type Cell, type PdfItem, type PdfStatement } from "@/lib/import";

const MAX = 20 * 1024 * 1024;

export interface FileContent { table: Cell[][]; /** Comptes trouvés dans un PDF ; `table` est celui qui a le plus d'opérations. */ pdf?: PdfStatement[] }

async function readPdfFile(bytes: Uint8Array): Promise<FileContent> {
  const { getDocumentProxy } = await import("unpdf");
  let pages: PdfItem[][];
  try {
    const doc = await getDocumentProxy(bytes);
    pages = await Promise.all(Array.from({ length: doc.numPages }, async (_, i) => {
      const page = await doc.getPage(i + 1), height = page.getViewport({ scale: 1 }).height, { items } = await page.getTextContent();
      return items.flatMap((it) => ("str" in it && it.str.trim() ? [{ text: it.str, x: it.transform[4], right: it.transform[4] + it.width, y: height - it.transform[5], size: it.height || Math.abs(it.transform[3]) || 9 }] : []));
    }));
  } catch (e) {
    throw new Error(e instanceof Error && e.name === "PasswordException" ? "Ce PDF est protégé par un mot de passe. Enregistrez-le sans mot de passe, puis réessayez." : "Ce PDF n’a pas pu être lu. Sur le site de votre banque, choisissez plutôt l’export CSV, Excel ou OFX.");
  }
  if (!pages.some((p) => p.length)) throw new Error("Ce PDF est une image, sans texte à lire. Sur le site de votre banque, téléchargez le relevé d’origine, ou un export CSV, Excel ou OFX.");
  const read = readPdf(pages);
  if (!read.length) throw new Error("Atlas n’a pas reconnu d’opérations dans ce PDF. Sur le site de votre banque, choisissez plutôt l’export CSV, Excel ou OFX.");
  return { table: read.reduce((a, b) => (b.count > a.count ? b : a)).table, pdf: read };
}

/** Lit un relevé CSV, Excel, OFX, QIF ou PDF dans le navigateur : le fichier ne quitte pas la machine. */
export async function readFile(file: File): Promise<FileContent> {
  if (file.size > MAX) throw new Error("Ce fichier est trop gros pour un relevé (20 Mo au maximum).");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!bytes.length) throw new Error("Ce fichier est vide.");
  const starts = (...b: number[]) => b.every((x, i) => bytes[i] === x);
  if (starts(0x25, 0x50, 0x44, 0x46)) return readPdfFile(bytes);
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) throw new Error("C’est un ancien fichier Excel (.xls). Ouvrez-le puis enregistrez-le en .xlsx ou en CSV.");
  if (starts(0x50, 0x4b)) {
    const { readSheet } = await import("read-excel-file/browser");
    try { return { table: (await readSheet(file)) as Cell[][] }; } catch { throw new Error("Ce fichier Excel n’a pas pu être lu. Essayez de l’enregistrer en CSV."); }
  }
  const text = decodeText(bytes);
  // Certaines banques nomment « .xls » une page web.
  if (/^\s*(<!doctype html|<html|<table|<\?xml)/i.test(text)) {
    const doc = new DOMParser().parseFromString(text, "text/html");
    const rows = [...doc.querySelectorAll("tr")].map((tr) => [...tr.querySelectorAll("td,th")].map((td) => td.textContent?.trim() ?? ""));
    if (rows.length > 1) return { table: rows };
  }
  return { table: tableFromText(text) };
}
