import { Document, Page, Polygon, Polyline, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import * as React from "react";
import { formatDayLong, formatMonth, monthOf, today } from "@/lib/dates";
import { formatMoney, formatMoneyRound, formatPercent, formatQuantity, round2, sum } from "@/lib/money";
import { ASSET_KINDS, type AssetKind } from "@/lib/assets";
import type { ReportDto } from "@/lib/server/queries";
import type { AccountDto, AssetDto, InvestmentsDto, LoanDto, NetWorthDto, RealEstateDto } from "@/lib/server/wealth";

const INK = "#10302e", MUTED = "#5b6f6d", LINE = "#d5dedc", PRIMARY = "#0f5c57";
const s = StyleSheet.create({
  page: { fontFamily: "Helvetica", fontSize: 9.5, color: INK, padding: 40, paddingBottom: 56 },
  title: { fontFamily: "Helvetica-Bold", fontSize: 20 }, muted: { color: MUTED },
  h2: { fontFamily: "Helvetica-Bold", fontSize: 12, marginTop: 20, marginBottom: 6 },
  big: { fontFamily: "Helvetica-Bold", fontSize: 28, marginTop: 4 }, bold: { fontFamily: "Helvetica-Bold" },
  row: { flexDirection: "row", borderTopWidth: 0.7, borderTopColor: LINE, paddingVertical: 4.5 },
  footer: { position: "absolute", bottom: 26, left: 40, right: 40, flexDirection: "row", justifyContent: "space-between", color: MUTED, fontSize: 8 },
});
/** Les polices intégrées au PDF n'ont ni l'espace fine ni le signe moins typographique. */
const t = (x: string) => x.normalize("NFC").replace(/[\u202f\u00a0\u2009]/g, " ").replace(/−/g, "-").replace(/’/g, "'");
const eur = (n: number, c?: string) => t(formatMoney(n, c)), eur0 = (n: number) => t(formatMoneyRound(n)), pct = (n: number, sign = false) => t(formatPercent(n, { sign }));

function Table({ title, head, widths, rows, total }: { title: string; head: string[]; widths: number[]; rows: string[][]; total?: string[] }) {
  const line = (cells: string[], key: React.Key, style: { color?: string; borderTopWidth?: number; fontFamily?: string } = {}) => <View key={key} style={[s.row, style]} wrap={false}>{cells.map((c, i) => <Text key={i} style={{ width: `${widths[i]}%`, textAlign: i ? "right" : "left", paddingRight: i ? 0 : 6 }}>{t(c)}</Text>)}</View>;
  if (!rows.length) return null;
  // Le titre reste avec sa première ligne.
  return <View><View wrap={false}><Text style={s.h2}>{title}</Text>{line(head, "head", { color: MUTED, borderTopWidth: 0 })}{line(rows[0], 0)}</View>{rows.slice(1).map((r, i) => line(r, i + 1))}{total && line(total, "total", s.bold)}</View>;
}

function Curve({ net }: { net: NetWorthDto }) {
  const data = net.history.slice(-24);
  if (data.length < 2) return null;
  const W = 515, H = 110, values = data.map((d) => d.net), min = Math.min(0, ...values), max = Math.max(1, ...values), y = (v: number) => H - ((v - min) / (max - min || 1)) * H;
  const points = data.map((d, i) => `${((i / (data.length - 1)) * W).toFixed(1)},${y(d.net).toFixed(1)}`).join(" ");
  return <View wrap={false}><Text style={s.h2}>Évolution</Text><Svg width={W} height={H + 4} viewBox={`0 -2 ${W} ${H + 4}`}><Polygon points={`0,${y(0)} ${points} ${W},${y(0)}`} fill="#d3e5e2" /><Polyline points={points} fill="none" stroke={PRIMARY} strokeWidth={1.6} /></Svg>
    <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}><Text style={s.muted}>{t(formatMonth(data[0].month))} : {eur0(data[0].net)}</Text><Text style={s.muted}>{t(formatMonth(data[data.length - 1].month))} : {eur0(data[data.length - 1].net)}</Text></View></View>;
}

/** Ce que le total compte en plus des titres : espèces, ou le reste d'un contrat suivi par sa valeur. */
const rest = (p: InvestmentsDto["portfolios"][number]) => { const v = round2(p.value - sum(p.holdings.map((h) => h.value))); return v ? [[p.whole ? "Autres supports du contrat" : "Espèces", "", eur(v), "", ""]] : []; };

