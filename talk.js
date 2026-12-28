'use strict';
/* Reads a spoken or typed line about one car and says which field each part belongs to.
   Plain rules, no service: the words never leave this page. It only suggests, the form is what gets saved.
   hear(text, today) gives {plate, gas, insp, reg, status, did, note, ask, rest}:
   ask: things it wasn't sure about, in words. rest: text about a second car, for the next audit */
{
const set=s=>new Set(s.trim().split(/\s+/)), alt=s=>'(?:'+s+')';
const UNIT={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19}, TENS={twenty:20,thirty:30,forty:40,fourty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const MONTHS=['jan(?:uary)?','feb(?:ruary)?','mar(?:ch)?','apr(?:il)?','may','june?','july?','aug(?:ust)?','sept?(?:ember)?','oct(?:ober)?','nov(?:ember)?','dec(?:ember)?'], MO=alt(MONTHS.join('|'));
const ABC={alpha:'A',alfa:'A',adam:'A',apple:'A',bravo:'B',boy:'B',charlie:'C',delta:'D',david:'D',echo:'E',edward:'E',foxtrot:'F',frank:'F',golf:'G',george:'G',hotel:'H',henry:'H',india:'I',ida:'I',juliet:'J',juliett:'J',john:'J',kilo:'K',king:'K',lima:'L',lincoln:'L',mike:'M',mary:'M',november:'N',nancy:'N',oscar:'O',papa:'P',peter:'P',quebec:'Q',queen:'Q',romeo:'R',robert:'R',sierra:'S',sam:'S',tango:'T',tom:'T',uniform:'U',union:'U',victor:'V',whiskey:'W',whisky:'W',william:'W',xray:'X',yankee:'Y',young:'Y',zulu:'Z',zebra:'Z'};
// how a letter or a digit can come out when it is spelled aloud. Only read this way next to other spelled letters
const SOUND={ay:'A',hey:'A',be:'B',bee:'B',see:'C',sea:'C',dee:'D',ef:'F',eff:'F',gee:'G',aitch:'H',eye:'I',jay:'J',kay:'K',okay:'K',el:'L',ell:'L',em:'M',en:'N',oh:'O',pea:'P',pee:'P',cue:'Q',queue:'Q',are:'R',ar:'R',ess:'S',es:'S',tea:'T',tee:'T',you:'U',vee:'V',ex:'X',why:'Y',zee:'Z',zed:'Z',won:'1',to:'2',too:'2',for:'4',fore:'4',ate:'8'};
// short words that are never the letters of a plate, and ones that are only after the word plate
const NEVER=set(`gc tags yet its lets isnt thats ran she's a an the is it its was are be am i im we he she they you my your his her our and or but so if as at by in on of to for from up out off no not has had have did does do done was were been got get gets this that these those than then with who what when why how all any some one two ten new old also just very too per via yes yeah nope ok okay uh um hmm like last next only both each here there near over year yr years day days miles mile mi km pm am psi mph mpg volt amp amps qt suv crv hrv rav cx gti bmw kia vw id ev gla glc rdx mdx tlx ilx audi ford jeep fit civic kona soul golf jetta honda mazda nissan row spot bay lot level floor deck unit code exit gate room`);
const SAID=set(`gas card car cars tag oil tire good fine look shop need needs fix fixed left rear side back front door dent hole lamp light key keys fob wash wipe bad flat low full half seat mat mats trim hood horn seal belt gear park jump air pump fill put take took see saw said say says tell told ask want wants went go goes going can will may june july mar jan feb apr aug sep sept oct nov dec part more less much many most late soon wait stop sign paid time week hour min mins cash cost rent sold city york new east west road ave st blvd zip van cab bus box bag cup trash pet hair wet dry dirt dust mold rust lose loose lost miss gone dead died live hot cold warm big long tall wide low high top end red blue gray grey black white tan pink gold`);
const PART=alt("gas card|gas|fuel|fuel level|tires?|tire pressure|spare|wheels?|rims?|battery|lights?|headlights?|taillights?|brakes?|inspection|registration|sticker|stickers|interior|exterior|inside|outside|body|bumper|engine|oil|ac|a c|heat|heater|windows?|windshield|wipers?|seats?|seat ?belts?|keys?|key ?fob|fob|paperwork|plates?|mirrors?|paint|doors?|trunk|hood|radio|screen|camera|alignment|suspension|steering|transmission|mileage|insurance|cleaning|carpet|mats?|floor mats?|smell|scanner|adapter|phone|card");
const FILL=set(`a an the it it's its is was were are i i'm im i've ive we we've uh uhh um umm hmm hm er ah okay ok so and then also but like yeah yep yes just this that that's thats car cars vehicle veh one please now here there there's theres has have had got with for of on in to at be do did done been you know well alright right next plus status note notes thing or as um, gonna said say says add put make mark set it'll my mine this's today got' really very all still back up done, & only looks looking full complete everything one's lets 1`);
const LEAD=set(`and then also but so uh uhh um umm hmm er ah okay ok like yeah yep plus well alright or that & , . ; : -`), TAIL=set(`and then also but so uh uhh um umm er ah okay ok like yeah plus the a an with or it's its is there's i we & , ; : -`);
const FIX=/ (?:no wait|wait no|wait|sorry|i mean|i meant|actually|correction|scratch that|strike that|my bad|make that|nah|no it's|no its|not that|no) /;

// the same word without its apostrophe, or with an 's that only means is
const SAME={isnt:"isn't",aint:"ain't",wasnt:"wasn't",didnt:"didn't",doesnt:"doesn't",dont:"don't",cant:"can't",couldnt:"couldn't",wont:"won't",havent:"haven't",hasnt:"hasn't",arent:"aren't","inspection's":'inspection',inspections:'inspection',"registration's":'registration',registrations:'registration',"reg's":'reg',regs:'reg',"audit's":'audit',"bumper's":'bumper',"battery's":'battery',gascard:'gas card'};
const cut=text=>{const out=[],re=/\d{1,3}(?:,\d{3})+(?!\d)|\d{1,2}:\d\d(?!\d)|[a-z]+(?:'[a-z]+)*(?=\d)|[a-z]+(?:'[a-z]+)*|\d+|[^\sa-z0-9]/g;let m;const low=text.replace(/[A-Z]/g,c=>c.toLowerCase()).replace(/[‘’]/g,"'");
  while(m=re.exec(low)){let t=m[0];const s=m.index,e=s+t.length,raw=text.slice(s,e),glue=out.length>0&&out.at(-1).e===s;
    if(/^\d.*[,:]/.test(t))t=t.replace(/[,:]/g,'');
    if(Object.hasOwn(SAME,t))t=SAME[t];if(t==='ray'&&out.length){const x=out.at(-1),y=x.t==='-'?out.at(-2):x;if(y?.t==='x'){if(x!==y)out.pop();y.t='xray';y.e=e;y.raw=text.slice(y.s,e);continue}}
    out.push({t,s,e,raw,glue,clock:/^\d+:/.test(m[0])})}
  // number words: "twenty seven" is one number, kept with the words it came from
  const r=[];for(let i=0;i<out.length;i++){const x=out[i];if(x.t in TENS){let n=TENS[x.t],j=i+1;if(out[j]?.t==='-'&&out[j].glue)j++;const u=UNIT[out[j]?.t];if(u>0&&u<10){r.push({...x,t:String(n+u),e:out[j].e,raw:text.slice(x.s,out[j].e),word:1});i=j;continue}r.push({...x,t:String(n),word:1});continue}
    if(x.t in UNIT){r.push({...x,t:String(UNIT[x.t]),word:1});continue}
    if(x.t==='hundred'&&/^\d{1,2}$/.test(r.at(-1)?.t)){const y=r.at(-1);y.t+='00';y.e=x.e;y.raw=text.slice(y.s,x.e);continue}r.push(x)}
  return r};

globalThis.hear=(text,today=new Date())=>{
  text=String(text||'').slice(0,4000);const T=cut(text),N=T.length,use=Array(N).fill(''),ask=[],R={plate:'',gas:'',insp:'',reg:'',status:[],did:[],note:'',ask,rest:''};if(!N)return R;
  let end=N;// everything from here on is about another car
  // the words as one line, " w w w ", with a way back from a place in it to the word
  let line,at;const relay=()=>{line=' ';at=[];for(let i=0;i<end;i++){at.push(line.length);line+=T[i].t+' '}};relay();
  const idx=p=>{let a=0,b=at.length-1;while(a<b){const m=(a+b+1)>>1;at[m]<=p?a=m:b=m-1}return a};
  const pl=Array(N).fill(0);// words that make up the plate: ~~~ below, so "took KXR 4821 to the shop" still reads as one thing
  const each=(src,fn)=>{let l=' ';for(let i=0;i<end;i++)l+=(use[i]?(pl[i]?'~':'_').repeat(T[i].t.length):T[i].t)+' ';const re=new RegExp('(?<= )(?:'+src+')(?= )','g');let m;while(m=re.exec(l)){const a=idx(m.index),b=idx(m.index+m[0].length-1);if(!use.slice(a,b+1).some((u,i)=>u&&!pl[a+i]))fn(a,b,m)}};
  const take=(a,b,how='x')=>{for(let i=a;i<=b;i++)if(!pl[i])use[i]=how};
  // "no wait, it's 654321": the first word after a correction that follows word b, or -1
  const again=b=>{const m=/^(?:(?:no|nah|wait|sorry|my bad|i mean|i meant|actually|correction|scratch that|strike that|make that|not that) (?:, |\. )?)+(?:(?:it's|its|it is|is|that's|the|number|uh|um|should be|,) )*/.exec(line.slice(at[b+1]??line.length).replace(/^[,.] /,x=>x));if(m)return idx(at[b+1]+m[0].length);const c=/^[,.] /.test(line.slice(at[b+1]??line.length))?again(b+1):-1;return c};
  const word=i=>i>=0&&i<end?T[i].t:'', stop=i=>/^[.!?;]$/.test(word(i)), digits=i=>/^\d+$/.test(word(i));

  /* plates */
  const cue=i=>{// what stands before word i: 2 the word plate, 1 a car word, 0 nothing. from: where that lead-in starts
    let j=i-1,k=0;const skip=/^(?:is|it's|its|it|number|numbers|no|'s|:|,|-|the|a|uh|um|like|with|reads|says|was|that's|this|for|be|would|and|okay|ok|of|#|one)$/;while(j>=0&&k<4&&skip.test(word(j))&&!use[j]){j--;k++}
    const w=word(j);if(/^(?:plates?|tags?|license|licence)$/.test(w)&&!use[j]){while(/^(?:license|licence|the|car|car's|vehicle|my|this|its)$/.test(word(j-1))&&!use[j-1])j--;return{n:2,from:j}}
    if(/^(?:cars?|vehicles?|veh|car's)$/.test(w)&&!use[j]){while(/^(?:the|this|next|first|second|another|other|my|a|for|new|on|got|have|is|here's|okay|ok|uh|um|so|then|and)$/.test(word(j-1))&&!use[j-1])j--;return{n:1,from:j}}
    return{n:0,from:i}};
  const single=i=>/^[a-z]$/.test(word(i))||word(i) in ABC;
  // how many letters in a row are spelled from word i up to the first digit
  const spell=i=>{let n=0;while(single(i)||/^[A-Z]$/.test(SOUND[word(i)]||'')){n++;i++}return digits(i)?n:0};
  // one step of a plate: what word i adds, and how sure that is a letter group (3 spelled or in capitals, 2 unlikely as a word, 1 could be one, 0 not)
  const step=(i,run,c)=>{const w=word(i),x=T[i];if(!w||use[i])return null;
    if(/^[a-z]$/.test(w)&&/^[pbcu]$/.test(w)&&T[i+1]?.glue&&/^[0-3]\d{3}$/.test(word(i+1))&&c<2&&!T[i+2]?.glue)return null;
    if(digits(i))return w.length<=(run.s?6:7)&&!/^(?:am|pm|miles|mi|psi|percent|%|dollars|bucks)$/.test(word(i+1))?{s:w,n:1,sure:0}:null;
    const rep=/^(?:double|triple)$/.exec(w);if(rep){const y=word(i+1),n=w==='double'?2:3;if(w==='double'&&/^(?:u|you)$/.test(y))return{s:'W',n:2,sure:3};if(/^[a-z0-9]$/.test(y))return{s:y.toUpperCase().repeat(n),n:2,sure:3};return null}
    if(/^[a-z]$/.test(w)||w in ABC&&(run.spelled||single(i+1)||digits(i+1)&&(c||single(i+2)||digits(i+2)&&single(i+3)))){const L=w.length===1?w.toUpperCase():ABC[w];
      // "a as in apple", "b for boy"
      if(w.length===1){let j=i+1;if(word(j)===',')j++;if(word(j)==='as'&&word(j+1)==='in'&&word(j+2)[0]===w)return{s:L,n:j+3-i,sure:3,sp:1};if((word(j)==='for'||word(j)==='like')&&word(j+1).length>2&&word(j+1)[0]===w&&!digits(j+1))return{s:L,n:j+2-i,sure:3,sp:1}}
      if(L==='O'&&/\d$/.test(run.s)&&(digits(i+1)||word(i+1)===w))return{s:'0',n:1,sure:0,sp:1};return{s:L,n:1,sure:3,sp:1}}
    if((w==='oh'||w==='o')&&/\d$/.test(run.s)&&run.s.length<7&&(digits(i+1)||/^(?:oh|o)$/.test(word(i+1))))return{s:'0',n:1,sure:0,sp:1};
    if(/^[A-Z]{3}\d{1,3}$/.test(run.s)&&/^\d$/.test(SOUND[w]||'')&&T[i-1].t.length<2+(T[i-1].t in SOUND)*2){if(digits(i+1)&&word(i+1).length<=6-run.s.length||/^\d$/.test(SOUND[word(i+1)]||'')||run.s.length===6&&!/^(?:the|a|shop|be|go|it|this|now|later)$/.test(word(i+1)))return{s:SOUND[w],n:1,sure:0,sp:1}}
    if(w in SOUND&&(run.spelled>=1||c&&spell(i)>=3||c===2&&single(i+1))&&(run.s.length<7)){const L=SOUND[w],num=/\d/.test(L);
      if(L==='O'&&/\d$/.test(run.s))return digits(i+1)||w===word(i+1)?{s:'0',n:1,sure:0,sp:1}:null;
      if(num?(digits(i+1)||/^\d$/.test(SOUND[word(i+1)]||''))&&/[A-Z\d]$/.test(run.s):(single(i+1)||spell(i)>=2||digits(i+1)&&word(i+1).length<5||word(i+1) in SOUND&&(single(i+2)||digits(i+2)))&&/[A-Z]$/.test(run.s+'A')&&!/\d/.test(run.s))return{s:L,n:1,sure:num?0:3,sp:1};return null}
    if(run.s&&/^(?:4|2)$/.test(SOUND[w]||'')&&/^[A-Z]{2,3}$/.test(run.s)&&digits(i+1)&&word(i+1).length===3)return{s:SOUND[w],n:1,sure:0};
    if(/^[a-z]{2,4}$/.test(w)){const caps=x.raw===x.raw.toUpperCase();if(NEVER.has(w)&&!(caps&&(c||digits(i+1)&&word(i+1).length===4)&&!/^(?:crv|hrv|rav|cx|bmw|suv|kia|gti|vw|id|ev|am|pm|psi|mph|mpg|gla|glc|rdx|mdx|tlx|ilx|ok)$/.test(w)))return null;
      if(SAID.has(w)&&!caps&&c<2)return null;return{s:w.toUpperCase(),n:1,ch:w.length,sure:caps||x.glue&&digits(i-1)||digits(i+1)&&T[i+1]?.glue?3:/[aeiouy]/.test(w)?1:2}}
    return null};
  const read=(i,c)=>{const run={s:'',spelled:0};let j=i,sure=0,b=i-1,best=null;
    while(j<end){if(/^[-,.\/]$/.test(word(j))||/^(?:dash|hyphen|space|then)$/.test(word(j))&&run.s||word(j)==='uh'||word(j)==='um'){if(!run.s)return null;if(word(j)==='.'&&best)break;j++;continue}
      const g=step(j,run,c);if(!g)break;
      // letters that came as one word and letters spelled one by one don't mix, unless they touch: "on E, KYW 9216"
      if(/[A-Z]$/.test(run.s)&&/^[A-Z]/.test(g.s)&&(g.ch||run.ch)&&!T[j].glue)break;run.ch=g.ch||0;const s=run.s+g.s;if(s.length>8)break;
      // a full plate with three letters and four digits is done. Letters after digits only join when they can't be a word
      if(/^[A-Z]{3}\d{4}$/.test(run.s))break;if(/[A-Z]/.test(g.s)&&/\d$/.test(run.s)&&g.sure<2)break;if(/\d$/.test(run.s)&&g.s==='A'&&g.sp&&!single(j+1)&&!digits(j+1)&&!run.spelled)break;
      run.s=s;if(g.sp)run.spelled++;sure=Math.max(sure,g.sure);j+=g.n;b=j-1;const L=s.replace(/\d/g,'').length,D=s.length-L;if(s.length>=5&&L>=2&&D>=2||c===2&&(s.length>=4&&L>=1&&D>=1))best={s,b,sure,L,D,sp:run.spelled}}
    if(!best&&c===2&&run.s.length>=4&&(run.spelled>=4||/^\d{5,8}$/.test(run.s)||/^[A-Z]{4,8}$/.test(run.s)&&sure===3&&run.spelled>=3))best={s:run.s,b,sure:3,L:0,D:0,sp:run.spelled};
    // a longer row of digits runs on past it: can't tell where the plate ends
    if(best&&digits(best.b+1)&&word(best.b+1).length<4&&!/^[A-Z]{3}\d{4}$/.test(best.s)&&!use[best.b+1])best.long=1;return best};
  const plates=[];
  const findPlates=()=>{for(let i=0;i<end;i++){if(use[i])continue;const c=cue(i);let r=read(i,c.n);if(!r)continue;
    // a mileage, a year or a "one" right before a full plate isn't part of it
    if(digits(i)&&/^\d+[A-Z]/.test(r.s)){let k=i;while(digits(k)||word(k)===',')k++;const q=read(k,0);if(q&&/^[A-Z]{3}\d{4}$/.test(q.s)){i=k-1;continue}}
    if(!c.n){const one=/^[A-Z]{3}\d{4}$/.test(r.s);
      if(word(i)==='a'&&T[i].raw==='a'&&!single(i+1)&&!(T[i+1]?.glue&&word(i+1)==='-'))continue;if(/^[pbcu][0-3]\d{3}$/i.test(r.s)||/^(?:code|codes)$/.test(word(i-1)))continue;
      if(/^(?:row|spot|bay|lot|level|floor|space|stall|garage|section|deck|room|exit|route|gas|card|gc)$/.test(word(i-1)))continue;
      if(!(r.sure>=2||one)||digits(i)&&(r.sure<2||r.L<2))continue}
    else if(c.n===1&&(/^\d+$/.test(r.s)||r.sure<1||/^[A-Z]\d+$/.test(r.s)&&r.s.length<6))continue;
    // "plate a b c 1 2 3 4": a lead-in may hold an article that is really the first letter
    let a=i,from=c.from;plates.push({...r,a:from,i:a,c:c.n});i=r.b}};

  /* inspection and registration: month and year, or none in the vehicle */
  const Y=today.getFullYear(), DOC={inspection:'insp',inspected:'insp',insp:'insp',registration:'reg',registered:'reg',reg:'reg'}, DW='(?:inspection|inspected|insp|registration|registered|reg)';
  const year=s=>{s=s.trim();let y;if(/^\d{4}$/.test(s))y=+s;else if(/^\d\d$/.test(s))y=2000+ +s;else if(/^20 \d\d$/.test(s))y=+s.replace(' ','');else if(/^2 thousand(?: and)? \d\d?$/.test(s))y=2000+ +s.match(/\d+$/)[0];else if(s==='next year')y=Y+1;else if(s==='this year')y=Y;return y>=Y-12&&y<=Y+10?y:0};
  const YR='(?:20\\d\\d|20 \\d\\d|2 thousand(?: and)? \\d\\d?|next year|this year)', SEP='(?: (?:/|-|\\.|,|of|in|the))*';
  const DATE=[// March 15th, 2027 / March of 2027 / March 27
    [`(${MO})(?: \\.)?(?: (?:the )?\\d\\d?(?: (?:st|nd|rd|th))?)?${SEP} (${YR})`,m=>[mon(m[1]),year(m[2])]],[`(${MO})(?: \\.)?${SEP} '? ?(\\d\\d)(?! (?:st|nd|rd|th) )`,m=>[mon(m[1]),+m[2]>=Y%100-3&&+m[2]<=Y%100+6?year(m[2]):0]],
    [`(\\d\\d?) (?:/|-|\\.) \\d\\d? (?:/|-|\\.) (\\d{4}|\\d\\d)`,m=>[+m[1],year(m[2])]],[`(${YR}) (${MO})`,m=>[mon(m[2]),year(m[1])]],[`(?:(?:oh|o|0) )?(\\d\\d?)(?: (?:/|-|\\.|,|of))? (${YR})`,m=>[+m[1],year(m[2])]],[`(\\d\\d?) (?:/|-|\\.) (\\d\\d)`,m=>[+m[1],+m[2]>=Y%100-3&&+m[2]<=Y%100+6?year(m[2]):0]],[`(?:(?:oh|o|0) )?(\\d\\d?) (\\d\\d)`,m=>[+m[1],+m[2]>=Y%100-1&&+m[2]<=Y%100+4?year(m[2]):0]],[`(0?\\d|1[0-2])(\\d\\d)`,m=>[+m[1],+m[2]>=Y%100-1&&+m[2]<=Y%100+4?year(m[2]):0]]];
  const mon=s=>MONTHS.findIndex(x=>new RegExp('^'+x+'$').test(s))+1;
  const dateAt=p=>{const l=line.slice(p);for(const[s,f]of DATE){const m=new RegExp('^(?:'+s+')(?= )').exec(l);if(m){const[a,b]=f(m);if(a>=1&&a<=12&&b)return{v:b+'-'+String(a).padStart(2,'0')+'-01',p,q:p+m[0].length}}}const h=new RegExp('^'+MO+'(?= )').exec(l);if(!h)return null;const a=mon(h[0]),y=a>=today.getMonth()+1?Y:Y+1;return{half:h[0],v:y+'-'+String(a).padStart(2,'0')+'-01',y,p,q:p+h[0].length}};
  const GAP=/^(?:date|dates|sticker|stickers|tag|card|is|are|was|expires?|expiring|expired|expiration|exp|expiry|good|valid|until|till|til|through|thru|to|for|of|the|in|on|it|its|it's|says|say|reads|shows|up|due|both|runs|out|ends|month|and|,|:|-|\.|uh|um|that|has|a|an|with|like|saying|not|which|ago|since|back|overdue|yeah|there|by|right|at|now|set|comes|was|were|ran|end|middle|beginning|early|late|mid|sometime|around|about|this|coming|next|last|still|like)$/;
  const NONE=alt("none(?: (?:in|on|for))?(?: (?:the|this))?(?: (?:vehicle|car|veh))?|not (?:in|inside|on)(?: (?:the|this))? (?:car|vehicle|veh|glove ?box|there|here|it)|not (?:there|here|found|inside|present)|(?:isn't|ain't) (?:in |on )?(?:there|here|inside|in(?: (?:the|this))? (?:car|vehicle|veh)|it)|aren't (?:in )?(?:there|here|(?:the )?(?:car|vehicle))|wasn't (?:in )?(?:there|(?:the )?(?:car|vehicle))|is missing|are missing|missing|is gone|n / a|not in vehicle|nowhere(?: in the car)?|(?:can't|couldn't|didn't|cannot) (?:be found|find (?:it|one|them|any))|don't have (?:it|one)|there isn't one|there's none|ain't (?:in )?there");
  const docsIn=()=>{const list=[];each(DW,(a,b)=>list.push({k:DOC[word(a)],a}));if(!list.length)return;
    const p1=at[list[0].a], before=()=>{// "March 2027 inspection": the date comes first, right before the word
      for(let i=Math.max(0,list[0].a-9);i<list[0].a;i++){const d=dateAt(at[i]);if(d?.v&&!d.half){let g=line.slice(d.q,p1).trim();if(!g||/^(?:is |for |on |,|the |- )*(?:is|for|on|the|,|-|car)?$/.test(g))return true;}}return false};
    const back=before(), hold=(k,v,a,b,keep)=>{if(!R[k]){R[k]=v;if(keep){for(let i=a;i<=b;i++)use[i]=keep(i)?'x':use[i]||'k'}else take(a,b)}};
    if(back)for(const x of list){let done=0;for(let i=Math.max(0,x.a-9);i<x.a&&!done;i++){if(use[i])continue;const d=dateAt(at[i]);if(!d?.v||d.half)continue;const g=line.slice(d.q,at[x.a]).trim();if(/^(?:(?:is|for|on|the|,|-|car) ?)*$/.test(g)){let e=x.a,f=i;while(/^(?:date|sticker|tag)$/.test(word(e+1)))e++;while(/^(?:good|valid|expires|through|thru|until|till|to|is|it's|its)$/.test(word(f-1))&&!use[f-1])f--;hold(x.k,d.v,f,e);done=1}}}
    for(let n=0;n<list.length;n++){const x=list[n];if(use[x.a])continue;
      // both at once: "inspection and registration are March 2027", or two dates in the same order
      const y=list[n+1], pair=y&&!use[y.a]&&y.k!==x.k&&y.a-x.a<=4&&/ (?:and|&|or|\/) /.test(' '+line.slice(at[x.a+1]||0,at[y.a]))&&!/\d/.test(line.slice(at[x.a],at[y.a]));
      let j=(pair?y.a:x.a)+1,s=x.a;const from=j;
      // "no inspection", "missing registration", "couldn't find the registration"
      const pre=new RegExp(` (?:(?:there's|there is|theres|has|have|had|got|and|but) )?(?:no|missing|without|needs? an?|(?:can't|cannot|couldn't|didn't|don't) (?:find|see|have)|lost)(?: (?:an|a|the|any|either|current))* $`).exec(line.slice(0,at[x.a]));
      let none=null;const bad=/^(?:issues?|problems?|yet|light)$/;
      let lim=0,gone=0;while(j<end&&lim<9){if(use[j])break;const l=line.slice(at[j]),nn=new RegExp('^'+NONE+'(?= )').exec(l);if(nn){none={a:j,b:idx(at[j]+nn[0].length-1)};break}
        const d=dateAt(at[j]);if(d){if(d.half)ask.push(`${x.k==='insp'?'Inspection':'Registration'}: I heard no year, so I put ${d.y}.`);
          const e=idx(d.q-1);if(/^(?:miles|psi|am|pm)$/.test(word(e+1)))break;const old=T.slice(from,j).some(t=>/^(?:expired|overdue|ago|ran)$/.test(t.t)),keep=old?(i=>i>=j):null;let d2=null,e2=e;
          if(pair){let q=e+1;while(/^(?:and|,|then)$/.test(word(q)))q++;d2=q<end&&!use[q]?dateAt(at[q]):null;if(d2&&(d2.half||new RegExp('^'+DW+' ').test(line.slice(d2.q+1))))d2=null;if(d2)e2=idx(d2.q-1)}
          while(/^(?:st|nd|rd|th)$/.test(word(s-1)))s--;while(/^(?:the|both|its|it's)$/.test(word(s-1))&&!use[s-1])s--;
          let v=d.v;const c=again(e2);if(c>0){const d3=dateAt(at[c]);if(d3&&!d3.half){v=d3.v;e2=idx(d3.q-1)}}
          hold(x.k,v,s,e2,keep);if(pair&&!R[y.k])R[y.k]=d2?d2.v:v;gone=1;break}
        if(new RegExp('^'+DW+'$').test(word(j))||!GAP.test(word(j)))break;j++;lim++}
      if(gone)continue;
      if(none){let a=s;while(/^(?:the|both|its|it's|and|says?)$/.test(word(a-1))&&!use[a-1])a--;hold(x.k,'none',a,none.b);if(pair&&!R[y.k])R[y.k]='none';continue}
      let z=x.a+1;while(/^(?:sticker|stickers|card|date|paper|papers|paperwork)$/.test(word(z)))z++;
      if(pre&&!/ needs? an? $/.test(pre[0])&&!bad.test(word(z))&&!bad.test(word((pair?y.a:x.a)+1))){let e=pair?y.a:z-1;const m=/^ (?:in|inside|on|for)(?: (?:the|this))? (?:car|vehicle|veh|glove box|it|there|here) /.exec(' '+line.slice(at[e+1]??line.length));if(m)e=idx(at[e+1]+m[0].length-3);hold(x.k,'none',idx(pre.index+1),e);if(pair&&!R[y.k])R[y.k]='none'}
      else if(/^\d+$/.test(word(j))&&lim<9&&j>from)ask.push(`${x.k==='insp'?'Inspection':'Registration'}: I couldn't read that date.`)}};

  /* gas card number */
  const run6=i=>{let s='',b=i-1;while(i<end&&!use[i]&&s.length<6){if(digits(i)&&!T[i].clock||digits(i)&&s){if(s&&s.length+word(i).length>7)break;s+=word(i);b=i;i++}else if((word(i)==='oh'||word(i)==='o')&&(s||digits(i+1))){s+='0';b=i;i++}else if(/^(?:double|triple)$/.test(word(i))&&/^\d$/.test(word(i+1))){s+=word(i+1).repeat(word(i)==='double'?2:3);b=i+1;i+=2}else if(/^\d$/.test(SOUND[word(i)]||'')&&s&&T[i-1].t.length<4&&(digits(i+1)||/^(?:\d|O)$/.test(SOUND[word(i+1)]||'')&&s.length<5)){s+=SOUND[word(i)];b=i;i++}else if(/^[-,.]$/.test(word(i))&&s&&digits(i+1))i++;else break}return{s,b,more:digits(i)&&!use[i]}};
  const DID='add(?:ed)?|put|replaced?|swapp?(?:ed)?|chang(?:e|ed)|dropp?(?:ed)?(?: off)?|install(?:ed)?|gave(?: it)?|left|stuck|brought|got|did|switched|activated|new';
  const gasIn=()=>{each(`(?:the |its |a |my )?(?:(?:gas|fuel) (?:card|cart|car)(?:'s)?|gc)(?: (?:number|numbers|#|no|is|its|it's|:|,|-|\\.|ending|ends|in|with|last|digits?|six|6|4|uh|um|says|reads|and|the|has|id|pin))*`,(a,b,m)=>{let c=b;while(c>a&&/^(?:in|and|the|,|\.|with|has|6|4)$/.test(word(c))&&!digits(c+1))c--;
      // trailing "6" or "4" may be the number itself
      while(c>a&&/^\d$/.test(word(c)))c--;let r=run6(c+1);if(r.s.length<4)return;if(/^(?:miles|psi|dollars|bucks)$/.test(word(r.b+1)))return;
      if(R.gas){if(R.gas!==r.s)ask.push('I heard two gas card numbers.');return}
      if(r.s.length>12){ask.push('That gas card number looks too long.');return}R.gas=r.s;let did=0;const v=new RegExp(` (?:${DID})(?: (?:a|the|in|its|my|new|another|back|on))* $`).exec(line.slice(0,at[a]));let s=a;if(v&&!blocked(idx(v.index+1),1)){add(R.did,'gascard');s=idx(v.index+1);while(/^(?:i|we|and|then|also|just)$/.test(word(s-1))&&!use[s-1])s--}
      const g=again(r.b);if(g>0){const q=run6(g);if(q.s.length===r.s.length){R.gas=q.s;r.b=q.b}}take(s,r.b)});
    // "card 123456", "123456 is the gas card"
    if(!R.gas)each('(?:card)(?: (?:number|is|its|it\'s|ending|in|#|:|,))*',(a,b)=>{const r=run6(b+1);if(r.s.length>=5&&!R.gas){R.gas=r.s;take(a,r.b)}});
    if(!R.gas&&/ (?:gas|fuel) card /.test(line))each('(?:the )?(?:new |card )?(?:number|one|1)(?: (?:is|on it|it\'s|now|#|:|,))*',(a,b)=>{const r=run6(b+1);if(r.s.length>=4&&!R.gas){R.gas=r.s;take(a,r.b)}});
    if(!R.gas)for(let i=0;i<end;i++)if(digits(i)&&!use[i]&&!use[i-1]){const r=run6(i),m=/^(?:(?:is|was|for|on|the|that's|its|it's|,) )*(?:gas|fuel) card(?: number)?(?= )/.exec(line.slice(at[r.b+1]??line.length));if(r.s.length>=5&&m){R.gas=r.s;take(i,idx(at[r.b+1]+m[0].length-1));break}i=Math.max(i,r.b)}};

  /* what was done, and the status */
  const add=(l,k)=>{if(!l.includes(k))l.push(k)};
  const NEG=/^(?:not|never|without|cannot|(?:did|do|does|is|was|were|has|have|had|could|can|would|wo|should|ai|are)n't|cant|didnt|wasnt|isnt|dont|couldnt|havent|hasnt|nobody|noone|unable|forgot|skipped|refused)$/, LATER=/^(?:needs?|needed|gotta|must|should|will|i'll|we'll|gonna|wants?|please|tomorrow|someone|somebody|ask|asked|tell|told|might|may|maybe|could|supposed|waiting|pending|due|requires?|if|before|when|until|whoever|they|customer|member|renter|previous|last|almost|about|scheduled|requested|recommend)$/, EDGE=/^(?:and|but|then|so|because|cause|cuz|since|now|except|,|\.|!|\?|;|:)$/;
  // is the thing at word a undone, not done yet, or somebody else's? Looks back to the start of its part of the sentence
  const blocked=(a,verb)=>{if(/^(?:i|we|i've|we've)$/.test(word(a)))return'';for(let i=a-1,n=0;i>=0&&n<6;i--,n++){const w=word(i);if(verb&&/^(?:i|we|i've|we've)$/.test(w))return'';if(n===0&&w==='no')return'no';if(use[i]||EDGE.test(w)&&!(w===','&&0))return'';if(verb&&/^(?:not|isn't|ain't|wasn't|never|aren't)$/.test(w)&&/^(?:ready|good|great|bad|fine|safe|too|that|so|really|quite|looking|even|yet|working|in|there|here|cracked|damaged)$/.test(word(i+1)))return'';if(NEG.test(w))return'no';if(!verb&&/^(?:no|any|zero|0)$/.test(w))return'no';if(LATER.test(w)||/^(?:have|has|had)$/.test(w)&&word(i+1)==='to'||w==='going'&&word(i+1)==='to'||w==='to'&&/^(?:need|needs|have|has|going|want|wants|got|supposed|forgot|time)$/.test(word(i-1)))return'later'}return''};
  const after=b=>{// "...tomorrow", "...yet", "...later"
    for(let i=b+1,n=0;i<end&&n<3;i++,n++){if(use[i]||EDGE.test(word(i)))return'';if(/^(?:tomorrow|later|soon|not|needed|need|needs|isn't|wasn't|hasn't|gotta|pending|failed|didn't)$/.test(word(i)))return'later'}return''};
  const I='(?:(?:i|we|i\'ve|we\'ve|just|already|also|did|do|done|have|had|went|and|then|been|it was|it\'s been|was|got|has been|is|a|an|the|full|complete) )*', OBJ='(?: (?:it|the|this|that|her|him|car|vehicle|whole|thing|a|up|out|down|off|inside|and|back|all|real|quick|good|today|for|me|again|now|everything|my|its))*';
  const WHERE='(?:(?:the|a|an|all|both|its|his|her|one|new|of|in|on|front|rear|back|left|right|driver|drivers|driver\'s|passenger|passenger\'s|side|spare|flat|low|other|old|to|4|2|3|1|each|every|car|car\'s|,|and|up|off|out|some|more|it|this|that) )*';
  const denied=new Set();
  const act=(k,src,o={})=>each(I+'(?:'+src+')'+(o.obj===false?'':'(?: (?:for it|on it|on the car|on this car|done|complete|completed|finished|today|just now|already|for me|real quick))?'),(a,b,m)=>{
    let s=a;while(s<b&&/^(?:is|was|the|a|an|and|then|do|have|had|got|it)$/.test(word(s))&&s<a+6&&!o.lead)s++;
    if(/^(?:did|do|does)$/.test(word(a))&&NEG.test(word(a+1)))return;const no=blocked(a,1);if(no==='no')denied.add(k);if(no||after(b)||o.not?.(a,b,m[0]))return keep(a,b);
    add(R.did,k);const where=/ (?:front|rear|back|left|right|driver|drivers|driver's|passenger|passenger's|spare|both|2|3) /.test(' '+m[0].replace(/\bput back\b|\bback (?:on|together|in)\b/g,'')+' ')&&o.where;
    where||o.also?.test(m[0])?keep(s,b):take(a,b)});
  function keep(a,b){for(let i=a;i<=b;i++)if(!pl[i])use[i]||='k'}
  const put=(k,a,b,how)=>{found.push({k,a,b});take(a,b,how||'x')};const found=[];
  const SHOP='(?:(?:a|the|our|my|this|that|repair|body|auto|tire|mechanic) )*(?:shop|mechanic|mechanic\'s|garage|dealer|dealership|body shop)';

  docsIn();findPlates();
  // two plates: a correction, a second car, or one that is only mentioned
  // "blocked in by DEF 5678" is another car
  const BY=/ (?:by|behind|next to|beside|in front of|near|against|between|not) (?:(?:a|the|another|other|that|car|plate) )*$/;while(plates.length>1&&BY.test(line.slice(0,at[plates[0].i]))){const q=plates.shift();keep(q.a,q.b)}
  if(plates.length===1&&BY.test(line.slice(0,at[plates[0].i]))&&!/ not (?:\S+ )?$/.test(line.slice(0,at[plates[0].i]))){const q=plates.pop();keep(q.a,q.b);ask.push(`${q.s} sounds like another car's plate, so it's in the note.`)}
  // "mirror fixed, next car DEF 5678": what comes first is about the car already on the form
  if(plates.length){const q=plates[0],m=/ (?:(?:and|uh|um|then|so|ok|okay|now|,|\.) )*(?:the |an?)?(?: )?(?:next|other|second|another)(?: (?:one|1|car|vehicle))?(?: (?:is|it's|,|:|uh|um|plate))* $/.exec(line.slice(0,at[q.i])),e=m?idx(m.index+1):0;
    if(e>0&&!BY.test(line.slice(0,at[q.i]))&&T.slice(0,e).some(x=>!FILL.has(x.t)&&/[a-z0-9]/.test(x.t))){let z=e;while(z<q.i&&/^(?:and|then|uh|um|ok|okay|so|now|,|\.)$/.test(word(z)))z++;end=e;R.rest=text.slice(T[z].s).trim();relay();plates.length=0}}
  if(plates.length){let p=plates[0];for(const q of plates.slice(1)){if(q.s===p.s){take(q.a,q.b);continue}const mid=' '+line.slice(at[p.b+1]??line.length,at[q.i])+' ';
      if(q.a-p.b<=7&&FIX.test(mid)){take(p.a,q.b);p=q;continue}
      const lead=/ (?:(?:and|uh|um|then|so|ok|okay|now|,|\.) )*(?:(?:the |an?)?(?: )?(?:other|next|second|another)(?: (?:one|1|car|vehicle))?|the (?:one|1) (?:next to|behind|in front|beside|after|on)|then(?: (?:i|there's|we))?(?: (?:got|have|did|had))?|also got|and i got)(?: (?!and )\S+){0,6} $/.exec(line.slice(0,at[q.i]));const L=lead?idx(lead.index+1):-1;
      if(q.c||L>p.b||q.a-p.b>1&&!BY.test(line.slice(0,at[q.i]))){end=L>p.b?Math.min(L,q.a):q.a;while(end-1>p.b&&/^(?:and|then|next|the|okay|ok|now|so|also|,|uh|um)$/.test(word(end-1)))end--;let z=end;while(z<q.a&&/^(?:and|then|uh|um|ok|okay|so|now|also|,|\.)$/.test(word(z)))z++;R.rest=text.slice(T[z].s).trim();relay();break}
      ask.push(`I heard another plate, ${q.s}. It's in the note.`);keep(q.a,q.b)}
    if(p.long)ask.push(`I couldn't tell where the plate ends after ${p.s}.`),keep(p.i,p.b);else{R.plate=p.s;let e=p.b;
      // "KMZ 1234, no wait, 1243": only the numbers were said again
      const c=again(p.b);if(c>0){let q=c,s='';while(q<end&&digits(q)&&s.length<5)s+=word(q++);const d=/\d+$/.exec(p.s)?.[0];if(d&&s.length===d.length){R.plate=p.s.slice(0,-d.length)+s;e=q-1}}
      take(p.a,e);for(let i=p.a;i<=e;i++)pl[i]=1}}
  // the docs of a second car belong to it
  if(end<N){pl.fill(0);R.insp=R.reg='';for(let i=0;i<N;i++){const q=plates.find(p=>i>=p.a&&i<=p.b&&p.s===R.plate);if(q){use[i]='x';pl[i]=1}else use[i]=''}ask.length=0;docsIn()}
  gasIn();

  // not the car's own battery
  each("(?:changed|replaced|swapped)(?: (?:the|both|its))* (?:key|key fob|fob|car|car's)(?: battery)? and(?: the)? (?:car|car's|key|key fob|fob) batter(?:y|ies)",(a,b)=>{add(R.did,'batt');keep(a,b)});
  each("(?:(?:i|we|changed|change|replaced|swapped|put|new|in|a|the|needs?|dead|low) )*(?:key|keys|fob|key ?fob|remote|scanner|flashlight) (?:fob )?(?:battery|batteries)(?: (?:changed|replaced|swapped|is|dead|low|died|too))*",(a,b)=>keep(a,b));
  each("scratch that|strike that|never ?mind",(a,b)=>take(a,b));
  // gas: a run, the card, or neither
  act('gasrun',"(?:on |for |a |the |did |quick )*gas(?:oline)? runs?|(?:put|got|added|pumped|pump|bought|grabbed)(?: (?:some|more|a little|in|it|the|full|tank|of|\\d+|dollars|bucks|\\$|worth))* (?:gas|fuel)(?: (?:in|into)(?: (?:it|the|this|that|car|vehicle|tank|her))*)?|(?:gassed|fueled|fuelled)(?: (?:it|the|car|this|her|vehicle|up))*|(?:filled|topped)(?: (?:up|off|it|the|her|this))* (?:gas|fuel|tank|gas tank)(?: (?:up|off))?|(?:filled|topped) (?:it|her|the car|this car|this one) (?:up|off)(?: (?:with|on) (?:gas|fuel))?|fill(?:ed)? up(?: on| with) gas|(?:took|drove|brought) it (?:for|to get) (?:some )?gas|(?:went|drove|ran) (?:to|for|and got|to get)(?: (?:the|some))? gas(?: station)?");
  act('gascard',`(?:${DID})(?: (?:it|in|out|a|the|its|my|new|another|back|on|with|missing|replacement))* (?:gas|fuel) card(?: (?:in|into|to|inside|back in|for|on)(?: (?:it|the|this|car|vehicle|there|glove box))*)?|(?:gas|fuel) card (?:was |is |has been |got )?(?:added|replaced|swapped|changed|dropped off|installed|delivered|activated|put in|put back|run)(?: (?:in|to|into)(?: (?:the|it|car|vehicle|this))*)?`);
  // the bumper
  act('bumper',`(?:fix(?:ed)?|repair(?:ed)?|popped|pushed|snapped|clipped|reattach(?:ed)?|attached|taped|zip ?tied|bolted|screwed|secured|put|mended|straightened)(?: (?:back|on|in|up|together))* ${WHERE}bumper(?: (?:cover|back on|back|on|up|back together|back in|in place))*|bumper (?:fix|fixed|repair|repaired|reattached|(?:was |is |got )?(?:fixed|repaired|put back|reattached|done))(?: on)?|bumper(?: is)? back on|bumper(?: \\S+){0,6} (?:put|popped|snapped|pushed) it back(?: on| in)?`,{where:1});
  // tires
  act('fill',`(?:put|added?|pumped?|got|gave|threw|shot)(?: (?:some|more|a little|a bit|of|in|it))* air(?: (?:in|into|to|on|for)(?: (?:it|them))?)?(?: ${WHERE}(?:tires?|wheels?|spare|others|other ones?|other 1|rest))?|(?:filled?|inflated?|pumped?|aired?|topped)(?: (?:up|off|out))* ${WHERE}(?:tires?|wheels?|spare|others|other ones?|other 1|rest)(?: (?:up|off|with air|to \\d+(?: psi)?))*|tires? (?:fill|(?:was |were |is |are |all |got |been )*(?:filled|inflated|pumped|aired|topped))(?: (?:up|off|with air))*|(?:aired|inflated|pumped|aired up|pumped up)(?: (?:up|the|both))*(?: (?:front|back|rear|left|right|driver|driver's|passenger|passenger's|side))+|tire fill(?:ing|-up| up)?`,{where:1});
  act('tire',`(?:chang(?:e|ed)|replaced?|swapped?|switched|put on|put|installed|mounted|threw|slapped|stuck)(?: (?:out|on))* ${WHERE}(?:tires?|wheels?|spare|flat)(?: (?:on(?: it)?|out))*|tires? (?:change|(?:was |were |is |are |all |got |been )*(?:changed|replaced|swapped))(?: out)?|spare (?:is |put )?on`,{where:1});
  // the battery
  act('batt',"(?:chang(?:e|ed)|replaced?|swapped?|switched|install(?:ed)?|put)(?: (?:out|in|on|the|a|an|its|car|car's|brand|new|old|dead|another|for|fresh))* battery(?: (?:in|out|for a new one|with a new one))*|battery (?:change|swap|replacement|(?:was |is |has been |got |been )*(?:changed|replaced|swapped|switched))(?: out)?|(?:got|has) a new battery (?:in|now)",{not:(a,b)=>/^ (?:in|of|for|on|from) (?:(?:the|its|my|a|that|car|spare|extra|other) )*(?:key|keys|fob|remote|scanner|flashlight|clicker) /.test(' '+line.slice(at[b]+(/^(?:in|out)$/.test(word(b))?0:word(b).length+1)))||/ (?:key|keys|fob|remote|scanner|flashlight) /.test(' '+T.slice(a,b+1).map(t=>t.t).join(' ')+' ')});
  act('boost',"(?:battery )?(?:boost(?:ed)?|jump ?start(?:ed)?|jump(?:ed)?)(?: (?:start(?:ed)?|the|it|car|its|car's|this|dead|vehicle|off|her|battery|one))*|(?:gave|give)(?: (?:it|the|car|battery|this|her))* (?:a )?(?:boost|jump ?start|jump)|battery (?:boost|(?:was |is |got |been )*(?:boosted|jumped|jump started))|(?:re)?charged (?:up )?(?:the |its )?(?:car )?battery");
  // to and from the shop
  act('fetch',`(?:grabbed|got|picked)(?: (?:it|~+|this one|her))+(?: up)? (?:from|off)(?: (?:the|a))? (?:garage|street|lot|curb|yard|tow ?yard|impound|airport|${SHOP})|(?:retrieved?|retrieving|recovered|fetched|collected)(?: (?:it|~+|the|this|that|car|vehicle|back|from))*(?: ${SHOP})?|(?:vehicle|car) (?:retrieval|(?:was |is |has been |got )?(?:retrieved|recovered|picked up|collected))(?: from ${SHOP})?|(?:picked|pick)(?: (?:it|~+|this one|the car|the vehicle|this car|her)) (?:back )?up(?: from ${SHOP})?|picked up (?:the |this |that )?(?:car|vehicle)(?: from ${SHOP})?|(?:went and |and )?(?:got|brought|took)(?: back)?(?: (?:it|~+|the car|the vehicle|this car))+ (?:back )?from ${SHOP}|(?:went (?:and|to) (?:got|get|grab|grabbed)|grabbed)(?: (?:the|this|that))? (?:car|vehicle)|retrieval`,{also:/ (?:garage|street|lot|curb|yard|impound|airport)$/});
  act('toshop',`(?:took|brought|dropped|drove|sent|delivered|towed|left|got)(?: (?:it|~+|the|this|that|car|vehicle|off|over|her|in|one))* (?:to|at|in) ${SHOP}|took to shop|(?:car |vehicle )?(?:taken|dropped off|brought|sent|towed) (?:to|at) ${SHOP}`);
  // cleaning. "it's clean" says how it is, not what was done
  act('audit',"audit(?:ed|ing)?(?: (?:it|the|this|car|vehicle|one))*|car audit");
  each('no (?:\\S+ )?(?:clean|cleaning|wash)',(a,b)=>{denied.add('clean');keep(a,b)});each("(?:lets|let's|let me) see",(a,b)=>take(a,b));each('(?:(?:add|make|put|leave) )?(?:(?:a|this|that|in|the) )*notes?(?: (?:that|saying|says|it|:|this))*',(a,b)=>take(a,b));
  each('(?:cleaned|scrubbed)(?: (?:off|up|the|its|battery))* (?:terminals?|contacts?|connectors?|corrosion)',(a,b)=>keep(a,b));
  act('clean',"clean (?:it|the|this|that|her|out|up|everything)(?: (?:it|the|this|that|car|vehicle|inside|interior|exterior|outside|up|out|and|real|good|quick))*|(?:cleaned|wash(?:ed)?|vacuum(?:ed)?|wiped?|detailed|scrubbed|swept|tidied|shampooed)(?: (?:it|the|this|that|her|car|vehicle|whole|everything|up|out|down|off|inside|interior|exterior|outside|in|and|seats?|floors?|mats?|floor mats?|windows?|dash|dashboard|trunk|carpets?|all|of|real|quick|real good|cleaned|vacuumed|washed|wiped))+|cleaned|vacuumed|washed|cleaning|(?:took|ran|drove|brought) (?:it|~+|the car|her) (?:to|through) (?:the |a )?car wash|car wash|vacuuming|(?:did|gave it) (?:a |the )?(?:quick |full |good |deep )?(?:clean|wash|wipe ?down|detail)|(?:quick |full |deep )?(?:clean ?up|wipe ?down)",{also:/ (?:dash|dashboard|windows?|seats?|trunk|carpets?|floors?|floor mats?|mats?)(?= |$)/,not:(a,b,t)=>/(?:^| )clean(?: |$)/.test(t)&&!/^(?:did|gave)/.test(t)&&(/ (?:is|was|been) (?:\S+ )?clean|^(?:is|was) /.test(' '+t)||/^(?:is|it's|its|was|looks|look|looking|pretty|very|really|super|nice|so|all|stays|still|are|were|car's|came|kept|not|that's|a|the)$/.test(word(a-1)))});
  each('clean',(a,b)=>{const e=i=>i<0||i>=end||use[i]==='x'||/^[,.!;]$/.test(word(i))||word(i)==='and';if(e(a-1)&&e(b+1)&&!/^(?:it's|is|its)$/.test(word(a-1))){add(R.did,'clean');take(a,b)}});

  // status. x: the words are used up, s: they stay only as part of a longer remark, k: they stay in the note
  const st=(k,src,how='x',ok)=>each(src,(a,b,m)=>{if(ok&&!ok(a,b,m))return;put(k,a,b,how)});
  const part=a=>{let i=a-1,n=0;while(i>=0&&n<6&&!use[i]&&/^(?:is|are|was|were|look|looks|looking|still|all|seem|seems|feel|feels|works|work|working|also|both|pretty|really|'s|on|it|of|the|level|pressure|date|both|number|and|or|reads|sounds)$/.test(word(i))){i--;n++}
    if(use[i]==='x')return false;for(const k of[2,1,0]){const s=line.slice(at[Math.max(0,i-k)]??0,at[i+1]??line.length).trim();if(i-k>=0&&new RegExp("^"+PART+"(?:'s)?$").test(s))return true}return false};
  const BE="(?:(?:it's|its|it is|is|the car is|car is|car's|everything is|everything's|everything|looks|looking|look|seems|all|pretty|still|the car|car|she's|i'd say|overall|mark it|put it as|mark it as|just|really) )*";
  st('notready',BE+"(?:not|isn't|ain't|isnt|aint|wasn't|never)(?: (?:quite|really|yet|even|all))* (?:ready|good to go|all set)(?: (?:yet|to go|for (?:the )?(?:road|rental|members?|customers?)))*|"+BE+'unready');
  each('(?:take|took|put|pull|pulled|mark|taking) (?:it|this|her|the car|this one) out of service',(a,b)=>put('nogood',a,b,'k'));
  st('nogood',BE+"(?:no|not|isn't|ain't|isnt|aint|wasn't)(?: (?:looking|that|very|so|too|really|all|at all|even))* good(?: at all)?|thumbs down|"+BE+"(?:undriveable|undrivable|unsafe|not driv(?:e)?able|not safe(?: to drive)?|out of service|a no go|no go)|(?:it's|its|it is|car is|car's|looks|the car is|that's) (?:really |pretty |very |so )?bad|(?:it |car |audit )?failed(?: (?:the )?audit)?",'x',(a,b,m)=>!part(a)||/undriv|driv|service/.test(m[0]));
  st('look',"(?:needs?|could use|should get|wants?|deserves?|requires?)(?: (?:a|another|someone to|somebody to|to be|to get|to have|further|closer|second|to|quick|be|get|it|give|have))* (?:look(?:ed)?(?: (?:at|over|into))?|check(?:ed)?(?: (?:out|on|up))?|checking(?: out)?|looking (?:at|into)|inspected|attention)|(?:should|must|has to|have to|gotta|got to)(?: (?:be|get|someone|somebody|have))* (?:looked at|looked over|checked(?: out)?|look at (?:it|this))|(?:take|have|get)(?: (?:a|someone|somebody|to|take|another))* look at (?:it|this|the car)|(?:someone|somebody) (?:needs to |should |has to |gotta )?(?:look at|check|check out)(?: (?:it|this|on it))?|needs eyes(?: on it)?",'s',(a,b)=>!blocked(a,1));
  const GO='(?:(?:to|go|goes|going|be|get|taken|brought|sent|dropped|driven|in|into|at|back|off|a|visit|trip|appointment|it|we|gotta|take|bring|over|still|currently|right|now|heading|headed|out) )*';
  st('shop',`(?:needs?|has|have|gotta|got|should|must|requires?|will|i'll|gonna|supposed|still|currently|it's|its|is|was|car's|car is|going|goes|go|headed|heading|send|sending|take|taking|bring|bringing)(?: (?:it|the car))? ${GO}${SHOP}|(?:in|at|for|to) (?:the )?(?:shop|mechanic|body shop|dealer|dealership)|(?:shop|mechanic) (?:needed|time|car|visit)|shop`,'s',(a,b)=>{const n=blocked(a,1);if(n==='no'||/^(?:no|not|doesn't|don't|out|from|left|coffee|barber|gift|pet)$/.test(word(a-1))||/ from (?:the |a )?$/.test(line.slice(0,at[a]))||/^(?:said|says|told|called|guy|already|fixed|did)$/.test(word(b+1))||/ if (?:\S+ )*$/.test(line.slice(0,at[a]).split(/[.!?] /).at(-1)))return false;return true});
  // damage: the remark itself stays in the note
  const DMG="damages?|damaged|scratch(?:es|ed|ing)?|scrap(?:e|es|ed)|scuff(?:s|ed)?|dent(?:s|ed)?|dings?|dinged|crack(?:s|ed)?|chipped|broken|busted|smashed|shattered|bent|torn|ripped|cracked|hanging(?: off| down| loose)|falling off|fell off";
  each(`(?:no|not|0|without|zero|any|isn't|wasn't|aren't|don't|didn't|doesn't|never|free)(?: (?:any|a|see|seeing|find|found|have|has|new|visible|real|major|other|the|single|more|exterior|interior|body|spot|noticed?|notice|there|signs? of|evidence of))* (?:${DMG})(?: (?:or|and|nor|,|no|any|either)+(?: (?:or|no|any|other))* (?:${DMG}))*(?: (?:at all|anywhere|found|seen|that i (?:can |could )?(?:see|saw)|on it|on the car|to report))*|undamaged|(?:damage|scratch|dent) free|(?:didn't|don't|can't|couldn't) (?:see|find|notice) (?:any|a) (?:\\S+ ){0,2}(?:${DMG})`,(a,b)=>keep(a,b));
  each(`(?:fixed|repaired|buffed(?: out)?|removed|popped(?: out)?|touched up) (?:the |a |that |an |its )?(?:\\S+ )?(?:${DMG})(?: out)?`,(a,b)=>keep(a,b));
  each(DMG,(a,b,m)=>put('damage',a,b,/^damaged?$/.test(m[0])?'s':'k'));
  // good
  st('good',"no (?:issues?|problems?|concerns?|complaints)(?: (?:at all|with it|with the car|here|found))*|(?:there's )?nothing wrong(?: with (?:it|the car))?|nothing to report|"+BE+"(?:a ok|a okay|thumbs up|good to go|good to roll|in (?:good|great|perfect|excellent) (?:shape|condition)|all set|passed(?: (?:the |its )?audit)?|ready(?: (?:to go|for (?:the )?(?:road|rental|members?|customers?|next (?:member|customer|renter|driver))|to roll|to rent))?)|"+BE+"(?:good|great|perfect|excellent|fine)(?: (?:overall|condition|shape|car|otherwise|now|today|for now))*",'x',(a,b,m)=>{
    const w=word(b),bare=/^(?:good|great|perfect|excellent|fine|ready|okay)$/.test(w);if(bare&&!use[b+1]&&!/^(?:it's|its|car|the car|all)/.test(m[0])&&/^(?:scratch|scratches|dent|dents|amount|bit|chunk|sized?|morning|afternoon|evening|night|job|luck|deal|news|idea|thing|crack|gas|tires?|brakes?|lights?|battery|interior|air|tread|spot|enough|ding|hit|lord|grief|mess|half|part|portion|damage|damages)$/.test(word(b+1)))return false;
    if(/^(?:runs?|running|drives?|driving|works?)$/.test(word(a-1)))return false;if(/^(?:nothing|hardly|barely|almost|would|will|be|if|until|when|once|not|no|isn't|any)$/.test(word(a-1))&&!use[a-1]&&a===b)return false;if(!/^(?:the car|car|everything)/.test(m[0])&&(bare&&!/ (?:to go|all set)$/.test(' '+m[0])||/^(?:is|are|was|were|looks?|'s)/.test(m[0])||/^(?:is|are|was|were|looks?)$/.test(word(a-1)))&&part(a+(/^(?:is|looks|looking|look|all|still|pretty|seems) /.exec(m[0])?0:0)))return false;return true});
  // needs something: what it needs stays in the note
  each("(?:it |car |still |also |really |just )*(?:needs?|requires?|could use)",(a,b)=>{if(/^(?:i|we|you|they|don't|doesn't|not|no|didn't|won't|if|may|might)$/.test(word(a-1))&&!use[a-1]||word(b)==='need'&&/^(?:i|we)$/.test(word(a-1)))return;const s=/^(?:something|some thing|work|stuff|some work|a few things|some stuff|some things)$/.test(word(b+1))||word(b+1)==='some'&&/^(?:work|stuff|things)$/.test(word(b+2));if(!word(b+1)||use[b+1]==='x')return;
    let e=b;if(s){e=word(b+1)==='some'?b+2:b+1;const last=e+1>=end||EDGE.test(word(e+1))||use[e+1];put('needs',a,e,last?'x':'k')}else put('needs',a,e,'k')});

  for(const k of denied)if(R.did.includes(k)){R.did=R.did.filter(x=>x!==k);ask.push('I heard yes and no on '+{clean:'cleaning',boost:'the boost',batt:'the battery',fill:'filling a tire',tire:'a tire change',bumper:'the bumper',toshop:'the shop',fetch:'picking it up',gascard:'the gas card',gasrun:'the gas run',audit:'the audit'}[k]+'. Tap it if you did it.')}
  /* statuses that can't stand together: the later one after a correction, otherwise neither */
  const NAME={good:'Good',nogood:'No good',notready:'Not ready'};found.sort((x,y)=>x.a-y.a);let list=found;const g=found.filter(x=>x.k==='good'),b=found.filter(x=>x.k==='nogood'||x.k==='notready');
  if(g.length&&b.length){const first=g[0].a<b[0].a?g:b,then=first===g?b:g,mid=' '+line.slice(at[first.at(-1).b+1]??line.length,at[then[0].a+1]??line.length)+' ';
    if(FIX.test(mid)||/ now /.test(mid))list=found.filter(x=>!first.includes(x));else{list=found.filter(x=>!g.includes(x)&&!b.includes(x));ask.push(`I heard both Good and ${NAME[b[0].k]}. Pick one on the form.`);for(const x of[...g,...b])keep2(x.a,x.b)}}
  function keep2(a,b){for(let i=a;i<=b;i++)use[i]='k'}
  for(const x of list)add(R.status,x.k);

  // "gas card" alone, with no number and nothing said about it, can only be the button
  each('(?:(?:and|the|a|did|also|then) )*(?:gas|fuel) card',(a,b)=>{if(blocked(a)||R.gas||/^(?:needs?|need|no|missing|requires?|without|wants?|lost)$/.test(word(a-1)))return;const n=word(b+1);if(n&&!use[b+1]&&!EDGE.test(n))return;const p=word(a-1);if(p&&!use[a-1]&&!EDGE.test(p))return;add(R.did,'gascard');take(a,b)});
  // six digits with nothing said about them: next to a plate, the gas card is the only place for them
  if(R.plate&&!R.gas)for(let i=0;i<end;i++)if(!use[i]&&digits(i)&&!/ (?:mileage|odometer|miles|at|with|for|vin|claim|ticket|case|badge|phone|code)(?: (?:is|reads|says|number|#|:|,|was|around|about))* $/.test(line.slice(0,at[i]))){const r=run6(i);if(r.s.length===6&&!/^(?:miles?|mi|km)$/.test(word(r.b+1))){R.gas=r.s;take(i,r.b);if(!/ (?:gas|fuel) card /.test(line))ask.push(`Nothing said what ${r.s} is, so I put it as the gas card.`);break}i=r.b>i?r.b:i}
  // a long number that says nothing about itself
  for(let i=0;i<end;i++)if(!use[i]&&digits(i)&&word(i).length>=5&&word(i).length<=12&&!/^(?:miles|mi|km|mile)$/.test(word(i+1))&&!/ (?:mileage|odometer|miles|at|mileage's|vin|claim|ticket|case|badge|phone|code)(?: (?:is|reads|says|number|#|:|,|was|around|about))* $/.test(line.slice(0,at[i])))ask.push(`Is ${word(i)} the gas card or the plate? It's in the note.`);

  /* what is left goes in the note, in the words it was said */
  const out=[];let i=0;while(i<end){if(use[i]==='x'){i++;continue}let j=i;while(j<end&&use[j]!=='x')j++;
    let s=i;for(let k=i;k<=j;k++)if(k===j||/^[.!?;,]$/.test(word(k))){if(k>s){let a=s,b=k-1;while(a<=b&&LEAD.has(word(a))&&use[a]!=='k')a++;while(b>=a&&TAIL.has(word(b))&&use[b]!=='k')b--;
        // "the battery is dead on [plate]", "[plate] is dirty": the little word went with the plate
        if(pl[b+1])while(b>a&&/^(?:on|for|of|in|to|at|with|is|the|and|car)$/.test(word(b))&&use[b]!=='k')b--;if(pl[a-1])while(a<b&&/^(?:is|was|it|and|the)$/.test(word(a))&&use[a]!=='k')a++;
        const real=[];for(let q=a;q<=b;q++)if(use[q]==='k'||use[q]!=='s'&&!FILL.has(word(q))&&/[a-z0-9]/.test(word(q)))real.push(q);if(real.length){const said=text.slice(T[a].s,T[b].e),comma=out.length&&word(s-1)===','&&out.at(-1).b===s-2;comma?(out.at(-1).t+=', '+said,out.at(-1).b=k-1):out.push({t:said,b:k-1})}}s=k+1}
    i=j}
  R.note=out.map(x=>x.t.replace(/\s+/g,' ').trim()).map(t=>t[0].toUpperCase()+t.slice(1)).join('. ');
  return R};
}
