import { describe, expect, it } from "vitest";
import { copyDate } from "@/lib/copies";
import { formatDay, formatDayHeading, formatDayShort } from "@/lib/dates";
import { axisFormat, formatMoney, formatPercent, formatShare, groupDigits, parseAmount } from "@/lib/money";

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

describe("affichage des nombres", () => {
  it("garde la même unité sur tout un axe, sans répéter une étiquette", () => {
    const of = (t: number[]) => t.map(axisFormat(t)).map(plain);
    expect(of([0, 5000, 10000, 15000])).toEqual(["0 €", "5 k€", "10 k€", "15 k€"]);
    expect(of([0, 2500, 5000, 7500, 10000])).toEqual(["0 €", "2,5 k€", "5 k€", "7,5 k€", "10 k€"]);
    expect(of([-200, 0, 200])).toEqual(["−200 €", "0 €", "200 €"]);
    expect(of([995000, 1000000, 1005000])).toEqual(["0,995 M€", "1 M€", "1,005 M€"]);
  });
  it("écrit un vrai signe moins, que la saisie sait relire", () => {
    expect(plain(formatMoney(-12.5))).toBe("−12,50 €");
    expect(plain(formatPercent(-0.46))).toBe("−46 %");
    expect(parseAmount(formatMoney(-1234.5))).toBe(-1234.5);
  });
  it("n'arrondit pas une petite part à zéro", () => {
    expect([0, 0.002, 0.006, 0.63].map(formatShare).map(plain)).toEqual(["0 %", "< 1 %", "1 %", "63 %"]);
  });
  it("sépare les milliers dans un champ", () => {
    expect(["400000", "1234,5", "1500000,12345678", "999", "12,50+8", "abc", "-15000"].map(groupDigits).map(plain)).toEqual(["400 000", "1 234,5", "1 500 000,12345678", "999", "12,50+8", "abc", "-15 000"]);
  });
});

it("écrit « 1er » pour le premier du mois, et lui seul", () => {
  expect(formatDayShort("2026-12-01")).toBe("1er déc.");
  expect(formatDay("2026-12-01")).toBe("1er déc. 2026");
  expect(formatDayHeading("2026-12-01", "2026-12-24")).toBe("Mardi 1er décembre");
  expect(formatDayShort("2026-12-11")).toBe("11 déc.");
  expect(formatDayShort("2026-12-21")).toBe("21 déc.");
});

it("lit la date d'une copie dans son nom et refuse tout autre fichier", () => {
  expect(copyDate("atlas-2026-12-24-191245.db")).toEqual(new Date(2026, 11, 24, 19, 12, 45));
  expect(copyDate("atlas-avant-remplacement-2026-12-24-18-12-45.db")?.toISOString()).toBe("2026-12-24T18:12:45.000Z");
  for (const n of ["dev.db", "../atlas-2026-12-24-191245.db", "atlas-2026-12-24-191245.db/../x.db"]) expect(copyDate(n)).toBeNull();
});
