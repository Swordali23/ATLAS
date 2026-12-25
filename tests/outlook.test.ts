import { describe, expect, it } from "vitest";
import { freedomYear, outlook, shifted, type OutlookInput } from "@/lib/outlook";
import { ifiBase, peaStatus, yearlyTax } from "@/lib/tax";

const base: OutlookInput = { cash: 10_000, investments: 0, realEstate: 0, others: 0, debts: [], payments: [], monthly: 0, invested: 0, rates: { cash: 0, investments: 0, realEstate: 0, others: 0 }, inflation: 0, projects: [], startYear: 2026, years: 3 };
describe("projection du patrimoine", () => {
  it("part d'aujourd'hui et ajoute l'épargne", () => {
    const p = outlook({ ...base, monthly: 100, invested: 0.5 });
    expect(p[0]).toMatchObject({ year: 2026, net: 10_000 });
    expect(p[3]).toMatchObject({ year: 2029, cash: 11_800, investments: 1_800, net: 13_600 });
  });
  it("applique les rendements et ramène aux euros d'aujourd'hui", () => {
    const p = outlook({ ...base, investments: 1_000, realEstate: 1_000, rates: { cash: 2, investments: 10, realEstate: 2, others: 0 }, inflation: 2 });
    expect(p[1].investments).toBeCloseTo(1_100 / 1.02, 1);
    expect(p[3].realEstate).toBeCloseTo(1_000, 1);
    expect(p[3].cash).toBeCloseTo(10_000, 1);
  });
  it("une mensualité qui s'arrête est mise de côté", () => {
    const p = outlook({ ...base, debts: [2_000, 0, 0, 0], payments: [200, 200, 0, 0] });
    expect(p.map((x) => x.net)).toEqual([8_000, 10_000, 12_400, 14_800]);
  });
  it("un projet puise dans les comptes, puis les placements, puis manque", () => {
    const spend = (amount: number) => outlook({ ...base, investments: 5_000, projects: [{ name: "Travaux", year: 2027, amount }] })[1];
    expect(spend(-4_000)).toMatchObject({ cash: 6_000, investments: 5_000 });
    expect(spend(-12_000)).toMatchObject({ cash: 0, investments: 3_000 });
    expect(spend(-20_000)).toMatchObject({ cash: -5_000, investments: 0 });
  });
  it("un projet de l'année en cours compte encore, un projet passé non", () => {
    const net = (year: number) => outlook({ ...base, projects: [{ name: "Travaux", year, amount: -1_000 }] })[1].net;
    expect([net(2025), net(2026), net(2027), net(2028)]).toEqual([10_000, 9_000, 9_000, 10_000]);
  });
  it("les scénarios encadrent le cas central", () => {
    const run = (s: "prudent" | "central" | "favorable") => outlook({ ...base, investments: 10_000, rates: shifted({ cash: 1, investments: 5, realEstate: 1, others: 0 }, s) })[3].net;
    expect(run("prudent")).toBeLessThan(run("central"));
    expect(run("favorable")).toBeGreaterThan(run("central"));
  });
  it("indépendance financière", () => {
    const p = outlook({ ...base, monthly: 1_000 });
    expect(freedomYear(p, 100)).toBe(2028);
    expect(freedomYear(p, 5_000)).toBeNull();
    expect(freedomYear(p, 0)).toBeNull();
  });
});

describe("repères fiscaux", () => {
  const op = (type: string, date: string, gain: number | null, total = 0) => ({ type, date, gain, total });
  const pf = (type: string, operations: ReturnType<typeof op>[]) => ({ id: type, name: type, type, openedAt: null, gain: 0, whole: false, operations });
  it("compte-titres : ventes et dividendes de l'année seulement, hors PEA", () => {
    const r = yearlyTax([pf("CTO", [op("sell", "2026-02-01", 1_000), op("sell", "2026-03-01", -400), op("sell", "2025-03-01", 9_000), op("dividend", "2026-05-01", null, 100)]), pf("PEA", [op("sell", "2026-02-01", 5_000)]), pf("CRYPTO", [op("sell", "2026-02-01", 50)])], "2026");
    expect(r).toEqual({ sales: 600, dividends: 100, crypto: 50, loss: 0, tax: 219.8 });
  });
  it("une perte ne se déduit pas des dividendes", () => {
    expect(yearlyTax([pf("CTO", [op("sell", "2026-02-01", -500), op("dividend", "2026-05-01", null, 100)])], "2026")).toMatchObject({ loss: 500, tax: 31.4 });
  });
  it("PEA avant et après 5 ans", () => {
    expect(peaStatus({ openedAt: "2021-12-26", gain: 1_000, operations: [] }, "2026-12-25")).toEqual({ matureOn: "2026-12-26", mature: false, tax: 314 });
    expect(peaStatus({ openedAt: "2021-12-25", gain: 1_000, operations: [] }, "2026-12-25")).toEqual({ matureOn: "2026-12-25", mature: true, tax: 186 });
    expect(peaStatus({ openedAt: "2015-01-01", gain: -50, operations: [] }, "2026-12-25")?.tax).toBe(0);
    expect(peaStatus({ openedAt: null, gain: 1, operations: [] }, "2026-12-25")).toBeNull();
  });
  it("PEA : les ventes et dividendes déjà encaissés comptent dans les gains", () => {
    expect(peaStatus({ openedAt: "2015-01-01", gain: 100, operations: [op("sell", "2024-02-01", 700), op("sell", "2025-02-01", -300), op("dividend", "2025-05-01", null, 500), op("buy", "2025-06-01", null, 9_000)] }, "2026-12-25")?.tax).toBe(186);
  });
  it("IFI : résidence principale à 70 %, dette déduite, bien futur ignoré", () => {
    expect(ifiBase([{ type: "residence_principale", owned: 1_000_000, purchaseDate: "2020-01-01", loan: { remaining: 200_000 } }, { type: "locatif", owned: 300_000, purchaseDate: "2020-01-01", loan: null }, { type: "locatif", owned: 900_000, purchaseDate: "2030-01-01", loan: null }], "2026-12-25")).toBe(860_000);
  });
});
