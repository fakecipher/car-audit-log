'use strict';
{
// Everything lives in this phone's own storage (IndexedDB). The page has no server to send it to,
// and its security policy (connect-src 'none') stops it from sending anything.
// key, emoji, name, tone, keys it can't stand beside
const ST=[['good','👍','Good','ok',['nogood','notready']],['look','👀','Needs a look','info',[]],['damage','💥','Damage','bad',[]],
['needs','🧰','Needs something','warn',[]],['shop','🔧','Shop','warn',[]],['notready','⏳','Not ready','warn',['good']],['nogood','👎','No good','bad',['good']]];
const $=i=>document.getElementById(i), esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const ic=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`, two=n=>String(n).padStart(2,'0');
const clean=s=>String(s??'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const dayOf=d=>d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()), timeOf=d=>two(d.getHours())+':'+two(d.getMinutes());
const okDay=s=>/^\d{4}-\d\d-\d\d$/.test(s), okId=s=>typeof s==='string'&&/^[\w-]+$/.test(s);
const newId=k=>k+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const fmtT=t=>{if(!/^\d\d:\d\d/.test(t||''))return'No time';const[h,m]=t.split(':');return(h%12||12)+':'+m+(h<12?' AM':' PM')};
const longD=d=>{const[a,b,c]=d.split('-').map(Number);return new Date(a,b-1,c).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',...(a!==new Date().getFullYear()&&{year:'numeric'})})};
const fmtD=d=>{const n=new Date(),y=new Date(n.getFullYear(),n.getMonth(),n.getDate()-1);return d===dayOf(n)?'Today':d===dayOf(y)?'Yesterday':longD(d)};
// 'ready' (Member ready) was merged into Good
const statusOf=e=>ST.filter(s=>Array.isArray(e.status)&&(e.status.includes(s[0])||s[0]==='good'&&e.status.includes('ready'))).map(s=>s[0]);
const stOf=e=>{const k=statusOf(e);return ST.filter(s=>k.includes(s[0]))};
const flip=(list,k)=>list.includes(k)?list.filter(x=>x!==k):[...list.filter(x=>!ST.find(s=>s[0]===k)[4].includes(x)),k];
const web=u=>{try{const x=new URL(u);return x.protocol==='https:'?x:null}catch{return null}};

let db=null, all=new Map(), kv={links:{},backup:0}, ready=false, filter='all', shownDays=30, sel=null, undoFn=null, toastT=0, picTarget='add';
const blank=()=>({plate:'',status:[],note:'',timeOpen:false,day:'',time:'',pics:[]});
let draft=blank(), ed=null;

/* storage: entries by id, pics by id ({type, full, thumb} as bytes), kv for settings */
const openDb=()=>new Promise((ok,no)=>{const r=indexedDB.open('car-audit-log',1);r.onupgradeneeded=()=>{for(const s of['entries','pics','kv'])r.result.createObjectStore(s)};r.onsuccess=()=>{db=r.result;db.onclose=()=>{db=null};ok()};r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked'))});
const tx=async(names,mode,fn)=>{if(!db)await openDb();return new Promise((ok,no)=>{const t=db.transaction(names,mode),v=fn(t);t.oncomplete=()=>ok(v?.result);t.onerror=t.onabort=()=>no(t.error||new Error('storage'))})};
const read=(s,k)=>tx(s,'readonly',t=>t.objectStore(s).get(k)), readAll=s=>tx(s,'readonly',t=>t.objectStore(s).getAll()), keysOf=s=>tx(s,'readonly',t=>t.objectStore(s).getAllKeys());
const setKv=(k,v)=>{kv[k]=v;return tx('kv','readwrite',t=>{t.objectStore('kv').put(v,k)}).catch(fail)};
const load=async()=>{const[e,k,v]=await Promise.all([readAll('entries'),keysOf('kv'),readAll('kv')]);all=new Map(e.filter(x=>x&&okId(x.id)&&okDay(x.day)).map(x=>[x.id,x]));k.forEach((x,i)=>kv[x]=v[i]);ready=true};
const say=t=>{$('net').hidden=!t;$('net').textContent=t||''};
const fail=e=>{say(e?.name==='QuotaExceededError'?"This phone is out of space, so that didn't save. Free some space and try again.":"That didn't save on this phone. Close the app, open it again and retry.");throw e};
// v null deletes. Resolves once the phone has it.
const put=async(id,v)=>{const list=Array.isArray(id)?id:[[id,v]];
  await tx('entries','readwrite',t=>{const s=t.objectStore('entries');for(const[i,x]of list)x?s.put({...x,id:i},i):s.delete(i)}).catch(fail);
  for(const[i,x]of list)x?all.set(i,{...x,id:i}):all.delete(i);say('');draw()};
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
const picHTML=(id,plain)=>!okId(id)?'':plain?`<span class="pic"><img alt="" data-p="${id}"></span>`:`<button type="button" class="pic" data-pic="${id}" aria-label="Open photo"><img alt="" data-p="${id}"></button>`;
const carLink=p=>{const u=kv.links.cars?.[p];return web(u)?u:''};
const goTo=p=>{const u=carLink(p),s=kv.links.search;if(u)return[u,false];if(!web(s))return null;return s.includes('{plate}')?[s.replaceAll('{plate}',encodeURIComponent(p)),false]:[s,true]};
const tagHTML=e=>{const p=clean(e.plate),g=!sel&&p&&goTo(p);if(!g)return`<span class="tag">${esc(e.plate)}</span>`;
  return`<a class="tag${g[1]?' cp':''}" target="_blank" rel="noopener noreferrer" href="${esc(g[0])}"${g[1]?` data-cp="${esc(p)}"`:''} aria-label="${esc(e.plate)}, ${g[1]?'copy the plate and open the search page':'open the car'}">${esc(e.plate)}${ic(g[1]?'copy':'go')}</a>`};
const rowHTML=e=>{const t=sel?'label':'div';return`<${t} class="row${sel?' sel':''}">${sel?`<input type="checkbox" data-sel="${esc(e.id)}"${sel.has(e.id)?' checked':''} aria-label="Pick ${esc(e.plate)}">`:''}<div class="id">${tagHTML(e)}<time>${fmtT(e.time)}${e.copied?', copied':''}</time>${!sel&&kv.links.search&&!carLink(clean(e.plate))?`<button type="button" class="add" data-link="${esc(e.id)}">Add link</button>`:''}</div>${sel?'':`<button type="button" class="edit" data-edit="${esc(e.id)}" aria-label="Edit ${esc(e.plate)}">${ic('edit')}</button>`}<div class="chips">${stOf(e).map(s=>`<span class="chip ${s[3]}">${s[1]} ${s[2]}</span>`).join('')}</div>${e.note?`<p class="note">${esc(e.note)}</p>`:''}${e.pics?.length?`<div class="pics">${e.pics.map(p=>picHTML(p,sel)).join('')}</div>`:''}</${t}>`};
let segNow='', viewY=null;
const hits=list=>{const q=clean($('q').value);return list.filter(e=>(!q||clean(e.plate).includes(q))&&(filter==='all'||statusOf(e).includes(filter)))};
const draw=()=>{const list=rows(),q=clean($('q').value),td=dayOf(new Date());
  const used=ST.filter(s=>list.some(e=>statusOf(e).includes(s[0])));if(ready&&filter!=='all'&&!used.some(s=>s[0]===filter))filter='all';
  const seg=used.length?[['all','','All'],...used].map(s=>`<button type="button" data-f="${s[0]}" aria-pressed="${filter===s[0]}">${s[1]} ${s[2]}</button>`).join(''):'';
  if(seg!==segNow)$('seg').innerHTML=segNow=seg;
  const nt=list.filter(e=>e.day===td).length;$('today').textContent=longD(td)+(nt?`, ${nt} ${nt===1?'car':'cars'}`:'');
  const hit=hits(list),days=[...new Set(hit.map(e=>e.day))],show=days.slice(0,shownDays);
  $('older').hidden=days.length<=shownDays;seen.disconnect();
  $('list').innerHTML=show.length?show.map(d=>{const r=hit.filter(e=>e.day===d);
    return`<section><div class="day"><h2>${esc(fmtD(d))}</h2><p>${r.length} ${r.length===1?'car':'cars'}</p>${sel?'':`<button type="button" data-copy="${esc(d)}">Pick and copy</button>`}</div>${r.map(rowHTML).join('')}</section>`}).join('')
    :`<p class="empty">${!ready?'Opening your log':q?'No car with '+esc(q)+' in the plate.':'No cars yet. Type a plate above, pick a status, then tap Save.'}</p>`;
  hydrate($('list'));hydrate($('pics'));
  $('where').textContent='This app keeps your log on this phone. Last backup: '+(kv.backup?fmtD(dayOf(new Date(kv.backup))).toLowerCase().replace(/^\w{3},.*/,()=>longD(dayOf(new Date(kv.backup)))):'never')+'.';
  // a week of cars that no backup holds
  const news=list.filter(e=>(e.updated||0)>kv.backup),since=news.length?Math.max(kv.backup||0,kv.backup?0:Math.min(...news.map(e=>e.created||e.updated))):0,late=since&&Date.now()-since>6048e5;
  $('nudge').hidden=!ready||sel||!late||store.get('audit-later',0)>Date.now();if(late)$('nudget').textContent=kv.backup?`Last backup was ${Math.floor((Date.now()-kv.backup)/864e5)} days ago.`:'You have no backup yet.';
  bar(list);hint(list);if(viewY!=null&&ready){scrollTo(0,viewY);viewY=null}};
const hint=(list=rows())=>{const p=clean(draft.plate),e=p&&list.find(x=>clean(x.plate)===p);
  $('hint').textContent=e?`Already logged, ${fmtD(e.day)}${e.time?' at '+fmtT(e.time):''}: ${stOf(e).map(s=>s[2].toLowerCase()).join(', ')}`:'Pick one or more, then Save.'};

/* statuses */
$('sts').innerHTML=$('ests').innerHTML=ST.map(s=>`<button type="button" class="st ${s[3]}" data-s="${s[0]}" aria-pressed="false"><b aria-hidden="true">${s[1]}</b>${s[2]}</button>`).join('');
const stDraw=(el,k)=>el.querySelectorAll('.st').forEach(b=>b.setAttribute('aria-pressed',k.includes(b.dataset.s)));

/* add form */
const saveDraft=()=>store.set('audit-draft',{...draft,up:0,perr:''});
const thumbs=(el,o)=>{el.innerHTML=o.pics.map((id,i)=>`<div class="thumb">${picHTML(id)}<svg class="pc" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-clip"/></svg><button type="button" data-rm="${i}" aria-label="Remove photo">${ic('x')}</button></div>`).join('')+(o.up?`<span class="pic">Adding ${o.up}</span>`:'')+(o.perr?`<p>${esc(o.perr)}</p>`:'');el.hidden=!o.pics.length&&!o.up&&!o.perr;hydrate(el)};
const wait=()=>$('save').classList.toggle('wait',!clean(draft.plate)||!draft.status.length);
// long plates shrink to fit the metal, long notes stretch the paper
const fit=()=>{const e=$('plate');e.style.fontSize='';let s=parseFloat(getComputedStyle(e).fontSize);while(s>16&&e.scrollWidth>e.clientWidth)e.style.fontSize=--s+'px'};
document.fonts?.ready.then(fit);addEventListener('resize',()=>fit());
const grow=e=>{e.style.height='auto';e.style.height=Math.min(240,Math.max(74,e.scrollHeight))+'px'};
const form=()=>{if($('plate').value!==draft.plate)$('plate').value=draft.plate;if($('note').value!==draft.note)$('note').value=draft.note;fit();grow($('note'));
  stDraw($('sts'),draft.status);$('timeb').setAttribute('aria-expanded',draft.timeOpen);$('when').hidden=!draft.timeOpen;$('day').value=draft.day;$('time').value=draft.time;
  $('timel').textContent=draft.timeOpen&&draft.time?fmtT(draft.time):'Now';thumbs($('pics'),draft);wait();saveDraft()};
const toast=(m,fn)=>{clearTimeout(toastT);undoFn=fn;$('tmsg').textContent=m;$('undo').hidden=!fn;$('toast').hidden=false;toastT=setTimeout(()=>$('toast').hidden=true,8000)};
let saving=false;
const add=async()=>{const p=clean(draft.plate);if(saving)return;
  if(!p){$('hint').textContent='Type the plate first.';$('plate').focus();return}
  if(!draft.status.length){$('hint').textContent='Pick at least one status first.';return}
  if(draft.up){$('hint').textContent='A photo is still being added. Tap Save again in a moment.';return}
  const n=new Date(),id=newId('e'),custom=draft.timeOpen&&okDay(draft.day),old=draft;saving=true;protect();
  try{await put(id,{plate:p,status:ST.map(s=>s[0]).filter(k=>old.status.includes(k)),note:old.note.trim(),day:custom?draft.day:dayOf(n),time:custom?draft.time:timeOf(n),pics:old.pics,created:+n,updated:+n})}
  catch{scrollTo(0,0);return}finally{saving=false}
  draft=blank();form();document.activeElement?.blur();$('q').value='';filter='all';draw();
  toast(p+' saved',async()=>{if(!draft.plate&&!draft.pics.length&&!draft.up){draft=old;form()}await put(id,null);tidy(old.pics)})};
$('plate').oninput=e=>{draft.plate=e.target.value.toUpperCase();fit();saveDraft();wait();hint()};
$('plate').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
$('note').oninput=e=>{draft.note=e.target.value;grow(e.target);saveDraft()};
$('enote').oninput=e=>grow(e.target);
$('sts').onclick=e=>{const b=e.target.closest('[data-s]');if(b){draft.status=flip(draft.status,b.dataset.s);form();hint()}};
$('timeb').onclick=()=>{if(!draft.timeOpen){const n=new Date();draft.timeOpen=true;draft.day=dayOf(n);draft.time=timeOf(n);form()}};
$('now').onclick=()=>{draft.timeOpen=false;draft.day=draft.time='';form()};
$('day').onchange=e=>{draft.day=e.target.value;form()};$('time').onchange=e=>{draft.time=e.target.value;form()};
$('save').onclick=add;
const askPic=t=>{picTarget=t;(t==='add'?draft:ed).perr='';$('file').value='';$('file').click()};
$('picb').onclick=()=>askPic('add');$('epicb').onclick=()=>askPic('ed');
$('file').onchange=async e=>{const o=picTarget==='add'?draft:ed,files=[...e.target.files];if(!o)return;protect();
  const re=()=>{if(o===draft)form();else if(o===ed)edDraw()};o.up=(o.up||0)+files.length;re();
  for(const f of files){try{const id=await savePic(f);o===draft||o===ed?o.pics=[...o.pics,id]:tidy([id])}catch(x){o.perr=x?.name==='QuotaExceededError'?'This phone is out of space for photos.':"A photo couldn't be added. Try it again."}o.up--;re()}};
const picClick=(e,o,re)=>{const r=e.target.closest('[data-rm]');if(r){const i=+r.dataset.rm,id=o.pics[i];o.pics=o.pics.filter((_,j)=>j!==i);if(o===draft)tidy([id]);re()}};
$('pics').onclick=e=>picClick(e,draft,form);$('epics').onclick=e=>picClick(e,ed,edDraw);
document.addEventListener('click',e=>{const p=e.target.closest('[data-pic]');if(p)picUrl(p.dataset.pic,'full').then(u=>{$('bigi').src=u;$('big').showModal()},()=>{})});
$('bigx').onclick=()=>$('big').close();
$('big').onclose=()=>{for(const[k,u]of urls)if(k.endsWith('full')){URL.revokeObjectURL(u);urls.delete(k)}};

/* edit */
const edDraw=()=>{stDraw($('ests'),ed.status);thumbs($('epics'),ed)};
const openEd=x=>{ed=x;$('eplate').value=x.plate;$('enote').value=x.note||'';$('eday').value=x.day;$('etime').value=x.time||'';$('elink').value=carLink(clean(x.plate));$('emsg').textContent='';edDraw();if(!$('ed').open)$('ed').showModal();grow($('enote'))};
const editId=id=>{const x=all.get(id);if(x)openEd({...x,status:statusOf(x),pics:[...(x.pics||[])],from:x});return!!x};
$('ests').onclick=e=>{const b=e.target.closest('[data-s]');if(b){ed.status=flip(ed.status,b.dataset.s);edDraw()}};
$('ecancel').onclick=()=>$('ed').close();
$('ed').onclose=()=>{const x=ed;ed=null;if(x)tidy(x.pics)};
const badLink=u=>{if(!u)return'';const x=web(u),h=web(kv.links.search);return!x?'That link needs to start with https://':h&&x.host!==h.host?"That link isn't on your work page's site.":h&&x.href===h.href?'That is the search page. Open the car first, then copy its address.':''};
$('edf').onsubmit=async e=>{e.preventDefault();const p=clean($('eplate').value),day=$('eday').value,time=$('etime').value,lk=$('elink').value.trim();
  const bad=!p?'Type the plate.':!ed.status.length?'Pick at least one status.':!okDay(day)?'Pick a date.':ed.up?'A photo is still being added.':badLink(lk);
  if(bad){$('emsg').textContent=bad;return}
  const o=ed.from,v={...o,plate:p,status:ST.map(s=>s[0]).filter(k=>ed.status.includes(k)),note:$('enote').value.trim(),day,time,pics:ed.pics,updated:Date.now()};
  try{if(lk!==carLink(p)&&(lk||p===clean(o.plate))){const cars={...kv.links.cars};if(lk)cars[p]=lk;else delete cars[p];await setKv('links',{...kv.links,cars})}await put(o.id,v)}catch{$('emsg').textContent=$('net').textContent;return}
  $('ed').close();tidy(o.pics);toast(p+' updated',()=>put(o.id,{...o,updated:Date.now()}))};
$('edel').onclick=async()=>{const o=ed.from;try{await put(o.id,null)}catch{return}$('ed').close();tidy(o.pics);toast(o.plate+' deleted',()=>put(o.id,{...o,updated:Date.now()}))};

/* pick and copy */
const picked=(list=rows())=>sel?list.filter(e=>sel.has(e.id)).reverse():[];
const bar=list=>{$('sbar').hidden=!sel;if(!sel)return;const p=picked(list),n=p.reduce((a,e)=>a+(e.pics||[]).length,0);
  $('scount').textContent=p.length?`${p.length} picked`:'Tap cars to pick';$('sct').disabled=!p.length;$('scp').disabled=!n;$('scr').disabled=!p.length;$('scp').textContent=n?`Photos (${n})`:'No photos'};
const textOf=list=>{const days=[...new Set(list.map(e=>e.day))],gap=list.some(e=>e.note)?'\n\n':'\n';
  return days.map(d=>`Car audits, ${longD(d)}\n\n`+list.filter(e=>e.day===d).map(e=>`${e.plate}  ${stOf(e).map(s=>s[1]+' '+s[2]).join('  ')}${e.note?'\n'+e.note:''}`).join(gap)).join('\n\n')};
const mark=list=>put(list.filter(e=>all.has(e.id)).map(e=>[e.id,{...all.get(e.id),copied:Date.now()}])).catch(()=>{});
const pickDay=d=>{const r=hits(rows()).filter(e=>e.day===d),fresh=r.filter(e=>!e.copied);sel=new Set((fresh.length?fresh:r).map(e=>e.id));$('toast').hidden=true;draw()};
$('list').onchange=e=>{const i=e.target.dataset.sel;if(i&&sel){e.target.checked?sel.add(i):sel.delete(i);bar(rows())}};
$('sall').onclick=()=>{const h=hits(rows()),d=[...new Set(picked().map(e=>e.day))],one=d.length?d:[h[0]?.day];h.filter(e=>one.includes(e.day)).forEach(e=>sel.add(e.id));draw()};
$('snone').onclick=()=>{sel.clear();draw()};$('sx').onclick=()=>{sel=null;draw()};
$('sct').onclick=()=>{const p=picked(),t=textOf(p),n=p.some(e=>e.pics?.length);
  const no=()=>{shOpen('Text','Press and hold the text to copy it.');$('shtext').value=t;$('shtext').hidden=false};
  try{navigator.clipboard.writeText(t).then(()=>{if(!n)sel=null;mark(p);toast(n?'Text copied. Photos are next.':'Text copied')},no)}catch{no()}};

// every picked photo on one picture, under its plate and statuses
let sheet=null, shUrl='', shRun=0;const shUrls=[];
const shOpen=(h,m)=>{$('shh').textContent=h;$('shm').textContent=m;$('shi').hidden=$('shl').hidden=$('shb').hidden=$('shtext').hidden=true;$('shl').replaceChildren();shUrls.splice(0).forEach(u=>URL.revokeObjectURL(u));if(!$('sh').open)$('sh').showModal()};
const loadPic=async id=>{const p=await read('pics',id);return createImageBitmap(new Blob([p.full],{type:p.type}))};
const makeSheet=async list=>{const cars=[];let miss=0;
  for(const e of list){const im=[];for(const id of(e.pics||[]).filter(okId))try{im.push(await loadPic(id))}catch{miss++}if(im.length)cars.push({e,im})}
  if(!cars.length)throw 0;
  const F='-apple-system,system-ui,sans-serif';
  const lay=W=>{const P=W*.03,G=W*.014,HD=W*.115;let y=P;const boxes=[];for(const c of cars){const top=y;y+=HD;const im=c.im;
      for(let i=0;i<im.length;){const row=i===0&&im.length%2?[im[i]]:im.slice(i,i+2),r=row.map(b=>b.width/b.height);let h=(W-2*P-G*(row.length-1))/r.reduce((a,b)=>a+b,0),x=P;h=Math.min(h,W*1.1);
        const tw=r.reduce((a,b)=>a+b*h,0)+G*(row.length-1);x=(W-tw)/2;row.forEach((b,j)=>{boxes.push([b,x,y,r[j]*h,h]);x+=r[j]*h+G});y+=h+G;i+=row.length}
      c.top=top;y+=P*.6}return{H:Math.round(y),boxes,P,HD}};
  let W=1400,l=lay(W);const max=12e6;if(W*l.H>max){W=Math.floor(W*Math.sqrt(max/(W*l.H)));l=lay(W)}
  const c=document.createElement('canvas');c.width=W;c.height=l.H;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,l.H);x.textBaseline='middle';
  for(const k of cars){const m=k.top+l.HD*.46;x.fillStyle='#141619';x.font=`600 ${W*.044}px ui-monospace,Menlo,monospace`;x.fillText(k.e.plate,l.P,m);const w=x.measureText(k.e.plate).width+W*.03;
    const s=stOf(k.e).map(s=>s[1]+' '+s[2]).join('   ');let f=W*.03;x.font=`500 ${f}px ${F}`;const sw=x.measureText(s).width,room=W-l.P*2-w;if(sw>room)x.font=`500 ${f*room/sw}px ${F}`;x.fillStyle='#454b54';x.fillText(s,l.P+w,m)}
  for(const[b,X,Y,w,h]of l.boxes)x.drawImage(b,X,Y,w,h);
  const blob=t=>new Promise((r,j)=>c.toBlob(b=>b?r(b):j(),t,.88));
  return{png:await blob('image/png'),jpg:await blob('image/jpeg'),miss}};
