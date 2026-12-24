import { describe, expect, it } from "vitest";
import { cleanLabel, closingBalance, decodeText, fingerprint, markDuplicates, merchantKey, readStatement, tableFromText } from "@/lib/import";
import { parseAmount, parseAmountExpression } from "@/lib/money";

const read = (s: string) => readStatement(tableFromText(s));
const brief = (s: string) => read(s).rows.map((r) => [r.date, r.label, r.amount]);

describe("montants", () => {
  it.each([
    ["1 234,56", 1234.56], ["1\u202f234,56 €", 1234.56], ["-1.234,56", -1234.56], ["1,234.56", 1234.56], ["1.234", 1234],
    ["1.234.567,89", 1234567.89], ["(12,50)", -12.5], ["12,50-", -12.5], ["+12,5", 12.5], ["−3,20", -3.2], ["0,123", 0.123],
    ["12", 12], ["1'234.50", 1234.5], ["EUR 5,00", 5], ["", null], ["abc", null], ["12/11/2026", null], ["1,2,3", null],
  ])("%s → %s", (s, n) => expect(parseAmount(s)).toBe(n));
  it("calcule dans un champ de saisie", () => {
    expect(parseAmountExpression("12,50+8")).toBe(20.5);
    expect(parseAmountExpression("90/3")).toBe(30);
    expect(parseAmountExpression("10-2*3")).toBe(4);
    expect(parseAmountExpression("1.234")).toBe(1.234);
    expect(parseAmountExpression("5/0")).toBeNull();
  });
});