export function WealthReport({ net, accounts, investments, loans, estates, assets, report }: { assets: AssetDto[]; net: NetWorthDto; accounts: AccountDto[]; investments: InvestmentsDto; loans: LoanDto[]; estates: RealEstateDto[]; report: ReportDto }) {
  const classes = Object.entries(net.classes).filter(([, v]) => v !== 0).sort((a, b) => b[1] - a[1]);
  const total = sum(classes.map(([, v]) => Math.max(0, v)));
  return (
    <Document title="Situation patrimoniale" author="Atlas" language="fr">
      <Page size="A4" style={s.page}>
        <Text style={s.title}>Situation patrimoniale</Text><Text style={s.muted}>{t(`Au ${formatDayLong(today())}`)}</Text>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 18 }}><View><Text style={s.muted}>Patrimoine net</Text><Text style={s.big}>{eur0(net.net)}</Text></View>{net.debts > 0 && <View><Text>Possédé : {eur0(net.gross)}</Text><Text style={{ marginTop: 3 }}>Emprunté : {eur0(net.debts)}</Text></View>}</View>
        <Curve net={net} />
        <Table title="Répartition" head={["Classe", "Montant", "Part"]} widths={[60, 22, 18]} rows={classes.map(([k, v]) => [k, eur0(v), v > 0 ? pct(v / total) : ""])} />
        <Table title="Comptes" head={["Compte", "Banque", "Solde"]} widths={[50, 25, 25]} rows={accounts.map((a) => [a.name, a.institution ?? "", eur(a.balance, a.currency)])} total={["Total", "", eur(net.cash)]} />
        {investments.portfolios.map((p) => p.holdings.length ? <Table key={p.id} title={p.name} head={["Titre", "Quantité", "Valeur", "Gain ou perte", "%"]} widths={[42, 13, 17, 17, 11]} rows={[...p.holdings.map((h) => [h.name, formatQuantity(h.quantity), eur(h.value), eur(h.gain), pct(h.gainPercent, true)]), ...rest(p)]} total={["Total", "", eur(p.value), eur(p.gain), pct(p.gainPercent, true)]} />
          : <Table key={p.id} title={p.name} head={["Contrat", "Versé", "Valeur", "Gain ou perte"]} widths={[40, 20, 20, 20]} rows={[[p.assuranceVie?.assureur ?? p.name, eur(p.cost), eur(p.value), eur(p.gain)]]} />)}
        <Table title="Immobilier" head={["Bien", "Acheté", "Valeur", "Reste à rembourser"]} widths={[40, 18, 18, 24]} rows={estates.map((e) => [e.name, eur0(e.purchasePrice), e.purchaseDate > today() ? "à venir" : eur0(e.owned) + (e.share < 100 ? ` (${pct(e.share / 100)})` : ""), e.loan ? eur0(e.loan.remaining) : ""])} />
        <Table title="Autres biens" head={["Bien", "Nature", "Acheté", "Valeur"]} widths={[36, 28, 18, 18]} rows={assets.map((a) => [a.name, ASSET_KINDS[a.type as AssetKind]?.label ?? "", eur0(a.purchasePrice), a.coming ? "à venir" : eur0(a.owned)])} />
        <Table title="Crédits" head={["Crédit", "Mensualité", "Fin", "Reste dû"]} widths={[40, 18, 22, 20]} rows={loans.map((l) => [l.name, eur(l.payment), formatMonth(monthOf(l.endDate)), l.releasedOn > today() ? "à venir" : l.finished ? "remboursé" : eur0(l.remaining)])} />
        {report.count > 0 && <Table title={`Dépenses de ${formatMonth(monthOf(report.from)).toLowerCase()}`} head={["Catégorie", "Montant", "Part"]} widths={[60, 22, 18]} rows={report.expenses.map((c) => [c.name, eur(c.total), pct(c.share)])} total={["Total", eur(report.totals.expense), ""]} />}
        <View style={s.footer} fixed><Text>Document établi avec Atlas à partir de vos saisies et des derniers cours connus.</Text><Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} /></View>
      </Page>
    </Document>
  );
}
