import { describe, expect, it } from "vitest";
import { checkExpenses, fillAmounts, type CheckInput } from "@/lib/checks";
import type { ReportTx } from "@/lib/report";
import { expensesSummary } from "@/lib/summary";

let n = 0;
const tx = (date: string, description: string, amount: number, category = "Alimentation", type = "expense"): ReportTx => ({ id: `t${++n}`, date, description, amount, category, type });
const months = ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
const each = (day: string, description: string, amount: number, category?: string) => months.map((m) => tx(`${m}-${day}`, description, amount, category));
const run = (txs: ReportTx[], over: Partial<CheckInput> = {}) => checkExpenses({
  txs, from: "2026-11-01", to: "2026-11-30", today: "2026-12-24", isNeutral: (c) => c === "Virement interne" || (c === "Épargne" && "savings"),
  names: { fees: "Frais bancaires", subscriptions: ["Abonnements", "Sport"], fallback: "Autre" }, ...over,
});
const kinds = (txs: ReportTx[], over?: Partial<CheckInput>) => run(txs, over).list.map((c) => c.id.split(":")[0]);

describe("paiement en double", () => {
  it("signale deux montants identiques à trois jours d'écart", () => {
    const [c] = run([tx("2026-11-12", "Boutique Exemple", 48.5), tx("2026-11-14", "Boutique Exemple", 48.5)]).list;
    expect(c.title).toBe("Boutique Exemple : deux fois le même montant");
    expect(c.text).toContain("le 12 nov. et le 14 nov.");
    expect(c.amounts).toEqual([48.5]);
  });
  it("voit aussi trois paiements, et un double à cheval sur deux mois", () => {
    expect(run([1, 2, 3].map((d) => tx(`2026-11-0${d}`, "Boutique Exemple", 48.5))).list[0].title).toContain("trois fois");
    const [c] = run([tx("2026-10-31", "Boutique Exemple", 48.5), tx("2026-11-01", "Boutique Exemple", 48.5)]).list;
    expect(c.href).not.toContain("du=");
  });
  it("ne dit rien pour un petit montant, un écart plus long, un retrait ou un virement interne", () => {
    expect(kinds([tx("2026-11-12", "Metro Exemple", 2.15), tx("2026-11-12", "Metro Exemple", 2.15)])).toEqual([]);
    expect(kinds([tx("2026-11-02", "Boutique Exemple", 48.5), tx("2026-11-12", "Boutique Exemple", 48.5)])).toEqual([]);
    expect(kinds([tx("2026-11-02", "Retrait DAB", 40, "Retraits"), tx("2026-11-03", "Retrait DAB", 40, "Retraits")])).toEqual([]);
    expect(kinds([tx("2026-11-02", "Vers Livret", 200, "Virement interne"), tx("2026-11-02", "Vers Livret", 200, "Virement interne")])).toEqual([]);
  });
  it("voit un paiement réparti comme un seul paiement", () => {
    const parts = [tx("2026-11-12", "Hyper Exemple", 40), tx("2026-11-12", "Hyper Exemple", 40, "Vêtements")];
    expect(kinds(parts)).toEqual(["double"]);
    expect(kinds(parts.map((t) => ({ ...t, splitId: "s" })))).toEqual([]);
  });
  it("ne dit rien si c'est une habitude", () => {
    const lunch = ["2026-09", "2026-10", "2026-11"].flatMap((m) => [tx(`${m}-05`, "Cantine Exemple", 12), tx(`${m}-06`, "Cantine Exemple", 12)]);
    expect(kinds(lunch)).toEqual([]);
  });
});

it("une cantine quotidienne n'est pas un double, sauf deux fois le même jour", () => {
  const days = Array.from({ length: 150 }, (_, i) => new Date(Date.UTC(2026, 5, 1 + i))).filter((d) => d.getUTCDay() % 6).map((d) => d.toISOString().slice(0, 10));
  const lunch = days.map((d) => tx(d, "Cantine Exemple", 12)), over = { from: "2026-10-01", to: "2026-10-31" };
  expect(kinds(lunch, over)).not.toContain("double");
  const twice = run([...lunch, tx("2026-10-15", "Cantine Exemple", 12)], over).list.filter((c) => c.id.startsWith("double"));
  expect(twice.map((c) => c.title)).toEqual(["Cantine Exemple : deux fois le même montant"]);
  expect(twice[0].id.length).toBeLessThan(200);
});

