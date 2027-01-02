# EMA Cloud 0.4.1 · Administration et joueurs

Sous Windows, double-cliquer sur EMA-Cloud-0.4.1.cmd. Les sources reconnues sont sauvegardées dans avant-correctif-* puis mises à jour. Fermer la console précédente avant exécution. Le journal EMA-installation-*.txt se trouve dans %TEMP%. Si nécessaire, le script tente d’installer Python 3.13 pour l’utilisateur via WinGet, ce qui requiert Internet. Les éventuelles demandes de Windows restent visibles. Le lanceur prépare un environnement Python local .venv et installe PyJWT et cryptography depuis PyPI. Internet est nécessaire au premier démarrage.

Pour les utilisations suivantes, ouvrir Lancer.cmd dans le dossier sur D. Garder la fenêtre de commande ouverte. Si le navigateur ne s’ouvre pas, copier son lien privé depuis cette fenêtre. Ne jamais le partager. Arrêter le serveur avec Ctrl+C avant de relancer. Fermer uniquement l’onglet laisse le serveur actif.

Pour vérifier le fonctionnement, changer le nom dans Préférences, créer une sauvegarde, changer de nouveau le nom et restaurer la copie. Le premier nom doit revenir. Le journal garde les deux changements. Les copies restent sur le même disque, sans suppression automatique. Pour une copie externe, arrêter le serveur et copier le dossier data sur un support privé. En cas de base illisible, serveur arrêté, conserver une copie du dossier data puis copier une sauvegarde valide ema-*.db dans un dossier data neuf sous le nom admin.db. Cette récupération manuelle remonte aussi le journal à la date de la copie.

Tester.cmd effectue les contrôles automatiques sur des données temporaires. Pour continuer avec Codex, ouvrir le dossier installé et lire AGENTS.md. Ne jamais partager le dossier data. Pour produire un installateur des seules sources, exécuter python scripts/package.py à la racine.

## Deux espaces indépendants

Arrêter les anciennes fenêtres de serveur avant la mise à jour. L’installation ouvre la console. Pour les sessions suivantes, ouvrir Administration.cmd pour la console ou Joueur.cmd pour EVE SSO. L’un fonctionne même si l’autre est fermé. Chaque fenêtre se ferme avec Ctrl+C.

Si nécessaire, copier le lien privé complet indiqué dans la fenêtre Administration dans la barre du navigateur. Le journal de démarrage est dans data/demarrage-admin.txt. Les erreurs Python du lanceur sont dans %TEMP%/EMA-admin-erreur.txt.
Version 0.2.2 — Vérifier la ligne « Base active » au démarrage. Si le dossier de secours admin-storage est utilisé, les nouvelles sauvegardes et le journal de démarrage y sont conservés. Inclure data, admin-storage et players dans toute copie externe, serveurs arrêtés. Ne pas déplacer ni supprimer admin.db pour contourner une erreur.

## Première connexion du joueur

