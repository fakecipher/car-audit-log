'use strict';
{
// Everything lives in this phone's own storage (IndexedDB). The page has no server to send it to,
// and its security policy (connect-src 'none') stops it from sending anything.
// key, emoji, name, tone, keys it can't stand beside
const ST=[['good','👍','Good','ok',['nogood','notready']],['look','👀','Needs a look','info',[]],['needs','🧰','Needs something','warn',[]],
['notready','⏳','Not ready','warn',['good']],['damage','💥','Damage','bad',[]],['shop','🔧','Shop','warn',[]],['nogood','👎','No good','bad',['good']]];
// what was done to the car: key, emoji, name
const AC=[['audit','📋','Audit'],['clean','🧽','Cleaning'],['boost','🔋','Battery boost'],['batt','🪫','Battery changed'],
['fill','💨','Tire filled'],['tire','🛞','Tire changed'],['bumper','🔨','Bumper fix'],['toshop','🛠️','Took to shop'],['fetch','🚗','Vehicle retrieved']], TAG={in:'Interior',ex:'Exterior'};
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
// 'ready' (Member ready) was merged into Good
const statusOf=e=>ST.filter(s=>Array.isArray(e.status)&&(e.status.includes(s[0])||s[0]==='good'&&e.status.includes('ready'))).map(s=>s[0]);
const stOf=e=>{const k=statusOf(e);return ST.filter(s=>k.includes(s[0]))};
// optional extras, on older cars all empty: gas (digits), did (action keys), tags (photo id to in or ex)
const didOf=e=>AC.filter(a=>Array.isArray(e.did)&&e.did.includes(a[0])), gasOf=e=>String(e.gas??'').replace(/\D/g,'').slice(0,12), tagOf=(e,id)=>{const t=e.tags?.[id];return Object.hasOwn(TAG,t)?t:''};
// "2 interior, 1 exterior", empty when no photo has a label
const tagN=e=>{const n=k=>(e.pics||[]).filter(i=>tagOf(e,i)===k).length,o=n('');return n('in')||n('ex')?[n('in')&&n('in')+' interior',n('ex')&&n('ex')+' exterior',o&&o+' other'].filter(Boolean).join(', '):''};
const flip=(list,k)=>list.includes(k)?list.filter(x=>x!==k):[...list.filter(x=>!ST.find(s=>s[0]===k)[4].includes(x)),k];
const web=u=>{try{const x=new URL(u);return x.protocol==='https:'?x:null}catch{return null}};

let db=null, all=new Map(), kv={links:{},backup:0}, ready=false, filter=[], shownDays=30, sel=null, undoFn=null, toastT=0, picTarget=null;
const blank=()=>({plate:'',gas:'',did:[],tags:{},status:[],note:'',timeOpen:false,day:'',time:'',pics:[]});
let draft=blank(), ed=null;

/* storage: entries by id, pics by id ({type, full, thumb} as bytes), kv for settings */
const openDb=()=>new Promise((ok,no)=>{const r=indexedDB.open('car-audit-log',1);r.onupgradeneeded=()=>{for(const s of['entries','pics','kv'])r.result.createObjectStore(s)};r.onsuccess=()=>{db=r.result;db.onclose=()=>{db=null};ok()};r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked'))});
const tx=async(names,mode,fn)=>{if(!db)await openDb();return new Promise((ok,no)=>{const t=db.transaction(names,mode),v=fn(t);t.oncomplete=()=>ok(v?.result);t.onerror=t.onabort=()=>no(t.error||new Error('storage'))})};
const read=(s,k)=>tx(s,'readonly',t=>t.objectStore(s).get(k)), readAll=s=>tx(s,'readonly',t=>t.objectStore(s).getAll()), keysOf=s=>tx(s,'readonly',t=>t.objectStore(s).getAllKeys());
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
const slim=e=>{for(const k of['adding','lost','full','copied'])if(!e[k])delete e[k];
  if(!e.gas)delete e.gas;if(!e.did?.length)delete e.did;const t=(e.pics||[]).filter(i=>tagOf(e,i)).map(i=>[i,tagOf(e,i)]);if(t.length)e.tags=Object.fromEntries(t);else delete e.tags;return e};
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
const usedPics=()=>new Set([...[...all.values()].flatMap(e=>e.pics||[]),...draft.pics,...(ed?.pics||[]),...(ed?.from?.pics||[])]);
const dropPics=ids=>tx('pics','readwrite',t=>ids.forEach(i=>t.objectStore('pics').delete(i))).catch(()=>{});
// delete pictures nothing points at, once undo has passed
const tidy=ids=>{if(ids?.length)setTimeout(()=>{const u=usedPics(),x=ids.filter(i=>okId(i)&&!u.has(i));if(x.length)dropPics(x)},15000)};
const sweep=async()=>{const u=usedPics(),x=(await keysOf('pics')).filter(i=>!u.has(i)&&parseInt(i.slice(1,9),36)<Date.now()-864e5);if(x.length)dropPics(x)};

/* list */
const picHTML=(id,plain,tag)=>{if(!okId(id))return'';const c=tag?`<small>${TAG[tag]}</small>`:'',i=`<img alt="" data-p="${id}">${c}`,k='pic'+(tag?' lb':'');return plain?`<span class="${k}">${i}</span>`:`<button type="button" class="${k}" data-pic="${id}" aria-label="Open ${tag?TAG[tag].toLowerCase()+' ':''}photo">${i}</button>`};
const carLink=p=>{const u=kv.links.cars?.[p];return web(u)?u:''};
const goTo=p=>{const u=carLink(p),s=kv.links.search;if(u)return[u,false];if(!web(s))return null;return s.includes('{plate}')?[s.replaceAll('{plate}',encodeURIComponent(p)),false]:[s,true]};
const tagHTML=e=>{const p=clean(e.plate),g=!sel&&p&&goTo(p);const tag=`<span class="tag">${esc(e.plate)}</span>${!sel&&p?`<button type="button" class="pb" data-plate-copy="${esc(e.id)}" aria-label="Copy plate ${esc(e.plate)}" title="Copy plate"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"></rect><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"></path></svg></button>`:''}`;if(!g)return tag;
  return tag+`<a class="pb" target="_blank" rel="noopener noreferrer" href="${esc(g[0])}" aria-label="${esc(e.plate)}, ${g[1]?'open the search page':'open the car'}">${ic('go')}</a>`};
const it=o=>o.lost===1?'it':'them', lostN=o=>o.lost===1?'1 photo':o.lost+' photos';
const rowHTML=e=>{const t=sel?'label':'div';return`<${t} class="row${sel?' sel':''}">${sel?`<input type="checkbox" data-sel="${esc(e.id)}"${sel.has(e.id)?' checked':''} aria-label="Pick ${esc(e.plate)}">`:''}<div class="id">${tagHTML(e)}<time>${fmtT(e.time)}${e.copied?', copied':''}</time></div>${sel?'':`<button type="button" class="edit" data-edit="${esc(e.id)}" aria-label="Edit ${esc(e.plate)}">${ic('edit')}</button>`}<div class="chips">${stOf(e).map(s=>`<span class="chip ${s[3]}">${s[1]} ${s[2]}</span>`).join('')}${didOf(e).map(a=>`<span class="chip done">${a[1]} ${a[2]}</span>`).join('')}</div>${gasOf(e)?`<p class="gas">Gas card ${gasOf(e)}</p>`:''}${e.note?`<p class="note">${esc(e.note)}</p>`:''}${e.pics?.length||e.adding?`<div class="pics">${(e.pics||[]).map(p=>picHTML(p,sel,tagOf(e,p))).join('')}${e.adding?`<span class="pic">Adding ${e.adding}</span>`:''}</div>`:''}${e.lost?`<div class="gone"><p>${lostN(e)} couldn't be added${e.full?', this phone is out of space':''}.</p>${sel?'':`<button type="button" data-again="${esc(e.id)}" data-tag="in">Add interior</button><button type="button" data-again="${esc(e.id)}" data-tag="ex">Add exterior</button><button type="button" data-skip="${esc(e.id)}">Leave ${it(e)} out</button>`}</div>`:''}</${t}>`};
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
  const nt=list.filter(e=>e.day===td).length;$('today').textContent=longD(td)+(nt?`, ${nt} ${nt===1?'car':'cars'}`:'');
  const hit=hits(list),days=[...new Set(hit.map(e=>e.day))],show=q?days:days.slice(0,shownDays);
  $('older').hidden=days.length<=show.length;seen.disconnect();
  $('list').innerHTML=show.length?show.map(d=>{const r=hit.filter(e=>e.day===d);
    return`<section><div class="day"><h2>${esc(fmtD(d))}</h2><p>${r.length} ${r.length===1?'car':'cars'}</p>${sel?'':`<button type="button" data-copy="${esc(d)}">Pick and copy</button>`}</div>${r.map(rowHTML).join('')}</section>`}).join('')
    :`<p class="empty">${!ready?'Opening your log':q?'No car with '+esc(q)+' in the plate'+(filter.length||dayF?' for these filters.':', on any day.'):list.length?'No cars match these filters.':'No cars yet. Type a plate above, pick a status, then tap Save.'}</p>`;
  hydrate($('list'));hydrate($('pics'));
  $('where').textContent='This app keeps your log on this phone. Last backup exported: '+(kv.backup?fmtD(dayOf(new Date(kv.backup))).toLowerCase().replace(/^\w{3},.*/,()=>longD(dayOf(new Date(kv.backup)))):'never')+'.';
  // a week of cars that no backup holds
  const news=list.filter(e=>(e.updated||0)>kv.backup),since=news.length?Math.max(kv.backup||0,kv.backup?0:Math.min(...news.map(e=>e.created||e.updated))):0,late=since&&Date.now()-since>6048e5;
  $('nudge').hidden=!ready||sel||!late||store.get('audit-later',0)>Date.now();if(late)$('nudget').textContent=kv.backup?`You last exported a backup ${Math.floor((Date.now()-kv.backup)/864e5)} days ago.`:'You have no backup yet.';
  bar(list);hint(list);if(viewY!=null&&ready){scrollTo(0,viewY);viewY=null}};
const hint=(list=rows())=>{if(draft.lost&&draft.ask){$('hint').textContent=`${draft.lost===1?'A photo is':'Some photos are'} missing. Save without ${it(draft)}, or add ${it(draft)} again?`;return}const p=clean(draft.plate),e=p&&list.find(x=>clean(x.plate)===p);
  $('hint').textContent=e?`Already logged, ${fmtD(e.day)}${e.time?' at '+fmtT(e.time):''}: ${stOf(e).map(s=>s[2].toLowerCase()).join(', ')}`:'Pick one or more, then Save.'};

/* statuses */
$('sts').innerHTML=$('ests').innerHTML=ST.map(s=>`<button type="button" class="st ${s[3]}" data-s="${s[0]}" aria-pressed="false"><b aria-hidden="true">${s[1]}</b>${s[2]}</button>`).join('');
$('acs').innerHTML=$('eacs').innerHTML=AC.map(a=>`<button type="button" class="st info" data-s="${a[0]}" aria-pressed="false"><b aria-hidden="true">${a[1]}</b>${a[2]}</button>`).join('');
const stDraw=(el,k)=>el.querySelectorAll('.st').forEach(b=>b.setAttribute('aria-pressed',k.includes(b.dataset.s)));

/* add form */
// a photo still loading is stored as a count, so if the phone drops the page it comes back as one that didn't make it
const keepOk=(id,ok)=>{$(id).hidden=ok};
const isBlank=o=>!o.plate.trim()&&!o.note.trim()&&!o.gas&&!o.did.length&&!o.status.length&&!o.pics.length&&!o.timeOpen&&!o.up&&!o.lost;
const saveDraft=()=>keepOk('keep',store.set('audit-draft',{...draft,ask:0,eid:0})||isBlank(draft));
const back=o=>({...o,lost:(o.lost||0)+(o.up||0),up:0,ask:0,eid:0});
const lostMsg=o=>`${lostN(o)} couldn't be added${o.full?', this phone is out of space':''}. Add ${it(o)} again, or save without ${it(o)}.`;
const thumbs=(el,o)=>{const up=(o.up||0)+(o.from?.adding||0);el.innerHTML=o.pics.map((id,i)=>`<div class="thumb">${picHTML(id,false,tagOf(o,id))}<svg class="pc" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-clip"/></svg><button type="button" data-rm="${i}" aria-label="Remove photo">${ic('x')}</button></div>`).join('')+(up?`<span class="pic">Adding ${up}</span>`:'')+(o.lost?`<p role="alert">${lostMsg(o)}</p>`:'');el.hidden=!o.pics.length&&!up&&!o.lost;hydrate(el)};
const saveL=(b,o,t)=>{b.textContent=o.lost&&o.ask?'Save without '+it(o):t};
const wait=()=>{$('save').classList.toggle('wait',!clean(draft.plate)||!draft.status.length);saveL($('save'),draft,'Save')};
// long plates shrink to fit the metal, long notes stretch the paper
const fit=()=>{const e=$('plate');e.style.fontSize='';let s=parseFloat(getComputedStyle(e).fontSize);while(s>16&&e.scrollWidth>e.clientWidth)e.style.fontSize=--s+'px'};
document.fonts?.ready.then(fit);addEventListener('resize',()=>fit());
const grow=e=>{e.style.height='auto';e.style.height=Math.min(240,Math.max(74,e.scrollHeight))+'px'};
// the time button shows what Save will store: the time right now, ticking, until another one is picked
const clock=()=>{const n=new Date(),c=draft.timeOpen&&okDay(draft.day),d=(c?'':'Now, ')+longD(c?draft.day:dayOf(n)),t=fmtT(c?draft.time:timeOf(n));
  if($('dayl').textContent!==d)$('dayl').textContent=d;if($('timel').textContent!==t)$('timel').textContent=t};
setInterval(clock,1000);
const form=()=>{if($('plate').value!==draft.plate)$('plate').value=draft.plate;if($('note').value!==draft.note)$('note').value=draft.note;if($('gas').value!==draft.gas)$('gas').value=draft.gas;fit();grow($('note'));
  stDraw($('sts'),draft.status);stDraw($('acs'),draft.did);$('timeb').setAttribute('aria-expanded',draft.timeOpen);$('when').hidden=!draft.timeOpen;$('day').value=draft.day;$('time').value=draft.time;
  clock();thumbs($('pics'),draft);wait();saveDraft()};
let undoId='';
const toast=(m,fn,id)=>{clearTimeout(toastT);undoFn=fn;undoId=id||'';$('tmsg').textContent=m;$('undo').hidden=!fn;$('toast').hidden=false;toastT=setTimeout(()=>$('toast').hidden=true,8000)};
let saving=false;const head=document.querySelector('.head');
// failed photos: the first tap asks, the next one saves without them
const mayGo=o=>{if(!o.lost||o.ask&&Date.now()-o.ask>600)return true;o.ask=o.ask||Date.now();return false};
// Save closes the car at once, with its own plate, notes and photos. One still loading lands in that car (see deliver), and the form is free for the next one
const quickRow=document.createElement('div'),quick=document.createElement('button');quickRow.className='acts';quickRow.hidden=true;quick.type='button';quickRow.append(quick);$('save').parentElement.after(quickRow);let quickId=null;const add=async()=>{const d=draft,no=t=>{$('hint').textContent=t};if(saving)return;
  if(!clean(d.plate)){no('Type the plate first.');$('plate').focus();return}
  if(!d.status.length)return no('Pick at least one status first.');
  document.activeElement?.blur();if(!mayGo(d)){form();hint();return}
  const n=new Date(),id=newId('e'),p=clean(d.plate),custom=d.timeOpen&&okDay(d.day);saving=head.inert=true;protect();
  try{await lock(async()=>{await write(id,slim({plate:p,status:ST.map(s=>s[0]).filter(k=>d.status.includes(k)),note:d.note.trim(),gas:gasOf(d),did:didOf(d).map(a=>a[0]),tags:d.tags,day:custom?d.day:dayOf(n),time:custom?d.time:timeOf(n),pics:d.pics,adding:d.up,created:+n,updated:+n}));d.eid=id;d.lost=d.ask=0})}
  catch{scrollTo(0,0);return}finally{saving=head.inert=false}
  draft=blank();form();$('q').value='';filter=[];dayF='';aside=null;draw();
  quickId=id;quick.textContent='Copy audit ('+p+')';quickRow.hidden=false;toast(p+' saved',async()=>{
    // the next car is already started: keep both, and open the saved one to change or delete
    if(!isBlank(draft)){if(editId(id))$('ednote').textContent=`You already started the next car, so ${p} stays saved. Change it or delete it here.`;return}
    draft=d;form();
    try{await lock(async()=>{const c=all.get(id);await write(id,null);d.eid=0;if(c){d.pics=c.pics||[];d.tags={...d.tags,...c.tags};d.lost=(c.lost||0)+Math.max(0,(c.adding||0)-(d.up||0));d.full=c.full}})}catch{draft=blank()}
    form();hint();tidy(d.pics)},id)};

/* photos on their way in: each belongs to the car it was picked for (o), in the form, the edit window or the log */
const late=[];
const landed=async(id,r)=>{const c=all.get(id);if(!c){late.push([id,r]);if(r.id)tidy([r.id]);return}
  const v=slim({...c,pics:r.id?[...(c.pics||[]),r.id]:c.pics||[],tags:{...c.tags,...(r.id&&{[r.id]:r.tag})},adding:Math.max(0,(c.adding||0)-1),lost:(c.lost||0)+(r.id?0:1),full:c.full||r.full,updated:Date.now()});
  try{await write(id,v)}catch{all.set(id,slim({...c,adding:Math.max(0,(c.adding||0)-1),lost:(c.lost||0)+1,full:1}));r={full:1};draw()}
  if(ed?.from?.id===id){ed.from=all.get(id);if(r.id){ed.pics=[...ed.pics,r.id];ed.tags={...ed.tags,[r.id]:r.tag}}else{ed.lost=(ed.lost||0)+1;ed.full=ed.full||r.full}edNew()}
  if(!r.id)lostSay(id)};
const lostSay=id=>{if(!$('toast').hidden&&undoFn&&undoId!==id){setTimeout(lostSay,1000,id);return}const c=all.get(id);if(c?.lost)toast(`${c.plate} is missing ${lostN(c)}`,$('toast').hidden?null:undoFn,id)};
const back2=o=>{if(o===draft){form();hint()}else if(o===ed)edNew()};
const deliver=async(o,r)=>{o.up--;
  if(o.eid){if(r.id)o.got?.push(r.id);else if(o.got)o.fails++;return landed(o.eid,r)}
  if(o!==draft&&o!==ed){if(r.id)tidy([r.id]);return}
  if(r.id){o.pics=[...o.pics,r.id];o.tags={...o.tags,[r.id]:r.tag}}else{o.lost=(o.lost||0)+1;o.full=o.full||r.full}back2(o)};
// a deleted car that comes back also gets what landed meanwhile
const revive=o=>lock(async()=>{await write(o.id,{...o,updated:Date.now()});for(let i=0;i<late.length;)late[i][0]===o.id?await landed(...late.splice(i,1)[0]):i++});
$('plate').oninput=e=>{draft.plate=e.target.value.toUpperCase();fit();saveDraft();wait();hint()};
$('plate').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
$('note').oninput=e=>{draft.note=e.target.value;grow(e.target);saveDraft()};
$('enote').oninput=e=>grow(e.target);
$('gas').oninput=e=>{e.target.value=draft.gas=gasOf({gas:e.target.value});saveDraft()};$('egas').oninput=e=>{e.target.value=gasOf({gas:e.target.value})};
const did=(o,k)=>o.did.includes(k)?o.did.filter(x=>x!==k):[...o.did,k];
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
  for(const f of files){let r;try{r={id:await savePic(f),tag}}catch(x){r={full:x?.name==='QuotaExceededError'?1:0}}await lock(()=>deliver(o,r)).catch(()=>{})}};
const picClick=(e,o,re)=>{const r=e.target.closest('[data-rm]');if(r){const i=+r.dataset.rm,id=o.pics[i];o.pics=o.pics.filter((_,j)=>j!==i);if(o===draft)tidy([id]);re()}};
$('pics').onclick=e=>picClick(e,draft,form);$('epics').onclick=e=>picClick(e,ed,edNew);
document.addEventListener('click',e=>{const p=e.target.closest('[data-pic]');if(p)picUrl(p.dataset.pic,'full').then(u=>{$('bigi').src=u;$('big').showModal()},()=>{})});
$('bigx').onclick=()=>$('big').close();
$('big').onclose=()=>{for(const[k,u]of urls)if(k.endsWith('full')){URL.revokeObjectURL(u);urls.delete(k)}};

/* edit */
let edSaving=false;
const edDraw=()=>{stDraw($('ests'),ed.status);stDraw($('eacs'),ed.did);thumbs($('epics'),ed);saveL($('esave'),ed,'Save changes');$('emsg').textContent=''};
// every change in the edit window is stored right away, for when the phone drops the page
const edKeep=()=>{if(ed)keepOk('ekeep',saveView())}, edNew=()=>{edDraw();edKeep()};
const openEd=x=>{ed=x;x.did=didOf(x).map(a=>a[0]);x.tags={...x.tags};$('eplate').value=x.plate;$('enote').value=x.note||'';$('egas').value=gasOf(x);$('eday').value=x.day;$('etime').value=x.time||'';$('elink').value=carLink(clean(x.plate));$('elink').parentElement.hidden=!$('elink').value;$('emsg').textContent=$('ednote').textContent='';keepOk('ekeep',true);edDraw();if(!$('ed').open)$('ed').showModal();grow($('enote'))};
const editId=id=>{const x=all.get(id);if(x)openEd({...x,status:statusOf(x),pics:[...(x.pics||[])],from:x});return!!x};
$('ests').onclick=e=>{const b=e.target.closest('[data-s]');if(b){ed.status=flip(ed.status,b.dataset.s);edNew()}};
$('eacs').onclick=e=>{const b=e.target.closest('[data-s]');if(b){ed.did=did(ed,b.dataset.s);edNew()}};
$('ecancel').onclick=()=>$('ed').close();
$('ed').onclose=()=>{const x=ed;ed=null;if(x)tidy(x.pics);saveView()};
const badLink=u=>{if(!u)return'';const x=web(u),h=web(kv.links.search);return!x?'That link needs to start with https://':h&&x.host!==h.host?"That link isn't on your work page's site.":h&&x.href===h.href?'That is the search page. Open the car first, then copy its address.':''};
const sameCar=(a,b)=>['plate','day'].every(k=>a[k]===b[k])&&(a.note||'').trim()===(b.note||'').trim()&&(a.time||'')===(b.time||'')&&String(statusOf(a))===String(statusOf(b))&&String(a.pics||[])===String(b.pics||[])&&gasOf(a)===gasOf(b)&&String(didOf(a))===String(didOf(b))&&(a.pics||[]).every(i=>tagOf(a,i)===tagOf(b,i));
const edSave=async()=>{const x=ed;if(!x||edSaving)return;const p=clean($('eplate').value),day=$('eday').value,time=$('etime').value,lk=$('elink').value.trim();
  const bad=!p?'Type the plate.':!x.status.length?'Pick at least one status.':!okDay(day)?'Pick a date.':badLink(lk);
  if(bad){edDraw();$('emsg').textContent=bad;return}
  document.activeElement?.blur();if(!mayGo(x)){edNew();return}
  let o;edSaving=$('edf').inert=true;
  try{const was=x.from.plate;if(lk!==carLink(p)&&(lk||p===clean(was))){const cars={...kv.links.cars};if(lk)cars[p]=lk;else delete cars[p];await setKv('links',{...kv.links,cars})}
    await lock(async()=>{o=all.get(x.from.id)||x.from;const v=slim({...o,plate:p,status:ST.map(s=>s[0]).filter(k=>x.status.includes(k)),note:$('enote').value.trim(),gas:gasOf({gas:$('egas').value}),did:didOf(x).map(a=>a[0]),day,time,pics:x.pics,tags:x.tags,adding:(o.adding||0)+(x.up||0),lost:0,full:0,updated:Date.now()});
      // the report someone has is out of date now, so the next pick takes this car again
      if(x.up||!sameCar(o,v))delete v.copied;await write(o.id,v);x.eid=o.id;x.had=v.pics;x.got=[];x.fails=0})}
  catch{edDraw();$('emsg').textContent=$('net').textContent;return}finally{edSaving=$('edf').inert=false}
  $('ed').close();tidy(o.pics);
  // undo puts the old car back, keeps photos that belong to it, and drops the ones this edit was adding
  toast(p+' updated',()=>put(o.id,c=>{x.eid=0;tidy(x.got);return c&&slim({...o,pics:[...(o.pics||[]),...(c.pics||[]).filter(i=>!x.had.includes(i)&&!x.got.includes(i))],tags:{...c.tags,...o.tags},adding:Math.max(0,(c.adding||0)-x.up),lost:(o.lost||0)+Math.max(0,(c.lost||0)-x.fails),updated:Date.now()})}),o.id)};
$('edf').onsubmit=e=>{e.preventDefault();edSave()};
$('edf').addEventListener('input',edKeep);
$('edel').onclick=async()=>{let o;try{await lock(async()=>{o=all.get(ed.from.id)||ed.from;await write(o.id,null)})}catch{return}$('ed').close();tidy(o.pics);toast(o.plate+' deleted',()=>revive(o),o.id)};

/* pick and copy */
const picked=(list=rows())=>sel?list.filter(e=>sel.has(e.id)).reverse():[];
const scope=(list=rows())=>{const h=hits(list);if(clean($('q').value))return h;const d=[...new Set(h.filter(e=>sel.has(e.id)).map(e=>e.day))],one=d.length?d:[h[0]?.day];return h.filter(e=>one.includes(e.day))};
const bar=list=>{$('sbar').hidden=!sel;if(!sel)return;const p=picked(list),sc=scope(list),vis=hits(list),hid=p.filter(e=>!vis.includes(e)).length,on=!!sc.length&&sc.every(e=>sel.has(e.id));
  $('sall').dataset.s=on?'all':p.length?'some':'none';$('sallt').textContent=on?'Clear all':'Select all';
  $('scount').textContent=p.length?(hid?`${p.length} picked, ${hid} hidden`:`${p.length} of ${sc.length} picked`):'Tap cars to pick';$('sct').disabled=$('scr').disabled=!p.length;
  // new: not copied yet. The rest went out in an earlier copy
  const old=p.filter(e=>e.copied).length;$('snew').textContent=!p.length?'':!old?'all new':old===p.length?'all copied before':`${p.length-old} new, ${old} copied before`};
// lines under the car: what was done, gas card, labeled photos, note. Empty ones are left out
const under=e=>[didOf(e).length&&'Done: '+didOf(e).map(a=>a[1]+' '+a[2]).join('  '),gasOf(e)&&'Gas card: '+gasOf(e),tagN(e)&&'Photos: '+tagN(e),e.note].filter(Boolean);
const textOf=list=>{const days=[...new Set(list.map(e=>e.day))],gap=list.some(e=>under(e).length)?'\n\n':'\n';
  return days.map(d=>`Car audits, ${longD(d)}\n\n`+list.filter(e=>e.day===d).map(e=>`${e.plate}  ${hasT(e.time)?fmtT(e.time)+'  ':''}${stOf(e).map(s=>s[1]+' '+s[2]).join('  ')}${under(e).map(x=>'\n'+x).join('')}`).join(gap)).join('\n\n')};
const mark=list=>put(list.map(e=>[e.id,c=>c&&{...c,copied:Date.now()}])).catch(()=>{});
const pickDay=d=>{const r=hits(rows()).filter(e=>e.day===d),fresh=r.filter(e=>!e.copied);sel=new Set((fresh.length?fresh:r).map(e=>e.id));$('toast').hidden=true;draw()};
$('list').onchange=e=>{const i=e.target.dataset.sel;if(i&&sel){e.target.checked?sel.add(i):sel.delete(i);bar(rows())}};
$('sall').onclick=()=>{const sc=scope();if(sc.length&&sc.every(e=>sel.has(e.id)))sel.clear();else sc.forEach(e=>sel.add(e.id));draw()};$('sx').onclick=()=>{sel=null;draw()};
quick.onclick=()=>{const id=quickId,e=all.get(id);if(!e){quickRow.hidden=true;toast('Audit no longer in log');return}const t=textOf([e]),no=()=>{shOpen('Text','Press and hold the text to copy it.');$('shtext').value=t;$('shtext').hidden=false};try{navigator.clipboard.writeText(t).then(()=>{mark([e]);if(quickId===id)quick.textContent='Copy audit ('+e.plate+') ✓ Copied';draw()},no)}catch{no()}};$('sct').onclick=()=>{const p=picked(),t=textOf(p);
  const no=()=>{shOpen('Text','Press and hold the text to copy it.');$('shtext').value=t;$('shtext').hidden=false};
  try{navigator.clipboard.writeText(t).then(()=>{sel=null;mark(p);toast('Text copied')},no)}catch{no()}};

let sheet=null, shRun=0;const shUrls=[];
const shOpen=(h,m)=>{$('shh').textContent=h;$('shm').textContent=m;$('shw').hidden=$('shl').hidden=$('shb').hidden=$('shtext').hidden=true;$('shl').replaceChildren();shUrls.splice(0).forEach(u=>URL.revokeObjectURL(u));if(!$('sh').open)$('sh').showModal()};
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
    if(e.note)rows.push({h:8},...text(e.note,`400 44px ${SANS}`,'#141619',60));
    const im=[];for(const id of e.pics||[])try{if(!okId(id))throw 0;const b=await loadPic(id);im.push([id,b.width/b.height]);b.close?.()}catch{bad.set(e.id,(bad.get(e.id)||0)+1)}
    // still loading, or never made it: this report doesn't have them either
    const no=(e.adding||0)+(e.lost||0);if(no)bad.set(e.id,(bad.get(e.id)||0)+no);
    if(im.length)rows.push({h:16});
    // interior first, then exterior, then photos with no label
    for(const k of['in','ex','']){const im2=im.filter(x=>tagOf(e,x[0])===k);if(k&&im2.length)rows.push({h:56,keep:880,s:TAG[k],font:`600 38px ${SANS}`,color:'#4d545e'});
    for(let i=0;i<im2.length;){const two=im2.slice(i,i===0&&im2.length%2?1:i+2),h=Math.min(im2.length>1?760:860,(IN-G*(two.length-1))/two.reduce((a,b)=>a+b[1],0));let x=P;
      rows.push({h:h+G,im:two.map(([id,r])=>{const o=[id,x,r*h,h];x+=r*h+G;return o})});i+=two.length}}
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
      for(const[id,X,w,h]of r.im||[]){const b=await loadPic(id);x.drawImage(b,X,r.y,w,h);b.close?.()}}
    const blob=t=>new Promise((r,j)=>c.toBlob(b=>b?r(b):j(),t,.88));out.push({png:await blob('image/png'),jpg:await blob('image/jpeg')});c.width=c.height=0}
  return{out,bad}};
