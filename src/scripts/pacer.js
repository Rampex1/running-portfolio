const q = selector => document.querySelector(selector)
if(q('.record-cards')){
 q('.page-head .intro')?.remove()
 for(const card of document.querySelectorAll('.record')){
  const body=card.querySelector('.record-body'),badge=body.querySelector('.badge')
  if(badge)body.querySelector('h2').append(badge)
  const footer=document.createElement('footer')
  footer.append(...body.querySelectorAll('.record-race,.record-when'))
  card.prepend(body)
  card.append(footer)
 }
}
 for(const when of document.querySelectorAll('.record-when')){
 const link=when.querySelector('a'),race=when.parentElement.querySelector('.record-race')
 if(link && race){
  link.textContent=race.textContent
  race.replaceChildren(link)
 }
 when.remove()
}
{
 if(location.hash.startsWith('#best-'))document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'center'})
 const chart=q('.first-screen .ytd')
 if(chart){
  const daily=JSON.parse(q(".first-screen").dataset.daily)
  const end=daily.now.length-1,tip=document.createElement('span'),line=document.createElement('span')
  chart.querySelectorAll('rect').forEach(el=>el.remove())
  chart.querySelector('svg').setAttribute('aria-hidden','true')
  chart.tabIndex=0
  chart.setAttribute('role','slider')
  chart.setAttribute('aria-label','Compare cumulative distance by day')
  chart.setAttribute('aria-valuemin','0')
  chart.setAttribute('aria-valuemax',end)
  tip.className='day-tip'
  line.className='day-line'
  chart.append(line,tip)
  let index=end
  function show(i){
   index=Math.max(0,Math.min(end,i))
   const date=new Date(Date.UTC(+daily.year,0,1+index)).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
   const km=v=>v.toLocaleString('en-US',{maximumFractionDigits:1})+' km'
   tip.textContent=date+'\n'+daily.year+'   '+km(daily.now[index])+'\n'+(daily.year-1)+'   '+km((daily.prev[index]??daily.prev.at(-1)))
   chart.setAttribute('aria-valuenow',index)
   chart.setAttribute('aria-valuetext',tip.textContent)
   line.style.left=index/365*100+'%'
   tip.style.left='clamp(76px,'+line.style.left+',100% - 76px)'
   tip.hidden=line.hidden=false
  }
  function hide(){tip.hidden=line.hidden=true}
  show(end);hide()
  function inspect(e){
   const r=chart.getBoundingClientRect()
   show(Math.round((e.clientX-r.left)/r.width*365))
  }
  chart.onpointerdown=e=>{chart.setPointerCapture(e.pointerId);inspect(e)}
  chart.onpointermove=inspect
  chart.onpointerleave=e=>{if(e.pointerType==='mouse')hide()}
  chart.onpointercancel=hide
  chart.onfocus=()=>show(index)
  chart.onblur=hide
  chart.onkeydown=e=>{
   const next={ArrowRight:index+1,ArrowUp:index+1,ArrowLeft:index-1,ArrowDown:index-1,Home:0,End:end}[e.key]
   if(next!==undefined){e.preventDefault();show(next)}
   if(e.key==='Escape')hide()
  }
 }
}
{
 for(const point of document.querySelectorAll('.prog li')){
  const button=document.createElement('button')
  button.className='milestone'
  button.setAttribute('aria-label',point.title)
  button.onclick=()=>button.focus()
  point.append(button)
 }
 for(const graph of document.querySelectorAll('.prog')){
  graph.removeAttribute('role')
  graph.querySelector('ol').removeAttribute('aria-hidden')
 }
}
if(!q(".stats-page")){
 const mint='#6ddfc4',lilac='#bca5f8',gold='#efbd76',sky='#80c9f6',pink='#ff909e'
 const icons={
  route:'M5 18h10a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h10M5 16a2 2 0 1 1 0 4 2 2 0 1 1 0-4M19 4a2 2 0 1 1 0 4 2 2 0 1 1 0-4',
  clock:'M12 3a9 9 0 1 1-.01 0M12 7v5l3 2',
  pace:'M3 18a10 10 0 1 1 18 0M12 15l5-6M11 15a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  pulse:'M2 12h5l3-8 4 16 3-8h5',
  medal:'M6 3l4 7m8-7-4 7M12 10a5.5 5.5 0 1 1-.01 0M11 3l3 5',
  flag:'M5 21V4c5-5 9 4 15 0v10c-6 4-10-5-15 0',
  bars:'M4 20V10m5 10V4m6 16v-7m5 7V7',
  trend:'M3 17l6-6 4 4 8-10m-7 0h7v7',
  star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  heart:'M12 21 4 13C-2 6 7 0 12 7 17 0 26 6 20 13Z',
  calendar:'M4 5h16v15H4zM4 10h16M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1'
 }
 function tint(el,icon,color){
  el.classList.add('accent-title')
  el.style.setProperty('--inktone',color)
  el.insertAdjacentHTML('afterbegin','<svg class="mini-icon" aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[icon]+'"/></svg>')
  const panel=el.closest('.card,.tile')
  if(panel){panel.classList.add('tinted');panel.style.setProperty('--inktone',color)}
 }
 for(const [selector,icon,color] of [
  ['#overview','route',mint],['#pr-strip','medal',gold],['#last-run','pulse',sky],['.upcoming dt','flag',gold],
  ['#cal-month','calendar',mint],['#records','medal',gold],['#highlights','star',lilac],['#races','flag',pink],
  ['#route','route',mint],['#pace','pace',sky],['#hr','heart',pink],['#splits','bars',lilac],['#efforts','trend',gold],
  ['[aria-label="Predicted times"] h2','trend',mint]
 ]){
  const el=q(selector)
  if(el)tint(el,icon,color)
 }
 const year=q('.years [aria-current]')?.textContent
 document.querySelectorAll('.detail-page .tiles dt').forEach((el,i)=>{
  const color=[mint,lilac,gold][i]
  tint(el,(year?['route','pulse','clock']:['route','clock','pace'])[i],color)
  if(!year)return
  const months=JSON.parse(q(".years").dataset.months)
  const values=months.map(m=>m[i]),max=Math.max(...values,1)
  const strip=document.createElement('span')
  strip.className='monthly-mini'
  strip.setAttribute('role','img')
  strip.setAttribute('aria-label','Monthly totals from January')
  values.forEach((v,j)=>{
   const bar=document.createElement('i')
   bar.style.height=Math.max(2,100*v/max)+'%'
   bar.title=new Date(+year,j,1).toLocaleDateString('en',{month:'long'})+' · '+v+[' km',' runs',' h'][i]
   strip.append(bar)
  })
  el.parentElement.querySelector('.num').append(strip)
 })
 document.querySelectorAll('.record').forEach((card,i)=>{
  const pts=card.querySelectorAll('.pt-time')
  const color=[mint,sky,lilac,gold][i]
  tint(card.querySelector('h2'),'medal',color)
  if(pts.length<2)return
  const secs=p=>p.textContent.split(':').reduce((s,x)=>s*60+Number(x),0)
  const gain=secs(pts[0])-secs(pts[pts.length-1])
  if(gain<=0)return
  const text=gain<60?gain+'s':Math.floor(gain/60)+'m '+gain%60+'s'
  card.querySelector('footer').insertAdjacentHTML('beforeend','<span class="improvement">↓ '+text+' since first record</span>')
 })
 document.querySelectorAll('.run-stats dt').forEach(el=>{
  const hr=el.textContent.includes('heart')
  tint(el,hr?'heart':el.textContent.includes('Climbing')?'trend':'pulse',hr?pink:sky)
 })
}
