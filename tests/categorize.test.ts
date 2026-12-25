import { describe, expect, it } from "vitest";
import { categorize, refundCategory } from "@/lib/categorize";
import { DEFAULT_CATEGORIES, isBuiltIn } from "@/lib/categories";

const cat = (l: string, k: "expense" | "income" = "expense") => categorize(l, k).category;

describe("catégories automatiques", () => {
  it.each([
    ["CARTE 28/11/26 CARREFOUR CITY CB*1234", "Alimentation"], ["CB UBER EATS", "Restaurants"], ["CB UBER TRIP", "Transport"],
    ["PRLV SEPA FREE MOBILE", "Abonnements"], ["PRLV SEPA EDF CLIENTS PARTICULIERS", "Logement"], ["CB TOTAL ACCESS 1234", "Transport"],
    ["PRLV TOTALENERGIES ELECTRICITE", "Logement"], ["CARTE 15/12 TOTALENERGIES LYON 7", "Transport"], ["CB TOTAL ENERGIES STATION A7", "Transport"], ["PAIEMENT PAR CARTE X1234 TOTALENERGIES 28/11", "Transport"], ["CB BUREAU VALLEE", "Autre"], ["CARTE CAFE DE FLORE", "Restaurants"],
    ["PRLV DGFIP IMPOT", "Impôts"], ["CB AIRBNB", "Voyages"], ["CB AMAZON EU", "Shopping"], ["VIR LIVRET A", "Épargne"],
    ["RETRAIT DAB 12/11", "Retraits"], ["PRLV MAIF", "Assurances"], ["CB PHARMACIE CENTRALE", "Santé"], ["XYZ INCONNU", "Autre"],
    ["PRLV SEPA ORANGE SA", "Abonnements"], ["CB L ORANGE BLEUE", "Sport"], ["COTISATION CARTE VISA", "Frais bancaires"],
    ["VIR INST M PAUL DURAND", "Autre"], ["VIR LOYER DECEMBRE", "Logement"], ["CB AMAZON PRIME", "Abonnements"], ["PRLV COTISATION ASSURANCE", "Assurances"],
  ])("%s → %s", (l, c) => expect(cat(l)).toBe(c));
  it.each([["VIR SEPA ACME SALAIRE", "Salaire"], ["VIR CPAM", "Remboursement"], ["VIR CAF DE PARIS", "Allocations"], ["VIR CAFE DU PORT", "Autre"]])(
    "revenu %s → %s", (l, c) => expect(cat(l, "income")).toBe(c));
  it("la règle apprise passe avant les mots-clés", () => {
    const learned = [{ pattern: "carrefour city", kind: "expense", category: "Shopping" }];
    expect(categorize("CB CARREFOUR CITY 12", "expense", { learned })).toEqual({ category: "Shopping", source: "learned" });
    expect(categorize("CB CARREFOUR MARKET", "expense", { learned }).category).toBe("Alimentation");
  });
  it("ne propose jamais une catégorie supprimée", () => {
    expect(categorize("CB LIDL", "expense", { known: new Set(["Autre"]) }).category).toBe("Autre");
  });
  it("chaque catégorie par défaut est unique", () => {
    const keys = DEFAULT_CATEGORIES.map((c) => c.kind + c.name);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

it("reconnaît l’avoir d’un magasin comme un remboursement", () => {
  const known = new Set(["Sport", "Shopping", "Vêtements", "Transport", "Autre"]);
  expect(refundCategory("AVOIR CARTE 12/12/26 DECATHLON LYON", { known })).toBe("Sport");
  expect(refundCategory("ANNULATION CB SNCF 12/12", { known })).toBe("Transport");
  // Salaire, mutuelle ou magasin inconnu : rien à deviner.
  for (const l of ["VIR SEPA DECATHLON SALAIRE", "REMBOURSEMENT CPAM", "AVOIR ZZQQ", "CREDIT IMMOBILIER"]) expect(refundCategory(l, { known })).toBeNull();
});

it("les catégories dont Atlas a besoin se reconnaissent même renommées", () => {
  expect(isBuiltIn({ name: "Mes livrets", slug: "Épargne" })).toBe(true);
  expect(isBuiltIn({ name: "Autre", slug: null })).toBe(true);
  expect(isBuiltIn({ name: "Restaurants", slug: "Restaurants" })).toBe(false);
  expect(isBuiltIn({ name: "Épargne vacances", slug: null })).toBe(false);
});