1. Dans [My Applications chez CCP](https://developers.eveonline.com/applications), enregistrer EMA Cloud avec accès ESI. Utiliser exactement `http://127.0.0.1:47821/callback` comme URL de retour. Autoriser les trois droits de lecture `esi-assets.read_assets.v1`, `esi-markets.read_character_orders.v1` et `esi-wallet.read_character_wallet.v1`.
2. Ouvrir Joueur.cmd. Copier uniquement le Client ID public sur l’écran de configuration. Ne fournir ni clé secrète ni mot de passe à EMA. Pour corriger le Client ID, arrêter le serveur et modifier players/client-id.txt. La variable EMA_CLIENT_ID est prioritaire si elle est définie.
3. Cliquer sur Connexion avec EVE Online et choisir le premier personnage chez CCP. Son nom sert de libellé initial au compte. Le bouton Renommer permet de le modifier.
4. Rester connecté à EMA. Utiliser Ajouter un personnage sous le compte voulu, ou Ajouter un compte EVE puis changer de compte chez CCP. Autoriser chaque personnage dans le même onglet et confirmer le rattachement. Chaque personnage associé donne accès à toutes les données du profil. Un personnage inconnu utilisé depuis la page de connexion crée un profil indépendant.
5. Avec un personnage déjà lié, vérifier la reconnexion, puis utiliser Mettre à jour ou Tout mettre à jour. Pour renouveler une autorisation révoquée, choisir de nouveau ce même personnage chez CCP.

En cas de transfert, le nouveau propriétaire ne récupère pas l’ancien profil. Les anciennes données restent dans ce dernier. Sauvegarder players à part, serveur arrêté. Après un changement de compte Windows ou de PC, une nouvelle autorisation peut être nécessaire. Les comptes d’essai antérieurs restent en base sans accès par mot de passe.

## Consulter les ordres

Après connexion, choisir Ordres en cours, Exécutions ou Ordres clôturés. Les exécutions proviennent des transactions du portefeuille. Pour connaître les prix réellement obtenus, consulter cette vue. La vue clôturée indique les volumes totalement ou partiellement exécutés et les prix des ordres. Ne pas additionner ces deux vues. La première lecture des ordres clôturés peut prendre quelques secondes.

Combiner les menus de compte, personnage, sens, période, catégorie et type d’objet. La recherche accepte aussi un nom de lieu ou un numéro d’ordre. Cliquer sur un en-tête pour changer le tri. Réinitialiser efface les filtres. Tout mettre à jour synchronise les personnages du profil. Comptes EVE ouvre la gestion des personnages.

La semaine débute le lundi à minuit UTC. Tout l’historique correspond aux relevés conservés sur le PC. CCP permet de récupérer jusqu’à 90 jours d’ordres clôturés lors du premier import. Les structures privées peuvent apparaître sous leur identifiant. Si le catalogue public manque, patienter puis recharger la page. Pour le reconstruire manuellement, exécuter .venv\Scripts\python.exe catalogue_eve.py depuis le dossier du projet.

## Dépannage de la connexion

En cas de demande expirée ou déjà utilisée, repartir de la page joueur et sélectionner le personnage dans les dix minutes. Éviter les anciens onglets de sélection CCP. Pour ajouter un personnage, terminer dans le même onglet. Le code entre crochets identifie l’étape en erreur. Le journal players/sso.log contient l’heure et le statut des échanges. Ne jamais communiquer une URL de retour, un jeton ou un mot de passe.

# EMA Cloud · version Web

La version Web est indépendante des programmes Windows décrits plus haut. Racine Vercel : `web`, sans framework, région Francfort.

| Dossier ou fichier | Rôle |
| --- | --- |
| web/index.html, app.js, app.css | Page joueur, à modifier directement |
| web/zone.js, news.js | Fuseau horaire choisi, liste des nouveautés (à compléter à chaque publication) |
| web/functions.js, uses.js | Liste des fonctions comptées et comptage sans nom |
| web/charts.js, ranking.js, map.js, finance.js, profit.js, gains.js | Écrans Analyse, Palmarès, Carte, Bilan, Trésorerie, Centres de profit, Bénéfice par objet et Prévision |
| web/shelves.js, gallery.js | Écran Par rangement : contenu et liste, puis vue en images |
| web/mobile.js | Vue simplifiée pour smartphone |
| web/admin.html, admin.js | Administration : Comptes connectés, Fréquentation, Fonctions utilisées, Langues et Système, sans ordre, prix ni solde d’un joueur |
| web/tips.js | Écran Conseils : que faire de chaque ordre en cours |
| web/trials.js | Écrans à l’essai dans l’Administration : À racheter et À mettre en vente, avec les seules données de l’administrateur |
| web/book.js | Lecture des données du joueur, noms, montants et copie, partagés entre la page joueur et les écrans à l’essai |
| web/texts.js | Textes générés par `python scripts/web_texts.py` depuis player.tsv, scripts/preview.tsv, web.tsv et web-more.tsv (islandais, néerlandais, coréen, japonais) |
| web/api/ema.js, web/api/cron.js | Points d’entrée du serveur |
| web/lib | Connexion CCP, lectures ESI, règles, stockages Blob et PostgreSQL |
| web/catalogue | Objets et catégories en anglais, stations publiées par CCP. À actualiser après une extension du jeu avec `python scripts/web_catalogue.py` |
| web/demo.js, web/demo.html | Démonstration : la page joueur avec des données fictives. demo.html est généré depuis index.html par `python scripts/vercel_preview.py` |

## Réglages Vercel, en production uniquement

| Variable | Rôle |
| --- | --- |
| EMA_CLIENT_ID | Application CCP, client public PKCE |
| EMA_DATA_KEY | Clé d’origine. Ne jamais la modifier ni la supprimer sans avoir appliqué la nouvelle clé |
| EMA_DATA_KEY_V2 | Nouvelle clé dont vous gardez une copie. Elle devient prioritaire, l’ancienne reste lisible |
| BLOB_READ_WRITE_TOKEN | Stockage privé |
| EMA_ADMIN_CHARACTERS | Numéros des personnages administrateurs |
| CRON_SECRET | Autorise l’import automatique, réglable ensuite dans Administration, Système |
| DATABASE_URL | Active PostgreSQL et la copie automatique des profils |

Cles-Cloud.cmd crée `cles-cloud.env` avec la nouvelle clé, le secret quotidien et le numéro d’administrateur. Garder ce fichier sur un support privé, l’importer dans Vercel, puis redéployer.

## Sauvegarder et restaurer

1. Se connecter avec un personnage administrateur, puis ouvrir Administration et le menu Système.
2. Si la nouvelle clé est active, choisir Appliquer la nouvelle clé. L’opération peut être répétée.
3. Télécharger la sauvegarde chiffrée et la conserver ailleurs que sur Vercel.
4. Contrôler le fichier : ouvrir `Verifier-Sauvegarde.html` dans le navigateur et choisir la sauvegarde puis `cles-cloud.env`. Rien n’est envoyé. Avec Node.js : `node scripts/sauvegarde_cloud.mjs SAUVEGARDE.json cles-cloud.env`, dont l’option `--restaurer` remet les fichiers absents sans remplacer ceux qui existent.

Chaque joueur peut aussi exporter ses données depuis Comptes EVE et restaurer les transactions et ordres clôturés de ses personnages autorisés. Avec PostgreSQL, la sauvegarde de cette page contient aussi la base, dans le même format chiffré : le contrôle et la restauration vers Blob ne changent pas.

## Tester

Dans web : `npm ci`, puis `npm test`. Ajouter DATABASE_URL vers une base de test vide pour contrôler PostgreSQL. `python tests/ui.py` contrôle les pages dans Chrome avec des joueurs fictifs. GitHub exécute tous ces tests à chaque envoi.

## Licence
Code sous licence MIT (`LICENSE`). Les données, noms et images d’EVE Online restent la propriété de CCP hf. et ne sont pas couverts par cette licence.
