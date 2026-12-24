import { describe, expect, it } from "vitest";
import { BEFORE, budgetChanges, budgetFor, carryOver, type BudgetLine } from "@/lib/budget";
import { categorize, slugNames } from "@/lib/categorize";
import { isValidDay, isValidMonth } from "@/lib/dates";
import { removeOperation } from "@/lib/holdings";
import { isGeneric, merchantKey, readStatement, tableFromText } from "@/lib/import";
import { releasedOn } from "@/lib/loans";

const cat = (l: string, k: "expense" | "income" = "expense") => categorize(l, k).category;
const read = (csv: string) => readStatement(tableFromText(csv));
const apply = (lines: BudgetLine[], month: string, amount: number) => {
  const map = new Map(lines.map((x) => [x.month, x.amount]));
  for (const c of budgetChanges(lines, month, amount, "only")) map.set(c.month, c.amount);
  return [...map].map(([m, a]) => ({ month: m, amount: a }));
};

describe("budget « seulement ce mois »", () => {
  it("ne change pas les mois d'avant", () => {
    const lines = apply([{ month: "2026-11", amount: 100 }], "2026-11", 150);
    expect(["2026-09", "2026-10", "2026-11", "2026-12"].map((m) => budgetFor(lines, m))).toEqual([100, 100, 150, 100]);
    expect(carryOver(lines, {}, "2026-11")).toBe(0);
  });
  it("ne reporte pas les dépenses d'avant le premier budget", () => {
    const lines = apply([], "2026-11", 100);
    expect(lines.some((l) => l.month === BEFORE)).toBe(true);
    expect(carryOver(lines, { "2026-10": 80 }, "2026-11")).toBe(0);
    expect(carryOver(lines, { "2026-10": 80, "2026-11": 60 }, "2026-12")).toBe(40);
  });
});

describe("annuler une opération de portefeuille", () => {
  const op = (id: string, type: "buy" | "sell", quantity: number, price: number, realized: number | null = null) => ({ id, type, quantity, price, fees: 0, realized });
  it("retire une vente ancienne en recalculant le prix de revient", () => {
    const r = removeOperation({ quantity: 10, averagePrice: 150 }, [op("a", "buy", 10, 100), op("b", "sell", 5, 150, 250), op("c", "buy", 5, 200)], "b");
    expect(r.position!.quantity).toBe(15);
    expect(r.position!.averagePrice).toBeCloseTo(133.333, 3);
  });
  it("corrige la plus-value des ventes suivantes", () => {
    const r = removeOperation({ quantity: 10, averagePrice: 150 }, [op("a", "buy", 10, 100), op("b", "buy", 10, 200), op("c", "sell", 10, 250, 1000)], "b");
    expect(r).toEqual({ position: null, realized: new Map([["c", 1500]]) });
  });
  it("respecte une position saisie à la main avant la première opération", () => {
    expect(removeOperation({ quantity: 15, averagePrice: 110 }, [op("a", "buy", 5, 130)], "a").position).toEqual({ quantity: 10, averagePrice: 100 });
  });
  it("refuse de retirer un achat déjà vendu", () => {
    expect(() => removeOperation(null, [op("a", "buy", 10, 100), op("b", "sell", 10, 120, 200)], "a")).toThrow(RangeError);
  });
});

