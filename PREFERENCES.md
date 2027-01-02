# Préférences du projet · 21 décembre 2026

1. Utiliser en priorité des scripts réutilisables pour exécuter les commandes, les tests et la création des livrables. Limiter les tokens en affichant un bilan court et les seules erreurs utiles.
2. Isoler entièrement EMA Cloud de l’ancienne application EVE. Ne jamais consulter, importer ou partager ses sources, données, jetons, paramètres ou services.
3. Conserver le projet dans D:\EVE-Market-Aggregator-Cloud, données comprises. Interface et documentation en français, utilisation simple sous Windows.
4. Hébergement Vercel. Aucun achat ni service payant sans accord de Patrick, administrateur.
5. Maintenir ce fichier et SPECIFICATIONS.md à chaque évolution. Distinguer les préférences confirmées des choix techniques provisoires.
6. Automatiser l’installation sur D: avec un lanceur Windows autonome et préserver un dossier déjà présent.
7. Conserver un diagnostic lisible en cas d’échec et laisser le temps de le consulter.
8. En dépannage, conserver les sources précédentes avant de mettre à jour les fichiers reconnus et garder les données intactes.
9. Séparer les fonctions d’administration et les fonctions joueur. Les joueurs ne doivent dépendre ni du lancement de la console ni de ses réglages de langue.
10. Prévoir systématiquement les huit langues dans les deux interfaces et dans chaque nouvelle fonctionnalité. Mémoriser le choix côté serveur par compte et le rétablir à la connexion. Langues demandées : anglais, français, russe, chinois standard, portugais, italien, allemand, espagnol.
11. Au lancement de la console, contrôler la disponibilité du serveur et prévoir un accès manuel si le navigateur ne répond pas.
12. En cas d’échec SQLite, conserver les bases existantes et les autorisations Windows. Garder les données et le diagnostic dans le projet ou dans le journal temporaire de lancement.
## 0.3.0 · Joueurs et EVE SSO

Le mode joueur est accessible exclusivement par EVE SSO. Le profil regroupe les personnages autorisés un par un, sur un ou plusieurs comptes EVE. Chacun ouvre la même vue privée. Conserver les stocks, les ordres et le portefeuille par personnage. Permettre une mise à jour sans doublon et conserver les précédents relevés en cas de réponse incomplète.

Choix techniques locaux à réévaluer avant hébergement public. Boucle locale sur port fixe 47821, libellés de comptes choisis par le joueur, secrets protégés par Windows DPAPI, dépendances Python isolées. Les huit langues restent disponibles.

## 0.4.0 · Consultation du marché

Ouvrir le mode joueur directement sur les ordres des personnages associés. Les filtres combinent compte, personnage, sens, période, catégorie et type d’objet. Afficher les lieux, volumes et prix. Préserver la vue des comptes et les huit langues. Choix de présentation pour cette version, dates EVE en UTC et semaines commençant le lundi.

## 0.4.1 · Diagnostic SSO

Distinguer les causes d’échec de connexion dans les huit langues. Conserver un diagnostic technique minimal sur ce PC sans URL, code, identifiant ni jeton.

## 22 décembre 2026 · Premier déploiement
Vercel est la cible du premier déploiement demandé. Aucun achat. Conserver la séparation avec la console locale et exclure les données privées.

## Connexion réelle CCP
Le domaine de production est eve-market-aggregator-cloud.vercel.app. Réserver la configuration CCP aux variables Vercel. Conserver la démonstration à part et ne jamais envoyer les données des joueurs dans Git.
En cas d’erreur de synchronisation, distinguer les étapes sans consigner les données du joueur ni ses autorisations.
En cas de conflit, préserver la version déjà enregistrée et ne jamais forcer un écrasement.
Pour un personnage déjà associé à un autre profil, autoriser uniquement une synchronisation indépendante après consentement CCP et confirmation explicite. Ne pas fusionner les profils.
En cas de panne ESI, continuer la synchronisation des autres données et personnages. Indiquer les relevés incomplets.

