import {
  Document, Page, Text, View, StyleSheet, Font,
} from "@react-pdf/renderer";

Font.register({
  family: "Helvetica",
  fonts: [
    { src: "Helvetica" },
    { src: "Helvetica-Bold", fontWeight: "bold" },
  ],
});

const styles = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    fontSize: 9,
    color: "#1e293b",
    paddingTop: 36,
    paddingBottom: 40,
    paddingHorizontal: 36,
    backgroundColor: "#ffffff",
  },
  // ── Header ──
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: 20,
    paddingBottom: 12,
    borderBottomWidth: 2,
    borderBottomColor: "#6366f1",
  },
  headerTitle: { fontSize: 18, fontWeight: "bold", color: "#6366f1" },
  headerSub: { fontSize: 9, color: "#64748b", marginTop: 2 },
  headerDate: { fontSize: 8, color: "#94a3b8", textAlign: "right" },
  // ── Section title ──
  sectionTitle: {
    fontSize: 11,
    fontWeight: "bold",
    color: "#334155",
    marginTop: 16,
    marginBottom: 8,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  // ── KPI grid ──
  kpiGrid: { flexDirection: "row", gap: 8, marginBottom: 4 },
  kpiCard: {
    flex: 1,
    backgroundColor: "#f8fafc",
    borderRadius: 6,
    padding: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  kpiLabel: { fontSize: 7, color: "#64748b", marginBottom: 3 },
  kpiValue: { fontSize: 13, fontWeight: "bold", color: "#1e293b" },
  kpiSub: { fontSize: 7, color: "#94a3b8", marginTop: 2 },
  // ── Table ──
  table: { marginBottom: 4 },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 4,
    marginBottom: 2,
  },
  tableRow: {
    flexDirection: "row",
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  tableRowAlt: { backgroundColor: "#fafafa" },
  thCell: { fontWeight: "bold", color: "#475569", fontSize: 8 },
  tdCell: { color: "#334155", fontSize: 8 },
  // ── Profit / loss colors ──
  positive: { color: "#059669" },
  negative: { color: "#dc2626" },
  // ── Recommendations ──
  recCard: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 6,
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
  },
  recWarning: { backgroundColor: "#fffbeb", borderColor: "#fde68a" },
  recInfo:    { backgroundColor: "#eff6ff", borderColor: "#bfdbfe" },
  recSuccess: { backgroundColor: "#f0fdf4", borderColor: "#bbf7d0" },
  recTitle:   { fontWeight: "bold", fontSize: 8, marginBottom: 2 },
  recDesc:    { fontSize: 7.5, color: "#475569", lineHeight: 1.4 },
  // ── Footer ──
  footer: {
    position: "absolute",
    bottom: 20,
    left: 36,
    right: 36,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    paddingTop: 6,
  },
  footerText: { fontSize: 7, color: "#94a3b8" },
  // ── History table ──
  historyRow: {
    flexDirection: "row",
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  // ── Bar chart ──
  barRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 3 },
  barLabel: { width: 30, fontSize: 7, color: "#64748b", textAlign: "right" },
  barTrack: { flex: 1, height: 8, backgroundColor: "#f1f5f9", borderRadius: 4 },
  barFill:  { height: 8, backgroundColor: "#6366f1", borderRadius: 4 },
  barValue: { width: 60, fontSize: 7, color: "#334155", textAlign: "right" },
});

// ── Helpers ──────────────────────────────────────────────────────────────────

