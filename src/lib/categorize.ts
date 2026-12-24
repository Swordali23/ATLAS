import { FALLBACK_CATEGORY, SAVINGS_CATEGORY, TRANSFER_CATEGORY, type Kind } from "@/lib/categories";
import { cleanLabel, merchantKey } from "@/lib/import/labels";
import { normalize } from "@/lib/text";

// Mots entiers, sans accents. L'expression la plus longue gagne : « uber eats » bat « uber ».
const EXPENSE: [string, string[]][] = [
  [TRANSFER_CATEGORY, ["virement interne", "compte a compte", "virement entre comptes", "vir interne"]],
  [SAVINGS_CATEGORY, ["livret a", "livret", "ldds", "ldd", "lep", "pel", "cel", "epargne", "boursorama vie", "linxea", "yomoni", "nalo", "ramify", "trade republic", "degiro", "bourse direct", "fortuneo bourse", "interactive brokers", "saxo", "etoro", "binance", "coinbase", "kraken", "bitpanda", "bitstack", "versement pea", "pea", "assurance vie", "goodvest", "cashbee", "plum"]],
  ["Restaurants", ["uber eats", "ubereats", "uber eat", "deliveroo", "just eat", "too good to go", "restaurant", "resto", "brasserie", "bistrot", "bistro", "pizzeria", "pizza", "sushi", "creperie", "burger", "mcdo", "mcdonald s", "mcdonalds", "mc donald s", "mc donalds", "mc donald", "burger king", "kfc", "subway", "quick", "five guys", "starbucks", "columbus cafe", "pret a manger", "brioche doree", "la croissanterie", "class croute", "flunch", "hippopotamus", "buffalo grill", "leon", "big mamma", "o tacos", "tacos", "kebab", "cafe", "coffee", "bar", "pub", "traiteur", "cojean", "exki", "pokawa", "domino s", "dominos", "del arte", "courtepaille", "wok", "ramen", "grill", "swile", "popchef", "frichti"]],
  ["Alimentation", ["carrefour", "carref", "leclerc", "e leclerc", "intermarche", "lidl", "aldi", "super u", "hyper u", "u express", "monoprix", "monop", "casino", "franprix", "picard", "biocoop", "bio c bon", "naturalia", "la vie claire", "auchan", "cora", "netto", "leader price", "match", "grand frais", "spar", "vival", "g20", "sitis", "costco", "boulangerie", "boulang", "patisserie", "boucherie", "fromagerie", "primeur", "poissonnerie", "epicerie", "marche", "supermarche", "alimentation", "marie blachere", "paul", "nicolas", "chronodrive", "houra", "la belle vie", "flink", "gorillas", "hellofresh", "quitoque", "thiriet", "colruyt", "tang freres", "paris store", "ed", "simply"]],
  ["Voyages", ["booking", "booking com", "airbnb", "abritel", "hotel", "hotels", "ibis", "novotel", "mercure", "accor", "expedia", "air france", "airfrance", "transavia", "easyjet", "ryanair", "vueling", "volotea", "lufthansa", "klm", "british airways", "emirates", "turkish airlines", "royal air maroc", "opodo", "kayak", "lastminute", "trainline voyage", "club med", "hostelworld", "getyourguide", "eurostar", "duty free", "aeroport", "camping", "pierre et vacances", "center parcs", "belambra", "hertz", "avis", "europcar", "sixt", "getaround", "flixbus", "blablacar bus"]],
  ["Transport", [...["carrefour", "leclerc", "e leclerc", "intermarche", "auchan", "super u", "hyper u", "u express", "casino", "cora", "netto", "systeme u", "costco"].flatMap((b) => ["station", "carburant", "carburants", "essence", "dac"].map((x) => `${b} ${x}`)), "station service", "free now", "sncf", "ouigo", "tgv", "ter", "ratp", "navigo", "idfm", "ile de france mobilites", "comutitres", "keolis", "transdev", "tisseo", "tcl", "trainline", "velib", "lime", "dott", "tier mobility", "uber", "uber trip", "bolt", "heetch", "freenow", "vtc", "taxi", "g7", "blablacar", "total", "totalenergies station", "total access", "esso", "shell", "bp", "avia", "agip", "eni station", "station", "essence", "carburant", "dac", "peage", "autoroute", "vinci autoroutes", "sanef", "aprr", "cofiroute", "area", "escota", "ulys", "bip go", "parking", "stationnement", "indigo", "effia", "q park", "saemes", "paybyphone", "easypark", "norauto", "feu vert", "midas", "speedy", "garage", "controle technique", "tesla", "ionity", "izivia", "electra", "zity", "cityscoot"]],
  ["Assurances", ["assurance", "assurances", "assur", "maif", "macif", "maaf", "matmut", "gmf", "mma", "axa", "allianz", "generali", "groupama", "luko", "lovys", "direct assurance", "olivier assurance", "acheel", "leocare", "pacifica", "pacifica assurances", "bpce assurances", "cardif", "swisslife", "aviva", "abeille"]],
  ["Santé", ["mutuelle", "prevoyance", "alan", "harmonie", "mgen", "malakoff", "apicil", "aesio", "pharmacie", "pharma", "phie", "medecin", "docteur", "dr", "doctolib", "hopital", "aphp", "clinique", "dentiste", "dentaire", "ophtalmo", "opticien", "optique", "optic", "optical center", "krys", "afflelou", "kine", "osteo", "osteopathe", "infirmier", "laboratoire", "labo", "biogroup", "cerballiance", "imagerie", "radiologie", "psychologue", "veolia sante"]],
  ["Logement", ["loyer", "foncia", "nexity", "citya", "syndic", "copropriete", "bail", "bailleur", "agence immobiliere", "edf", "engie", "totalenergies", "total energies", "total direct energie", "eni gas", "ekwateur", "ilek", "ohm energie", "octopus energy", "octopus", "vattenfall", "mint energie", "enercoop", "alpiq", "gaz", "electricite", "eau", "veolia", "suez", "saur", "lyonnaise des eaux", "eau de paris", "seloger", "charges", "credit immobilier", "pret immobilier", "echeance pret", "action logement", "ikea", "leroy merlin", "castorama", "bricomarche", "brico depot", "mr bricolage", "maisons du monde", "conforama", "but", "alinea", "gifi", "la foir fouille", "habitat"]],
  ["Abonnements", ["netflix", "spotify", "deezer", "disney", "disney plus", "canal", "canal plus", "prime video", "amazon prime", "youtube", "youtube premium", "youtubepremium", "molotov", "paramount", "hbo max", "max com", "crunchyroll", "apple com bill", "apple com", "apple", "itunes", "google one", "google play", "google storage", "icloud", "adobe", "microsoft", "office 365", "dropbox", "notion", "figma", "openai", "chatgpt", "anthropic", "claude", "claude ai", "github", "patreon", "twitch", "audible", "kindle unlimited", "le monde", "mediapart", "le figaro", "liberation", "orange", "sfr", "bouygues", "bouygues telecom", "free", "free mobile", "free telecom", "sosh", "red by sfr", "b&you", "bbox", "livebox", "prixtel", "nrj mobile", "lebara", "la poste mobile", "nordvpn", "ovh", "abonnement", "playstation", "xbox", "nintendo"]],
  ["Sport", ["basic fit", "basicfit", "fitness park", "fitness", "neoness", "keep cool", "orange bleue", "l orange bleue", "on air", "gymlib", "gym", "piscine", "salle de sport", "decathlon", "go sport", "intersport", "sport 2000", "crossfit", "climb up", "arkose", "tennis", "yoga", "urban soccer", "le five", "strava"]],
  ["Loisirs", ["cinema", "cine", "ugc", "pathe", "gaumont", "mk2", "cgr", "theatre", "concert", "musee", "ticketmaster", "fnac spectacles", "billetreduc", "shotgun", "dice", "seetickets", "digitick", "parc asterix", "disneyland", "puy du fou", "zoo", "aquarium", "bowling", "escape game", "karaoke", "discotheque", "club", "steam", "steamgames", "epic games", "librairie", "gibert", "cultura", "jeux", "fdj", "pmu", "winamax", "betclic", "unibet", "tabac"]],
  ["Vêtements", ["max mara", "zara", "h&m", "hm", "kiabi", "primark", "la redoute", "vinted", "shein", "uniqlo", "mango", "celio", "jules", "jennyfer", "bershka", "pull bear", "stradivarius", "asos", "zalando", "nike", "adidas", "foot locker", "jd sports", "courir", "sezane", "petit bateau", "camaieu", "promod", "c&a", "etam", "undiz", "galeries lafayette", "printemps", "citadium", "veepee", "showroomprive", "chaussures", "minelli", "san marina", "levis", "lacoste"]],
  ["Shopping", ["amazon", "amzn", "amazon payments", "cdiscount", "fnac", "darty", "boulanger", "ldlc", "rue du commerce", "aliexpress", "temu", "ebay", "leboncoin", "backmarket", "back market", "rakuten", "manomano", "action", "hema", "flying tiger", "normal", "sephora", "nocibe", "marionnaud", "yves rocher", "kiko", "rituals", "etsy", "wish", "electro depot", "micromania", "apple store", "samsung", "coiffeur", "coiffure", "barber", "institut", "pressing", "fleuriste", "interflora", "la poste", "mondial relay", "chronopost", "paypal"]],
  ["Enfants", ["creche", "garderie", "babysitter", "nounou", "pajemploi", "cantine", "jouet", "jouets", "joueclub", "king jouet", "la grande recre", "vertbaudet", "orchestra", "aubert", "toys", "lego", "periscolaire"]],
  ["Animaux", ["veterinaire", "veto", "maxi zoo", "animalis", "zooplus", "truffaut animaux", "jardiland", "croquettes"]],
  ["Éducation", ["universite", "ecole", "crous", "formation", "udemy", "coursera", "openclassrooms", "scolarite", "auto ecole", "autoecole", "lycee", "college", "duolingo", "babbel"]],
  ["Cadeaux", ["cadeau", "cadeaux", "don", "dons", "leetchi", "le pot commun", "helloasso", "croix rouge", "unicef", "restos du coeur", "medecins sans frontieres", "telethon", "secours populaire", "wwf"]],
  ["Impôts", ["impot", "impots", "dgfip", "tresor public", "direction generale des finances", "finances publiques", "taxe fonciere", "taxe habitation", "taxe", "prelevement a la source", "urssaf", "amende", "antai", "amendes"]],
  ["Frais bancaires", ["cotisation carte", "cotisation compte", "cotisation mensuelle", "cotisation offre", "frais bancaires", "frais", "commission", "agios", "interets debiteurs", "tenue de compte", "tenue compte", "frais paiement", "commission intervention", "offre compte", "forfait compte"]],
  ["Retraits", ["retrait", "retrait dab", "dab", "distributeur", "withdrawal", "atm"]],
];