const copyName=()=>{const n=sheet.png.length;$('shc').textContent=n>1?`Copy ${sheet.at+1} of ${n}`:'Copy picture'};
$('scr').onclick=async()=>{const p=picked(),run=++shRun;sheet=null;shOpen('Full report','Putting the report together');
  try{const{out,bad}=await makeReport(p),miss=[...bad.values()].reduce((a,b)=>a+b,0),pl=p.filter(e=>bad.has(e.id)).map(e=>e.plate);if(run!==shRun||!$('sh').open)return;const n=out.length;
    sheet={files:out.map((o,i)=>new File([o.jpg],`car-audit-report-${p[0].day}${n>1?'-'+(i+1):''}.jpg`,{type:'image/jpeg'})),png:out.map(o=>o.png),at:0,list:p.filter(e=>!bad.has(e.id)),miss};copyName();
    $('shw').hidden=!miss;$('shw').textContent=miss?`${miss===1?'1 photo is':miss+' photos are'} missing from this report: ${pl.slice(0,3).join(', ')}${pl.length>3?` and ${pl.length-3} more`:''}. ${pl.length===1?"That car won't":"Those cars won't"} be marked as copied.`:'';
    out.forEach((o,i)=>{const im=new Image(),u=URL.createObjectURL(o.jpg);shUrls.push(u);im.src=u;im.alt=n>1?`Report, picture ${i+1} of ${n}`:'Report with every picked car';$('shl').append(im)});$('shl').scrollTop=0;
    $('shl').hidden=$('shb').hidden=false;const can=canSend(sheet.files);$('shs').hidden=!can;$('shb').style.gridTemplateColumns=can?'':'1fr';
    $('shm').textContent=(n>1?`${p.length} cars in ${n} pictures, so the text stays easy to read.${can?' Share sends them all together.':''}`:`${p.length===1?'1 car':'All '+p.length+' cars'} in one picture. You can also press and hold it to copy.`)}
  catch{if(run===shRun)$('shm').textContent="Couldn't put the report together. Try fewer cars, or use Copy text."}};
