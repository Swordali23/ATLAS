# App Gestion Finances & Investissements — Guide Agent

## Contexte du projet

Application web personnelle de gestion de finances et d'investissements.
Stack : **Next.js 15 App Router**, **TypeScript strict**, **Tailwind CSS v4**, **Prisma ORM + SQLite**, **shadcn/ui**, **Recharts v3**.

Données 100% locales (SQLite `prisma/dev.db`). Pas de connexion bancaire automatique.
Cours en temps réel : Yahoo Finance v8 chart API (actions/ETF) + CoinGecko (crypto).

Pour appliquer des changements de schéma : `npx prisma db push` (pas de migrations history).
Pour lancer : `npm run dev` → http://localhost:3000

---

## Architecture des fichiers clés

```
src/
  app/
    dashboard/page.tsx          — Vue d'ensemble (KPI, patrimoine, revenus/dépenses)
    finances/page.tsx           — Comptes, transactions, récurrents
    investissements/page.tsx    — Portefeuilles, positions, cours temps réel
    simulateur/page.tsx         — Simulateur immobilier (capacité, mensualités, amortissement)
    api/
      accounts/                 — CRUD comptes bancaires
      transactions/             — CRUD transactions + balance atomique
      holdings/                 — CRUD positions investissement
      portfolios/               — CRUD portefeuilles
      market/route.ts           — Yahoo Finance v8 + CoinGecko, inclut toujours EURUSD=X
      market/search/route.ts    — Recherche Yahoo Finance par nom/ticker
      recurring/                — CRUD + apply récurrents
      dashboard/patrimoine/     — Historique 12 mois patrimoine
  components/
    finances/
      transaction-dialog.tsx    — Créer/modifier transaction (+ checkbox récurrent)
      recurring-dialog.tsx      — Créer/modifier récurrent
    investments/
      holding-dialog.tsx        — Créer/modifier position (search live + devise)
      portfolio-dialog.tsx      — Créer portefeuille
    layout/sidebar.tsx          — Navigation principale
prisma/schema.prisma            — Schéma SQLite
```

---

## Tests & Vérifications prioritaires

Ces tâches peuvent être exécutées de manière autonome à chaque session :