## Fiabilisation · 22 décembre 2026
Travailler en autonomie sur les opérations réversibles. Ne jamais modifier directement les données de production, ne rien supprimer d’important et ne révéler aucun secret. S’arrêter uniquement sur une action irréversible ou qui exige un secret inaccessible.
La clé EMA_DATA_KEY n’a pas de copie hors de Vercel. Ne jamais l’écraser avant l’application de la nouvelle clé et le contrôle d’une sauvegarde.
Tester sur les deux stockages et dans le navigateur avant chaque mise en ligne.

## Menus · 22 décembre 2026
Naviguer par une barre latérale à gauche, côté administration et côté joueur. Côté joueur, la consultation des ordres reste en premier et la gestion des comptes en fin de menu, avant Administration. Demander une confirmation avant toute réinitialisation d’historique.

## Lots · 23 décembre 2026
Analyser chaque demande une par une et la mettre en attente. Développer, tester et publier le lot en une fois, seulement quand Patrick le demande.
Afficher tout l’historique importé par compte, sans limite d’âge : les limites de CCP ne concernent que ce qu’un import peut récupérer. Heures en EVE Time. Noms d’objets et catégories en anglais. Montants ISK sans décimales, sauf prix unitaires sous 10 ISK. Achats en bleu, ventes en vert.
Couleurs identiques sur tout le site : achats en bleu, ventes et crédits en vert, frais et débits en orange. Menus : Synthèse (premier écran, ventes par défaut), Ordres, Stock, Comptes EVE, puis Administration. L’écran Exécutions est retiré. Listes à 10 lignes par défaut, haut des pages compact. Les choix d’affichage du joueur sont conservés.
Stocks valorisés au prix moyen de CCP, choix de Patrick. Le bouton des filtres se nomme « Réinitialiser les filtres » partout.
Site web en treize langues (polonais ajouté le 27 décembre 2026), arabe écarté pour l’instant. Noms d’objets toujours en anglais. Effacement des données par compte EVE, avec une alerte sur les limites d’historique de CCP.
Page d’accueil en anglais par défaut, titre fin et de taille modérée, treize langues au choix, service annoncé gratuit. Synthèse ouverte sur les ventes du jour, avec le portefeuille total au-dessus du stock. Aucune fenêtre à l’ajout d’un personnage, sauf s’il a déjà son propre profil. Import désactivable par personnage. Graphiques de l’écran Analyse sur toute la largeur de la page, barres adaptées.
Analyse par jour à l’ouverture. Structures de joueurs sans nouvelle autorisation CCP. Contact public de l’administrateur : Dart Ofrez, dans EVE Online.

Administration : préférer des tableaux condensés aux blocs, avec le détail à la demande. Suivre la fréquentation par des chiffres anonymes sur trois mois.

Filtres : permettre un clic direct sur les blocs du stock, le premier clic isole la catégorie. Sur la carte, chercher un seul objet à la fois pour savoir où il se trouve.

Analyse : toujours donner un gain net, quitte à compter les frais à zéro avec un message clair. Valeur totale : portefeuille et stock seulement.

Finances : une présentation de bilan d’entreprise, simplifiée mais réaliste. GitHub : messages et nouveaux commentaires du code en anglais.

Fonctions à l’essai (31 décembre 2026) : deux écrans (« Ordres à traiter » est devenu « Conseils », ouvert à tous, le 2 janvier 2027) réservés à l’administrateur, dans l’Administration, pour ses propres personnages. Ne pas les ouvrir aux joueurs ni les annoncer dans Nouveautés sans demande de Patrick.

Smartphone : une vue simplifiée qui garde l’essentiel, la synthèse et les dernières exécutions en premier, avec l’import. La vue complète pour ordinateur ne change pas.
