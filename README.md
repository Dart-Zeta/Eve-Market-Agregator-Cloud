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

## Prévisualisation Vercel
Depuis la racine, lancer `python scripts/vercel_preview.py` puis versionner les changements avec le résultat dans `web/`. Utiliser ce répertoire comme racine Vercel, sans framework. Seuls index.html et modele.csv sont déployés. La console Windows et le SSO ne sont pas inclus.

Le modèle UTF-8 utilise des virgules sans guillemets ni virgule dans les valeurs, des dates ISO UTC et le point décimal. Les modes sont open, trades et closed. Le sens est buy ou sell. Pour trades, remaining vaut zéro. Limite de 2 Mo. Le chargement remplace les exemples dans l’onglet. Actualiser réinitialise les données.

## Vercel avec EVE SSO
Utiliser web comme racine, sans framework. Configurer EMA_CLIENT_ID (client public PKCE), EMA_DATA_KEY (32 octets aléatoires en hexadécimal, garder la clé pour relire les profils) et BLOB_READ_WRITE_TOKEN (Blob privé) en production. Callback exact https://eve-market-aggregator-cloud.vercel.app/callback avec les trois droits de lecture indiqués plus haut. Ne jamais copier le secret CCP dans le dépôt. Générer la page par python scripts/cloud_page.py et la démo séparée par python scripts/vercel_preview.py. Tester avec node scripts/test_cloud.mjs. Un essai manuel avec consentement CCP reste nécessaire.
