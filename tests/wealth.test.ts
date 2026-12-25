import { describe, expect, it } from "vitest";
import { ownedPart, valueOn } from "@/lib/assets";
import { changes, periodsFor, sliceOf, viewOf, type WealthPoint } from "@/lib/networth";

const car = { purchasePrice: 20_000, purchaseDate: "2024-01-01", currentValue: 14_000, valuedAt: "2026-01-01", yearlyChange: -15 };
describe("autres biens", () => {
  it("va du prix d'achat à l'estimation, puis suit le rythme annuel", () => {
    expect(valueOn(car, "2023-12-31")).toBe(0);
    expect(valueOn(car, "2024-01-01")).toBe(20_000);
    expect(valueOn(car, "2025-01-01")).toBeCloseTo(17_000, -2);
    expect(valueOn(car, "2026-01-01")).toBe(14_000);
    expect(valueOn(car, "2027-01-01")).toBeCloseTo(14_000 * 0.85, -1);
  });
  it("garde une valeur fixe sans évolution, et un achat estimé le jour même", () => {
    expect(valueOn({ ...car, yearlyChange: 0 }, "2030-06-01")).toBe(14_000);
    expect(valueOn({ ...car, purchaseDate: "2026-01-01" }, "2026-01-01")).toBe(14_000);
    expect(valueOn({ ...car, valuedAt: "2020-01-01", yearlyChange: 0 }, "2024-01-01")).toBe(14_000);
  });
  it("ne compte que la part détenue", () => expect(ownedPart(300_001, 50)).toBe(150_000.5));
});

const at = (month: string, p: Partial<WealthPoint> = {}): WealthPoint => { const x = { cash: 100, investments: 50, realEstate: 200, others: 20, debts: 120, ...p }; return { month, ...x, net: x.cash + x.investments + x.realEstate + x.others - x.debts }; };
describe("vues du patrimoine", () => {
  it("net, brut et financier", () => {
    const p = at("2026-12");
    expect([viewOf(p, "net").net, viewOf(p, "brut").net, viewOf(p, "financier").net]).toEqual([250, 370, 150]);
    expect(viewOf(p, "financier")).toMatchObject({ realEstate: 0, others: 0, debts: 0 });
  });
  it("les parts de la variation font le total", () => {
    const a = at("2025-12"), b = at("2026-12", { cash: 80, investments: 90, debts: 100 });
    expect(changes(a, b)).toEqual([{ key: "cash", amount: -20 }, { key: "investments", amount: 40 }, { key: "debts", amount: 20 }]);
    expect(changes(a, b).reduce((s, p) => s + p.amount, 0)).toBe(b.net - a.net);
  });
  it("« 1 an » et « cette année » partent de la bonne fin de mois", () => {
    const all = Array.from({ length: 30 }, (_, i) => at(`${2024 + Math.floor((i + 6) / 12)}-${String(((i + 6) % 12) + 1).padStart(2, "0")}`)); // juillet 2024 → décembre 2026
    expect(all.at(-1)!.month).toBe("2026-12");
    expect(sliceOf(all, "12")[0].month).toBe("2025-12");
    expect(sliceOf(all, "year")[0].month).toBe("2025-12");
    expect(sliceOf(all, "6")[0].month).toBe("2026-06");
    expect(periodsFor(all).map((p) => p.value)).toEqual(["6", "12", "36"]);
    expect(periodsFor(all.slice(0, -3)).map((p) => p.value)).toEqual(["6", "year", "12", "36"]);
    expect(periodsFor(all.slice(-1))).toEqual([]);
  });
});
