# EMA Cloud · 0.2 · 21 décembre 2026

## Livré

Application personnelle autonome. Python 3.10+ avec bibliothèque standard, interface HTML locale et base SQLite dans data/admin.db. Installation par copie de fichiers explicitement listés. Refus si la destination existe. Lancement par le navigateur par défaut, serveur sur 127.0.0.1 et port temporaire. Clé de session aléatoire renouvelée au démarrage, contrôle de l’origine et de l’hôte. Le nom affiché est une préférence, pas une identité vérifiée.

- Vue générale avec temps de fonctionnement, taille du fichier, espace disque, contrôles et dernières opérations.
- Système avec diagnostic SQLite et indicateur de maintenance persistant.
- Copies manuelles de la base vérifiées dans data. Restauration des paramètres et de la date du contrôle de la copie, précédée d’une copie automatique. Le journal reste chronologique et indépendant de la restauration.
- Journal filtrable limité aux 2 000 dernières entrées. Les consultations ordinaires ne produisent aucune entrée.
- Nom de 1 à 40 caractères et actualisation manuelle ou toutes les 15, 30 ou 60 secondes sur les trois premiers écrans.

## Validation

Tester l’installation dans un répertoire temporaire, la seconde tentative, le refus des requêtes sans clé, la persistance, le diagnostic et la restauration. Les tests ne doivent toucher aucune donnée réelle.

## Limites et suite

Usage personnel sur PC de confiance uniquement. Une instance à la fois. Les sauvegardes locales ne protègent pas d’une panne du disque. Le mode maintenance est un indicateur. Aucun joueur, aucun appel CCP, aucune donnée simulée. La base SQLite est un choix de prototype. Avant toute ouverture publique, prévoir authentification administrateur, séparation des joueurs, PostgreSQL, HTTPS et sauvegardes hors site. Objectif ultérieur de regrouper les personnages autorisés individuellement via EVE SSO et conserver leur historique commercial. Hébergeur à décider après évaluation.

## Installation Windows
Le lanceur unique contient le projet compressé et contrôle son empreinte avant extraction temporaire. Il refuse un lecteur D: absent ou un dossier existant. Il vérifie Python et SQLite, tente WinGet pour Python 3.13 si nécessaire, copie les sources, teste sur des données temporaires puis lance la console. L’extraction temporaire peut subsister après interruption. Aucun service Windows permanent.

## Révision de dépannage · 21 décembre 2026
Le lanceur EMA-Reprise remplace la règle de refus systématique du dossier existant. Il vérifie les sources connues avant toute reprise, refuse les fichiers modifiés et complète uniquement les fichiers manquants si admin.py est reconnu. Le journal horodaté dans le dossier temporaire Windows reçoit les étapes et erreurs. La sortie standard du serveur contenant le lien privé reste hors journal. Le Bloc-notes ouvre le journal en cas d’échec. La fenêtre attend une touche en fin de parcours. Les tests précèdent l’installation et la console utilise le projet sur D:. Le dossier temporaire d’extraction peut subsister.

## Correctif HTTP du 21 décembre 2026
Le serveur lit le corps borné des POST avant de répondre, y compris pour un refus. Le test ouvre directement une connexion locale sans proxy, contrôle les codes 403, 400 et 200 et attend la fin du serveur même en cas d’exception. Ce correctif remplace la politique de reprise précédente. Seules les sources identifiées à l’octet près parmi les trois livraisons antérieures sont actualisées après copie dans avant-correctif-*. Le programme complète les fichiers absents et refuse les sources modifiées. Le répertoire data est exclu de la mise à jour. Le démarrage normal de l’application continue de journaliser son ouverture.

## Version 0.2 · Espaces séparés et langues

Cette version remplace le périmètre initial limité à la console. L’administration reste strictement locale. Administration.cmd et Lancer.cmd ouvrent uniquement admin.py. Joueur.cmd ouvre uniquement player.py. Les deux services utilisent des processus et ports distincts sur 127.0.0.1. localweb.py mutualise les échanges HTTP et la lecture des catalogues, sans importer les applications. Chaque espace a sa propre interface, ses routes et son mécanisme de session. Aucun rôle administrateur ne peut être demandé par le formulaire joueur.

La préférence de la console est conservée dans la table ui de data/admin.db, avec le français au premier démarrage. Restaurer les réglages depuis la console conserve la langue actuelle. Les anciens journaux sont traduits à l’affichage. Les comptes locaux des joueurs sont dans players/profiles.db. La première visite propose la langue du navigateur ou l’anglais. La création mémorise le choix. Après connexion, le serveur applique la préférence du compte indépendamment de la langue de la page d’accueil. Toute modification en session est immédiate. La déconnexion invalide le jeton et le redémarrage ferme toutes les sessions. Durée maximale de session de huit heures.

Catalogues UTF-8 admin.tsv et player.tsv, séparateur vertical, colonnes fr, en, ru, zh-CN, pt, it, de, es. Chinois simplifié et portugais européen retenus pour cette version. Les scripts techniques Windows restent en français. Tester les catalogues, les autorisations croisées, les déconnexions, le redémarrage et la reprise avant livraison.

La sauvegarde administrateur ne contient pas les profils joueur. Pour une sauvegarde complète, copier les deux répertoires de données après arrêt. Les comptes sont réservés aux essais sur un PC de confiance. La séparation applicative ne protège pas contre une personne disposant d’un accès aux fichiers Windows. Pas encore de SSO CCP, de récupération de mot de passe, de données commerciales ou de déploiement public.

## 0.2.1 · 22 décembre 2026
Le serveur administrateur traite les requêtes avant toute ouverture du navigateur. Un contrôle HTTP vérifie la page. La première demande authentifiée de l’état confirme la connexion. Sans confirmation après cinq secondes, essai direct de Chrome puis Edge si disponibles, avec cinq secondes entre les tentatives. Une ouverture lente peut provoquer plusieurs fenêtres. Le lien temporaire reste accessible dans le terminal. Le journal data/demarrage-admin.txt ne contient pas le lien. Les deux espaces restent indépendants.

## 0.2.2 · 22 décembre 2026
Diagnostic de démarrage avant ouverture du navigateur. Les nouveaux dossiers administrateur héritent des permissions du dossier parent sous Windows. Vérification du chemin, des écritures natives et d’une transaction SQLite temporaire. Si aucune base non vide n’est présente et que la première initialisation échoue, tentative dans admin-storage sous la racine du projet. Une base non vide reste prioritaire et ne peut pas être remplacée par une base vide. Arrêt sur ambiguïté, lien ou fichier inaccessible non identifiable. Le chemin actif est affiché. La base joueur et ses autorisations restent inchangées.

## 0.3.0 · EVE SSO et portefeuille de personnages

Remplace les comptes de test de la version 0.2. Les données de la table profiles sont préservées, sans connexion par mot de passe ni association automatique. Le service joueur écoute sur 127.0.0.1:47821. Administration et joueurs conservent leurs bases et processus séparés.

