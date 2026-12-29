/* The static rankings and the interactive filters use exactly the same units and links. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FynxBillionaires = factory();
})(globalThis, function () {
  'use strict';
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const number = value => value.toLocaleString('en-US');
  const dec = (value, places) => value.toFixed(places).replace(/\.?0+$/, '');
  function dollars(value, places=2) {
    if (value >= 1000) return '$' + dec(value/1000, 3) + 'T';
    if (value >= 1 || !value) return '$' + dec(value, places) + 'B';
    if (value >= .001) return '$' + dec(value*1000,1) + 'M';
    return '$' + number(Math.round(value * 1e9));
  }
  const date = (iso, short=false) => new Date(iso).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:short?undefined:'numeric'});
  const change = p => p.changeB == null ? null : p.changeB/(p.netWorthB-p.changeB)*100;
  function movement(p, percent=false) {
    if (p.changeB == null) return '<span class="quiet" title="No comparable estimate a week earlier">—</span>';
    const n = percent ? change(p) : p.changeB;
    const label = percent ? (Math.abs(n) < .01 && n ? '&lt;0.01' : dec(Math.abs(n),2))+'%' : dollars(Math.abs(n));
    return '<span class="'+(n>0?'up':n<0?'down':'quiet')+'">'+(n>0?'+':n<0?'−':'')+label+'</span>';
  }
  const link = p => '/billionaires/' + (p.bio ? encodeURIComponent(p.slug)+'/' : '?person='+encodeURIComponent(p.slug));
  const plainName = p => p.name.replace(/ & family$/i,'');
  function portrait(p, eager=false) {
    const initials = plainName(p).split(/\s+/).filter((_,i,a)=>!i||i===a.length-1).map(s=>s[0]).join('');
    const photo = p.photo && /^\/assets\/images\/billionaires\/[a-z0-9-]+\.(jpg|png|webp)$/.test(p.photo.url);
    return '<span class="portrait" aria-hidden="true">'+esc(initials)+(photo ? '<img src="'+p.photo.url+'" alt="" '+(eager?'':'loading="lazy" ')+'decoding="async">' : '')+'</span>';
  }
  function row(p, max) {
    const worth = dollars(p.netWorthB);
    return '<a class="entry" href="'+link(p)+'">'+
      '<span class="rank">'+number(p.rank)+'</span><span class="identity">'+portrait(p)+
      '<span><strong>'+esc(p.name)+'</strong><small>'+esc(p.company || p.business)+'</small></span></span>'+
      '<span class="worth">'+worth+'<i style="--share:'+Math.min(100,p.netWorthB/max*100).toFixed(2)+'%"></i></span>'+
      '<span class="delta">'+movement(p)+(p.changeB==null?'':'<small>'+movement(p,true)+'</small>')+'</span>'+
      '<span class="sector">'+esc(p.industry)+'</span><span class="nation">'+esc(p.country)+'</span><span class="go" aria-hidden="true">›</span></a>';
  }
  function normalize(value) {
    return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,'').trim();
  }
  const groups = {
    all:()=>true, top:p=>p.rank<=10, women:p=>p.gender==='f', nontech:p=>p.industry!=='Technology' && p.industry!=='Unclassified',
    young:p=>p.age != null && p.age<40, profiles:p=>!!p.bio,
    gains:p=>p.changeB>0, losses:p=>p.changeB<0
  };
  function select(people,{q='',country='',industry='',group='all',sort='rank'}) {
    const words = normalize(q).split(/\s+/).filter(Boolean);
    const results = people.filter(p=>{
      if ((country && p.country!==country) || (industry && p.industry!==industry) || !groups[group](p)) return false;
      if (!words.length) return true;
      const fields = normalize([p.name,p.business,p.company,p.industry,p.country].join(' '));
      return words.every(word=>fields.includes(word));
    });
    if (sort==='name') results.sort((a,b)=>a.name.localeCompare(b.name,'en'));
    if (['gain','loss','percent'].includes(sort)) {
      const score = p => sort==='percent' ? change(p) : p.changeB;
      results.sort((a,b)=> a.changeB==null ? +(b.changeB!=null) : b.changeB==null ? -1 : (sort==='loss'?1:-1)*(score(a)-score(b)));
    }
    return results;
  }
  function graph(points, label) {
    if (points.length<2) return '';
    const start = Date.parse(points[0].date), end = Date.parse(points.at(-1).date);
    const values = points.map(p=>p.netWorthB);
    const low = Math.min(...values), high = Math.max(...values);
    const coords = points.map((p,i)=>({
      x:Math.round(8+344*(Date.parse(p.date)-start)/(end-start)),
      y:high===low ? 47 : Math.round(82-70*(p.netWorthB-low)/(high-low)),
      title:date(p.date)+' · '+dollars(p.netWorthB),
      gap:i>0 && Date.parse(p.date)-Date.parse(points[i-1].date)>604800000
    }));
    return `<figure class="graph"><svg viewBox="0 0 360 92" role="img" aria-label="${esc(label)}, ${coords[0].title} to ${coords.at(-1).title}">
      <path d="M8,12H352M8,47H352M8,82H352" stroke="currentColor" stroke-opacity=".22" stroke-dasharray="3 5"/>
      ${coords.slice(1).map(({x,y,gap},i)=>`<path d="M${coords[i].x},${coords[i].y}L${x},${y}" fill="none" stroke="currentColor" stroke-width="2.6" ${gap?'stroke-dasharray="3 6"':''}/>`).join('')}
      ${coords.map(({x,y,title},i)=>`<circle cx="${x}" cy="${y}" r="${i===coords.length-1?5:3}" fill="currentColor"><title>${title}</title></circle>`).join('')}
    </svg><figcaption><span>${date(start,true)}</span><span>${date(end,true)}</span></figcaption></figure>`;
  }
  return {graph,esc,number,dollars,date,change,movement,link,plainName,portrait,row,select};
});