const canSend=f=>{try{return!!navigator.canShare?.({files:Array.isArray(f)?f:[f]})}catch{return false}};
$('scp').onclick=async()=>{const p=picked().filter(e=>e.pics?.length),run=++shRun;sheet=null;shOpen('Photos','Putting the photos together');
  try{const s=await makeSheet(p);if(run!==shRun||!$('sh').open)return;const file=new File([s.jpg],`car-audits-${p[0].day}.jpg`,{type:'image/jpeg'});sheet={files:[file],png:[s.png],at:0,what:'Photos',list:p};$('shc').textContent='Copy photos';URL.revokeObjectURL(shUrl);$('shi').src=shUrl=URL.createObjectURL(s.jpg);
    $('shi').hidden=$('shb').hidden=false;const can=canSend([file]);$('shs').hidden=!can;$('shb').style.gridTemplateColumns=can?'':'1fr';
    $('shm').textContent=(s.miss?`${s.miss} couldn't be loaded. `:'')+'All in one picture. You can also press and hold it to copy.'}
  catch{if(run===shRun)$('shm').textContent="Couldn't put the photos together. Open each one from the log and press and hold it to copy."}};
// the whole pick on a picture: day, plate, statuses, note, that car's photos. Text never shrinks: a long pick goes on to another picture
const RW=1200, RH=10000, SANS='-apple-system,system-ui,sans-serif', MONO='ui-monospace,Menlo,monospace';
const wrap=(x,t,w)=>{const out=[];for(const line of t.split(/\r?\n/)){let cur='';
  for(let word of line.match(/[^ \t]+[ \t]*|[ \t]+/g)||[]){if(x.measureText((cur+word).trimEnd()).width<=w){cur+=word;continue}if(cur.trim()){out.push(cur.trimEnd());cur=''}
    while(x.measureText(word.trimEnd()).width>w){const ch=[...word];let n=1;while(n<ch.length&&x.measureText(ch.slice(0,n+1).join('')).width<=w)n++;out.push(ch.slice(0,n).join(''));word=ch.slice(n).join('')}cur+=word}
  out.push(cur.trimEnd())}return out};
