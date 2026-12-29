// Each edge is a distribution over the same ordered set of groups.
// De Casteljau interpolation is shared by adjacent bands, so their boundaries
// coincide. The control-points produce a smoothstep from one edge to the other.
export const colors=['#3456d9','#e78636','#18806f','#9455bd','#b05868','#5482a3','#927019','#436238','#4c4397','#a33919','#5a6073','#803556']
export function fmt(value,places=2){
  if(value==null||!Number.isFinite(value))return '—'
  if(value!==0 && Math.abs(value)<.005)return value<0?'−<0.01':'<0.01'
  return new Intl.NumberFormat('en-US',{maximumFractionDigits:places}).format(value).replace('-','−')
}
export const pct=n=>n==null?'—':fmt(n*100)+'%'
export const pp=n=>n==null?'—':(n>0?'+':'')+fmt(n*100)+' pp'
export const esc=v=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]))
export function flow(rows,end,focus=-1){
 const l=28,r=492,top=10,h=209
 const curve=(y,z)=>'C 217 '+y+' 303 '+z+' '+r+' '+z
 const back=(y,z)=>'C 303 '+z+' 217 '+y+' '+l+' '+y
 let p=0,q=0
 const paths=[],ends=[],defs=[]
 rows.forEach((row,i)=>{
   const y=top+h*p, z=top+h*q
   p+=row.wa;q+=end[i]
   const y2=top+h*p,z2=top+h*q, ink=colors[i]
   const groupLabel=esc(row.name)+' · '+pct(row.wa)+' → '+pct(end[i])
   const active=focus===-1||i===focus, fade=active?1:.16
   defs.push(`<linearGradient id="flow${i}" x1="0" x2="1"><stop stop-color="${ink}" stop-opacity=".83"/><stop offset=".6" stop-color="${ink}" stop-opacity=".65"/><stop offset="1" stop-color="${ink}" stop-opacity=".91"/></linearGradient>`)
   const line=`M${l} ${y} ${curve(y,z)} V${z2} ${back(y2,z2)} Z`
   paths.push(`<g opacity="${fade}"><path d="${line}" data-ribbon="${i}" stroke="white" stroke-width="1.6" fill="url(#flow${i})"><title>${groupLabel}</title></path>`)
   for(let j=1;j<10;j++){
    const a=y+(y2-y)*j/10,b=z+(z2-z)*j/10
    paths.push(`<path d="M${l} ${a} ${curve(a,b)}" fill="none" stroke="white" stroke-opacity=".22" stroke-width=".8" pointer-events="none"/>`)
   }
   paths.push('</g>')
   for(const [x,u,v,value] of [[l-10,y,y2,row.wa],[r,z,z2,end[i]]]){
    const center=(u+v)/2,left=x<50
    if(v>u)ends.push(`<rect x="${x}" y="${u+.6}" width="10" height="${Math.max(.1,v-u-1.2)}" rx="2.7" fill="${ink}" opacity="${fade}"/>`)
    if(v-u<26||!active)continue
    const label=pct(value),boxWidth=label.length>4?78:55
    const dx=left?l+10:r-boxWidth-10
    ends.push(`<g pointer-events="none"><rect x="${dx}" y="${center-12}" width="${boxWidth}" height="24" rx="5" fill="#ffFFff" opacity=".97"/><text x="${dx+boxWidth/2}" y="${center+5}" text-anchor="middle" fill="#162541" font-size="14.5" font-weight="700">${label}</text></g>`)
   }
 })
 return `<svg viewBox="0 0 520 229" role="img" aria-label="${esc(rows.map((r,i)=>r.name+': '+pct(r.wa)+' to '+pct(end[i])).join('; '))}" xmlns="http://www.w3.org/2000/svg"><defs>${defs.join('')}</defs>${paths.join('')}${ends.join('')}</svg>`
}
