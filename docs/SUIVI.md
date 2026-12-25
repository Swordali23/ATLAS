# Suivi du projet

Mis à jour à chaque étape. Le détail des changements est dans l'historique Git.

## Fait

- Socle : Next.js 16, React 19, Prisma 6, aucune vulnérabilité connue au dernier `npm audit`
- Import PDF, contrôlé par ses propres soldes : si le solde de départ plus les opérations lues ne donne pas le solde d'arrivée, l'écran le dit ; un relevé qui réunit plusieurs comptes demande lequel importer et propose le compte qui va avec (`src/lib/import/pdf.ts`, `account.ts`)
- Import CSV, Excel, OFX et QIF de n'importe quelle banque (15 présentations de tableau testées, dépenses en positif remises à l'endroit), colonnes à la main en secours, avoirs de carte déduits de leur catégorie, doublons (même si le mois est réimporté dans un autre format), solde, annulation
- Virements vers un livret lus dans le relevé du compte courant : l'import propose de mettre aussi à jour le livret, seulement pour ceux plus récents que son solde (`balanceAt`, `livretLinks`) et absents de son propre relevé
- Catégories libres, classement automatique qui apprend, budgets par catégorie avec report
- Paiement réparti entre plusieurs catégories (`splitId`, `splitTotal`, `joinSplits`) : le solde ne bouge pas, un nouvel import du même relevé reconnaît le paiement
- Remboursements : une rentrée d'argent peut venir en déduction d'une catégorie de dépense (`refund`, `asSpending`)
- Bilan d'un mois ou d'une période, abonnements repérés, échéances
- « À vérifier » et « Où économiser » sur le Bilan, sans IA (`src/lib/checks.ts`) : paiement en double, montant inhabituel, abonnement qui augmente, catégorie au-dessus de sa moyenne, frais bancaires, abonnements semblables, petits achats. « C'est normal » écarte un point. Rappel sur l'Accueil.
- Bilan sur une année (avec retour aux années passées) : chaque catégorie mois par mois, avec sa moyenne (`categoryMonths`)
- Résumé des dépenses à copier dans Claude (avec ou sans les montants)
- Patrimoine : comptes, immobilier, crédits, autres biens (valeur qui évolue seule, part détenue), vues net / brut / financier, périodes jusqu’à dix ans, origine de la variation, rapport PDF
- Investissements : cours, opérations, dividendes, alertes, analyse, secteurs, performance face à un indice, frais, repères fiscaux de 2026, assurance vie, résumé à copier dans Claude (avec ou sans les montants)
- Opérations : évolution mois par mois d'une catégorie ou d'un commerçant, liste qui se prolonge en défilant (essayée avec 10 000 opérations)
- Calendrier des échéances et solde prévu sur 12 mois, avec ou sans les dépenses courantes
- Solde prévu à 30 jours par compte courant, d'après les échéances suivies, avec alerte de découvert ; une échéance passée depuis le dernier relevé est comptée
- Suppression d'opérations annulable pendant dix secondes
- Courbe du patrimoine net sur l'Accueil, courbe de la valeur des placements
- Objectifs (`src/lib/goals.ts`) : ajout d'argent en un geste, effort mensuel de tous les objectifs datés, partage du solde quand plusieurs suivent le même livret, progression gardée si le compte est supprimé
- Rappel du relevé du mois passé sur l'Accueil, compte par compte, dès le 3 du mois (`src/lib/import/due.ts`)
- Simulateurs (patrimoine selon trois scénarios avec projets datés, immobilier, épargne, retraite), recherche `Ctrl K`
- Accessibilité contrôlée sur chaque écran (axe, WCAG 2.1 AA), tout s'atteint au clavier avec un repère visible
- Sauvegarde, restauration (ancienne version comprise), retour à une copie automatique, reprise de la base d'un autre dossier Atlas, export CSV
- Téléphone (mise en page), thème sombre, montants masqués
- Premier affichage sans attendre les cours : derniers cours connus d'abord, mise à jour ensuite (0,6 s, même sur un réseau qui ne répond pas)
- Rapide sur la durée : avec 12 000 opérations, chaque écran répond en moins de 0,4 s
- Message clair quand Atlas est arrêté, et reprise de la page dès qu'il est relancé
- Cinq relectures (calculs, interface) et deux essais complets par un regard neuf : 85 défauts corrigés, chaque règle de calcul couverte par un test

## Limites connues

- Les anciens fichiers `.xls` et les PDF scannés (des images) ne sont pas lus : exporter en CSV, `.xlsx` ou OFX.
- Un relevé PDF est lu d'après la position des textes, avec des colonnes débit et crédit, ou montant. Éprouvé sur 700 relevés inventés, pas encore sur celui d'une vraie banque : le CSV ou l'OFX restent préférables.
- Un fichier OFX ou QIF qui contient plusieurs comptes est refusé : exporter les comptes un par un.
- Yahoo Finance et CoinGecko sont des sources gratuites sans garantie : hors connexion, Atlas affiche le dernier cours connu, sans courbe des placements ni prévision de dividendes.
- Dividendes futurs : estimation d'après les versements de l'an dernier.
- La zone géographique d'un fonds est déduite de son nom.
- Fiscalité de l'assurance vie : estimation indicative.
- Virement entre deux comptes de devises différentes : à saisir en deux opérations.
- Un virement vers un livret n'est reconnu que si le relevé cite le livret (« Livret A », « LDDS », ou le nom donné dans Atlas).
- Atlas ne répond qu'à l'ordinateur où il tourne : pas d'accès depuis le téléphone.

## Choix faits

- Un budget changé « chaque mois » garde les mois réglés autrement, et l'écran le dit.
- « Encore prévus » garde une échéance passée tant que le relevé qui la montre n'est pas importé (`pendingDates`, commun au budget et au solde prévu).
- Une échéance remise en marche reprend à sa prochaine date : les mois de pause ne sont pas enregistrés.
- Le bilan ne se compare à la période d'avant que si les relevés la couvrent en entier.
- Une assurance vie sans valeur saisie vaut la somme de ses lignes et de ses espèces, ou à défaut le total versé.
- L'argent mis de côté (catégorie Épargne, virement vers un livret) ne compte ni dans les dépenses ni dans le reste à dépenser.
- Une vente ou un dividende va par défaut dans les espèces du portefeuille : l'argent reste dans le patrimoine.
- Pas d'assistant IA intégré : il serait facturé à l'usage, en plus de l'abonnement Claude. Le résumé à copier le remplace, et Atlas n'envoie rien.
- Pas de section trading : ce serait une application à part.

## Idées pour la suite

- Connexion bancaire automatique (demande un prestataire agréé et payant)
- Partage d'un budget à plusieurs