const makeReport=async list=>{const P=44,IN=RW-2*P,G=16,m=document.createElement('canvas').getContext('2d');let miss=0;
  const text=(t,font,color,lh)=>{m.font=font;return wrap(m,t,IN).map(s=>({h:lh,s,font,color}))};
  // rows of one car, each drawn whole
  const car=async e=>{const rows=[{h:26},...text(e.plate,`700 64px ${MONO}`,'#141619',78)];
    const st=stOf(e).map(s=>(s[1]+' '+s[2]).replaceAll(' ','\u00a0')).join('   ');if(st)rows.push(...text(st,`500 44px ${SANS}`,'#33383f',62));
    if(e.note)rows.push({h:8},...text(e.note,`400 44px ${SANS}`,'#141619',60));
    const im=[];for(const id of e.pics||[])try{if(!okId(id))throw 0;const b=await loadPic(id);im.push([id,b.width/b.height]);b.close?.()}catch{miss++}
    if(im.length)rows.push({h:16});
    for(let i=0;i<im.length;){const two=im.slice(i,i===0&&im.length%2?1:i+2),h=Math.min(im.length>1?760:860,(IN-G*(two.length-1))/two.reduce((a,b)=>a+b[1],0));let x=P;
      rows.push({h:h+G,im:two.map(([id,r])=>{const o=[id,x,r*h,h];x+=r*h+G;return o})});i+=two.length}
    rows.push({h:26});return rows};
  const pages=[];let pg=null,y=0,day='';
  const turn=()=>{pg=[];pages.push(pg);y=P;head()},put=r=>{pg.push({...r,y});y+=r.h},head=()=>{for(const r of text('Car audits, '+longD(day),`700 54px ${SANS}`,'#141619',72))put(r);put({h:18})};
  for(const d of[...new Set(list.map(e=>e.day))]){day=d;let first=true;
    for(const e of list.filter(e=>e.day===d)){const rows=await car(e),H=rows.reduce((a,r)=>a+r.h,0);
      if(!pg)turn();else if(first){if(y+40+90+H>RH-P&&H<RH-P-200)turn();else{y+=40;head()}}else if(y+H>RH-P&&y>P+90&&H<RH-P-200)turn();
      first=false;put({h:0,line:true});
      for(const r of rows){if(y+r.h>RH-P){turn();for(const t of text(e.plate+' (more)',`700 44px ${MONO}`,'#4d545e',64))put(t)}put(r)}}}
  const out=[];
  for(const p of pages){const end=p.at(-1),c=document.createElement('canvas');c.width=RW;c.height=Math.ceil(end.y+end.h+P/2);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.textBaseline='middle';
    for(const r of p){if(r.line){x.fillStyle='#c9ced6';x.fillRect(P,r.y,IN,3)}if(r.s){x.font=r.font;x.fillStyle=r.color;x.fillText(r.s,P,r.y+r.h/2)}
      for(const[id,X,w,h]of r.im||[]){const b=await loadPic(id);x.drawImage(b,X,r.y,w,h);b.close?.()}}
    const blob=t=>new Promise((r,j)=>c.toBlob(b=>b?r(b):j(),t,.88));out.push({png:await blob('image/png'),jpg:await blob('image/jpeg')});c.width=c.height=0}
  return{out,miss}};
