import {analyze,blend,crossing} from './math.mjs'
import {examples,parseCSV,toCSV} from './data.mjs'
import {buildBrief} from './brief.mjs'
import {fmt,pp,pct,esc,flow,colors} from './chart.mjs'
const $=s=>document.querySelector(s)
const app=$('#app'),modal=$('#modal'),status=$('#status')
const integer=n=>n.toLocaleString('en-US')
const tiny=(cls,txt)=>'<span class="'+cls+'">'+esc(txt)+'</span>'
const chip=(v)=>tiny('chip '+(v==null||v===0?'neutral':v>0?'plus':'minus'),pp(v))
const btn=(op,txt,cls='ghost')=>'<button type="button" class="'+cls+'" data-action="'+op+'">'+txt+'</button>'
const play='<svg viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="M6 4v16l14-8Z"/></svg>'
let data=examples[0],r=analyze(data.rows),mix=1,index=-1,frame=0,lastFile='',timer,undo=null
const getHeadline=()=>data.id==='transit'?'Did the buses get more reliable?':data.id==='courses'?'Did completion really fall?':data.id==='signup'?'Did conversion improve everywhere?':data.title
const note=()=>{
 if(!r.comparable)return 'At least one group has no observations in one period. Inspect the missing counts before comparing like for like.'
 if(data.id==='transit')return 'Punctuality rose from 66% to 79%. Yet both routes got worse. Change the share of trips to find out why.'
 if(data.id)return data.story
 const direction=r.delta>0?'rose':r.delta<0?'fell':'held steady'
 return data.metric+' '+direction+' overall'+(r.reversal?', even though every group moved the other way.':'. Test how much of the change came from a different mix of groups.')
}
function notify(s){status.textContent=s;clearTimeout(timer);timer=setTimeout(()=>status.textContent='',4200)}
function open(title,body){
 modal.innerHTML='<div class="dialogH"><h2 id="dialogTitle">'+esc(title)+'</h2>'+btn('close','Close ×')+'</div>'+body+'<p class="error" role="alert"></p>'
 if(!modal.open)modal.showModal()
}
function download(body,name,type){
 const blob=URL.createObjectURL(new Blob([body],{type}))
 const a=document.createElement('a');a.href=blob;a.download=name;document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(blob),5000)
}
function exampleOptions(){
 return examples.map(d=>'<option value="'+d.id+'" '+(data.id===d.id?'selected':'')+'>'+esc(d.title)+'</option>').join('')+(!data.id?'<option value="custom" selected>My comparison</option>':'')
}
function compareHeader(){
 return `<div class="context"><label class="picker"><span class="sampledot"></span>${data.id?'Sample':'Local'}<select id="example" aria-label="Choose example">${exampleOptions()}</select></label><span class="contextline"></span><span class="metric">${esc(data.metric)}</span>${r.reversal?'<span class="warning">Direction reversal</span>':''}</div>
 <h1>${esc(getHeadline())}</h1><p class="lead">${esc(note())}</p>`
}
function innerCard(){
 const x=crossing(r)
 return `<div class="panel chartPanel">
  <div class="row"><h2>${data.id==='transit'?'Share of trips':'Group mix'}</h2>${btn('play',play+'Play shift','little')}</div>
  <div class="legend">${r.rows.map((g,i)=>`<button class="key" data-group="${i}" aria-pressed="false"><i style="--sw:${colors[i]}"></i>${esc(g.name)}</button>`).join('')}</div>
  <div class="ends"><b>${esc(data.before)}</b><span>Share of ${esc(data.unit)}</span><b id="chartRight"></b></div>
  <div class="river" id="river"></div>
  <div class="row lab"><label for="slider">Change the mix</label><output id="weight"></output></div>
  <div class="track">${x!==null&&x>0&&x<1?`<span class="notch" style="left:${x*100}%"></span>`:''}<input type="range" aria-label="Blend earlier and later composition" id="slider" min="0" max="1000" step="1" value="${Math.round(mix*1000)}"></div>
  <div class="pos">${btn('start',esc(data.before)+' mix')}${x!==null&&x>0&&x<1?btn('cross','Break-even','break'):''}${btn('end',esc(data.after)+' mix')}</div>
 </div>
 <div class="panel result"><div class="kicker"><span id="mode"></span><span class="labpill" id="kind"></span></div>
 <div class="digital"><span id="figure"></span><span id="change"></span></div>
 <p id="verdict"></p>
 <div class="bars"><div class="row"><span>${esc(data.before)} baseline</span><b>${pct(r.p)}</b></div><div class="bar"><i style="width:${100*r.p}%"></i></div><div class="row"><span id="what"></span><b id="now"></b></div><div class="bar"><i id="dynamic"></i></div></div>
 <div class="formula"><div class="row"><span>Within groups</span><b>${pp(r.within)}</b></div><div class="row"><span>Mix effect</span><b id="mixeffect"></b></div><div class="row sum"><span>Total change</span><b id="net"></b></div></div>
 ${btn('method','How is this calculated?','method')}</div>`
}
function setMix(t){
 if(!r.comparable)return
 mix=t
 const d=blend(r,t),fixed=t===0,actual=t===1,point=crossing(r),tie=t===point
 const direction=d.delta===0?'ties':d.delta>0?'beats':'falls below'
 $('#figure').textContent=pct(d.rate)
 $('#change').textContent=pp(d.delta)
 $('#change').className=d.delta<0?'down':d.delta>0?'up':''
 $('#mode').textContent=actual?'Observed rate':fixed?'Fixed-mix rate':tie?'Break-even rate':'What-if rate'
 $('#kind').textContent=actual?'Observed':'Scenario'
 $('#what').textContent=data.after+(actual?' observed':' reweighted')
 $('#now').textContent=pct(d.rate)
 $('#dynamic').style.width=(100*d.rate)+'%'
 $('#mixeffect').textContent=pp(t*r.mix)
 $('#net').textContent=pp(d.delta)
 $('#weight').textContent=(index<0?r.rows[0].name:r.rows[index].name)+' · '+pct(d.weights[Math.max(0,index)])
 $('#verdict').textContent=actual&&r.reversal?(r.delta>0?'Overall up. Every group down.':'Overall down. Every group up.')+' Keep the '+data.before+' mix to compare like for like.':tie?'With these shares, the two periods have the same overall rate.':fixed?('At '+data.before+' shares, '+data.after+' '+direction+' the earlier rate. Only the group rates have changed.'):('The '+data.after+' rate '+direction+' the baseline at this mix. Group rates stay fixed as you move the slider.')
 $('#chartRight').textContent=actual?data.after:fixed?'Same mix':'Scenario'
 $('#slider').value=String(Math.round(t*1000));$('#slider').setAttribute('aria-valuetext',fmt(t*100)+'% toward '+data.after+', rate '+pct(d.rate))
 $('.track').style.setProperty('--at',t*100+'%')
 for(const b of document.querySelectorAll('.pos button'))b.classList.toggle('selected',({start:0,end:1,cross:point})[b.dataset.action]===t)
 $('#river').innerHTML=flow(r.rows,d.weights,index)
 for(const b of document.querySelectorAll('[data-group]'))b.setAttribute('aria-pressed',String(Number(b.dataset.group)===index))
}
function table(){
 const cell=(rate,n,m)=>`<td><b>${pct(rate)}</b><small>${integer(n)} / ${integer(m)}</small></td>`
 return `<section class="panel counts" id="counts">
  <div class="row countHead"><div><h2>Check the counts</h2><p>Observed data · ${data.id?'Fictional example':'Your local copy'} · Changes shown in percentage points</p></div><div class="actions">${undo?btn('undo','Undo'):''}${btn('csv','Save CSV','ghost')}${btn('edit','Edit counts','outline')}</div></div>
  <div class="scroller" tabindex="0"><table><thead><tr><th>Group</th><th>${esc(data.before)}</th><th>${esc(data.after)}</th><th>Rate change</th><th>Share of ${esc(data.unit)}</th></tr></thead><tbody>
  ${r.rows.map((g,i)=>`<tr><th scope="row"><button class="key" data-group="${i}"><i style="--sw:${colors[i]}"></i>${esc(g.name)}</button></th>${cell(g.p,g.a,g.n)}${cell(g.q,g.b,g.m)}<td>${chip(g.delta)}</td><td>${pct(g.wa)} → ${pct(g.wb)}</td></tr>`).join('')}
  </tbody><tfoot><tr><th>Overall</th>${cell(r.p,r.a,r.n)}${cell(r.q,r.b,r.m)}<td>${chip(r.delta)}</td><td>${integer(r.n)} → ${integer(r.m)} ${esc(data.unit)}</td></tr></tfoot>
  </table></div>
  <details class="explain"><summary>Show the arithmetic for each group</summary>
  ${r.comparable?`<p>Keep the earlier shares and use the later rates. The resulting rate is <strong>${pct(r.fixed)}</strong>. The table below splits the observed change using that reference.</p>`+r.rows.map(g=>`<div class="breakdown"><b>${esc(g.name)}</b><span>Within &nbsp; ${pct(g.wa)} × (${pct(g.q)} − ${pct(g.p)}) = ${pp(g.within)}</span><span>Mix &nbsp; (${pct(g.wb)} − ${pct(g.wa)}) × ${pct(g.q)} = ${pp(g.mix)}</span></div>`).join(''):'<p>A group missing a period has no rate to apply. No zeros are imputed.</p>'}
  <p>Calculations use unrounded counts. The split is descriptive and depends on the reference mix. It does not establish causation.</p></details>
 </section>`
}
function render(){
 stop()
 app.innerHTML=compareHeader()+(r.comparable?'<div class="spread">'+innerCard()+'</div>':'<div class="gapCard"><h2>Comparison paused</h2><p>No observations for '+r.rows.filter(g=>!g.n||!g.m).map(g=>esc(g.name)+' in '+esc(g.n?data.after:data.before)).join(', ')+'. A missing rate is different from a zero rate. The raw counts remain available below.</p>'+btn('edit','Review missing counts','outline')+'</div>')+table()
 if(r.comparable)setMix(mix)
}
function load(next,save=true){
 const fresh=analyze(next.rows)
 if(save)undo={data,mix}
 data=next;r=fresh;mix=1;index=-1
 if(modal.open)modal.close()
 render()
}
function stop(){
 cancelAnimationFrame(frame);frame=0
 const b=$('[data-action="play"]')
 if(b)b.innerHTML=play+'Play shift'
}
function animate(){
 if(frame){stop();return}
 const fromTime=performance.now(),from=mix,destination=mix<.5?1:0
 $('[data-action="play"]').textContent='Pause'
 function tick(now){
  const u=Math.min(1,(now-fromTime)/4700)
  setMix(u===1?destination:from+(destination-from)*(.5-.5*Math.cos(Math.PI*u)))
  if(u>=1){stop();return}
  frame=requestAnimationFrame(tick)
 }
 frame=requestAnimationFrame(tick)
}
function inputScreen(csv=false){
 const input=(label,key,v,max=48)=>`<label>${label}<input maxlength="${max}" name="${key}" value="${esc(v)}" required></label>`
 const fresh=csv?{title:'Rate comparison',before:'Before',after:'After',metric:'Success rate',unit:'observations'}:data
 open(csv?'Import a comparison':'Edit counts',`<p>${csv?'Choose a CSV or paste five columns, including headers. The example below is editable.':'Enter counts, not percentages. A total of zero means the group was not observed.'} Your data stays in this tab.</p>
 <form id="editor">
 <div class="meta">${input('Title','title',fresh.title,80)}${input('Metric','metric',fresh.metric)}${input('Earlier period','before',fresh.before,22)}${input('Later period','after',fresh.after,22)}</div>
 ${csv?`<div class="row fileRow"><label>CSV / TSV<input type="file" accept=".csv,.tsv,.txt,text/csv" id="load"></label>${btn('template','Get template')}</div>
 <label>Paste or replace the sample<textarea id="raw" spellcheck="false" rows="6" required>${esc(toCSV(examples[0].rows))}</textarea></label>
 <p>One row per group, up to 12. Use counts of successful events and all observations. Chinese headers and spreadsheet tabs are supported.</p>`:`
 <div class="scroller"><div class="editHead"><b>Group</b><b>Earlier hits</b><b>Earlier total</b><b>Later hits</b><b>Later total</b><i></i></div>
 <div id="editRows">${data.rows.map(editRow).join('')}</div></div>${btn('add','+ Add group')}`}
 <div class="row bottom"><span>Changes apply locally</span><button class="primary">${csv?'Analyze data':'Apply changes'}</button></div></form>`)
}
function editRow(g,i){
 return '<div class="editRow">'+['name','a','n','b','m'].map((k,j)=>`<input aria-label="${['Group','Earlier hits','Earlier total','Later hits','Later total'][j]} row ${i+1}" ${j?'inputmode="numeric" type="text" maxlength="10"':'maxlength="80"'} value="${esc(g[k])}" required>`).join('')+'<button type="button" class="remove" data-action="remove" aria-label="Remove group">×</button></div>'
}
function saveEditor(f){
 const fd=new FormData(f),txt=k=>String(fd.get(k)||'').trim()
 if(['title','metric','before','after'].some(k=>!txt(k)))throw Error('Complete all four comparison labels.')
 if(txt('before')===txt('after'))throw Error('Use different labels for the two periods.')
 const raw=$('#raw')
 const rows=raw?parseCSV(raw.value):[...document.querySelectorAll('.editRow')].map((e,i)=>{
   const [name,...nums]=Array.from(e.querySelectorAll('input'),n=>n.value.trim())
   if(nums.some(n=>!/^\d+$/.test(n)||Number(n)>1e9))throw Error('Row '+(i+1)+': use whole counts from 0 to 1,000,000,000.')
   const [a,n,b,m]=nums.map(Number)
   return {name,a,n,b,m}
 })
 if(!rows.length)throw Error('At least one group is needed.')
 load({title:txt('title'),before:txt('before'),after:txt('after'),metric:txt('metric'),unit:raw?'observations':data.unit,story:'',rows})
 window.scrollTo(0,0)
}
function share(){
 open('Export a brief',`<p>Save a standalone HTML report of this comparison. It includes all counts, the current mix, and the calculation method. Open it offline or print it to PDF.</p>
 <div class="report-list"><div class="row"><b id="outTitle"></b><small>HTML · OFFLINE</small></div>
 <div class="summaries"><div><small>Earlier</small><strong>${pct(r.p)}</strong></div><div><small>Later</small><strong>${pct(r.q)}</strong></div><div><small>Fixed mix</small><strong>${pct(r.fixed)}</strong></div></div>
 <div class="reportnames" id="outNames"></div></div>
 <div class="privacy"><label><input type="checkbox" id="mask"> Replace group names and labels</label><p>Counts remain visible. Use only data you are permitted to share.</p></div>
 <div class="row bottom"><span>No outside resources required</span>${btn('brief','Download HTML','primary')}</div>`)
 showNames()
}
function exportSource(){
 return $('#mask').checked?{title:'Group rate review',rows:data.rows.map((g,i)=>({...g,name:'Group '+(i+1)}))}:data
}
function showNames(){
 const src=exportSource()
 $('#outTitle').textContent=src.title
 $('#outNames').textContent='Included groups · '+src.rows.map(g=>g.name).join(', ')
}
function deliver(){
 const html=buildBrief(exportSource(),mix)
 download(html,'Mixframe-brief.html','text/html;charset=utf-8');modal.close();notify('Report prepared. Open it offline to review or print.')
}
function help(){
 open('What the mix changes',`<p>A group rate is successes divided by observations. Its share is the group total divided by the full period total. Overall, larger groups carry more weight.</p>
 <h3>One rate, two explanations</h3><p>Hold the earlier shares fixed and use the later rates. Subtract the earlier overall rate to find the within-group change. The gap from the reweighted rate to the observed later rate is the mix effect.</p>
 ${r.comparable?`<div class="calc">${pct(r.p)} &nbsp; → &nbsp; ${pct(r.fixed)} &nbsp; → &nbsp; ${pct(r.q)}</div>`:''}
 <h3>What does break-even mean?</h3><p>The slider moves every share in a straight line from the earlier mix to the later one. Break-even is where the reweighted later rate equals the earlier baseline. The button appears only if that point is strictly between the two ends.</p>
 <p>When every group changes in one direction but the overall rate moves the other way, this is Simpson’s paradox. Changing weights is a descriptive test. It does not tell us why a change happened. Small groups can have unstable rates.</p>
 <p>Raw counts stay in this browser tab. Refreshing resets the workbench to the on-time bus example.</p>`)
}
document.addEventListener('click',e=>{
 const action=e.target.closest('[data-action]')?.dataset.action
 const key=e.target.closest('[data-group],[data-ribbon]')
 if(key&&r.comparable){
  stop()
  const k=Number(key.dataset.group??key.dataset.ribbon)
  index=index===k?-1:k;setMix(mix);return
 }
 if(!action)return
 if(action!=='play')stop()
 try{
 switch(action){
 case 'close':modal.close();break
 case 'start':setMix(0);break
 case 'end':setMix(1);break
 case 'cross':setMix(crossing(r));break
 case 'play':animate();break
 case 'method':case 'guide':help();break
 case 'import':inputScreen(true);break
 case 'edit':inputScreen();break
 case 'remove':if($('.editRow')&&document.querySelectorAll('.editRow').length>1)e.target.closest('.editRow').remove();else throw Error('Keep at least one group.');break
 case 'add':{
  const n=document.querySelectorAll('.editRow').length
  if(n===12)throw Error('A comparison can have at most 12 groups.')
  $('#editRows').insertAdjacentHTML('beforeend',editRow({name:'',a:'',n:'',b:'',m:''},n))
  $('#editRows').lastElementChild.querySelector('input').focus();break}
 case 'export':share();break
 case 'brief':deliver();break
 case 'template':case 'csv':download('\ufeff'+toCSV(action==='csv'?r.rows:examples[0].rows),'Mixframe-counts.csv','text/csv;charset=utf-8');break
 case 'undo':if(undo){const old=undo;undo=null;load(old.data,false);setMix(old.mix)}break
 }
 }catch(ex){if(modal.open)modal.querySelector('.error').textContent=ex.message;else notify(ex.message)}
})
document.addEventListener('input',e=>{if(e.target.id==='slider'){stop();setMix(+e.target.value/1000)}})
document.addEventListener('change',async e=>{
 if(e.target.id==='mask'){showNames();return}
 if(e.target.id==='example'){const next=examples.find(d=>d.id===e.target.value);if(next)load(next);return}
 if(e.target.id==='load'){
  const f=e.target.files[0],box=$('#raw')
  if(!f)return
  try{
   if(f.size>160000)throw Error('Use a text file under 160 KB.')
   box.value=await f.text();parseCSV(box.value);modal.querySelector('.error').textContent=''
  }catch(error){if(f.size>160000)box.value='';modal.querySelector('.error').textContent=error.message}
 }
})
document.addEventListener('submit',e=>{if(e.target.id==='editor'){e.preventDefault();try{saveEditor(e.target)}catch(err){modal.querySelector('.error').textContent=err.message}}})
render()