describe("relevés de banques", () => {
  it("BoursoBank", () => {
    expect(brief(`dateOp;dateVal;label;category;categoryParent;supplierFound;amount;comment;accountNum;accountLabel;accountbalance
2026-11-30;2026-11-30;"CARTE 28/11/26 CARREFOUR CITY CB*1234";Alimentation;"Vie quotidienne";carrefour;-42,10;;00040;BoursoBank;1250.55
2026-11-28;2026-11-28;"VIR SEPA ACME SAS";"Virements reçus";;acme;"2 450,00";;00040;BoursoBank;1292.65`)).toEqual([
      ["2026-11-30", "CARTE 28/11/26 CARREFOUR CITY CB*1234", -42.1], ["2026-11-28", "VIR SEPA ACME SAS", 2450]]);
  });
  it("Crédit Agricole : préambule et libellés sur plusieurs lignes", () => {
    const s = read(`Téléchargement du 02/12/2026;\n\nM. DUPONT JEAN\nCompte de Dépôt carte n° 12345678901;\nSolde au 01/12/2026 1 250,55 €\n\nDate;Libellé;Débit euros;Crédit euros;
30/11/2026;"PAIEMENT PAR CARTE  \nX1234 SNCF INTERNET PARIS 28/11 \n";45,00;;
28/11/2026;"VIREMENT EN VOTRE FAVEUR  \nACME SAS SALAIRE NOVEMBRE\n";;2 450,00;\n`);
    expect(s.rows.map((r) => [r.date, r.amount])).toEqual([["2026-11-30", -45], ["2026-11-28", 2450]]);
    expect(cleanLabel(s.rows[0].label)).toBe("SNCF Internet Paris");
  });
  it("BNP Paribas : première ligne de solde", () => {
    expect(brief(`Compte de chèques;Compte de chèques;****1234;02/12/2026;;1 250,55
Date operation;Categorie operation;Sous Categorie operation;Libelle operation;Montant operation;Pointage operation
30/11/2026;Alimentation;Supermarche;FACTURE CARTE DU 281126 MONOPRIX PARIS CARTE 4974XXXXXXXX1234;-23,40;0`)).toEqual([
      ["2026-11-30", "FACTURE CARTE DU 281126 MONOPRIX PARIS CARTE 4974XXXXXXXX1234", -23.4]]);
  });
  it("Fortuneo / LCL : débit et crédit séparés", () => {
    expect(brief(`Date opération;Date valeur;libellé;Débit;Crédit;\n30/11/2026;30/11/2026;CARTE 28/11 LIDL;-31,20;;\n29/11/2026;29/11/2026;VIR LOYER;;800,00;`))
      .toEqual([["2026-11-30", "CARTE 28/11 LIDL", -31.2], ["2026-11-29", "VIR LOYER", 800]]);
  });
  it("Caisse d’Épargne : date d’opération préférée, libellé simplifié", () => {
    expect(brief(`Date de comptabilisation;Libelle simplifie;Libelle operation;Reference;Informations complementaires;Type operation;Categorie;Sous categorie;Debit;Credit;Date operation;Date de valeur;Pointage operation
02/12/2026;NETFLIX;CB NETFLIX.COM FACT 301126;ABC123;;Carte bancaire;Loisirs;Abonnement;-13,99;;30/11/2026;02/12/2026;0`)).toEqual([["2026-11-30", "NETFLIX", -13.99]]);
  });
  it("La Banque Postale", () => {
    expect(brief(`Numéro Compte   ;1234567X020\nType         ;CCP\nCompte tenu en  ;euros\nDate            ;02/12/2026\nSolde (EUROS)   ;1250,55\n\nDate;Libellé;Montant(EUROS)\n30/11/2026;"ACHAT CB BOULANGERIE 28.11.26";-4,20`))
      .toEqual([["2026-11-30", "ACHAT CB BOULANGERIE 28.11.26", -4.2]]);
  });
  it("Société Générale", () => {
    expect(brief(`="0300412345";01/11/2026;30/11/2026;12;02/12/2026;1250,55 EUR\n\nDate de l'opération;Libellé;Détail de l'écriture;Montant de l'opération;Devise\n30/11/2026;CARTE X1234 27/11;CARTE X1234 27/11 PICARD 750;-18,90;EUR`))
      .toEqual([["2026-11-30", "CARTE X1234 27/11", -18.9]]);
  });
  it("Revolut : frais, opérations refusées", () => {
    const s = read(`Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
CARD_PAYMENT,Current,2026-11-28 10:12:01,2026-11-29 02:00:00,Uber Eats,-24.50,0.50,EUR,COMPLETED,100.00
CARD_PAYMENT,Current,2026-11-30 10:12:01,,Zara,-49.95,0.00,EUR,REVERTED,`);
    expect(s.rows.map((r) => [r.date, r.label, r.amount])).toEqual([["2026-11-29", "Uber Eats", -25]]);
    expect(s.ignored).toHaveLength(1);
  });
  it("N26 : montant en euros préféré à la devise étrangère", () => {
    expect(brief(`"Booking Date","Value Date","Partner Name","Partner Iban",Type,"Payment Reference","Account Name","Amount (EUR)","Original Amount","Original Currency","Exchange Rate"
2026-11-30,2026-11-30,"Pret, A Manger",,Presentment,,Principal,-8.40,-7.20,GBP,0.857`)).toEqual([["2026-11-30", "Pret, A Manger", -8.4]]);
  });
  it("sans en-tête (ancien LCL) : solde final ignoré faute de libellé", () => {
    expect(brief(`30/11/2026;-12,00;Carte;;CB AMAZON 28/11/26;;\n29/11/2026;1500,00;Virement;;VIR ACME SALAIRE;;`)).toEqual([
      ["2026-11-30", "CB AMAZON 28/11/26", -12], ["2026-11-29", "VIR ACME SALAIRE", 1500]]);
  });
  it("Crédit Mutuel / CIC : débit déjà négatif", () => {
    expect(brief(`Date;Date de valeur;Débit;Crédit;Libellé;Solde
30/11/2026;30/11/2026;-45,10;;PAIEMENT CB 2811 PARIS MONOPRIX CARTE 1234;1204,90
28/11/2026;28/11/2026;;2450,00;VIR ACME SAS SALAIRE;1250,00`).map((r) => r[2])).toEqual([-45.1, 2450]);
  });
  it("American Express : dépenses en positif, remises à l’endroit", () => {
    const s = read(`Date,Description,Montant,Informations détaillées
30/11/2026,MONOPRIX PARIS,"12,50",
28/11/2026,PRELEVEMENT AUTOMATIQUE ENREGISTRE-MERCI,"-340,00",
27/11/2026,SNCF CONNECT,"45,00",
26/11/2026,UBER EATS,"22,00",`);
    expect(s.rows.map((r) => r.amount)).toEqual([-12.5, 340, -45, -22]);
    expect(s.mapping?.invert).toBe(true);
  });
  it("ne renverse pas un relevé de remboursements trop court", () => {
    expect(brief(`Date;Libellé;Montant\n30/11/2026;MONOPRIX;12,50\n29/11/2026;SNCF;30,00`).map((r) => r[2])).toEqual([12.5, 30]);
  });
  it("PayPal : montant net, type repris quand le nom manque", () => {
    expect(brief(`"Date","Heure","Fuseau horaire","Nom","Type","État","Devise","Avant commission","Commission","Net","Solde"
"30/11/2026","10:11:12","CET","Boutique Exemple","Paiement Express Checkout","Terminé","EUR","-25,00","0,00","-25,00","0,00"
"30/11/2026","10:11:12","CET","","Virement bancaire","Terminé","EUR","25,00","0,00","25,00","25,00"`)).toEqual([["2026-11-30", "Boutique Exemple", -25], ["2026-11-30", "Virement bancaire", 25]]);
  });
  it("sens de l’opération dans une colonne", () => {
    expect(brief(`Date;Description;Montant;Sens\n30/11/2026;Loyer;800,00;Débit\n30/11/2026;Paie;2000,00;Crédit`)).toEqual([["2026-11-30", "Loyer", -800], ["2026-11-30", "Paie", 2000]]);
  });
  it("dates américaines reconnues sur l’ensemble du fichier", () => {
    expect(brief(`Date,Description,Amount\n11/05/2026,A,-1.00\n11/25/2026,B,-2.00`)).toEqual([["2026-11-05", "A", -1], ["2026-11-25", "B", -2]]);
  });
  it("lignes illisibles signalées, jamais perdues en silence", () => {
    const s = read(`Date;Libellé;Montant\n30/11/2026;OK;-1,00\n31/02/2026;Date impossible;-2,00\n30/11/2026;Sans montant;\n;Total;-3,00`);
    expect(s.rows).toHaveLength(1);
    expect(s.ignored.map((i) => i.line)).toEqual([3, 4, 5]);
  });
  it("fichier qui n’est pas un relevé", () => {
    expect(read("bonjour\nceci n'est pas un relevé").mapping).toBeNull();
    expect(read("").rows).toEqual([]);
  });
});

