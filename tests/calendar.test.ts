import { describe, expect, it } from "vitest";
import { monthCalendar, yearForecast, type Frequency } from "@/lib/recurring";

const item = (type: string, amount: number, frequency: Frequency, startDate: string, nextDue: string, isActive = true) => ({ type, amount, euros: amount, frequency, startDate, nextDue, isActive });
describe("calendrier des échéances", () => {
  it("remplit le mois, avant et après la prochaine échéance", () => {
    const c = monthCalendar([item("expense", 10, "weekly", "2026-11-03", "2026-12-22"), item("expense", 800, "monthly", "2026-01-31", "2026-12-31")], "2026-12");
    expect([...c.keys()]).toEqual(["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22", "2026-12-29", "2026-12-31"]);
  });
  it("le 31 devient le dernier jour, rien avant le début ni en pause", () => {
    expect([...monthCalendar([item("expense", 800, "monthly", "2026-01-31", "2026-12-31")], "2027-02").keys()]).toEqual(["2027-02-28"]);
    expect(monthCalendar([item("expense", 5, "monthly", "2026-12-10", "2026-12-10")], "2026-11").size).toBe(0);
    expect(monthCalendar([item("expense", 5, "monthly", "2026-01-10", "2026-12-10", false)], "2026-12").size).toBe(0);
    expect([...monthCalendar([item("expense", 5, "yearly", "2025-03-05", "2027-03-05")], "2026-03").keys()]).toEqual(["2026-03-05"]);
  });
});
describe("solde sur 12 mois", () => {
  const items = [item("income", 2_000, "monthly", "2026-01-28", "2026-12-28"), item("expense", 900, "monthly", "2026-01-05", "2027-01-05"), item("expense", 600, "yearly", "2026-03-10", "2027-03-10")];
  it("ajoute les échéances mois par mois", () => {
    const p = yearForecast({ balance: 1_000, items, today: "2026-12-25" });
    expect(p).toHaveLength(12);
    expect(p.slice(0, 4).map((x) => x.amount)).toEqual([3_000, 4_100, 5_200, 5_700]);
  });
  it("compte les dépenses courantes, au prorata du mois en cours", () => {
    const p = yearForecast({ balance: 1_000, items: [], today: "2026-12-21", living: 310, months: 2 });
    expect(p).toEqual([{ month: "2026-12", amount: 900 }, { month: "2027-01", amount: 590 }]);
  });
});
