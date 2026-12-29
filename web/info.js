// Information points: a small "i" beside a notion that needs its logic understood. A click opens a short explanation with an example.
// The examples are invented and always the same: never the player's own figures. [title, explanation, example]
const info=(()=>{
 const notes={
  span:['Évolution sur','La période ne change pas votre stock, qui est celui du dernier import. Elle montre comment sa valeur a changé depuis le début de la période.','Exemple : sur 30 jours, la valeur passe de 2 à 2,5 milliards. Une partie vient des prix, une autre de vos achats et de vos ventes.'],
  price:['Choix du prix','EMA prend l’ordre de vente le moins cher : à Jita, à Amarr, ou dans la station où se trouve l’objet. Sans vendeur ou avec un prix anormal, le prix de Jita le remplace.','Exemple : un Vexor est vendu 15 M à Jita, 15,5 M à Amarr et 17 M à Rens. Pour un Vexor rangé à Rens, le marché local donne 17 M.'],
  effect:['Effet des prix','Ce que la variation des prix a fait gagner ou perdre au stock que vous aviez déjà. Vos achats et vos ventes changent aussi la valeur du stock, mais ils ne comptent pas ici.','Exemple : vous avez 10 Vexor et leur prix passe de 15 à 16 M. L’effet des prix est de +10 M.'],
  gain:['Gain latent','Ce que vous gagneriez en vendant tout au prix choisi, après frais et taxes, par rapport à votre prix d’achat moyen. Rien n’est gagné tant que l’objet n’est pas vendu. Un objet dont EMA ne connaît pas l’achat n’est pas compté. Pour un objet déjà en vente, les frais de courtage sont déjà payés : ils ne sont pas retirés une deuxième fois.','Exemple : un objet acheté 100 M vaut 120 M. Avec 6 M de frais et taxes, le gain latent est de 14 M.'],
  spread:['Spread','La différence de prix avec Jita, en pourcentage. En vue « Marché local », c’est le prix de la station comparé à Jita. Dans les deux autres vues, c’est le prix d’Amarr comparé à Jita. Le signe ⚠ prévient quand il n’y a qu’un ou deux vendeurs : ce prix est peu fiable et ne compte pas dans le total.','Exemple : 110 M sur place et 100 M à Jita donnent un spread de +10 %.'],
  behind:['Prix concurrent','Le prix le plus bas des autres joueurs pour le même objet dans la même station, et son écart avec votre prix. En rouge avec un − : un joueur vend moins cher que vous. En couleur normale avec un + : vous êtes le moins cher, et c’est le prix du suivant. 0 % : le même prix. « Aucun concurrent » : vous êtes seul à vendre. Un tiret « — » : c’est un achat, le prix n’est pas encore lu ou CCP ne donne pas les prix de cette structure. Vos autres personnages ne sont pas des concurrents.','Exemple : vous vendez à 100 M. Un concurrent à 95 M s’affiche 95 M et −5 %. S’il est à 110 M, vous lisez 110 M et +10 %.'],
  least:['Prix de vente minimum',['C’est le prix sous lequel une vente vous fait perdre de l’argent. Au minimum exact, vous ne gagnez rien et vous ne perdez rien.',
   'EMA part de votre prix d’achat moyen, tous personnages confondus, et y ajoute quatre frais :','• Frais de l’achat : ceux de vos ordres d’achat. Un achat immédiat n’en a pas.','• Frais déjà payés : ce que la mise en vente de cet ordre vous a coûté. Cet argent ne revient pas, même si vous annulez l’ordre.',
   '• Taxe de vente : prise par le jeu sur chaque vente.','• Un changement de prix : compté d’avance, à la moitié des frais de mise en vente, pour pouvoir suivre un concurrent une fois.',
   'Les taux sont ceux que le personnage a réellement payés sur 90 jours, sinon ceux de tous vos personnages. Sans frais connus, EMA prend les taux de base du jeu : 3 % de frais et 7,5 % de taxe. CCP ne dit pas à quel ordre correspond un frais : le minimum est donc une estimation.',
   '« ≈ » : EMA ne connaît l’achat que d’une partie de vos objets, et calcule avec cette partie. « — » : EMA n’a vu aucun achat de cet objet, ou c’est du PLEX. Le transport n’est pas compté.'],
   ['Exemple : un objet acheté 1 000 000 est en vente à 1 100 000.','Frais de l’achat (2 %) : + 20 000','Frais déjà payés (2 % de 1 100 000) : + 22 000','Total à récupérer : 1 042 000','Taxe de vente (3,4 %) et un changement de prix (1 %) : 4,4 % du prix de vente','Minimum : 1 042 000 ÷ 95,6 % = 1 089 958']],
  realised:['Bénéfice réalisé',['Ce que vos ventes vous ont vraiment rapporté pendant la période : ventes − coût d’achat − frais et taxes.',
   'Seuls les objets déjà vendus comptent. Vos ordres en cours et vos objets pas encore vendus ne sont pas comptés : ce n’est pas une prévision.','Pour une même période et les mêmes personnages, le total est le même que dans « Centres de profit ».'],
   'Exemple : vous achetez 10 objets et vous en vendez 4. Le calcul prend ces 4 objets, avec leur coût d’achat et leurs frais. Les 6 autres n’y sont pas.'],
  bought:['Coût d’achat',['Pour chaque vente, EMA prend votre prix d’achat moyen au moment de la vente et le multiplie par la quantité vendue.','• Achats successifs : chaque achat change la moyenne, selon sa quantité et son prix.',
   '• Une vente ne change pas la moyenne, et un achat fait plus tard ne change pas le coût des ventes déjà faites.','• Tous vos personnages sont réunis : un objet acheté par l’un et vendu par l’autre garde son coût.',
   '• Les achats faits avant la période choisie comptent aussi.','Les frais ne sont pas dans ce coût : ils ont leur propre colonne.'],
   ['Exemple : vous achetez 10 objets à 100, puis 10 à 120. Votre prix d’achat moyen est de 110.','Vous en vendez 5 à 130 : ventes 650, coût d’achat 5 × 110 = 550, donc 100 avant les frais.','Vous en achetez ensuite 15 à 130. Il en restait 15 à 110 : pour les prochaines ventes, la moyenne est de 120.','La vente déjà faite garde sa moyenne de 110.']],
  charged:['Frais et taxes',['Ce sont les montants que vous avez vraiment payés, lus dans le journal de CCP et comptés le jour du paiement.','• Taxe de vente : comptée sur l’objet vendu.','• Frais pour placer un ordre de vente ou d’achat : comptés sur l’objet de cet ordre.',
   '• Changements de prix : CCP ne dit pas de quel ordre il s’agit. EMA les partage donc entre les objets vendus par le même personnage, selon le montant de leurs ventes. Ce partage est une estimation.',
   '• Frais des objets non vendus pendant la période : ils sont sur la ligne « Frais sans vente ».','Quand l’achat d’une partie de vos ventes est inconnu, ces ventes et leur part des frais ne sont pas comptées.'],
   ['Exemple : un personnage a payé 1 000 000 pour des changements de prix. L’objet A fait 75 % de ses ventes et l’objet B 25 %.','L’objet A reçoit 750 000 de frais, et l’objet B 250 000.']],
  unseen:['Ventes sans achat connu',['EMA n’a pas vu l’achat de ces objets : butin, fabrication, contrat, échange entre joueurs ou achat trop ancien.','Sans coût d’achat, le bénéfice serait faux. Ces ventes ne sont donc pas comptées, et l’objet est à la fin de la liste avec « Achat inconnu ».',
   '« ≈ » : EMA n’a vu l’achat que d’une partie des objets vendus. Seule cette partie est comptée.'],'Exemple : vous vendez 10 objets, 6 achetés au marché et 4 trouvés dans un butin. Le calcul prend les 6 objets achetés.'],
  margin:['Gain sur l’achat','Le bénéfice divisé par le prix d’achat des objets vendus. Il dit ce que vous a rapporté l’argent mis à l’achat, une fois les frais payés.','Exemple : vous achetez un objet 100 M et il vous rapporte 20 M, une fois les frais payés. Le gain sur l’achat est de +20 %.'],
  shelf:['Valeur du stock rangé','Vos objets au prix moyen de CCP, là où ils se trouvent : hangar, vaisseau ou conteneur. La valeur d’un vaisseau ou d’un conteneur comprend son contenu. Les objets en vente n’y sont plus, donc ils ne comptent pas.','Exemple : un Orca de 1 milliard avec 200 M dans sa soute compte pour 1,2 milliard.'],
  onsale:['Part en vente','La part de la valeur de votre stock qui se trouve déjà dans vos ordres de vente.','Exemple : 400 M en vente pour un stock de 1 milliard donnent 40 %.'],
  net:['Gain net','Vos ventes, moins vos achats, moins les frais et taxes, sur la période choisie. Un objet acheté et pas encore vendu compte donc comme une dépense.','Exemple : 500 M de ventes, 300 M d’achats et 20 M de frais donnent un gain net de 180 M.'],
  worth:['Valeur nette','Tout ce que vous possédez : portefeuille, stock, objets en vente et ISK bloqué dans vos ordres d’achat.','Exemple : 1 milliard en portefeuille, 2 de stock et 0,5 bloqué dans des achats font 3,5 milliards.'],
  gap:['Écart non expliqué','La différence entre la valeur mesurée et ce qu’EMA peut expliquer. Elle apparaît quand CCP donne les données à des heures différentes ou quand un mouvement manque.','Exemple : vos avoirs baissent de 50 M et EMA retrouve 45 M de dépenses. L’écart est de 5 M.'],
  ready:['Disponible tout de suite','La part de vos avoirs qui est en ISK dans votre portefeuille. Le reste est dans le stock ou bloqué dans des ordres.','Exemple : 500 M en portefeuille pour 2 milliards d’avoirs donnent 25 %.'],
  locked:['ISK bloqué dans les achats','Quand vous placez un ordre d’achat, le jeu met de côté une partie de son montant. Cet argent est toujours à vous et revient si vous annulez l’ordre.','Exemple : un ordre d’achat de 100 M entièrement garanti retire 100 M du portefeuille jusqu’à l’achat ou l’annulation.'],
  cost:['Coût d’achat connu','La part de vos ventes pour laquelle EMA a vu l’achat. Le résultat ne compte que cette part. Elle augmente avec votre historique.','Exemple : sur 1 milliard de ventes, l’achat est connu pour 700 M. La part est de 70 %.'],
  yield:['Meilleur rendement','Le lieu ou le personnage qui gagne le plus par rapport à l’ISK qu’il immobilise, et pas celui qui gagne le plus au total.','Exemple : gagner 50 M avec 200 M immobilisés (25 %) est un meilleur rendement que 100 M avec 1 milliard (10 %).'],
  range:['Prudent, probable, favorable','Trois résultats possibles. Probable est le milieu. Prudent montre un résultat plus faible, favorable un résultat meilleur. Plus ils sont éloignés, moins la prévision est sûre.','Exemple : 300 M, 500 M et 800 M. Attendez-vous à environ 500 M, sans être surpris par 300 ou 800 M.'],
  chance:['Chance de vente','La part de l’ordre qui devrait être vendue dans la durée choisie, d’après vos ordres passés.','Exemple : un ordre de 100 M avec une chance de 30 % compte pour environ 30 M.']}
 let from=null
 // A long explanation is a list: one line each.
 const write=(id,x)=>Array.isArray(x)?$(id).replaceChildren(...x.map(v=>{const e=document.createElement('span');e.textContent=t(v).replace(/(\d) (?=\d{3}|%)/g,'$1\u202f');return e})):$(id).textContent=t(x)
 function show(key){
  const [title,text,example]=notes[key];$('infoTitle').textContent=t(title);write('infoText',text);write('infoExample',example)
  from=document.activeElement?.dataset?.about;$('infoBox').showModal();$('infoBox').scrollTop=0 // the browser scrolls to the button, at the bottom
 }
 function point(key){
  const b=document.createElement('button');b.type='button';b.className='info';b.textContent='i';b.dataset.about=key;b.title=t('Explication');b.setAttribute('aria-label',t('Explication')+' : '+t(notes[key][0]));b.setAttribute('aria-haspopup','dialog')
  b.onclick=e=>{e.stopPropagation();show(key)}
  return b
 }
 document.addEventListener('DOMContentLoaded',()=>{
  const box=$('infoBox');$('infoClose').onclick=()=>box.close();box.onclick=e=>{if(e.target===box)box.close()}
  // The screen may have been drawn again meanwhile: the focus goes back to the same point.
  box.onclose=()=>{if(from&&!document.activeElement?.dataset?.about)document.querySelector('.info[data-about="'+from+'"]')?.focus()}
 })
 // scan: the points written in the page, again when the language changes.
 return {point,notes,scan(){for(const e of document.querySelectorAll('[data-info]'))e.replaceChildren(point(e.dataset.info))}}
})()
