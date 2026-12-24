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

## Ce que fait Atlas

| Page | À quoi elle sert |
|---|---|
| **Accueil** | Patrimoine, reste à dépenser ce mois-ci, choses à regarder |
| **Budget** | Une limite par catégorie, report d'un mois sur l'autre, proposition à partir de vos moyennes |
| **Opérations** | Recherche, filtres, classement en un clic ou en masse |
| **Import** | Relevé CSV ou Excel de n'importe quelle banque, doublons repérés, annulation possible |
| **Bilan** | Dépenses d'un mois ou de la période du relevé, comparées à la période d'avant, avec ce qui est à vérifier (doublon, hausse, montant inhabituel), des pistes d'économies et un résumé à copier dans Claude |
| **Abonnements** | Échéances suivies, solde prévu à 30 jours, abonnements et hausses de prix repérés tout seuls |
| **Patrimoine** | Comptes, immobilier, crédits avec amortissement, rapport PDF |
| **Investissements** | PEA, compte-titres, crypto, assurance vie, dividendes, alertes de prix, analyse, résumé à copier dans Claude |
| **Objectifs** | Combien mettre de côté chaque mois pour y arriver |
| **Simulateurs** | Achat immobilier, épargne, retraite |

Raccourcis : `Ctrl K` pour tout chercher, `N` pour saisir une opération.

## Vos données

- Elles sont dans `prisma/dev.db`, sur votre ordinateur. Aucun compte, aucun serveur.
- Atlas refuse les connexions venant d'une autre machine.
- Seuls les symboles de vos placements (« AI.PA ») et ce que vous tapez pour chercher un titre sont envoyés à Yahoo Finance et CoinGecko, pour obtenir les cours. Jamais vos montants ni vos quantités.
- Une copie de la base est faite à chaque lancement dans `backups/` (les 30 dernières). **Réglages → Vos données** permet de sauvegarder, restaurer ou tout effacer.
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
