/**
 * OFX et QIF, les formats « logiciel de comptes » des banques, ramenés au même tableau qu'un CSV :
 * la suite de l'import (colonnes, dates, doublons, solde) est la même pour tous.
 */
const HEADER = ["Date", "Libellé", "Détail", "Montant", "Devise"];
const SEVERAL = "Ce fichier contient plusieurs comptes. Exportez-les un par un depuis le site de votre banque.";
const EMPTY = "Ce relevé ne contient aucune opération.";

export const isOfx = (text: string) => /<OFX>/i.test(text.slice(0, 5000));
export const isQif = (text: string) => /^\s*!(type|account|option)\b/i.test(text);

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };
const decode = (s: string) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (all, dec, hex, name) => {
  const code = dec ? Number(dec) : hex ? parseInt(hex, 16) : 0;
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : NAMED[String(name).toLowerCase()] ?? all;
}).trim();
/** Valeur d'une balise, fermée (OFX 2) ou non (OFX 1). */
const tag = (block: string, name: string) => decode(block.match(new RegExp(`<${name}>([^<\\r\\n]*)`, "i"))?.[1] ?? "");
const day = (s: string) => s.replace(/^(\d{4})(\d{2})(\d{2}).*$/, "$1-$2-$3");
/** Un OFX écrit « -42.10 », parfois « -42,10 », jamais de séparateur de milliers. */
const amount = (s: string) => { const n = Number(s.replace(/\s/g, "").replace(",", ".")); return s && Number.isFinite(n) ? n.toFixed(2) : ""; };

export function tableFromOfx(text: string): string[][] {
  // Un bloc par compte ; ceux sans opération ne gênent pas.
  const accounts = text.split(/<(?:CC)?STMTRS>/i).slice(1).filter((a) => /<STMTTRN>/i.test(a));
  if (!accounts.length) throw new Error(EMPTY);
  if (accounts.length > 1) throw new Error(SEVERAL);
  const [account] = accounts, currency = tag(account, "CURDEF");
  const ledger = account.split(/<LEDGERBAL>/i)[1], balance = ledger ? amount(tag(ledger, "BALAMT")) : "";
  const rows = account.split(/<STMTTRN>/i).slice(1).map((part) => {
    const t = part.split(/<\/STMTTRN>|<\/BANKTRANLIST>|<LEDGERBAL>/i)[0], name = tag(t, "NAME"), memo = tag(t, "MEMO");
    return [day(tag(t, "DTPOSTED")), name || memo, name ? memo : "", amount(tag(t, "TRNAMT")), currency];
  });
  return [...(balance ? [[`Solde au ${day(tag(ledger, "DTASOF"))}`, balance]] : []), HEADER, ...rows];
}

export function tableFromQif(text: string): string[][] {
  const rows: string[][] = [], names = new Set<string>();
  let section = "", account = "", r: Record<string, string> = {};
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = raw.trim();
    if (line.startsWith("!")) {
      if (!/^!(option|clear)/i.test(line)) section = line.toLowerCase();
      r = {};
    } else if (line.startsWith("^")) {
      if (section === "!account") account = r.N ?? "";
      else if (/^!type:\s*(bank|ccard|cash|oth)/.test(section) && r.D && !/^(opening balance|solde initial)/i.test(r.P ?? "")) {
        names.add(account);
        // « 25/12'26 » et « 5/ 1/26 » : écritures d'anciens logiciels.
        rows.push([r.D.replace(/\s/g, "").replace("'", "/"), r.P || r.M || "", r.P ? r.M ?? "" : "", r.T ?? r.U ?? "", ""]);
      }
      r = {};
    } else if (line) r[line[0].toUpperCase()] ??= line.slice(1).trim();
  }
  if (names.size > 1) throw new Error(SEVERAL);
  if (!rows.length) throw new Error(EMPTY);
  return [HEADER, ...rows];
}
