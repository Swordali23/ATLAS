import { describe, expect, it } from "vitest";
import { feeCost, feeSummary } from "@/lib/fees";
import { daysIn } from "@/lib/dates";
import { carryForward, comparison, performanceIndex } from "@/lib/performance";
import { FUNDS, sectorShares, UNKNOWN } from "@/lib/sectors";

const holding = (id: string, assetType: string, value: number, feeRate: number | null = null) => ({ id, name: id, assetType, value, feeRate });
describe("frais", () => {
  const list = [
    { id: "a", name: "PEA", value: 11_000, assuranceVie: null, feeRate: null, operations: [{ date: "2026-03-01", costs: 2.5 }, { date: "2025-03-01", costs: 9 }], holdings: [holding("monde", "etf", 10_000, 0.2), holding("inconnu", "etf", 500), holding("action", "stock", 500)] },
    { id: "b", name: "Contrat", value: 9_000, assuranceVie: { fraisGestion: 0.6 }, feeRate: null, operations: [], holdings: [] },
  ];
  it("additionne fonds et contrat, et compte à part ce qui n'est pas renseigné", () => {
    const f = feeSummary(list, "2026-12-25");
    expect(f).toMatchObject({ yearly: 74, unknown: 1, orders: 2.5, value: 20_000 });
    expect(f.rate).toBeCloseTo(0.37);
    expect(f.lines.map((l) => l.name)).toEqual(["inconnu", "Frais du contrat", "monde"]);
  });
  it("coût dans la durée", () => {
    expect(feeCost(10_000, 0, 5, 30)).toBe(0);
    expect(feeCost(10_000, 1, 0, 1)).toBe(100);
    expect(feeCost(10_000, 1, 5, 20)).toBeCloseTo(10_000 * 1.05 ** 20 * (1 - 0.99 ** 20), 1);
  });
});

describe("performance", () => {
  const line = (quantity: number[], price: (number | undefined)[], income = quantity.map(() => 0)) => ({ quantity, price, income });
  it("un versement ne change pas la performance", () => {
    expect(performanceIndex(3, [line([1, 1, 1], [100, 110, 121])])).toEqual(performanceIndex(3, [line([1, 50, 50], [100, 110, 121])]));
    expect(performanceIndex(3, [line([1, 50, 50], [100, 110, 121])]).at(-1)).toBeCloseTo(1.21);
  });
  it("commence au premier achat et compte les dividendes", () => {
    expect(performanceIndex(4, [line([0, 0, 10, 10], [80, 90, 100, 100], [0, 0, 0, 50])])).toEqual([null, null, 1, 1.05]);
  });
  it("un titre vendu garde sa part passée, un cours manquant est ignoré", () => {
    expect(performanceIndex(3, [line([1, 0, 0], [100, 120, 10])])).toEqual([1, 1.2, 1.2]);
    expect(performanceIndex(2, [line([1, 1], [100, 110]), line([9, 9], [undefined, 5])]).at(-1)).toBeCloseTo(1.1);
  });
  it("un mois sans cours reprend le dernier connu", () => {
    expect(carryForward({ "2025-12": 9, "2026-02": 10, "2026-05": 20 }, ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05"])).toEqual({ "2026-01": 9, "2026-02": 10, "2026-03": 10, "2026-04": 10, "2026-05": 20 });
    expect(carryForward({ "2026-03": 1 }, ["2026-02", "2026-03"])).toEqual({ "2026-03": 1 });
  });
  it("compare à partir du premier mois commun", () => {
    const r = comparison([{ month: "2026-01", own: 1, monde: null }, { month: "2026-02", own: 2, monde: 50 }, { month: "2026-03", own: 3, monde: 55 }], "monde");
    expect(r.map((x) => [x.month, x.own])).toEqual([["2026-02", 0], ["2026-03", 0.5]]);
    expect(r[1].index).toBeCloseTo(0.1);
  });
});

it("un mois de cours garde son mois, été comme hiver", () => {
  const at = (s: string) => Date.parse(s) / 1000;
  expect(daysIn("Europe/Paris", [at("2026-03-31T22:00:00Z"), at("2026-09-30T22:00:00Z"), at("2026-10-31T23:00:00Z")])).toEqual(["2026-04-01", "2026-10-01", "2026-11-01"]);
  expect(daysIn("America/New_York", [at("2026-04-01T04:00:00Z")])).toEqual(["2026-04-01"]);
  expect(daysIn("Nulle/Part", [at("2026-04-01T04:00:00Z")])).toEqual(["2026-04-01"]);
});

it("secteurs : les fonds restent à part, les cryptos sont exclues", () => {
  const r = sectorShares([{ symbol: "A", assetType: "stock", value: 30 }, { symbol: "B", assetType: "stock", value: 10 }, { symbol: "F", assetType: "etf", value: 60 }, { symbol: "BTC", assetType: "crypto", value: 900 }], { A: "Energy" });
  expect(r).toEqual([{ name: FUNDS, value: 60, share: 0.6 }, { name: "Énergie", value: 30, share: 0.3 }, { name: UNKNOWN, value: 10, share: 0.1 }]);
});