// sent: the window and the picker close by themselves
const shDone=(s,t)=>{if(s!==sheet)return mark(s.list);$('sh').close();sel=null;mark(s.list);toast(t+(s.miss?` without ${s.miss===1?'1 photo':s.miss+' photos'}`:''))};
$('shc').onclick=()=>{const s=sheet,no=()=>$('shm').textContent="This phone didn't allow copying. Press and hold the picture instead.";
  try{navigator.clipboard.write([new ClipboardItem({'image/png':s.png[s.at]})]).then(()=>{if(s!==sheet)return;const n=s.png.length,k=s.at+1;if(k<n){s.at=k;copyName();$('shm').textContent=`Picture ${k} of ${n} copied. Paste it, then come back and copy ${k+1} of ${n}.`;$('shl').children[k]?.scrollIntoView({block:'nearest'});return}
    shDone(s,'Report copied')},no)}catch{no()}};
$('shs').onclick=()=>{const s=sheet;navigator.share({files:s.files}).then(()=>{shDone(s,'Report shared')},e=>{$('shm').textContent=e?.name==='AbortError'?'Not shared.':"Couldn't share from here. Press and hold the picture instead."})};
$('shx').onclick=()=>$('sh').close();$('sh').onclose=()=>{shRun++};

/* backup: one JSON record per line, photos as base64 */
const b64=buf=>{const u=new Uint8Array(buf);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const unb64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u.buffer};
let bkFile=null;
const bkSay=t=>$('bkmsg').textContent=t;
// Made ahead, so one tap on Save backup opens the phone's share screen right away.
const makeBackup=async()=>{bkFile=null;$('bks').disabled=true;$('bksz').textContent='Getting it ready';
  try{await load();const parts=[JSON.stringify({app:'car-audit-log',v:1,made:Date.now(),links:kv.links})+'\n'],need=new Set();let miss=0;
    for(const e of all.values()){parts.push(JSON.stringify({e})+'\n');(e.pics||[]).forEach(i=>need.add(i))}
    for(const i of need){const p=await read('pics',i);if(p)parts.push(new Blob([JSON.stringify({p:i,type:p.type,full:b64(p.full),thumb:p.thumb?b64(p.thumb):''})+'\n']));else miss++}
    parts.push(JSON.stringify({end:all.size})+'\n');
    const name='car-audit-backup-'+dayOf(new Date()),f=new File(parts,name+'.json',{type:'application/json'}),t=new File(parts,name+'.txt',{type:'text/plain'});
    bkFile=!canSend(f)&&canSend(t)?t:f;const n=need.size-miss;$('bks').disabled=!all.size;
    $('bksz').textContent=all.size?`${all.size} ${all.size===1?'car':'cars'} and ${n} ${n===1?'photo':'photos'}, ${Math.max(.1,bkFile.size/1048576).toFixed(1)} MB.${miss?` ${miss} photos are missing.`:''}`:'Nothing to back up yet.'}
  catch{$('bksz').textContent="Couldn't make the backup. Close the app, open it and try again."}};