describe("encodages", () => {
  const s = "Date;Libellé;Débit;Crédit\n30/11/2026;Café;1,00;";
  it("Windows-1252", () => {
    const bytes = Uint8Array.from([...s].map((c) => c.charCodeAt(0)));
    expect(decodeText(bytes)).toBe(s);
  });
  it("UTF-8 avec marque et UTF-16", () => {
    expect(decodeText(new TextEncoder().encode("\ufeff" + s))).toBe(s);
    expect(decodeText(new Uint8Array(Buffer.from("\ufeff" + s, "utf16le")))).toBe(s);
  });
});

describe("doublons", () => {
  const a = { date: "2026-11-30", amount: -2, label: "CAFE  Du Coin" };
  it("compte les occurrences", () => {
    expect(markDuplicates([a, a, a], [fingerprint({ ...a, label: "café du coin" }), fingerprint(a)])).toEqual([true, true, false]);
  });
});

describe("solde de fin", () => {
  const row = (date: string, amount: number, balance: number) => ({ line: 1, label: "x", details: "", currency: null, date, amount, balance });
  it("suit l’ordre du fichier", () => {
    expect(closingBalance([row("2026-11-30", -10, 90), row("2026-11-01", 100, 100)])).toBe(90);
    expect(closingBalance([row("2026-11-01", 100, 100), row("2026-11-30", -10, 90)])).toBe(90);
    expect(closingBalance([row("2026-11-30", 100, 100), row("2026-11-30", -10, 90)])).toBe(90);
    expect(closingBalance([row("2026-11-30", -10, 90), row("2026-11-30", 100, 100)])).toBe(90);
  });
});

