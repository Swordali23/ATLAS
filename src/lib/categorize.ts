// Catégorisation automatique des transactions par mots-clés dans le libellé
// Catégories alignées sur EXPENSE_CATEGORIES / INCOME_CATEGORIES de l'app.

const RULES: { keywords: string[]; category: string; type: "income" | "expense" }[] = [
  // Revenus
  { keywords: ["salaire", "salary", "paie", "virement salaire", "employeur", "smic"], category: "Salaire", type: "income" },
  { keywords: ["remboursement", "rembours", "cpam", "secu", "ameli", "indemnite"], category: "Remboursement", type: "income" },
  { keywords: ["allocation", "apl", "caf", "aide"], category: "Allocations", type: "income" },
  { keywords: ["dividende", "coupon", "interet credit"], category: "Dividendes", type: "income" },
  { keywords: ["loyer recu", "locataire"], category: "Loyer perçu", type: "income" },

  // Logement (inclut charges, énergie, eau, assurance habitation)
  { keywords: ["loyer", "rent", "habitat", "bail", "propriete"], category: "Logement", type: "expense" },
  { keywords: ["edf", "engie", "total energie", "electricite", "gaz", "ilek", "ohm energie"], category: "Logement", type: "expense" },
  { keywords: ["eau", "veolia", "saur", "lyonnaise"], category: "Logement", type: "expense" },
  { keywords: ["assurance habitation", "mma", "maif", "matmut", "axa habitation"], category: "Logement", type: "expense" },

  // Alimentation
  { keywords: ["carrefour", "leclerc", "intermarche", "lidl", "aldi", "super u", "monoprix", "casino", "franprix", "picard", "bio coop", "auchan", "geant", "cora", "netto", "leader price", "simply market"], category: "Alimentation", type: "expense" },
  { keywords: ["boulangerie", "patisserie", "boucherie", "fromagerie", "marche"], category: "Alimentation", type: "expense" },

  // Restaurants (inclut livraison et cafés)
  { keywords: ["restaurant", "resto", "brasserie", "bistrot", "mcdo", "mcdonald", "burger king", "kfc", "subway", "quick", "starbucks", "paul ", "brioche doree", "la croissanterie"], category: "Restaurants", type: "expense" },
  { keywords: ["uber eat", "deliveroo", "just eat"], category: "Restaurants", type: "expense" },

  // Transport (tous modes : commun, carburant, péage, VTC, parking, auto)
  { keywords: ["sncf", "tgv", "ouigo", "ratp", "navigo", "transdev", "keolis"], category: "Transport", type: "expense" },
  { keywords: ["velib", "lime", "bird", "tier", "dott", "pony"], category: "Transport", type: "expense" },
  { keywords: ["total", "bp", "esso", "shell", "station", "essence", "carburant"], category: "Transport", type: "expense" },
  { keywords: ["autoroute", "vinci autoroute", "sanef", "cofiroute", "toll"], category: "Transport", type: "expense" },
  { keywords: ["uber", "bolt", "heetch", "vtc", "taxi"], category: "Transport", type: "expense" },
  { keywords: ["parking", "stationnement", "indigo", "effia"], category: "Transport", type: "expense" },
  { keywords: ["assurance auto", "maif auto", "matmut auto", "axa auto"], category: "Transport", type: "expense" },

  // Abonnements (streaming + logiciels + téléphonie/internet)
  { keywords: ["netflix", "spotify", "deezer", "amazon prime", "disney", "canal", "youtube premium"], category: "Abonnements", type: "expense" },
  { keywords: ["adobe", "microsoft", "office 365", "google workspace", "dropbox", "notion", "figma"], category: "Abonnements", type: "expense" },
  { keywords: ["orange", "sfr", "bouygues", "free mobile", "sosh", "b&you", "bbox", "livebox", "fibre"], category: "Abonnements", type: "expense" },
  { keywords: ["assurance vie", "linxea", "generali", "axa vie"], category: "Abonnements", type: "expense" },

  // Sport
  { keywords: ["gym", "fitness", "piscine", "decathlon", "go sport", "intersport", "sport 2000"], category: "Sport", type: "expense" },

  // Loisirs
  { keywords: ["cinema", "theatre", "concert", "fnac", "cultura", "amazon", "cdiscount", "darty", "boulanger", "ldlc"], category: "Loisirs", type: "expense" },

  // Vêtements
  { keywords: ["zara", "h&m", "hm.com", "kiabi", "primark", "la redoute", "vinted", "shein", "uniqlo", "mango", "celio", "jules", "jennyfer"], category: "Vêtements", type: "expense" },

  // Santé (inclut mutuelle)
  { keywords: ["pharmacie", "pharma", "medecin", "docteur", "dr ", "hopital", "clinique", "dentiste", "ophtalmo", "kine", "infirmier"], category: "Santé", type: "expense" },
  { keywords: ["mutuelle", "prevoyance"], category: "Santé", type: "expense" },

  // Épargne & Finance
  { keywords: ["virement epargne", "epargne", "livret", "pel", "cel"], category: "Épargne", type: "expense" },
  { keywords: ["impot", "impôt", "tresor public", "dgfip", "taxe fonciere", "taxe habitation"], category: "Impôts", type: "expense" },
];

export function categorize(libelle: string): { category: string; type: "income" | "expense" } {
  const l = libelle.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  for (const rule of RULES) {
    if (rule.keywords.some((k) => l.includes(k.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")))) {
      return { category: rule.category, type: rule.type };
    }
  }
  return { category: "Autre", type: "expense" };
}
