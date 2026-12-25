# Atlas

Votre budget, vos dépenses et votre patrimoine au même endroit, sur votre ordinateur.

## Lancer Atlas

1. Installez [Node.js](https://nodejs.org/fr/download) (version LTS), une seule fois.
2. Double-cliquez sur **`Atlas.bat`** (Windows) ou **`Atlas.command`** (Mac).

Le premier lancement prend quelques minutes, les suivants quelques secondes. Le navigateur s'ouvre sur `http://localhost:3000`. Gardez la fenêtre noire ouverte pendant l'utilisation ; fermez-la pour arrêter.

En ligne de commande :

```bash
npm start
```

## Mettre Atlas à jour

Vos données restent dans le dossier d'Atlas : ne supprimez pas l'ancien avant d'avoir vérifié le nouveau.

**Dossier téléchargé depuis GitHub**

1. Fermez la fenêtre noire d'Atlas.
2. Téléchargez la nouvelle version : bouton vert **Code → Download ZIP**, puis décompressez-la à côté de l'ancienne.
3. Double-cliquez sur `Atlas.bat` ou `Atlas.command` dans le nouveau dossier.
4. Sur l'écran de bienvenue, cliquez sur **Reprendre mes données** et choisissez le fichier `dev.db` du dossier `prisma` de l'ancien Atlas.

**Dossier récupéré avec Git** : fermez Atlas, lancez cette commande, puis relancez Atlas. Vos données ne bougent pas.

```bash
git pull
```

## Ce que fait Atlas

| Page | À quoi elle sert |
|---|---|
| **Accueil** | Patrimoine, reste à dépenser ce mois-ci, choses à regarder |
| **Budget** | Une limite par catégorie, report d'un mois sur l'autre, proposition à partir de vos moyennes |
| **Opérations** | Recherche, filtres, classement en un clic ou en masse, remboursements déduits de la dépense |
| **Import** | Relevé CSV, Excel, OFX, QIF ou PDF de n'importe quelle banque, doublons repérés, annulation possible |
| **Bilan** | Dépenses d'un mois ou de la période du relevé, comparées à la période d'avant, avec ce qui est à vérifier (doublon, hausse, montant inhabituel), des pistes d'économies et un résumé à copier dans Claude |
| **Abonnements** | Échéances suivies, calendrier du mois, solde prévu à 30 jours et sur 12 mois, abonnements et hausses de prix repérés tout seuls |
| **Patrimoine** | Comptes, immobilier, crédits avec amortissement, autres biens (voiture, montre, or…), vues nette, brute et financière, rapport PDF |
| **Investissements** | PEA, compte-titres, crypto, assurance vie, dividendes, alertes de prix, performance face au MSCI World, au S&P 500 ou au CAC 40, secteurs, frais et leur coût sur 30 ans, repères fiscaux, résumé à copier dans Claude |
| **Objectifs** | Combien mettre de côté chaque mois pour y arriver |
| **Simulateurs** | Votre patrimoine dans 5, 20 ou 50 ans selon trois scénarios et vos projets, achat immobilier, épargne, retraite |

Raccourcis : `Ctrl K` pour tout chercher, `N` pour saisir une opération.

## Vos données

- Elles sont dans `prisma/dev.db`, sur votre ordinateur. Aucun compte, aucun serveur.
- Atlas refuse les connexions venant d'une autre machine.
- Seuls les symboles de vos placements (« AI.PA ») et ce que vous tapez pour chercher un titre sont envoyés à Yahoo Finance et CoinGecko, pour obtenir les cours. Jamais vos montants ni vos quantités. Aucune statistique d’utilisation n’est envoyée.
- Une copie de la base est faite à chaque lancement dans `backups/` (les 30 dernières). **Réglages → Vos données** permet de sauvegarder, restaurer, revenir à une de ces copies ou tout effacer.
- Pour changer d'ordinateur : sauvegardez, puis restaurez sur le nouveau.

**Ce dépôt ne contient que du code.** Bases, relevés, exports et PDF sont exclus par `.gitignore` et refusés à l'envoi par un contrôle automatique.

## Développer

```bash
npm run dev
```

```bash
npm test && npm run lint && npm run typecheck && npm run build
```

Les règles du projet sont dans [CLAUDE.md](CLAUDE.md), l'état d'avancement dans [docs/SUIVI.md](docs/SUIVI.md).