### Bugs à traquer systématiquement
- [x] Vérifier que les cours temps réel se chargent (Yahoo Finance peut répondre avec 429 → gérer avec retry + fallback sur `averagePrice`)
- [x] Vérifier que les transactions récurrentes s'appliquent correctement (nextDue avance bien, balance mise à jour atomiquement)
- [x] Vérifier que le calcul du patrimoine à 12 mois (`/api/dashboard/patrimoine`) ne retourne pas de valeurs négatives incohérentes quand peu de transactions existent
- [x] Vérifier que la suppression d'un compte supprime bien toutes les transactions associées (CASCADE)
- [x] Vérifier que modifier une transaction change bien le solde du compte (reversal de l'ancien effet + nouvel effet)
- [x] Tester le simulateur immobilier : cas taux 0%, apport > prix, durée 1 an
- [x] Vérifier que le toggle EUR/USD sur la page investissements convertit correctement (rate EURUSD=X bien fetchée)
- [x] Vérifier les erreurs TypeScript : `npm run build` doit passer sans erreur
- [x] Vérifier ESLint : `npm run lint` doit passer sans warning (unescaped entities, unused imports, etc.)

### Améliorations robustesse
- [x] Ajouter gestion du cas où Yahoo Finance est indisponible (timeout 5s, message d'erreur clair)
- [x] Ajouter validation côté serveur sur tous les montants (pas de montant négatif pour une transaction income)
- [x] Ajouter un `loading` skeleton sur les tableaux de la page investissements (pas juste "Chargement…")
- [x] Tester le comportement quand la DB est vide (premier lancement) → aucun crash

---

## Fonctionnalités à implémenter (inspirées de Finary)

Implémenter dans cet ordre de priorité. Chaque tâche est indépendante sauf indication contraire.

### 1. Assurance Vie — ✅ IMPLÉMENTÉ

**Objectif** : Ajouter un type de portefeuille "ASSURANCE_VIE" avec ses spécificités fiscales.

**Schéma à ajouter dans `prisma/schema.prisma`** :
- Nouveau type Portfolio : `"ASSURANCE_VIE"` (ajouter aux types existants PEA/CTO/CRYPTO/EPARGNE/OTHER)
- Nouveau modèle `AssuranceVie` lié à Portfolio :
  ```
  assureur          String
  dateOuverture     DateTime
  versementsTotal   Float     @default(0)   — cumul des versements
  valeurRachat      Float     @default(0)   — valeur actuelle de rachat
  tauxRendement     Float?                  — taux annuel si fonds euros
  typeFond          String    // "euros" | "UC" | "mixte"
  fraisGestion      Float     @default(0.8) — % annuel
  ```
- Ajouter `PORTFOLIO_TYPE_COLORS` pour ASSURANCE_VIE (couleur teal/cyan)

**Page investissements** :
- Dans le tableau des holdings d'une ASSURANCE_VIE : afficher "Valeur rachat" au lieu du cours temps réel
- Afficher la date d'ouverture et l'ancienneté (important fiscalement : abattement après 8 ans)
- Badge "Avantage fiscal actif" si > 8 ans depuis `dateOuverture`
- Afficher les frais de gestion annuels estimés

**Calcul fiscal** :
- Abattement annuel : 4 600€ (célibataire) / 9 200€ (couple) après 8 ans
- Afficher la plus-value latente et l'imposition estimée selon ancienneté

### 2. Analyse de Portefeuille — ✅ IMPLÉMENTÉ

**Objectif** : Page d'analyse intelligente et évolutive, similaire à Finary Analytics.

**Nouvelle page** : `src/app/analyse/page.tsx`
**Nouveau lien sidebar** : "Analyse" avec icône BarChart2

**Sections à implémenter** :

#### a) Répartition patrimoniale
- Donut chart : Liquidités / Actions & ETF / Crypto / Assurance Vie / Immobilier (si simulateur utilisé)
- Comparaison avec une allocation cible configurable par l'utilisateur (ex: 60% actions, 20% oblig, 20% cash)
- Alerte si une classe dépasse le seuil cible de ±10%

#### b) Diversification géographique
- Basée sur les symboles détenus : détecter `.PA` = France, sans suffixe = USA, `.L` = UK, `-EUR` = crypto
- Pie chart : France / USA / Europe / Monde / Crypto / Autre
- Message si concentration > 50% dans une même zone

#### c) Score de diversification (0–100)
- Calculé à partir de :
  - Nombre de lignes distinctes (+ points si > 10)
  - Mix classes d'actifs (+ points si au moins 3 classes)
  - Mix géographique (+ points si pas de concentration > 70%)
  - Présence d'un fonds world/ETF diversifié (CW8, MSCI World, etc.)
- Afficher avec une jauge colorée (rouge < 40, orange 40–70, vert > 70)
- Texte explicatif généré dynamiquement selon le score et la composition réelle

#### d) Analyse de conjoncture (statique mais évolutive)
- Section "Signaux de marché" avec des indicateurs simples calculés depuis les données détenues :
  - % de positions en plus-value vs en moins-value
  - Meilleure et pire performance du portefeuille (top 3 / flop 3)
  - Volatilité approximée : écart-type des `changePercent` journaliers récupérés depuis `/api/market`
- Contexte macro affiché en texte (statique, mis à jour manuellement dans le code) : 
  - Ex: "Marché actions US haussier depuis X mois", "Taux BCE à X%", "Bitcoin en phase de..."
  - Ces textes sont dans un fichier `src/lib/market-context.ts` facilement éditable

#### e) Recommandations personnalisées
- Règles déterministes basées sur la composition réelle :
  - Si crypto > 20% patrimoine → "Exposition crypto élevée, considérez un rééquilibrage"
  - Si 0 ETF mondial → "Aucun ETF diversifié détecté, envisagez CW8.PA ou IWDA"
  - Si pas d'assurance vie → "Pas d'assurance vie : enveloppe fiscale avantageuse après 8 ans"
  - Si liquidités < 3× dépenses mensuelles moyennes → "Épargne de précaution insuffisante"
  - Si PEA vide et holdings en CTO → "Des actions éligibles PEA sont détenues en CTO (moins avantageux fiscalement)"
- Chaque recommandation avec icône, titre, description, et bouton "En savoir plus" (lien vers section pertinente de l'app)

### 3. Import CSV/Excel transactions bancaires — ✅ IMPLÉMENTÉ

**Objectif** : Permettre d'importer un relevé bancaire CSV/Excel et de le mapper vers des transactions.

**Interface** :
- Page ou drawer sur `src/app/finances/page.tsx`
- Upload de fichier `.csv` ou `.xlsx`
- Détection automatique du format (Boursorama, Crédit Agricole, BNP, LCL — formats connus)
- Prévisualisation des lignes dans un tableau avec colonnes : date, libellé, montant, catégorie suggérée (IA simple par mots-clés)
- Checkbox par ligne pour sélectionner celles à importer
- Bouton "Importer X transactions"

**Catégorisation automatique par mots-clés** (dans `src/lib/categorize.ts`) :
```
SALAIRE → revenus
LOYER, RENT → logement
CARREFOUR, LECLERC, INTERMARCHE → alimentation
NETFLIX, SPOTIFY, APPLE → abonnements
ESSENCE, TOTAL, BP → transport
DR, PHARMACIE, MEDECIN → santé
```

**API** : `POST /api/transactions/import` — body: `{ accountId, transactions[] }`

### 4. Objectifs d'épargne — ✅ IMPLÉMENTÉ

**Objectif** : Permettre de définir des objectifs financiers avec suivi de progression.

**Nouveau modèle Prisma** `SavingsGoal` :
```
name          String
targetAmount  Float
currentAmount Float   @default(0)  — peut être lié à un compte ou saisi manuellement
deadline      DateTime?
color         String
icon          String
accountId     String?              — optionnel : lier à un compte existant
```

**Page** : section dans le dashboard ou onglet dédié
- Barre de progression visuelle par objectif
- Projection : "À votre rythme d'épargne actuel, objectif atteint dans X mois"
- Calcul basé sur la moyenne des `savings` des 3 derniers mois

### 5. Historique des cours — ✅ IMPLÉMENTÉ

**Objectif** : Afficher un mini-graphique sparkline pour chaque holding.

**API** : `GET /api/market/history?symbol=AI.PA&range=1mo`
- Utilise Yahoo Finance v8 : `?interval=1d&range=1mo` (range = 1d | 5d | 1mo | 3mo | 6mo | 1y)
- Retourne `[{ date, close }]`

**UI** : Dans le tableau des holdings, ajouter une colonne "30j" avec un sparkline Recharts (LineChart sans axes, 60px de hauteur, couleur verte si positif / rouge si négatif sur la période)

### 6. Export PDF du patrimoine — ✅ IMPLÉMENTÉ

**Objectif** : Générer un rapport PDF mensuel de la situation patrimoniale.

**Librairie** : `@react-pdf/renderer` (SSR-compatible)
**Contenu** : résumé KPI, tableau des comptes, tableau des investissements, graphique patrimoine (image PNG via canvas), recommandations

### 7. Suivi des crédits & emprunts

**Objectif** : Visualiser et suivre ses remboursements, capital restant dû, et intégrer les dettes dans le patrimoine net.

**Nouveau modèle Prisma** `Loan` :
```
name          String
lender        String
initialAmount Float
remainingAmount Float
monthlyPayment Float
interestRate  Float
startDate     DateTime
endDate       DateTime
type          String   // "immobilier" | "consommation" | "auto" | "autre"
```

**UI** :
- Section "Crédits" dans la page Finances (nouvel onglet)
- Barre de progression du remboursement (capital remboursé vs restant)
- Tableau d'amortissement simplifié (mois, mensualité, capital, intérêts, restant)
- Dans le dashboard : afficher **Patrimoine brut − Dettes = Patrimoine net réel**

---

### 8. Immobilier

**Objectif** : Ajouter et valoriser ses biens immobiliers dans le patrimoine.

**Nouveau modèle Prisma** `RealEstate` :
```
name          String
type          String   // "residence_principale" | "locatif" | "sci"
purchasePrice Float
currentValue  Float
purchaseDate  DateTime
surface       Float?
address       String?
loanId        String?  // lien optionnel vers un Loan
monthlyRent   Float?   // si locatif
monthlyCharges Float?
```

**UI** :
- Page ou section dédiée avec carte par bien
- Calcul automatique : plus-value latente, rendement locatif brut/net
- Intégration dans le donut patrimoine (nouvelle classe "Immobilier")
- Badge "Résidence principale" (non soumise à l'IFI sous seuil)

---

### 9. Calendrier de dividendes

**Objectif** : Visualiser les dividendes attendus et reçus mois par mois.

**UI** :
- Vue calendrier (12 mois) avec montants estimés par mois basés sur les holdings
- Section "Dividendes reçus" dans la page Finances (transactions de type "dividende")
- Estimation annuelle totale basée sur le yield moyen des actifs détenus
- API : récupérer le dividend yield via Yahoo Finance (`summaryDetail.dividendYield`)

---

### 10. Simulation retraite

**Objectif** : Projeter son patrimoine à la retraite et visualiser la trajectoire.

**UI** :
- Formulaire : âge actuel, âge cible retraite, taux d'épargne mensuel, rendement annuel estimé
- Courbe de projection interactive (Recharts AreaChart) sur N années
- Comparaison : "avec votre rythme actuel" vs "objectif cible"
- Calcul du revenu mensuel généré par le patrimoine à la retraite (règle des 4%)
- Intégration dans la page Simulateur (nouvel onglet à côté du simulateur immobilier)

---

### 11. Alertes de prix

**Objectif** : Être notifié dans l'app quand un actif franchit un seuil.

**Nouveau modèle Prisma** `PriceAlert` :
```
holdingId     String
symbol        String
targetPrice   Float
direction     String   // "above" | "below"
triggered     Boolean  @default(false)
triggeredAt   DateTime?
```

**UI** :
- Bouton "Ajouter une alerte" sur chaque ligne holding (icône cloche)
- Badge rouge dans la sidebar et sur la page investissements si alerte déclenchée
- Les alertes sont vérifiées à chaque refresh des cours (page investissements)

---

### 12. Recherche globale (Cmd+K)

**Objectif** : Trouver instantanément n'importe quelle transaction, actif ou compte.

**UI** :
- Dialog ouvert par `Cmd+K` / `Ctrl+K`
- Recherche full-text sur : transactions (description, montant, catégorie), holdings (symbole, nom), comptes
- Résultats groupés par type avec icône
- Clic → navigation directe vers la page concernée

---

### 13. Détection automatique des récurrents

**Objectif** : Analyser l'historique pour détecter les transactions récurrentes et proposer de les enregistrer.

**Logique** :
- Grouper les transactions par libellé similaire (distance de Levenshtein < 3)
- Si même montant ± 5% et fréquence régulière (mensuelle, hebdo) → suggérer comme récurrent
- UI : section "Récurrents détectés" dans l'onglet Récurrents avec bouton "Confirmer"

---

## Règles de développement

- Toujours utiliser `npx prisma db push` (jamais `prisma migrate dev` — pas de migration history)
- Toujours utiliser `"use client"` pour les pages avec état/hooks
- Les API routes sont dans `src/app/api/` et sont des Server Components
- Les montants financiers sont toujours en `Float` dans Prisma, jamais en `Int`
- Les dates sont stockées en `DateTime` UTC, affichées avec `formatDate()` de `src/lib/utils.ts`
- Pour les nouveaux composants UI, utiliser les primitives existantes : `Card`, `Button`, `Input`, `Select`, `Dialog`, `Badge`, `Tabs` de `src/components/ui/`
- Les erreurs ESLint bloquent le build : vérifier avec `npm run lint` après chaque modification
- Recharts Tooltip : toujours `(value) => typeof value === "number" ? formatCurrency(value) : String(value)` pour éviter les erreurs de type
- Les listes `.map()` retournant plusieurs éléments utilisent `<Fragment key={...}>` (pas `<>`)
- Yahoo Finance peut retourner 429 : toujours avoir un fallback sur `averagePrice` du holding

---

## Commandes utiles

```bash
npm run dev          # Lancer le serveur de développement
npm run build        # Build de production (doit passer sans erreur)
npm run lint         # Vérification ESLint
npx prisma studio    # Interface graphique pour la DB
npx prisma db push   # Appliquer les changements de schéma
```