$('bks').onclick=()=>{if(!bkFile)return;const done=()=>{setKv('backup',Date.now()).then(draw,()=>{});bkSay('Backup exported. Open the Files app and check that it is under On My iPhone.')};
  if(canSend(bkFile))return navigator.share({files:[bkFile]}).then(done,e=>bkSay(e?.name==='AbortError'?'Not exported yet.':"Couldn't open the share screen. Try again."));
  const a=document.createElement('a');a.href=URL.createObjectURL(bkFile);a.download=bkFile.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);done()};
$('bkr').onclick=()=>{$('bkf').value='';$('bkf').click()};
$('bkf').onchange=async e=>{const f=e.target.files[0];if(!f)return;bkSay('Reading the backup');
  try{const L=(await f.text()).split('\n').filter(Boolean).map(x=>JSON.parse(x)),h=L[0],end=L.at(-1);
    if(h?.app!=='car-audit-log'||h.v!==1){bkSay("That isn't a backup from this app.");return}
    const es=L.filter(x=>x.e).map(x=>x.e.adding?slim({...x.e,lost:(x.e.lost||0)+x.e.adding,adding:0}):x.e).filter(x=>okId(x.id)&&okDay(x.day)&&typeof x.plate==='string');if(typeof end.end!=='number'||end.end!==L.filter(x=>x.e).length){bkSay('That backup file is cut off, so nothing was changed.');return}
    const ps=L.filter(x=>x.p&&okId(x.p)&&x.full).map(x=>({id:x.p,v:{type:/^image\/(jpeg|png|webp)$/.test(x.type)?x.type:'image/jpeg',full:unb64(x.full),thumb:x.thumb?unb64(x.thumb):null,made:Date.now()}})),have=new Set([...ps.map(x=>x.id),...await keysOf('pics')]),gone=es.map(e=>[e.plate,(e.pics||[]).filter(i=>!have.has(i)).length]).filter(x=>x[1]),gn=gone.reduce((a,x)=>a+x[1],0),fresh=es.filter(x=>!all.has(x.id)||(x.updated||0)>(all.get(x.id).updated||0));
    const links={...h.links,...kv.links,cars:{...h.links?.cars,...kv.links.cars}};
    await tx(['entries','pics','kv'],'readwrite',t=>{for(const x of ps)t.objectStore('pics').put(x.v,x.id);for(const x of fresh)t.objectStore('entries').put(x,x.id);t.objectStore('kv').put(links,'links')});
    protect();await load();draw();$('lk').value=kv.links.search||'';bkSay(`Loaded ${fresh.length} ${fresh.length===1?'car':'cars'}${gn?`, but ${gn===1?'1 photo is':gn+' photos are'} missing from that backup: ${gone.slice(0,3).map(x=>x[0]).join(', ')}${gone.length>3?` and ${gone.length-3} more`:''}`:', photos included'}.${es.length>fresh.length?` ${es.length-fresh.length} were already here.`:''}`);makeBackup()}
  catch(x){bkSay(x?.name==='QuotaExceededError'?'Not enough space on this phone, so nothing was changed.':"That file couldn't be read, so nothing was changed.")}};
