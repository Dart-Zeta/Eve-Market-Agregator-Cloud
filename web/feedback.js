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
  const d=await api('feedback',{from:more?next:0});if(!profile)return
  // A message written meanwhile moves the pages: never twice the same one.
  topics=more?[...topics,...d.topics.filter(x=>!topics.some(y=>y.id===x.id))]:d.topics;next=d.next;name=d.name
  if(!more){unread=0;badge()}
 }
 const act=fn=>run(async()=>{await fn();await load()})
 function author(box,x){
  const p=node(box,'p','');p.className='by';node(p,'b',x.admin?t('Administrateur'):x.name||t('Joueur')).className=x.admin?'official':''
  p.append(' · '+moment(x.at)+(x.mine?' · '+t('Vous'):''));return p
 }
 function remove(box,x,answer){
  const b=node(box,'button',t('Supprimer'),async()=>{if(await ask(t(answer?'Supprimer cette réponse ? Cette action est définitive.':'Supprimer ce message et ses réponses ? Cette action est définitive.'),{danger:true}))act(()=>api('feedback-delete',{id:x.id,answer}))});b.type='button';b.className='link'
 }
 function list(){
  const box=$('feedbackList');box.replaceChildren()
  if(!topics){node(box,'p',t(failed?'Connexion impossible':'En cours…'));return}
  if(!topics.length)node(box,'p',t('Aucun message pour le moment. Écrivez le premier.')).className='none'
  for(const x of topics){
   const el=node(box,'article','');el.className='topic';const head=node(el,'div','');head.className='row';node(head,'h3',x.title);node(head,'span',t(kinds[x.kind]||x.kind)).className='kind '+x.kind;if(x.posts.some(o=>o.admin))node(head,'span',t('Répondu')).className='kind done'
   author(el,x);node(el,'p',x.text).className='words'
   for(const o of x.posts){const post=node(el,'div','');post.className='post'+(o.admin?' official':'');const by=author(post,o);node(post,'p',o.text).className='words';if(o.mine||profile.admin)remove(by,o,true)}
   if(!x.mine&&!profile.admin)continue
   const tools=node(el,'div','');tools.className='row tools'
   if(open===x.id){
    const area=node(el,'textarea','');area.maxLength=2000;area.rows=4;area.value=drafts.get(x.id)||'';area.setAttribute('aria-label',t('Votre réponse'));area.oninput=()=>drafts.set(x.id,area.value);el.insertBefore(area,tools)
    node(tools,'button',t('Annuler'),()=>{open=null;list()}).type='button'
    const send=node(tools,'button',t('Envoyer'),()=>{if(area.value.trim().length<3){area.focus();return}act(async()=>{await api('feedback-write',{topic:x.id,text:area.value});drafts.delete(x.id);open=null})});send.type='button';send.className='send'
   }else node(tools,'button',t('Répondre'),()=>{open=x.id;list();$('feedbackList').querySelector('textarea').focus()}).type='button'
   remove(tools,x,false)
  }
  if(next!=null)node(box,'button',t('Afficher plus'),()=>run(()=>load(true))).className='secondary wide'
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
  $('feedbackForm').onsubmit=e=>{
   e.preventDefault()
   act(async()=>{
    if(!profile.admin&&(named||!name)){name=(await api('feedback-name',{name:$('feedbackName').value})).name;named=false}
    await api('feedback-write',{kind:$('feedbackKind').value,title:$('feedbackTitle').value,text:$('feedbackText').value})
    $('feedbackTitle').value=$('feedbackText').value='';$('feedbackNew').open=false
   })
  }
 })
 // Asked once, then every ten minutes at most while the player moves between screens.
 function frame(){$('goFeedback').hidden=!allowed();badge();if(allowed()&&Date.now()-checked>600000){checked=Date.now();check()}}
 return {show,frame,badge,allowed,
  // Read again each time the screen opens.
  entered(){if(screen==='feedback'&&!reading)topics=null;failed=false;open=null},
  clear(){topics=next=name=open=null;unread=checked=0;named=failed=false;drafts.clear();$('feedbackList').replaceChildren();$('feedbackForm').reset();$('feedbackNew').open=false;$('feedbackAs').replaceChildren();badge()}}
})()
