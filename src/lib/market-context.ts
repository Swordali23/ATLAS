// Contexte macro de marché — éditer manuellement selon l'actualité
// Dernière mise à jour : juin 2026 (à actualiser régulièrement)

export interface MacroSignal {
  label: string;
  value: string;
  sentiment: "positive" | "neutral" | "negative";
  detail?: string;
}

export const MACRO_SIGNALS: MacroSignal[] = [
  {
    label: "Taux BCE",
    value: "~2.00%",
    sentiment: "positive",
    detail: "Cycle de baisse entamé en 2024, retour vers la neutralité",
  },
  {
    label: "Inflation zone euro",
    value: "~2.1%",
    sentiment: "positive",
    detail: "Convergence vers la cible BCE de 2%, sous contrôle",
  },
  {
    label: "S&P 500",
    value: "Haussier",
    sentiment: "positive",
    detail: "Marchés US soutenus par la désinflation et les bénéfices tech",
  },
  {
    label: "CAC 40",
    value: "Neutre",
    sentiment: "neutral",
    detail: "Incertitude politique française, valorisations raisonnables",
  },
  {
    label: "Bitcoin",
    value: "Post-halving",
    sentiment: "positive",
    detail: "Cycle post-halving avril 2024, ETF spot en accumulation",
  },
  {
    label: "EUR/USD",
    value: "~1.07–1.10",
    sentiment: "neutral",
    detail: "Range consolidation, Fed vs BCE en facteur directeur",
  },
  {
    label: "Immobilier FR",
    value: "Reprise",
    sentiment: "positive",
    detail: "Baisse des taux crédit immobilier, marché en rebond progressif",
  },
  {
    label: "Or",
    value: "Record",
    sentiment: "positive",
    detail: "Valeur refuge, demande banques centrales et géopolitique",
  },
];