$('nudgex').onclick=()=>{store.set('audit-later',Date.now()+864e5);draw()};$('nudgeb').onclick=()=>$('setb').click();
$('setb').onclick=async()=>{$('lk').value=kv.links.search||'';$('lkmsg').textContent='';bkSay('');$('set').showModal();makeBackup();
  const p=await navigator.storage?.persisted?.().catch(()=>null);$('prot').textContent=(p?'This phone has marked your log as protected from automatic clean-up. ':"This phone hasn't confirmed protection from automatic clean-up. ")+"Deleting the app from your home screen can erase it all."};
$('set').onclose=()=>{bkFile=null};
$('setx').onclick=async()=>{const u=$('lk').value.trim();if(u&&!web(u)){$('lkmsg').textContent='That address needs to start with https://';return}if(u!==(kv.links.search||''))try{await setKv('links',{...kv.links,search:u})}catch{return}$('set').close();draw()};

/* list controls */
$('seg').onclick=e=>{const b=e.target.closest('[data-f]');if(b){const f=b.dataset.f;filter=f==='all'?[]:filter.includes(f)?filter.filter(x=>x!==f):[...filter,f];draw()}};
$('q').oninput=()=>{find();draw()};$('dseg').onclick=e=>{const b=e.target.closest('[data-d]');if(b){dayF=b.dataset.d;draw()}};$('older').onclick=()=>{shownDays+=30;draw()};
$('undo').onclick=()=>{$('toast').hidden=true;const f=undoFn;undoFn=null;Promise.resolve(f?.()).catch(()=>{})};

