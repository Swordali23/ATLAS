import { addDays, type Day } from "@/lib/dates";
import { normalize } from "@/lib/text";

const ACRONYMS = new Set([
  "SNCF", "RATP", "EDF", "GDF", "SFR", "TGV", "CAF", "CPAM", "DGFIP", "URSSAF", "IKEA", "FDJ", "KFC", "MAIF", "MMA",
  "GMF", "LCL", "BNP", "CIC", "MGEN", "LDLC", "H&M", "C&A", "BP", "DAC", "TER", "VTC", "ING", "PEA", "LDD", "LDDS", "PEL",
  "SPB", "AXA", "OVH", "TV", "NRJ",
]);

const MONTHS = "jan(?:v|vier)?|fev(?:r|rier)?|mars?|avr(?:il)?|mai|juin|juil(?:let)?|aout|sept?(?:embre)?|oct(?:obre)?|nov(?:embre)?|dec(?:embre)?";

// Préfixes techniques des banques, du plus long au plus court.
const PREFIXES = [
  /^(?:card transaction of [\d.,]+ [a-z]{3} issued by|sent money to|received money from)\b/i, // Wise
  /^(?:paiement|achat|facture|operation|retrait|avoir|annulation|remboursement|rembt?|credit)?\s*(?:par\s+)?(?:carte|cb|c\.b\.)(?:\s+bancaire)?(?:\s+(?:n°?|no)?\s*[x*\d]{4,})?(?:\s+(?:du|le)(?=\s+\d))?\b/i,
  /^(?:prlv|prelevement|prélèvement|prelvt)(?:\s+(?:sepa|europeen|européen|recu|reçu|emis|émis|recurrent|core))*(?:\s+(?:de|en faveur de))?\b/i,
  /^(?:virement|vir|virt)(?:\s+(?:sepa|inst|instantane|instantané|permanent|perm|recu|reçu|emis|émis|web|europeen|européen|externe|en faveur de|en votre faveur|de|pour|vers))*\b/i,
  /^(?:paiement|achat)(?:\s+(?:sans contact|internet|psc|en ligne))*\b/i,
  /^(?:psc|tip sepa|tip|telereglement|téléréglement|echeance|échéance)\b/i,
];

/** Rend lisible un libellé bancaire : « CARTE 23/11/26 CARREFOUR CITY CB*1234 » → « Carrefour City ». */
export function cleanLabel(raw: string, date?: Day): string {
  let s = raw.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return raw;

  // Date d'achat collée, sans séparateur : « CARREFOUR 0211 » pour une opération du 3/11.
  if (date) for (let i = 0; i <= 8; i++) { const [y, m, d] = addDays(date, -i).split("-"); s = s.replace(new RegExp(`(?<=\\s)(?:(?:du|le)\\s+)?${d}${m}(?:${y}|${y.slice(2)})?(?=\\s|$)`, "i"), " "); }

  // Virements structurés : /DE LE NOM /MOTIF LE MOTIF /REF …
  const structured = s.match(/\/(?:de|ben|nom)\s+(.+?)(?=\s*\/|$)/i);
  if (structured) {
    const motif = s.match(/\/motif\s+(.+?)(?=\s*\/|$)/i);
    s = motif ? `${structured[1]} – ${motif[1]}` : structured[1];
  }

  for (let pass = 0; pass < 2; pass++) for (const p of PREFIXES) s = s.replace(p, " ").trim();

  s = s
    .replace(/\b\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\b/g, " ")
    .replace(new RegExp(`\\b\\d{1,2}\\s+(?:${MONTHS})\\.?(?:\\s+\\d{2,4})?\\b`, "gi"), " ")
    .replace(/\b\d{1,2}h\d{2}\b/gi, " ")
    .replace(/\b(?:carte|cb)\s*(?:n°?)?\s*[*x\d]{3,}\b.*$/i, " ")
    .replace(/\bcb\*\d+/gi, " ")
    .replace(/\b(?:x|\*){3,}\d*\b/gi, " ")
    .replace(/\b(?:ref|reference|mandat|rum|ics|id|num|n°)\s*[:.]?\s*(?=\S*\d)\S+/gi, " ")
    .replace(/\b[a-z]{1,4}-\d{4,}\b/gi, " ")
    .replace(/\b(?=[a-z0-9]*\d)(?=[a-z0-9]{8,}\b)[a-z0-9]+\b/gi, " ")
    .replace(/\b\d{5,}\b/g, " ")
    .replace(/\b(?:fact|facture)\b\s*$/i, " ")
    .replace(/[*_|]+/g, " ")
    .replace(/\s*\/\s*$/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s:;,.–/-]+|[\s:;,–/-]+$/g, "")
    .trim();

  if (s.replace(/[^\p{L}\d]/gu, "").length < 2) s = raw.replace(/\s+/g, " ").trim();
  return toTitle(s).slice(0, 120);
}

function toTitle(s: string): string {
  const letters = s.replace(/[^\p{L}]/gu, "");
  const upper = letters.replace(/[^\p{Lu}]/gu, "").length;
  // Un libellé déjà écrit normalement est laissé tel quel.
  if (letters && upper / letters.length < 0.6 && upper > 0) return s;
  return s.split(" ").map((w) => {
    if (ACRONYMS.has(w.toUpperCase())) return w.toUpperCase();
    return w.toLowerCase().replace(/(^|[-'’.(])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()).replace(/\.(Com|Fr|Net|Org|Eu|Io|Co)\b/g, (x) => x.toLowerCase());
  }).join(" ");
}

const STOP = new Set([
  "sarl", "sas", "sa", "eurl", "sasu", "ste", "societe", "france", "fr", "paris", "le", "la", "les", "de", "du", "des",
  "au", "aux", "et", "the", "mr", "mme", "mlle", "com", "www", "eu", "carte", "cb", "sepa", "vir", "prlv", "par", "chez",
  // « Loyer novembre » et « loyer décembre » sont le même loyer.
  "janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre",
]);

/** Nom d'un marchand sur plusieurs mois : « Loyer Novembre 2026 » → « Loyer ». */
export const withoutMonth = (name: string) => name.replace(/(?<=\S)\s+(?:de\s+|d['’])?(?:janvier|f[ée]vrier|avril|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)(?:\s+20\d{2})?(?=\s|$)/gi, "");

const GENERIC = /^(remise |emis |remise de )?(cheques?|chq|virement|vir|virement recu|virement emis|prelevement|prlv|retrait|retrait dab|paiement|carte|depot|versement|operation sans)$/;
/** « Chèque » ou « Virement » tout court : trop vague pour en tirer une règle. */
export const isGeneric = (key: string) => GENERIC.test(key);

/** Identifiant stable d'un commerçant, pour regrouper et apprendre : « carrefour city ». */
export function merchantKey(label: string): string {
  let key = keys.get(label);
  if (key === undefined) { if (keys.size > 20_000) keys.clear(); keys.set(label, (key = findKey(label))); }
  return key;
}
const keys = new Map<string, string>(); // un bilan demande plusieurs fois chaque libellé

function findKey(label: string): string {
  // Chaque chèque a son destinataire : son numéro fait partie de l'identifiant.
  if (/^\s*(remise\s+(de\s+)?)?(ch[eèé]que|chq)/i.test(label)) return normalize(label).slice(0, 40);
  const tokens = normalize(cleanLabel(label)).split(" ").filter((t) => t.length > 1 && !/^\d+$/.test(t) && !STOP.has(t));
  return tokens.slice(0, 2).join(" ") || normalize(label).slice(0, 40);
}
