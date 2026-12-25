import { describe, expect, it } from "vitest";
import { accountFor, readPdf, readStatement, type PdfItem } from "@/lib/import";
import { pdfAmount } from "@/lib/import/pdf";

/** Une page : chaque ligne est une liste de textes, « >x » pour un bord droit, « x » pour un bord gauche. */
const page = (...rows: [string, string][][]): PdfItem[] => rows.flatMap((row, i) => row.map(([at, text]) => { const width = text.length * 4.5, right = at.startsWith(">"), x = right ? Number(at.slice(1)) - width : Number(at); return { text, x, right: x + width, y: 100 + i * 12, size: 9 }; }));
const HEAD: [string, string][] = [["40", "Date"], ["140", "Nature des opérations"], [">450", "Débit"], [">545", "Crédit"]];
const read = (...pages: PdfItem[][]) => { const r = readPdf(pages)[0]; return { ...r, rows: readStatement(r.table).rows.map((x) => [x.date, x.label, x.amount]), stated: readStatement(r.table).stated }; };

describe("relevé PDF", () => {
  it("lit les colonnes débit et crédit, et vérifie les soldes", () => {
    const r = read(page([["40", "Relevé du 01/11/2026 au 30/11/2026"]], HEAD, [["140", "SOLDE PRECEDENT AU 31/10/2026"], [">545", "1 000,00"]],
      [["40", "03/11"], ["140", "CARTE BOULANGERIE"], [">450", "4,50"]], [["140", "REF 123"]], [["40", "28/11"], ["140", "VIR SALAIRE"], [">545", "2 000,00"]],
      [["140", "TOTAL DES OPERATIONS"], [">450", "4,50"], [">545", "2 000,00"]], [["140", "NOUVEAU SOLDE AU 30/11/2026"], [">545", "2 995,50"]]));
    expect(r.check).toEqual({ opening: 1000, closing: 2995.5, gap: 0 });
    expect(r.rows).toEqual([["2026-11-03", "CARTE BOULANGERIE", -4.5], ["2026-11-28", "VIR SALAIRE", 2000]]);
    expect(r.table[2][2]).toBe("REF 123");
    expect(r.stated).toBe(2995.5);
  });
  it("signale ce qui manque et ne reprend pas un solde douteux", () => {
    const r = read(page(HEAD, [["140", "ANCIEN SOLDE AU 31/10/2026"], [">545", "100,00"]], [["40", "03/11"], ["140", "CARTE"], [">450", "10,00"]], [["140", "NOUVEAU SOLDE AU 30/11/2026"], [">545", "70,00"]]));
    expect(r.check.gap).toBe(-20);
    expect(r.stated).toBeNull();
  });
  it("rend l'année d'un relevé à cheval sur deux ans, dates à points ou à espaces", () => {
    const r = read(page([["40", "Période du 15 décembre 2026 au 14 janvier 2027"]], HEAD, [["40", "28.12"], ["90", "29.12"], ["140", "CARTE"], [">450", "10,00"]], [["40", "02 01"], ["90", "02 01"], ["140", "CARTE"], [">450", "11,00"]]));
    expect(r.rows.map((x) => x[0])).toEqual(["2026-12-28", "2027-01-02"]);
    expect(r.check.gap).toBeNull();
  });
  it("ne prend pas pour un solde, une date ou un montant ce qui est dans le libellé", () => {
    const r = read(page([["40", "Relevé au 30/11/2026"]], HEAD, [["40", "03/11"], ["140", "VIR SOLDE DE TOUT COMPTE"], [">545", "900,00"]], [["40", "04/11"], ["140", "HOTEL LONDRES 45,20 GBP"], [">450", "52,10"]], [["40", "05/11"], ["140", "INTERETS TAUX 7,00"], [">450", "3,15"]], [["40", "06/11"], ["140", "PRLV 04/12 ASSURANCE"], ["330", "06/11"], [">450", "20,00"]]));
    expect(r.rows.map((x) => x.slice(1))).toEqual([["VIR SOLDE DE TOUT COMPTE", 900], ["HOTEL LONDRES 45,20 GBP", -52.1], ["INTERETS TAUX 7,00", -3.15], ["PRLV 04/12 ASSURANCE", -20]]);
  });
  it("lit une colonne montant signée, et garde les colonnes d'une page à l'autre", () => {
    const head: [string, string][] = [["40", "Date"], ["140", "Libellé"], [">550", "Montant"]];
    const r = read(page(head, [["40", "03/11/2026"], ["140", "CARTE"], [">550", "-10,00 €"]]), page([["40", "04/11/2026"], ["140", "VIR"], [">550", "1 234,56 €"]]));
    expect(r.rows).toEqual([["2026-11-03", "CARTE", -10], ["2026-11-04", "VIR", 1234.56]]);
  });
  it("sépare les comptes d'un même relevé, et suit un compte d'une page à l'autre", () => {
    const old = (v: string): [string, string][] => [["140", "SOLDE PRECEDENT AU 31/10/2026"], [">545", v]], end = (v: string): [string, string][] => [["140", "SOLDE CREDITEUR AU 30/11/2026"], [">545", v]], card = (d: string, v: string): [string, string][] => [["40", d], ["140", "CARTE"], [">450", v]];
    const r = readPdf([page([["40", "Compte de chèques n° 123"]], HEAD, old("100,00"), card("03/11", "10,00"), end("90,00")), page(HEAD, end("90,00"), card("04/11", "5,00"), end("85,00"), [["40", "Livret A n° 456"]], HEAD, old("500,00"), card("05/11", "50,00"), end("450,00"))]);
    expect(r.map((x) => [x.name, x.count, x.check])).toEqual([["Compte de chèques n° 123", 2, { opening: 100, closing: 85, gap: 0 }], ["Livret A n° 456", 1, { opening: 500, closing: 450, gap: 0 }]]);
  });
  it("range chaque partie sur le bon compte, jamais un livret sur un compte courant", () => {
    const cc = { id: "cc", name: "Compte courant", type: "checking" }, joint = { id: "j", name: "Compte joint", type: "checking" }, a = { id: "a", name: "Mon livret A", type: "savings" };
    expect(accountFor("Livret A n° 000 456", [cc, a])).toEqual({ id: "a", name: "Livret A" });
    expect(accountFor("LIVRET DÉVELOPPEMENT DURABLE", [cc, a])).toEqual({ id: null, name: "LDDS" });
    expect(accountFor("Compte joint n° 12", [cc, joint])).toEqual({ id: "j", name: "Compte courant" });
    expect(accountFor("Compte de chèques n° 000 123", [cc, a]).id).toBe("cc");
    expect(accountFor("", []).id).toBeNull();
  });
  it("montants et document sans opération", () => {
    expect(["1 234,56-", "−12,00 €", "1.234,56", "7,00 *"].map(pdfAmount)).toEqual([-1234.56, -12, 1234.56, 7]);
    expect(readPdf([page([["40", "Bonjour"]], [["40", "Conditions générales du 01/01/2026"]])])).toEqual([]);
  });
});
