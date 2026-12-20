const q = selector => document.querySelector(selector)
 if(q('.stats-page')){
  q('.places .note')?.remove()
  for(const graph of document.querySelectorAll('.heatmap,.weekly')){
   const marks=[...graph.querySelectorAll('rect title')].map(title=>{
    const mark=title.parentNode
    mark.dataset.detail=title.textContent
    if(graph.classList.contains("weekly"))title.remove()
    return mark
   })
   const detail=document.createElement('output')
   detail.className='chart-detail'
   const scroll=graph.closest('.scroll')
   scroll.after(detail)
   const bars=graph.querySelectorAll('g[aria-hidden=true][aria-label=bar] rect')
   let active
   function select(mark){
    if(bars.length){
     bars[marks.indexOf(active)]?.classList.remove('lit')
     bars[marks.indexOf(mark)]?.classList.add('lit')
    }
    active?.classList.remove('selected')
    active=mark
    active.classList.add('selected')
    detail.textContent=active.dataset.detail
   }
   if(!marks.length)continue
   select(marks.at(-1))
   graph.addEventListener('pointerover',e=>{if(e.target.dataset.detail)select(e.target)})
   graph.addEventListener('pointerdown',e=>{if(e.target.dataset.detail)select(e.target)})
   scroll.onkeydown=e=>{
    const i=marks.indexOf(active)
    const j={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:marks.length-1}[e.key]
    if(j!==undefined){
     e.preventDefault()
     select(marks[Math.max(0,Math.min(marks.length-1,j))])
     active.scrollIntoView({block:'nearest',inline:'nearest'})
    }
   }
  }
  const dialog=document.createElement('dialog')
  dialog.className='map-dialog'
  dialog.innerHTML='<button aria-label="Close enlarged route map">×</button>'
  dialog.querySelector('button').onclick=()=>dialog.close()
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
  dialog.onclose=()=>dialog.querySelector('figure')?.remove()
  document.body.append(dialog)
  for(const map of document.querySelectorAll('.place-list .place')){
   const open=document.createElement('button')
   open.className='map-open'
   const title=map.querySelector('p').textContent.match(/[0-9,]+ runs?/)[0]
   map.querySelector('p').textContent=title
   map.removeAttribute('aria-label')
   open.setAttribute('aria-label','Enlarge '+title)
   open.textContent=''
   map.removeAttribute('role')
   map.append(open)
   open.onclick=()=>{
    const copy=map.cloneNode(true)
    copy.querySelector('button').remove()
    dialog.setAttribute('aria-label',title)
    dialog.append(copy)
    dialog.showModal()
   }
  }
 }
 const years=q('.year-links')
 if(years){
  const label=document.createElement('h2')
  label.textContent='Year in review'
  years.replaceWith(Object.assign(document.createElement('section'),{className:'card review-links'}))
  q('.review-links').append(label,...years.querySelectorAll('a'))
 }
if(q('.stats-page')){
 const trends=JSON.parse(q(".ov-stats").dataset.trends)
 const icons=['M5 17h11a3 3 0 1 0 0-6H8a3 3 0 1 1 0-6h11M5 15a2 2 0 1 1-.01 0M19 3a2 2 0 1 1-.01 0','M2 12h5l3-8 4 16 3-8h5','M12 3a9 9 0 1 1-.01 0M12 7v5l4 2']
 document.querySelectorAll('.stats-page .ov-stats .tile').forEach((tile,i)=>{
  const values=trends[i],peak=Math.max(...values,1)
  const points=values.map((v,j)=>[j*10,36-32*v/peak])
  const line='M'+points.map(p=>p.join(',')).join(' L')
  const bars=points.map(([x,y])=>'<rect x="'+x+'" y="'+y+'" width="6" height="'+(37-y)+'" rx="2"/>').join('')
  const dt=tile.querySelector('dt')
  dt.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[i]+'"/></svg>'+dt.textContent
  tile.querySelector('dd').insertAdjacentHTML('beforeend','<svg class="trend" role="img" aria-label="Last 12 complete weeks" viewBox="-2 0 120 40"><title>Last 12 complete weeks</title>'+(i===1?'<g fill="currentColor" opacity=".8">'+bars+'</g>':'<defs><linearGradient id="t'+i+'" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".35"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="'+line+' L110 40 H0 Z" fill="url(#t'+i+')"/><path d="'+line+'" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/>')+'</svg>')
 })
}
if(q('.stats-page')){
 const art=[
 ['#calendar','#78dfbc','M4 5h16v15H4zM4 10h16M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1'],
 ['#weekly','#76c8ed','M4 20V12m5 8V5m6 15V9m5 11V3'],
 ['#zones','#c4a6fc','M3 12h4l3-8 4 16 3-8h4'],
 ['.places h2','#72dfcd','M12 21s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12ZM15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0'],
 ['.review-links h2','#edbb76','M4 6v6h6M4 12a8 8 0 1 1 3 6M12 8v5l3 2']
 ]
 for(const [selector,tone,path] of art){
  const h=q(selector)
  if(!h)continue
  h.closest('.card').style.setProperty('--tone',tone)
  h.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>')
 }
}