const copyName=()=>{const n=sheet.png.length;$('shc').textContent=n>1?`Copy ${sheet.at+1} of ${n}`:'Copy picture'};
$('scr').onclick=async()=>{const p=picked(),run=++shRun;sheet=null;shOpen('Full report','Putting the report together');
  try{const{out,miss}=await makeReport(p);if(run!==shRun||!$('sh').open)return;const n=out.length;
    sheet={files:out.map((o,i)=>new File([o.jpg],`car-audit-report-${p[0].day}${n>1?'-'+(i+1):''}.jpg`,{type:'image/jpeg'})),png:out.map(o=>o.png),at:0,what:'Report',list:p};copyName();
    out.forEach((o,i)=>{const im=new Image(),u=URL.createObjectURL(o.jpg);shUrls.push(u);im.src=u;im.alt=n>1?`Report, picture ${i+1} of ${n}`:'Report with every picked car';$('shl').append(im)});$('shl').scrollTop=0;
    $('shl').hidden=$('shb').hidden=false;const can=canSend(sheet.files);$('shs').hidden=!can;$('shb').style.gridTemplateColumns=can?'':'1fr';
    $('shm').textContent=(miss?`${miss} ${miss===1?'photo':'photos'} couldn't be loaded. `:'')+(n>1?`${p.length} cars in ${n} pictures, so the text stays easy to read.${can?' Share sends them all together.':''}`:`${p.length===1?'1 car':'All '+p.length+' cars'} in one picture. You can also press and hold it to copy.`)}
  catch{if(run===shRun)$('shm').textContent="Couldn't put the report together. Try fewer cars, or use Copy text."}};