describe("montant inhabituel", () => {
  const usual = months.slice(0, 6).map((m, i) => tx(`${m}-05`, "Energie Exemple", 70 + i, "Logement"));
  it("compare au montant habituel du commerçant", () => {
    const c = run([...usual, tx("2026-11-05", "Energie Exemple", 210, "Logement")]).list.find((x) => x.id.startsWith("unusual"))!;
    expect(c.amounts).toEqual([210, 72.5]);
  });
  it("accepte qu'un commerçant varie beaucoup", () => {
    const shop = [20, 60, 25, 30, 22, 28].map((a, i) => tx(`${months[i]}-05`, "Epicerie Exemple", a));
    expect(kinds([...shop, tx("2026-11-05", "Epicerie Exemple", 85)])).not.toContain("unusual");
  });
  it("se tait sans assez d'historique ou pour un faible écart", () => {
    expect(kinds([...usual.slice(0, 3), tx("2026-11-05", "Energie Exemple", 210, "Logement")])).not.toContain("unusual");
    expect(kinds([...usual, tx("2026-11-05", "Energie Exemple", 95, "Logement")])).not.toContain("unusual");
  });
});

describe("prélèvements réguliers", () => {
  it("signale une hausse récente et son coût sur un an", () => {
    const c = run([...each("06", "Netflix", 13.49, "Abonnements").slice(0, 6), tx("2026-11-06", "Netflix", 15.99, "Abonnements")]).list.find((x) => x.id.startsWith("raise"))!;
    expect(c.title).toBe("Netflix a augmenté");
    expect(c.amounts).toEqual([13.49, 15.99, 30]);
    expect(c.text).toContain("depuis le 6 nov.");
  });
  it("ne prend pas pour une hausse la fin d'un mois offert ni une facture qui varie", () => {
    const at = (list: number[], name = "Forfait Exemple") => kinds(list.map((a, i) => tx(`${months[i]}-06`, name, a, "Abonnements")));
    expect(at([19.99, 19.99, 19.99, 19.99, 19.99, 9.99, 19.99])).not.toContain("raise");
    expect(at([70, 71.2, 70.4, 71, 70.2, 70.8, 72])).not.toContain("raise");
  });
  it("date une hausse même si le libellé a un peu changé", () => {
    const list = months.map((m, i) => tx(`${m}-06`, i < 4 ? "Netflix Exemple" : "Netflixx Exemple", i < 2 ? 13.49 : 15.99, "Abonnements"));
    expect(kinds(list)).not.toContain("raise"); // augmenté en juillet : trop ancien
  });
  it("oublie une hausse ancienne et une baisse", () => {
    expect(kinds([...each("06", "Netflix", 13.49, "Abonnements").slice(0, 2), ...each("06", "Netflix", 15.99, "Abonnements").slice(2)])).not.toContain("raise");
    expect(kinds([...each("06", "Netflix", 15.99, "Abonnements").slice(0, 6), tx("2026-11-06", "Netflix", 13.49, "Abonnements")])).not.toContain("raise");
  });
  it("repère deux abonnements du même genre et fait le total", () => {
    const r = run([...each("06", "Spotify", 11, "Abonnements"), ...each("09", "Deezer", 12, "Abonnements"), ...each("12", "Loyer", 800, "Logement")]);
    const family = r.list.find((c) => c.id.startsWith("family"))!, subs = r.list.find((c) => c.id.startsWith("subs"))!;
    expect(family.title).toBe("Plusieurs abonnements de musique");
    expect(family.amounts).toEqual([23]);
    expect(subs.amounts).toEqual([23, 276]);
    expect(subs.text).not.toContain("Loyer");
    expect(r.subscriptions).toHaveLength(3);
  });
});