const INCOME: [string, string[]][] = [
  [TRANSFER_CATEGORY, ["virement interne", "compte a compte", "virement entre comptes", "vir interne", "livret a", "livret", "ldds", "epargne"]],
  ["Salaire", ["salaire", "salaires", "paie", "paye", "salary", "payroll", "remuneration", "traitement"]],
  ["Prime", ["prime", "bonus", "participation", "interessement", "13eme mois"]],
  ["Allocations", ["prime activite", "prime d activite", "prime de noel", "prime de naissance", "caf", "caisse d allocations familiales", "allocation", "allocations", "apl", "pole emploi", "france travail", "rsa", "bourse crous", "crous", "retraite", "cnav", "agirc arrco", "pension"]],
  ["Remboursement", ["cpam", "ameli", "secu", "securite sociale", "remboursement", "rembt", "remb", "avoir", "refund", "mutuelle", "harmonie", "alan", "mgen", "retour", "amazon", "zalando", "sncf"]],
  ["Dividendes", ["dividende", "dividendes", "coupon", "coupons", "dividend"]],
  ["Intérêts", ["interets livret a", "interets livret", "interets ldds", "interets lep", "interets pel", "interets epargne", "remuneration livret a", "interets", "interet", "interets crediteurs", "interest", "remuneration livret"]],
  ["Loyer perçu", ["loyer", "locataire", "airbnb"]],
  ["Vente", ["vinted", "leboncoin", "ebay", "vente", "back market", "rakuten"]],
  ["Freelance", ["malt", "honoraires", "stripe", "prestation", "facture client", "upwork", "sumup"]],
];

