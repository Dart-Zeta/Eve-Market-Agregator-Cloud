// Feedback: messages of the players with a title, answered by the administrator. Every signed-in player reads them.
// Texts come from other people: they are only ever written with textContent.
const feedback=(()=>{
 const kinds={idea:'Idée',problem:'Problème',question:'Question'},drafts=new Map()
 let topics=null,next=null,name=null,reading=false,failed=false,unread=0,open=null,named=false,checked=0
 const allowed=()=>!!profile?.feedback
 function badge(){
  for(const el of document.querySelectorAll('[data-unread]')){el.dataset.unread=unread?count(unread):'';el.title=unread?t('Messages non lus')+' : '+count(unread):''}
 }
 // Number of answers or messages not read yet. A failure is silent: the list says more.
 async function check(){if(!allowed())return;try{const d=await api('feedback-news');if(profile){unread=d.unread||0;badge()}}catch{}}
 async function load(more){
  const d=await api('feedback',{from:more?next:0,size:pages.size()});if(!profile)return
  // A message written meanwhile moves the pages: never twice the same one.
  topics=more?[...topics,...d.topics.filter(x=>!topics.some(y=>y.id===x.id))]:d.topics;next=d.next;name=d.name
  if(!more){unread=0;badge()}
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
   const el=node(box,'article','');el.className='topic';el.dataset.id=x.id;const head=node(el,'div','');head.className='row';node(head,'h3',x.title);node(head,'span',t(kinds[x.kind]||x.kind)).className='kind '+x.kind;if(x.posts.some(o=>o.admin))node(head,'span',t('Répondu')).className='kind done'
   author(el,x);node(el,'p',x.text).className='words'
   for(const o of x.posts){const post=node(el,'div','');post.className='post'+(o.admin?' official':'');const by=author(post,o);node(post,'p',o.text).className='words';if(o.mine||profile.admin)remove(by,o,true,x.id)}
   if(!x.mine&&!profile.admin)continue
   const tools=node(el,'div','');tools.className='row tools'
   if(open===x.id){
    const area=node(el,'textarea','');area.maxLength=2000;area.rows=4;area.value=drafts.get(x.id)||'';area.setAttribute('aria-label',t('Votre réponse'));area.oninput=()=>drafts.set(x.id,area.value);el.insertBefore(area,tools)
    node(tools,'button',t('Annuler'),()=>{open=null;list()}).type='button'
    const send=node(tools,'button',t('Envoyer'),()=>{if(area.value.trim().length<3){area.focus();return}act(x.id,async()=>{await api('feedback-write',{topic:x.id,text:area.value});drafts.delete(x.id);open=null},'Merci ! Votre réponse est publiée.')});send.type='button';send.className='send'
   }else node(tools,'button',t('Répondre'),()=>{open=x.id;note=null;list();$('feedbackList').querySelector('textarea').focus()}).type='button'
   remove(tools,x,false,x.id)
  }
  const read=more=>run(async()=>{try{await load(more);note=null}catch(e){if(!profile)throw e;say('end',()=>errorText(e),'bad')}})
  pages.bar(node(box,'div',''),next!=null||topics.length>10,next!=null?[[t('Afficher plus'),()=>read(true)]]:[],()=>read())
 }
 function form(){
  const master=profile.admin,select=$('feedbackKind'),kind=select.value
  select.replaceChildren(...Object.entries(kinds).map(([k,v])=>new Option(t(v),k)));select.value=kind||'idea'
  $('feedbackNameField').hidden=master||!!name&&!named;
  // A hidden required field would block the whole form without a word.
  $('feedbackName').required=!$('feedbackNameField').hidden;$('feedbackAs').hidden=master||!name||named;$('feedbackAs').replaceChildren(t('Vous écrivez sous le nom')+' ')
  if(name){node($('feedbackAs'),'b',name);const b=node($('feedbackAs'),'button',t('Modifier'),()=>{named=true;$('feedbackName').value=name;form();$('feedbackName').focus()});b.type='button';b.className='link'}
  $('feedbackLeft').textContent=count([...$('feedbackText').value].length)+' / '+count(2000)
 }
 function show(){
  if(!allowed())return
  form();list()
  if(!topics&&!reading&&!failed){reading=true;load().then(()=>{if(screen==='feedback')show()},()=>{failed=true;if(profile&&screen==='feedback')list()}).finally(()=>{reading=false})}
 }
 document.addEventListener('DOMContentLoaded',()=>{
  $('feedbackText').oninput=form
  $('feedbackNew').ontoggle=()=>{if($('feedbackNew').open&&!busy&&note?.where!=='form'){note=null;place()}}
  $('feedbackForm').onsubmit=e=>{
   e.preventDefault()
   act('form',async()=>{
    if(!profile.admin&&(named||!name)){name=(await api('feedback-name',{name:$('feedbackName').value})).name;named=false}
    await api('feedback-write',{kind:$('feedbackKind').value,title:$('feedbackTitle').value,text:$('feedbackText').value})
    $('feedbackTitle').value=$('feedbackText').value='';$('feedbackNew').open=false
   },'Merci ! Votre message est publié.','new')
  }
 })
 // Asked once, then every ten minutes at most while the player moves between screens.
 function frame(){$('goFeedback').hidden=!allowed();badge();if(allowed()&&Date.now()-checked>600000){checked=Date.now();check()}}
 return {show,frame,badge,allowed,
  // Read again each time the screen opens.
  entered(){if(screen==='feedback'&&!reading)topics=null;failed=false;open=note=null},
  clear(){topics=next=name=open=note=null;place();unread=checked=0;named=failed=false;drafts.clear();$('feedbackList').replaceChildren();$('feedbackForm').reset();$('feedbackNew').open=false;$('feedbackAs').replaceChildren();badge()}}
})()