describe("libellés", () => {
  it.each([
    ["CARTE 28/11/26 CARREFOUR CITY CB*1234", "Carrefour City"],
    ["PAIEMENT PAR CARTE X1234 MONOPRIX PARIS 12/11", "Monoprix Paris"],
    ["FACTURE CARTE DU 281126 UBER EATS PARIS CARTE 4974XXXXXXXX1234", "Uber Eats Paris"],
    ["PRLV SEPA FREE MOBILE FM-1234567890 REF: ABC12345", "Free Mobile"],
    ["VIR INST DE M DUPONT JEAN", "M Dupont Jean"],
    ["VIREMENT SEPA RECU /DE ACME SAS /MOTIF SALAIRE NOVEMBRE /REF 123", "Acme Sas – Salaire Novembre"],
    ["CB AMAZON EU FACT 101126", "Amazon Eu"],
    ["Boulangerie du Marché", "Boulangerie du Marché"],
    ["RETRAIT DAB 12/11/26 AGENCE OPERA", "Retrait Dab Agence Opera"],
    ["CB", "Cb"],
  ])("%s → %s", (raw, clean) => expect(cleanLabel(raw)).toBe(clean));
  it("regroupe un même commerçant", () => {
    expect(merchantKey("CARTE 28/11/26 CARREFOUR CITY CB*1234")).toBe(merchantKey("CARTE 02/12/26 CARREFOUR CITY 12 CB*1234"));
  });
});

describe("solde annoncé hors du tableau", () => {
  const body = "Date;Libellé;Montant\n12/11/2026;BOULANGERIE;-4,20\n";
  it.each([
    ["Solde au 30/11/2026;1 500,00;\n", 1500], ["Solde au 30/11/2026 : -1 234,56 EUR\n", -1234.56], ["Solde initial;900,00\nSolde final;895,80\n", 895.8],
    ["Compte 0001\nSolde au 01/11/2026;900,00\nSolde au 30/11/2026;895,80\n", 895.8], ["Compte 0001\n", null],
  ])("%s", (pre, n) => expect(read(pre + body).stated).toBe(n));
  it("sous le tableau", () => expect(read(`${body};Solde au 30/11/2026;895,80\n`).stated).toBe(895.8));
});

describe("libellés avec date collée", () => {
  it("retire « du » avec la date (BNP Paribas)", () => {
    expect(cleanLabel("FACTURE CARTE DU 281126 FNAC PARIS", "2026-11-30")).toBe("Fnac Paris");
    expect(cleanLabel("CARTE BISTROT DU 14 PARIS", "2026-11-30")).toContain("Du 14");
    expect(cleanLabel("Card transaction of 12.50 EUR issued by Monoprix PARIS")).toBe("Monoprix PARIS");
  });
  it("retire la date d'achat, pas le nom", () => {
    expect(cleanLabel("CB CARREFOUR CITY 0211 PARIS", "2026-11-03")).toBe("Carrefour City Paris");
    expect(cleanLabel("CB CARREFOUR CITY 0211 PARIS", "2026-07-03")).toBe("Carrefour City 0211 Paris");
    expect(cleanLabel("CB LE PETIT CHEF", "2026-07-03")).toBe("Le Petit Chef");
    expect(cleanLabel("CB LE 12/11 BIOCOOP")).toBe("Biocoop");
    expect(cleanLabel("PRLV SEPA NETFLIX.COM")).toBe("Netflix.com");
  });
});
