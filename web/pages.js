// Lines of a list: ten by default, 50 or 100 on demand. Every list of the site goes through here or through turn() in app.js.
// The page says what the size is (use), so the player's choice is the same everywhere. On a phone, more lines instead of page numbers.
const pages=(()=>{
 const at={};let own=10,set={size:()=>own,save:n=>{own=n},short:()=>false}
 const first=key=>{if(key)delete at[key];else for(const k in at)delete at[k]}
 // buttons: [name, action or null when it does nothing now, text instead of a button].
 function bar(box,open,buttons,again){
  const before=box.contains(document.activeElement)?document.activeElement.dataset.go:null
  box.className='row pager folds';box.replaceChildren();box.hidden=!open;if(!open)return
  for(const [name,go,text] of buttons){
   if(text){node(box,'span',text);continue}
   const b=node(box,'button',name,go);b.type='button';b.className='secondary';b.dataset.go=name.replace(/[\d\s().,]+/g,'');b.disabled=!go;if(go)b.onclick=go
  }
  const label=node(box,'label',''),pick=node(label,'select','');label.prepend(node(label,'span',t('Lignes par page')));pick.dataset.go='size'
  for(const n of [10,50,100])pick.add(new Option(n,n));pick.value=set.size();pick.onchange=()=>{set.save(+pick.value);first();again()}
  if(before!=null)[...box.querySelectorAll('[data-go]')].find(e=>e.dataset.go===before&&!e.disabled)?.focus()
 }
 return {first,bar,use(x){set=x},size:()=>set.size(),
  // The lines to show now. box: where the buttons go. again: draws the list once more.
  show(box,key,list,again){
   const size=set.size(),number=n=>n.toLocaleString(localeOf(lang)),last=Math.max(0,Math.ceil(list.length/size)-1),now=at[key]=Math.min(at[key]||0,last),go=n=>()=>{at[key]=n;again()},short=set.short()
   bar(box,list.length>10,short?now<last?[[t('Afficher plus')+' ('+number(list.length-size*(now+1))+')',go(now+1)]]:[]:[[t('Précédent'),now?go(now-1):null],['',null,number(now+1)+' / '+number(last+1)],[t('Suivant'),now<last?go(now+1):null]],again)
   return list.slice(short?0:now*size,(now+1)*size)
  }}
})()
