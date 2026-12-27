/* FYNX share kit: the course certificate, the member card, and saving or sharing them as a picture or a PDF.
 * Everything is drawn in the browser as SVG with the fonts inside it, so the saved file looks the same everywhere.
 * Used by course.js and profile.js. DESIGN picks the certificate. */
window.FynxShareKit = (() => {
  'use strict';
  const DESIGN = 'night';
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fit=(s,max,width,k=.52)=>Math.round(Math.min(max,width/(Math.max(6,s.length)*k)));
  const n=v=>Math.round(v*10)/10;
  const T=(x,y,s,o={})=>`<text x="${x}" y="${y}" font-family="${o.f||'Inter Tight'}, ${o.fb||'sans-serif'}" font-size="${o.s||16}" font-weight="${o.w||400}" fill="${o.c||'#111'}"${o.a?` text-anchor="${o.a}"`:''}${o.ls?` letter-spacing="${o.ls}"`:''}${o.i?' font-style="italic"':''}${o.t?` transform="${o.t}"`:''}${o.op?` opacity="${o.op}"`:''}>${esc(s)}</text>`;
  const mark=(x,y,size,c,w=3.4)=>`<g transform="translate(${x} ${y}) scale(${size/38})" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="M3 32C3 18 11 3 17 3c9 0 8 15-1 24L7 34M14 5c-3 10 0 20 12 28"/></g>`;
  function rng(seed){let a=seed;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
  const wrap=(bg,body,label)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 850" width="1100" height="850" role="img" aria-label="${label}"><rect width="1100" height="850" fill="${bg}"/>${body}</svg>`;
  // Signature block. The script lines are stand-ins until the real signatures are supplied.
  function sign(x,y,who,role,o){const w=o.w||230,mid=o.a==='middle',tx=mid?x+w/2:x,an=mid?'middle':'';
    return T(tx+(mid?0:4),y-12,who,{f:who[0]==='E'?'Mrs Saint Delafield':'Herr Von Muellerhoff',fb:'cursive',s:who[0]==='E'?(w<250?52:56):(w<250?50:54),c:o.ink,a:an})+`<path d="M${x} ${y}h${w}" stroke="${o.line}" stroke-width="1.2"/>`+T(tx,y+24,who,{f:o.f,fb:o.fb,s:17,w:600,c:o.c,a:an})+T(tx,y+45,role,{f:o.f2||o.f,fb:o.fb,s:14,c:o.sub,a:an});}
  const CEO='Chief Executive Officer',CFO='Chief Financial Officer';

  /* 1. After hours: the Terminal at night. 36 candles, one for each lesson. */
  function night(d){const A='#ffb000',r=rng(11);let p=0,c='';const step=1100/36;
    const pts=[...Array(36)].map((_,i)=>{const o=p;p+=((r()-.36)*34);return [o,p,r()*16,r()*16,i];});const lo=Math.min(...pts.map(q=>Math.min(q[0],q[1]))),hi=Math.max(...pts.map(q=>Math.max(q[0],q[1]))),Y=v=>842-(v-lo)/(hi-lo)*330-20;
    for(const [o,q,u,l,i] of pts){const x=step*i+step/2,up=q>=o,top=Y(Math.max(o,q)),h=Math.max(5,Math.abs(Y(o)-Y(q))),op=n(.2+.62*(i/35)**1.2);c+=`<g opacity="${op}"><path d="M${n(x)} ${n(top-u)}V${n(top+h+l)}" stroke="${A}" stroke-width="1.5"/><rect x="${n(x-9)}" y="${n(top)}" width="18" height="${n(h)}" fill="${up?A:'#070908'}" stroke="${A}" stroke-width="1.5"/></g>`;}
    let g='';for(let y=170;y<850;y+=85)g+=`<path d="M0 ${y}H1100" stroke="#fff" stroke-opacity=".05"/>`;
    const name=fit(d.name,104,900,.5);
    return wrap('#070908',`<defs><linearGradient id="nf" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#070908"/><stop offset=".5" stop-color="#070908" stop-opacity=".97"/><stop offset=".68" stop-color="#070908" stop-opacity="0"/></linearGradient></defs>${g}${c}<rect y="440" width="1100" height="410" fill="url(#nf)"/>
    ${mark(64,56,42,'#fff')}${T(114,88,'FYNX',{s:32,w:700,c:'#fff'})}${T(207,88,'Terminal Course',{s:32,w:400,c:'#9fa8a2'})}
    ${T(1036,86,d.id,{f:'IBM Plex Mono',fb:'monospace',s:17,c:A,a:'end'})}
    ${T(64,232,'Certificate of completion',{s:27,w:500,c:A})}
    ${T(60,232+name*1.12,d.name,{s:name,w:600,c:'#fff',ls:-name*.025})}
    ${T(64,412,'finished all 36 lessons of the FYNX Terminal Course,',{s:24,c:'#d5dbd7'})}${T(64,446,'from the first chart to the hardest tools.',{s:24,c:'#d5dbd7'})}
    ${T(64,512,d.date,{f:'IBM Plex Mono',fb:'monospace',s:18,c:'#fff'})}
    ${sign(64,690,'Elham Amini',CEO,{ink:'#fff',line:'#56605a',c:'#fff',sub:'#a9b2ad'})}${sign(334,690,'Romal Amini',CFO,{ink:'#fff',line:'#56605a',c:'#fff',sub:'#a9b2ad'})}
    ${T(64,800,'FYNX LLC. Course completion only, not a professional license.',{s:14,c:'#a9b2ad'})}`,'FYNX certificate, dark Terminal design');}

  /* 2. Share certificate: engraved like the paper stock certificates once printed for investors. */
  function rosette(cx,cy,R,amp,waves,lines,color,w=.8,op=1,N=480){let s='';for(let k=0;k<lines;k++){let d='';const ph=k/lines*Math.PI*2/waves*1;for(let i=0;i<N;i++){const t=i/N*Math.PI*2,r=R+amp*Math.sin(waves*(t+ph))+amp*.42*Math.sin(waves*2*t-ph*waves);d+=(i?'L':'M')+n(cx+r*Math.cos(t))+' '+n(cy+r*Math.sin(t));}s+=`<path d="${d}Z"/>`;}return `<g fill="none" stroke="${color}" stroke-width="${w}" opacity="${op}">${s}</g>`;}
  function band(x1,y1,x2,y2,h,period,color){const len=Math.hypot(x2-x1,y2-y1),ux=(x2-x1)/len,uy=(y2-y1)/len,m=Math.round(len/period);let s='';for(let k=0;k<6;k++){let d='';const N=m*12;for(let i=0;i<=N;i++){const t=i/N,off=h*Math.sin(t*m*Math.PI*2+k*Math.PI/3)*(.62+.38*Math.cos(t*m*Math.PI*4));d+=(i?'L':'M')+n(x1+ux*len*t-uy*off)+' '+n(y1+uy*len*t+ux*off);}s+=`<path d="${d}"/>`;}return `<g fill="none" stroke="${color}" stroke-width=".9">${s}</g>`;}
  function share2(d){const I='#1c3557',P='#eef2f6',name=fit(d.name,82,760,.47);
    const b=54,c=[[b,b],[1100-b,b],[1100-b,850-b],[b,850-b]];
    const corner=`<g id="cr"><circle r="41" fill="${P}"/>`+rosette(0,0,27,11,9,7,I,.8,1,260)+`<circle r="13" fill="${P}" stroke="${I}"/>`+T(0,6,'36',{f:'Bodoni Moda',fb:'serif',s:16,w:700,c:I,a:'middle'})+'</g>',corners=`<defs>${corner}</defs>`+c.map(([x,y])=>`<use href="#cr" x="${x}" y="${y}"/>`).join('');
    return wrap(P,`${rosette(550,452,196,54,18,11,'#8fa6c0',.7,.34)}${rosette(550,452,104,30,12,8,'#8fa6c0',.7,.42)}
    ${band(96,b,1004,b,17,38,I)}${band(96,850-b,1004,850-b,17,38,I)}${band(b,96,b,754,17,38,I)}${band(1100-b,96,1100-b,754,17,38,I)}
    <rect x="80" y="80" width="940" height="690" fill="none" stroke="${I}" stroke-width="2.4"/><rect x="87" y="87" width="926" height="676" fill="none" stroke="${I}" stroke-width=".8"/><rect x="28" y="28" width="1044" height="794" fill="none" stroke="${I}" stroke-width="1.4"/>${corners}
    ${T(124,140,'No.',{f:'Bodoni Moda',fb:'serif',s:18,c:I})}${T(158,140,d.id,{f:'IBM Plex Mono',fb:'monospace',s:19,w:500,c:'#b3261e'})}
    ${T(976,140,'36 lessons',{f:'Bodoni Moda',fb:'serif',s:19,c:I,a:'end'})}
    ${mark(534,112,42,I)}${T(550,216,'FYNX LLC',{f:'Bodoni Moda',fb:'serif',s:46,w:700,c:I,a:'middle',ls:3})}
    ${T(550,268,'Certificate of completion',{f:'Bodoni Moda',fb:'serif',s:28,c:I,a:'middle',i:1})}
    ${T(550,340,'This certifies that',{f:'Bodoni Moda',fb:'serif',s:21,c:I,a:'middle'})}
    ${T(550,340+22+name*.86,d.name,{f:'Bodoni Moda',fb:'serif',s:name,w:600,c:'#0d1c30',a:'middle'})}<path d="M250 468H850" stroke="${I}" stroke-width="1"/>
    ${T(550,508,'is the holder of thirty-six completed lessons of the',{f:'Bodoni Moda',fb:'serif',s:21,c:I,a:'middle'})}${T(550,538,'FYNX Terminal Course, fully watched and recorded',{f:'Bodoni Moda',fb:'serif',s:21,c:I,a:'middle'})}${T(550,568,`on ${d.date}.`,{f:'Bodoni Moda',fb:'serif',s:21,c:I,a:'middle'})}
    ${sign(142,672,'Elham Amini',CEO,{a:'middle',w:260,ink:'#0d1c30',line:I,c:I,sub:I,f:'Bodoni Moda',fb:'serif'})}${sign(698,672,'Romal Amini',CFO,{a:'middle',w:260,ink:'#0d1c30',line:I,c:I,sub:I,f:'Bodoni Moda',fb:'serif'})}
    ${T(550,745,'Course completion only, not a professional license or a security.',{f:'Bodoni Moda',fb:'serif',s:14,c:I,a:'middle'})}`,'FYNX certificate, engraved share certificate design');}

  /* 3. Thirty-six of thirty-six: a poster. */
  function poster(d){const A='#ffb000',K='#0b0d0c',name=fit(d.name,92,610,.5);let sq='';for(let i=0;i<36;i++){const x=48+(i%6)*48,y=522+Math.floor(i/6)*48;sq+=`<rect x="${x}" y="${y}" width="40" height="40" fill="${K}"/><path d="M${x+11} ${y+21}l6 6 12-13" fill="none" stroke="${A}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;}
    let py;const two=d.name.split(' '),long=d.name.length>13&&two.length>1,l1=long?two.slice(0,-1).join(' '):d.name,l2=long?two.at(-1):'',ns=long?fit(l1.length>l2.length?l1:l2,96,610,.52):name;py=Math.round(212+ns*(long?2.04:1.08)+72);
    return wrap('#ffffff',`<rect width="380" height="850" fill="${A}"/>${T(38,232,'36',{s:236,w:800,c:K,ls:-14})}${T(48,300,'of 36 lessons',{s:36,w:600,c:K,ls:-.5})}${sq}
    ${mark(440,56,38,K)}${T(486,85,'FYNX',{s:29,w:700,c:K})}${T(1052,84,d.id,{f:'IBM Plex Mono',fb:'monospace',s:16,c:'#545b57',a:'end'})}
    ${T(440,212,'Certificate of completion',{s:26,w:500,c:'#545b57'})}
    ${T(436,212+ns*1.08,l1,{s:ns,w:700,c:K,ls:-ns*.032})}${l2?T(436,212+ns*2.04,l2,{s:ns,w:700,c:K,ls:-ns*.032}):''}
    ${T(440,py,'watched and completed the full FYNX Terminal',{s:23,c:K})}${T(440,py+32,'Course on',{s:23,c:K})}${T(545,py+32,d.date+'.',{s:23,w:600,c:K})}
    ${sign(440,702,'Elham Amini',CEO,{w:270,ink:K,line:K,c:K,sub:'#545b57'})}${sign(752,702,'Romal Amini',CFO,{w:270,ink:K,line:K,c:K,sub:'#545b57'})}
    ${T(440,802,'FYNX LLC. Course completion only, not a professional license.',{s:14,c:'#545b57'})}`,'FYNX certificate, amber poster design');}

  /* 4. Black tie: gold on deep green, a dial with one mark for each lesson. */
  function tie(d){const G='#dcb871',W='#f5efe0',name=fit(d.name,94,820,.44);let t='';for(let i=0;i<36;i++){const a=i/36*Math.PI*2-Math.PI/2,big=i%6===0,r1=78,r2=big?98:91;t+=`<path d="M${n(550+r1*Math.cos(a))} ${n(166+r1*Math.sin(a))}L${n(550+r2*Math.cos(a))} ${n(166+r2*Math.sin(a))}" stroke="${G}" stroke-width="${big?3.4:2}" stroke-linecap="round"/>`;}
    const f={f:'Cormorant Garamond',fb:'serif'};
    return wrap('#0c241c',`<defs><radialGradient id="tg" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="#17402f"/><stop offset="1" stop-color="#081a14"/></radialGradient></defs><rect width="1100" height="850" fill="url(#tg)"/>
    <path d="M430 40H40V810H1060V40H670" fill="none" stroke="${G}" stroke-width="2"/><path d="M430 50H50V800H1050V50H670" fill="none" stroke="${G}" stroke-width=".8"/>
    ${t}<circle cx="550" cy="166" r="64" fill="none" stroke="${G}" stroke-width="1"/>${mark(525,130,66,G,3)}
    ${T(550,326,'Certificate of Completion',{...f,s:42,w:500,c:G,a:'middle'})}
    ${T(550,376,'FYNX LLC presents this certificate to',{...f,s:25,c:W,a:'middle',i:1})}
    ${T(550,376+18+name*.88,d.name,{...f,s:name,w:600,c:W,a:'middle'})}
    ${T(550,532,'for completing all 36 lessons of the FYNX Terminal Course,',{...f,s:26,w:500,c:W,a:'middle'})}${T(550,565,'from the first chart to the hardest tools.',{...f,s:26,w:500,c:W,a:'middle'})}
    ${sign(110,704,'Elham Amini',CEO,{...f,a:'middle',w:250,ink:W,line:G,c:W,sub:G}).replace(/font-size="17"/g,'font-size="21"').replace(/font-size="14"/g,'font-size="18"')}${sign(740,704,'Romal Amini',CFO,{...f,a:'middle',w:250,ink:W,line:G,c:W,sub:G}).replace(/font-size="17"/g,'font-size="21"').replace(/font-size="14"/g,'font-size="18"')}
    ${T(550,690,d.date,{...f,s:27,w:600,c:G,a:'middle'})}${T(550,718,d.id,{f:'IBM Plex Mono',fb:'monospace',s:15,c:W,a:'middle'})}
    ${T(550,781,'Course completion only, not a professional license.',{...f,s:17,w:500,c:G,a:'middle'})}`,'FYNX certificate, green and gold formal design');}

  /* 5. Order filled: a trading floor ticket with a tear-off stub. */
  function ticket(d){const K='#14181f',B='#2346d6',L='#b9bfca',M={f:'IBM Plex Mono',fb:'monospace'},r=rng(5);let bars='',x=0;while(x<250){const w=1.5+Math.floor(r()*4)*1.5,g=2+Math.floor(r()*3)*1.5;if(x+w<250)bars+=`<rect x="${n(x)}" y="0" width="${w}" height="64"/>`;x+=w+g;}
    const name=fit(d.name,74,700,.52),field=(X,Y,w,h,label,val,s=25)=>`<rect x="${X}" y="${Y}" width="${w}" height="${h}" fill="none" stroke="${K}" stroke-width="1.4"/>`+T(X+14,Y+26,label,{s:15,w:500,c:'#4d5565'})+T(X+14,Y+h-18,val,{...M,s,w:500,c:K});
    let hole='';for(let y=64;y<800;y+=17)hole+=`<circle cx="818" cy="${y}" r="3.2"/>`;
    return wrap('#d9deea',`<path d="M40 60a20 20 0 0 1 20-20H798a20 20 0 0 0 40 0H1040a20 20 0 0 1 20 20V790a20 20 0 0 1-20 20H838a20 20 0 0 0-40 0H60a20 20 0 0 1-20-20Z" fill="#fff"/><path d="M838 40H1040a20 20 0 0 1 20 20V790a20 20 0 0 1-20 20H838a20 20 0 0 0-20-20V60a20 20 0 0 0 20-20Z" fill="${B}"/><g fill="#d9deea">${hole}</g>
    ${mark(76,76,40,K)}${T(124,107,'FYNX',{s:31,w:700,c:K})}${T(214,107,'Course ticket',{s:31,c:'#4d5565'})}
    ${T(76,186,'Certificate of completion',{s:24,w:600,c:B})}${T(73,190+name,d.name,{s:name,w:700,c:K,ls:-name*.028})}
    ${field(76,308,456,92,'Course','FYNX Terminal Course')}${field(532,308,248,92,'Status','Completed')}
    ${field(76,400,228,92,'Lessons filled','36 of 36')}${field(304,400,228,92,'Watch time','66 minutes')}${field(532,400,248,92,'Date',d.date,20)}
    ${T(76,532,'Every lesson was watched to the end, from the first chart to the hardest tools.',{s:18.5,c:K})}
    ${sign(76,692,'Elham Amini',CEO,{w:300,ink:B,line:K,c:K,sub:'#4d5565'})}${sign(436,692,'Romal Amini',CFO,{w:300,ink:B,line:K,c:K,sub:'#4d5565'})}
    ${T(76,782,'FYNX LLC. Course completion only, not a professional license.',{s:14,c:'#4d5565'})}
    ${mark(901,84,100,'#fff',2.8)}${T(939,262,'36 / 36',{s:44,w:700,c:'#fff',a:'middle',ls:-1})}${T(939,292,'lessons complete',{s:18,c:'#fff',a:'middle'})}
    ${T(939,372,d.name.split(' ')[0],{s:fit(d.name.split(' ')[0],30,190,.55),w:600,c:'#fff',a:'middle'})}
    <g transform="translate(907 760) rotate(-90)" fill="#fff">${bars}</g>${T(0,0,d.id,{...M,s:16,c:'#fff',t:'translate(1000 760) rotate(-90)'})}`,'FYNX certificate, trading ticket design');}

  /* Member card: 1200 x 630, the size social apps show in full. d: {name, handle, headline, bio, chips[], since, graduate, photo} */
  function lines(text, max, count) { const out = []; let line = ''; for (const w of String(text || '').trim().split(/\s+/)) { if (!w) continue; const next = line ? line + ' ' + w : w; if (next.length > max && line) { out.push(line); line = w; } else line = next; } if (line) out.push(line); if (out.length > count) { out.length = count; out[count - 1] = out[count - 1].replace(/[\s.,;:]*$/, '') + '…'; } return out.map(l => l.length > max + 6 ? l.slice(0, max + 5) + '…' : l); }
  function memberCard(d) {
    const A = '#ffb000', r = rng(11), long = String(d.name || ''), size = fit(long, 74, 700, .52), bio = lines(d.bio, 62, 3); let c = '', p = 0;
    const pts = [...Array(26)].map((_, i) => { const o = p; p += (r() - .36) * 34; return [o, p, r() * 14, r() * 14, i]; }), lo = Math.min(...pts.map(q => Math.min(q[0], q[1]))), hi = Math.max(...pts.map(q => Math.max(q[0], q[1]))), Y = v => 600 - (v - lo) / (hi - lo) * 270;
    for (const [o, q, u, l, i] of pts) { const x = 620 + i * 23, top = Y(Math.max(o, q)), h = Math.max(4, Math.abs(Y(o) - Y(q))); c += `<g opacity="${n(.06 + .34 * (i / 25))}"><path d="M${x} ${n(top - u)}V${n(top + h + l)}" stroke="${A}" stroke-width="1.5"/><rect x="${x - 7}" y="${n(top)}" width="14" height="${n(h)}" fill="${q >= o ? A : '#070908'}" stroke="${A}" stroke-width="1.5"/></g>`; }
    const initials = long.split(/\s+/).filter(Boolean).map(w => [...w][0]).slice(0, 2).join('').toUpperCase() || 'F';
    const face = d.photo ? `<clipPath id="fc"><circle cx="124" cy="222" r="60"/></clipPath><image href="${esc(d.photo)}" x="64" y="162" width="120" height="120" preserveAspectRatio="xMidYMid slice" clip-path="url(#fc)"/><circle cx="124" cy="222" r="61" fill="none" stroke="${A}" stroke-width="3"/>` : `<circle cx="124" cy="222" r="60" fill="${A}"/>` + T(124, 239, initials, {s: 48, w: 700, c: '#0a0800', a: 'middle'});
    let y = 336, chips = '', x = 64;
    const text = bio.map((l, i) => T(64, y + i * 34, l, {s: 25, c: '#d5dbd7'})).join('');
    for (const s of (d.chips || []).slice(0, 5)) { const w = Math.round(s.length * 10.6 + 34); if (x + w > 1100) break; chips += `<rect x="${x}" y="468" width="${w}" height="42" rx="21" fill="#141917" stroke="#3a4540"/>` + T(x + w / 2, 495, s, {s: 19, w: 500, c: '#f1f4f2', a: 'middle'}); x += w + 10; }
    const sub = [d.handle ? '@' + d.handle.replace(/^@/, '') : '', d.headline].filter(Boolean).join('  ·  ');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" role="img" aria-label="${esc('FYNX member card: ' + long)}"><rect width="1200" height="630" fill="#070908"/>${c}
    ${mark(64, 52, 40, '#fff')}${T(112, 83, 'FYNX', {s: 31, w: 700, c: '#fff'})}${T(202, 83, 'Terminal member', {s: 31, c: '#9fa8a2'})}
    ${face}${T(212, sub ? 222 : 240, long, {s: size, w: 600, c: '#fff', ls: -size * .025})}${sub ? T(214, 264, sub.slice(0, 60), {s: 25, c: A}) : ''}${text}${chips}
    ${T(64, 572, [d.graduate ? 'Terminal Course graduate' : '', d.since ? 'Member since ' + d.since : ''].filter(Boolean).join('   ·   '), {s: 21, c: '#a9b2ad'})}${T(1136, 572, 'fynxnews.com', {s: 21, w: 600, c: '#fff', a: 'end'})}</svg>`;
  }

  /* --- files --------------------------------------------------------------------------------------------- */
  const FONTS = [['Inter Tight', 'inter-tight', [400, 500, 600, 700, 800]], ['IBM Plex Mono', 'ibm-plex-mono', [400, 500]], ['Mrs Saint Delafield', 'mrs-saint-delafield', [400]], ['Herr Von Muellerhoff', 'herr-von-muellerhoff', [400]],
    ['Bodoni Moda', 'bodoni-moda', [400, 600, 700, '400-italic']], ['Cormorant Garamond', 'cormorant-garamond', [400, 500, 600, '400-italic']]];
  const cache = new Map();
  const dataURL = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(blob); });
  const font = file => { if (!cache.has(file)) cache.set(file, fetch('/assets/fonts/share/' + file + '.woff2').then(r => { if (!r.ok) throw Error('Font ' + r.status); return r.blob(); }).then(dataURL).catch(e => { cache.delete(file); throw e; })); return cache.get(file); };
  // Only the fonts that the drawing names go into the file.
  async function withFonts(svg) {
    const css = (await Promise.all(FONTS.filter(([name]) => svg.includes(`font-family="${name}`)).flatMap(([name, file, weights]) => weights.map(async w => { const [weight, style = 'normal'] = String(w).split('-'); return `@font-face{font-family:'${name}';font-weight:${weight};font-style:${style};src:url(${await font(file + '-' + w)}) format('woff2')}`; })))).join('');
    return svg.replace(/^(<svg[^>]*>)/, `$1<style>${css}</style>`);
  }
  const url = async svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(await withFonts(svg));
  const pause = ms => new Promise(r => setTimeout(r, ms));
  async function canvas(svg, scale = 2) {
    const img = new Image(), [, w, h] = /viewBox="0 0 (\d+) (\d+)"/.exec(svg); img.src = await url(svg); await img.decode();
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w * scale; c.height = h * scale;
    // Safari can draw the first pass before the fonts inside the picture are ready, so draw it a second time.
    for (const wait of [0, 180]) { await pause(wait); x.clearRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); }
    return c;
  }
  const blobOf = (c, type, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('Picture unavailable')), type, q));
  const png = async svg => blobOf(await canvas(svg), 'image/png');
  // One landscape Letter page with the picture on it.
  async function pdf(svg, title) {
    const c = await canvas(svg, 3), jpg = new Uint8Array(await (await blobOf(c, 'image/jpeg', .94)).arrayBuffer()), enc = new TextEncoder(), parts = [], at = []; let size = 0;
    const add = v => { const b = typeof v === 'string' ? enc.encode(v) : v; parts.push(b); size += b.length; }, obj = (id, ...v) => { at[id] = size; add(`${id} 0 obj\n`); v.forEach(add); add('\nendobj\n'); };
    const page = 'q 792 0 0 612 0 0 cm /I Do Q', name = [...title].map(ch => ch.charCodeAt(0).toString(16).padStart(4, '0')).join('');
    add('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>'); obj(3, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 792 612]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>');
    obj(4, `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`, jpg, '\nendstream'); obj(5, `<</Length ${page.length}>>\nstream\n${page}\nendstream`); obj(6, `<</Title<FEFF${name}>/Creator(FYNX Terminal)>>`);
    const start = size; add(`xref\n0 7\n0000000000 65535 f \n${at.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 7/Root 1 0 R/Info 6 0 R>>\nstartxref\n${start}\n%%EOF`);
    return new Blob(parts, {type: 'application/pdf'});
  }
  function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  // Phones open their share sheet with the picture. Where that is missing, the picture is saved instead.
  async function share(blob, name, text) {
    const file = new File([blob], name, {type: blob.type});
    if (navigator.canShare?.({files: [file]})) { try { await navigator.share({files: [file], text}); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'closed'; } }
    save(blob, name); return 'saved';
  }

  /* --- account (shared with the website and the apps) ------------------------------------------------------ */
  let api = null;
  const account = () => api ||= import('/assets/js/account-sync.js?v=20261210-sync-quota-1').then(async m => { await m.connected; return m; }).catch(() => { api = null; return null; });
  const designs = {night, share: share2, poster, tie, ticket};
  return {certificate: d => designs[DESIGN](d), designs, memberCard, url, png, pdf, save, share, account, DESIGN};
})();