$('shc').onclick=()=>{const s=sheet,no=()=>$('shm').textContent="This phone didn't allow copying. Press and hold the picture instead.";
  try{navigator.clipboard.write([new ClipboardItem({'image/png':s.png[s.at]})]).then(()=>{if(s!==sheet)return;const n=s.png.length,k=s.at+1;if(k<n){s.at=k;copyName();$('shm').textContent=`Picture ${k} of ${n} copied. Paste it, then come back for the next one.`;$('shl').children[k]?.scrollIntoView({block:'nearest'});return}
    mark(s.list);if(n>1){s.at=0;copyName()}$('shm').textContent=n>1?`Picture ${n} of ${n} copied. That was the last one.`:s.what==='Photos'?'Photos copied. Paste them into your message.':'Report copied. Paste it into your message.'},no)}catch{no()}};
$('shs').onclick=()=>{const s=sheet;navigator.share({files:s.files}).then(()=>{mark(s.list);$('shm').textContent=s.what==='Photos'?'Photos shared.':'Report shared.'},e=>{$('shm').textContent=e?.name==='AbortError'?'Not shared.':"Couldn't share from here. Press and hold the picture instead."})};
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
$('bks').onclick=()=>{if(!bkFile)return;const done=()=>{setKv('backup',Date.now()).then(draw,()=>{});bkSay('Done. Open the Files app and check that the backup is under On My iPhone.')};
  if(canSend(bkFile))return navigator.share({files:[bkFile]}).then(done,e=>bkSay(e?.name==='AbortError'?'Not saved yet.':"Couldn't open the share screen. Try again."));
  const a=document.createElement('a');a.href=URL.createObjectURL(bkFile);a.download=bkFile.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);done()};