function eur(v: number): string {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(v);
}
function pct(v: number): string {
  return (v >= 0 ? "+" : "") + v.toFixed(2) + "%";
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface Account { id: string; name: string; type: string; balance: number; currency: string }
interface Holding {
  id: string; symbol: string; name: string; quantity: number; averagePrice: number;
  currency: string; assetType: string;
}
interface Portfolio {
  id: string; name: string; type: string;
  holdings: Holding[];
  assuranceVie: { versementsTotal: number; valeurRachat: number; assureur: string; typeFond: string } | null;
}
interface PatrimoinePoint { month: string; comptes: number; investissements: number; total: number }
interface Recommendation { id: string; type: "warning" | "info" | "success"; title: string; description: string }
interface Quote { price: number; changePercent: number; currency: string }
interface Goal {
  id: string; name: string; targetAmount: number; currentAmount: number;
  deadline: string | null; icon: string;
  account: { balance: number } | null;
}

interface ReportData {
  generatedAt: string;
  accounts: Account[];
  portfolios: Portfolio[];
  patrimoine: PatrimoinePoint[];
  recommendations: Recommendation[];
  quotes: Record<string, Quote | null>;
  goals: Goal[];
  stats: {
    totalBalance: number;
    totalInvested: number;
    totalValue: number;
    monthlyIncome: number;
    monthlyExpenses: number;
    savings: number;
  };
}

// ── PDF Document ──────────────────────────────────────────────────────────────

export function PatrimoineReport({ data }: { data: ReportData }) {
  const { accounts, portfolios, patrimoine, recommendations, quotes, stats, goals, generatedAt } = data;

  const totalPatrimoine = stats.totalBalance + stats.totalValue;
  const maxTotal = Math.max(...patrimoine.map((p) => p.total), 1);

  return (
    <Document title="Rapport Patrimonial" author="App Finances" subject="Situation patrimoniale mensuelle">
      <Page size="A4" style={styles.page}>

        {/* ── Header ── */}
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>Rapport Patrimonial</Text>
            <Text style={styles.headerSub}>Situation financière complète</Text>
          </View>
          <View>
            <Text style={styles.headerDate}>Généré le {generatedAt}</Text>
          </View>
        </View>

        {/* ── KPI ── */}
        <Text style={styles.sectionTitle}>Vue d&apos;ensemble</Text>
        <View style={styles.kpiGrid}>
          {[
            { label: "Patrimoine total",  value: eur(totalPatrimoine),       sub: "Comptes + Investissements" },
            { label: "Solde bancaire",    value: eur(stats.totalBalance),    sub: accounts.length + " compte(s)" },
            { label: "Investissements",   value: eur(stats.totalValue),      sub: "Valeur de marché" },
            { label: "Épargne du mois",   value: eur(stats.savings),         sub: stats.savings >= 0 ? "Excédent" : "Déficit" },
          ].map((k) => (
            <View key={k.label} style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{k.label}</Text>
              <Text style={[styles.kpiValue, k.label === "Épargne du mois" && stats.savings < 0 ? styles.negative : {}]}>{k.value}</Text>
              <Text style={styles.kpiSub}>{k.sub}</Text>
            </View>
          ))}
        </View>

        {/* ── Accounts ── */}
        <Text style={styles.sectionTitle}>Comptes bancaires</Text>
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.thCell, { flex: 3 }]}>Nom</Text>
            <Text style={[styles.thCell, { flex: 1.5 }]}>Type</Text>
            <Text style={[styles.thCell, { flex: 2, textAlign: "right" }]}>Solde</Text>
          </View>
          {accounts.length === 0 ? (
            <View style={styles.tableRow}><Text style={[styles.tdCell, { flex: 1, color: "#94a3b8" }]}>Aucun compte</Text></View>
          ) : accounts.map((a, i) => (
            <View key={a.id} style={[styles.tableRow, i % 2 === 1 ? styles.tableRowAlt : {}]}>
              <Text style={[styles.tdCell, { flex: 3 }]}>{a.name}</Text>
              <Text style={[styles.tdCell, { flex: 1.5, color: "#64748b" }]}>{a.type}</Text>
              <Text style={[styles.tdCell, { flex: 2, textAlign: "right" }, a.balance >= 0 ? styles.positive : styles.negative]}>
                {eur(a.balance)}
              </Text>
            </View>
          ))}
        </View>

        {/* ── Investments ── */}
        <Text style={styles.sectionTitle}>Investissements</Text>
        {portfolios.length === 0 ? (
          <Text style={{ fontSize: 8, color: "#94a3b8" }}>Aucun portefeuille</Text>
        ) : portfolios.map((p) => {
          const isAV = p.type === "ASSURANCE_VIE" && p.assuranceVie;
          return (
            <View key={p.id} style={{ marginBottom: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 }}>
                <Text style={{ fontSize: 9, fontWeight: "bold", color: "#334155" }}>{p.name}</Text>
                <Text style={{ fontSize: 7, color: "#64748b", backgroundColor: "#f1f5f9", paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3 }}>{p.type}</Text>
              </View>
              {isAV ? (
                <View style={styles.table}>
                  <View style={styles.tableHeader}>
                    <Text style={[styles.thCell, { flex: 3 }]}>Assureur</Text>
                    <Text style={[styles.thCell, { flex: 2 }]}>Type fonds</Text>
                    <Text style={[styles.thCell, { flex: 2, textAlign: "right" }]}>Versements</Text>
                    <Text style={[styles.thCell, { flex: 2, textAlign: "right" }]}>Valeur rachat</Text>
                  </View>
                  <View style={styles.tableRow}>
                    <Text style={[styles.tdCell, { flex: 3 }]}>{p.assuranceVie!.assureur}</Text>
                    <Text style={[styles.tdCell, { flex: 2, color: "#64748b" }]}>{p.assuranceVie!.typeFond}</Text>
                    <Text style={[styles.tdCell, { flex: 2, textAlign: "right" }]}>{eur(p.assuranceVie!.versementsTotal)}</Text>
                    <Text style={[styles.tdCell, { flex: 2, textAlign: "right", color: "#059669" }]}>{eur(p.assuranceVie!.valeurRachat)}</Text>
                  </View>
                </View>
              ) : p.holdings.length === 0 ? (
                <Text style={{ fontSize: 7.5, color: "#94a3b8", marginLeft: 8 }}>Aucune position</Text>
              ) : (
                <View style={styles.table}>
                  <View style={styles.tableHeader}>
                    <Text style={[styles.thCell, { flex: 2 }]}>Symbole</Text>
                    <Text style={[styles.thCell, { flex: 3 }]}>Nom</Text>
                    <Text style={[styles.thCell, { flex: 1.5, textAlign: "right" }]}>Qté</Text>
                    <Text style={[styles.thCell, { flex: 2, textAlign: "right" }]}>Prix moy.</Text>
                    <Text style={[styles.thCell, { flex: 2, textAlign: "right" }]}>Cours actuel</Text>
                    <Text style={[styles.thCell, { flex: 2, textAlign: "right" }]}>Valeur</Text>
                    <Text style={[styles.thCell, { flex: 2, textAlign: "right" }]}>+/- Val.</Text>
                  </View>
                  {p.holdings.map((h, i) => {
                    const q = quotes[h.symbol];
                    const currentPrice = q?.price ?? h.averagePrice;
                    const value = h.quantity * currentPrice;
                    const invested = h.quantity * h.averagePrice;
                    const gain = value - invested;
                    const gainPct = invested > 0 ? ((gain / invested) * 100) : 0;
                    return (
                      <View key={h.id} style={[styles.tableRow, i % 2 === 1 ? styles.tableRowAlt : {}]}>
                        <Text style={[styles.tdCell, { flex: 2, fontWeight: "bold" }]}>{h.symbol}</Text>
                        <Text style={[styles.tdCell, { flex: 3, color: "#64748b" }]}>{h.name.length > 20 ? h.name.slice(0, 20) + "…" : h.name}</Text>
                        <Text style={[styles.tdCell, { flex: 1.5, textAlign: "right" }]}>{h.quantity}</Text>
                        <Text style={[styles.tdCell, { flex: 2, textAlign: "right", color: "#64748b" }]}>{eur(h.averagePrice)}</Text>
                        <Text style={[styles.tdCell, { flex: 2, textAlign: "right" }]}>{eur(currentPrice)}</Text>
                        <Text style={[styles.tdCell, { flex: 2, textAlign: "right" }]}>{eur(value)}</Text>
                        <Text style={[styles.tdCell, { flex: 2, textAlign: "right" }, gain >= 0 ? styles.positive : styles.negative]}>
                          {pct(gainPct)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          );
        })}

        {/* ── Patrimoine history ── */}
        <Text style={styles.sectionTitle}>Évolution du patrimoine (12 mois)</Text>
        <View style={{ marginBottom: 4 }}>
          {patrimoine.slice(-6).map((p) => (
            <View key={p.month} style={styles.barRow}>
              <Text style={styles.barLabel}>{p.month}</Text>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${Math.round((p.total / maxTotal) * 100)}%` }]} />
              </View>
              <Text style={styles.barValue}>{eur(p.total)}</Text>
            </View>
          ))}
        </View>

        {/* ── Recommendations ── */}
        {recommendations.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Recommandations</Text>
            {recommendations.map((r) => (
              <View key={r.id} style={[styles.recCard, r.type === "warning" ? styles.recWarning : r.type === "success" ? styles.recSuccess : styles.recInfo]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.recTitle}>{r.title}</Text>
                  <Text style={styles.recDesc}>{r.description}</Text>
                </View>
              </View>
            ))}
          </>
        )}

        {/* ── Goals ── */}
        {goals.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Objectifs d&apos;épargne</Text>
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.thCell, { flex: 3 }]}>Objectif</Text>
                <Text style={[styles.thCell, { flex: 2, textAlign: "right" }]}>Atteint</Text>
                <Text style={[styles.thCell, { flex: 2, textAlign: "right" }]}>Cible</Text>
                <Text style={[styles.thCell, { flex: 1.5, textAlign: "right" }]}>Progr.</Text>
                <Text style={[styles.thCell, { flex: 2, textAlign: "right" }]}>Échéance</Text>
              </View>
              {goals.map((g, i) => {
                const current = g.account ? g.account.balance : g.currentAmount;
                const pctVal  = g.targetAmount > 0 ? Math.min((current / g.targetAmount) * 100, 100) : 0;
                const dl      = g.deadline ? new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(g.deadline)) : "—";
                return (
                  <View key={g.id} style={[styles.tableRow, i % 2 === 1 ? styles.tableRowAlt : {}]}>
                    <Text style={[styles.tdCell, { flex: 3, fontWeight: "bold" }]}>{g.name}</Text>
                    <Text style={[styles.tdCell, { flex: 2, textAlign: "right" }, current >= g.targetAmount ? styles.positive : {}]}>{eur(current)}</Text>
                    <Text style={[styles.tdCell, { flex: 2, textAlign: "right", color: "#64748b" }]}>{eur(g.targetAmount)}</Text>
                    <Text style={[styles.tdCell, { flex: 1.5, textAlign: "right" }, current >= g.targetAmount ? styles.positive : {}]}>{Math.round(pctVal)}%</Text>
                    <Text style={[styles.tdCell, { flex: 2, textAlign: "right", color: "#64748b" }]}>{dl}</Text>
                  </View>
                );
              })}
            </View>
          </>
        )}

        {/* ── Footer ── */}
        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>Atlas · Gestion Finances & Investissements</Text>
          <Text style={styles.footerText}>Document confidentiel · {generatedAt}</Text>
        </View>

      </Page>
    </Document>
  );
}
