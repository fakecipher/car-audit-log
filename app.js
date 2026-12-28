'use strict';
{
// Everything lives in this phone's own storage (IndexedDB). The page has no server to send it to,
// and its security policy lets it talk to one address only: openrouter.ai, for the AI mechanic, with nothing but the words typed there.
// key, emoji, name, tone, keys it can't stand beside
const ST=[['good','👍','Good','ok',['nogood','notready']],['look','👀','Needs a look','info',[]],['needs','🧰','Needs something','warn',[]],
['notready','⏳','Not ready','warn',['good']],['damage','💥','Damage','bad',[]],['shop','🔧','Shop','warn',[]],['nogood','👎','No good','bad',['good']]];
// what was done to the car: key, emoji, name
const AC=[['audit','📋','Audit'],['clean','🧽','Cleaning'],['boost','🔋','Battery boost'],['batt','🪫','Battery changed'],
['fill','💨','Tire filled'],['tire','🛞','Tire changed'],['bumper','🔨','Bumper fix'],['toshop','🛠️','Took to shop'],['fetch','🚗','Vehicle retrieved'],
['gascard','💳','Gas card'],['gasrun','⛽','Gas run']], TAG={in:'Interior',ex:'Exterior'}, DOC=[['insp','Inspection date'],['reg','Registration date']];
// the most one shared file or one share may hold: the phone reads all of it into memory to share it
const BIG=200*1048576;
// a small springy move, never for people who asked their phone for less motion
const SPRING='linear(0,.009,.035 2.1%,.141,.281 6.7%,.723 12.9%,.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,.991,.977 51%,.974 53.8%,.975 57.1%,.997 69.8%,1.003 76.9%,1.004 83.8%,1)';
const spring=(el,kf,ms=500)=>{if(!el?.animate||matchMedia('(prefers-reduced-motion:reduce)').matches)return;try{el.animate(kf,{duration:ms,easing:SPRING})}catch{el.animate(kf,{duration:ms*.6,easing:'cubic-bezier(.2,.9,.3,1)'})}};
const $=i=>document.getElementById(i), esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const ic=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`, two=n=>String(n).padStart(2,'0');
const clean=s=>String(s??'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const dayOf=d=>d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()), timeOf=d=>two(d.getHours())+':'+two(d.getMinutes());
const okDay=s=>/^\d{4}-\d\d-\d\d$/.test(s), okId=s=>typeof s==='string'&&/^[\w-]+$/.test(s);
const newId=k=>k+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}};
const fmtT=t=>{if(!/^\d\d:\d\d/.test(t||''))return'No time';const[h,m]=t.split(':');return(h%12||12)+':'+m+(h<12?' AM':' PM')};
const hasT=t=>/^\d\d:\d\d/.test(t||'');
const longD=d=>{const[a,b,c]=d.split('-').map(Number);return new Date(a,b-1,c).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',...(a!==new Date().getFullYear()&&{year:'numeric'})})};
const fmtD=d=>{const n=new Date(),y=new Date(n.getFullYear(),n.getMonth(),n.getDate()-1);return d===dayOf(n)?'Today':d===dayOf(y)?'Yesterday':longD(d)};
// 'ready', a status from the first version, was merged into Good
const statusOf=e=>ST.filter(s=>Array.isArray(e.status)&&(e.status.includes(s[0])||s[0]==='good'&&e.status.includes('ready'))).map(s=>s[0]);
const stOf=e=>{const k=statusOf(e);return ST.filter(s=>k.includes(s[0]))};
// optional extras, on older cars all empty: gas (digits), did (action keys), tags (photo id to in or ex),
// insp and reg (a day, or 'none' for none in the vehicle; only month and year count and show, so new ones are kept as the 1st), clips (id in pics to {k: v video or a voice note, d seconds, s bytes})
const didOf=e=>AC.filter(a=>Array.isArray(e.did)&&e.did.includes(a[0])), gasOf=e=>String(e.gas??'').replace(/\D/g,'').slice(0,12), tagOf=(e,id)=>{const t=e.tags?.[id];return Object.hasOwn(TAG,t)?t:''};
const docOf=(e,k)=>e[k]==='none'||okDay(e[k])?e[k]:'', monY=d=>{const[a,b]=d.split('-').map(Number);return new Date(a,b-1,1).toLocaleDateString('en-US',{month:'short',year:'numeric'})};
const docs=e=>DOC.map(([k,n])=>[n,docOf(e,k)]).filter(x=>x[1]).map(([n,v])=>[n,v==='none'?'none in vehicle':monY(v)]);
const clipOf=(e,id)=>{const c=e.clips?.[id];return c&&(c.k==='v'||c.k==='a')?{k:c.k,d:Math.max(0,+c.d||0),s:Math.max(0,+c.s||0)}:null};
const secs=d=>{const s=Math.max(1,Math.round(d));return Math.floor(s/60)+':'+two(s%60)}, mb=s=>s<1e5?'0.1 MB':(s/1048576).toFixed(s<1e7?1:0)+' MB', many=(n,w)=>n+' '+w+(n===1?'':'s');
const clipN=e=>{const n=k=>(e.pics||[]).filter(i=>clipOf(e,i)?.k===k).length,v=n('v'),a=n('a');return[v&&many(v,'video'),a&&many(a,'voice note')].filter(Boolean).join(', ')};
// "2 interior, 1 exterior", empty when no photo has a label
const tagN=e=>{const n=k=>(e.pics||[]).filter(i=>!clipOf(e,i)&&tagOf(e,i)===k).length,o=n('');return n('in')||n('ex')?[n('in')&&n('in')+' interior',n('ex')&&n('ex')+' exterior',o&&o+' other'].filter(Boolean).join(', '):''};
const flip=(list,k)=>list.includes(k)?list.filter(x=>x!==k):[...list.filter(x=>!ST.find(s=>s[0]===k)[4].includes(x)),k];
const web=u=>{try{const x=new URL(u);return x.protocol==='https:'?x:null}catch{return null}};

let db=null, all=new Map(), kv={links:{},backup:0}, ready=false, filter=[], shownDays=30, sel=null, undoFn=null, toastT=0, picTarget=null;
const blank=()=>({plate:'',gas:'',insp:'',reg:'',did:[],tags:{},clips:{},status:[],note:'',timeOpen:false,day:'',time:'',pics:[]});
let draft=blank(), ed=null;

/* storage: entries by id, pics by id ({type, full, thumb} as bytes), kv for settings */
const openDb=()=>new Promise((ok,no)=>{const r=indexedDB.open('car-audit-log',1);r.onupgradeneeded=()=>{for(const s of['entries','pics','kv'])r.result.createObjectStore(s)};r.onsuccess=()=>{db=r.result;db.onclose=()=>{db=null};ok()};r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked'))});
const tx=async(names,mode,fn)=>{if(!db)await openDb();return new Promise((ok,no)=>{const t=db.transaction(names,mode),v=fn(t);t.oncomplete=()=>ok(v?.result);t.onerror=t.onabort=()=>no(t.error||new Error('storage'))})};
const read=(s,k)=>tx(s,'readonly',t=>t.objectStore(s).get(k)), readAll=s=>tx(s,'readonly',t=>t.objectStore(s).getAll()), keysOf=s=>tx(s,'readonly',t=>t.objectStore(s).getAllKeys());
// videos and voice notes live in a database of their own, so an older version of the app never touches them.
// clips: id to {blob, type, made}. rec: one second at a time of a recording that is still running
let cdb=null;
const openC=()=>new Promise((ok,no)=>{const r=indexedDB.open('car-audit-clips',1);r.onupgradeneeded=()=>{for(const s of['clips','rec'])r.result.createObjectStore(s)};r.onsuccess=()=>{cdb=r.result;cdb.onclose=()=>{cdb=null};ok()};r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked'))});
const ctx=async(s,mode,fn)=>{if(!cdb)await openC();return new Promise((ok,no)=>{const t=cdb.transaction(s,mode),v=fn(t.objectStore(s));t.oncomplete=()=>ok(v?.result);t.onerror=t.onabort=()=>no(t.error||new Error('storage'))})};
const getClip=id=>ctx('clips','readonly',s=>s.get(id)).then(c=>{if(!c?.blob?.size)throw new Error('no clip');return c.blob});
// kept only once it reads back whole
const putClip=async(id,blob)=>{await ctx('clips','readwrite',s=>{s.put({blob,type:blob.type,made:Date.now()},id)});
  try{const b=await getClip(id);if(b.size!==blob.size)throw new Error('short');await b.slice(-16).arrayBuffer()}catch(e){dropClips([id]);throw e}};
const dropClips=ids=>ctx('clips','readwrite',s=>ids.forEach(i=>s.delete(i))).catch(()=>{});
const setKv=(k,v)=>{kv[k]=v;return tx('kv','readwrite',t=>{t.objectStore('kv').put(v,k)}).catch(fail)};
// one write at a time: a photo that lands, an edit and a copy mark never overwrite each other
let line=Promise.resolve();const lock=fn=>{const p=line.then(fn);line=p.catch(()=>{});return p};
const load=()=>lock(async()=>{const[e,k,v]=await Promise.all([readAll('entries'),keysOf('kv'),readAll('kv')]);all=new Map(e.filter(x=>x&&okId(x.id)&&okDay(x.day)).map(x=>[x.id,x]));k.forEach((x,i)=>kv[x]=v[i]);ready=true});
const say=t=>{$('net').hidden=!t;$('net').textContent=t||''};
const fail=e=>{say(e?.name==='QuotaExceededError'?"This phone is out of space, so that didn't save. Free some space and try again.":"That didn't save on this phone. Close the app, open it again and retry.");throw e};
// v null deletes, a function gets the car as it is now. Resolves once the phone has it. Inside lock() use write, not put.
const write=async(id,v)=>{const list=(Array.isArray(id)?id:[[id,v]]).map(([i,x])=>[i,typeof x==='function'?x(all.get(i)):x]).filter(x=>x[1]!==undefined);
  await tx('entries','readwrite',t=>{const s=t.objectStore('entries');for(const[i,x]of list)x?s.put({...x,id:i},i):s.delete(i)}).catch(fail);
  for(const[i,x]of list)x?all.set(i,{...x,id:i}):all.delete(i);say('');draw()};
const put=(id,v)=>lock(()=>write(id,v));
// adding: photos still loading into this car. lost: photos that didn't make it
const slim=e=>{if(!e.lost)delete e.lostc;for(const k of['adding','lost','full','copied'])if(!e[k])delete e[k];for(const[k]of DOC)if(!docOf(e,k))delete e[k];
  if(!e.gas)delete e.gas;if(!e.did?.length)delete e.did;const t=(e.pics||[]).filter(i=>tagOf(e,i)).map(i=>[i,tagOf(e,i)]);if(t.length)e.tags=Object.fromEntries(t);else delete e.tags;
  const c=(e.pics||[]).filter(i=>clipOf(e,i)).map(i=>[i,clipOf(e,i)]);if(c.length)e.clips=Object.fromEntries(c);else delete e.clips;return e};
const rows=()=>{const k=e=>e.day+(e.time||'');return[...all.values()].sort((a,b)=>k(a)<k(b)?1:k(a)>k(b)?-1:(b.created||0)-(a.created||0))};
let asked=false;const protect=()=>{if(!asked){asked=true;navigator.storage?.persist?.().catch(()=>{})}};

/* pictures */
const urls=new Map();
const picUrl=async(id,size)=>{const k=id+size;if(!urls.has(k)){const p=await read('pics',id);if(!p)throw 0;urls.set(k,URL.createObjectURL(new Blob([p[size]||p.full],{type:size==='thumb'&&p.thumb?'image/jpeg':p.type})))}return urls.get(k)};
const seen=new IntersectionObserver(l=>l.forEach(x=>{if(!x.isIntersecting)return;seen.unobserve(x.target);const i=x.target;picUrl(i.dataset.p,'thumb').then(u=>i.src=u,()=>{i.parentElement.textContent='No photo'})}),{rootMargin:'400px'});
const hydrate=el=>el.querySelectorAll('img[data-p]').forEach(i=>{const u=urls.get(i.dataset.p+'thumb');if(u)i.src=u;else seen.observe(i)});
const scaled=(b,max,q)=>{const s=Math.min(1,max/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(b.width*s));c.height=Math.max(1,Math.round(b.height*s));c.getContext('2d').drawImage(b,0,0,c.width,c.height);return new Promise((r,j)=>c.toBlob(x=>x?x.arrayBuffer().then(r,j):j(),'image/jpeg',q))};
const savePic=async f=>{const b=await createImageBitmap(f,{imageOrientation:'from-image'}),id=newId('p'),full=await scaled(b,1600,.85),thumb=await scaled(b,240,.8);b.close?.();
  await tx('pics','readwrite',t=>{t.objectStore('pics').put({type:'image/jpeg',full,thumb,made:Date.now()},id)});return id};
// a video: its file as it came, plus a still that stands in for it wherever a photo would show
const isVid=f=>/^video\//.test(f.type)||!/^image\//.test(f.type)&&/\.(mov|mp4|m4v|webm)$/i.test(f.name||'');
const still=f=>new Promise(ok=>{const v=document.createElement('video'),u=URL.createObjectURL(f);let fin=false;
  const done=()=>{if(fin)return;fin=true;clearTimeout(t);const c=document.createElement('canvas'),d=Number.isFinite(v.duration)?v.duration:0;c.width=v.videoWidth||1280;c.height=v.videoHeight||720;const x=c.getContext('2d');x.fillStyle='#2b313a';x.fillRect(0,0,c.width,c.height);try{if(v.videoWidth)x.drawImage(v,0,0,c.width,c.height)}catch{}
    v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(u);ok({c,d})};
  const t=setTimeout(done,9000);v.muted=true;v.playsInline=true;v.preload='auto';v.onerror=done;
  v.onloadeddata=()=>{v.onloadeddata=null;v.pause();v.onseeked=()=>setTimeout(done,60);v.currentTime=Math.min(.3,(v.duration||.2)/2)};
  // an iPhone may wait for play before it loads a frame
  v.onloadedmetadata=()=>v.play().catch(()=>{});v.src=u});
const saveVid=async f=>{const e=await navigator.storage?.estimate?.().catch(()=>null);if(e?.quota&&f.size>e.quota-e.usage)throw new DOMException('full','QuotaExceededError');
  const id=newId('p');await putClip(id,f.slice(0,f.size,f.type||'video/mp4'));
  try{const{c,d}=await still(f),full=await scaled(c,1600,.85),thumb=await scaled(c,240,.8);await tx('pics','readwrite',t=>{t.objectStore('pics').put({type:'image/jpeg',full,thumb,made:Date.now()},id)});return{id,clip:{k:'v',d,s:f.size}}}
  catch(x){dropClips([id]);throw x}};
const usedPics=()=>new Set([...[...all.values()].flatMap(e=>e.pics||[]),...draft.pics,...(ed?.pics||[]),...(ed?.from?.pics||[])]);
const dropPics=ids=>{dropClips(ids);return dropStills(ids)}, dropStills=ids=>tx('pics','readwrite',t=>ids.forEach(i=>t.objectStore('pics').delete(i))).catch(()=>{});
// delete pictures nothing points at, once undo has passed
const tidy=ids=>{if(ids?.length)setTimeout(()=>{const u=usedPics(),x=ids.filter(i=>okId(i)&&!u.has(i));if(x.length)dropPics(x)},15000)};
const sweep=async()=>{const u=usedPics(),x=[...new Set([...await keysOf('pics'),...await ctx('clips','readonly',s=>s.getAllKeys()).catch(()=>[])])].filter(i=>!u.has(i)&&parseInt(i.slice(1,9),36)<Date.now()-864e5);if(x.length)dropPics(x)};

/* list */
const picHTML=(id,plain,tag,clip)=>{if(!okId(id))return'';
  if(clip){const v=clip.k==='v',n=v?(tag?TAG[tag]:'Video'):'Voice note',l=clip.d?secs(clip.d):'',i=`${v?`<img alt="" data-p="${id}">`:`<i class="mic">${ic('mic')}</i>`}<b class="len">${ic('play')}${l}</b><small>${n}</small>`,k='pic lb mv'+(v?'':' aud');
    return plain?`<span class="${k}">${i}</span>`:`<button type="button" class="${k}" data-clip="${id}" aria-label="Play ${v?(tag?TAG[tag].toLowerCase()+' ':'')+'video':'voice note'}${l?', '+l:''}">${i}</button>`}
  const c=tag?`<small>${TAG[tag]}</small>`:'',i=`<img alt="" data-p="${id}">${c}`,k='pic'+(tag?' lb':'');return plain?`<span class="${k}">${i}</span>`:`<button type="button" class="${k}" data-pic="${id}" aria-label="Open ${tag?TAG[tag].toLowerCase()+' ':''}photo">${i}</button>`};
const carLink=p=>{const u=kv.links.cars?.[p];return web(u)?u:''};
const goTo=p=>{const u=carLink(p),s=kv.links.search;if(u)return[u,false];if(!web(s))return null;return s.includes('{plate}')?[s.replaceAll('{plate}',encodeURIComponent(p)),false]:[s,true]};
const tagHTML=e=>{const p=clean(e.plate),g=!sel&&p&&goTo(p);const tag=`<span class="tag">${esc(e.plate)}</span>${!sel&&p?`<button type="button" class="pb" data-plate-copy="${esc(e.id)}" aria-label="Copy plate ${esc(e.plate)}" title="Copy plate"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"></rect><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"></path></svg></button>`:''}`;if(!g)return tag;
  return tag+`<a class="pb" target="_blank" rel="noopener noreferrer" href="${esc(g[0])}" aria-label="${esc(e.plate)}, ${g[1]?'open the search page':'open the car'}">${ic('go')}</a>`};
const it=o=>o.lost===1?'it':'them', lostN=o=>o.lostc?o.lost===1?'1 photo or clip':o.lost+' photos or clips':o.lost===1?'1 photo':o.lost+' photos';
const rowHTML=e=>{const t=sel?'label':'div',tone=['bad','warn','info','ok'].find(k=>stOf(e).some(s=>s[3]===k))||'info';return`<${t} class="row ${tone}${sel?' sel':''}">${sel?`<input type="checkbox" data-sel="${esc(e.id)}"${sel.has(e.id)?' checked':''} aria-label="Pick ${esc(e.plate)}">`:''}<div class="id">${tagHTML(e)}<time>${fmtT(e.time)}</time>${last.ids.includes(e.id)&&!sel?`<span class="cpd">${ic('ok')}${last.t}</span>`:''}</div>${sel?'':`<button type="button" class="edit" data-edit="${esc(e.id)}" aria-label="Edit ${esc(e.plate)}">${ic('edit')}</button>`}<div class="chips">${stOf(e).map(s=>`<span class="chip ${s[3]}">${s[1]} ${s[2]}</span>`).join('')}${didOf(e).map(a=>`<span class="chip done">${a[1]} ${a[2]}</span>`).join('')}</div>${gasOf(e)||docs(e).length?`<p class="gas">${[gasOf(e)&&['Gas card',gasOf(e)],...docs(e)].filter(Boolean).map(([a,b])=>`<span>${a} <b>${b}</b></span>`).join('')}</p>`:''}${e.note?`<p class="note">${esc(e.note)}</p>`:''}${e.pics?.length||e.adding?`<div class="pics">${(e.pics||[]).map(p=>{const c=clipOf(e,p),t=picHTML(p,sel,tagOf(e,p),c);return c&&!sel?`<span class="cw">${t}<button type="button" data-share="${esc(p)}" aria-label="Share ${c.k==='v'?'video':'voice note'}">${ic('send')}</button></span>`:t}).join('')}${e.adding?`<span class="pic">Adding ${e.adding}</span>`:''}</div>`:''}${e.lost?`<div class="gone"><p>${lostN(e)} couldn't be added${e.full?', this phone is out of space':''}.</p>${sel?'':`<button type="button" data-again="${esc(e.id)}" data-tag="in">Add interior</button><button type="button" data-again="${esc(e.id)}" data-tag="ex">Add exterior</button><button type="button" data-skip="${esc(e.id)}">Leave ${it(e)} out</button>`}</div>`:''}</${t}>`};
// the copied mark sits only on what was copied last, a plate included. What the picker counts as new or copied before is e.copied
let last={ids:[],t:''};const lastIs=(ids,t)=>{last={ids,t};draw()};
let segNow='', dsegNow='', dayF='', viewY=null;
// typing a plate looks through the whole log: filters left on are set aside, and come back when the search is empty
let aside=null;
const find=()=>{if(clean($('q').value)){aside||={filter,dayF};filter=[];dayF=''}else if(aside){({filter,dayF}=aside);aside=null}};
const hits=list=>{const q=clean($('q').value);return list.filter(e=>(!q||clean(e.plate).includes(q))&&(!filter.length||statusOf(e).some(k=>filter.includes(k)))&&(!dayF||e.day===dayF))};
const draw=()=>{const list=rows(),q=clean($('q').value),td=dayOf(new Date());
  const used=ST.filter(s=>list.some(e=>statusOf(e).includes(s[0])));if(ready)filter=filter.filter(f=>used.some(s=>s[0]===f));
  const seg=used.length?[['all','','All'],...used].map(s=>`<button type="button" data-f="${s[0]}" aria-pressed="${s[0]==='all'?!filter.length:filter.includes(s[0])}">${s[1]} ${s[2]}</button>`).join(''):'';
  if(seg!==segNow)$('seg').innerHTML=segNow=seg;
  const alld=[...new Set(list.map(e=>e.day))];if(ready&&dayF&&!alld.includes(dayF))dayF='';
  const dseg=alld.length?[['','All days'],...alld.map(d=>[d,fmtD(d)])].map(([d,t])=>`<button type="button" data-d="${esc(d)}" aria-pressed="${d===dayF}">${esc(t)}</button>`).join(''):'';
  if(dseg!==dsegNow){$('dseg').innerHTML=dsegNow=dseg;$('dseg').hidden=!dseg}
  const nt=list.filter(e=>e.day===td).length;const nw=new Date(),wk=nw.toLocaleDateString('en-US',{weekday:'long'});if($('wk').textContent!==wk)$('wk').textContent=wk;$('today').textContent=nw.toLocaleDateString('en-US',{month:'short',day:'numeric'});
  const cn=$('cn'),was=cn.textContent;$('count').hidden=!nt;cn.textContent=nt;$('cw').textContent=nt===1?'car':'cars';$('count').ariaLabel=nt+(nt===1?' car':' cars')+' today, go to the list';if(was&&was!==String(nt))spring(cn,[{scale:1.5},{scale:1}]);
  const hit=hits(list),days=[...new Set(hit.map(e=>e.day))],show=q?days:days.slice(0,shownDays);
  $('older').hidden=days.length<=show.length;seen.disconnect();
  $('list').innerHTML=show.length?show.map(d=>{const r=hit.filter(e=>e.day===d);
    return`<section><div class="day"><h2>${esc(fmtD(d))}</h2><p>${r.length===1?'1 car':r.length+' cars'}</p>${sel?'':`<button type="button" data-copy="${esc(d)}">Pick and copy</button>`}</div>${r.map(rowHTML).join('')}</section>`}).join('')
    :`<p class="empty">${!ready?'Opening your log':q?'No car with '+esc(q)+' in the plate'+(filter.length||dayF?' for these filters.':', on any day.'):list.length?'No cars match these filters.':'No cars yet. Type a plate above, pick a status, then tap Save.'}</p>`;
  hydrate($('list'));hydrate($('pics'));
  $('where').textContent='This app keeps your log on this phone. Last backup exported: '+(kv.backup?fmtD(dayOf(new Date(kv.backup))).toLowerCase().replace(/^\w{3},.*/,()=>longD(dayOf(new Date(kv.backup)))):'never')+'.';
  // a week of cars that no backup holds
  const news=list.filter(e=>(e.updated||0)>kv.backup),since=news.length?Math.max(kv.backup||0,kv.backup?0:Math.min(...news.map(e=>e.created||e.updated))):0,late=since&&Date.now()-since>6048e5;
  $('nudge').hidden=!ready||sel||!late||store.get('audit-later',0)>Date.now();if(late)$('nudget').textContent=kv.backup?`You last exported a backup ${Math.floor((Date.now()-kv.backup)/864e5)} days ago.`:'You have no backup yet.';
  bar(list);hint(list);if(viewY!=null&&ready){scrollTo(0,viewY);viewY=null}};
const hint=(list=rows())=>{if(draft.lost&&draft.ask){$('hint').textContent=`${draft.lost===1?draft.lostc?'A photo or clip is':'A photo is':draft.lostc?'Some photos or clips are':'Some photos are'} missing. Save without ${it(draft)}, or add ${it(draft)} again?`;return}const p=clean(draft.plate),e=p&&list.find(x=>clean(x.plate)===p);
  $('hint').textContent=e?`Already logged, ${fmtD(e.day)}${e.time?' at '+fmtT(e.time):''}: ${stOf(e).map(s=>s[2].toLowerCase()).join(', ')}`:'Pick one or more, then Save.'};

/* statuses */
$('sts').innerHTML=$('ests').innerHTML=ST.map(s=>`<button type="button" class="st ${s[3]}" data-s="${s[0]}" aria-pressed="false"><b aria-hidden="true">${s[1]}</b>${s[2]}</button>`).join('');
$('sts').insertAdjacentHTML('beforeend','<button type="button" id="mechb" aria-haspopup="dialog"><b aria-hidden="true">🧑‍🔧</b>Ask a mechanic</button>');
$('acs').innerHTML=$('eacs').innerHTML=AC.map(a=>`<button type="button" class="st info" data-s="${a[0]}" aria-pressed="false"><b aria-hidden="true">${a[1]}</b>${a[2]}</button>`).join('');
$('docs').innerHTML=$('edocs').innerHTML=DOC.map(([k,n])=>`<div class="doc" data-k="${k}"><button type="button" class="dd" aria-haspopup="dialog"><span>${n}</span><b></b></button><label class="nv"><input type="checkbox" aria-label="${n}: none in vehicle"><span>None in VEH</span></label></div>`).join('');
const docDraw=(el,o)=>el.querySelectorAll('.doc').forEach(c=>{const v=docOf(o,c.dataset.k),none=v==='none',d=none?'':v,t=c.querySelector('b');c.dataset.s=d?'day':v;t.textContent=d?monY(d):'Tap to add';t.hidden=c.querySelector('.dd').disabled=none;c.querySelector('input').checked=none});
// None hides the date and drops it from the car. Unticked before saving, the date is back (was)
const docSet=(el,get,re)=>{el.onchange=e=>{const o=get(),k=e.target.closest('.doc').dataset.k,v=docOf(o,k);o.was={...o.was};if(e.target.checked){o.was[k]=v==='none'?'':v;o[k]='none'}else o[k]=o.was[k]||'';re()};
  el.onclick=e=>{const b=e.target.closest('.dd');if(b){const o=get(),k=b.parentElement.dataset.k;dpOpen(DOC.find(x=>x[0]===k)[1],docOf(o,k),d=>{if(get()!==o)return;o[k]=d;re();spring(b.parentElement,[{scale:.96},{scale:1}],420)},b.parentElement)}}};

/* month and year wheels. Nothing is kept until Confirm.
   Each wheel is an empty native scroller, so the phone's own scrolling and momentum do the work, with a drum drawn from its position:
   rows sit on a cylinder of radius DR, DA apart. Inside the clear pill the same rows are drawn larger */
const DH=32, DR=87, DA=21.2*Math.PI/180, DW=330, MON=[...Array(12)].map((_,i)=>new Date(2000,i,1).toLocaleDateString('en-US',{month:'long'}));let dpSet=null, dpY0=new Date().getFullYear()-10, dU=1;
// x: the column's middle, w: from there to the edge its text lines up with, all on a card DW wide
const wheel={m:{el:$('dpm'),n:12,rows:492,loop:1,t:i=>MON[i],x:112,w:-52},y:{el:$('dpy'),n:21,rows:21,t:i=>dpY0+i,x:246,w:0}}, wheels=Object.values(wheel);
const wAt=w=>Math.max(0,Math.min(w.rows-1,Math.round(w.el.scrollTop/DH))), wVal=w=>wAt(w)%w.n;
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const wGo=(w,i,smooth)=>{w.el.scrollTo({top:Math.max(0,Math.min(w.rows-1,i))*DH,behavior:smooth&&!calm.matches?'smooth':'instant'});wDraw(w)};
// the row that shows value v and lies nearest the middle of the loop
const wMid=(w,v)=>w.loop?Math.floor(w.rows/w.n/2)*w.n+v:v;
const wRow=(w,x,i,p,size)=>{const f=(i-p)*DA,on=i>=0&&i<w.rows&&Math.abs(f)<1.53;if(!on){if(x.i!==null){x.i=null;x.el.style.opacity=0}return}
  if(x.i!==i){x.i=i;x.el.textContent=w.t(i%w.n)}
  const c=Math.cos(f),s=800/(800+DR*(1-c)),X=DW/2+(w.x+w.w*size-DW/2)*s;
  x.el.style.transform=`translate3d(${(X*dU).toFixed(2)}px,${(DR*Math.sin(f)*dU).toFixed(2)}px,0) scale(${s.toFixed(4)},${(s*(size===1?1:c)).toFixed(4)})`;x.el.style.opacity=size===1?1:(.16+.42*Math.min(1,(c/.76)**1.8)).toFixed(3)};
const wDraw=w=>{const p=w.el.scrollTop/DH,b=Math.floor(p),put=(l,i,size)=>wRow(w,l[((i%l.length)+l.length)%l.length],i,p,size);
  for(let k=-4;k<=1;k++)put(w.up,b+k,.855);for(let k=0;k<=5;k++)put(w.dn,b+k,.855);for(let k=-1;k<=1;k++)put(w.mid,b+(p-b>.5?1:0)+k,1)};
const wAria=()=>{for(const w of wheels){const v=wVal(w),y=w===wheel.y,e=w.el;e.setAttribute('aria-valuenow',y?dpY0+v:v+1);e.setAttribute('aria-valuemin',y?dpY0:1);e.setAttribute('aria-valuemax',y?dpY0+w.n-1:12);e.setAttribute('aria-valuetext',w.t(v))}};
const wRows=w=>{if(w.el.childElementCount!==w.rows)w.el.innerHTML='<b></b>'.repeat(w.rows)};
const dpDay=()=>dpY0+wVal(wheel.y)+'-'+two(wVal(wheel.m)+1)+'-01';
// at rest: line up with a row, and go back to the middle of the loop (the drum looks the same there)
const wRest=w=>{if(w.hold||!$('dp').open)return;const i=wAt(w);if(Math.abs(w.el.scrollTop-i*DH)>1){wGo(w,i,true);return}
  if(w.loop&&(i<w.rows*.3||i>w.rows*.7))wGo(w,wMid(w,i%w.n));wAria()};
for(const w of wheels){const box=w.el.previousElementSibling,pool=(k,n)=>[...Array(n)].map(()=>{const el=document.createElement('span');box.children[k].append(el);return{el,i:null}});w.up=pool(0,6);w.mid=pool(1,3);w.dn=pool(2,6);let t=0,f=0;
  // made ahead, so the pop-up opens without a hitch
  wRows(w);const later=()=>{clearTimeout(t);t=setTimeout(wRest,120,w)};
  w.el.onscroll=()=>{f||=requestAnimationFrame(()=>{f=0;wDraw(w)});later()};
  w.el.addEventListener('touchstart',()=>{w.hold=1},{passive:true});for(const k of['touchend','touchcancel'])w.el.addEventListener(k,e=>{w.hold=e.touches.length;later()},{passive:true});
  // a tap on a row rolls it to the middle
  w.el.onclick=e=>{const r=w.el.getBoundingClientRect(),y=(e.clientY-r.top-r.height/2)/(DR*dU),k=Math.round(Math.asin(Math.max(-1,Math.min(1,y)))/DA);if(k)wGo(w,wAt(w)+k,true)};
  w.el.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();dpEnd(dpDay());return}const v=wVal(w),s={ArrowUp:-1,ArrowDown:1,PageUp:-5,PageDown:5,Home:-v,End:w.n-1-v}[e.key];if(s==null)return;e.preventDefault();wGo(w,wAt(w)+s);wRest(w)}}
// grows out of the card that was tapped. Over the dark form the glass is dark, over the edit window it follows the phone
const dpOpen=(name,day,set,from)=>{const now=new Date(),[y,m]=(day||dayOf(now)).split('-').map(Number),Y=now.getFullYear(),d=$('dp');dpSet=set;dpY0=Math.min(Y-10,y);wheel.y.n=wheel.y.rows=Math.max(Y+10,y)-dpY0+1;
  for(const w of wheels){w.hold=0;wRows(w);for(const x of[...w.up,...w.mid,...w.dn])x.i=-1}
  $('dph').textContent=name;$('dpc').hidden=!day;d.dataset.on=from?.closest('dialog')?'':'dark';document.activeElement?.blur();
  d.showModal();dU=$('dpw').clientWidth/DW;const a=from?.getBoundingClientRect(),z=d.offsetTop;if(a){d.style.setProperty('--ox',(a.left+a.width/2-(innerWidth-d.offsetWidth)/2).toFixed(0)+'px');d.style.setProperty('--oy',(a.top+a.height/2-(innerHeight-d.offsetHeight)/2).toFixed(0)+'px')}
  wGo(wheel.m,wMid(wheel.m,m-1));wGo(wheel.y,y-dpY0);wAria();d.focus({preventScroll:true})};
const dpEnd=v=>{const f=dpSet;dpSet=null;$('dp').close();if(v!=null)f?.(v)};
$('dpf').onsubmit=e=>{e.preventDefault();dpEnd(dpDay())};$('dpx').onclick=()=>dpEnd();$('dpc').onclick=()=>dpEnd('');$('dp').onclose=()=>{dpSet=null};$('dp').onclick=e=>{if(e.target===$('dp'))dpEnd()};
const stDraw=(el,k)=>el.querySelectorAll('.st').forEach(b=>b.setAttribute('aria-pressed',k.includes(b.dataset.s)));

/* add form */
// a photo still loading is stored as a count, so if the phone drops the page it comes back as one that didn't make it
const keepOk=(id,ok)=>{$(id).hidden=ok};
let rec=null, recAsk=null;
const isBlank=o=>!o.plate.trim()&&!o.note.trim()&&!o.gas&&!docOf(o,'insp')&&!docOf(o,'reg')&&rec?.o!==o&&!o.did.length&&!o.status.length&&!o.pics.length&&!o.timeOpen&&!o.up&&!o.lost;
const saveDraft=()=>keepOk('keep',store.set('audit-draft',{...draft,ask:0,eid:0})||isBlank(draft));
const back=o=>({...o,lost:(o.lost||0)+(o.up||0),up:0,ask:0,eid:0});
const lostMsg=o=>`${lostN(o)} couldn't be added${o.full?', this phone is out of space':''}. Add ${it(o)} again, or save without ${it(o)}.`;
const thumbs=(el,o)=>{const up=(o.up||0)+(o.from?.adding||0);el.innerHTML=o.pics.map((id,i)=>`<div class="thumb">${picHTML(id,false,tagOf(o,id),clipOf(o,id))}<svg class="pc" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-clip"/></svg><button type="button" data-rm="${i}" aria-label="Remove ${{v:'video',a:'voice note'}[clipOf(o,id)?.k]||'photo'}">${ic('x')}</button></div>`).join('')+(up?`<span class="pic">Adding ${up}</span>`:'')+(o.lost?`<p role="alert">${lostMsg(o)}</p>`:'');el.hidden=!o.pics.length&&!up&&!o.lost;hydrate(el);
  // a new print drops onto the paper
  const n=o.pics.length;if(el.of===o.at&&n>(el.n??n))spring(el.querySelectorAll('.thumb')[n-1],[{scale:.6,opacity:0},{scale:1,opacity:1}]);el.n=n;el.of=o.at};
const saveL=(b,o,t)=>{b.textContent=o.lost&&o.ask?'Save without '+it(o):t};
const wait=()=>{$('save').classList.toggle('wait',!clean(draft.plate)||!draft.status.length);saveL($('save'),draft,'Save')};
// long plates shrink to fit the metal, long notes stretch the paper
const fit=()=>{const e=$('plate');e.style.fontSize='';let s=parseFloat(getComputedStyle(e).fontSize);while(s>16&&e.scrollWidth>e.clientWidth)e.style.fontSize=--s+'px'};
// blue rings are for people on a keyboard: a phone would draw one around whatever a pop-up puts first
addEventListener('keydown',e=>{if(/^(Tab|Arrow|Enter| |Home|End|Page)/.test(e.key)&&!e.target.matches?.('input,textarea'))document.documentElement.dataset.kb='';else if(e.key==='Tab')document.documentElement.dataset.kb=''},true);addEventListener('pointerdown',()=>{delete document.documentElement.dataset.kb},true);addEventListener('touchstart',()=>{},{passive:true});
// the message at the bottom moves up while the Save bar is there
new IntersectionObserver(l=>document.documentElement.classList.toggle('bar',l.at(-1).isIntersecting)).observe($('acts'));$('count').onclick=()=>$('list').scrollIntoView({behavior:calm.matches?'instant':'smooth',block:'start'});
document.fonts?.ready.then(fit);addEventListener('resize',()=>fit());
const grow=e=>{e.style.height='auto';e.style.height=Math.min(240,Math.max(e.value||e===document.activeElement?74:46,e.scrollHeight))+'px'};
// the time button shows what Save will store: the time right now, ticking, until another one is picked
const clock=()=>{const n=new Date(),c=draft.timeOpen&&okDay(draft.day),d=c?longD(draft.day):'Now',t=fmtT(c?draft.time:timeOf(n));
  if($('dayl').textContent!==d)$('dayl').textContent=d;if($('timel').textContent!==t)$('timel').textContent=t};
setInterval(clock,1000);
const form=()=>{if($('plate').value!==draft.plate)$('plate').value=draft.plate;if($('note').value!==draft.note)$('note').value=draft.note;if($('gas').value!==draft.gas)$('gas').value=draft.gas;fit();grow($('note'));
  stDraw($('sts'),draft.status);stDraw($('acs'),draft.did);docDraw($('docs'),draft);$('timeb').setAttribute('aria-expanded',draft.timeOpen);$('when').hidden=!draft.timeOpen;$('day').value=draft.day;$('time').value=draft.time;
  clock();thumbs($('pics'),draft);wait();saveDraft()};
let undoId='';
const toast=(m,fn,id)=>{clearTimeout(toastT);undoFn=fn;undoId=id||'';$('tmsg').textContent=m;$('undo').hidden=!fn;$('toast').hidden=false;toastT=setTimeout(()=>$('toast').hidden=true,fn?6500:Math.max(1800,m.length*60))};
$('tmsg').onclick=()=>{$('toast').hidden=true};
let saving=false;const head=document.querySelector('.head');
// failed photos: the first tap asks, the next one saves without them
const mayGo=o=>{if(!o.lost||o.ask&&Date.now()-o.ask>600)return true;o.ask=o.ask||Date.now();return false};
// Save closes the car at once, with its own plate, notes and photos. One still loading lands in that car (see deliver), and the form is free for the next one
const quickRow=document.createElement('div'),quick=document.createElement('button');quickRow.className='acts';quickRow.hidden=true;quick.type='button';quickRow.append(quick);$('save').parentElement.after(quickRow);let quickId=null;const add=async()=>{const d=draft,no=t=>{$('hint').textContent=t};if(saving)return;
  if(!clean(d.plate)){no('Type the plate first.');$('plate').focus();return}
  if(!d.status.length)return no('Pick at least one status first.');
  document.activeElement?.blur();if(!mayGo(d)){form();hint();return}
  recEnd(d);const n=new Date(),id=newId('e'),p=clean(d.plate),custom=d.timeOpen&&okDay(d.day);saving=head.inert=true;protect();
  try{await lock(async()=>{await write(id,slim({plate:p,status:ST.map(s=>s[0]).filter(k=>d.status.includes(k)),note:d.note.trim(),gas:gasOf(d),insp:docOf(d,'insp'),reg:docOf(d,'reg'),did:didOf(d).map(a=>a[0]),tags:d.tags,clips:d.clips,day:custom?d.day:dayOf(n),time:custom?d.time:timeOf(n),pics:d.pics,adding:d.up,created:+n,updated:+n}));d.eid=id;d.lost=d.ask=0});recMove(d,id)}
  catch{scrollTo(0,0);return}finally{saving=head.inert=false}
  draft=blank();draft.at=id;$('pics').n=0;form();$('q').value='';filter=[];dayF='';aside=null;draw();
  spring($('list').querySelector(`[data-edit="${id}"]`)?.closest('.row'),[{scale:.92,translate:'0 -18px',opacity:0},{scale:1,translate:'0 0',opacity:1}],650);
  quickId=id;quick.textContent='Copy audit ('+p+')';quickRow.hidden=false;toast(p+' saved',async()=>{
    // the next car is already started: keep both, and open the saved one to change or delete
    if(!isBlank(draft)){if(editId(id))$('ednote').textContent=`You already started the next car, so ${p} stays saved. Change it or delete it here.`;return}
    draft=d;form();
    try{await lock(async()=>{const c=all.get(id);await write(id,null);d.eid=0;if(c){d.pics=c.pics||[];d.tags={...d.tags,...c.tags};d.clips={...d.clips,...c.clips};d.lostc=c.lostc;d.lost=(c.lost||0)+Math.max(0,(c.adding||0)-(d.up||0));d.full=c.full}})}catch{draft=blank()}
    form();hint();tidy(d.pics)},id)};

/* fill in by talking: the keyboard's own mic writes the words, hear() in talk.js reads them, and the form shows what it made of them.
   Nothing is saved from here. What the form already holds stays, unless the button for that part is pressed */
const NM={plate:'Plate',gas:'Gas card',insp:'Inspection',reg:'Registration'}, one=k=>ST.find(s=>s[0]===k), sayV=(k,v)=>k==='insp'||k==='reg'?v==='none'?'none in vehicle':monY(v):v;
let swap=new Set(), heard=null;
const plan=()=>{const h=heard=hear($('tkt').value,new Date()),c={set:{},clash:[],status:[],did:h.did.filter(k=>!draft.did.includes(k)),note:h.note,h};
  for(const k of Object.keys(NM)){const v=h[k],o=k==='plate'?clean(draft.plate):k==='gas'?gasOf(draft):docOf(draft,k);if(!v||v===o||o&&v.slice(0,7)===o.slice(0,7)&&k!=='plate'&&k!=='gas')continue;if(o)c.clash.push({k,o:sayV(k,o),v:sayV(k,v),n:NM[k]});if(!o||swap.has(k))c.set[k]=v}
  for(const k of h.status){if(draft.status.includes(k))continue;const o=draft.status.find(x=>one(k)[4].includes(x)||one(x)[4].includes(k));if(o)c.clash.push({k,o:one(o)[2],v:one(k)[2],n:'Status'});if(!o||swap.has(k))c.status.push(k)}
  return c};
const talkDraw=()=>{const c=plan(),h=c.h,chip=(n,v,t='')=>`<span class="tk ${t}">${n?`<small>${n}</small> `:''}${esc(v)}</span>`;store.set('audit-talk',$('tkt').value);talkFit();
  $('tkr').innerHTML=Object.keys(NM).filter(k=>h[k]&&!c.clash.some(x=>x.k===k)).map(k=>chip(NM[k],sayV(k,h[k]))).join('')+h.status.filter(k=>!c.clash.some(x=>x.k===k)).map(k=>chip('',one(k)[1]+' '+one(k)[2],one(k)[3])).join('')+AC.filter(a=>h.did.includes(a[0])).map(a=>chip('',a[1]+' '+a[2])).join('')+(h.note?chip('Note',h.note,'nt'):'')
    +c.clash.map(x=>`<div class="tc"><span>${x.n} on the form: <b>${esc(x.o)}</b></span><button type="button" data-swap="${x.k}" aria-pressed="${swap.has(x.k)}">${swap.has(x.k)?'Changing to':'Change to'} ${esc(x.v)}</button></div>`).join('');
  $('tka').textContent=[...h.ask,h.rest&&'I heard a second car. It stays here for the next audit.'].filter(Boolean).join(' ');
  $('tkp').hidden=!!$('tkt').value.trim();$('tko').disabled=!$('tkr').childElementCount;$('talkb').classList.toggle('has',!!$('tkt').value.trim())};
const talkFit=()=>{sheetFit($('talk'),$('tkt'));sheetFit($('mech'),$('mqt'))}, sheetFit=(d,t)=>{const v=globalThis.visualViewport;if(!d.open)return;t.style.height='auto';t.style.height=Math.min(154,Math.max(86,t.scrollHeight))+'px';d.style.top=v?v.offsetTop+'px':'';d.style.maxHeight=v?v.height-16+'px':''};
visualViewport?.addEventListener('resize',talkFit);visualViewport?.addEventListener('scroll',talkFit);
$('talkb').onclick=()=>{if(saving)return;swap=new Set();$('tkt').value=store.get('audit-talk','')||'';talkDraw();const b=$('talkb').getBoundingClientRect(),d=$('talk');d.showModal();d.style.setProperty('--ox',(b.left+b.width/2-(innerWidth-d.offsetWidth)/2).toFixed(0)+'px');talkFit();$('tkt').focus()};
$('tkt').oninput=()=>{swap=new Set();talkDraw()};$('tkr').onclick=e=>{const b=e.target.closest('[data-swap]');if(b){const k=b.dataset.swap;swap.has(k)?swap.delete(k):swap.add(k);talkDraw()}};
$('tkx').onclick=()=>$('talk').close();$('talk').onclick=e=>{if(e.target===$('talk'))$('talk').close()};
$('tkf').onsubmit=e=>{e.preventDefault();const c=plan(),d=draft,was={plate:d.plate,gas:d.gas,insp:d.insp,reg:d.reg,status:d.status,did:d.did,note:d.note},text=$('tkt').value;
  // what was said but didn't replace the form's own answer is kept in the note
  const left=c.clash.filter(x=>!swap.has(x.k)).map(x=>`Heard ${x.n.toLowerCase()}: ${x.v}`);Object.assign(d,c.set);for(const k of c.status)d.status=flip(d.status,k);d.did=[...d.did,...c.did];d.note=[d.note.trimEnd(),[c.note,...left].filter(Boolean).join('. ')].filter(Boolean).join('\n');
  // the keyboard may still be typing the last words: put it away before the box is emptied
  $('tkt').blur();$('talk').close();const set=t=>{$('tkt').value=t;store.set('audit-talk',t);$('talkb').classList.toggle('has',!!t)};set(c.h.rest);const late=setTimeout(()=>{if(!$('talk').open)set(c.h.rest)},600);
  form();hint();scrollTo({top:0,behavior:calm.matches?'instant':'smooth'});
  const pop=(el,i)=>setTimeout(spring,60+i*45,el,[{scale:.9},{scale:1}],520);[c.set.plate&&document.querySelector('.head .plt'),c.set.gas&&document.querySelector('.head .card'),...['insp','reg'].map(k=>c.set[k]&&$('docs').querySelector(`[data-k=${k}]`)),...c.status.map(k=>$('sts').querySelector(`[data-s=${k}]`)),...c.did.map(k=>$('acs').querySelector(`[data-s=${k}]`)),(c.note||left.length)&&document.querySelector('.head .board')].filter(Boolean).forEach(pop);
  toast(c.h.ask.length?c.h.ask.join(' '):'Filled in. Check it, then Save',()=>{clearTimeout(late);if(draft!==d)return;Object.assign(d,was);set(text);form();hint()})};

/* AI mechanic. The one thing here that uses the internet: it sends the words in its own box, and nothing from the log, to OpenRouter.
   The key is typed in by whoever uses the phone. It lives in this browser's storage only: never in a backup, a report or this code */
const AI={url:'https://openrouter.ai/api/v1/chat/completions',model:'anthropic/claude-haiku-5.5',wait:75000};
const ROLE=`You are a careful, experienced car mechanic. The person looks after cars, is standing next to one, and reads your answer on a phone.
They can jump a battery, change a battery or a tire, add air, top up fluids, check fuses and refit a loose bumper. Bigger work needs a shop.
From a description you can only name likely causes. Never sound certain. If you can't tell, say so and say what to check or ask.
Any sign of danger means the car must not be driven: weak, grinding or failing brakes, trouble with steering, fuel smell, smoke or burning smell, overheating, a flashing engine light, a wheel or tire that may fail, exposed high-voltage parts on a hybrid or electric car. Then the verdict is TOW and the first step is about keeping people safe. With fire, smoke or a strong fuel smell, that step is to get away from the car and call 911.
Never tell them to open a hot radiator, get under a car held only by a jack, or touch orange high-voltage cables.
Answer in the language they write in, but keep the four labels in English. Plain everyday words, short sentences, no markdown. If it isn't about a vehicle, say so in the SAY line with verdict UNSURE.
Use exactly this layout:
VERDICT: HANDLE, SHOP, TOW or UNSURE
SAY: one sentence of at most 20 words with the main point
MAYBE:
- up to 3 likely causes, the likeliest first, at most 12 words each
NOW:
- up to 4 steps to take now, in order, at most 15 words each`;
const VERD={HANDLE:['ok','👍','You can likely handle this'],SHOP:['warn','🔧','Needs the shop'],TOW:['bad','🛑',"Don't drive it. Get it towed"],UNSURE:['info','🤔',"Can't tell from this"]};
// signs of danger in what was typed, read here on the phone: this line shows even with no signal, and whatever the AI says
const RISK=[[/\b(?:smok(?:e|ing)|flames?|fire|burning smell|smells? (?:like )?(?:it'?s )?burn\w*)\b/,"Smoke or fire: get away from the car. Call 911 if it's burning."],[/\b(?:smell\w*|leak\w*|drip\w*|puddle)\b[^.!?]{0,25}\b(?:gas|gasoline|fuel)\b|\b(?:gas|gasoline|fuel)\b(?! (?:card|run|cap|gauge))[^.!?]{0,20}\b(?:smell\w*|leak\w*|drip\w*|puddle)\b/,'Fuel smell or leak: engine off, no flames, and step away from the car.'],
  [/\bbrak(?:e|es|ing)\b(?! ?lights?\b)/,"Brake trouble: don't drive it."],[/\bsteer\w*\b(?! wheel (?:cover|controls?|buttons?))/,"Steering trouble: don't drive it."],[/\b(?:over ?heat\w*|boiling|steam(?:ing)?|temp(?:erature)?(?: gauge| light| needle)?(?: is| was|'s)? (?:in the red|high|hot|maxed|way up))\b/,"Overheating: stop, engine off, and don't open the radiator."],[/\b(?:flash|blink)\w*\b[^.!?]{0,25}\b(?:engine|cel)\b|\b(?:engine|cel)\b[^.!?]{0,25}\b(?:flash|blink)\w*/,"Flashing engine light: don't drive it."],
  [/\b(?:wheel|lug nuts?)\b[^.!?]{0,20}\b(?:loose|wobbl\w*|falling off|came off)\b|\b(?:bulge|bulging|cords? showing|blow ?out)\b/,"A wheel or tire may fail: don't drive it."]];
const danger=t=>{const s=' '+t.toLowerCase().replace(/[’]/g,"'");return RISK.filter(([re])=>{for(const m of s.matchAll(new RegExp(re.source,'g')))if(!/(?:\bno|\bnot|n't|\bwithout|\bnever)(?: (?:any|a|the|more|see|smell|have|really|been|sign of|signs of))* $/.test(s.slice(0,m.index))&&!/^[^.!?,]{0,12}\b(?:is|are|work|works|feel|feels|seem|seems)\b (?:fine|good|ok|okay|normal|perfect|great)\b/.test(s.slice(m.index+m[0].length)))return true;return false}).map(x=>x[1])};
const readAns=t=>{const r={v:'',say:'',maybe:[],now:[],raw:t.trim()};let at='';for(let l of t.replace(/[*#`]/g,'').split('\n')){l=l.trim();const m=/^(VERDICT|SAY|MAYBE|NOW)\s*:\s*(.*)$/i.exec(l);let x=l;if(m){at=m[1].toUpperCase();x=m[2]}if(!x)continue;x=x.replace(/^(?:[-•]|\d+[.)])\s*/,'');
    if(at==='VERDICT')r.v=Object.keys(VERD).find(k=>x.toUpperCase().includes(k))||r.v;else if(at==='SAY')r.say+=(r.say?' ':'')+x;else if(at==='MAYBE')r.maybe.push(x);else if(at==='NOW')r.now.push(x)}
  return r.v&&(r.say||r.maybe.length||r.now.length)?r:{...r,v:'',say:'',maybe:[],now:[]}};
let ask=null, ans=store.get('audit-mech',null);const keyOf=()=>{const k=store.get('audit-ai-key','');return typeof k==='string'?k:''};
const okKey=k=>/^sk-or-[\w-]{16,}$/.test(k);
// the answer in words, for the note and for reading it out
const lineOf=(a,all)=>a.v?[VERD[a.v][2],a.say?.replace(/[.\s]+$/,''),a.maybe.length&&'Might be: '+a.maybe.map(x=>x.replace(/[.\s]+$/,'')).join('; '),all&&a.now.length&&'Do now: '+a.now.map(x=>x.replace(/[.\s]+$/,'')).join('; ')].filter(Boolean).join('. ')+'.':a.raw;
const mechSay=(t,bad)=>{$('mqs').textContent=t;$('mqs').classList.toggle('bad',!!bad);talkFit()};
const mechDraw=()=>{const k=keyOf(),a=ans&&ans.q===$('mqt').value.trim()&&!ask?ans.a:null,risk=danger($('mqt').value),li=l=>l.map(x=>`<li>${esc(x)}</li>`).join('');
  $('mqkb').textContent=k?'Key saved':'Add key';$('mqo').textContent=ask?'Stop':a?'Ask again':'Ask';
  const v=a?.v&&VERD[risk.length&&a.v!=='TOW'?'TOW':a.v];
  $('mqa').innerHTML=(risk.length?`<div class="risk" role="alert">${risk.map(x=>`<p>🛑 ${esc(x)}</p>`).join('')}</div>`:'')+(!a?'':`<div class="ans">${v&&!(risk.length&&a.v!=='TOW')?`<p class="verd ${v[0]}"><span aria-hidden="true">${v[1]}</span> ${risk.length?'Get it towed':v[2]}</p>`:''}${a.v?`${a.say?`<p>${esc(a.say)}</p>`:''}${a.maybe.length?`<h3>It might be</h3><ul>${li(a.maybe)}</ul>`:''}${a.now.length?`<h3>Do this now</h3><ol>${li(a.now)}</ol>`:''}`:`<p class="raw">${esc(a.raw)}</p>`}<p class="sm">An AI's best guess from your words. It can be wrong.</p><div class="mqb"><button type="button" id="mqn">Put it in the note</button>${globalThis.speechSynthesis?'<button type="button" id="mqr">Read it out</button>':''}</div></div>`);
  $('mqp').hidden=!!a;talkFit()};
const keyShow=(on,t)=>{$('mqkp').hidden=!on;$('mqkb').setAttribute('aria-expanded',on);$('mqkd').hidden=!keyOf();$('mqks').textContent=t||(keyOf()?'A key is saved on this phone. Paste another one to swap it.':'The mechanic needs your own OpenRouter key. Paste it once. It stays on this phone, never in a backup.');talkFit()};
const hush=()=>{try{speechSynthesis.cancel()}catch{}};
$('mechb').onclick=()=>{if(saving)return;$('mqt').value=store.get('audit-ask','')||'';$('mqk').value='';if(!ask)mechSay('');const b=$('mechb').getBoundingClientRect(),d=$('mech');d.showModal();d.style.setProperty('--ox',(b.left+b.width/2-(innerWidth-d.offsetWidth)/2).toFixed(0)+'px');d.style.setProperty('--oy',(b.top+b.height/2-d.getBoundingClientRect().top).toFixed(0)+'px');keyShow(!keyOf());mechDraw();if(!ans||ans.q!==$('mqt').value.trim())$(keyOf()?'mqt':'mqk').focus()};
$('mqt').oninput=()=>{store.set('audit-ask',$('mqt').value);hush();if(!ask)mechSay('');mechDraw()};
$('mqkb').onclick=()=>{keyShow($('mqkp').hidden);if(!$('mqkp').hidden)$('mqk').focus()};
const keepKey=()=>{const k=$('mqk').value.trim();if(!okKey(k)){keyShow(true,"That isn't an OpenRouter key. They start with sk-or- and are long.");return false}
  if(!store.set('audit-ai-key',k)){keyShow(true,"This phone couldn't keep the key. Free some space and try again.");return false}$('mqk').value='';$('mqk').blur();keyShow(false);mechSay('');mechDraw();return true};
$('mqko').onclick=keepKey;$('mqk').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();keepKey()}};
$('mqkd').onclick=()=>{try{localStorage.removeItem('audit-ai-key')}catch{}$('mqk').value='';keyShow(true,'Key removed from this phone.');mechDraw()};
$('mqx').onclick=()=>$('mech').close();$('mech').onclick=e=>{if(e.target===$('mech'))$('mech').close()};$('mech').onclose=()=>{hush();$('mqk').value=''};
const KEPT=' What you wrote is still here.', WRONG={401:"OpenRouter didn't accept that key. Paste it again, or make a new one on their site.",402:'That key has no credit left. Add credit on OpenRouter, then ask again.',403:'OpenRouter turned this one down. Check that the key is allowed to be used, or word it another way.',404:"The AI model wasn't found. The app may need an update.",408:'The answer took too long. Try again.',429:'Too many questions right now. Wait a minute, then ask again.'};
$('mqf').onsubmit=async e=>{e.preventDefault();if(ask){ask.stop=true;ask.abort();return}
  if(!$('mqkp').hidden&&$('mqk').value.trim()&&!keepKey())return;const key=keyOf(),q=$('mqt').value.trim();if(!key){keyShow(true);$('mqk').focus();return}if(!q){mechSay('Say what the car is doing first.');$('mqt').focus();return}
  if(navigator.onLine===false){mechSay('No signal, so nothing was sent.'+KEPT,true);return}
  $('mqt').blur();const c=ask=new AbortController(),slow=setTimeout(()=>ask===c&&mechSay('Still thinking. A weak signal can slow this down.'),12000),end=setTimeout(()=>c.abort(),AI.wait);mechSay('Looking at it');mechDraw();let msg='';
  try{const r=await fetch(AI.url,{method:'POST',headers:{'Authorization':'Bearer '+key,'Content-Type':'application/json'},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:c.signal,body:JSON.stringify({model:AI.model,max_tokens:4000,reasoning:{effort:'medium',exclude:true},messages:[{role:'system',content:ROLE},{role:'user',content:q}]})});
    const j=await r.json().catch(()=>null),code=!r.ok?r.status:+(j?.error?.code??j?.choices?.[0]?.error?.code)||(j?.error||j?.choices?.[0]?.finish_reason==='error'?500:0);
    if(code){msg=WRONG[code]||'The AI service has a problem right now. Try again in a bit.';if(code===401)keyShow(true)}
    else{const m=j?.choices?.[0]?.message?.content,t=(Array.isArray(m)?m.map(x=>x?.text||'').join(''):String(m||'')).trim();if(!t)msg='No answer came back. Try again.';else{ans={q,a:readAns(t.slice(0,6000)),at:Date.now()};store.set('audit-mech',ans)}}}
  catch(x){msg=c.stop?'Stopped.':x?.name==='AbortError'?WRONG[408]:"Couldn't reach the mechanic. Check your signal, then ask again."}
  clearTimeout(slow);clearTimeout(end);ask=null;mechSay(msg?msg+KEPT:'',!!msg);mechDraw();if(!msg){spring($('mqa').querySelector('.ans'),[{scale:.94,opacity:0},{scale:1,opacity:1}],520);$('mqm').scrollTop=0;if(!$('mech').open)toast('The mechanic answered. Tap Ask a mechanic to read it')}};
$('mqa').onclick=e=>{const a=ans?.a;if(!a)return;if(e.target.id==='mqn'){const d=draft,was=d.note;d.note=[was.trimEnd(),'AI mechanic: '+lineOf({...a,v:danger(ans.q).length&&a.v?'TOW':a.v})].filter(Boolean).join('\n');$('mech').close();form();toast('Put in the note',()=>{if(draft!==d)return;d.note=was;form()})}
  else if(e.target.id==='mqr'){const b=e.target;if(speechSynthesis.speaking){hush();b.textContent='Read it out';return}const u=new SpeechSynthesisUtterance([...danger(ans.q),lineOf(danger(ans.q).length&&a.v?{...a,v:'TOW'}:a,1)].join(' '));u.onend=u.onerror=()=>{b.textContent='Read it out'};b.textContent='Stop reading';speechSynthesis.speak(u)}};

/* photos on their way in: each belongs to the car it was picked for (o), in the form, the edit window or the log */
const late=[];
const landed=async(id,r)=>{const c=all.get(id);if(!c){late.push([id,r]);if(r.id)tidy([r.id]);return}
  const v=slim({...c,pics:r.id?[...(c.pics||[]),r.id]:c.pics||[],tags:{...c.tags,...(r.id&&{[r.id]:r.tag})},clips:{...c.clips,...(r.clip&&{[r.id]:r.clip})},lostc:c.lostc||!r.id&&r.c,adding:Math.max(0,(c.adding||0)-1),lost:(c.lost||0)+(r.id?0:1),full:c.full||r.full,updated:Date.now()});
  try{await write(id,v)}catch{all.set(id,slim({...c,adding:Math.max(0,(c.adding||0)-1),lost:(c.lost||0)+1,lostc:c.lostc||!!r.clip,full:1}));r={full:1,c:!!r.clip||r.c};draw()}
  if(ed?.from?.id===id){ed.from=all.get(id);if(r.id){ed.pics=[...ed.pics,r.id];ed.tags={...ed.tags,[r.id]:r.tag};if(r.clip)ed.clips={...ed.clips,[r.id]:r.clip}}else{ed.lostc=ed.lostc||r.c;ed.lost=(ed.lost||0)+1;ed.full=ed.full||r.full}edNew()}
  if(!r.id)lostSay(id)};
const lostSay=id=>{if(!$('toast').hidden&&undoFn&&undoId!==id){setTimeout(lostSay,1000,id);return}const c=all.get(id);if(c?.lost)toast(`${c.plate} is missing ${lostN(c)}`,$('toast').hidden?null:undoFn,id)};
const back2=o=>{if(o===draft){form();hint()}else if(o===ed)edNew()};
const deliver=async(o,r)=>{o.up--;
  if(o.eid){if(r.id)o.got?.push(r.id);else if(o.got)o.fails++;return landed(o.eid,r)}
  if(o!==draft&&o!==ed){if(r.id)tidy([r.id]);return}
  if(r.id){o.pics=[...o.pics,r.id];o.tags={...o.tags,[r.id]:r.tag};if(r.clip)o.clips={...o.clips,[r.id]:r.clip}}else{o.lostc=o.lostc||r.c;o.lost=(o.lost||0)+1;o.full=o.full||r.full}back2(o)};
// a deleted car that comes back also gets what landed meanwhile
const revive=o=>lock(async()=>{await write(o.id,{...o,updated:Date.now()});for(let i=0;i<late.length;)late[i][0]===o.id?await landed(...late.splice(i,1)[0]):i++});
$('plate').oninput=e=>{draft.plate=e.target.value.toUpperCase();fit();saveDraft();wait();hint()};
$('plate').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
$('note').oninput=e=>{draft.note=e.target.value;grow(e.target);saveDraft()};
$('enote').oninput=e=>grow(e.target);for(const n of[$('note'),$('enote')])n.onfocus=n.onblur=()=>grow(n);
$('gas').oninput=e=>{e.target.value=draft.gas=gasOf({gas:e.target.value});saveDraft()};$('egas').oninput=e=>{e.target.value=gasOf({gas:e.target.value})};
const did=(o,k)=>o.did.includes(k)?o.did.filter(x=>x!==k):[...o.did,k];
docSet($('docs'),()=>draft,()=>form());docSet($('edocs'),()=>ed,()=>edNew());
$('acs').onclick=e=>{const b=e.target.closest('[data-s]');if(b){draft.did=did(draft,b.dataset.s);form()}};
$('sts').onclick=e=>{const b=e.target.closest('[data-s]');if(b){draft.status=flip(draft.status,b.dataset.s);form();hint()}};
$('timeb').onclick=()=>{if(!draft.timeOpen){const n=new Date();draft.timeOpen=true;draft.day=dayOf(n);draft.time=timeOf(n);form()}};
$('now').onclick=()=>{draft.timeOpen=false;draft.day=draft.time='';form()};
$('day').onchange=e=>{draft.day=e.target.value;form()};$('time').onchange=e=>{draft.time=e.target.value;form()};
$('save').onclick=add;
let picTag='';const askPic=(o,tag)=>{if(saving||edSaving)return;picTarget=o;picTag=tag;$('file').value='';$('file').click()};
$('pici').onclick=()=>askPic(draft,'in');$('pice').onclick=()=>askPic(draft,'ex');$('epici').onclick=()=>askPic(ed,'in');$('epice').onclick=()=>askPic(ed,'ex');
$('file').onchange=async e=>{const o=picTarget||draft,tag=picTag,files=[...e.target.files],n=files.length;if(!n)return;protect();
  // picking again stands in for the ones that failed
  await lock(async()=>{const less=x=>Math.max(0,(x.lost||0)-n);o.up=(o.up||0)+n;if(!o.eid){o.lost=less(o);o.ask=0;if(!o.lost)o.full=0;back2(o);return}
    await write(o.eid,c=>c&&slim({...c,copied:undefined,adding:(c.adding||0)+n,lost:less(c),full:less(c)&&c.full}))}).catch(()=>{});
  for(const f of files){let r;const vid=isVid(f);try{r=vid?{...await saveVid(f),tag}:{id:await savePic(f),tag};if(vid&&f.size>BIG)tell(o,`This video is ${mb(f.size)}, too big for the backup file. Use its Share button to keep a copy.`)}catch(x){r={full:x?.name==='QuotaExceededError'?1:0,c:vid}}await lock(()=>deliver(o,r)).catch(()=>{})}};
// where a line about clips can be read: over the edit window or at the bottom of the page
const tell=(o,t)=>{if(ed&&o===ed||$('ed').open)$('emsg').textContent=t;else toast(t)};

/* voice notes. Every second is stored as it comes, so a call, a lock or a closed app costs a moment, not the note */
const recType=()=>['audio/mp4','audio/webm;codecs=opus','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t))||'';
const canRec=!!(navigator.mediaDevices?.getUserMedia&&globalThis.MediaRecorder), RMAX=900, pend=new Set();
const recPut=(k,v)=>ctx('rec','readwrite',s=>{s.put(v,k)}).catch(()=>{});
const recDrop=id=>ctx('rec','readwrite',s=>{s.delete(IDBKeyRange.bound(id,id+'\uffff'))}).catch(()=>{});
const recDraw=()=>{for(const[b,o]of[[$('recb'),draft],[$('erecb'),ed]]){const on=!!rec&&rec.o===o,ask=!!recAsk&&recAsk===o;b.hidden=!canRec;b.classList.toggle('on',on);b.disabled=!on&&!!(rec||recAsk);b.setAttribute('aria-label',on?'Stop recording':'Record audio');
  const h=on?ic('stop')+`<span>Stop<small>${secs(Math.max(1,(performance.now()-rec.t0)/1000))}</small></span>`:ic('mic')+`<span>Record<small>${ask?'waiting':'audio'}</small></span>`;if(b.dataset.h!==h){b.dataset.h=h;b.innerHTML=h}}};
const recStart=async o=>{if(rec||recAsk||saving||edSaving)return;recAsk=o;recDraw();let st;
  try{st=await navigator.mediaDevices.getUserMedia({audio:true})}
  catch(e){recAsk=null;recDraw();tell(o,/NotAllowed|Security/.test(e?.name)?"The microphone isn't allowed, so nothing was recorded. Tap Record again and choose Allow. If the phone doesn't ask, close the app and open it again.":/NotFound/.test(e?.name)?'No microphone was found, so nothing was recorded.':"The microphone didn't start. Close other apps that use it and try again.");return}
  recAsk=null;const off=()=>st.getTracks().forEach(t=>t.stop());if(o!==draft&&o!==ed){off();recDraw();return}
  let m;try{const t=recType();m=new MediaRecorder(st,{...(t&&{mimeType:t}),audioBitsPerSecond:64000})}catch{off();recDraw();tell(o,"This phone couldn't start a recording.");return}
  protect();const r=rec={id:newId('p'),o,m,off,got:[],n:0,t0:performance.now(),type:(m.mimeType||recType()).split(';')[0]};
  recPut(r.id+'/m',{type:r.type,o:o===ed?o.from.id:'',at:Date.now()});
  m.ondataavailable=e=>{if(!e.data?.size)return;r.got.push(e.data);const k=r.id+'/'+String(r.n++).padStart(6,'0');e.data.arrayBuffer().then(b=>{if(!r.fin)recPut(k,{b,at:Date.now()})}).catch(()=>{})};
  m.onerror=()=>recEnd(o);const tr=st.getTracks()[0];tr.onended=()=>recEnd(o);
  // a call or Siri took the microphone
  tr.onmute=()=>setTimeout(()=>{if(rec===r&&tr.muted){recEnd(o);tell(o,'The phone took the microphone away. What you recorded until then is kept.')}},1200);
  navigator.wakeLock?.request('screen').then(w=>{if(rec===r)r.wake=w;else w.release()}).catch(()=>{});
  r.tick=setInterval(()=>{recDraw();if(performance.now()-r.t0>RMAX*1000){recEnd(o);tell(o,'Voice notes stop at 15 minutes. This one is kept.')}},500);
  m.start(1000);recDraw()};
// stops it and hands it to the car it was recorded for, saved or not
const recEnd=o=>{const r=rec;if(!r||r.o!==o)return;rec=null;pend.add(r);clearInterval(r.tick);r.wake?.release().catch(()=>{});const d=Math.max(1,(performance.now()-r.t0)/1000);o.up=(o.up||0)+1;
  const end=async()=>{if(r.fin)return;r.fin=true;r.off();const b=new Blob(r.got,{type:r.type});let x;
    try{if(b.size<100)throw 0;await putClip(r.id,b);x={id:r.id,tag:'',clip:{k:'a',d,s:b.size}}}catch(e){x={full:e?.name==='QuotaExceededError'?1:0,c:true}}
    await lock(()=>deliver(o,x)).catch(()=>{});pend.delete(r);if(x.id)recDrop(r.id)};
  r.m.onstop=()=>setTimeout(end,0);setTimeout(end,4000);try{r.m.state==='inactive'?end():r.m.stop()}catch{end()}
  recDraw();back2(o)};
const recMove=(o,id)=>{for(const r of pend)if(r.o===o)recPut(r.id+'/m',{type:r.type,o:id,at:Date.now()})};
// recordings the phone cut off: put together from the stored seconds and given back to their car
const recBack=async()=>{const rows=await ctx('rec','readonly',s=>{const a={};s.openCursor().onsuccess=e=>{const c=e.target.result;if(c){a[c.key]=c.value;c.continue()}};return{result:a}}).catch(()=>({})),ids=[...new Set(Object.keys(rows).map(k=>k.split('/')[0]))];let again=false;
  for(const id of ids){if(rec?.id===id||[...pend].some(r=>r.id===id))continue;const m=rows[id+'/m'],ks=Object.keys(rows).filter(k=>k.startsWith(id+'/')&&!k.endsWith('/m')).sort();
    // still being written, by this app open in another window
    if(Date.now()-Math.max(m?.at||0,...ks.map(k=>rows[k].at||0))<4000){again=true;continue}
    if(!m||!ks.length||!okId(id)||usedPics().has(id)){recDrop(id);continue}
    const b=new Blob(ks.map(k=>rows[k].b),{type:m.type});try{await putClip(id,b)}catch{continue}
    const clip={k:'a',d:ks.length,s:b.size},add=o=>({pics:[...(o.pics||[]),id],clips:{...o.clips,[id]:clip},lost:Math.max(0,(o.lost||0)-1)});
    if(all.has(m.o))await put(m.o,c=>c&&slim({...c,...add(c),updated:Date.now()})).catch(()=>{});else{Object.assign(draft,add(draft));form();hint()}
    recDrop(id);toast('A voice note that was cut off is back'+(all.has(m.o)?' on '+all.get(m.o).plate:''))}
  if(again)setTimeout(recBack,5000)};
$('recb').onclick=()=>rec?recEnd(draft):recStart(draft);$('erecb').onclick=()=>rec?recEnd(ed):recStart(ed);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&rec)recEnd(rec.o)});addEventListener('pagehide',()=>{if(rec)recEnd(rec.o)});
const picClick=(e,o,re)=>{const r=e.target.closest('[data-rm]');if(r){const i=+r.dataset.rm,id=o.pics[i];o.pics=o.pics.filter((_,j)=>j!==i);if(o===draft)tidy([id]);re()}};
$('pics').onclick=e=>picClick(e,draft,form);$('epics').onclick=e=>picClick(e,ed,edNew);
document.addEventListener('click',e=>{const p=e.target.closest('[data-pic]'),c=e.target.closest('[data-clip]'),s=e.target.closest('[data-share]');
  if(p)picUrl(p.dataset.pic,'full').then(u=>{$('bigi').src=u;bigShow('bigi');$('big').showModal()},()=>{});else if(c)playClip(c.dataset.clip);else if(s)shareClip(s.dataset.share)});
const ownerOf=id=>[ed,draft,...all.values()].find(o=>o?.pics?.includes(id));
const bigShow=k=>{for(const i of['bigi','bigv','bigw'])$(i).hidden=i!==k;$('bigs').hidden=$('bigm').hidden=k==='bigi'};
// file names people will see: plate, kind, day and time
const extOf=t=>({'video/quicktime':'mov','video/mp4':'mp4','video/webm':'webm','video/x-m4v':'m4v','audio/mp4':'m4a','audio/webm':'webm','audio/aac':'aac'}[t]||(t.startsWith('audio')?'m4a':'mp4'));
const clipFile=async(o,id)=>{const b=await getClip(id),c=clipOf(o,id),t=b.type.split(';')[0],same=(o.pics||[]).filter(i=>clipOf(o,i)?.k===c.k),n=same.length>1?'-'+(same.indexOf(id)+1):'';
  return new File([b],`${clean(o.plate||'')||'car'}-${tagOf(o,id)?TAG[tagOf(o,id)].toLowerCase()+'-':''}${c.k==='v'?'video':'voice-note'}${n}-${okDay(o.day)?o.day:dayOf(new Date())}.${extOf(t)}`,{type:t})};
let bigId='',bigU='';
const playClip=async id=>{const o=ownerOf(id),c=o&&clipOf(o,id);if(!c)return;bigId=id;const v=c.k==='v',m=$(v?'bigv':'biga');bigShow(v?'bigv':'bigw');$('bigs').disabled=true;
  $('bigm').textContent=`${v?'Video':'Voice note'}${c.d?', '+secs(c.d):''}, ${mb(c.s)}${c.s>BIG?'. Too big for the backup file. Use Share to keep a copy.':''}`;$('big').showModal();
  try{const b=await getClip(id);if(bigId!==id)return;bigU=URL.createObjectURL(b);m.src=bigU;$('bigs').disabled=false;m.play().catch(()=>{})}catch{$('bigm').textContent=`This ${v?'video':'voice note'} isn't on this phone.`}};
for(const m of[$('bigv'),$('biga')])m.onerror=()=>{if(m.getAttribute('src'))$('bigm').textContent="This phone can't play this clip here. Use Share to open it in another app."};
const shareClip=async id=>{const o=ownerOf(id),no=t=>{if($('big').open)$('bigm').textContent=t;else tell(o,t)};if(!o)return;let f;try{f=await clipFile(o,id)}catch{no("That clip isn't on this phone.");return}
  if(canSend(f))return navigator.share({files:[f]}).catch(e=>{if(e?.name!=='AbortError')no("The phone wouldn't share this clip. Try again.")});
  if(navigator.share){no("This phone won't share this kind of file from here.");return}
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)};
$('bigs').onclick=()=>shareClip(bigId);
$('bigx').onclick=()=>$('big').close();
$('big').onclose=()=>{bigId='';for(const m of[$('bigv'),$('biga')]){m.pause();if(m.getAttribute('src')){m.removeAttribute('src');m.load()}}if(bigU)URL.revokeObjectURL(bigU);bigU='';for(const[k,u]of urls)if(k.endsWith('full')){URL.revokeObjectURL(u);urls.delete(k)}};

/* edit */
let edSaving=false;
const edDraw=()=>{stDraw($('ests'),ed.status);stDraw($('eacs'),ed.did);docDraw($('edocs'),ed);thumbs($('epics'),ed);saveL($('esave'),ed,'Save changes');$('emsg').textContent=''};
// every change in the edit window is stored right away, for when the phone drops the page
const edKeep=()=>{if(ed)keepOk('ekeep',saveView())}, edNew=()=>{edDraw();edKeep()};
const openEd=x=>{ed=x;x.did=didOf(x).map(a=>a[0]);x.tags={...x.tags};x.clips={...x.clips};$('eplate').value=x.plate;$('enote').value=x.note||'';$('egas').value=gasOf(x);$('eday').value=x.day;$('etime').value=x.time||'';$('elink').value=carLink(clean(x.plate));$('elink').parentElement.hidden=!$('elink').value;$('emsg').textContent=$('ednote').textContent='';keepOk('ekeep',true);edDraw();recDraw();if(!$('ed').open)$('ed').showModal();grow($('enote'))};
const editId=id=>{const x=all.get(id);if(x)openEd({...x,status:statusOf(x),pics:[...(x.pics||[])],from:x});return!!x};
$('ests').onclick=e=>{const b=e.target.closest('[data-s]');if(b){ed.status=flip(ed.status,b.dataset.s);edNew()}};
$('eacs').onclick=e=>{const b=e.target.closest('[data-s]');if(b){ed.did=did(ed,b.dataset.s);edNew()}};
$('ecancel').onclick=()=>$('ed').close();
$('ed').onclose=()=>{const x=ed;if(x)recEnd(x);ed=null;recDraw();if(x)tidy(x.pics);saveView()};
const badLink=u=>{if(!u)return'';const x=web(u),h=web(kv.links.search);return!x?'That link needs to start with https://':h&&x.host!==h.host?"That link isn't on your work page's site.":h&&x.href===h.href?'That is the search page. Open the car first, then copy its address.':''};
const sameCar=(a,b)=>['plate','day'].every(k=>a[k]===b[k])&&(a.note||'').trim()===(b.note||'').trim()&&(a.time||'')===(b.time||'')&&String(statusOf(a))===String(statusOf(b))&&String(a.pics||[])===String(b.pics||[])&&gasOf(a)===gasOf(b)&&DOC.every(([k])=>docOf(a,k).slice(0,7)===docOf(b,k).slice(0,7))&&String(didOf(a))===String(didOf(b))&&(a.pics||[]).every(i=>tagOf(a,i)===tagOf(b,i));
const edSave=async()=>{const x=ed;if(!x||edSaving)return;const p=clean($('eplate').value),day=$('eday').value,time=$('etime').value,lk=$('elink').value.trim();
  const bad=!p?'Type the plate.':!x.status.length?'Pick at least one status.':!okDay(day)?'Pick a date.':badLink(lk);
  if(bad){edDraw();$('emsg').textContent=bad;return}
  document.activeElement?.blur();if(!mayGo(x)){edNew();return}
  recEnd(x);let o;edSaving=$('edf').inert=true;
  try{const was=x.from.plate;if(lk!==carLink(p)&&(lk||p===clean(was))){const cars={...kv.links.cars};if(lk)cars[p]=lk;else delete cars[p];await setKv('links',{...kv.links,cars})}
    await lock(async()=>{o=all.get(x.from.id)||x.from;const v=slim({...o,plate:p,status:ST.map(s=>s[0]).filter(k=>x.status.includes(k)),note:$('enote').value.trim(),gas:gasOf({gas:$('egas').value}),insp:docOf(x,'insp'),reg:docOf(x,'reg'),did:didOf(x).map(a=>a[0]),day,time,pics:x.pics,tags:x.tags,clips:x.clips,adding:(o.adding||0)+(x.up||0),lost:0,full:0,updated:Date.now()});
      // the report someone has is out of date now, so the next pick takes this car again
      if(x.up||!sameCar(o,v)){delete v.copied;last.ids=last.ids.filter(i=>i!==o.id)}await write(o.id,v);x.eid=o.id;x.had=v.pics;x.got=[];x.fails=0});recMove(x,o.id)}
  catch{edDraw();$('emsg').textContent=$('net').textContent;return}finally{edSaving=$('edf').inert=false}
  $('ed').close();tidy(o.pics);
  // undo puts the old car back, keeps photos that belong to it, and drops the ones this edit was adding
  toast(p+' updated',()=>put(o.id,c=>{x.eid=0;tidy(x.got);return c&&slim({...o,pics:[...(o.pics||[]),...(c.pics||[]).filter(i=>!x.had.includes(i)&&!x.got.includes(i))],tags:{...c.tags,...o.tags},clips:{...c.clips,...o.clips},adding:Math.max(0,(c.adding||0)-x.up),lost:(o.lost||0)+Math.max(0,(c.lost||0)-x.fails),updated:Date.now()})}),o.id)};
$('edf').onsubmit=e=>{e.preventDefault();edSave()};
$('edf').addEventListener('input',edKeep);
$('edel').onclick=async()=>{let o;try{await lock(async()=>{o=all.get(ed.from.id)||ed.from;await write(o.id,null)})}catch{return}$('ed').close();tidy(o.pics);toast(o.plate+' deleted',()=>revive(o),o.id)};

/* pick and copy */
const picked=(list=rows())=>sel?list.filter(e=>sel.has(e.id)).reverse():[];
const scope=(list=rows())=>{const h=hits(list);if(clean($('q').value))return h;const d=[...new Set(h.filter(e=>sel.has(e.id)).map(e=>e.day))],one=d.length?d:[h[0]?.day];return h.filter(e=>one.includes(e.day))};
const bar=list=>{$('sbar').hidden=!sel;document.documentElement.classList.toggle('pick',!!sel);if(!sel)return;const p=picked(list),sc=scope(list),vis=hits(list),hid=p.filter(e=>!vis.includes(e)).length,on=!!sc.length&&sc.every(e=>sel.has(e.id));
  $('sall').dataset.s=on?'all':p.length?'some':'none';$('sallt').textContent=on?'Clear all':'Select all';
  $('scount').textContent=p.length?(hid?`${p.length} picked, ${hid} hidden`:`${p.length} of ${sc.length} picked`):'Tap cars to pick';$('sct').disabled=$('scr').disabled=!p.length;
  // new: not copied yet. The rest went out in an earlier copy
  const old=p.filter(e=>e.copied).length;$('snew').textContent=!p.length?'':!old?'all new':old===p.length?'all copied before':`${p.length-old} new, ${old} copied before`};
// lines under the car: what was done, gas card, labeled photos, note. Empty ones are left out
const under=e=>[didOf(e).length&&'Done: '+didOf(e).map(a=>a[1]+' '+a[2]).join('  '),gasOf(e)&&'Gas card: '+gasOf(e),...docs(e).map(x=>x.join(': ')),tagN(e)&&'Photos: '+tagN(e),clipN(e)&&'Clips: '+clipN(e),e.note].filter(Boolean);
const textOf=list=>{const days=[...new Set(list.map(e=>e.day))],gap=list.some(e=>under(e).length)?'\n\n':'\n';
  return days.map(d=>`Car audits, ${longD(d)}\n\n`+list.filter(e=>e.day===d).map(e=>`${e.plate}  ${hasT(e.time)?fmtT(e.time)+'  ':''}${stOf(e).map(s=>s[1]+' '+s[2]).join('  ')}${under(e).map(x=>'\n'+x).join('')}`).join(gap)).join('\n\n')};
const mark=list=>{last={ids:list.map(e=>e.id),t:'Copied'};return put(list.map(e=>[e.id,c=>c&&{...c,copied:Date.now()}])).catch(()=>{})};
const pickDay=d=>{const r=hits(rows()).filter(e=>e.day===d),fresh=r.filter(e=>!e.copied);sel=new Set((fresh.length?fresh:r).map(e=>e.id));$('toast').hidden=true;draw()};
$('list').onchange=e=>{const i=e.target.dataset.sel;if(i&&sel){e.target.checked?sel.add(i):sel.delete(i);bar(rows())}};
$('sall').onclick=()=>{const sc=scope();if(sc.length&&sc.every(e=>sel.has(e.id)))sel.clear();else sc.forEach(e=>sel.add(e.id));draw()};$('sx').onclick=()=>{sel=null;draw()};
quick.onclick=()=>{const id=quickId,e=all.get(id);if(!e){quickRow.hidden=true;toast('Audit no longer in log');return}const t=textOf([e]),no=()=>{shOpen('Text','Press and hold the text to copy it.');$('shtext').value=t;$('shtext').hidden=false};try{navigator.clipboard.writeText(t).then(()=>{mark([e]);if(quickId===id)quick.textContent='Copy audit ('+e.plate+') ✓ Copied';draw()},no)}catch{no()}};$('sct').onclick=()=>{const p=picked(),t=textOf(p);
  const no=()=>{shOpen('Text','Press and hold the text to copy it.');$('shtext').value=t;$('shtext').hidden=false};
  try{navigator.clipboard.writeText(t).then(()=>{sel=null;mark(p);toast('Text copied')},no)}catch{no()}};

let sheet=null, shRun=0;const shUrls=[];
const shOpen=(h,m)=>{$('shcl').hidden=true;$('shh').textContent=h;$('shm').textContent=m;$('shw').hidden=$('shl').hidden=$('shb').hidden=$('shtext').hidden=true;$('shl').replaceChildren();shUrls.splice(0).forEach(u=>URL.revokeObjectURL(u));if(!$('sh').open)$('sh').showModal()};
const loadPic=async id=>{const p=await read('pics',id);return createImageBitmap(new Blob([p.full],{type:p.type}))};
const canSend=f=>{try{return!!navigator.canShare?.({files:Array.isArray(f)?f:[f]})}catch{return false}};
// the whole pick on a picture: day, plate, statuses, note, that car's photos. Text never shrinks: a long pick goes on to another picture
const RW=1200, RH=10000, SANS='-apple-system,system-ui,sans-serif', MONO='ui-monospace,Menlo,monospace';
const wrap=(x,t,w)=>{const out=[];for(const line of t.split(/\r?\n/)){let cur='';
  for(let word of line.match(/[^ \t]+[ \t]*|[ \t]+/g)||[]){if(x.measureText((cur+word).trimEnd()).width<=w){cur+=word;continue}if(cur.trim()){out.push(cur.trimEnd());cur=''}
    while(x.measureText(word.trimEnd()).width>w){const ch=[...word];let n=1;while(n<ch.length&&x.measureText(ch.slice(0,n+1).join('')).width<=w)n++;out.push(ch.slice(0,n).join(''));word=ch.slice(n).join('')}cur+=word}
  out.push(cur.trimEnd())}return out};
const makeReport=async list=>{const P=44,IN=RW-2*P,G=16,m=document.createElement('canvas').getContext('2d'),bad=new Map();
  const text=(t,font,color,lh)=>{m.font=font;return wrap(m,t,IN).map(s=>({h:lh,s,font,color}))};
  // rows of one car, each drawn whole
  const car=async e=>{const rows=[{h:26},...text(e.plate,`700 64px ${MONO}`,'#141619',78)];if(hasT(e.time))Object.assign(rows.at(-1),{t:fmtT(e.time),tx:P+m.measureText(rows.at(-1).s).width+24});
    const st=stOf(e).map(s=>(s[1]+' '+s[2]).replaceAll(' ','\u00a0')).join('   ');if(st)rows.push(...text(st,`500 44px ${SANS}`,'#33383f',62));
    const dn=didOf(e).map(a=>(a[1]+' '+a[2]).replaceAll(' ','\u00a0')).join('   ');if(dn)rows.push(...text('Done:\u00a0'+dn,`500 44px ${SANS}`,'#33383f',62));
    if(gasOf(e))rows.push(...text('Gas card: '+gasOf(e),`500 44px ${SANS}`,'#33383f',62));
    for(const x of docs(e))rows.push(...text(x.join(': '),`500 44px ${SANS}`,'#33383f',62));
    if(e.note)rows.push({h:8},...text(e.note,`400 44px ${SANS}`,'#141619',60));
    for(const id of e.pics||[]){const c=clipOf(e,id);if(c?.k==='a')rows.push(...text('🎙️\u00a0Voice\u00a0note'+(c.d?', '+secs(c.d):''),`500 44px ${SANS}`,'#33383f',62))}
    const im=[];for(const id of(e.pics||[]).filter(i=>clipOf(e,i)?.k!=='a'))try{if(!okId(id))throw 0;const b=await loadPic(id);im.push([id,b.width/b.height]);b.close?.()}catch{bad.set(e.id,(bad.get(e.id)||0)+1)}
    // still loading, or never made it: this report doesn't have them either
    const no=(e.adding||0)+(e.lost||0);if(no)bad.set(e.id,(bad.get(e.id)||0)+no);
    if(im.length)rows.push({h:16});
    // interior first, then exterior, then photos with no label
    for(const k of['in','ex','']){const im2=im.filter(x=>tagOf(e,x[0])===k);if(k&&im2.length)rows.push({h:56,keep:880,s:TAG[k],font:`600 38px ${SANS}`,color:'#4d545e'});
    for(let i=0;i<im2.length;){const two=im2.slice(i,i===0&&im2.length%2?1:i+2),h=Math.min(im2.length>1?760:860,(IN-G*(two.length-1))/two.reduce((a,b)=>a+b[1],0));let x=P;
      rows.push({h:h+G,im:two.map(([id,r])=>{const c=clipOf(e,id),o=[id,x,r*h,h,c&&(c.d?secs(c.d):'Video')];x+=r*h+G;return o})});i+=two.length}}
    rows.push({h:26});return rows};
  const pages=[];let pg=null,y=0,day='';
  const turn=()=>{pg=[];pages.push(pg);y=P;head()},put=r=>{pg.push({...r,y});y+=r.h},head=()=>{for(const r of text('Car audits, '+longD(day),`700 54px ${SANS}`,'#141619',72))put(r);put({h:18})};
  for(const d of[...new Set(list.map(e=>e.day))]){day=d;let first=true;
    for(const e of list.filter(e=>e.day===d)){const rows=await car(e),H=rows.reduce((a,r)=>a+r.h,0);
      if(!pg)turn();else if(first){if(y+40+90+H>RH-P&&H<RH-P-200)turn();else{y+=40;head()}}else if(y+H>RH-P&&y>P+90&&H<RH-P-200)turn();
      first=false;put({h:0,line:true});
      for(const r of rows){if(y+r.h+(r.keep||0)>RH-P){turn();for(const t of text(e.plate+' (more)',`700 44px ${MONO}`,'#4d545e',64))put(t)}put(r)}}}
  const out=[];
  for(const p of pages){const end=p.at(-1),c=document.createElement('canvas');c.width=RW;c.height=Math.ceil(end.y+end.h+P/2);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.textBaseline='middle';
    for(const r of p){if(r.line){x.fillStyle='#c9ced6';x.fillRect(P,r.y,IN,3)}if(r.s){x.font=r.font;x.fillStyle=r.color;x.fillText(r.s,P,r.y+r.h/2)}if(r.t){x.font=`400 38px ${SANS}`;x.fillStyle='#5d636c';x.fillText(r.t,r.tx,r.y+r.h/2+4)}
      for(const[id,X,w,h,len]of r.im||[]){const b=await loadPic(id);x.drawImage(b,X,r.y,w,h);b.close?.();if(!len)continue;
        // a video: a play mark in the middle, its length in the corner
        const cx=X+w/2,cy=r.y+h/2,R=Math.min(64,w/5);x.fillStyle='#000a';x.beginPath();x.arc(cx,cy,R,0,7);x.fill();x.fillStyle='#fff';x.beginPath();x.moveTo(cx-R*.32,cy-R*.48);x.lineTo(cx+R*.52,cy);x.lineTo(cx-R*.32,cy+R*.48);x.fill();
        x.font=`600 34px ${SANS}`;const tw=x.measureText(len).width;x.fillStyle='#000b';x.fillRect(X+w-tw-36,r.y+h-62,tw+24,50);x.fillStyle='#fff';x.fillText(len,X+w-tw-24,r.y+h-36)}}
    const blob=t=>new Promise((r,j)=>c.toBlob(b=>b?r(b):j(),t,.88));out.push({png:await blob('image/png'),jpg:await blob('image/jpeg')});c.width=c.height=0}
  return{out,bad}};
const copyName=()=>{const n=sheet.png.length;$('shc').textContent=n>1?`Copy ${sheet.at+1} of ${n}`:'Copy picture'};
$('scr').onclick=async()=>{const p=picked(),run=++shRun;sheet=null;shOpen('Full report','Putting the report together');
  try{const{out,bad}=await makeReport(p),miss=[...bad.values()].reduce((a,b)=>a+b,0),pl=p.filter(e=>bad.has(e.id)).map(e=>e.plate);const clips=[];let gone=0;for(const e of p)for(const id of(e.pics||[]).filter(i=>clipOf(e,i)))try{clips.push(await clipFile(e,id))}catch{gone++}
    if(run!==shRun||!$('sh').open)return;const n=out.length;
    sheet={files:out.map((o,i)=>new File([o.jpg],`car-audit-report-${p[0].day}${n>1?'-'+(i+1):''}.jpg`,{type:'image/jpeg'})),png:out.map(o=>o.png),at:0,list:p.filter(e=>!bad.has(e.id)),miss,clips,plan:null,step:0};copyName();
    $('shw').hidden=!miss;$('shw').textContent=miss?`${miss===1?'1 photo is':miss+' photos are'} missing from this report: ${pl.slice(0,3).join(', ')}${pl.length>3?` and ${pl.length-3} more`:''}. ${pl.length===1?"That car won't":"Those cars won't"} be marked as copied.`:'';
    out.forEach((o,i)=>{const im=new Image(),u=URL.createObjectURL(o.jpg);shUrls.push(u);im.src=u;im.alt=n>1?`Report, picture ${i+1} of ${n}`:'Report with every picked car';$('shl').append(im)});$('shl').scrollTop=0;
    $('shl').hidden=$('shb').hidden=false;const can=canSend(sheet.files);$('shcl').hidden=!can||!clips.length;$('shcs').checked=true;$('shcs').disabled=false;$('shs').textContent='Share';$('shct').textContent=`Send ${clips.length===1?'the clip':'the '+clips.length+' clips'} too, ${mb(clips.reduce((a,f)=>a+f.size,0))}`;$('shs').hidden=!can;$('shb').style.gridTemplateColumns=can?'':'1fr';
    $('shm').textContent=(n>1?`${p.length} cars in ${n} pictures, so the text stays easy to read.${can?' Share sends them all together.':''}`:`${p.length===1?'1 car':'All '+p.length+' cars'} in one picture. You can also press and hold it to copy.`)+(clips.length?can?' Copying sends only the picture. Clips go by Share.':' A picture can\'t play clips. Open a car\'s clip to send it.':'')+(gone?` ${gone===1?"1 clip isn't":gone+" clips aren't"} on this phone.`:'')}
  catch{if(run===shRun)$('shm').textContent="Couldn't put the report together. Try fewer cars, or use Copy text."}};
// sent: the window and the picker close by themselves
const shDone=(s,t)=>{if(s!==sheet)return mark(s.list);$('sh').close();sel=null;mark(s.list);toast(t+(s.miss?` without ${s.miss===1?'1 photo':s.miss+' photos'}`:''))};
$('shc').onclick=()=>{const s=sheet,no=()=>$('shm').textContent="This phone didn't allow copying. Press and hold the picture instead.";
  try{navigator.clipboard.write([new ClipboardItem({'image/png':s.png[s.at]})]).then(()=>{if(s!==sheet)return;const n=s.png.length,k=s.at+1;if(k<n){s.at=k;copyName();$('shm').textContent=`Picture ${k} of ${n} copied. Paste it, then come back and copy ${k+1} of ${n}.`;$('shl').children[k]?.scrollIntoView({block:'nearest'});return}
    shDone(s,'Report copied')},no)}catch{no()}};
// report and clips in one go when the phone takes them together, otherwise the report first and the clips after it
const sizeOf=l=>l.reduce((a,f)=>a+f.size,0);
const clipLots=s=>{const out=[];s.nope=0;for(const f of s.clips){if(!canSend(f)){s.nope++;continue}const l=out.at(-1);if(l&&sizeOf(l)+f.size<=BIG&&canSend([...l,f]))l.push(f);else out.push([f])}return out};
const planOf=s=>{s.nope=0;if(!$('shcs').checked||!s.clips.length)return[s.files];const one=[...s.files,...s.clips];return sizeOf(one)<=BIG&&canSend(one)?[one]:[s.files,...clipLots(s)]};
const stepName=s=>{const n=s.plan.length-1;$('shs').textContent=s.step?n>1?`Share clips ${s.step} of ${n}`:'Share clips':'Share'};
$('shcs').onchange=()=>{const s=sheet;if(s&&!s.step){s.plan=null}};
$('shs').onclick=()=>{const s=sheet;s.plan||=planOf(s);navigator.share({files:s.plan[s.step]}).then(()=>{s.step++;
    if(s===sheet&&s.step<s.plan.length){$('shcs').disabled=true;stepName(s);mark(s.list);$('shm').textContent=s.step===1?"The report is shared. The clips didn't fit in the same go, so tap once more to send them.":'Shared. Tap again for the next clips.';return}
    shDone(s,'Report shared'+(s.nope?`, but the phone wouldn't take ${many(s.nope,'clip')}`:''))},
  e=>{if(e?.name==='AbortError'){$('shm').textContent='Not shared.';return}
    if(!s.step&&s.plan[0].length>s.files.length){s.plan=[s.files,...clipLots(s)];$('shm').textContent="The phone wouldn't take the clips and the report together. Tap Share for the report first, then once more for the clips.";return}
    $('shm').textContent=s.step?"Couldn't share those clips. Open the car and use the clip's own Share button.":"Couldn't share from here. Press and hold the picture instead."})};
$('shx').onclick=()=>$('sh').close();$('sh').onclose=()=>{shRun++};

/* backup: one JSON record per line (cars, then photos as base64), an end line, then raw clips described by the raw line.
   A backup with no clips in one file is v 1, the same as before. More than BIG goes on to numbered files, so it can always be saved */
const b64=buf=>{const u=new Uint8Array(buf);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const unb64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u.buffer};
let bk=null;
const bkSay=t=>$('bkmsg').textContent=t;
const bkName=()=>{$('bks').textContent=bk&&bk.files.length>1?`Save backup, file ${bk.step+1} of ${bk.files.length}`:'Save backup'};
// Made ahead, so one tap on Save backup opens the phone's share screen right away.
const makeBackup=async()=>{bk=null;bkName();$('bks').disabled=true;$('bksz').textContent='Getting it ready';
  try{await load();const cars=[],text=[],raw=[],big=[],need=new Map();let miss=0,gone=0,size=0,n=0;
    for(const e of all.values()){cars.push(JSON.stringify({e})+'\n');(e.pics||[]).forEach(i=>need.set(i,e))}
    for(const[i,e]of need){const c=clipOf(e,i);if(c?.k!=='a'){const p=await read('pics',i);if(!p){if(!c)miss++}else{if(!c)n++;const s=(p.full.byteLength+(p.thumb?.byteLength||0))*1.34+200;
          if(size+s<=BIG){size+=s;text.push(new Blob([JSON.stringify({p:i,type:p.type,full:b64(p.full),thumb:p.thumb?b64(p.thumb):''})+'\n']))}
          else raw.push({m:{k:'pic',id:i,type:p.type,full:p.full.byteLength,thumb:p.thumb?.byteLength||0},size:s,b:new Blob([p.full,...(p.thumb?[p.thumb]:[])])})}}
      if(c)try{const b=await getClip(i);b.size>BIG?big.push([c,e]):raw.push({c,m:{k:'clip',id:i,type:b.type,size:b.size},size:b.size,b})}catch{gone++}}
    // voice notes first, they are small and hold the most words
    const rank=x=>x.c?x.c.k==='a'?0:2:1;raw.sort((a,b)=>rank(a)-rank(b));
    const lots=[{size,l:[]}];for(const x of raw){let l=lots.find(l=>l.size+x.size<=BIG);if(!l)lots.push(l={size:0,l:[]});l.size+=x.size;l.l.push(x)}
    const N=lots.length,base='car-audit-backup-'+dayOf(new Date()),made=Date.now(),files=lots.map(({l},k)=>{
      const v2=l.length||N>1,parts=[JSON.stringify({app:'car-audit-log',v:v2?2:1,made,...(!k&&{links:kv.links}),...(v2&&{part:k+1,parts:N})})+'\n',...(k?[]:[...cars,...text]),...(l.length?[JSON.stringify({raw:l.map(x=>x.m)})+'\n']:[]),JSON.stringify({end:k?0:all.size})+'\n',...l.map(x=>x.b)];
      const name=base+(N>1?`-${k+1}-of-${N}`:''),f=new File(parts,name+'.json',{type:'application/json'}),t=new File(parts,name+'.txt',{type:'text/plain'});return!canSend(f)&&canSend(t)?t:f});
    bk={files,step:0};$('bks').disabled=!all.size;bkName();
    const cn=k=>raw.filter(x=>x.c?.k===k).length,what=[many(all.size,'car'),(n||!raw.some(x=>x.c))&&many(n,'photo'),cn('a')&&many(cn('a'),'voice note'),cn('v')&&many(cn('v'),'video')].filter(Boolean);
    $('bksz').textContent=all.size?`${what.slice(0,-1).join(', ')+' and '+what.at(-1)}, ${Math.max(.1,files.reduce((a,f)=>a+f.size,0)/1048576).toFixed(1)} MB${N>1?' in '+N+' files. Save every one of them':''}.${miss?` ${miss} photos are missing.`:''}${gone?` ${many(gone,'clip')} ${gone===1?"isn't":"aren't"} on this phone.`:''}${big.length?` Not in the backup, too big: ${big.map(([c,e])=>`a ${mb(c.s)} video of ${e.plate}`).join(', ')}. Open the car and use Share on the video to keep a copy.`:''}`:'Nothing to back up yet.'}
  catch{$('bksz').textContent="Couldn't make the backup. Close the app, open it and try again."}};
$('bks').onclick=()=>{const k=bk;if(!k)return;const f=k.files[k.step],done=()=>{if(++k.step<k.files.length){if(k===bk)bkName();bkSay(`File ${k.step} of ${k.files.length} exported. Now save file ${k.step+1}.`);return}
    k.step=0;if(k===bk)bkName();setKv('backup',Date.now()).then(draw,()=>{});bkSay('Backup exported. Open the Files app and check that it is under On My iPhone.')};
  if(canSend(f))return navigator.share({files:[f]}).then(done,e=>bkSay(e?.name==='AbortError'?'Not exported yet.':"Couldn't open the share screen. Try again."));
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);done()};
$('bkr').onclick=()=>{$('bkf').value='';$('bkf').click()};
// reads a backup in slices, one record at a time, so a big file never sits in memory whole. Returns where the raw part starts
const readLines=async(f,on)=>{let left=[],at=0;const dec=new TextDecoder(),join=x=>{const u=new Uint8Array(x.reduce((a,b)=>a+b.length,0));let o=0;for(const b of x){u.set(b,o);o+=b.length}return dec.decode(u)};
  for(let p=0;p<f.size;p+=4194304){const u=new Uint8Array(await f.slice(p,p+4194304).arrayBuffer());let s=0;
    for(let i;(i=u.indexOf(10,s))>=0;s=i+1){const t=join([...left,u.subarray(s,i)]);left=[];at=p+i+1;if(t.trim()&&await on(JSON.parse(t)))return at}
    left.push(u.subarray(s))}
  const t=join(left);if(t.trim())await on(JSON.parse(t));return f.size};
const bad=t=>Object.assign(new Error(t),{say:t});
const loadFile=async(f,have,mine,known)=>{const es=[];let h=null,end=null,raw=[];
  const pic=async(id,type,full,thumb)=>{if(have.pics.has(id))return;await tx('pics','readwrite',t=>{t.objectStore('pics').put({type:/^image\/(jpeg|png|webp)$/.test(type)?type:'image/jpeg',full,thumb,made:Date.now()},id)});have.pics.add(id);mine.pics.push(id)};
  const at=await readLines(f,async x=>{if(!h){if(x?.app!=='car-audit-log'||x.v!==1&&x.v!==2)throw bad("That isn't a backup from this app.");h=x}
    else if(x.e)es.push(x.e);else if(x.p&&okId(x.p)&&x.full)await pic(x.p,x.type,unb64(x.full),x.thumb?unb64(x.thumb):null);else if(Array.isArray(x.raw))raw=x.raw;else if('end'in x){end=x.end;return true}}).catch(e=>{if(e.say||e?.name==='QuotaExceededError')throw e;throw h?bad('That backup file is cut off or damaged, so nothing was changed.'):e});
  const len=m=>m.k==='pic'?m.full+m.thumb:m.size;raw=raw.filter(m=>okId(m?.id)&&len(m)>=0);
  if(!h||typeof end!=='number'||end!==es.length||raw.reduce((a,m)=>a+len(m),at)>f.size)throw bad('That backup file is cut off, so nothing was changed.');
  let o=at,n=0;const use=new Set([...known,...es.flatMap(e=>e.pics||[])]);
  for(const m of raw){const s=o;o+=len(m);if(!use.has(m.id))continue;n++;
    if(m.k==='pic')await pic(m.id,m.type,await f.slice(s,s+m.full).arrayBuffer(),m.thumb?await f.slice(s+m.full,o).arrayBuffer():null);
    else if(!have.clips.has(m.id)){await putClip(m.id,f.slice(s,o,/^(video|audio)\/[\w.+-]+(;.*)?$/.test(m.type)?m.type:'video/mp4'));have.clips.add(m.id);mine.clips.push(m.id)}}
  return{h,es,n,raw:raw.length}};
$('bkf').onchange=async e=>{const list=[...e.target.files];if(!list.length)return;bkSay('Reading the backup');const mine={pics:[],clips:[]};
  try{const have={pics:new Set(await keysOf('pics')),clips:new Set(await ctx('clips','readonly',s=>s.getAllKeys()).catch(()=>[]))};
    // the file with the cars goes first, so the clips in the others find theirs
    const heads=await Promise.all(list.map(f=>f.slice(0,400).text().catch(()=>''))),order=list.map((f,i)=>[f,+(/"part":(\d+)/.exec(heads[i])?.[1]||0)]).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
    const es=[],known=new Set(usedPics());let links=null,parts=1,extra=0,lone=0;const saw=new Set();
    for(const f of order){const x=await loadFile(f,have,mine,known);if(x.h.links)links={...x.h.links,...links,cars:{...x.h.links.cars,...links?.cars}};es.push(...x.es);x.es.forEach(e=>(e.pics||[]).forEach(i=>known.add(i)));parts=Math.max(parts,x.h.parts||1);saw.add(x.h.part||1);if(!x.es.length&&(x.h.part||1)>1){extra+=x.n;lone+=x.raw-x.n}}
    const ok=es.map(x=>x.adding?slim({...x,lost:(x.lost||0)+x.adding,adding:0}):x).filter(x=>okId(x.id)&&okDay(x.day)&&typeof x.plate==='string'),fresh=[...new Map(ok.map(x=>[x.id,x])).values()].filter(x=>!all.has(x.id)||(x.updated||0)>(all.get(x.id).updated||0));
    if(!saw.has(1)){if(!extra){bkSay(lone?"Those clips belong to cars that aren't on this phone yet. Load file 1 of that backup first, or pick all its files together.":'Nothing new in that file.');return}
      await load();draw();bkSay(`Loaded ${extra===1?'1 photo or clip':extra+' photos and clips'} for cars that are on this phone.`);makeBackup();return}
    // whole when the still or photo is there, and the clip too
    const gone=ok.map(e=>[e.plate,(e.pics||[]).filter(i=>{const c=clipOf(e,i);return c?!have.clips.has(i):!have.pics.has(i)}),e]).filter(x=>x[1].length),gn=gone.reduce((a,x)=>a+x[1].length,0),gc=gone.some(x=>x[1].some(i=>clipOf(x[2],i))),w=gc?gn===1?'photo or clip is':'photos or clips are':gn===1?'photo is':'photos are';
    const L={...links,...kv.links,cars:{...links?.cars,...kv.links.cars}};
    await tx(['entries','kv'],'readwrite',t=>{for(const x of fresh)t.objectStore('entries').put(x,x.id);t.objectStore('kv').put(L,'links')});
    protect();await load();draw();$('lk').value=kv.links.search||'';bkSay(`Loaded ${many(fresh.length,'car')}${gn?`, but ${gn} ${w} missing from that backup: ${gone.slice(0,3).map(x=>x[0]).join(', ')}${gone.length>3?` and ${gone.length-3} more`:''}`:ok.some(e=>clipN(e))?', photos and clips included':', photos included'}.${parts>saw.size?` That backup has ${parts} files. Load the others too.`:''}${ok.length>fresh.length?` ${ok.length-fresh.length} were already here.`:''}`);makeBackup()}
  catch(x){if(mine.clips.length)dropClips(mine.clips);if(mine.pics.length)dropStills(mine.pics);
    bkSay(x?.say||(x?.name==='QuotaExceededError'?'Not enough space on this phone, so nothing was changed.':"That file couldn't be read, so nothing was changed."))}};
$('nudgex').onclick=()=>{store.set('audit-later',Date.now()+864e5);draw()};$('nudgeb').onclick=()=>$('setb').click();
$('setb').onclick=async()=>{$('lk').value=kv.links.search||'';$('lkmsg').textContent='';bkSay('');$('set').showModal();makeBackup();
  const p=await navigator.storage?.persisted?.().catch(()=>null);$('prot').textContent=(p?'This phone has marked your log as protected from automatic clean-up. ':"This phone hasn't confirmed protection from automatic clean-up. ")+"Deleting the app from your home screen can erase it all."};
$('set').onclose=()=>{bk=null};
$('setx').onclick=async()=>{const u=$('lk').value.trim();if(u&&!web(u)){$('lkmsg').textContent='That address needs to start with https://';return}if(u!==(kv.links.search||''))try{await setKv('links',{...kv.links,search:u})}catch{return}$('set').close();draw()};

/* list controls */
$('seg').onclick=e=>{const b=e.target.closest('[data-f]');if(b){const f=b.dataset.f;filter=f==='all'?[]:filter.includes(f)?filter.filter(x=>x!==f):[...filter,f];draw()}};
$('q').oninput=()=>{find();draw()};$('dseg').onclick=e=>{const b=e.target.closest('[data-d]');if(b){dayF=b.dataset.d;draw()}};$('older').onclick=()=>{shownDays+=30;draw()};
$('undo').onclick=()=>{$('toast').hidden=true;const f=undoFn;undoFn=null;Promise.resolve(f?.()).catch(()=>{})};

$('list').addEventListener('click',e=>{const b=e.target.closest('[data-plate-copy]');if(!b)return;const item=all.get(b.dataset.plateCopy);if(!item)return;const t=item.plate,no=()=>{shOpen('Text','Press and hold the text to copy it.');$('shtext').value=t;$('shtext').hidden=false;};try{navigator.clipboard.writeText(t).then(()=>{lastIs([item.id],'Plate copied');toast('Plate copied')},no).catch(no);}catch(_){no();}});$('list').onclick=e=>{const b=e.target.closest('[data-edit]'),c=e.target.closest('[data-copy]'),ag=e.target.closest('[data-again]'),sk=e.target.closest('[data-skip]');
  
  if(b)editId(b.dataset.edit);
  else if(ag)askPic({eid:ag.dataset.again},ag.dataset.tag);
  else if(sk){const i=sk.dataset.skip,n=all.get(i)?.lost;put(i,c=>c&&slim({...c,lost:0,full:0})).then(()=>toast('Left out',()=>put(i,c=>c&&{...c,lost:n}),i),()=>{})}
  else if(c)pickDay(c.dataset.copy)};

/* where they were, for when the phone drops the page and opens it again */
const fields=()=>({note:$('enote').value,plate:$('eplate').value,day:$('eday').value,time:$('etime').value,gas:$('egas').value,link:$('elink').value});
const saveView=()=>store.set('audit-view',{t:Date.now(),y:viewY??scrollY,filter,dayF,aside,last,q:$('q').value,shownDays,sel:sel&&[...sel],ed,f:fields()});
let viewT=0;addEventListener('scroll',()=>{clearTimeout(viewT);viewT=setTimeout(saveView,300)},{passive:true});addEventListener('pagehide',saveView);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveView();else clock(),load().then(draw,()=>{})});

(async()=>{
  const home=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  $('inst').hidden=home||!/iPhone|iPad|iPod/.test(navigator.userAgent);
  draft=back({...blank(),...store.get('audit-draft',{})});draft.pics=(draft.pics||[]).filter(okId);draft.status=statusOf(draft);draft.gas=gasOf(draft);draft.did=didOf(draft).map(a=>a[0]);draft.tags={...draft.tags};draft.clips={...draft.clips};
  const v=store.get('audit-view',null),fresh=v&&Date.now()-v.t<36e5;
  if(fresh){filter=Array.isArray(v.filter)?v.filter:v.filter&&v.filter!=='all'?[v.filter]:[];$('q').value=v.q||'';dayF=okDay(v.dayF)?v.dayF:'';if(v.aside&&clean(v.q))aside={filter:Array.isArray(v.aside.filter)?v.aside.filter:[],dayF:okDay(v.aside.dayF)?v.aside.dayF:''};else find();shownDays=v.shownDays||30;sel=Array.isArray(v.sel)?new Set(v.sel):null;viewY=v.y||null;if(Array.isArray(v.last?.ids)&&['Copied','Plate copied'].includes(v.last.t))last=v.last}
  form();draw();recDraw();
  try{await load()}catch{say("This phone won't let the app save. Private browsing does that. Open it from the home screen icon.");return}
  // the app was closed while these were loading
  const cut=[...all.values()].filter(e=>e.adding);if(cut.length)await put(cut.map(e=>[e.id,c=>c&&slim({...c,lost:(c.lost||0)+(c.adding||0),adding:0})])).catch(()=>{});
  if(fresh&&v.ed?.from&&all.has(v.ed.id)&&v.f){const x=back(v.ed);x.lost+=v.ed.from.adding||0;openEd({...x,status:statusOf(v.ed),from:all.get(v.ed.id)});$('enote').value=v.f.note;$('eplate').value=v.f.plate;$('eday').value=v.f.day;$('etime').value=v.f.time;$('elink').value=v.f.link;if(v.f.gas!=null)$('egas').value=v.f.gas;grow($('enote'));edKeep()}
  draw();await recBack().catch(()=>{});sweep().catch(()=>{});
  navigator.serviceWorker?.register('sw.js').catch(()=>{});
})();
}
