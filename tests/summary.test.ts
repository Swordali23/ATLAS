import { describe, expect, it } from "vitest";
import { investmentsSummary, type SummaryInput } from "@/lib/summary";

const line = { symbol: "AI.PA", name: "Air | Liquide", assetType: "stock", quantity: 12, averagePrice: 150, currency: "EUR", price: 186, priceCurrency: "EUR", source: "live", value: 2232, gain: 432, gainPercent: 0.24 };
const operation = { date: "2026-03-02", type: "buy", symbol: "AI.PA", name: "Air Liquide", quantity: 12, price: 150, currency: "EUR", notes: "note privée" };
const data: SummaryInput = {
  value: 4000, cost: 3500, gain: 500, gainPercent: 0.1429, realized: 0, dividends: 40,
  portfolios: [
    { whole: false, name: "PEA", type: "PEA", openedAt: "2020-05-04", value: 3000, cost: 2568, gain: 432, gainPercent: 0.1682, cash: 768, currency: "EUR", assuranceVie: null, holdings: [line], operations: [operation] },
    { whole: true, name: "Mon contrat", type: "ASSURANCE_VIE", openedAt: null, value: 1000, cost: 932, gain: 68, gainPercent: 0.073, cash: 0, currency: "EUR", assuranceVie: { dateOuverture: "2018-01-15", valeurRachat: 1000 }, holdings: [], operations: [] },
  ],
};
const make = (amounts: boolean, d = data) => investmentsSummary(d, { today: "2026-12-24", amounts, labels: { PEA: "PEA", ASSURANCE_VIE: "Assurance vie" } });

describe("résumé à copier dans Claude", () => {
  it("donne les valeurs, les parts et les opérations", () => {
    const t = make(true);
    for (const s of ["4 000 €", "PEA", "Mon contrat (Assurance vie)", "ouvert le 15 janv. 2018", "55,8 %", "+24 %", "186,00 €", "Espèces : 768 €", "2026-03-02"]) expect(t).toContain(s);
  });
  it("sans les montants, ne laisse passer ni valeur, ni quantité, ni opération", () => {
    const t = make(false);
    for (const s of ["4 000", "3 000", "2 232", "432", "768", "150,00", "| 12 |", "2026-03-02"]) expect(t).not.toContain(s);
    expect(t).toContain("55,8 %");
  });
  it("ne copie jamais les notes et garde un tableau lisible", () => {
    const t = make(true);
    expect(t).not.toContain("note privée");
    expect(t).toContain("| Air Liquide | AI.PA |");
    expect(t).not.toMatch(/[\u00a0\u202f]/);
  });
  it("compte aussi les espèces et l'assurance vie dans les parts", () => {
    expect(make(true)).toContain("- Par type : Action 55,8 %, Assurance vie (sans détail) 25 %, Espèces 19,2 %");
  });
  it("limite les opérations et le dit", () => {
    const many = { ...data, portfolios: [{ ...data.portfolios[0], operations: Array.from({ length: 60 }, () => operation) }] };
    expect(make(true, many)).toContain("Les 40 dernières opérations, sur 60");
  });
  it("accepte un portefeuille vide", () => {
    expect(make(true, { value: 0, cost: 0, gain: 0, gainPercent: 0, realized: 0, dividends: 0, portfolios: [{ ...data.portfolios[0], value: 0, cost: 0, gain: 0, gainPercent: 0, cash: 0, holdings: [], operations: [] }] })).toContain("0 % du total");
  });
});