describe("catégorie, frais et petits achats", () => {
  it("signale une catégorie 40 % au-dessus de sa moyenne", () => {
    const base = months.slice(0, 6).flatMap((m) => [tx(`${m}-03`, `Marche ${m}`, 100), tx(`${m}-20`, `Halle ${m}`, 100)]);
    const c = run([...base, tx("2026-11-03", "Traiteur Exemple", 330)]).list.find((x) => x.id.startsWith("spike"))!;
    expect(c.amounts).toEqual([330, 200]);
    expect(kinds([...base, tx("2026-11-03", "Traiteur Exemple", 240)])).not.toContain("spike");
    expect(kinds([...base.slice(-4), tx("2026-11-03", "Traiteur Exemple", 330)])).not.toContain("spike");
  });
  it("un achat remboursé ne fait pas dépasser sa catégorie, et n'est pas un paiement en double", () => {
    const base = months.slice(0, 6).map((m) => tx(`${m}-03`, `Marche ${m}`, 200));
    expect(kinds([...base, tx("2026-11-03", "Traiteur Exemple", 330), tx("2026-11-20", "Traiteur Exemple", -200)])).toEqual([]);
    const twice = [tx("2026-11-12", "Boutique Exemple", 48.5), tx("2026-11-13", "Boutique Exemple", 48.5)];
    expect(kinds(twice)).toEqual(["double"]);
    expect(kinds([...twice, tx("2026-11-18", "Boutique Exemple", -48.5)])).toEqual([]);
    expect(kinds([tx("2026-11-03", "Commission", 24, "Frais bancaires"), tx("2026-11-06", "Commission", -24, "Frais bancaires")])).toEqual([]);
  });
  it("ne compte pas un mois jamais importé comme un mois à zéro", () => {
    const base = ["2026-05", "2026-10"].map((m) => tx(`${m}-03`, `Marche ${m}`, 200));
    const r = run([...base, tx("2026-11-03", "Marche novembre", 320)]);
    expect(r.months).toBe(2);
    expect(r.list.map((c) => c.id.split(":")[0])).not.toContain("spike");
    expect(run([tx("2026-11-03", "Marche novembre", 320)]).months).toBe(0);
  });
  it("période en cours : compare aux mois écoulés, pas à l'année entière", () => {
    const base = ["2025-07", "2025-08", "2025-09", "2025-10", "2025-11", "2025-12"].map((m) => tx(`${m}-03`, `Table ${m}`, 200, "Restaurants"));
    const now = ["2026-01-10", "2026-02-10", "2026-03-10"].map((d) => tx(d, `Table ${d}`, 700, "Restaurants"));
    const c = run([...base, ...now], { from: "2026-01-01", to: "2026-12-31", today: "2026-03-15" }).list.find((x) => x.id.startsWith("spike"))!;
    expect(c.amounts).toEqual([2100, 600]);
  });
  it("met la moyenne à la durée de la période", () => {
    const base = months.slice(0, 4).map((m) => tx(`${m}-03`, `Marche ${m}`, 200));
    const c = run([...base, tx("2026-09-10", "Traiteur Exemple", 900)], { from: "2026-09-01", to: "2026-11-30" }).list.find((x) => x.id.startsWith("spike"))!;
    expect(c.amounts).toEqual([900, 600]);
  });
  it("additionne les frais bancaires, même si la catégorie a été renommée", () => {
    const c = run([tx("2026-11-03", "Commission", 8, "Banque"), tx("2026-11-20", "Cotisation", 4.5, "Banque")], { names: { fees: "Banque", subscriptions: [], fallback: "Autre" } }).list[0];
    expect(c.amounts).toEqual([12.5]);
    expect(c.text).toContain("2 opérations");
  });
  it("additionne les petits achats quand ils sont nombreux", () => {
    const small = Array.from({ length: 12 }, (_, i) => tx(`2026-11-${10 + i}`, "Boulangerie Exemple", 4 + i / 10));
    expect(run(small).list.map((c) => c.title)).toEqual(["Les petits achats s’additionnent"]);
    expect(kinds(small.slice(0, 5))).toEqual([]);
  });
});

it("ne regarde jamais après aujourd'hui et accepte une période vide", () => {
  expect(run([]).list).toEqual([]);
  expect(kinds([tx("2026-11-20", "Boutique Exemple", 48.5), tx("2026-11-21", "Boutique Exemple", 48.5)], { today: "2026-11-15" })).toEqual([]);
});

describe("résumé des dépenses à copier", () => {
  const checks = run([tx("2026-11-12", "Boutique Exemple", 48.5), tx("2026-11-14", "Boutique Exemple", 48.5)]).list;
  const report = {
    from: "2026-11-01", to: "2026-11-30", pastMonths: 6, totals: { income: 2850, expense: 1640, saved: 300, net: 1210, savingsRate: 0.4246 },
    previous: { from: "2026-10-01", to: "2026-10-31", expense: 1743, hasData: true, partial: false },
    expenses: [{ name: "Alimentation", total: 410, count: 7, share: 0.25, previous: 300 }], merchants: [{ name: "Boutique Exemple", total: 97, count: 2, category: "Shopping" }],
    biggest: [{ date: "2026-11-01", description: "Loyer", amount: 890, category: "Logement", times: 1 }], subscriptions: [{ name: "Netflix", monthly: 14.99, frequency: "chaque mois" }], checks,
  };
  it("donne les chiffres et les points déjà repérés", () => {
    const t = expensesSummary(report, { amounts: true });
    for (const s of ["novembre 2026", "1 640 €", "25 %", "+37 %", "-6 %", "14,99 €", "deux fois le même montant. Payé ou saisi en double ? 48,50 €"]) expect(t).toContain(s);
    expect(t).not.toContain("{0}");
  });
  it("sans les montants, aucun euro ne reste", () => {
    const t = expensesSummary(report, { amounts: false });
    expect(t).not.toMatch(/€|1 640|2 850|\{\d\}/);
    expect(t).toContain("25 %");
  });
  it("remplace les montants d'un point", () => expect(fillAmounts(checks[0], () => "••••")).toContain("•••• le 12 nov."));
});