L’application publique utilise le [SSO CCP](https://developers.eveonline.com/docs/services/sso/) avec PKCE S256. Un état à usage unique et un identifiant aléatoire lié à l’onglet expirent après dix minutes. Le serveur valide la signature RS256 via les clés publiques CCP, les deux audiences, l’émetteur, l’expiration, les trois droits et le couple personnage/propriétaire. Les sessions expirent après huit heures ou au redémarrage. Un rattachement requiert une session active et une confirmation sous trois minutes. Le nom de compte est un libellé saisi par le joueur. Les personnages sont les seules identités EVE vérifiées. Un changement de propriétaire détecté à la connexion suspend les anciens renouvellements et sessions concernés. Une autorisation révoquée est détectée au renouvellement. Les groupes de deux profils distincts ne fusionnent pas.

Données SQLite dans players/profiles.db. Les tables pilots, accounts et characters enregistrent les profils, les groupes et les personnages. Le renouvellement est chiffré par DPAPI pour l’utilisateur Windows courant. Le jeton d’accès reste en mémoire. Les relevés et l’historique sont en clair sur ce PC de confiance. La base et le Client ID local sont exclus du paquet.

Le premier ajout déclenche une lecture ESI. Les commandes de mise à jour ciblent un personnage ou tout le profil. Le serveur renouvelle et vérifie chaque autorisation, lit les stocks, les ordres ouverts, le solde, le journal et les transactions disponibles. La clé de records combine rattachement, catégorie et identifiant ESI. Le solde est remplacé. Une transaction SQLite ajoute les changements dans history et retire les stocks et ordres absents du relevé complet. Une erreur de lecture préserve le relevé précédent. Chaque personnage a sa propre date de réussite. L’écran présente les nombres de lignes de stock, d’ordres et le solde. Les détails et l’historique restent en base. Les relevés dépendent des délais de cache ESI. Pas de synchronisation périodique ni de récupération des ordres clôturés avant le premier import.

Les tests utilisent une base temporaire, des jetons signés de test et un ESI simulé. Une validation réelle avec une application déclarée chez CCP et des personnages autorisés reste nécessaire. Usage privé local sous Windows, port fixe libre et profil Windows de confiance requis.

## 0.4.0 · Ordres et exécutions

La page principale après identification présente trois vues des données personnelles, accessibles uniquement pour les personnages du profil authentifié. La vue des ordres en cours utilise les ordres actifs, la quantité restante, le volume initial et la valeur restante. Les exécutions sont les transactions personnelles du portefeuille avec leur heure et leur prix effectifs. Les ordres clôturés utilisent orders/history et exigent un volume exécuté positif. Un ordre partiellement exécuté puis annulé est inclus à hauteur du volume exécuté. Ces vues ne doivent pas être additionnées. Il n’existe pas de correspondance fiable par identifiant entre ordre et transaction.

Les filtres portent sur la date d’émission pour les ordres et sur la date de chaque transaction pour les exécutions. Calendrier UTC avec lundi comme premier jour. Affichage par pages de 50 lignes avec tri et recherche. Le serveur lit le profil en session, sans accepter d’identifiant de profil envoyé par le client. Les ordres de corporation sont exclus. Les contreparties restent en base. Les prix et montants sont en ISK, hors frais et taxes.

Une première consultation des ordres clôturés importe les pages historiques manquantes sans réimporter les stocks. Les synchronisations complètes suivantes incluent ces ordres. La table closed_sync mémorise le premier import réussi même s’il est vide. CCP fournit au plus 90 jours pour cette route. La conservation locale étend progressivement la période. Les vues dépendent du dernier relevé disponible. Les données en cours et clôturées peuvent temporairement différer selon les caches ESI.

Le catalogue public SDE est téléchargé en tables complètes au premier démarrage et construit dans players/catalogue.db. Les noms des types et catégories utilisent la langue disponible dans le SDE, avec repli en anglais. Les stations PNJ sont reconstituées en anglais à partir du système, de l’orbite, du propriétaire et de l’activité. Les structures non résolues gardent leur numéro. Aucune requête externe liée aux objets ou stations du joueur. Les traductions des commandes sont fournies dans les huit langues.

## 0.4.1 · Retour SSO

Chaque demande dispose de sa propre valeur temporaire dans l’onglet. Pour la connexion initiale, un cookie HttpOnly SameSite Strict limité à /finish permet de terminer dans un autre onglet du même navigateur et du même profil pendant dix minutes. Le rattachement exige toujours la session d’origine et la confirmation. Le serveur consomme la demande seulement après vérification de son état, de la session et de la valeur aléatoire. Le traitement du code précède les lectures du profil. Les codes ne sont jamais rejoués. Seule la requête publique des clés de vérification peut être répétée en cas d’erreur temporaire. La vérification temporelle des jetons tolère cinq secondes de décalage. players/sso.log consigne heure et statut technique sans donnée d’identité ni contenu OAuth. Les tests simulent les retours du fournisseur. Un essai réel reste nécessaire après mise à jour.

## Prévisualisation Vercel · 22 décembre 2026
Racine web uniquement. scripts/vercel_preview.py assemble la vue des ordres et les huit langues. Jeu fictif identifié, import du format modele.csv en mémoire dans l’onglet, langue mémorisée dans le navigateur. Les profils, le SSO de bureau, les synchronisations et les bases Windows restent hors ligne. Aucun endpoint d’administration. La migration complète nécessite un retour CCP HTTPS enregistré, un stockage persistant partagé et la gestion des sessions et des secrets côté serveur.

## Version Web · EVE SSO
La racine web contient une fonction Node et l’interface joueur. Le service utilise le flux public PKCE, la validation JWT et un stockage Blob privé chiffré par profil. Session de huit heures, confirmation des rattachements, préférence de langue, premier import d’un nouveau personnage à la connexion, puis synchronisation à la demande. Les ordres et transactions sont conservés par personnage, avec solde et nombre de stocks. La vue Web résout les noms publics via ESI, sans le catalogue complet de catégories de la version Windows. Les données restent séparées de Windows. Le retour doit se faire dans le même onglet. La démonstration séparée est disponible sur /demo.html.
Synchronisation Web : limiter les écritures de jetons inchangés, charger par lots de 3 500 lignes et afficher les codes d’échec HTTP, ESI et stockage.
En cas d’erreur d’écriture du profil existant, relire la version enregistrée avant chaque nouvelle tentative. Compresser uniquement les lignes de marché avant chiffrement. Maintenir la lecture des anciens profils.
Les profils Cloud sont relus à leur emplacement historique puis copiés au premier enregistrement vers un chemin versionné. Création exclusive, copie chiffrée antérieure conservée, vérification des versions avant écriture et réconciliation des modifications indépendantes.
Ajout Web : réutilisation confirmée du compte homonyme. Pour une identité CCP déjà associée à un autre profil, autorisation distincte de lecture dans le profil courant, après confirmation. Aucune lecture des données du profil initial et aucun changement de sa destination de connexion. Le profil courant ne reçoit que les données accessibles via la nouvelle autorisation ESI.
Les lectures ESI temporaires en erreur 500, 502, 503 ou 504 font au maximum trois tentatives sous limite de temps. La synchronisation conserve les données des routes incomplètes, actualise les autres et ne modifie la date de réussite complète que si toutes les lectures ont réussi.

## Version Web 1.0 · Fiabilisation du 22 décembre 2026
Cette section remplace les paragraphes Web antérieurs lorsqu’ils diffèrent.

- Serveur séparé en modules. Toute modification est une fonction rejouée sur la dernière version enregistrée. L’identité CCP est réservée avant la création du profil.
- Session dans un cookie HttpOnly, Secure et SameSite Lax de huit heures. Scripts et styles intégrés refusés. Déconnexion de tous les appareils.
- Lecture ESI : dates d’expiration et ETag respectés par route, arrêt commun après 420 ou 429, trois tentatives sur les pannes temporaires. Une autorisation révoquée ne bloque pas les autres personnages.
- Données conservées : ordres avec état, durée et séquestre, transactions, frais de courtage et taxes, stocks regroupés par lieu. Tous les ordres sont conservés et affichés, même jamais exécutés. Un ordre qui quitte le marché sans réponse de CCP reste avec l’état « Clôturé » et ses dernières quantités, jusqu’à ce que CCP donne le résultat.
- Totaux de la sélection et portefeuille consolidé. Les frais ne sont pas rattachés à un objet, car CCP ne fournit pas ce lien.
- Retrait d’un personnage, export, restauration, suppression du compte et révocation chez CCP.
- Deux stockages : Blob chiffré par défaut, PostgreSQL dès que DATABASE_URL existe. Avec PostgreSQL, noms, identifiants CCP, jetons et sessions restent chiffrés. Ordres, prix et stocks sont en clair dans la base, rattachés à une empreinte. Copie à la première utilisation, contrôle du nombre de lignes et des quantités, source inchangée.
- Lecture avec plusieurs clés, écriture avec la plus récente. Administration réservée aux personnages déclarés, sans ordre, prix, solde ni jeton.
- Import automatique des comptes utilisés depuis moins de 60 jours, seulement si CRON_SECRET existe. Voir Lot 1.
- Barre latérale à gauche sur les deux pages, en haut sur téléphone. Joueur : Ordres en cours en premier, Comptes EVE toujours en dernier ; tout nouveau menu se place entre les deux. Administration : Comptes connectés, puis Système.
- Ajouter un compte EVE ouvre directement EVE SSO, sans saisie. Le compte prend le nom du personnage choisi chez CCP et peut ensuite être renommé.
- Comptes connectés : comptes et personnages de chaque joueur, nombre de connexions EVE SSO, dernière connexion, sessions ouvertes et nombre de lignes d’historique.
- Réinitialisation de l’historique d’un joueur par l’administrateur, après confirmation : exécutions, ordres clôturés et frais effacés. Personnages, ordres en cours, stocks et soldes conservés. La mise à jour suivante relit ce que CCP fournit encore. Date de la dernière réinitialisation conservée.

### Lot 1 du 23 décembre 2026
- Import automatique (PostgreSQL) : interrupteur et intervalle de 1 à 28 jours dans Administration, Système. Vercel appelle le site chaque jour entre 04:00 et 05:00 EVE Time ; le site s’arrête aussitôt si rien n’est prévu. Les jours se comptent en dates UTC. Les personnages en échec, incomplets ou non traités sont repris le lendemain. Seul le dernier compte rendu est conservé, chiffré, sans nom. Statut par compte et par personnage. Réglage illisible : aucun passage.
- Menus joueur : voir le lot 4. Tous les ordres a un état et un filtre d’état, une ligne par ordre. Une adresse par écran ; Précédent et Retour reviennent à l’écran quitté. Aucun écran de connexion pendant le chargement.
- Bandeau : achats et ventes issus des seules transactions, frais du journal, gain net = ventes − achats − frais. Identique sur les trois écrans d’ordres. Compte, personnage et période filtrent tout ; sens, catégorie, objet et recherche ne filtrent pas les frais, et le gain net n’est alors pas affiché.
- Frais comptés au débit : brokers_fee, transaction_tax, market_provider_tax, market_security_tax. Description CCP conservée, chiffrée dans PostgreSQL. Les 30 derniers jours sont relus une fois pour compléter les anciens relevés.
- Montants sans décimales avec séparateur de milliers, sauf prix unitaires sous 10 ISK. Montant exact au survol. Arrondi à l’affichage seulement.
- Noms d’objets et catégories en anglais dans toutes les langues. Heures en EVE Time (UTC), ou dans le fuseau choisi par le joueur (lot 18). Achats en bleu, ventes en vert, frais en orange. Toute la largeur de la fenêtre est utilisée.

### Lot 2 du 23 décembre 2026
- Client et corporation : lus chez CCP à l’import pour chaque transaction, sans nouveau droit EVE. La corporation est celle du moment de l’import et ne change plus. Liste par personnage, chiffrée dans PostgreSQL ; les lignes ne contiennent qu’un numéro. Jamais affichée dans l’administration, effacée avec le personnage, le compte ou l’historique, présente dans l’export et la sauvegarde. Un nom introuvable ne bloque pas l’import et est redemandé, cinq fois au plus.
- Lien avec les ordres : CCP ne le fournit pas. web/lib/clients.js le déduit de l’objet, du sens, du lieu, du prix, des dates et des quantités. Un seul ordre possible : client certain. Plusieurs ordres possibles, prix modifié entre deux imports (écart de 10 % au plus) ou ordre d’achat à portée étendue exécuté ailleurs : « estimé ». Sinon : « Non déterminé ». Les anciens prix d’un ordre vus par les imports sont conservés. Le lien est enregistré sur chaque ordre et recalculé à chaque import pour les objets concernés.
- Dernière colonne « Client » dans Ordres en cours et Tous les ordres : plus gros client, nombre d’autres clients et détail au clic. La recherche porte aussi sur le client et sa corporation.
- Catégories et types d’objet en sélection multiple, avec recherche et boutons tout sélectionner et tout désélectionner, qui agissent sur les objets affichés dans le panneau. Tout coché équivaut à aucun filtre.
- Bandeau de compteurs dans Ordres en cours et Tous les ordres, calculé sur les ordres filtrés de toutes les pages. Une exécution partielle est un ordre commencé et non terminé, quel que soit son état. Un hub est un lieu distinct.
- Messages : liste vide expliquée, compteur limité aux personnages choisis, frais absents signalés seulement pour un personnage qui a vendu.
- Couleurs communes dans web/app.css : --buy, --sell, --fee.

### Lot 3 du 23 décembre 2026
- Import : progression par personnage sous le bouton (en attente, en cours, terminé, déjà à jour, incomplet, échec, autorisation à renouveler, pause CCP). Le serveur répond une fois par personnage : aucun pourcentage inventé. Menus, filtres et listes restent utilisables, les actions qui modifient des données attendent la fin. Les nouvelles données s’affichent à la fin.
- Messages en haut de la page, fermables, jamais au-dessus d’un tableau. Une réussite disparaît après 8 secondes, une erreur reste.
- Ordres en cours et Tous les ordres : dernier import et comptes concernés, par exemple 2/3. Un compte compte si tous ses personnages ont été lus dans l’heure précédant le dernier import. Tous les ordres affiche aussi la date de l’ordre le plus ancien parmi les ordres filtrés.
- Ordres en cours : colonne Temps restant, date d’émission plus durée, jours entiers puis heures.
- Lien client et ordre : une transaction passée dans les 5 secondes suivant la pose ou le changement de prix, au même prix ou à un meilleur prix, est rattachée en premier. Une version de règle (linkVersion) provoque un seul recalcul de tous les ordres. Quantité identifiée affichée si elle est partielle, raison donnée sur « Non déterminé ».
- Stocks : écran propre. Total, un bloc par catégorie EVE, quatre filtres multiples (catégorie, groupe, méta-groupe, nom), tableau triable. Valeur = prix moyen CCP (ESI /markets/prices), estimation du jour. Un objet sans prix affiche un tiret et reste hors des totaux. Les copies de plans ont leur ligne et ne sont jamais valorisées. Colonne ema_stock.copies ajoutée sans toucher aux données existantes.
- Catalogue web : groupes et méta-groupes ajoutés, noms en anglais.

### Lot 4 du 23 décembre 2026
- Menu : groupe Ordres (Ordres en cours, Tous les ordres), groupe Stock (Liste, Carte), Comptes EVE, puis Administration pour l’administrateur. L’écran Exécutions est retiré. Les transactions restent importées, conservées et exportées : elles servent aux totaux, aux alertes de frais et aux clients des ordres.
- Haut des pages : titre, sélecteurs et boutons sur une ligne, blocs et filtres resserrés. À 1366 px de large, la première ligne des ordres commence à moins de 500 px (contrôlé par tests/ui.py).
- Listes : 10 lignes par page, 50 ou 100 au choix, un seul réglage pour toutes les listes. Totaux, compteurs et filtres portent toujours sur toutes les lignes.
- Colonnes Date et Nom. Icône à droite du nom : copie le nom anglais exact de l’objet.
- « Nouveau » : ordre de vente en cours lu pour la première fois après l’avant-dernier import demandé par le joueur. L’heure de première lecture est conservée avec l’ordre (`first`), les deux derniers imports manuels ayant lu les ordres avec le personnage (`looks`). Un import automatique n’efface aucune marque. Les ordres déjà connus avant ce lot et ceux du premier import ne sont pas marqués.
- Filtre Hub : cinq stations principales (Amarr 60008494, Jita 60003760, Dodixie 60011866, Hek 60005686, Rens 60004588), puis tous les autres lieux des données du joueur. La station seule est comptée, pas le système. Les frais restent globaux : le gain net affiche un tiret quand ce filtre est actif.
- Stock, liste : une couleur fixe par catégorie EVE, total limité au montant en ISK. Le choix des blocs affichés n’est pas un filtre : la liste et le total ne changent pas. Par défaut : total, Ship, Module, Charge, Drone, Asteroid.
- Préférences d’affichage (`prefs` : lignes par page, blocs) enregistrées dans le profil chiffré, exportées et restaurées avec les données.
- Stock, carte : `web/map.js` dessine la Nouvelle-Éden avec les positions 2D et les portails des données statiques de CCP (`web/catalogue/map.json`, créé par scripts/web_catalogue.py, chargé à l’ouverture de l’écran). Halo selon la valeur, détail du lieu au clic. Les lieux dont CCP ne donne pas la position sans autorisation supplémentaire (structures de joueurs) et ceux hors du réseau de portails sont listés à part. Aucune nouvelle autorisation EVE.

### Lot 5 du 23 décembre 2026
Ce lot remplace les points du lot 4 sur le premier écran et sur la colonne Date.
- Menu : Synthèse en premier et à l’ouverture (`#summary`, aussi pour l’ancienne adresse `#trades` et toute adresse inconnue), puis Ordres, Stock, Comptes EVE, Administration.
- Synthèse, à gauche : une ligne par transaction (date d’exécution, objet, quantité, lieu, personnage, client, total). Ventes par défaut ; ce choix de sens est propre à l’écran. Les quatre montants du haut ignorent le sens sur cet écran, sinon les achats et le gain net manqueraient. La période porte sur la date d’exécution.
- Synthèse, à droite : valeur du stock par catégorie au prix moyen de CCP, huit catégories puis les autres ensemble. Suit seulement le compte et le personnage. Un clic ouvre la liste du stock filtrée. Les deux parties passent l’une sous l’autre sous 1200 px.
- Listes d’ordres : colonnes Date de l’ordre et Dernière exécution. CCP ne donne aucune heure d’exécution sur un ordre : elle vient de la transaction liée la plus récente (`exec` : date et somme des transactions liées). Inconnue : « Non déterminée » avec la raison. Les ordres sans date restent en dernier dans le tri. La période porte sur la date de l’ordre.
- Tous les ordres : le montant est la somme des transactions quand toute la quantité exécutée est liée, sinon quantité × prix de l’ordre. L’info-bulle dit lequel des deux.
- `linkVersion` 3 : tous les ordres enregistrés sont reliés de nouveau une fois, au premier import qui suit la mise en ligne.
- Heure de lecture des ordres : CCP actualise les ordres en cours toutes les 20 minutes. Les écrans d’ordres affichent l’heure de lecture réelle et la prochaine actualisation ; le résultat d’un import signale les ordres pas encore actualisés.
- Comptes EVE : un tableau, une ligne par compte et une par personnage.
- Effacer les données d’un compte (action `erase`) : ordres, transactions, frais, stocks, soldes, compteurs, clients et repères de lecture de tous ses personnages, sur les deux stockages et dans l’ancienne copie Blob. Le compte, les noms et les autorisations restent. Un import déjà en cours ne réécrit rien (`erased`). L’import suivant relit ce que CCP donne encore : 90 jours d’ordres terminés, 30 jours de frais, environ 30 jours de transactions (cette dernière valeur vient de joueurs, CCP ne la publie pas).
- Treize langues sur le web. Islandais, néerlandais, coréen, japonais et polonais (ajouté le 27 décembre 2026) sont dans `web-more.tsv` ; la version Windows garde ses huit langues. Le profil les note dans `tongue` et garde `lang` à `en`, pour qu’une version antérieure du site reste utilisable. Formats islandais : ceux de l’allemand, absents des navigateurs. Heures toujours sur 24 heures.

### Lot 6 du 23 décembre 2026
Ce lot remplace, dans les lots précédents, la période par défaut de la Synthèse, le filtre Nom du stock, le portefeuille total de Comptes EVE et la confirmation des rattachements.
- Page d’accueil : anglais par défaut, jamais la langue du navigateur. Le choix est gardé dans le navigateur (`localStorage.emaLang`) ; une fois connecté, la langue du profil l’emporte. Présentation à gauche, connexion à droite. Sur téléphone, la connexion passe avant les trois points. Bas de page : service gratuit et mention de CCP. La licence développeur de CCP interdit de faire payer l’accès.
- Ajout d’un personnage : plus de fenêtre, un message nomme le personnage et son compte. Le jeton court et la session qui a demandé l’ajout restent contrôlés par le serveur. La fenêtre reste pour un personnage qui a déjà son propre profil.
- Import par personnage (action `auto-character`) : `off: true` dans le profil, absent = actif. L’import automatique et le bouton « Import des données » ignorent un personnage désactivé ; son propre bouton « Importer » fonctionne. Ses données restent affichées et comptées. Il n’entre plus dans « x/y comptes » ni dans les alertes. Administration : « Import désactivé par le joueur », ce n’est pas un échec. L’effacement garde ce choix ; retirer puis ajouter le personnage le réactive.
- Import sans nouveauté : « Déjà importé à … · nouveaux ordres possibles à … ». Une seule phrase si tous les personnages sont dans ce cas.
- Synthèse : période « Aujourd’hui » par défaut, propre à cet écran comme le sens. Corporation sous le client. Portefeuille total au-dessus du stock : somme des soldes connus des personnages choisis, sans l’ISK bloqué dans les ordres d’achat. Un jour sans vente propose une période plus large.
- Stock, liste : recherche libre sur le nom anglais. Tous les mots saisis doivent s’y trouver, dans n’importe quel ordre, même incomplets.
- Frais et taxes : 10 lignes à chaque ouverture de la page, 50 ou 100 au choix, sans lien avec les autres listes. Pages et choix toujours visibles.
- Analyse (`web/charts.js`, SVG sans bibliothèque) : nombre d’exécutions, gain net et gain net cumulé, par jour, semaine (lundi), mois ou année en EVE Time, répartis par type d’ordre, localisation, catégorie ou méta-groupe. Mêmes données que les autres écrans, aucun appel au serveur. Une couleur ne change jamais avec un filtre. Sept catégories au plus ont leur couleur, le reste est regroupé.
- Analyse, frais : CCP ne relie pas une taxe à sa vente de façon fiable. Les frais forment donc leur propre série dans toutes les répartitions. Avec un filtre de sens, catégorie, méta-groupe ou lieu, ils sont retirés et les titres disent « hors frais ». Une zone « sans frais » couvre les dates d’avant le premier frais connu.
- Analyse, largeur : toute la page, 4 px au moins par pas puis défilement commun aux trois graphiques, 220 px au plus par barre.
- Sauvegarde PostgreSQL : les repères de page acceptent toutes les clés de profil. Avant ce lot, elle échouait au-delà de 50 profils.

### Lot 7 du 23 décembre 2026
Ce lot remplace, dans le lot 6, le pas de temps par défaut d’Analyse et les compteurs de la Synthèse.
- Synthèse : boutons « Aujourd’hui » et « Tout l’historique » à côté du titre. Les compteurs Achats et Ventes ignorent le sens, comme les montants. « Personnages 1 / 12 » : personnages avec une exécution dans la liste, sur ceux choisis. Le personnage connecté ne filtre rien.
- « Réinitialiser les filtres » est grisé quand l’écran est déjà sur ses choix de départ.
- Analyse : pas « Jour » par défaut, période « Tout l’historique ».
- Stock : blocs de 222 px au moins, montant et ISK sur une seule ligne jusqu’à 9 999 999 999 999.
- Carte : sauts depuis Amarr et Jita dans le détail d’un lieu. Calcul dans la page avec les portails et la sécurité de `map.json`, selon la règle `Safer` de CCP (pénalité 50) : 0,9 pour entrer dans un système de sécurité 0,5 ou plus, e^7,5 au-dessous, le double à 0 ou moins. Contrôlé le 23 décembre 2026 sur 59 trajets de l’API publique de CCP. Les systèmes sous 0,5 traversés sont comptés à part.
- Structures de joueurs : « Structure de joueur …9314 » au lieu du numéro, complet dans l’info-bulle. Aucune nouvelle autorisation, choix de Patrick. La région vient des ordres du personnage ; le système vient des ordres publics de CCP pour cette région et ce type d’objet (`locate`, `areas` dans le profil), sans envoyer de donnée du joueur. Une recherche sans résultat est refaite le lendemain. Une structure sans ordre du joueur reste inconnue.
- `format` des ordres augmenté : chaque personnage relit une fois ses ordres au premier import.
- Bas de page : contact de l’administrateur par son personnage EVE, Dart Ofrez, nom public à la demande de Patrick.

### Lot 8 du 23 décembre 2026
- Administration, Fréquentation (`web/usage.js`, `#usage`, action `admin-usage`, PostgreSQL seulement) : joueurs inscrits, actifs sur 30 jours, connectés par jour, comptes EVE et personnages, sur 92 jours. Réservé aux administrateurs.
- Table `ema_usage` : une ligne par jour EVE, chiffres seulement, aucune référence à un joueur, 400 jours au plus. Mesure à l’appel quotidien de Vercel, même quand l’import automatique est désactivé, et à chaque ouverture de l’écran.
- Connecté : première connexion du joueur dans le jour EVE, comptée dans la même transaction que la connexion. Actif : dernière connexion depuis moins de 30 jours.
- Le passé d’avant ce lot n’existe pas et n’est pas reconstitué. Un jour sans mesure coupe la courbe, il ne vaut pas zéro. La table ne figure pas dans la sauvegarde.
- Comptes connectés : un tableau, une ligne par joueur. « Détail » ouvre les personnages, leur dernier import et la réinitialisation de l’historique. Un problème d’autorisation ou d’import reste visible sur la ligne fermée.
- Confidentialité : le texte mentionne ce comptage quotidien sans nom.

### Lot 9 du 23 décembre 2026
Ce lot remplace, dans le lot 8, le rythme de mesure de la fréquentation.
- Stock, blocs : un clic filtre par catégorie. Premier clic : cette catégorie seule. Clics suivants : ajout ou retrait. Dernière retirée ou toutes choisies : retour à tout. « Total des assets » resélectionne tout et suit les catégories choisies. Même état que le filtre « Catégorie » (`picked.assetCategory`), non enregistré.
- Un bloc non choisi est estompé et garde son montant, calculé avec tous les filtres sauf la catégorie. Une catégorie sans aucun stock n’est pas cliquable. « Blocs affichés » choisit toujours les blocs visibles, sans filtrer.
- Carte : filtres « Catégorie » (plusieurs) et « Nom de l’objet » (un seul, avec recherche), propres à cet écran. Changer de catégorie retire un objet qui n’en fait pas partie.
- Carte, un objet choisi : seuls ses lieux restent, y compris ceux non situés. La quantité passe avant la valeur dans la liste, le tri et la taille des lumières, pour qu’un objet sans prix reste visible. La vue se cadre sur les lieux trouvés.
- Fréquentation : mesure toutes les heures par Vercel Schedules (`schedules` dans `vercel.json`, bêta, gratuit jusqu’à 5 000 passages par mois), route `/api/usage`, protégée par `CRON_SECRET`, sans aucun import. Départ entre la minute 40 et la minute 55, pour que la dernière mesure soit proche de minuit. Toujours un point par jour. Heure de la dernière mesure dans `ema_usage.measured`.
- La tâche quotidienne et l’import automatique restent sur Vercel Cron Jobs : ils ne dépendent pas de la bêta. Si elle s’arrête, la mesure a encore lieu une fois par jour et à l’ouverture de l’écran.

### Lot 10 du 23 décembre 2026
Ce lot remplace, dans le lot 6, la case « Gain net » de l’Analyse quand les frais ne sont pas répartissables.
- Analyse, filtre de sens, catégorie, méta-groupe ou lieu : frais à 0, gain net = ventes − achats, message au-dessus des graphiques. Avec un sens choisi, le message dit que seules les ventes, ou seuls les achats, sont comptés. Les autres écrans gardent « — », choix de Patrick.
- Analyse, graphique du gain net : les points sont reliés par des segments droits, sans lissage. Une période sans activité vaut 0. Le segment vers la période en cours est en pointillés.
- État « Clôturé » (`unknown`) : retiré du filtre, gardé dans les données. Ordre sorti du marché dont CCP n’a pas donné le résultat. Visible avec « Tous les états », compté dans les totaux, explication au survol.
- Synthèse, « Valeur totale » à droite du portefeuille : soldes + stock au prix moyen de CCP, calculés par EMA car l’API ne donne aucun total. Suit le compte et le personnage. Sans les objets en vente ni l’ISK bloqué dans les achats, choix de Patrick. Pas de montant si les prix ou tous les soldes manquent.
- La route `/api/usage` écrit une ligne à chaque mesure, pour contrôler le passage horaire.

### Lot 11 du 23 décembre 2026
- Carte : « Catégorie » et « Nom de l’objet » à droite du choix des comptes, sans libellé visible. Titre « Carte ». Écran étroit : ligne suivante.
- Menu « Finances (Beta) » (« (Beta) » : en construction, même mot dans toutes les langues ; à retirer quand Patrick le demande) : Bilan et Trésorerie (`web/finance.js`). Les deux suivent le compte et le personnage. Aucune nouvelle autorisation EVE.
- Mouvements d’ISK : le journal, déjà lu, est gardé hors taxes de marché et hors exécutions, qui ont leurs propres tables. Table `ema_moves` : date, nature, montant. Ni texte, ni nom, ni identifiant d’un autre joueur. Entre deux personnages du profil, la nature est `own_transfer`.
- Valeurs : à chaque import réussi, `ema_days` garde pour le jour EVE la dernière valeur du portefeuille, de l’ISK bloqué, des objets en vente et du stock, au prix moyen de CCP. S’y ajoutent les soldes du journal en début et en fin de jour. Valeurs chiffrées. Sans prix CCP ou si une lecture échoue, rien n’est écrit. Un personnage non importé garde sa dernière valeur.
- `known`, dans le profil : périodes du journal lues sans trou. Le jour le plus ancien, peut-être coupé, n’est pas compté.
- Bilan, par mois : actif = stock + objets en vente + ISK bloqué + portefeuille. Passif = capital de départ (première mesure de chaque personnage) + résultats + apports et retraits. Résultat = ventes − achats + variation du stock − frais + autres revenus − autres dépenses. Les flux sont comptés entre les heures exactes des deux mesures.
- « Écart non expliqué » : affiché dès 1 ISK, pour que les totaux restent exacts. Causes : lectures à des heures différentes, mouvements absents.
- PLEX : hors commerce, dans « Apports et retraits », car CCP ne montre pas le coffre PLEX.
- Trésorerie, par jour, semaine, mois ou année, 12 colonnes au plus. Solde de fin = solde de départ + encaissé − dépensé + autres mouvements. Avant la première lecture complète du journal, la période est « incomplet », sans solde de départ ni écart.
- ISK bloqué : entrées `market_escrow`, plus les achats absents du journal parce que payés par l’ISK déjà bloqué. À vérifier sur un compte réel.
- Un frais remboursé compte dans « Autres revenus » : la ligne des frais reste égale à celle des autres écrans.
- Effacement d’un compte, retrait, suppression et remise à zéro par l’administrateur : mouvements et valeurs partent aussi. Export : `movements` et `values`. La restauration ne les reprend pas.
- Retour à une version antérieure : possible, elle ignore les deux tables. Un personnage retiré sous cette version y laisserait ses lignes jusqu’à la prochaine modification du profil.

### Lot 12 du 24 décembre 2026
- Trois écrans : « Centres de profit » et « Prévision » (`web/profit.js`, menu Finances), « À propos » après Comptes EVE, aussi au pied de page avant la connexion. Aucune nouvelle autorisation EVE, aucune nouvelle table.
- Centres de profit, par mois, par lieu, compte ou personnage. Par lieu : 5 hubs (Jita, Amarr, Dodixie, Rens, Hek), le reste dans « Autres lieux » ; « Toutes les stations » pour le détail. Hubs au choix du joueur, gardés dans le profil (`prefs.hubs`, 100 au plus), pour cet écran seulement. Le total est le même dans toutes les vues.
- Résultat = ventes au coût connu − coût d’achat − frais. Coût : prix d’achat moyen mobile par objet, sur tout le profil et par ordre de date. Une vente compte là où l’objet est vendu. Coût inconnu (fabriqué, butin, acheté avant le premier import) : montré, jamais deviné, hors du résultat avec sa part de frais. PLEX hors calcul.
- Le résultat diffère de celui du Bilan, qui compte aussi la variation de valeur du stock.
- Frais par lieu : CCP ne donne pas de lien. Taxe rattachée à la vente, commission à l’ordre du même personnage au même moment, à 2 secondes près. Le reste : « Frais non rattachés », jamais réparti. Taux de rattachement à vérifier sur un compte réel.
- ISK immobilisé = stock + objets en vente + ISK bloqué, hors portefeuille : moyenne des valeurs du mois. Bouton « i » : explication. Valeurs par lieu dans `ema_days` (`m.l`, 60 lieux au plus, puis lieu 0), depuis cette version.
- Prévision à 7, 30 ou 90 jours : rythme des ventes des 30 derniers jours par objet et lieu × prix affiché − taxe de vente récente, sans dépasser la quantité ni l’expiration. Ordres du même objet au même lieu : un seul rythme, le moins cher d’abord.
- Prudent et favorable : semaines les plus lentes et les meilleures. Moins de 4 semaines d’historique : ± 50 %. Fiabilité : bonne (10 ventes sur 3 semaines), moyenne (3 ventes), faible, inconnue (ordre montré, non compté).
- Non prévus : futurs achats, nouveaux ordres, autres dépenses. L’ISK des ordres d’achat a déjà quitté le portefeuille.
- « Prévu et réalisé » : au premier import de la semaine (lundi), les ordres de vente sont gardés dans `ema_days` (`f`, 300 au plus) ; comparaison après 7 et 30 jours, dès que tous les personnages choisis ont été relus.
- À propos : texte dans `web/index.html`, bouton vers le texte de confidentialité, inchangé. Contact : celui du pied de page.
- Retour à une version antérieure : possible, elle ignore les nouveaux champs.

### Lot 13 du 24 décembre 2026
- Aucun changement du serveur, des données ni des autorisations EVE. Retour à une version antérieure possible.
- Prévision : graphique et « ISK attendu » sur la même ligne, l’un sous l’autre sous 1150 px. Liste « Ordre par ordre » par pages de 10, 50 ou 100 (réglage commun `prefs.rows`), tri sur chaque colonne, valeurs inconnues toujours en dernier.
- Centres de profit : colonne « Dont ordres en cours » = objets en vente + ISK des ordres d’achat, sans le stock, moyenne du mois comme le total. Barre bleue en deux teintes. « Rendement » reste calculé sur tout l’ISK immobilisé.
- Trésorerie : glisser sur le graphique pour zoomer sur des colonnes entières (`web/finance.js`). Détail par jour jusqu’à 31 jours, par semaine jusqu’à 190, sinon par mois. Cartes, graphique et tableau suivent la période. « Vue globale », un autre pas ou un autre écran effacent le zoom ; Échap annule le geste.
- Vue simplifiée (`web/mobile.js`) : automatique sur un écran tactile dont le petit côté fait 600 px au plus, jamais sur un ordinateur, même dans une fenêtre étroite. Barre Synthèse, Ordres, Stock, Plus. Mêmes données et mêmes calculs que la vue complète. Les écrans détaillés s’ouvrent dans le même cadre. « Passer à la vue complète » est gardé sur l’appareil (`localStorage.emaView`).
- « Importer » sur le téléphone lance le même import que « Import des données » : la page doit rester ouverte.
- À propos : partie « Sur smartphone », et lien vers le code sur GitHub. Licence MIT, choix de Patrick (`LICENSE`).

### Lot 14 du 24 décembre 2026
- Aucun changement du serveur, des données ni des autorisations EVE.
- Trésorerie : deux graphiques sur les mêmes dates, encaissé et dépensé en haut, solde en bas, chacun avec son échelle. L’échelle du solde est resserrée sur ses valeurs et le dit quand elle ne part pas de zéro. Zoom et infobulle communs. Remplacé au lot 15 par un seul graphique.
- « ISK bloqué dans les achats » dans une période incomplète : seuls les jours dont le journal a été lu comptent, sinon un achat payé avec de l’ISK bloqué était compté deux fois. « — » quand aucun jour n’a été lu.
- Stock, avec un nom saisi : total de la quantité et de la valeur de toutes les lignes trouvées, toutes pages comprises, en bas du tableau ; au-dessus de la liste dans la vue smartphone. Les lignes sans prix sont signalées.
- L’écran « Tous les ordres » se nomme « Historique », dans le menu, le titre et la vue smartphone, en 12 langues (demande de Patrick). De même, « Liste » du groupe Stock devient « Mes stocks ».
- Vue smartphone : toute évolution doit prévoir aussi son effet sur cette vue (demande de Patrick).

### Lot 15 du 24 décembre 2026
- Aucune nouvelle table ni autorisation EVE.
- Trésorerie : un seul graphique, avec un axe des dates et deux axes verticaux (choix de Patrick, ne pas revenir à deux graphiques). À gauche, encaissé et dépensé en barres ; à droite, solde de fin en ligne blanche, avec son échelle resserrée et ses montants en blanc. Les deux échelles partagent les mêmes lignes horizontales ; le zéro marqué est celui des barres. Hauteur d’environ 260 px.
- Ordres en cours : tri par défaut sur la dernière exécution, la plus récente en premier ; les ordres sans exécution connue à la fin, le plus récent en premier. Historique garde le tri par date de l’ordre. Chaque écran garde son propre tri. Même ordre dans la vue smartphone, avec la date de la dernière exécution sur la ligne.
- Administration, Comptes connectés : colonne Corporation (deux noms au plus, la plus fréquente en premier, puis « + n » ; celle de chaque personnage dans Détail). Donnée publique lue chez CCP à l’ouverture de l’écran (action `admin-corporations`, administrateurs seulement), jamais enregistrée ; « — » si CCP ne répond pas, sans bloquer la liste.
- Comptes connectés : tri sur chaque colonne, dernière connexion en premier à l’ouverture, valeurs inconnues toujours en dernier ; liste « Trier par » sur téléphone.
- Texte de confidentialité : l’administrateur voit aussi la corporation des personnages.

### Lot 16 du 24 décembre 2026
- Aucune nouvelle autorisation EVE. Une colonne ajoutée : `ema_usage.signins`.
- Palmarès (`web/ranking.js`, `#ranking`), dernier écran du groupe Ordres : ventes du joueur seulement, sur ses transactions. À gauche, ses clients, par nom ou par corporation ; à droite, ses objets vendus en ISK, par objet, catégorie ou vendeur (son personnage qui a vendu). Filtres de la Synthèse, sans le sens ; tout l’historique par défaut. Bandeau et compteurs retirés au lot 20.
- Une ligne choisie filtre l’autre bloc ; un second clic, la croix ou « Réinitialiser les filtres » annule. Les pourcentages d’un bloc filtré portent sur ses seules ventes.
- Un client est reconnu par son numéro CCP, jamais par son nom. Sa corporation est celle de l’import de chaque vente : un client qui en a changé compte une fois par nom, et dans chacune par corporation. Ligne « Client inconnu » hors classement, toujours visible, comprise dans le total.
- Vue smartphone : écran ouvert depuis Plus, un bloc à la fois, détail au toucher, sur tout l’historique.
- Fréquentation : « Joueurs uniques » (inchangé) et « Connexions totales » par jour, sur un même graphique. Une connexion est un passage par la page de CCP ; une session encore ouverte n’en ajoute pas. Le total commence à la mise en ligne : les jours précédents restent sans mesure, et le premier jour est un minimum.

### Lot 17 du 24 décembre 2026
- Affichage seulement : aucune donnée, aucun calcul ni aucune autorisation EVE ne change.
- Palmarès : les barres vertes sont remplacées. Les trois premiers de chaque bloc sont en cartes (podium), sur la première page seulement ; les suivants dans un tableau (nom, détail, nombre, ISK, part), sur deux lignes quand le bloc est étroit. Une carte se choisit comme une ligne. « Client inconnu » n’est jamais sur le podium. Sur smartphone, même podium puis la liste ; une recherche affiche la liste seule.
- Fréquentation : le graphique unique du lot 16 est remplacé par deux graphiques en barres, « Joueurs uniques connectés par jour » et « Nombre total de connexions par jour », à la même échelle pour se comparer.
- « Achats » et « Ventes » désignent des exécutions : les traductions anglaise, allemande et chinoise, qui parlaient d’ordres, sont corrigées dans `web.tsv`.

### Lot 18 du 25 décembre 2026
- Fuseau horaire : liste à côté de la langue (dans « Plus » sur smartphone), EVE Time par défaut, puis le fuseau de l’appareil, puis les autres. Enregistré dans le profil (`prefs.zone`, nom IANA vérifié par le serveur). Dates, heures, périodes et regroupements de Synthèse, Ordres, Historique, Analyse et Palmarès le suivent, heure d’été comprise : un jour peut durer 23 ou 25 heures (`web/zone.js`, seul endroit où un calendrier se calcule).
- Finances et Administration restent en EVE Time : leurs valeurs sont enregistrées par jour EVE. Les écrans Finances l’affichent quand un autre fuseau est choisi. Une vente proche de minuit peut donc compter dans deux mois différents entre Analyse et Trésorerie.
- Nouveautés : écran du menu sous « À propos » (et dans « Plus »), toutes les évolutions depuis le lot 15, la plus récente en premier. Une fenêtre automatique montre celles que le joueur n’a pas lues, huit phrases au plus, sur la vue ordinateur seulement. Elle ne s’ouvre ni pour un nouveau joueur, ni par-dessus une autre fenêtre, un import ou une erreur. La fermer ou ouvrir l’écran enregistre la dernière évolution lue (`news` dans le profil).
- **À chaque lot** : ajouter ses phrases en tête de `web/news.js`, simples et sans technique ni Administration, leurs traductions, et porter `release` de `web/lib/config.js` au même numéro. Un test le vérifie.
- Import : se connecter ne lance plus d’import, sauf le premier d’un personnage jamais importé. L’import planifié ne change pas.
- Prévision : dix ventes ou plus de l’objet en 30 jours au même endroit, seules les ventes du joueur comptent, comme avant. En dessous : (quantité vendue + rythme du marché × 10) ÷ (jours connus + 10). Pour un objet jamais vendu, les jours connus sont ceux d’attente de l’ordre, 30 au plus.
- Rythme du marché : volume moyen par jour de la région sur 30 jours (le meilleur jour ramené au deuxième), × 50 % (part supposée des ordres de vente), ÷ (1 + ordres de vente au même prix ou moins chers au même endroit). Marché unique pour le PLEX. Réglages dans `liquid` (`web/lib/esi.js`) et `enough`, `credit` (`web/profit.js`). Méthode provisoire, à affiner avec « Prévu et réalisé ».
- Données publiques de CCP : seuls la région et le type d’objet sont envoyés. 60 historiques par minute au plus, réponses gardées en mémoire. Sans réponse, la prévision reste celle d’avant. Le relevé hebdomadaire garde le rythme du marché, pour que la comparaison ne change pas ensuite.
- Aucune nouvelle table ni autorisation EVE. Au premier import, les ordres en cours sont relus une fois pour connaître leur région.

### Lot 19 du 26 décembre 2026
- Prévision : deux méthodes séparées, jamais mélangées, choisies par un interrupteur enregistré dans le profil (`prefs.market`). Le mélange du lot 18 est supprimé. Cartes, graphique, tableaux et « Prévu et réalisé » suivent la méthode choisie.
- Méthode « vos ventes », par défaut : rythme des ventes du joueur sur 30 jours, par objet et par lieu. Un objet jamais vendu pendant cette période est affiché, mais pas compté.
- Méthode « le marché » : rythme du marché du lot 18 pour tous les ordres, sans les ventes du joueur. Prudent et favorable valent 40 % et 180 % de ce rythme, la fiabilité est toujours faible. À la demande de l’administrateur, le prix du joueur n’est pas comparé aux ventes récentes : l’écran dit que le résultat peut être trop haut.
- Volumes lus seulement quand l’interrupteur est allumé, 60 objets par minute, les plus gros d’abord, avec l’avancement à l’écran. Sans réponse après trois essais, l’objet n’est pas compté pendant dix minutes.
- Relevé hebdomadaire : rythme du marché des 40 plus gros objets, quelles que soient les ventes (`m:2`). « Prévu et réalisé » du marché n’utilise que ces relevés. Les relevés antérieurs servent toujours à l’autre méthode.
- Graphiques : l’échelle prend assez de décimales pour que deux graduations ne se ressemblent pas.
- Fonctions utilisées (Administration, `#functions`, action `admin-functions`, PostgreSQL seulement) : une ligne par écran et par action, même jamais utilisés, sur 7, 30 ou 90 jours. Tendance : comparaison avec la période d’avant, quand elle est mesurée en entier.
- La page (`web/uses.js`) envoie au plus une fois par minute des noms de la liste et des nombres, jamais ce que le joueur tape ou choisit. Table `ema_functions` : un total par jour, fonction et vue (ordinateur ou smartphone), sans référence à un joueur, 400 jours au plus, hors sauvegarde.
- Joueurs différents : le profil chiffré garde le jour de la dernière utilisation de chaque fonction (`used`), jamais montré. Les profils qui contiennent un personnage administrateur sont comptés dans une colonne à part.
- **Nouvel écran ou nouvelle action** : l’ajouter dans `web/functions.js`, `web/uses.js` et `functions` de `web/lib/config.js`. Un test vérifie que les trois listes sont identiques.
- Confidentialité : le texte décrit ce comptage.

### Lot 20 du 26 décembre 2026
- Affichage seulement : aucune donnée, aucun calcul ni aucune autorisation EVE ne change.
- Barre du haut : langue puis fuseau horaire, regroupés à droite. Sans connexion, la langue seule.
- Nouveautés : sous chaque date, deux groupes, « Fonctions » (`list` dans `web/news.js`) et « Interface et ergonomie » (`look`). Un groupe vide n’est pas affiché. **À chaque lot**, placer chaque phrase dans le bon groupe.
- Synthèse : la période est automatique tant que le joueur n’en choisit pas une. « Aujourd’hui » s’il y a au moins une vente du jour pour les comptes et personnages choisis, sinon « Tout l’historique », avec une phrase qui le dit. Un achat ne compte pas. Un choix du joueur reste jusqu’au rechargement ou à « Réinitialiser les filtres ». Même règle pour « Dernières exécutions » sur smartphone, où le gain net reste celui du jour.
- Trésorerie : « Par semaine » par défaut, donc les 12 dernières semaines. Le choix n’est pas enregistré.
- Palmarès : plus de bandeau de montants ni de compteurs, les filtres restent. La vue simplifiée garde sa ligne « Total des ventes ».

### Lot 21 du 26 décembre 2026
- Prévision : trois méthodes au choix, jamais mélangées, « Vos ventes », « Le marché » et « Combinée ». Choix gardé dans `prefs.forecast` (`own`, `market`, `combined`) ; l’ancien `prefs.market` est encore lu et écrit.
- Méthode combinée (`web/odds.js`, calcul pur, sans page ni texte) : chance de vente par jour = ventes / jours en vente, donc les ordres invendus, expirés et annulés comptent. Les jours ne sont comptés que dans la période observée par EMA (14 jours au moins, 90 au plus). Chaque objet est rapproché de sa catégorie quand il a peu de données. Une vente partielle compte pour sa part de l’ordre. Un ordre ne vend plus rien après sa fin.
- Fourchette : 300 à 2 000 tirages (Monte-Carlo) dans la page, toujours avec la même graine, donc mêmes données, mêmes chiffres. Prudent = 9 chances sur 10 de faire au moins autant, probable = milieu, favorable = 1 chance sur 10 de faire mieux. Elle s’élargit si les semaines passées en sont sorties (4 comparaisons au moins). Aucune règle de prix, refusée par Patrick.
- Serveur : `gone` sur un ordre terminé = moment où EMA l’a vu disparaître (dans les données existantes, sans nouvelle table).
- « Conseil » : méthode la plus proche des ventes réelles dès trois semaines comparées ; avant, un premier avis d’après la part des ordres qui se vendent régulièrement. Trois constats au plus. Rien ne change sans clic.
- Feedback (`web/feedback.js`, `web/lib/feedback.js`), avec PostgreSQL seulement : tables `ema_pens` (pseudonymes), `ema_topics`, `ema_posts`, liées au profil et effacées avec lui. Textes chiffrés, dans la sauvegarde (`feedback/…`, à remettre en base à la main) et le changement de clé.
- Règles du Feedback : lecture par tout joueur connecté ; réponse par l’auteur du message et l’administrateur ; suppression définitive, avec confirmation, par l’auteur ou l’administrateur. Ni validation préalable, ni masquage, ni blocage, ni signalement (choix de Patrick). Texte simple uniquement. 5 messages par 24 heures et par joueur. Le serveur ne donne jamais à la page le nom d’un personnage ni un numéro d’auteur ; le badge « Administrateur » vient du personnage connecté.
- Pseudonyme unique, de 3 à 20 caractères, comparé sans majuscules, accents ni signes ; les noms du site, de l’administrateur et de CCP sont refusés.

### Lot 22 du 27 décembre 2026
- Correction : le champ du pseudonyme, masqué, restait obligatoire ; le navigateur bloquait donc le formulaire sans rien dire pour un administrateur et dès le deuxième message d’un joueur.
- Feedback : un seul message d’état (`#feedbackSaid`), placé à l’endroit de l’action et amené à l’écran. Il reste jusqu’à l’action suivante. En cas d’échec, le texte saisi est gardé. Si l’envoi réussit mais que la liste ne peut pas être relue, le succès est quand même confirmé.
- Menu de gauche masquable (`web/menu.js`, commun aux joueurs et à l’Administration) : masqué en entier, choix gardé dans le navigateur (`emaMenu`), pas dans le profil. La pastille du Feedback passe sur le bouton. La vue simplifiée du smartphone ne change pas.

### Lot 23 du 27 décembre 2026
- Fonctions utilisées (Administration) : tri sur chaque colonne, dans les deux sens, par nombre d’utilisations décroissant à l’ouverture ; une tendance inconnue reste en dernier. Sur smartphone, une liste « Trier par ». Les administrateurs ne sont plus comptés ni affichés : rien n’est écrit pour eux, et les anciennes lignes à part (`own`) sont ignorées jusqu’à leur disparition au bout de 400 jours.
- Nouvel écran « Valorisation (Beta) » dans Stock (`#valuation`, `web/worth.js`) : valeur du stock et des objets en vente, jour par jour, au prix de Jita ou du marché local. **Aucun conseil, aucune alerte, aucun seuil** (choix de Patrick). L’écran et les Nouveautés disent que les méthodes peuvent encore changer.
- Règles de calcul (`web/valuation.js`, partagé par le serveur et la démonstration). Prix retenu : l’ordre de vente le moins cher, dans la station de l’objet et à Jita 4-4. Sans vendeur sur place ou sans marché public connu : prix de Jita. Un prix plus de 3 fois au-dessus ou au-dessous de la moyenne de CCP n’est pas retenu. Prix non lu : dernier prix de moins de 7 jours, sinon moyenne de CCP, marqué d’une étoile.
- Valeur du jour = valeur du jour précédent + effet des prix (quantité de la veille × variation du prix) + effet des quantités (variation de quantité × prix du jour) + personnages mesurés pour la première fois. La somme est exacte. Copies de plans, contrats et objets sans prix chez CCP ne comptent pas. Gain latent : après frais et taxes, seulement pour la part dont le coût est connu.
- Écart avec Jita : par objet et par station, seulement avec un prix lu aux deux endroits, avant transport, frais et taxes. Fiabilité : 6 ordres de vente ou plus, bonne ; 3 à 5, moyenne ; 1 ou 2, faible et hors du total.
- Relevé : à chaque import, quantités des 300 plus grosses lignes par personnage ; un second import le même jour garde les prix déjà lus. Les prix sont lus après tous les imports (passage quotidien, 25 secondes au plus) ou par la page après un import (action `worth-read`), les plus grosses valeurs d’abord, 12 lectures à la fois. CCP ne reçoit qu’un type d’objet et une région. L’historique commence au premier import après la mise en ligne.
- Historique des prix d’un objet (action `price-history`) : moyenne quotidienne de CCP, par région, comme dans le jeu, avec un ou deux jours de retard. Lu à la demande, non enregistré.
- Données : table `ema_worth` (PostgreSQL) ou `packedWorth` (Blob), chiffrée et compressée, comprise dans la sauvegarde, le changement de clé, l’effacement, la réinitialisation et la suppression du compte. Environ 2 Ko par jour et par personnage pour 50 objets, 13 Ko pour 300. Le meilleur prix d’achat est gardé mais pas affiché.
- `web/lib/places.js` (région de chaque station) est produit par `scripts/web_catalogue.py`.

### Lot 24 du 27 décembre 2026
- Nouvel écran « Analyse du stock (Beta) » dans Stock (`#review`, `web/review.js`), par personnage, au prix moyen de CCP comme Mes stocks : valeur, part en vente, durée d’écoulement, objets sans vente depuis 30 jours, puis catégories, lieux et principaux objets du personnage choisi. Stock et objets en vente, sans les copies de plans. Aucun conseil. Aucun changement du serveur.
- Durée d’écoulement : quantité détenue ÷ ventes des 30 derniers jours, par objet, pour tout le profil. Les ventes d’un objet sont partagées entre les personnages qui le possèdent, selon leur quantité : ce qu’un personnage achète et qu’un autre vend compte comme vendu. Pour un ensemble : valeur totale ÷ valeur vendue par jour, objets sans vente compris.
- Valorisation : troisième choix, « Prix d’Amarr » (station 60008494). Sans vendeur à Amarr ou avec un prix anormal, le prix de Jita est pris et marqué. Ces prix commencent au premier import après la mise en ligne : les jours précédents n’en ont pas, et la courbe d’Amarr ne les montre pas. Trois valeurs de plus à la fin de chaque ligne de `ema_worth` ; les anciennes lignes, plus courtes, restent lisibles. Environ 30 % de place en plus.
- Une ligne par objet et par station. Colonne « Spread », toujours par rapport à Jita : prix local en vue « Marché local », prix d’Amarr dans les deux autres. Tiret sans prix fiable, signe ⚠ avec un ou deux vendeurs. Le tableau des écarts séparé est supprimé ; le total en ISK est au-dessus du tableau, sans les lignes ⚠.
- Les blocs de catégories (les mêmes que Mes stocks, avec le même choix de blocs affichés) et le filtre Hub agissent sur tout l’écran, jours passés compris : l’action `worth` accepte `types` et `places`. Les petites lignes non suivies une par une sont alors hors des chiffres.
- L’effet des quantités n’est plus affiché (choix de Patrick). `study` continue de le calculer, car la somme exacte en dépend.
- Points d’information (`web/info.js`) : un « i » à côté de chaque notion qui demande de comprendre une logique ouvre une explication et un exemple fictif. **Règle permanente** : tout nouvel écran en ajoute pour ses notions.
- Bouton « copier » à droite de chaque nom d’objet, sur tous les écrans, sur ordinateur seulement depuis le lot 44. **Règle permanente.** Une ligne qui s’ouvre au toucher a deux boutons côte à côte (`tapLine`, web/app.js), jamais l’un dans l’autre.

### Limites
Les transactions que CCP ne fournit plus restent sans client. Le gain net est un flux de trésorerie : un stock acheté et non vendu compte comme une dépense. Le réglage de l’import automatique ne figure pas dans la sauvegarde : une restauration revient à un import quotidien. Les connexions sont comptées à partir de la mise en ligne de ce menu : les précédentes n’étaient pas enregistrées. Une réinitialisation ne modifie ni les sauvegardes déjà téléchargées ni les anciennes copies Blob. La limitation des requêtes est propre à chaque instance du serveur. Les structures de joueurs gardent leur numéro : leur nom exige un droit CCP supplémentaire. Le journal CCP couvre 30 jours. Après passage à PostgreSQL, un retour à Blob perdrait les nouveautés. Les anciennes copies Blob sont conservées jusqu’à la suppression du compte ou une décision de Patrick. Les traductions n’ont pas été relues par des natifs.

### Lot 25 du 27 décembre 2026 (demandes 120 à 127)

Ces règles l’emportent sur celles des lots précédents.

- **Gain latent** : les frais de courtage d’un objet déjà en vente sont payés, ils ne sont pas retirés une deuxième fois. La part en vente ne supporte que la taxe, le reste supporte la taxe et les frais.
- **De l’Analyse du stock à la Carte** : un clic sur un lieu de « Par lieu » ouvre la Carte pour ce seul personnage, sans filtre de catégorie ni d’objet. La vue montre tous ses lieux, sans centrage sur le lieu choisi, qui est mis en évidence avec son détail. « ← Analyse du stock » et le retour du navigateur rendent le choix de personnages précédent. Un lieu où tout est en vente n’est pas cliquable, car la Carte ne montre que le stock. Décision de Patrick : aucun lien avec les ventes sur la Carte.
- **Bêta** : l’Analyse du stock ne l’est plus. Valorisation et Finances le restent.
- **Personnages** : liste à choix multiple avec recherche sur tous les écrans. Le compte reste un choix unique ; en changer coche de nouveau tous ses personnages. Sur smartphone, les listes courtes ont une seule liste, groupée par compte. Le choix n’est pas gardé dans le profil. Aucun personnage coché : un message, jamais « tous ».
- **Valorisation** : un bandeau de blocs pour Amarr, Jita, Dodixie, Hek, Rens et « Autres lieux », lié au filtre « Hub ». Filtres Catégorie, Type d’objet, Méta-groupe, Nom et Hub, propres à cet écran ; ils agissent sur les cartes, les courbes et le tableau. La somme des hubs est égale au total. Sur smartphone, les filtres sont repliés derrière « Filtres ».
- **Transport** : décision durable de Patrick, aucun coût, réglage ni mention de transport dans Valorisation.
- **Listes** : 10 lignes par défaut, 50 ou 100 au choix, pour toute liste présente ou future. Un seul choix, gardé dans le profil (`prefs.rows`). Les totaux comptent toutes les lignes. Sur smartphone, « Afficher plus » remplace les numéros de page. Toute nouvelle liste passe par `web/pages.js` ; `tests/ui.py` contrôle les tableaux de chaque écran du menu. Exceptions : Bilan, compte de résultat, Trésorerie, ISK attendu, Prévu et réalisé, listes à cocher, Nouveautés.
- **Catalogue** : il contient aussi les objets que CCP ne publie plus et qu’un joueur peut détenir. La catégorie interne 0 de CCP (« #System ») s’appelle toujours « Sans catégorie ».

### Lot 26 du 27 décembre 2026 (demandes 128 à 134)

Ces règles l’emportent sur celles des lots précédents.

- **Analyse du stock, choix des personnages** : les noms du tableau « Comparer les personnages » sont des boutons. Le premier appui garde ce seul personnage, les suivants en ajoutent ou en retirent, le dernier retiré les rend tous. Les autres restent dans le tableau, estompés. C’est le même choix que la liste en haut de l’écran, et il suit sur les autres écrans. Les chiffres, « Par catégorie », « Par lieu » et « Principaux objets » additionnent les personnages choisis. « Part du total » se calcule toujours sur tous les personnages listés. Boutons « Tous » et « Aucun » dans le titre ; après « Aucun », le tableau reste et un message remplace le détail. Sur smartphone, toute la ligne est le bouton.
- **Analyse du stock, liste complète** : ce tableau montre toujours tous les personnages. C’est une exception à la règle des 10 lignes ; « Principaux objets » garde la règle.
- **De l’Analyse du stock à la Carte** : le nombre de la colonne « Lieux » ouvre la Carte pour ce seul personnage, sans lieu ouvert, au plus près de l’ensemble de ses lieux. Un lieu de « Par lieu » ouvre la Carte pour les personnages choisis, zoomée sur le système de la station, avec cette station en premier dans le détail ; « ← Tous les lieux » montre ensuite l’ensemble. Pas de lien quand tout est en vente.
- **Valorisation, bandeau des catégories** : une case pour chaque catégorie possédée, de la plus grande valeur à la plus petite. L’ordre vient du stock entier des personnages choisis, avant les filtres : les cases ne bougent pas. « Sans catégorie » n’a une case que si elle est choisie dans le filtre, mais compte toujours dans le total. Deux rangées au plus sur ordinateur et tablette, puis un bouton montre les autres ; une catégorie choisie est toujours visible. Sur smartphone, une rangée glisse de côté. Le sélecteur « Blocs affichés » et la case du total y sont retirés ; « Toutes les catégories » apparaît quand une catégorie est choisie.
- **Mes stocks** : « Blocs affichés » ne contient que des catégories, « Total des assets » est toujours visible. Blocs habituels : Ship, Module, Charge, Drone, Asteroid. Un choix vide ou réduit à « Sans catégorie » redonne les blocs habituels, y compris s’il était déjà enregistré ; un bouton les remet aussi.

### Lot 27 du 27 décembre 2026 (demandes 135 à 139)

Ces règles l’emportent sur celles des lots précédents.

- **Analyse du stock, contenu** : la durée d’écoulement et les objets sans vente depuis 30 jours sont retirés des chiffres, des tableaux, des points d’information et du tri. « Vendus en 30 j » reste dans « Principaux objets » (décision de Patrick).
- **Analyse du stock, disposition** : personnages à gauche, « Par catégorie » puis « Par lieu » à droite, dès que le contenu a 1 000 pixels de large. En dessous et sur smartphone, les blocs se suivent. Les deux chiffres et « Principaux objets » prennent toute la largeur.
- **Valorisation, blocs affichés** : deux listes, « Blocs affichés » (catégories) et « Lieux affichés » (les 5 hubs, puis chaque lieu où le joueur a du stock ou un objet en vente). Affichage seulement : ni le total, ni les filtres, ni les courbes ne changent. Ces choix sont propres à cet écran (`prefs.worthShown`, `prefs.worthSpots`), séparés de « Mes stocks » (décision de Patrick). Une liste vide redonne le choix habituel. « Autres lieux » réunit les lieux sans bloc : la somme reste égale au total. Le bouton « Afficher les autres catégories » du lot 26 est retiré.
- **Noms des structures de joueurs** : sur la Carte, « Renommer » donne un nom libre de 60 caractères au plus, et « Nom d’origine » l’enlève. Le nom s’affiche sur tous les écrans, après le système. Il est gardé dans le profil chiffré (`places`, 200 noms au plus), avec l’export et la restauration. Ni les autres joueurs ni l’administration ne le voient. La Carte ne montre que le stock : une structure qui n’a que des ordres n’y est pas renommable.
- **Listes à cocher de la Valorisation** : le style du champ « Nom de l’objet » déformait les cases depuis le lot 25. `tests/ui.py` ouvre maintenant chaque liste de chaque écran.

### Lot 28 du 27 décembre 2026 (demandes 140 à 142)

Ces règles l’emportent sur celles des lots précédents.

- **Bêta** : la Valorisation ne l’est plus. « (Beta) » quitte le menu et l’encadré jaune disparaît de l’écran. Les Finances le restent.
- **Analyse du stock en couleurs** : ni les textes, ni les chiffres, ni leur ordre ne changent. Les catégories et les 5 hubs ont la couleur de leurs blocs dans « Mes stocks » et la Valorisation. Chaque personnage a la sienne (8 couleurs, puis elles reviennent), quels que soient le tri et le choix. Les autres lieux se partagent 4 couleurs, « Autres » est gris. Un point de la couleur de la catégorie précède chaque objet. La couleur n’est jamais seule : le nom est toujours écrit.
- **Administration, joueurs seuls** : Comptes connectés, Fréquentation et Fonctions utilisées laissent de côté tout profil qui contient un personnage administrateur, avec tous ses comptes. Système ne change pas : le rapport de l’import quotidien garde tous les comptes, y compris ceux de l’administrateur.
- **Fréquentation** : nouvelle table `ema_visits`, mêmes colonnes que `ema_usage`, sans les administrateurs. L’ancienne table n’est plus écrite. Elle est lue pour les jours d’avant, dont les administrateurs sont retirés à la lecture, sans rien réécrire : inscrits et actifs, comptes et personnages d’après leur premier jour enregistré, joueurs uniques en supposant un passage par jour. Le total des connexions de ces jours ne peut pas être séparé : barres plus claires et phrase à l’écran. Le premier jour, le total des connexions est un minimum.

### Lot 29 du 27 décembre 2026 (demandes 144 à 146)

Ces règles l’emportent sur celles des lots précédents.

- **Autorisation refusée par CCP** : la date du premier refus est gardée (`refused`). L’import automatique réessaie chaque jour pendant 7 jours, même si l’intervalle réglé est plus long, puis s’arrête pour ce personnage. « Import des données » réessaie aussi. Dès que CCP accepte, l’avertissement disparaît. Une autorisation retirée par le joueur n’est jamais contournée : lui seul peut la renouveler.
- **Message sur tous les écrans** : il apparaît tant qu’un personnage dont l’import est activé est refusé, avec un bouton « Renouveler » par personnage (3 au plus, puis un lien vers Comptes EVE). La limite de 60 jours sans connexion ne change pas.
- **Administration, nouveaux joueurs** : « Comptes connectés » marque « Nouveau » les joueurs dont la première connexion (`joined`, écrite à la création du profil) est plus récente que la dernière ouverture de la liste par l’administrateur (`look` dans son profil, commun à l’ordinateur et au smartphone). Une relecture dans les 30 minutes garde les marques. Les profils créés avant ce lot n’ont pas de date et ne sont jamais marqués.
- **À propos** : lien vers la présentation d’EMA Cloud sur le forum EVE Online.

### Lot 30 du 27 décembre 2026 (demande 148)

- **3 personnages par compte EVE** : CCP n’indique pas le compte EVE d’un personnage, le joueur le choisit. Un compte qui a déjà 3 personnages (transférés non compris) n’en accepte plus : le nouveau va dans un compte à son nom, et un message le dit. Le renouvellement d’une autorisation reste toujours possible.
- **Changer de compte** : dans Comptes EVE, chaque personnage peut aller dans un compte qui a de la place ou dans un nouveau compte (action `move`). Il garde son numéro, donc tout son historique. Un compte vide disparaît.
- **Comptes déjà trop remplis** : une note le signale au joueur. EMA ne déplace jamais un personnage de lui-même.

### Lot 31 du 28 décembre 2026 (demandes 149 à 151)

- **Valorisation, un seul graphique** : la valeur du stock est une ligne, sur l’échelle de gauche. L’effet des prix, cumulé depuis le début de la période, est en barres à partir d’une ligne de zéro, sur l’échelle de droite. Une seule bulle par jour donne les deux montants. Les calculs ne changent pas.
- **Ordres en cours, écart avec la concurrence** : pour un ordre de vente, écart = votre prix moins le prix de vente le plus bas d’un autre joueur dans la même station (pour le PLEX, tout son marché). Il est donné en ISK et en %, et en rouge si vous êtes plus cher, donc dépassé. Un prix égal n’est pas dépassé. Les ordres de tous vos personnages sont écartés, quel que soit le filtre. « Dépassés seulement » se combine avec les autres filtres.
- **Pas d’écart affiché (« — »)** : ordre d’achat, prix pas encore lu, aucun concurrent, ou structure dont CCP ne publie pas les ordres. La raison est dans la bulle de la case et dans le détail sur smartphone. Un ordre sans prix lu n’est jamais présenté comme non dépassé.
- **Lecture des prix** : après chaque import des ordres, manuel ou automatique, jamais à l’ouverture de l’écran. Un personnage n’est donc relu que toutes les 20 minutes au plus, délai de CCP pour ses ordres ; un même prix public est gardé 5 minutes. Seuls l’objet et la région sont demandés à CCP. Si CCP ne répond pas, l’ancien prix reste avec son heure et l’import n’est pas en échec. L’import automatique lit les prix dans le temps qui lui reste, les ordres de plus grande valeur d’abord.
- **Par rangement** : les objets par station, puis par vaisseau ou conteneur, puis le contenu. Un vaisseau sépare « Modules montés » et « Soute ». Le reste est dans « Hangar, hors conteneur ». La valeur d’un vaisseau ou d’un conteneur comprend son contenu, au prix moyen de CCP. Le total est celui de « Mes stocks ». Les objets en vente n’y sont pas.
- **Recherche** : par nom d’objet et par nom de rangement (nom donné par le joueur ou type). Le résultat donne l’emplacement, le personnage et son compte. Sur smartphone, un seul champ cherche les deux.
- **Données** : le contenu vient de la liste des biens déjà lue à l’import, sans nouvelle autorisation EVE ; les noms donnés par le joueur demandent un appel de plus. L’écran se remplit au premier import après la mise en ligne. Le contenu, les noms et les prix des concurrents sont chiffrés (table `ema_extra`), compris dans la sauvegarde, l’effacement et la suppression du compte, et jamais montrés dans l’Administration. Seul le dernier état est gardé, sans historique. Une version antérieure ignore ces données.

### Lot 32 du 28 décembre 2026 (demandes 152 à 157)

- **Ordres en cours, prix concurrent** (remplace la présentation de l’écart du lot 31) : la colonne donne le prix de vente le plus bas des autres joueurs dans la station et, dessous, prix concurrent / votre prix − 1. Négatif et rouge : vous êtes dépassé. Positif, couleur normale : vous êtes le moins cher et c’est le prix du suivant. 0 % : même prix. « Aucun concurrent » seulement quand les prix ont été lus. « — » : achat, prix pas encore lu, ou structure dont CCP ne publie pas les ordres. Un écart minuscule s’écrit « > −0,01 % », jamais « −0 % ». Le tri suit le pourcentage. L’écart en ISK est dans la bulle de la case et dans le détail sur smartphone. Un point d’information sur la colonne explique chaque cas.
- **Par rangement, nature** : « Vaisseau » (catégorie 6), « Conteneur de station » (types 17366, 17367 et 17368) ou « Conteneur de transport » (autres types des groupes 12, 340, 448 et 649), même vide. Tout autre contenant garde seulement son type. Le filtre « Type de rangement » accepte plusieurs choix, avec « Hangar, hors conteneur » : un rangement choisi garde tout son contenu, avec son chemin, et rien n’est compté deux fois.
- **Export pour tableur** (« Historique » et « Mes stocks », ordinateur et smartphone) : fichier .xlsx fait dans le navigateur (`web/sheet.js`), sans bibliothèque ni appel au serveur. Toutes les lignes gardées par les filtres, dans l’ordre de l’écran. Nombres et dates véritables, dates dans le fuseau choisi, nommé dans l’en-tête. Une deuxième feuille donne la date, les personnages et les filtres. Un texte n’est jamais une formule. Le fichier contient les noms des clients : il reste chez le joueur.
- **« Catégories affichées »** remplace « Blocs affichés » dans « Mes stocks » et la Valorisation.
- **Feedback en plusieurs langues, administrateur seulement** (vérifié aussi par le serveur) : un seul texte, où une ligne contenant seulement un code ouvre chaque version : `[fr] [en] [ru] [zh-CN] [pt] [it] [de] [es] [is] [nl] [ko] [ja] [pl]`. La première ligne qui suit est le titre, le reste le message ; une réponse n’a pas de titre. La première langue est l’originale. Sans code, le message est ordinaire. Limites par version : titre 100 caractères, message 2 000. L’aperçu signale les langues absentes, un code inconnu ou répété, un titre absent ; rien n’est publié tant qu’il reste une erreur. Chaque joueur reçoit la version de sa langue, sinon l’anglaise, sinon l’originale, et peut voir l’originale. Les anciens messages ne changent pas.
- **Feedback, pouces** : un vote par joueur et par message (sujet ou réponse), modifiable et annulable, jamais sur son propre message. Seuls les totaux sont montrés, y compris à l’administrateur. Un vote ne déplace pas un sujet et ne compte pas comme non lu. Table additive `ema_votes`, comprise dans la sauvegarde et effacée avec le message ou le profil. Une version antérieure l’ignore.

### Lot 33 du 28 décembre 2026 (demandes 158 à 161)

- **Ordres en cours** : un seul point d’information « Prix concurrent », dans l’en-tête de la colonne. Sur smartphone, où il n’y a pas d’en-tête, il est sur la ligne « Prix des concurrents lus ».
- **Feedback, messages non lus** (remplace la règle du lot 21) : la pastille compte, pour chaque joueur et pour l’administrateur, tous les sujets et toutes les réponses des autres depuis leur dernière ouverture de l’écran. Écran jamais ouvert : tous les messages. Ouvrir l’écran remet le compte à zéro, même si toutes les pages n’ont pas été lues. Un message supprimé sort du compte, un vote n’y entre pas. Aucune donnée nouvelle : la date de dernière ouverture existait déjà.
- **Par rangement, « Modules montés »** : interrupteur désactivé au départ, non enregistré, remis à zéro par « Réinitialiser les filtres ». Il change seulement l’affichage : la valeur d’un vaisseau, les blocs et le total comprennent toujours les modules montés, et l’écran le dit. Avec une recherche par objet ou un filtre de catégorie, le nombre de modules masqués est affiché avec un bouton « Afficher » ; le total d’une recherche est celui des lignes montrées.
- **Par rangement, quatre blocs** (remplacent le filtre « Type de rangement » du lot 32) : Vaisseau, Conteneur de transport, Conteneur de station, Hangar hors conteneur, toujours visibles, avec les mêmes clics que les catégories. Chaque objet compte dans un seul bloc, celui du rangement posé dans la station : un conteneur placé dans un vaisseau compte avec ce vaisseau. La somme des quatre blocs est donc égale au total. Un contenant d’une autre nature compte avec le hangar. Les blocs suivent les autres filtres. Le chiffre « Dans des vaisseaux et conteneurs » disparaît.

### Lot 44 du 2 janvier 2027 (demandes 193 à 197)

- **Conseils, lecture des prix** (194) : tous les ordres en cours des personnages choisis sont lus, par groupes de 100, ceux que les filtres affichent en premier, puis les autres par valeur. Un filtre changé pendant la lecture passe en tête au groupe suivant. L’avancement est affiché (« 300 / 900 »). Garde-fou : 2 000 ordres différents. Avant, seuls les 400 ordres de plus grande valeur étaient lus, et les achats pouvaient manquer.
- **Conseils, filtre « À faire »** (193) : choix multiple parmi les 8 conseils, ordinateur et smartphone. Un ordre qui a deux conseils s’affiche si l’un des deux est coché. Le bandeau des lieux, les totaux et le tableau suivent. Non enregistré, effacé par « Réinitialiser les filtres ».
- **Prix conseillé** (196, ordinateur) : icône de copie à côté du prix et mot « Copié » pendant 2 secondes. Texte copié : chiffres seuls, point pour les décimales.
- **Smartphone** (197) : plus aucun bouton de copie, sur aucun écran (`handheld`, `web/book.js`). Une fenêtre étroite sur un ordinateur les garde. **Règle permanente** : copie sur ordinateur seulement.
- **Carte** (195, ordinateur) : dans un lieu ouvert, un clic sur un objet de la liste affiche son image et des lignes vers tous ses lieux ; la liste reste ouverte. Un autre objet le remplace ; un second clic ou « Tous les lieux » l’enlève. Même effet avec le sélecteur « Nom de l’objet ». Les filtres de compte, de personnage et de catégorie s’appliquent. Rien ne change sous 700 px de largeur de carte ni sur smartphone.

### Lot 43 du 2 janvier 2027 (demandes 189 à 192)

- **Conseils (Beta)** (192, `web/tips.js`, menu Ordres après « Ordres en cours », « Plus » sur smartphone) : l’écran « Ordres à traiter » du lot 42 quitte l’Administration et s’ouvre à tous les joueurs. Mêmes calculs : voir « Lot 42 ». En anglais : « Advice ».
  - Filtres de la page (compte, personnages), sens, lieu et nom. Bandeau des lieux comme dans Valorisation, avec le nombre d’ordres à traiter et l’ISK en jeu. Le choix « Lieux affichés » est propre à cet écran (`tipSpots`).
  - Colonne « Écart » : prix du concurrent ÷ prix du joueur − 1, avec l’ISK par unité, en rouge quand le joueur est dépassé. Même calcul que « Ordres en cours ». Vente : face au prix le plus bas de la station ; achat : face au plus haut.
  - Explications sous le titre, heure de lecture des prix, points d’information sur les notions, tous les conseils possibles avec un exemple, et la raison de chaque conseil avec les chiffres de l’ordre (sur smartphone : dans l’ordre ouvert).
  - Serveur, action `order-prices` : réponse seulement pour un objet, un lieu et un sens où le joueur a un ordre en cours, sinon `null` et aucune demande à CCP. Lecture à l’ouverture, au plus une fois par 5 minutes et par objet, 400 ordres (tous depuis le lot 44) au plus, les plus importants d’abord.
- **Carte** (191, ordinateur) : images et lignes jusqu’à 8 objets trouvés (4 avant). Nombre réglable de 1 à 12 par l’administrateur (Administration, Système, « Carte », action `admin-map`, réglage `map`, PostgreSQL seulement), valable pour tous au rechargement de la page. À partir de 5 objets, images plus petites. Un numéro par objet, repris sur la carte et dans la liste : 8 couleurs seules ne se distinguent pas toutes.
- **Par rangement** (190) n’est plus en bêta.
- **Bénéfice par objet** (189) : « Gain sur l’achat » sans décimales, case vide si l’achat est inconnu. Un coût connu de moins de 1 ISK s’affiche avec ses décimales et garde son pourcentage.

### Lot 42 du 31 décembre 2026 (demandes 186 à 188, à l’essai, administrateur seulement)

Trois écrans du groupe « À l’essai » de l’Administration, choisis après une nouvelle étude des outils des autres joueurs. Les joueurs ne les voient pas : rien dans leur menu, leur page, la démonstration, Nouveautés ni les fonctions comptées. Le serveur refuse l’action `admin-market` à tout autre compte (403) et l’écran s’arrête là. Seules les données du profil de l’administrateur sont lues, jamais celles d’un joueur. Rien n’est écrit en base : les réglages restent dans le navigateur (`emaTrials`). Aucune nouvelle autorisation EVE.

- **À racheter** (186) : objets vendus sur 30 jours et dont EMA a vu un achat. Rythme = quantité vendue / jours connus (7 au moins, 30 au plus). Jours de stock = (stock + en vente) / rythme. Quantité = rythme × durée voulue (7, 14, 30 ou 60 jours) − stock − en vente − ordres d’achat en cours. Prix d’achat dans un des 5 hubs : ordre d’achat (un cran au-dessus du meilleur, frais de courtage compris) ou achat immédiat (vendeur le moins cher) ; sans prix lu, celui du dernier achat, signalé. Gain estimé = prix de vente moyen après taxe, frais et un changement de prix, comparé à ce prix d’achat. Liste copiée : nom et quantité, sans les rachats à perte.
- **À mettre en vente** (187) : objets d’un hangar ou d’un conteneur, une station à la fois. Exclus : contenu des vaisseaux, modules montés, copies de plans, PLEX. Prix plancher = achat moyen augmenté du gain voulu, avec taxe, courtage et un changement de prix (`least.fresh`). Prix proposé : celui de son propre ordre s’il est déjà le moins cher ; sinon un cran sous le concurrent ; sinon le plancher, avec un avertissement ; sans concurrent, le prix moyen de CCP s’il dépasse le plancher. 400 objets au plus par station pour la lecture des prix, les plus chers d’abord.
- **Ordres à traiter** (188, devenu « Conseils » pour tous les joueurs au lot 43) : chaque ordre ouvert face au meilleur prix des autres joueurs dans la même station, achats compris. Baisser ou monter le prix, ne pas suivre (sous le prix minimum, ou revente à perte), possibilité de gagner plus (écart de plus de 5 %), personnages du même joueur en concurrence, fin dans moins de 5 jours. Quantité devant = ordres à un prix strictement meilleur. Frais du changement selon la formule de CCP, remise de 50 % sans compétence.
- **Prix** : 4 chiffres significatifs au plus, comme dans le jeu. Lus chez CCP à l’ouverture de l’écran, gardés 5 minutes. Un prix non lu est toujours signalé, jamais remplacé par « aucun concurrent ».
- **Code partagé** : `web/book.js` reprend sans changement de calcul des fonctions de `app.js` et `profit.js`.
- **Limites** : un ordre d’achat d’une autre station dont la portée couvre la vôtre n’est pas vu. Le format de la liste de vente copiée n’est pas vérifié dans le jeu. Pas encore vu sur un compte réel. Traductions non relues par des natifs.

### Lot 41 du 29 décembre 2026 (demandes 183 à 185)

- **Bénéfice par objet, pourcentage** : « Gain sur l’achat » = bénéfice ÷ coût d’achat des unités vendues, frais payés. Il remplace la marge sur les ventes de cet écran. « Centres de profit » garde sa marge sur les ventes.
- **En haut** : le bénéfice, son pourcentage et une phrase avec les ventes, le coût et les frais. Les blocs « Meilleur objet », « Vendus à perte » et « Ventes sans achat connu » n’apparaissent que s’ils ont quelque chose à dire.
- **Détail d’un objet** (`#gainBox`, ordinateur et smartphone) : le calcul pour une unité, puis le pourcentage. Vendu, acheté et frais ouvrent chacun leur explication, avec « Retour ». Sur ordinateur, les ventes, le coût et les frais du tableau ouvrent directement l’explication.
- **Prix d’achat moyen** : d’abord le calcul (coût des unités vendues ÷ unités vendues, les ventes qui se suivent à la même moyenne sur une ligne), puis chaque achat et chaque vente de tous les personnages, avec la moyenne et la quantité restante. Les achats d’avant la période sont montrés, car ils comptent. `profit.story` rejoue un seul objet, avec la même règle que `study` (`move`).
- **Prix de vente moyen** : le calcul, puis les ventes de la période et des personnages choisis, avec lieu, personnage et gain avant les frais. **Frais** : taxes de vente, placement des ordres, part des changements de prix.
- **« Frais sans vente »** (avant : « Autres frais ») : une ligne de la liste, aussi sur smartphone, avec le détail par objet.
- **Smartphone, barre du bas** : cinq boutons, Synthèse, Ordres, Stock, Rangements (écran « Par rangement ») et Plus. « Par rangement » n’est donc plus dans la liste de « Plus ».
- Les listes du détail montrent les 10 dernières lignes, dans l’ordre du temps, puis 50 ou 100.

### Lot 40 du 29 décembre 2026 (demande 182)

- **Carte, recherche libre** (ordinateur seulement) : champ de texte à côté de la liste « Nom de l’objet », qui reste. Tous les mots doivent être dans le nom. Les filtres se combinent : personnages, catégorie, liste et texte. Le champ n’existe pas sur smartphone.
- **De 1 à 4 objets trouvés** (8 depuis le lot 43, réglable) : la carte zoome pour montrer tous leurs lieux. Chaque objet a une image du jeu à gauche ou à droite, avec son nom, sa quantité, sa valeur et son nombre de lieux, et des lignes de sa couleur vers chaque système qui le contient. Les objets rangés le plus à l’ouest sont à gauche. Un objet sans position connue est indiqué sur son image. Original et copie d’un plan comptent comme un seul objet.
- **Interaction** : survoler une image fait ressortir ses lignes ; un clic ne garde que cet objet, un second clic remet les autres. Dans la liste de droite, une pastille de couleur dit quels objets sont dans chaque lieu.
- **Au-delà** : la carte montre tous les lieux de ces objets, sans images ni lignes, avec le nombre d’objets trouvés et une phrase qui invite à préciser le nom. Il en est de même si la carte fait moins de 700 pixels de large.
- **Dessin** (`gather` et `weave` dans `web/map.js`) : les lignes sont sur leur propre calque, sous les étoiles et les noms. Seul ce calque est redessiné pour l’animation, et seulement quand la carte est visible. Pas d’animation si l’appareil demande moins de mouvement, ni de lumière mobile au-delà de 60 lignes.
- **Images** : même serveur de CCP que « Par rangement » ; le texte de confidentialité cite les deux écrans.

### Lot 39 du 29 décembre 2026 (demandes 180 et 181)

- **Par rangement, retour en arrière** (vue en images, ordinateur et smartphone) : une barre toujours visible en haut porte « Retour » et le chemin. « Retour » ramène à la vue précédente, quelle qu’elle soit : autre niveau, autre endroit, recherche ou détail d’un objet (ordinateur), à la même hauteur de page. Le chemin permet de remonter directement à un niveau.
- **Retour du navigateur ou du téléphone** : même effet, car chaque vue ouverte est une étape de l’historique du navigateur (`step` et `recall` dans `web/shelves.js`). L’adresse de la page ne change pas et rien n’est envoyé au serveur. Un texte cherché mais non ouvert est simplement effacé par « Retour ».
- **Vue par défaut** : « Images », placé avant « Liste ». Le choix de la liste est gardé dans le navigateur. Cette règle remplace celle du lot 38 : les images sont donc demandées à CCP dès l’ouverture de l’écran, sauf si la liste a été choisie.

### Lot 38 du 29 décembre 2026 (demandes 177 à 179)

- **Par rangement, vue en images** (`web/gallery.js`, ordinateur et smartphone) : choix « Liste » ou « Images », liste au départ, gardé dans le navigateur. Quatre niveaux : les lieux, un lieu, un vaisseau ou un conteneur, un objet. Mêmes lignes, filtres et totaux que la liste ; tri par valeur, 10, 50 ou 100 éléments par partie.
- **Classement** : un vaisseau ou un conteneur vide, ou en plusieurs exemplaires, est avec les vaisseaux ou les conteneurs, comme dans les quatre blocs. Il s’ouvre comme un objet, avec sa quantité.
- **Navigation** : sur ordinateur, lieux à gauche, chemin en haut, détail de l’objet à droite. Sur smartphone, bouton de retour et détail en bas de l’écran. Dans un lieu, les quatre blocs sont ceux de ce lieu. Une seule recherche trouve les objets, les vaisseaux et les conteneurs ; le contenu d’un rangement trouvé n’est pas ajouté deux fois.
- **Détail d’un objet** : quantité totale, prix moyen de CCP, valeur et tous les endroits où il se trouve pour les personnages choisis, quels que soient les autres filtres. Un clic sur un endroit y mène ; un filtre qui le cache est alors retiré. Les copies de plan sont comptées à part.
- **Images** : lues directement sur `images.evetech.net`, le serveur d’images de CCP, seule adresse extérieure autorisée par la page (`img-src`). EMA n’en garde aucune copie. Sans image, l’icône puis un dessin la remplacent. CCP reçoit l’adresse internet de l’appareil et le type des objets affichés : le texte de confidentialité le dit. Rien n’est demandé à CCP tant que la vue en images n’est pas choisie.
- **Valorisation, frais** : mêmes taux que le prix minimum (`usual` dans `web/least.js`) pour les personnages choisis ensemble : seulement depuis le premier frais connu de chacun, puis tout le profil, puis les taux de base du jeu. Avant, 30 jours de frais étaient divisés par 90 jours d’ordres chez un joueur récent, et le gain latent était trop élevé. Les taxes du fournisseur de marché et SCC comptent aussi.
- **Démonstration** : personnages, clients et corporations portent des noms absents du jeu le 29 décembre 2026.

### Lot 37 du 28 décembre 2026 (demandes 171 et 173 à 176)

- **Bénéfice par objet (Beta)** (`web/gains.js`, Finances, ordinateur et smartphone) : bénéfice réalisé seulement, jamais une prévision. Ventes − coût d’achat − frais et taxes, pour les objets vendus pendant la période (30 jours au départ). Les ordres en cours, le stock et le PLEX ne comptent pas.
- **Coût d’achat** : prix moyen de tout le profil au moment de chaque vente, avec tous les achats antérieurs, même avant la période. C’est le même calcul que les Centres de profit (`study` dans `web/profit.js`).
- **Achat inconnu** : ces ventes sont hors du bénéfice et additionnées dans un chiffre à part ; l’objet reste à la fin de la liste quel que soit le tri. Achat connu en partie : seule cette partie compte, avec « ≈ » et sans pourcentage.
- **Frais** : montants réels du journal, le jour du paiement. La taxe va à l’objet vendu, les frais d’un ordre à son objet, d’après la même seconde. Les autres (changements de prix) sont partagés entre les objets vendus par le personnage, selon le montant des ventes : c’est une estimation. Les frais d’objets non vendus et du PLEX sont sur la ligne « Autres frais ». La part des frais liée aux ventes sans achat connu n’est pas comptée.
- **Contrôle** : pour une même période et les mêmes personnages, le total est égal au résultat des Centres de profit (vérifié par les tests).
- **Ordres en cours** : « Prix minimum » est écrit sous « Prix unitaire », avec le point d’information. La part de l’achat connu n’est plus affichée nulle part ; « ≈ » reste. Cette règle remplace celle du lot 36. Le calcul ne change pas.
- **Heure du jeu** : « 14:32 EVE Time » à gauche de la langue, aussi avant la connexion ; toujours en UTC, quel que soit le fuseau choisi, avec la date au survol. À côté du titre sur smartphone. L’horloge de l’appareil est corrigée avec la date des réponses du serveur.
- **Canal de discussion « EMA cloud »** : nom jamais traduit, avec un bouton pour le copier, en bas de page et dans « À propos ». EMA ne peut pas vérifier l’existence du canal.

### Lot 36 du 28 décembre 2026 (demandes 167 à 170)

- **Titres « Restant / Initial » et « Exécuté / Initial »** : majuscule dans toutes les langues qui en ont. Ce sont de nouveaux textes : ceux de l’application Windows ne changent pas. La case de la quantité est de nouveau une vraie case du tableau : son trait ne remonte plus au milieu de la ligne.
- **Prix de vente minimum** (`web/least.js`, ordres de vente en cours, ordinateur et smartphone), par unité : (prix d’achat moyen + frais de l’achat + frais déjà payés pour cet ordre) ÷ (1 − taxe de vente − un changement de prix). Vendre à ce prix donne zéro. Le transport n’est pas compté.
- **Prix d’achat** : celui des Centres de profit, moyenne de tous les personnages du profil. Aucun achat vu, ou PLEX : « — » avec la raison. Achat connu en partie : « ≈ » et la part du stock connue.
- **Frais** : l’achat compte des frais pour la part achetée par ordres d’achat, d’après les quantités exécutées ; un achat immédiat n’en a pas. Les frais déjà payés sont estimés au taux du personnage sur le prix actuel, car CCP ne relie pas un frais à un ordre. Un changement de prix compte pour la moitié de ce taux. Jamais moins de 100 ISK par ordre ou changement.
- **Taux** : frais (courtage, fournisseur de marché, SCC) ÷ valeur des ordres passés, et taxe ÷ ventes, sur 90 jours au plus et seulement depuis le premier frais connu du personnage. Sinon, ceux de tout le profil. Sinon, les taux de base du jeu (3 % et 7,5 %). L’origine est dans la bulle de la case et dans le détail sur smartphone.
- **Affichage** : « Min. » sous le prix unitaire, prix en rouge et « Sous le minimum » si l’ordre est trop bas. Pour un ordre dépassé, l’écran dit si le concurrent est au-dessus ou sous ce minimum. Point d’information dans l’en-tête « Prix unitaire » ; sur smartphone, sous celui du prix concurrent.
- **Administration, « Langues »** : pour chacune des 13 langues, joueurs et joueurs actifs sur 30 jours, avec leurs parts. Totaux seulement, sans nom, administrateurs non comptés. L’anglais comprend les joueurs qui n’ont jamais choisi de langue. Lu dans les profils à l’ouverture de l’écran : aucune donnée nouvelle n’est enregistrée.

### Lot 35 du 28 décembre 2026 (demande 166)

- **Par rangement, sans filtre de catégorie** : tous les vaisseaux et conteneurs apparaissent, même vides ou avec seulement des modules montés, car ce sont des objets possédés. Un choix de personnage, de lieu, de structure de joueur ou de bloc n’y change rien. Le total est celui de « Mes stocks ».
- **Avec un filtre de catégorie** : un vaisseau ou un conteneur n’apparaît que si son contenu visible a au moins un objet correspondant. Il ne compte pas comme son propre contenu, sauf si sa catégorie est la seule cochée (« Ship » pour les vaisseaux). Une station sans résultat disparaît aussi. La liste suit chaque changement de filtre.
- **Totaux** : le total et les quatre blocs sont la somme des lignes affichées. Un vaisseau affiché garde sa valeur complète, modules montés compris. Une phrase dit que le total peut différer de « Mes stocks » quand le filtre masque des rangements.
- **Recherches** : par nom d’objet, seules les lignes trouvées ; par nom de rangement, les rangements trouvés, même vides.
- **Modules montés** : l’interrupteur montre ou cache seulement les modules à l’intérieur des vaisseaux. La ligne d’un vaisseau équipé dit « Modules montés masqués ». L’ancien bouton « Afficher » n’existe plus. Si seuls des modules masqués correspondent, une phrase invite à activer l’interrupteur.

### Lot 34 du 28 décembre 2026 (demandes 162 à 165)

- **Analyse du stock, objets cliquables** : un clic sur un objet de « Principaux objets » limite à cet objet les chiffres, « Comparer les personnages », « Par catégorie » et « Par lieu ». Un seul objet à la fois ; un second clic ou « Tous les objets » l’enlève. La liste des objets reste complète, avec ses parts calculées sur tout le stock choisi. Le tableau des personnages reste complet : ceux qui n’ont pas l’objet sont estompés avec « — ». « Part du total » est la part de cet objet, et la colonne « Objets » devient « Quantité ». Les liens vers la Carte s’ouvrent filtrés sur cet objet. Le choix n’est pas enregistré ; il est gardé au retour de la Carte et oublié en ouvrant un autre écran.
- **Par rangement, lieux sans contenu visible** (remplacé par le lot 35) : une station, un vaisseau ou un conteneur qui ne montre plus rien avec les filtres quitte la liste. Sa valeur reste comptée dans le total et les blocs, et une ligne donne le nombre et la valeur des rangements masqués, avec « Afficher ». Une recherche par nom de rangement le trouve toujours. Un vaisseau dont la catégorie est demandée reste affiché. Un vaisseau ou un conteneur réellement vide reste dans le hangar : c’est un objet possédé.
- **Par rangement, « Structures de joueurs »** : interrupteur désactivé au départ, non enregistré. C’est un filtre : total, blocs et recherche ne comptent que ces lieux. « Renommer » et « Nom d’origine » sont sur la ligne de chaque structure de joueur (sur smartphone, en haut de la structure ouverte), avec les mêmes noms que la Carte. Les stations du jeu, les vaisseaux et les conteneurs gardent leur nom.
- **Historique, états** : liste à choix multiples (En cours, Entièrement exécuté, Annulé, Expiré). Un ordre clôturé dont CCP n’a pas donné le résultat n’apparaît que si tous les états sont cochés. L’export pour tableur suit ce choix et le nomme dans sa deuxième feuille.