describe("relevés", () => {
  it("prend le solde de fin, dans l'ordre des dates américain", () => {
    const s = read("Beginning balance as of 11/01/2026,,1000.00\nEnding balance as of 11/30/2026,,1454.88\n\nDate,Description,Amount\n11/13/2026,PAYROLL,500.00\n11/20/2026,GROCERY,-45.12\n");
    expect(s.stated).toBe(1454.88);
  });
  it("n'écarte pas un vrai libellé qui commence par « solde »", () => {
    const s = read("Date;Libellé;Débit;Crédit\n01/12/2026;SOLDE TOUT COMPTE ACME;;1500,00\n02/12/2026;ACHAT;12,00;\n03/12/2026;SOLDE AU 03/12/2026;;1488,00\n");
    expect(s.rows.map((r) => r.amount)).toEqual([1500, -12]);
    expect(s.stated).toBe(1488);
  });
  it("lit l'ordre des dates sur toutes les colonnes de date", () => {
    const s = read("Transaction Date,Post Date,Description,Amount\n11/12/2026,11/13/2026,STORE,-10.00\n11/11/2026,11/12/2026,CAFE,-4.00\n");
    expect(s.rows[0].date).toBe("2026-11-12");
  });
  it("lit un export PayPal avec le montant net", () => {
    const s = read('"Date","Heure","Nom","Type","État","Devise","Avant commission","Commission","Net","Solde"\n"01/12/2026","10:00:00","Boutique","Paiement","Terminé","EUR","-20,00","0,00","-20,00","80,00"\n"02/12/2026","11:00:00","Client","Paiement reçu","Terminé","EUR","100,00","-3,00","97,00","177,00"\n');
    expect(s.rows.map((r) => [r.label, r.amount])).toEqual([["Boutique", -20], ["Client", 97]]);
  });
  it("ne compte pas deux fois des frais déjà inclus", () => {
    const s = read("Date,Description,Amount,Total fees,Running Balance\n01/12/2026,A,-10.50,0.50,89.50\n02/12/2026,B,-20.60,0.60,68.90\n03/12/2026,C,-5.00,0.00,63.90\n");
    expect(s.rows.map((r) => r.amount)).toEqual([-10.5, -20.6, -5]);
    const t = read("Date,Description,Amount,Fee,Balance\n01/12/2026,A,-10.00,0.50,89.50\n02/12/2026,B,-20.00,0.60,68.90\n");
    expect(t.rows.map((r) => r.amount)).toEqual([-10.5, -20.6]);
  });
});

describe("classement", () => {
  it.each([
    ["CB CARREFOUR STATION", "Transport"], ["INTERMARCHE CARBURANT 1234", "Transport"], ["CB MC DONALDS", "Restaurants"], ["CB MAX MARA", "Vêtements"],
    ["CB FREE NOW", "Transport"], ["Virement à Alan Dupont", "Autre"], ["To Paul Martin", "Autre"], ["VIR SEPA ALAN", "Santé"], ["CB PAUL", "Alimentation"],
  ])("%s → %s", (l, c) => expect(cat(l)).toBe(c));
  it.each([["INTERETS LIVRET A", "Intérêts"], ["VIR SEPA PRIME ACTIVITE CAF", "Allocations"], ["VIR INST M ALAN DUPONT", "Autre"]])("revenu %s → %s", (l, c) => expect(cat(l, "income")).toBe(c));
  it("suit une catégorie renommée", () => {
    const names = slugNames([{ name: "Courses", kind: "expense", slug: "Alimentation" }], "expense");
    expect(categorize("CB CARREFOUR CITY", "expense", { names, known: new Set(["Courses", "Autre"]) }).category).toBe("Courses");
  });
  it("ne confond pas deux chèques", () => {
    expect(merchantKey("CHEQUE 1234567")).not.toBe(merchantKey("CHEQUE 7654321"));
    expect([isGeneric(merchantKey("Chèque")), isGeneric(merchantKey("Carrefour"))]).toEqual([true, false]);
  });
});

it("le capital d'un crédit est dû dès l'achat du bien", () => {
  expect(releasedOn("2026-10-05", ["2026-08-15"])).toBe("2026-08-15");
  expect(releasedOn("2026-10-05", [])).toBe("2026-09-05");
  // Rachat de crédit : le bien était acheté depuis longtemps.
  expect(releasedOn("2026-10-05", ["2015-01-10"])).toBe("2026-09-05");
});

it("refuse les dates hors du calendrier utile", () => {
  expect([isValidDay("0001-01-01"), isValidMonth("0000-01"), isValidDay("2026-02-28"), isValidMonth("2026-02")]).toEqual([false, false, true, true]);
});