$('bkr').onclick=()=>{$('bkf').value='';$('bkf').click()};
$('bkf').onchange=async e=>{const f=e.target.files[0];if(!f)return;bkSay('Reading the backup');
  try{const L=(await f.text()).split('\n').filter(Boolean).map(x=>JSON.parse(x)),h=L[0],end=L.at(-1);
    if(h?.app!=='car-audit-log'||h.v!==1){bkSay("That isn't a backup from this app.");return}
    const es=L.filter(x=>x.e).map(x=>x.e).filter(x=>okId(x.id)&&okDay(x.day)&&typeof x.plate==='string');if(typeof end.end!=='number'||end.end!==L.filter(x=>x.e).length){bkSay('That backup file is cut off, so nothing was changed.');return}
    const ps=L.filter(x=>x.p&&okId(x.p)),fresh=es.filter(x=>!all.has(x.id)||(x.updated||0)>(all.get(x.id).updated||0));
    const links={...h.links,...kv.links,cars:{...h.links?.cars,...kv.links.cars}};
    await tx(['entries','pics','kv'],'readwrite',t=>{for(const x of ps)t.objectStore('pics').put({type:/^image\/(jpeg|png|webp)$/.test(x.type)?x.type:'image/jpeg',full:unb64(x.full),thumb:x.thumb?unb64(x.thumb):null,made:Date.now()},x.p);for(const x of fresh)t.objectStore('entries').put(x,x.id);t.objectStore('kv').put(links,'links')});
    protect();await load();draw();$('lk').value=kv.links.search||'';bkSay(`Loaded ${fresh.length} ${fresh.length===1?'car':'cars'}, photos included.${es.length>fresh.length?` ${es.length-fresh.length} were already here.`:''}`);makeBackup()}
  catch(x){bkSay(x?.name==='QuotaExceededError'?'Not enough space on this phone, so nothing was changed.':"That file couldn't be read, so nothing was changed.")}};