const pad = (s: string) => ` ${s} `;
const compile = (rules: [string, string[]][]) => rules.map(([category, words]) => ({ category, words: words.map((w) => pad(normalize(w))) }));
// « VIR M PAUL DURAND » n'est pas une boulangerie : pour un virement, seules ces catégories ont un sens.
const TRANSFER_ONLY = new Set([TRANSFER_CATEGORY, SAVINGS_CATEGORY, "Logement", "Impôts", "Éducation", "Enfants", "Santé", "Cadeaux", "Assurances"]);
// Des enseignes qui sont aussi des prénoms : « VIR ALAN DUPONT » est une personne, « VIR ALAN » l'assureur.
const FIRST_NAMES = new Set(["alan", "paul", "nicolas", "leon", "jules", "celio", "marionnaud", "claude", "max", "action", "normal"].map((w) => ` ${w} `));
// Le même nom vend l'électricité et l'essence : payé par carte, c'est un plein.
const FUEL_BY_CARD = new Set(["totalenergies", "total energies"].map(pad));
const RULES: Record<Kind, ReturnType<typeof compile>> = { expense: compile(EXPENSE), income: compile(INCOME) };

export interface LearnedRule { pattern: string; kind: string; category: string }

export interface Guess { category: string; source: "learned" | "keyword" | "none" }