$('list').addEventListener('click',e=>{const b=e.target.closest('[data-plate-copy]');if(!b)return;const item=all.get(b.dataset.plateCopy);if(!item)return;const t=item.plate,no=()=>{shOpen('Text','Press and hold the text to copy it.');$('shtext').value=t;$('shtext').hidden=false;};try{navigator.clipboard.writeText(t).then(()=>toast('Plate copied'),no).catch(no);}catch(_){no();}});$('list').onclick=e=>{const b=e.target.closest('[data-edit]'),c=e.target.closest('[data-copy]'),ag=e.target.closest('[data-again]'),sk=e.target.closest('[data-skip]');
  
  if(b)editId(b.dataset.edit);
  else if(ag)askPic({eid:ag.dataset.again},ag.dataset.tag);
  else if(sk){const i=sk.dataset.skip,n=all.get(i)?.lost;put(i,c=>c&&slim({...c,lost:0,full:0})).then(()=>toast('Left out',()=>put(i,c=>c&&{...c,lost:n}),i),()=>{})}
  else if(c)pickDay(c.dataset.copy)};

/* where they were, for when the phone drops the page and opens it again */
const fields=()=>({note:$('enote').value,plate:$('eplate').value,day:$('eday').value,time:$('etime').value,gas:$('egas').value,link:$('elink').value});
const saveView=()=>store.set('audit-view',{t:Date.now(),y:viewY??scrollY,filter,dayF,aside,q:$('q').value,shownDays,sel:sel&&[...sel],ed,f:fields()});
let viewT=0;addEventListener('scroll',()=>{clearTimeout(viewT);viewT=setTimeout(saveView,300)},{passive:true});addEventListener('pagehide',saveView);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveView();else clock(),load().then(draw,()=>{})});