$('nudgex').onclick=()=>{store.set('audit-later',Date.now()+864e5);draw()};$('nudgeb').onclick=()=>$('setb').click();
$('setb').onclick=async()=>{$('lk').value=kv.links.search||'';$('lkmsg').textContent='';bkSay('');$('set').showModal();makeBackup();
  const p=await navigator.storage?.persisted?.().catch(()=>null);$('prot').textContent=(p?'This phone has marked your log as protected from automatic clean-up. ':"This phone hasn't confirmed protection from automatic clean-up. ")+"Deleting the app from your home screen can erase it all."};
$('set').onclose=()=>{bkFile=null};
$('setx').onclick=async()=>{const u=$('lk').value.trim();if(u&&!web(u)){$('lkmsg').textContent='That address needs to start with https://';return}if(u!==(kv.links.search||''))try{await setKv('links',{...kv.links,search:u})}catch{return}$('set').close();draw()};

/* list controls */
$('seg').onclick=e=>{const b=e.target.closest('[data-f]');if(b){filter=b.dataset.f;draw()}};
$('q').oninput=draw;$('older').onclick=()=>{shownDays+=30;draw()};
$('undo').onclick=()=>{$('toast').hidden=true;const f=undoFn;undoFn=null;Promise.resolve(f?.()).catch(()=>{})};
// copies inside the tap itself, so it's done before the other page opens
const copyNow=t=>{const a=document.createElement('textarea');a.value=t;a.readOnly=true;a.style.cssText='position:fixed;top:0;opacity:0;font-size:16px';document.body.append(a);a.focus({preventScroll:true});a.setSelectionRange(0,t.length);let ok=false;try{ok=document.execCommand('copy')}catch{}a.remove();
  if(!ok)try{navigator.clipboard.writeText(t).catch(()=>toast("Couldn't copy "+t+'. Type it in the search.'))}catch{}};