/** Nom actuel des catégories par défaut que l'utilisateur a pu renommer. */
export const slugNames = (categories: { name: string; kind: string; slug: string | null }[], kind: Kind) =>
  new Map(categories.flatMap((c) => (c.kind === kind && c.slug ? [[c.slug, c.name] as const] : [])));

/** Cherche la catégorie : d'abord ce que l'utilisateur a appris à Atlas, puis les mots-clés. */
export function categorize(label: string, kind: Kind, { learned = [], details = "", known, names }: { learned?: LearnedRule[]; details?: string; known?: Set<string>; names?: Map<string, string> } = {}): Guess {
  const key = merchantKey(label);
  const clean = pad(normalize(cleanLabel(label)));
  const exists = (c: string) => !known || known.has(c);

  const mine = learned
    .filter((r) => r.kind === kind && exists(r.category) && (r.pattern === key || clean.includes(pad(r.pattern))))
    .sort((a, b) => b.pattern.length - a.pattern.length)[0];
  if (mine) return { category: mine.category, source: "learned" };

  // Le libellé nettoyé d'abord : « Carte » ou « Virement » du texte brut ne doivent rien décider.
  const full = pad(normalize(`${label} ${details}`));
  const transfer = /^\s*(vir|virement|virt|to|from|transfer|transfert|payment from|paiement de)\b/i.test(label);
  const person = (w: string) => transfer && FIRST_NAMES.has(w) && !new RegExp(`^${w}(sa |sas )?$`).test(clean);
  const card = /^\s*((facture|paiement|achat|paiement par)\s+)?(carte|cb)\b/i.test(label);
  for (const hay of [clean, full]) {
    let best: { category: string; length: number } | null = null;
    for (const rule of RULES[kind]) {
      const named = (slug: string) => names?.get(slug) ?? slug;
      const category = named(rule.category);
      if (!exists(category) || (transfer && kind === "expense" && !TRANSFER_ONLY.has(rule.category))) continue;
      for (const w of rule.words) if (w.length > (best?.length ?? 0) && hay.includes(w) && !person(w)) best = { category: card && FUEL_BY_CARD.has(w) && exists(named("Transport")) ? named("Transport") : category, length: w.length };
    }
    if (best) return { category: best.category, source: "keyword" };
  }
  return { category: FALLBACK_CATEGORY, source: "none" };
}

/** « AVOIR CARTE DECATHLON » : le magasin rend l'argent d'un achat. Rend la catégorie de dépense à alléger, si elle se reconnaît. */
export function refundCategory(label: string, options: Parameters<typeof categorize>[2]): string | null {
  if (!/^\s*(avoir\b|(annulation|remboursement|rembt?|credit)\b.{0,20}\b(carte|cb)\b)/i.test(label)) return null;
  const guess = categorize(label, "expense", options);
  return guess.source === "none" ? null : guess.category;
}
