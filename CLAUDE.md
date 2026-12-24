# Atlas : règles du projet

Application personnelle de budget et de patrimoine. Elle tourne sur l'ordinateur de l'utilisateur, en français, pour des personnes qui ne sont pas développeuses.
Next.js 16 (App Router), React 19, TypeScript strict, Tailwind v4, Prisma 6 + SQLite, Zod 4, SWR, Recharts 3.

## 1. Jamais de données dans le dépôt

Le dépôt contient **uniquement du code**.

- Interdits : base, sauvegarde, relevé, export, PDF, capture d'écran avec de vrais montants, clé, nom ou adresse d'un utilisateur.
- Les exemples des tests sont inventés et écrits dans le code des tests.
- `scripts/check-no-data.mjs` bloque ces fichiers avant chaque commit et dans `npm test`. Ne jamais le contourner (`--no-verify`).
- Vers l'extérieur ne partent que des symboles boursiers et la recherche d'un titre. Jamais de montant, de quantité ni de libellé. Pas de télémétrie.
- Atlas n'a pas de mot de passe : `src/proxy.ts` et `-H 127.0.0.1` le réservent à la machine locale. À conserver.

## 2. Ne jamais perdre les données de l'utilisateur

- Schéma : `npx prisma db push`, jamais `migrate`. Uniquement des ajouts (nouvelle table, colonne facultative ou avec valeur par défaut). Pas de renommage ni de suppression de colonne.
- Une opération et le solde de son compte changent dans la même transaction (`src/lib/server/ledger.ts`).
- Avant de tout effacer ou remplacer : `safetyCopy()`.
- Une nouvelle table s'ajoute aussi à `TABLES` dans `src/lib/server/backup.ts`, sinon elle manque aux sauvegardes.

## 3. Où vont les choses

| Dossier | Contenu |
|---|---|
| `src/lib/*.ts` | Calculs purs, sans base ni navigateur. Toute règle de calcul vit ici et a un test. |
| `src/lib/import/` | Lecture des relevés : fichier → tableau → colonnes → opérations |
| `src/lib/server/` | Base, cours, sauvegarde. Jamais importé par un composant, sauf ses types (`import type`). |
| `src/app/api/` | Routes fines : `route()`, validation Zod avec `f.*`, appel à `lib` |
| `src/app/<page>/page.tsx` | Titre de la page et composant, rien d'autre |
| `src/components/ui/` | Briques communes. Les réutiliser avant d'en créer. |
| `src/components/<domaine>/` | Écrans |
| `tests/` | Vitest |

## 4. Conventions de calcul

- Un jour est un texte `AAAA-MM-JJ`, un mois `AAAA-MM`. En base : minuit UTC. Toujours passer par `src/lib/dates.ts`, jamais `new Date("…")` à la main.
- Montants en `Float`, arrondis avec `round2` et `sum`. Dans une opération, `amount` est positif et `type` donne le sens.
- Une opération désigne sa catégorie par son nom. Renommer une catégorie met à jour les opérations, les règles et les échéances.
- Une catégorie `isNeutral` (Épargne, Virement interne) n'est ni une dépense ni un revenu.
- Un remboursement (`refund`) est un revenu pour le compte, une dépense en moins pour le bilan et le budget : passer par `loadTx` ou `asSpending`, et `ofKind` pour filtrer.
- L'argent mis de côté, c'est la catégorie Épargne et les virements vers un livret (`asSaving`) : compté à part, jamais dans le reste à dépenser.
- Un paiement réparti, ce sont plusieurs opérations avec le même `splitId`. Ce qui regarde le paiement et non la catégorie (doublons, habitudes, abonnements) passe par `joinSplits`.
- Le code reconnaît une catégorie par défaut à son `slug`, jamais à son nom, qui peut changer (sauf « Autre », figée).
- Une ligne de budget vaut à partir de son mois, jusqu'à la suivante.
- Bilans et budgets sont en euros : un compte en devise passe par `euroConverter()`.
- Cours : Yahoo Finance ou CoinGecko, puis dernier cours connu, puis prix de revient. L'écran dit toujours lequel est affiché.
- Un écran n'attend pas les cours plus d'une demi-seconde (`soon()`) : il montre les derniers connus avec `refreshing: true`, et `useApi` redemande jusqu'à l'arrivée des nouveaux.

## 5. Interface

- Français simple, vouvoiement, pas de jargon. Une erreur dit ce qui se passe et quoi faire.
- Chaque écran a son chargement, son état vide (avec l'action suivante) et son erreur.
- Couleurs : variables de `src/app/globals.css`, jamais de code couleur dans un composant. Tester clair et sombre.
- Montants affichés avec `Money` ou `useMoney`, pour que « masquer les montants » marche partout.
- Une modification partielle se lit avec `patch(schema)`, qui n'ajoute pas de valeur par défaut aux champs absents.
- Onglet, mois ou filtre dans l'adresse : `replaceUrl`, immédiat.
- Lectures avec `useApi`, écritures avec `save` (qui rafraîchit l'écran). Suppression confirmée par `useConfirm`, sauf si elle s'annule facilement.
- Tout marche au clavier et sur un écran de 390 px de large.
- Un graphique a un titre, une légende s'il a plusieurs séries, et ses chiffres en tableau.

## 6. Avant d'envoyer

```bash
npm test && npm run lint && npm run typecheck && npm run build
```

Puis ouvrir l'écran modifié et le regarder. Mettre à jour `docs/SUIVI.md` si une fonctionnalité ou une limite change.

Rester simple : pas de dépendance pour ce que vingt lignes font bien, pas d'option que personne n'a demandée.