$('list').onclick=e=>{const cp=e.target.closest('[data-cp]'),l=e.target.closest('[data-link]'),b=e.target.closest('[data-edit]'),c=e.target.closest('[data-copy]');
  if(cp){copyNow(cp.dataset.cp);toast(cp.dataset.cp+' copied. Paste it in the search.')}
  else if(l){if(editId(l.dataset.link))$('elink').focus()}
  else if(b)editId(b.dataset.edit);
  else if(c)pickDay(c.dataset.copy)};

/* where they were, for when the phone drops the page and opens it again */
const fields=()=>({note:$('enote').value,plate:$('eplate').value,day:$('eday').value,time:$('etime').value,link:$('elink').value});
const saveView=()=>store.set('audit-view',{t:Date.now(),y:viewY??scrollY,filter,q:$('q').value,shownDays,sel:sel&&[...sel],ed,f:fields()});
let viewT=0;addEventListener('scroll',()=>{clearTimeout(viewT);viewT=setTimeout(saveView,300)},{passive:true});addEventListener('pagehide',saveView);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveView();else load().then(draw,()=>{})});

(async()=>{
  const home=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  $('inst').hidden=home||!/iPhone|iPad|iPod/.test(navigator.userAgent);
  draft={...blank(),...store.get('audit-draft',{}),up:0,perr:''};draft.pics=(draft.pics||[]).filter(okId);draft.status=statusOf(draft);
  const v=store.get('audit-view',null),fresh=v&&Date.now()-v.t<36e5;
  if(fresh){filter=v.filter||'all';$('q').value=v.q||'';shownDays=v.shownDays||30;sel=Array.isArray(v.sel)?new Set(v.sel):null;viewY=v.y||null}
  form();draw();
  try{await load()}catch{say("This phone won't let the app save. Private browsing does that. Open it from the home screen icon.");return}
  if(fresh&&v.ed?.from&&all.has(v.ed.id)&&v.f){openEd({...v.ed,status:statusOf(v.ed),from:all.get(v.ed.id),up:0,perr:''});$('enote').value=v.f.note;$('eplate').value=v.f.plate;$('eday').value=v.f.day;$('etime').value=v.f.time;$('elink').value=v.f.link;grow($('enote'))}
  draw();sweep().catch(()=>{});
  navigator.serviceWorker?.register('sw.js').catch(()=>{});
})();
}
