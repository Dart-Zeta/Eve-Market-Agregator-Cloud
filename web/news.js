// What changed for the players, latest release first. Simple words, nothing about the administration.
// Add an entry at each release, with the same number as "release" in lib/config.js, and its texts in every language.
// "list" holds what EMA can do, "look" what only changes the interface and its ease of use.
const releases=[
 {id:44,at:'2027-01-02T16:12:00Z',list:[
  '« Conseils » lit maintenant les prix de tous vos ordres, en commençant par ceux que vous affichez. Avant, les achats pouvaient manquer quand vous aviez beaucoup d’ordres.',
  'Dans « Conseils », un filtre « À faire » permet de choisir les conseils à afficher.',
  'Sur ordinateur, la « Carte » relie aussi un objet à tous ses lieux quand vous le choisissez dans « Nom de l’objet », ou quand vous ouvrez un lieu puis cliquez sur un objet de sa liste.'],look:[
  'Dans « Conseils », le nouveau prix a une icône de copie, et le bouton indique « Copié » après le clic.',
  'Sur smartphone, les boutons de copie ont disparu : ils ne servent que sur l’ordinateur où vous jouez.']},
 {id:43,at:'2027-01-02T14:50:00Z',list:[
  'Nouvel écran « Conseils », en bêta, dans le menu des ordres. EMA compare chacun de vos ordres au meilleur prix des autres joueurs dans la même station et vous dit s’il faut baisser le prix, le monter ou ne pas suivre. Un point d’information explique chaque conseil.',
  'Sur ordinateur, la recherche libre de la « Carte » relie maintenant jusqu’à 8 objets à leurs lieux de stockage, au lieu de 4. Chaque objet a un numéro, repris sur la carte et dans la liste des lieux.'],look:[
  'Dans « Bénéfice par objet », le gain sur l’achat est affiché sans décimales, et la case reste vide quand l’achat est inconnu. Un coût de moins de 1 ISK s’affiche avec ses décimales.',
  '« Par rangement » n’est plus en bêta.']},
 {id:42,at:'2026-12-29T13:45:00Z',list:[
  'Dans « Bénéfice par objet », ouvrez un objet pour voir le calcul du bénéfice pour une unité. Chaque chiffre en bleu explique d’où il vient : vos achats et l’évolution de leur prix moyen, vos ventes une par une, et vos frais.'],look:[
  'Dans « Bénéfice par objet », le pourcentage est maintenant calculé sur votre prix d’achat moyen : +8 % sur l’achat veut dire que 100 ISK d’achat vous ont rapporté 8 ISK, une fois les frais payés.',
  'Sur smartphone, « Par rangement » a maintenant son bouton dans la barre du bas, à côté de « Stock ».']},
 {id:41,at:'2026-12-29T09:30:00Z',list:[
  'Sur ordinateur, la « Carte » a une recherche libre par nom d’objet. De 1 à 4 objets trouvés, leurs images apparaissent sur les côtés et des lignes de couleur les relient à tous leurs lieux de stockage. Cliquez sur une image pour ne garder que cet objet.']},
 {id:40,at:'2026-12-29T09:00:00Z',list:[
  'Dans « Par rangement », la vue en images a un bouton « Retour » toujours visible : il ramène à ce que vous regardiez juste avant, comme le bouton de retour du navigateur ou du téléphone.'],look:[
  '« Par rangement » s’ouvre maintenant en images. La liste reste disponible avec « Liste », et votre choix est gardé dans ce navigateur.']},
 {id:39,at:'2026-12-29T07:30:00Z',list:[
  '« Par rangement » peut s’afficher en images : vos stations, vos vaisseaux, vos conteneurs et leur contenu avec les images du jeu. Choisissez « Images » à côté de « Liste ». Un clic sur un objet montre tous les endroits où il se trouve.'],look:[
  'Dans « Valorisation », le gain latent est plus juste pour les joueurs inscrits récemment : leurs frais étaient sous-estimés.']},
 {id:38,at:'2026-12-28T17:00:00Z',list:[
  'Nouvel écran « Bénéfice par objet » (Beta) dans les Finances : ce que chaque objet vendu vous a vraiment rapporté, après son coût d’achat et ses frais. Les points d’information expliquent le calcul.',
  'Un canal de discussion réunit les joueurs dans EVE Online : « EMA cloud ». Son nom est en bas de page et dans « À propos ».',
  'L’heure du jeu (EVE Time) est affichée en haut de la page.'],look:[
  'Dans « Ordres en cours », le titre de la colonne annonce aussi le prix minimum, et le pourcentage d’achat connu n’est plus affiché.']},
 {id:37,at:'2026-12-28T15:00:00Z',list:[
  'Dans « Ordres en cours », chaque vente indique son prix minimum pour ne pas perdre d’argent, frais et taxe compris. Le point d’information explique le calcul.'],look:[
  'Dans « Ordres en cours » et « Historique », le trait en trop sous les quantités a disparu, et les titres « Restant / Initial » et « Exécuté / Initial » prennent une majuscule.']},
 {id:36,at:'2026-12-28T14:00:00Z',look:[
  'Avec un filtre de catégorie, « Par rangement » n’affiche plus que les vaisseaux et conteneurs qui contiennent les objets choisis. Sans ce filtre, tous sont affichés, même vides.']},
 {id:35,at:'2026-12-28T13:00:00Z',list:[
  'Dans l’« Analyse du stock », cliquez sur un objet de la liste : les blocs au-dessus montrent quels personnages le détiennent et dans quels lieux.',
  'Dans « Par rangement », l’interrupteur « Structures de joueurs » ne garde que ces lieux, et vous pouvez leur donner un nom directement dans la liste.',
  'Dans « Historique », le filtre « État » accepte plusieurs choix.'],look:[
  '« Par rangement » ne montre plus les vaisseaux et conteneurs qui n’ont rien à afficher avec vos filtres. Leur valeur reste comptée, et une ligne indique leur nombre.']},
 {id:34,at:'2026-12-28T12:30:00Z',list:[
  'Dans le menu, « Feedback » indique le nombre de messages que vous n’avez pas encore lus. Si vous n’avez jamais ouvert cet écran, tous les messages sont comptés.',
  'Dans « Par rangement », les modules montés sur les vaisseaux sont masqués au départ. L’interrupteur « Modules montés » les affiche. La valeur des vaisseaux les comprend toujours.'],look:[
  '« Par rangement » montre quatre blocs avec leur valeur : vaisseaux, conteneurs de transport, conteneurs de station et hangar. Cliquez dessus pour filtrer. Un conteneur rangé dans un vaisseau compte avec ce vaisseau.']},
 {id:33,at:'2026-12-28T12:00:00Z',list:[
  '« Historique » et « Mes stocks » ont un bouton « Exporter (tableur) » : toutes les lignes gardées par vos filtres, dans un fichier pour Excel, LibreOffice ou Google Sheets.',
  '« Par rangement » indique la nature de chaque rangement : vaisseau, conteneur de transport ou conteneur de station. Un nouveau filtre permet d’en choisir un ou plusieurs.',
  'Dans Feedback, donnez votre avis sur chaque message avec un pouce haut ou bas. Seuls les totaux sont affichés.'],look:[
  '« Ordres en cours » affiche le prix du concurrent le moins cher et son écart en % : en rouge avec un − s’il vend moins cher que vous. Le point d’information de la colonne explique chaque cas.',
  'Dans « Mes stocks » et la Valorisation, « Blocs affichés » s’appelle maintenant « Catégories affichées ».']},
 {id:32,at:'2026-12-28T10:00:00Z',list:[
  '« Ordres en cours » montre l’écart entre votre prix de vente et le concurrent le moins cher de la station, en rouge si vous êtes dépassé. « Dépassés seulement » n’affiche que ces ordres. Les prix sont lus à chaque import.',
  'Nouvel écran « Par rangement (Beta) » dans le menu Stock : vos objets par station, puis par vaisseau ou conteneur, avec une recherche par nom d’objet ou de rangement. Il se remplit au prochain import.'],
  look:['Dans la Valorisation, la valeur du stock et l’effet des prix sont sur un seul graphique.']},
 {id:31,at:'2026-12-27T23:15:00Z',list:[
  'Un compte EVE contient 3 personnages au plus : EMA en tient compte à l’ajout. Dans « Comptes EVE », « Changer de compte » déplace un personnage mal classé, avec tout son historique.']},
 {id:30,at:'2026-12-27T22:30:00Z',list:[
  'Si CCP refuse l’accès à un personnage, un message le dit sur tous les écrans, avec un bouton pour le renouveler. EMA réessaie aussi chaque jour pendant une semaine.',
  '« À propos » contient un lien vers la présentation d’EMA Cloud sur le forum EVE Online.']},
 {id:29,at:'2026-12-27T17:30:00Z',look:[
  'L’Analyse du stock prend des couleurs : une par personnage, et pour les catégories et les hubs les mêmes que dans « Mes stocks » et la Valorisation.',
  'La Valorisation n’est plus en bêta.']},
 {id:28,at:'2026-12-27T17:00:00Z',list:[
  'Sur la Carte, vous pouvez donner le nom de votre choix à une structure de joueur. Ce nom vous est personnel et s’affiche sur tous les écrans.',
  'Dans la Valorisation, choisissez les blocs de catégories et de lieux à afficher. Ce choix est propre à cet écran et ne filtre rien.',
  'Les filtres Catégorie, Type d’objet, Méta-groupe et Hub de la Valorisation sont de nouveau lisibles.'],look:[
  'L’Analyse du stock place les personnages à gauche, les catégories et les lieux à droite. La durée d’écoulement et les objets sans vente n’y figurent plus.']},
 {id:27,at:'2026-12-27T15:35:00Z',list:[
  'Dans l’Analyse du stock, cliquez sur les noms du tableau pour choisir un ou plusieurs personnages. Les chiffres et le détail suivent ce choix.',
  'Un clic sur le nombre de lieux d’un personnage ouvre la Carte sur tous ses lieux. Un clic sur un lieu zoome sur sa station.',
  'La Valorisation montre toutes vos catégories, de la plus grande valeur à la plus petite. Le choix des blocs, devenu inutile, y a disparu.'],look:[
  'Dans « Mes stocks », la liste des blocs affichés ne contient plus que des catégories. Le total reste toujours visible.']},
 {id:26,at:'2026-12-27T15:00:00Z',list:[
  'Vous pouvez choisir plusieurs personnages à la fois, sur tous les écrans.',
  'La Valorisation a un bandeau de blocs pour les hubs principaux, et les mêmes filtres que « Mes stocks ».',
  'Dans l’Analyse du stock, un clic sur un lieu ouvre la Carte avec tous les lieux du personnage.',
  'Le gain latent ne retire plus les frais de courtage des objets déjà en vente, car ils sont déjà payés.',
  'Les anciens objets que CCP ne publie plus retrouvent leur nom et leur catégorie, à la place de « #System ».'],look:[
  'Toutes les listes affichent 10 lignes, avec le choix de 50 ou 100. Ce choix est le même partout.',
  'L’Analyse du stock n’est plus en bêta.']},
 {id:25,at:'2026-12-27T14:30:00Z',list:[
  'Nouvel écran « Analyse du stock », en bêta : comparez ce que possède chaque personnage, ce qui est en vente, et le temps nécessaire pour tout vendre.',
  'La Valorisation propose aussi le prix d’Amarr et affiche, pour chaque objet, sa station et son spread avec Jita.',
  'Les blocs de catégories et le filtre Hub de la Valorisation s’appliquent à tout l’écran, courbes comprises.'],look:[
  'Un petit « i » explique les notions difficiles, avec un exemple, sur les écrans de stock, de finances et de synthèse.',
  'Le bouton pour copier le nom est à droite de chaque objet, sur tous les écrans, y compris sur smartphone.',
  'L’effet des quantités n’est plus affiché dans la Valorisation.']},
 {id:24,at:'2026-12-27T11:33:00Z',list:[
  'Nouvel écran « Valorisation », en bêta, dans le menu Stock : la valeur de votre stock jour après jour, au prix de Jita ou au prix du marché local.',
  'Il sépare l’effet des prix de celui des quantités, estime le gain latent et montre l’écart entre le marché local et Jita.',
  'EMA lit les prix du marché une fois par jour, avec l’import. L’historique par objet commence donc à votre prochain import.',
  'Cette partie est en bêta. Trouver les méthodes de valorisation les plus justes demandera peut-être du temps : les chiffres et les règles peuvent encore changer. Vos retours sont les bienvenus dans « Feedback ».']},
 {id:23,at:'2026-12-27T08:50:00Z',look:[
  'EMA est maintenant disponible en polonais, dans le choix de la langue.']},
 {id:22,at:'2026-12-27T08:30:00Z',list:[
  'Dans Feedback, le bouton « Publier » fonctionne aussi pour l’administrateur et à partir du deuxième message d’un joueur.'],look:[
  'Feedback confirme chaque message, réponse ou suppression. En cas d’échec, l’erreur s’affiche à côté du bouton et votre texte est gardé.',
  'Le bouton « Menu », à côté du titre, masque le menu de gauche pour laisser plus de place, par exemple sur une tablette.']},
 {id:21,at:'2026-12-26T21:30:00Z',list:[
  'La prévision propose une troisième méthode, « Combinée », qui tient compte de l’âge de vos ordres et des objets jamais vendus.',
  'Sa fourchette est calculée par tirages au sort : 9 chances sur 10 de faire au moins aussi bien que le montant prudent.',
  'Le bouton « Conseil » de la Prévision indique la méthode qui vous convient et ce que montrent vos ventes.',
  'Le menu « Feedback » permet d’écrire une idée, un problème ou une question. L’administrateur y répond.']},
 {id:20,at:'2026-12-26T17:50:00Z',look:[
  'Le choix de la langue revient à droite de l’écran, à côté du fuseau horaire.',
  'Sans vente aujourd’hui, la Synthèse affiche directement tout l’historique.',
  'La Trésorerie s’ouvre par semaine.',
  'Le Palmarès est plus simple : les totaux sont retirés, les filtres restent.',
  'Les nouveautés distinguent les fonctions de l’interface.']},
 {id:19,at:'2026-12-26T10:00:00Z',list:[
  'La prévision propose deux méthodes séparées : vos ventes ou le marché. Un interrupteur permet de choisir.',
  'EMA compte les fonctions utilisées, sans aucun nom, pour savoir lesquelles améliorer. Le détail est dans « Confidentialité ».']},
 {id:18,at:'2026-12-25T16:45:00Z',list:[
  'Vous pouvez choisir votre fuseau horaire, à côté de la langue.',
  'La prévision s’aide des volumes du marché pour les objets que vous avez peu ou pas vendus.',
  'Se connecter ne lance plus d’import. Cliquez sur « Import des données » quand vous voulez mettre à jour.',
  'La page « Nouveautés » du menu liste les évolutions d’EMA.']},
 {id:17,at:'2026-12-24T10:49:00Z',look:[
  'Le Palmarès met vos trois premiers clients et objets sur un podium.',
  'Les ventes et les achats sont mieux nommés en anglais, en allemand et en chinois.']},
 {id:16,at:'2026-12-24T10:10:00Z',list:['Nouvel écran Palmarès : vos meilleurs clients et vos objets les plus vendus.']},
 {id:15,at:'2026-12-24T09:34:00Z',look:[
  'Les ordres en cours affichent d’abord ceux qui viennent d’être exécutés.',
  'La Trésorerie réunit le solde, les encaissements et les dépenses sur un seul graphique.']}
]
const news=(()=>{
 const first=18,most=8
 // Without a release read yet, the list starts at the previous sign-in. The release that brought this list is new for everyone.
 const unread=()=>!profile||demo?[]:releases.filter(r=>profile.news!=null?r.id>profile.news:r.id>=first||Date.parse(r.at)>(profile.since||0))
 const kinds=[['list','Fonctions'],['look','Interface et ergonomie']]
 function draw(box,list,limit=Infinity){
  box.replaceChildren();const days=new Map()
  for(const r of list)for(const [kind] of kinds)for(const text of r[kind]||[]){
   if(limit--<=0)break
   const day=zone.date(r.at,{year:'numeric',month:'long',day:'numeric'})
   if(!days.has(day))days.set(day,{list:[],look:[]})
   days.get(day)[kind].push(text)
  }
  for(const [day,found] of days){
   node(box,'h3',day)
   for(const [kind,name] of kinds)if(found[kind].length){node(box,'h4',t(name));const ul=node(box,'ul','');for(const text of found[kind])node(ul,'li',t(text))}
  }
 }
 // A failure only shows the window again at the next visit.
 function read(){if(!unread().length)return;profile.news=releases[0].id;api('news',{last:releases[0].id}).catch(()=>{})}
 // On the computer view only, and never over another window, an import or an error.
 function offer(){
  const list=unread()
  if(!list.length||phone.on()||importing||screen==='news'||document.querySelector('dialog[open]')||$('status').className)return
  draw($('newsLatest'),list,most);$('newsBox').showModal()
 }
 document.addEventListener('DOMContentLoaded',()=>{
  $('newsBox').onclose=read
  $('newsOk').onclick=()=>$('newsBox').close()
  $('newsAll').onclick=()=>{$('newsBox').close();location.hash='news';scrollTo(0,0)}
 })
 return {offer,unread,show(){draw($('newsScreen'),releases);read()},clear(){if($('newsBox').open){$('newsBox').onclose=null;$('newsBox').close();$('newsBox').onclose=read}$('newsLatest').replaceChildren()}}
})()
