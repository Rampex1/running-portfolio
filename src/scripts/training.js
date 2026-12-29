const q = selector => document.querySelector(selector)
if(q('.cal')){
 q('.cal-page-head .intro').remove()
 q('.cal-sum')?.remove()
 const cal=q('.cal'), base=cal.dataset.month
 if(!q('.cal-nav[rel=next]')){
  const offset=Number(new URLSearchParams(location.search).get('ahead'))||0
  const date=new Date(base+'-01T12:00:00')
  date.setMonth(date.getMonth()+offset)
  const label=d=>d.toLocaleDateString('en-US',{month:'long',year:'numeric'})
  if(offset>0){
   q('#cal-month').textContent=label(date)
   document.title='Training · '+label(date)
   const grid=q('.cal-grid')
   grid.replaceChildren()
   cal.classList.add('future')
   const day=new Date(date)
   day.setDate(1-(day.getDay()+6)%7)
   do{
    const li=document.createElement('li')
    li.className='cal-day empty'+(day.getMonth()===date.getMonth()?'':' out')
    li.dataset.date=day.toLocaleDateString('sv-SE')
    li.innerHTML='<p class="cal-date"><span class="cal-n">'+day.getDate()+'</span></p>'
    grid.append(li)
    day.setDate(day.getDate()+1)
   }while(day.getMonth()===date.getMonth()||day.getDay()!==1)
  }
  for(const step of [-1,1]){
   if(step===-1&&!offset)continue
   const target=new Date(date),a=document.createElement('a')
   target.setMonth(date.getMonth()+step)
   a.rel=step===1?'next':'prev'
   a.className='cal-nav'
   a.href='?ahead='+(offset+step)
   a.setAttribute('aria-label',(step===1?'Next':'Previous')+' month, '+label(target))
   const name=target.toLocaleDateString('en-US',{month:'long'})
   a.textContent=step===1?name+' ›':'‹ '+name
   q(step===1?'.cal-head :last-child':'.cal-head :first-child').replaceWith(a)
  }
 }
 let start
 cal.addEventListener('touchstart',e=>start=e.touches[0],{passive:true})
 cal.addEventListener('touchend',e=>{
  const end=e.changedTouches[0],dx=end.clientX-start.clientX
  if(Math.abs(dx)>65&&Math.abs(dx)>2*Math.abs(end.clientY-start.clientY))q(dx<0?'.cal-nav[rel=next]':'.cal-nav[rel=prev]')?.click()
 })
}
 if(q('.cal')){
  const today=document.createElement('a')
  today.className='today-link'
  today.textContent='Today'
  today.href=q('.site-nav a[aria-current]').href+'#today'
  q('.cal-page-head').append(today)
  const current=q('.cal-day.now')
  if(current){
   current.id='today'
   current.tabIndex=-1
   if(location.hash==='#today')current.focus()
  }
 }
