// Feedback: messages of the players with a title, answered by the administrator. Every signed-in player reads them.
// Texts come from other people: they are only ever written with textContent.
const feedback=(()=>{
 const kinds={idea:'Idée',problem:'Problème',question:'Question'},drafts=new Map()
 // Languages of the site. The administrator pastes one text for all of them: a line with [fr], [en]... alone opens each version.
 const codes=Object.keys(labels)
 function split(text,titled){
  const list=[],unknown=[];let stray=false,now=null
  for(const line of text.replace(/\r\n?/g,'\n').split('\n')){
   const mark=line.trim().match(/^\[\s*([a-z]{2,3}(?:[-_][a-z]{2,4})?)\s*\]$/i)?.[1].toLowerCase().replace('_','-')
   if(mark){const code=codes.find(c=>c.toLowerCase()===(mark==='zh'?'zh-cn':mark));if(code)list.push(now={code,lines:[]});else unknown.push(line.trim());if(code)continue}
   if(now)now.lines.push(line);else if(line.trim())stray=true
  }
  const versions=list.map(({code,lines})=>{
   const first=titled?lines.findIndex(l=>l.trim()):-1,title=titled?(lines[first]||'').trim():undefined
   return {code,...(titled?{title}:{}),text:lines.slice(first+1).join('\n').trim()}
  })
  return {versions,unknown,stray}
 }
 // What stops the text from being published, in words.
 function faults({versions,unknown,stray},titled){
  const out=[],size=x=>[...x].length,wrong=test=>versions.filter(test).map(v=>'['+v.code+']').join(' '),add=(name,where)=>{if(where)out.push(t(name)+' : '+where)}
  if(!versions.length)return out
  add('Code de langue inconnu',unknown.join(' '));if(stray)out.push(t('Du texte se trouve avant le premier code de langue.'))
  add('Langue présente deux fois',[...new Set(versions.filter((v,i)=>versions.findIndex(x=>x.code===v.code)!==i).map(v=>'['+v.code+']'))].join(' '))
  if(titled)add('Titre absent, ou de plus de 100 caractères',wrong(v=>!v.title||size(v.title)>100))
  add('Message absent, ou de plus de 2 000 caractères',wrong(v=>!v.text||size(v.text)>2000));return out
 }
 // Preview under the text of the administrator. Gives the versions to send, null for an ordinary message, false when it cannot be sent.
 let looked=null
 function preview(box,text,titled){
  box.replaceChildren();box.hidden=true;if(!profile?.admin)return null
  const found=split(text,titled),bad=faults(found,titled),{versions,unknown}=found
  if(!versions.length){if(unknown.length){box.hidden=false;node(box,'p',t('Code de langue inconnu')+' : '+unknown.join(' ')).className='warning'}return null}
  box.hidden=false;const have=new Set(versions.map(v=>v.code)),missing=codes.filter(c=>!have.has(c))
  node(box,'p',t('Langues trouvées')+' : '+count(have.size)+' / '+count(codes.length)+(missing.length?' · '+t('Absentes')+' : '+missing.map(c=>labels[c]).join(', ')+'. '+t('Ces joueurs verront la version anglaise ou, sans elle, l’originale.'):''))
  for(const x of bad)node(box,'p',x).className='warning'
  const now=versions.find(v=>v.code===looked)||versions[0],row=node(box,'div','');row.className='row';row.setAttribute('role','group');row.setAttribute('aria-label',t('Aperçu par langue'))
  for(const v of versions){const b=node(row,'button',labels[v.code]+(v===versions[0]?' · '+t('original'):''),()=>{looked=v.code;preview(box,text,titled);box.querySelector('[aria-pressed=true]')?.focus()});b.type='button';b.className='secondary';b.setAttribute('aria-pressed',String(v===now))}
  const shown=node(box,'div','');shown.className='shown';shown.lang=now.code;if(titled)node(shown,'h3',now.title||'—');node(shown,'p',now.text||'—').className='words'
  return bad.length?false:versions
 }
 // Thumbs: totals for everybody, a vote on the messages of others only. The figures change at once and come back if the site refuses.
 const thumb='M5 7v7H2V7zM5 7.6 8 2c1.3 0 2.1.9 1.8 2.2L9.3 6.4h3.4c1 0 1.7.9 1.5 1.9l-.9 4.3c-.2.8-.9 1.4-1.7 1.4H5'
 function votes(box,x,answer,topic){
  const row=node(box,'div','');row.className='votes'
  const draw=()=>[true,false].forEach((up,i)=>{
   const el=row.children[i],n=x.votes[i],name=t(up?'J’aime':'Je n’aime pas');el.lastChild.textContent=count(n);el.title=name;el.setAttribute('aria-label',name+' : '+count(n));if(!x.mine)el.setAttribute('aria-pressed',String(x.votes[2]===up))
  })
  for(const up of [true,false]){
   const el=node(row,x.mine?'span':'button',''),make=name=>document.createElementNS('http://www.w3.org/2000/svg',name),svg=make('svg'),line=make('path');svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('aria-hidden','true');line.setAttribute('d',thumb);svg.append(line);el.append(svg);node(el,'span','');el.className=up?'up':'down'
   if(x.mine){el.setAttribute('role','img');continue}
   el.type='button';el.onclick=async()=>{
    if(x.sending)return
    const old=x.votes,now=old[2]===up?null:up;x.sending=true;x.votes=[old[0]-(old[2]===true)+(now===true),old[1]-(old[2]===false)+(now===false),now];draw()
    try{await api('feedback-vote',{id:x.id,answer,up:now})}catch(e){x.votes=old;draw();if(profile)say(topic,()=>errorText(e),'bad')}
    x.sending=false
   }
  }
  draw()
 }
 // The title and the text of a message in the reader's language, with the original one click away.
 function original(box,x,title,words){
  if(!x.original)return
  let on=false;const b=node(box,'button',t('Voir l’original'),()=>{on=!on;const now=on?x.original:x;if(title)title.textContent=now.title;words.textContent=now.text;b.textContent=t(on?'Voir la traduction':'Voir l’original')});b.type='button';b.className='link'
 }
 let readIn=null
 let topics=null,next=null,name=null,reading=false,failed=false,unread=0,open=null,named=false,checked=0
 const allowed=()=>!!profile?.feedback
 function badge(){
  for(const el of document.querySelectorAll('[data-unread]')){el.dataset.unread=unread?count(unread):'';el.title=unread?t('Messages non lus')+' : '+count(unread):''}
 }
 // Number of answers or messages not read yet. A failure is silent: the list says more.
 async function check(){if(!allowed())return;try{const d=await api('feedback-news');if(profile){unread=d.unread||0;badge()}}catch{}}
 async function load(more){
  const tongue=lang,d=await api('feedback',{from:more?next:0,size:pages.size(),lang:tongue});if(!profile)return
  // A message written meanwhile moves the pages: never twice the same one.
  topics=more?[...topics,...d.topics.filter(x=>!topics.some(y=>y.id===x.id))]:d.topics;next=d.next;name=d.name
  readIn=tongue;if(!more){unread=0;badge()}
 }
 // One notice, always next to what the player has just done: the top of the page is out of sight on a phone.
 // where: "form" beside its button, "new" in place of the form, a topic, {row} where a deleted topic was, "end" after the list.
 let note=null
 function say(where,text,cls=''){note={where,text,cls,fresh:cls!=='wait'};place()}
 function place(){
  const el=$('feedbackSaid'),box=$('feedbackList');el.hidden=!note
  if(!note){box.before(el);return}
  el.textContent=note.text();el.className=note.cls
  const {where}=note,topic=[...box.querySelectorAll('.topic')].find(x=>x.dataset.id===String(where))
  if(where==='form')$('feedbackSend').after(el);else if(topic)topic.append(el);else if(where==='end')box.append(el);else if(where.row!=null&&box.children[where.row])box.children[where.row].before(el);else box.before(el)
  // Once the page has its final shape. The same message twice must be heard twice.
  if(!note.fresh||busy)return
  note.fresh=false;const {top,bottom}=el.getBoundingClientRect();if(top<110||bottom>innerHeight-110)el.scrollIntoView({block:'center'})
 }
 // fn does the work, done says it, at then. Once the work is done, a list that cannot be read again is not a failure of the work.
 const act=(where,fn,done,then=where)=>run(async()=>{
  say(where,()=>t('En cours…'),'wait')
  try{await fn()}catch(e){if(!profile)throw e;say(where,()=>errorText(e),'bad');if(e.reason!=='feedback_gone')return}
  if(note.cls!=='bad')say(then,()=>t(done))
  try{await load()}catch(e){if(!profile)throw e}
 })
 function author(box,x){
  const p=node(box,'p','');p.className='by';node(p,'b',x.admin?t('Administrateur'):x.name||t('Joueur')).className=x.admin?'official':''
  p.append(' · '+moment(x.at)+(x.mine?' · '+t('Vous'):''));return p
 }
 function remove(box,x,answer,topic){
  const b=node(box,'button',t('Supprimer'),async()=>{if(await ask(t(answer?'Supprimer cette réponse ? Cette action est définitive.':'Supprimer ce message et ses réponses ? Cette action est définitive.'),{danger:true}))act(topic,()=>api('feedback-delete',{id:x.id,answer}),answer?'Réponse supprimée.':'Message supprimé.',answer?topic:{row:topics.findIndex(y=>y.id===topic)})});b.type='button';b.className='link'
 }
 // The notice leaves the list before it is emptied, or it would be lost with it.
 function list(){$('feedbackList').before($('feedbackSaid'));fill();place()}
 function fill(){
  const box=$('feedbackList');box.replaceChildren()
  if(!topics){node(box,'p',t(failed?'Connexion impossible':'En cours…'));return}
  if(!topics.length)node(box,'p',t('Aucun message pour le moment. Écrivez le premier.')).className='none'
  for(const x of topics){
   const el=node(box,'article','');el.className='topic';el.dataset.id=x.id;const head=node(el,'div','');head.className='row';const title=node(head,'h3',x.title);node(head,'span',t(kinds[x.kind]||x.kind)).className='kind '+x.kind;if(x.posts.some(o=>o.admin))node(head,'span',t('Répondu')).className='kind done'
   const by=author(el,x),words=node(el,'p',x.text);words.className='words';original(by,x,title,words);votes(el,x,false,x.id)
   for(const o of x.posts){const post=node(el,'div','');post.className='post'+(o.admin?' official':'');const by=author(post,o),words=node(post,'p',o.text);words.className='words';original(by,o,null,words);votes(post,o,true,x.id);if(o.mine||profile.admin)remove(by,o,true,x.id)}
   if(!x.mine&&!profile.admin)continue
   const tools=node(el,'div','');tools.className='row tools'
   if(open===x.id){
    const area=node(el,'textarea','');if(!profile.admin)area.maxLength=2000;area.rows=4;area.value=drafts.get(x.id)||'';area.setAttribute('aria-label',t('Votre réponse'));el.insertBefore(area,tools)
    const seen=node(el,'div','');seen.className='preview';el.insertBefore(seen,tools)
    let versions;const look=()=>{versions=preview(seen,area.value,false);const long=profile.admin&&!versions&&[...area.value.trim()].length>2000;send.disabled=versions===false||long}
    area.oninput=()=>{drafts.set(x.id,area.value);look()}
    node(tools,'button',t('Annuler'),()=>{open=null;list()}).type='button'
    const send=node(tools,'button',t('Envoyer'),()=>{if(area.value.trim().length<3){area.focus();return}act(x.id,async()=>{await api('feedback-write',{topic:x.id,...(versions?{versions}:{text:area.value})});drafts.delete(x.id);open=null},'Merci ! Votre réponse est publiée.')});send.type='button';send.className='send';look()
   }else node(tools,'button',t('Répondre'),()=>{open=x.id;note=null;list();$('feedbackList').querySelector('textarea').focus()}).type='button'
   remove(tools,x,false,x.id)
  }
  const read=more=>run(async()=>{try{await load(more);note=null}catch(e){if(!profile)throw e;say('end',()=>errorText(e),'bad')}})
  pages.bar(node(box,'div',''),next!=null||topics.length>10,next!=null?[[t('Afficher plus'),()=>read(true)]]:[],()=>read())
 }
 // Versions ready to send, null for an ordinary message, false when something is missing.
 let ready=null
 function form(){
  const master=profile.admin,select=$('feedbackKind'),kind=select.value
  select.replaceChildren(...Object.entries(kinds).map(([k,v])=>new Option(t(v),k)));select.value=kind||'idea'
  $('feedbackNameField').hidden=master||!!name&&!named;
  // A hidden required field would block the whole form without a word.
  $('feedbackName').required=!$('feedbackNameField').hidden;$('feedbackAs').hidden=master||!name||named;$('feedbackAs').replaceChildren(t('Vous écrivez sous le nom')+' ')
  if(name){node($('feedbackAs'),'b',name);const b=node($('feedbackAs'),'button',t('Modifier'),()=>{named=true;$('feedbackName').value=name;form();$('feedbackName').focus()});b.type='button';b.className='link'}
  // A text in several languages holds its titles: the field above steps aside.
  const text=$('feedbackText'),size=[...text.value].length,title=$('feedbackTitle')
  if(master)text.removeAttribute('maxlength');else text.maxLength=2000
  $('feedbackMarks').hidden=!master;if(!$('feedbackLooks').contains(document.activeElement)||!master)ready=preview($('feedbackLooks'),text.value,true)
  title.required=!ready&&ready!==false;title.closest('label').hidden=!title.required
  $('feedbackSend').querySelector('button').disabled=ready===false||ready===null&&size>2000;$('feedbackLeft').textContent=ready===null?count(size)+' / '+count(2000):''
 }
 function show(){
  if(!allowed())return
  form();if(topics&&readIn!==lang&&!reading)topics=null
  list()
  if(!topics&&!reading&&!failed){reading=true;load().then(()=>{if(screen==='feedback')show()},()=>{failed=true;if(profile&&screen==='feedback')list()}).finally(()=>{reading=false})}
 }
 document.addEventListener('DOMContentLoaded',()=>{
  $('feedbackText').oninput=form
  $('feedbackNew').ontoggle=()=>{if($('feedbackNew').open&&!busy&&note?.where!=='form'){note=null;place()}}
  $('feedbackForm').onsubmit=e=>{
   e.preventDefault()
   act('form',async()=>{
    if(!profile.admin&&(named||!name)){name=(await api('feedback-name',{name:$('feedbackName').value})).name;named=false}
    await api('feedback-write',{kind:$('feedbackKind').value,...(ready?{versions:ready}:{title:$('feedbackTitle').value,text:$('feedbackText').value})})
    $('feedbackTitle').value=$('feedbackText').value='';$('feedbackNew').open=false
   },'Merci ! Votre message est publié.','new')
  }
 })
 // Asked once, then every ten minutes at most while the player moves between screens.
 function frame(){$('goFeedback').hidden=!allowed();badge();if(allowed()&&Date.now()-checked>600000){checked=Date.now();check()}}
 return {show,frame,badge,allowed,
  // Read again each time the screen opens.
  entered(){if(screen==='feedback'&&!reading)topics=null;failed=false;open=note=null},
  clear(){topics=next=name=open=note=null;place();unread=checked=0;named=failed=false;drafts.clear();$('feedbackList').replaceChildren();$('feedbackForm').reset();$('feedbackLooks').replaceChildren();ready=looked=readIn=null;$('feedbackNew').open=false;$('feedbackAs').replaceChildren();badge()}}
})()
