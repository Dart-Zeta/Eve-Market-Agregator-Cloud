// Left menu, shared by the player page and the administration: it can be folded, to give its width to the screen. Each browser keeps its own choice.
const menu=(()=>{
 let folded=false
 try{folded=localStorage.emaMenu==='folded'}catch{}
 const button=document.getElementById('menuFold')
 function draw(){
  const name=t(folded?'Afficher le menu':'Masquer le menu')
  document.body.classList.toggle('folded',folded);button.setAttribute('aria-expanded',String(!folded));button.setAttribute('aria-label',name);button.title=name
 }
 button.onclick=()=>{folded=!folded;try{localStorage.emaMenu=folded?'folded':'open'}catch{};draw()}
 return {draw}
})()
