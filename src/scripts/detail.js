const q = selector => document.querySelector(selector)
 const year=q('.bib[aria-label="Year totals"]'),run=q('.run-head')
 if(year||run){
  q('main').classList.add('detail-page')
  q('.bib-band').remove()
  const distance=q('.bib .lead')
  distance.querySelector('dt').textContent='Distance'
  distance.querySelector('dd').insertAdjacentHTML('beforeend','<span class="unit">km</span>')
 }
 if(year){
  const nav=q('.site-nav li:last-child a')
  nav.setAttribute('aria-current','page')
  const head=q('.page-head')
  head.classList.add('review-head')
  const intro=head.querySelector('.intro')
  if(intro.textContent.includes('through ')){intro.textContent='Through '+intro.textContent.split('through ')[1].slice(0,-1);intro.className='sub';year.querySelector('.lead').append(intro)}else intro.remove()
  head.querySelector('h1').textContent='Year in review'
  head.append(q('.years'))
  const back=document.createElement('a')
  back.href=nav.href
  back.textContent='‹ Stats'
  back.className='detail-back'
  head.before(back)
  year.querySelector('.lead dt').textContent=q('.years [aria-current]').textContent+' distance'
  for(const note of document.querySelectorAll('.records .note,.card[aria-labelledby=races] .note')){
   if(note.textContent.startsWith('A filled PR'))note.textContent='Mint PR badges mark standing records. Grey badges mark previous records.'
  }
 }
 if(run){
  const event=q('.run-head .meta > span:nth-last-child(2)')
  if(event && !event.className && event.textContent===q('.run-head h1').textContent)event.remove()
  const back=document.createElement('a')
  back.className='detail-back'
  back.href=q('.site-nav li:first-child a').href
  back.textContent='‹ Home'
  run.before(back)
  const charts=q('.run-charts'),pair=q('.run-pair')
  if(charts.children.length)pair.before(charts)
  if(!pair.children.length)pair.remove()
  for(const tbody of document.querySelectorAll('.splits tbody')){
   const cells=[...tbody.rows].map(r=>r.cells[1])
   const seconds=cells.map(c=>c.textContent.split(':').reduce((a,b)=>60*a+Number(b),0))
   const fastest=Math.min(...seconds.filter(x=>x>0))
   cells.forEach((c,i)=>{
    if(seconds[i]>0)c.style.setProperty('--fill',100*fastest/seconds[i]+'%')
   })
  }
 }