if(q('.cal')){
 const row=['Supported row','Brace a hand on a sturdy counter. Pull a light weight toward your hip without twisting. Pause for two seconds, then lower slowly. If unfamiliar, do a face-down W raise instead. Bend elbows into a W and gently lift both arms for the listed reps once.','side']
 const push=['Push-up','Keep ribs and hips aligned. Use a sturdy counter if needed. When ready, lower for three seconds and pause just above the floor.']
 const sessions={
  A:[
   ['Tempo split squat','Lower for three seconds, pause, then drive through the front foot. Use a wall for balance if needed.','side'],
   ['Single-leg bridge','Keep hips level. Hold the top for two seconds. Use both feet if your pelvis turns.','side'],
   ['Single-leg calf raise','Fingertips on a wall, knee straight. Pause at the top and lower slowly. Use both feet if needed.','side'],
   push,
   row,
   ['Bird dog','Start on hands and knees. Reach opposite arm and leg out, keeping hips level. Hold for two seconds. Start with legs only if needed.','side'],
   ['Dead bug','Exhale as opposite arm and leg extend. Keep your lower back still. Shorten the reach if it arches.','side']
  ],
  B:[
   ['Single-leg hinge','Push hips back, keeping them square. Tap the rear toes down for balance or reach the free leg back.','side'],
   ['Reverse lunge','Step back, lower smoothly, then push through the front foot. Use a stationary split stance if unsteady.','side'],
   ['Bent-knee calf raise','Hold a wall, knees slightly flexed. Progress from two legs to one if steady.','calf'],
   row,
   push,
   ['Plank shoulder tap','Start with hands on a sturdy counter and feet wide. Slowly tap the opposite shoulder without rocking your hips. Move to the floor when steady.','side'],
   ['Side plank','Elbow under shoulder, hips lifted. Use straight legs if steady or bend knees for support. Breathe normally.','hold']
  ]
 }
 // Needs a gym, so these join both sessions from this date
 const gymFrom='2027-01-25'
 const gym=[
  ['Lat pulldown','Thighs under the pads. Pull the bar to your upper chest, elbows down. Return slowly without leaning back.','reps'],
  ['Dumbbell lateral raise','Light weights, elbows slightly bent. Raise to shoulder height, then lower slowly without swinging.','light']
 ]
 const popup=document.createElement('dialog')
 popup.className='strength-sheet'
 popup.setAttribute('aria-labelledby','strength-title')
 document.body.append(popup)
 popup.onclick=e=>{if(e.target===popup)popup.close()}
 function showSession(date,key,week){
  const lighter=week%4===0||week>=17
  const rounds=lighter?1:2
  const reps=week<5||lighter?8:week<9?9:10
  const phase=week>=17?'Ease back':lighter?'Recovery':week<5?'Foundation':week<9?'Build':'Maintain'
  const label=new Date(date+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})
  popup.innerHTML='<article><form method="dialog"><button aria-label="Close workout">×</button></form><small>'+label+' · Week '+week+' of 18 · '+phase+'</small><h2 id="strength-title">Strength '+key+'</h2><p class="dose">'+rounds+(rounds===1?' easy round':' rounds for familiar moves')+' · Rest 60–90 seconds as needed</p><p>Run first on an easy day. If the extra work affects your next run, skip the second round. Warm up with 5–10 minutes of easy walking or marching. Have a qualified coach supervise. For a new movement, try one unweighted set first. Choose a version that leaves 2–3 clean reps in reserve.</p><ol></ol><p class="load"></p><p>Walk easily to cool down for 10 minutes. Finish with a few reps left. Stop for pain or loss of form.</p><details><summary>How to fit this around runs</summary><p>These dates are flexible. Do the run first on an easy day. Keep at least one full day between strength sessions. Move or skip this session if sore, if it conflicts with a rest day, or before a hard run, long run or race. Never double up to catch up.</p><p>Keep new movements to one set until you recover well and can hold form. Repeat the previous dose if needed. Every fourth week is lighter. Ease back the last two weeks, then skip strength April 26–May 2 for the Vancouver half.</p></details></article>'
  const list=popup.querySelector('ol')
  for(const [name,cue,type] of [...sessions[key],...(date>=gymFrom?gym:[])]){
   const dose=type==='hold'?(reps===8?'15':reps===9?'20':'25')+' sec / side':type==='calf'?reps+' each leg':type==='light'?'12 reps':reps+(type==='side'?' / side':' reps')
   list.insertAdjacentHTML('beforeend','<li><b>'+name+'</b><span>'+dose+'</span><p>'+cue+'</p></li>')
  }
  popup.querySelector('.load').textContent=lighter?'Light week. Use easier variations, with no added lower-body weight.':'If both sides feel easy and your coach confirms your form, try one 4.5 kg weight '+(key==='A'?'at your chest for split squats.':'held close for reverse lunges.')+' Change only one thing at a time. Keep reps steady when adding weight. Match the weaker side.'
  popup.showModal()
  popup.scrollTop=0
 }
 for(const cell of document.querySelectorAll('.cal-day:not(.out)')){
  const date=cell.dataset.date
  if(!date||date<'2026-12-21'||date>'2027-04-25')continue
  const day=(Date.parse(date)-Date.parse('2026-12-21'))/86400000
  const key=day%7===1?'A':day%7===4?'B':null
  if(!key||['race','rest','threshold','interval'].includes(cell.dataset.kind))continue
  const button=document.createElement('button')
  button.className='strength-chip'
  button.type='button'
  button.title='Strength '+key+' · '+date
  button.setAttribute('aria-label',button.title)
  button.innerHTML='<svg width="17" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M2 12h20M5 6v12M8 8v8M16 8v8M19 6v12"/></svg><span>Strength '+key+'</span>'
  button.onclick=()=>showSession(date,key,Math.floor(day/7)+1)
  for(const ev of ['pointerenter','pointermove'])button.addEventListener(ev,()=>{const run=cell.querySelector('details');if(run)run.open=false})
  cell.append(button)
  cell.classList.remove('empty')
 }

}
{
 const race=q('.cal-day:not(.out)[data-date="2027-05-02"]')
 if(race){
  race.dataset.kind='race'
  race.classList.remove('empty')
  race.classList.add('race-day')
  const flag='<svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M2 2h1.5v16H2zM4 2h4v4H4zm8 0h4v4h-4zM8 6h4v4H8zM4 10h4v4H4zm8 0h4v4h-4z"/></svg>'
  const banner=document.createElement('div')
  banner.className='race-banner'
  banner.innerHTML=flag+'<div><strong>Race day · 2 May</strong><span>BMO Vancouver Half Marathon</span></div>'
  q('.cal-head').after(banner)
  const label=document.createElement('span')
  label.className='race-flag'
  label.innerHTML=flag+'<b>Race day</b>'
  race.append(label)
  race.setAttribute('aria-label','Sunday 2 May 2027 · Race day · BMO Vancouver Half Marathon')
 }
}