(async()=>{
  const home=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  $('inst').hidden=home||!/iPhone|iPad|iPod/.test(navigator.userAgent);
  draft=back({...blank(),...store.get('audit-draft',{})});draft.pics=(draft.pics||[]).filter(okId);draft.status=statusOf(draft);draft.gas=gasOf(draft);draft.did=didOf(draft).map(a=>a[0]);draft.tags={...draft.tags};
  const v=store.get('audit-view',null),fresh=v&&Date.now()-v.t<36e5;
  if(fresh){filter=Array.isArray(v.filter)?v.filter:v.filter&&v.filter!=='all'?[v.filter]:[];$('q').value=v.q||'';dayF=okDay(v.dayF)?v.dayF:'';if(v.aside&&clean(v.q))aside={filter:Array.isArray(v.aside.filter)?v.aside.filter:[],dayF:okDay(v.aside.dayF)?v.aside.dayF:''};else find();shownDays=v.shownDays||30;sel=Array.isArray(v.sel)?new Set(v.sel):null;viewY=v.y||null}
  form();draw();
  try{await load()}catch{say("This phone won't let the app save. Private browsing does that. Open it from the home screen icon.");return}
  // the app was closed while these were loading
  const cut=[...all.values()].filter(e=>e.adding);if(cut.length)await put(cut.map(e=>[e.id,c=>c&&slim({...c,lost:(c.lost||0)+(c.adding||0),adding:0})])).catch(()=>{});
  if(fresh&&v.ed?.from&&all.has(v.ed.id)&&v.f){const x=back(v.ed);x.lost+=v.ed.from.adding||0;openEd({...x,status:statusOf(v.ed),from:all.get(v.ed.id)});$('enote').value=v.f.note;$('eplate').value=v.f.plate;$('eday').value=v.f.day;$('etime').value=v.f.time;$('elink').value=v.f.link;if(v.f.gas!=null)$('egas').value=v.f.gas;grow($('enote'));edKeep()}
  draw();sweep().catch(()=>{});
  navigator.serviceWorker?.register('sw.js').catch(()=>{});
})();
}
