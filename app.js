const $ = (q) => document.querySelector(q),
  main = $("main"),
  box = $("dialog"),
  panel = $("#panel");
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const seq = (n) => Array.from({ length: n }, (_, i) => i),
  sum = (a) => a.reduce((x, y) => x + y, 0);
const calendarFormatter=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Tashkent",year:"numeric",month:"2-digit",day:"2-digit"});
function date(n = 0) {
  const parts=calendarFormatter.formatToParts(new Date());
  const get=t=>Number(parts.find(x=>x.type===t).value);
  const d=new Date(get("year"),get("month")-1,get("day"),12);
  d.setDate(d.getDate() + n);
  return d;
}
const iso = (d) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-"),
  day = (n) => iso(date(n));
const names = ["Odatlar", "Marra", "Tarmoq", "Statistika", "Profil"],
  week = ["Ya", "Du", "Se", "Cho", "Pa", "Ju", "Sha"];
const paths = [
  "M4 3h16v18H4z M8 12l3 3 5-6",
  "M12 22V11Q2 12 2 3Q12 2 12 11Q12 3 22 3Q22 13 12 13",
  "M16 21v-2a6 6 0 0 0-12 0v2M14 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0M17 4q6 4 0 7M18 14q4 2 3 7",
  "M4 20V10h3v10zM11 20V3h3v17zM18 20V7h3v13z",
  "M17 7a5 5 0 1 1-10 0a5 5 0 1 1 10 0M3 22a9 8 0 0 1 18 0",
];
const scopes = {
  private: "Faqat men",
  selected: "Tanlanganlar",
  friends: "Tasdiqlangan kuzatuvchilar",
  all: "Hamma",
};
const goods = [
    "🧊 Muz",
    "🌸 Sakura",
    "🦋 Kapalaklar",
    "⛲ Favvora",
    "🏡 Uycha",
    "🐉 Ajdarho",
  ],
  prices = [100, 500, 300, 1000, 2000, 10000];
function fresh() {
  return {
    habits: [],
    tasks: [],
    privacy: {
      habits: "private",
      tasks: "private",
      garden: "private",
      stats: "private",
    },
    selected: [],
    items: [],
    ice: 0,
    frozen: [],
    bonus: {},
    earned: [],
    coins: 0,
  };
}
function readLocal(key, fallback=null) {
  try { return JSON.parse(localStorage.getItem(key)||"null") ?? fallback; }
  catch { return fallback; }
}
function hydrate(data) {
  const state={...fresh(),...data};
  for(const h of state.habits) {
    if(!h.rules?.length)h.rules=[{from:h.start,goal:h.goal,days:[...h.days],unit:h.unit,...(h.mode?{mode:h.mode,interval:h.interval,times:h.times}:{}),...(h.direction?{direction:h.direction}:{})}];
    h.pauses ||= [];
  }
  return state;
}
let cached=readLocal("odat.account"),
  me = cached?.owner || "",
  s = hydrate(cached?.state || readLocal("odat.guest",fresh())),
  pendingSave=!!cached?.pending, writeId=cached?.writeId||"", generation=0, syncRunning=false, syncConflict=false,
  filterText="", filterCategory="", sortHabits="default", filterStatus="all", matrixSize=7, viewExpanded=false, sheetPosition=null,
  page = 0,
  offset = 0,
  network = null,
  tab = 0,
  online = false,
  last = day(),
  timer,
  saveQueue = Promise.resolve(),
  chat = [];
const btn = (label, action, cls = "") =>
  '<button class="' +
  cls +
  '" onclick="' +
  esc(action) +
  '">' +
  label +
  "</button>";
const opts = (obj, v) =>
  Object.entries(obj)
    .map(
      ([k, name]) =>
        '<option value="' +
        k +
        '" ' +
        (k == v ? "selected" : "") +
        ">" +
        name +
        "</option>",
    )
    .join("");
const bar = (p) =>
  '<div class="track"><div style="width:' +
  Math.min(100, p) +
  '%"></div></div>';
function toast(t) {
  let el = $("#toast");
  el.textContent = t;
  clearTimeout(timer);
  timer = setTimeout(() => (el.textContent = ""), 4000);
}
function modal(title, html) {
  panel.innerHTML = "<h2>" + esc(title) + "</h2>" + html;
  box.showModal();
  box.scrollTop = 0;
}
function error(e) {
  if (box.open) {
    let el = $("#error") || panel.appendChild(document.createElement("p"));
    el.id = "error";
    el.textContent = e.message;
  } else toast(e.message);
}
function api(op,data={}){ return updates.track(()=>sendRequest(op,data)); }
async function sendRequest(op, data) {
  let r;
  try {
    r = await fetch("api/" + op, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      ...(typeof AbortSignal!=="undefined"&&AbortSignal.timeout?{signal:AbortSignal.timeout(45000)}:{}),
    });
  } catch {
    throw Error("Server bilan aloqa yo‘q");
  }
  if (!r.headers.get("content-type")?.includes("application/json"))
    throw Error("Bu funksiya uchun Odatbek serveri kerak");
  let a = await r.json();
  if (!r.ok) throw Error(a.error);
  return a;
}
const ruleAt=(h,k)=> (h.rules||[]).filter(r=>r.from<=k).sort((a,b)=>b.from.localeCompare(a.from))[0]||h;
// Calendar periods are anchored to the effective date of each schedule.
const dateIndex=k=>Math.floor(Date.parse(k+"T00:00:00Z")/86400000);
const keyAt=n=>new Date(n*86400000).toISOString().slice(0,10);
const shiftKey=(k,n)=>keyAt(dateIndex(k)+n);
const spanAt=(h,k)=>{const r=ruleAt(h,k),length=r.interval||7,anchor=dateIndex(r.from||h.start),pos=dateIndex(k)-anchor,first=anchor+Math.floor(pos/length)*length;return {first:keyAt(first),last:keyAt(first+length-1),length,target:r.times||1};};
const eligible=(h,k)=>{if(k<h.start||(h.end&&h.end<=k)||(h.pauses||[]).some(r=>r.from<=k&&(!r.to||k<r.to)))return false;const r=ruleAt(h,k);return r.mode==="quota"|| (r.mode==="interval"?(dateIndex(k)-dateIndex(r.from||h.start))%(r.interval||1)===0:r.days.includes(new Date(k+"T12:00").getDay()));};
const skipped=(h,k)=>h.skips?.[k]===true;
const quotaCount=(h,k)=>{const p=spanAt(h,k),r=ruleAt(h,k);let n=0;for(let x=p.first;x<=k&&x<=p.last;x=shiftKey(x,1))if(eligible(h,x)&&ruleAt(h,x)===r&&done(h,x)&&!skipped(h,x))n++;return n;};
const quotaEnd=(h,k)=>{const p=spanAt(h,k),next=shiftKey(k,1);return k===p.last||ruleAt(h,next)!==ruleAt(h,k)||h.end===next;};
const due=(h,k)=>{if(!eligible(h,k)||skipped(h,k))return false;return ruleAt(h,k).mode!=="quota"||done(h,k)||(quotaEnd(h,k)&&quotaCount(h,k)<spanAt(h,k).target);};
const scheduleLabel=(h,k)=>{const r=ruleAt(h,k);if(r.mode==="quota")return r.times+" marta / "+r.interval+" kun";if(r.mode==="interval")return "Har "+r.interval+" kunda";return r.days.length===7?"Har kuni":r.days.map(d=>week[d]).join(", ");};
function habitMetrics(h,end=day(),window=90){
 const start=Math.max(dateIndex(h.start),dateIndex(end)-window+1);let score=0,weight=0,run=0,best=0,completed=0,planned=0;
 for(let d=start;d<=dateIndex(end);d++){const k=keyAt(d);if(!eligible(h,k)||skipped(h,k))continue;const r=ruleAt(h,k);if(done(h,k))completed++;
   if(r.mode==="quota"&&!quotaEnd(h,k))continue;
   if(k===day()&&!done(h,k)&&r.mode!=="quota")continue;
   if(r.mode==="quota"&&k===day()&&quotaCount(h,k)<r.times)continue;
   const value=r.mode==="quota"?Math.min(1,quotaCount(h,k)/r.times):Number(done(h,k));
   score=score*.94+value;weight=weight*.94+1;planned++;if(value===1){run++;best=Math.max(best,run);}else if(!s.frozen.includes(k))run=0;
 }
 return {score:weight?Math.round(100*score/weight):0,completed,planned,run,best};
}
const hasValue=(h,k)=>Object.hasOwn(h.log,k);
const isLimit=(h,k)=>ruleAt(h,k).direction==="max";
const done=(h,k)=>!skipped(h,k)&&(isLimit(h,k)?hasValue(h,k)&&h.log[k]<=ruleAt(h,k).goal:(h.log[k]||0)>=ruleAt(h,k).goal);
const isBinary=(h,k)=>!isLimit(h,k)&&goalAt(h,k)===1&&ruleAt(h,k).unit==="marta";
const habitColors={green:"#087a54",blue:"#2757ad",purple:"#8045ac",orange:"#b35b18",rose:"#b33f68",teal:"#167c85"};
const colorOf=h=>Object.hasOwn(habitColors,h.color)?habitColors[h.color]:habitColors.green;
const statusOf=(h,k)=>!eligible(h,k)?"off":skipped(h,k)?"skip":done(h,k)?"yes":isLimit(h,k)&&hasValue(h,k)?"over":hasValue(h,k)&&h.log[k]>0?"partial":"no";
const amountLabel=(h,k)=>{const r=ruleAt(h,k);return (hasValue(h,k)?h.log[k]:"–")+" / "+(isLimit(h,k)?"≤ ":"")+r.goal+" "+r.unit;};
function daySummary(k){const visible=s.habits.filter(h=>eligible(h,k)),skips=visible.filter(h=>skipped(h,k)).length,complete=visible.filter(h=>done(h,k)).length,waiting=visible.filter(h=>!skipped(h,k)&&!done(h,k)&&!(ruleAt(h,k).mode==="quota"&&quotaCount(h,k)>=spanAt(h,k).target)).length;return {visible:visible.length,skips,complete,waiting};}
const goalAt=(h,k)=>ruleAt(h,k).goal;
function stats(k) {
  let a = s.habits.filter((h) => due(h, k)),
    count = a.filter((h) => done(h, k)).length;
  return {
    count,
    n: a.length,
    p: a.length ? Math.round((count * 100) / a.length) : 0,
  };
}
function streak(h) {
  let n = 0,
    start = h?.start || s.habits.map((x) => x.start).sort()[0];
  if (!start) return 0;
  for (let i = 0; i < 3650; i++) {
    let k = day(-i);
    if (k < start) break;
    if (h ? !due(h, k) : !stats(k).n) continue;
    if (h ? done(h, k) : stats(k).p === 100) n++;
    else if (i && !s.frozen.includes(k)) break;
  }
  return n;
}
function count(h) {
  return Object.keys(h.log).filter((k) => due(h,k)&&done(h, k)).length;
}
const active = () => s.habits.filter((h) => !h.end||h.end>day());
function summary() {
  return {
    stats: { today: stats(day()).p, streak: streak() },
    garden: { level: streak(), trees: active().map(count), items: s.items },
  };
}
function persist() {
  if(me) localStorage.setItem("odat.account",JSON.stringify({owner:me,state:s,pending:pendingSave,writeId}));
  else localStorage.setItem("odat.guest",JSON.stringify(s));
}
function syncStatus(message="") {
  const el=$("#sync"); if(el) el.textContent=message;
}
function save() {
  syncAlarms();s.summary=summary();
  if(me){pendingSave=true;generation++;writeId=Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");}
  try{persist();}catch(e){syncStatus("Qurilma xotirasi to‘la. Zaxira nusxasini hozir yuklab oling!");throw e;}
  if(me){syncStatus("Qurilmada saqlandi · sinxronizatsiya kutilmoqda");flushSync();}
}
function flushSync() {
  if(!me||!pendingSave||syncRunning||syncConflict||!navigator.onLine)return saveQueue;
  syncRunning=true;
  saveQueue=(async()=>{
    while(me&&pendingSave&&!syncConflict&&navigator.onLine){
      const owner=me, source=s, gen=generation, snapshot=structuredClone(s), id=writeId;
      try {
        const result=await api("save",{owner,state:snapshot,writeId:id});
        if(owner!==me||source!==s)return;
        s.revision=typeof result==="number"?result:result.revision;
        if(result.economy){
          const e=result.economy;
          if(gen===generation)Object.assign(s,e);
          else {s.coins=Math.max(0,s.coins+e.coins-snapshot.coins);s.earned=[...new Set([...e.earned,...s.earned])];}
          $("#wallet").textContent="🪙 "+s.coins;
        }
        if(gen===generation)pendingSave=false;
        persist();syncStatus(pendingSave?"Qurilmada saqlandi · sinxronizatsiya kutilmoqda":"");
      }catch(e){
        syncConflict=/Boshqa qurilmada/.test(e.message);
        syncStatus(syncConflict?"Ikki qurilmada o‘zgarish bor. Profil → Sinxronizatsiya orqali hal qiling.":"Qurilmada saqlandi. "+e.message);break;
      }
    }
  })().finally(()=>{syncRunning=false;});
  return saveQueue;
}
async function resolveSync(){
  if(!confirm("Serverdagi holatni tiklashdan oldin mahalliy nusxa yuklab olinadi. Davom etasizmi?"))return;
  await saveQueue;backup();
  try{const a=await api("session");if(a.me!==me)throw Error("Avval aynan shu hisobga kiring");s=hydrate(a.state||fresh());pendingSave=false;syncConflict=false;persist();syncStatus();go(4);}catch(e){error(e);}
}
function go(i = page) {
  if (page !== i) {
    offset = 0;
    scrollTo(0, 0);
  }
  page = i;
  document.body.classList.toggle("habit-home",i===0);
  box.close();
  $("#wallet").textContent = "🪙 " + s.coins;
  $("#avatar").textContent = (me || "M")[0].toUpperCase();
  if(photo(s.photo))$("#avatar").innerHTML=photo(s.photo,"Profil");
  $("#avatar").setAttribute("aria-label","Profil");
  $("#timerBadge").hidden=!s.runningTimer;
  $("nav").innerHTML = names
    .map((n, j) =>
      btn(
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="' +
          paths[j] +
          '"/></svg>' +
          n,
        "go(" + j + ")",
        page === j ? "active" : "",
      ),
    )
    .join("");
  [home, marra, social, report, profile][page]();
}
function draw() {
  let a = summary().garden;
  garden($("main canvas"), a.level, a.trees, a.items);
}
function cellView(h,i,t,selected){
  const key=day(t), enabled=eligible(h,key), checked=done(h,key), status=statusOf(h,key), binary=isBinary(h,key);
  const missing=status==="no"&&((t<0&&due(h,key))||hasValue(h,key));
  const note=!!h.notes?.[key];
  const glyph=!enabled?'–':skipped(h,key)?'↷':binary?(checked?'✓':missing?'×':'○'):hasValue(h,key)?esc(String(h.log[key])):missing?'×':'○';
  const label=!enabled?'Rejada yo‘q':checked?'Bajarildi':status==='skip'?'O‘tkazildi':status==='partial'?'Qisman':status==='over'?'Limit oshdi':missing?'Bajarilmadi':'Belgilanmagan';
  return `<button type="button" class="tick ${status} ${binary?"binary":"numeric"}${missing?' missed':''}${selected?' selected-day':''}${note?' has-note':''}" data-day="${key}" data-index="${i}" data-offset="${t}" ${enabled?'':'disabled'} aria-label="${esc(h.name)} · ${key} · ${label}${note?' · Izoh mavjud':''}" aria-pressed="${checked}" title="${label}${note?' · Izoh mavjud':''}">${glyph}</button>`;
}
// A touch hold opens only the note editor. Moving/scrolling cancels the hold.
// Right-click (and Shift+Enter) keeps all day actions accessible.
function bindHabitGestures(sheet){
  if(!sheet)return;
  let hold=null, suppressed=null;
  const cancel=()=>{if(hold){clearTimeout(hold.timer);hold=null;}};
  const cell=e=>e.target.closest?.('button.tick:not(:disabled)');
  sheet.addEventListener('pointerdown',e=>{
    cancel();const el=cell(e);if(!el||e.button!==0)return;
    suppressed=null;
    hold={el,id:e.pointerId,type:e.pointerType,x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
      if(!hold||hold.el!==el)return;cancel();suppressed=el;
      editNote(+el.dataset.index,el.dataset.day);
    },550)};
  });
  sheet.addEventListener('pointermove',e=>{if(hold&&e.pointerId===hold.id&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>10)cancel();});
  sheet.addEventListener('pointerup',cancel);sheet.addEventListener('pointercancel',cancel);sheet.addEventListener('pointerleave',cancel);
  sheet.addEventListener('scroll',cancel,{passive:true});
  sheet.addEventListener('click',e=>{const el=cell(e);if(!el)return;if(suppressed===el){suppressed=null;if(e.detail!==0){e.preventDefault();return;}}mark(+el.dataset.index,+el.dataset.offset);});
  sheet.addEventListener('contextmenu',e=>{const el=cell(e);if(!el)return;e.preventDefault();if(suppressed===el)return;const touch=hold?.el===el&&hold.type==='touch';cancel();if(touch){suppressed=el;editNote(+el.dataset.index,el.dataset.day);}else markOptions(+el.dataset.index,el.dataset.day);});
  sheet.addEventListener('keydown',e=>{const el=cell(e);if(el&&e.shiftKey&&e.key==='Enter'){e.preventDefault();markOptions(+el.dataset.index,el.dataset.day);}});
}
function home() {
  const k=day(offset), overview=daySummary(k);
  const days=seq(matrixSize).map(j=>offset+j-matrixSize+1);
  const list=s.habits.map((h,i)=>({h,i})).filter(({h})=>h.start<=k&&(!h.end||h.end>k));
  const when=date(offset);
  const stamp=when.getDate()+"-"+["yanvar","fevral","mart","aprel","may","iyun","iyul","avgust","sentabr","oktabr","noyabr","dekabr"][when.getMonth()];
  const seven=seq(7).map(j=>stats(day(offset+j-6))), weeklyDone=sum(seven.map(x=>x.count)),weeklyTotal=sum(seven.map(x=>x.n));
  const oldSheet=$(".habit-sheet");
  if(oldSheet)sheetPosition={date:oldSheet.dataset.date,length:+oldSheet.dataset.length,left:oldSheet.scrollLeft};
  const activeFilter=!!(filterText||filterCategory||filterStatus!=="all"||sortHabits!=="default");
  main.innerHTML=`<div class="row simple-head"><h1>Odatlar</h1>${btn("＋ Odat","newHabit()","primary")}</div>
   <div class="row simple-date"><button aria-label="Oldingi kun" onclick="if(offset>-36500){offset--;go()}">‹</button>
   <button class="plain" onclick="offset=0;go()">${offset?stamp+' · Bugunga qaytish':'Bugun, '+stamp}</button>
   <button aria-label="Keyingi kun" onclick="offset++;go()" ${offset?'':'disabled'}>›</button></div>
   <details class="habit-tools" ${viewExpanded?'open':''} ontoggle="viewExpanded=this.open"><summary><span>Jadval va filtrlar${activeFilter?' · faol':''}</span><small>${matrixSize} kun</small></summary>
     <div class="row view-controls"><label>Sana<input type="date" max="${day()}" value="${k}" onchange="jumpDate(this.value)"></label><label>Jadval<select onchange="matrixSize=+this.value;home()">${opts({7:"7 kun",14:"14 kun",30:"30 kun"},matrixSize)}</select></label></div>
     ${list.length?`<div class="habit-filters"><input type="search" id="habitSearch" aria-label="Odatlarni izlash" placeholder="Odat izlash" value="${esc(filterText)}" oninput="filterText=this.value;filterHabits()"><select aria-label="Kategoriya" onchange="filterCategory=this.value;filterHabits()">${opts({"":"Barcha kategoriyalar","Sog‘liq":"Sog‘liq","Ta’lim":"Ta’lim",Ish:"Ish",Shaxsiy:"Shaxsiy",Boshqa:"Boshqa"},filterCategory)}</select><select aria-label="Saralash" onchange="sortHabits=this.value;filterHabits()">${opts({default:"Qo‘lda tartiblash",name:"Nom bo‘yicha",pending:"Bajarilmaganlar oldin",strength:"Odat kuchi bo‘yicha"},sortHabits)}</select><select aria-label="Holati" onchange="filterStatus=this.value;filterHabits()">${opts({all:"Barchasi",waiting:"Bajarilmagan",done:"Bajarilgan",skipped:"O‘tkazilgan",scheduled:"Rejadagi"},filterStatus)}</select></div>`:''}</details>
   ${list.length?`<div class="habit-summary" aria-label="Kunlik va haftalik natijalar"><div><b>${overview.complete}/${overview.visible}</b><small> Kunlik</small></div><div><b>${weeklyDone}/${weeklyTotal}</b><small> Haftalik</small></div><div><small>${overview.waiting} qoldi${overview.skips?' · '+overview.skips+' o‘tkazildi':''}</small></div></div>
   <div class="habit-sheet" data-date="${k}" data-length="${matrixSize}" style="--history-columns:${matrixSize}"><div class="matrix dates"><small>Odat</small>${days.map(t=>`<span class="${t===offset?'selected-day':''}" title="${day(t)}">${week[date(t).getDay()]}<b>${date(t).getDate()}</b></span>`).join('')}</div>
    ${list.map(({h,i})=>`<article class="matrix row" data-habit="${i}" style="--habit-color:${colorOf(h)}">
      <div class="habit-name"><div class="name-line">${photo(h.photo)||'<span class="habit-symbol">'+esc(h.icon)+'</span>'}${btn(esc(h.name),"detail("+i+")","plain")}${h.pinned?'<span class="habit-pinned" aria-label="Mahkamlangan">★</span>':""}<button class="habit-more" aria-label="${esc(h.name)} · holat menyusi" onclick="rowMenu(${i},'${k}')">⋯</button></div>
        <small class="habit-goal">${esc(scheduleLabel(h,k))} · ${esc(amountLabel(h,k))}</small>${ruleAt(h,k).mode==="quota"?`<small>${quotaCount(h,k)}/${spanAt(h,k).target} davr maqsadi</small>`:""}
        ${noteLink(i,k)}
      </div>${days.map(t=>cellView(h,i,t,t===offset)).join('')}</article>`).join('')}</div>
      <p id="habitEmpty" class="muted" hidden>Mos odatlar topilmadi.</p><div class="habit-key"><span>✓ Bajarildi</span><span>× Bajarilmadi</span><span>○ Belgilanmagan</span><small>Izoh uchun katakni uzoq bosing.</small></div>`:''}
   ${!list.length?'<section><b>Bu kunga odat belgilanmagan</b><p class="muted">Har kuni kichik bir qadamdan boshlang.</p>'+(!offset?btn("📖 Kitob o‘qish · 20 daqiqa","edit(-1,true)","full")+btn("＋ Yangi odat","newHabit()","primary full"):btn("Bugunga qaytish","offset=0;go()"))+"</section>":""}
   <section class="daily-tasks"><h3>Kunlik ishlar</h3>${s.tasks.map((t,i)=>(t.date===k?'<div class="row">'+btn((t.ok?"✅ ":"○ ")+esc(t.name),"s.tasks["+i+"].ok=!s.tasks["+i+"].ok;save();go()","plain")+btn("×","s.tasks.splice("+i+",1);save();go()")+"</div>":"")).join("")}
   <form onsubmit="task(event)"><input required maxlength="80" name="title" placeholder="Masalan, kutubxonaga borish"><div class="row"><select name="scope">${opts({"":"Profil sozlamasi",...scopes},"")}</select><button>Qo‘shish</button></div></form></section>`;
  filterHabits();const sheet=$(".habit-sheet");if(sheet){bindHabitGestures(sheet);sheet.scrollLeft=sheetPosition?.date===k&&sheetPosition.length===matrixSize?sheetPosition.left:sheet.scrollWidth;}
}
function jumpDate(k){const n=dateIndex(k)-dateIndex(day());if(Number.isFinite(n)&&n<=0&&n>=-36500){offset=n;go();}}
function filterHabits(){
 const rows=[...document.querySelectorAll("[data-habit]")],key=day(offset),scores=new Map();
 for(const el of rows){const h=s.habits[Number(el.dataset.habit)],st=statusOf(h,key);let waiting=eligible(h,key)&&!done(h,key)&&!skipped(h,key)&&!(ruleAt(h,key).mode==="quota"&&quotaCount(h,key)>=spanAt(h,key).target);
 el.hidden=!(h.name+" "+(h.description||"")).toLowerCase().includes(filterText.toLowerCase())||!!filterCategory&&(h.category||"Boshqa")!==filterCategory||!(filterStatus==="all"||filterStatus==="done"&&st==="yes"||filterStatus==="skipped"&&st==="skip"||filterStatus==="scheduled"&&st!=="off"||filterStatus==="waiting"&&waiting);
 if(sortHabits==="strength")scores.set(h.id,habitMetrics(h).score);}
 const parent=rows[0]?.parentElement;
 rows.sort((a,b)=>{const x=s.habits[Number(a.dataset.habit)],y=s.habits[Number(b.dataset.habit)];return Number(!!y.pinned)-Number(!!x.pinned)||(sortHabits==="name"?x.name.localeCompare(y.name):sortHabits==="pending"?Number(done(x,key))-Number(done(y,key)):sortHabits==="strength"?scores.get(y.id)-scores.get(x.id):0)||Number(a.dataset.habit)-Number(b.dataset.habit)});
 if(parent)rows.forEach(el=>parent.append(el));const empty=$("#habitEmpty");if(empty)empty.hidden=rows.some(el=>!el.hidden);
}
function moveHabit(i,delta){const j=i+delta;if(j<0||j>=s.habits.length)return;[s.habits[i],s.habits[j]]=[s.habits[j],s.habits[i]];sortHabits="default";save();go();}
function pinHabit(i){s.habits[i].pinned=!s.habits[i].pinned;save();go();}
function rowMenu(i,k){const h=s.habits[i];modal(h.name,`<div class="row">${btn(h.pinned?"Mahkamdan olish":"★ Mahkamlash","pinHabit("+i+")")}${btn("↑","moveHabit("+i+",-1)")}${btn("↓","moveHabit("+i+",1)")}</div>${eligible(h,k)?btn("Kun holati","markOptions("+i+",'"+k+"')","full primary"):""}${btn("Odat tafsiloti","detail("+i+")","full")}${btn("Tahrirlash","edit("+i+")","full")}${btn("Arxivlash","archiveHabit("+i+")","full")}`);}
const habitTemplates=[
 {name:"Kitob o‘qish",icon:"📖",goal:20,unit:"daqiqa",category:"Ta’lim",color:"blue"},
 {name:"Sport",icon:"💪",goal:30,unit:"daqiqa",category:"Sog‘liq",mode:"quota",times:3,interval:7,color:"orange"},
 {name:"Nemis tili",icon:"🇩🇪",goal:15,unit:"daqiqa",category:"Ta’lim",color:"purple"},
 {name:"Suv ichish",icon:"💧",goal:1,unit:"litr",category:"Sog‘liq",color:"teal"},
 {name:"Telefon vaqti",icon:"🌙",goal:60,unit:"daqiqa",category:"Shaxsiy",direction:"max",color:"rose"}
];
function newHabit(){modal("Yangi odat",btn("＋ Mustaqil yaratish","edit(-1)","primary full")+'<section><h3>Tayyor shablonlar</h3>'+habitTemplates.map((h,i)=>btn(h.icon+" "+esc(h.name)+" · "+esc(h.unit),"edit(-1,false,"+i+")","full")).join("")+'</section>');}

function task(e) {
  e.preventDefault();
  let f = new FormData(e.target);
  if (!f.get("title").trim()) return;
  s.tasks.push({
    name: f.get("title"),
    date: day(offset),
    scope: f.get("scope"),
    ok: false,
  });
  save();
  go();
}
function edit(i, book = false, template=-1) {
  let h = s.habits[i] || {
    icon: book ? "📖" : "🌱",
    name: book ? "Kitob o‘qish" : "",
    goal: book ? 20 : 1,
    unit: book ? "daqiqa" : "marta",
    days: seq(7),
    ...(habitTemplates[template]||{}),
  };
  modal(
    i < 0 ? "Yangi odat" : "Odatni tahrirlash",
    `<form onsubmit="update(event,${i})"><label>Nomi<input required maxlength="50" name="title" value="${esc(h.name)}"></label><label>Ta’rif yoki savol<input name="description" maxlength="160" placeholder="Nima uchun bu odat muhim?" value="${esc(h.description)}"></label><label>Rang<select name="color">${opts({green:"Yashil",blue:"Ko‘k",purple:"Binafsha",orange:"To‘q sariq",rose:"Pushti",teal:"Moviy-yashil"},h.color||"green")}</select></label><label>Belgi<select name="icon">${opts(Object.fromEntries(["🌱", "📖", "🏃", "💧", "🕌", "💪", "🎓", "🌙", "☀️", "🇩🇪"].map((v) => [v, v])), h.icon)}</select></label>
 <label>Odat turi<select name="kind" onchange="habitForm(this.form)">${opts({yesno:"Ha / yo‘q",number:"Miqdor bilan"},h.direction!=="max"&&h.goal===1&&h.unit==="marta"?"yesno":"number")}</select></label><div class="grid" id="quantityFields"><label>Maqsad turi<select name="direction" onchange="habitForm(this.form)">${opts({min:"Kamida",max:"Ko‘pi bilan"},h.direction||"min")}</select></label><label>Maqsad<input type="number" name="goal" min="0" max="100000" step=".1" required value="${h.goal}"></label><label>Birlik<input name="unit" list="habitUnits" required maxlength="20" value="${esc(h.unit)}"><datalist id="habitUnits">${["marta","daqiqa","soat","km","litr","sahifa","so‘z","qadam"].map(x=>'<option value="'+x+'">').join("")}</datalist></label></div>
 <label>Takrorlanish<select name="mode" onchange="habitForm(this.form)">${opts({weekdays:"Hafta kunlari",interval:"Har N kunda",quota:"N kunda X marta"},h.mode||"weekdays")}</select></label>
 <div id="frequencyFields" class="grid"><label>Kun oralig‘i<input type="number" name="interval" min="1" max="365" value="${h.mode&&h.mode!=="weekdays"&&Number.isInteger(h.interval)?h.interval:7}"></label><label id="timesField">Necha marta<input type="number" name="times" min="1" max="365" value="${h.mode==="quota"&&Number.isInteger(h.times)?h.times:3}"></label></div>
 <div id="weekdayFields" class="week">${[1, 2, 3, 4, 5, 6, 0].map((j) => "<label>" + week[j] + '<br><input type="checkbox" name="days" value="' + j + '" ' + (h.days.includes(j) ? "checked" : "") + "></label>").join("")}</div>
 <label>Kategoriya<select name="category">${opts(Object.fromEntries(["Sog‘liq","Ta’lim","Ish","Shaxsiy","Boshqa"].map(x=>[x,x])),h.category||"Boshqa")}</select></label>${choosePhoto(h.photo)}<label>Eslatma · ${nativeAlerts?"telefon bildirishnomasi":"ilova ochiq bo‘lganda"}<input type="time" name="time" value="${esc(h.time)}"></label>
 <label>Kim ko‘radi?<select name="scope">${opts({ "": "Profil sozlamasi", ...scopes }, h.scope || "")}</select></label>
 <small>Murakkab jadval eslatmasi ilova ochiq bo‘lganda ishlaydi. Mavjud odat jadvali ertadan o‘zgaradi; tarix saqlanadi.</small><button class="full primary">Saqlash</button></form>`,
  );
  habitForm(panel.querySelector("form"));
}
function habitForm(f){const mode=f.elements.mode.value,binary=f.elements.kind.value==="yesno";$("#quantityFields").hidden=binary;$("#weekdayFields").hidden=mode!=="weekdays";$("#frequencyFields").hidden=mode==="weekdays";$("#timesField").hidden=mode!=="quota";f.elements.goal.disabled=binary;f.elements.unit.disabled=binary;f.elements.direction.disabled=binary;f.elements.goal.min=f.elements.direction.value==="max"?"0":".1";f.elements.interval.disabled=mode==="weekdays";f.elements.times.disabled=mode!=="quota";}
function update(e, i) {
  e.preventDefault();
  let f = new FormData(e.target),
    days = f.getAll("days").map(Number),
    name = f.get("title").trim();
  const mode=f.get("mode")||"weekdays",interval=Number(f.get("interval")||1),times=Number(f.get("times")||1),binary=f.get("kind")==="yesno",direction=binary?"min":f.get("direction")||"min",goal=binary?1:Number(f.get("goal")),unit=binary?"marta":String(f.get("unit")||"").trim();
  if (!name||!["min","max"].includes(direction)||!["weekdays","interval","quota"].includes(mode)||!unit||unit.length>20||!Number.isFinite(goal)||goal<(direction==="max"?0:.1)||goal>100000||(mode==="weekdays"&&!days.length)||!Number.isInteger(interval)||interval<1||interval>365||(mode==="quota"&&(!Number.isInteger(times)||times<1||times>interval))) return error(Error("Nom va takrorlanishni to‘g‘ri kiriting"));
  if(mode!=="weekdays")days=seq(7);
  let h = {
    ...(s.habits[i] || {
      start: day(),
      log: {},
      id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
    }),
    days,
    name,
    category:f.get("category"),
    photo:e.target.querySelector(".preview img")?.src||"",
    icon: f.get("icon"),
    goal,unit,direction,description:String(f.get("description")||"").trim().slice(0,160),color:Object.hasOwn(habitColors,f.get("color"))?f.get("color"):"green",
    mode,interval,times,
    time: f.get("time"),
    scope: f.get("scope"),
  };
  const prior=i<0?null:s.habits[i];
  h.rules=prior?.rules?structuredClone(prior.rules):[];
  // Changed goals and weekdays take effect tomorrow; past and today's records stay intact.
  const effective=prior?day(1):h.start;
  h.rules=h.rules.filter(r=>r.from<effective);
  const next={goal:h.goal,days:[...h.days],unit:h.unit,mode,interval,times,direction};
  // A name/photo-only edit must not restart the frequency period.
  const oldRule=prior&&ruleAt(prior,effective);
  const equivalent=oldRule&&oldRule.goal===next.goal&&(oldRule.direction||"min")===direction&&oldRule.unit===next.unit&&String([...oldRule.days].sort())===String([...next.days].sort())&&(oldRule.mode||"weekdays")===mode&&(mode==="weekdays"||oldRule.interval===interval)&&(mode!=="quota"||oldRule.times===times);
  if(!equivalent)h.rules.push({from:effective,...next});else if(oldRule.from===effective)h.rules.push(oldRule);
  if(i<0)s.habits.push(h);else s.habits[i]=h;
  if(h.time&&!muted()&&(nativeAlerts||window.Notification?.permission==="default"))requestAlerts(false);
  offset = 0;
  save();
  go(0);
}
// One private note for each habit and local calendar date.
function noteLink(i,k){
  const value=s.habits[i].notes?.[k]||"";
  return `<button type="button" class="note-link" onclick="editNote(${i},'${k}')"><span>✎ ${value?'Izohni tahrirlash':'Izoh qo‘shish'}</span>${value?'<span class="note-preview">'+esc(value)+'</span>':''}</button>`;
}
function noteHistory(i){
  const h=s.habits[i], dates=Object.keys(h.notes||{}).filter(k=>/^\d{4}-\d{2}-\d{2}$/.test(k)).sort().reverse();
  if(!dates.length)return "";
  return `<details class="note-history"><summary>Izohlar tarixi · ${dates.length}</summary>${dates.map(k=>`<button type="button" class="note-link" onclick="editNote(${i},'${k}')"><b>${k} · ${done(h,k)?'Bajarildi':'Bajarilmadi'}</b><span class="note-text">${esc(h.notes[k])}</span></button>`).join('')}</details>`
}
function editNote(i,k){
  const h=s.habits[i],value=h.notes?.[k]||"",ok=done(h,k);
  modal(h.name,`<p class="muted">${k} · ${ok?'✓ Bajarildi':'○ Bajarilmadi'}</p>
   <form id="noteForm" onsubmit="storeNote(event,${i},'${k}')">
   <label for="noteText">Shaxsiy izoh</label>
   <textarea id="noteText" rows="5" maxlength="1000" required placeholder="${ok?'Nima yaxshi chiqdi?':'Nima to‘sqinlik qildi? Ertaga nimani o‘zgartirasiz?'}" oninput="document.getElementById('noteCount').textContent=this.value.length">${esc(value)}</textarea>
   <div class="row"><small>Faqat sizga ko‘rinadi</small><small><span id="noteCount">${value.length}</span> / 1000</small></div>
   <button class="primary full">Izohni saqlash</button></form>
   ${value?`<button class="full" onclick="this.hidden=true;document.getElementById('deleteNote').hidden=false">Izohni o‘chirish</button>
   <div id="deleteNote" hidden><p>Shu kundagi izoh o‘chirilsinmi?</p>
   <button onclick="storeNote(null,${i},'${k}')">Ha, o‘chirish</button>
   <button onclick="this.parentElement.hidden=true;this.parentElement.previousElementSibling.hidden=false">Bekor qilish</button></div>`:''}`);
}
function storeNote(event,i,k){
  event?.preventDefault();
  const value=event?$("#noteText").value.trim():"",h=s.habits[i],previous=h.notes;
  if(event&&!value)return error(Error("Izoh matnini kiriting."));
  h.notes={...previous};
  if(value)h.notes[k]=value;else delete h.notes[k];
  try{
    if(me && new TextEncoder().encode(JSON.stringify(s)).length>890000&&value)throw Error();
    save();
  }catch{
    h.notes=previous;
    return error(Error("Saqlash uchun joy yetmadi. Izohni qisqartiring yoki eski rasmni olib tashlang."));
  }
  go();
  if(!me)toast(value?"Izoh saqlandi":"Izoh o‘chirildi");
  else saveQueue.then(()=>{if(!$("#sync").textContent)toast(value?"Izoh saqlandi":"Izoh o‘chirildi")});
}

let historyShift=0;
function historyCalendar(i){const h=s.habits[i],d=date();d.setDate(1);d.setMonth(d.getMonth()+historyShift);const first=iso(d),last=new Date(d.getFullYear(),d.getMonth()+1,0,12).getDate(),pad=(d.getDay()+6)%7;return `<div class="row"><button onclick="historyShift--;detail(${i},true)" aria-label="Oldingi oy">‹</button><b>${d.toLocaleDateString("uz-UZ",{month:"long",year:"numeric"})}</b><button onclick="historyShift++;detail(${i},true)" ${historyShift===0?"disabled":""} aria-label="Keyingi oy">›</button></div><div class="history-calendar">${[1,2,3,4,5,6,0].map(x=>'<small>'+week[x]+'</small>').join("")}${seq(pad).map(()=>"<span></span>").join("")}${seq(last).map(j=>{const k=shiftKey(first,j),valid=eligible(h,k)&&k<=day(),state=!valid?"off":statusOf(h,k);return `<button class="history-day ${state}" ${valid?"":"disabled"} aria-label="${k} · ${state==="yes"?"Bajarildi":state==="skip"?"O‘tkazildi":state==="partial"?"Qisman":state==="over"?"Limit oshdi":state==="off"?"Rejada yo‘q":"Bajarilmadi"}" onclick="markOptions(${i},'${k}')">${j+1}</button>`}).join("")}</div><small>✓ Bajarildi · ↷ O‘tkazildi · ◔ Qisman · ! Limit oshdi · ○ Bajarilmadi</small>`;}
function detail(i,keep=false) {
  if(!keep)historyShift=0;
  let h = s.habits[i], n = count(h), m=habitMetrics(h), all=habitMetrics(h,day(),3650);
  modal(
    h.name,
    `<div class="habit-detail-top" style="--habit-color:${colorOf(h)}">${h.description?`<p>${esc(h.description)}</p>`:""}<small>${esc(scheduleLabel(h,day()))}</small><h2>${m.score}%</h2><span>Odat kuchi · oxirgi 90 kun</span>${bar(m.score)}</div><div class="grid habit-metrics"><article><small>Jami bajarilgan kunlar</small><h2>${n}</h2></article><article><small>Eng uzun ketma-ketlik (10 yilgacha)</small><h2>${all.best}</h2></article><article><small>Joriy ketma-ketlik (kun/davr)</small><h2>${all.run}</h2></article><article><small>Oxirgi 90 kun bajarilgan</small><h2>${m.completed}</h2></article></div>
 <section><h3>Oxirgi 30 kun</h3>${habitBreakdown(h)}</section><section><h3>Natijalar taqvimi</h3>${historyCalendar(i)}</section>
 <section><h3>Odat kuchi · so‘nggi 8 hafta</h3><div class="habit-trend">${seq(8).map(j=>{let p=habitMetrics(h,day((j-7)*7)).score;return `<div title="${day((j-7)*7)}: ${p}%"><span>${p}%</span><i style="height:${Math.max(3,p)}%"></i></div>`}).join("")}</div></section>
 ${ruleAt(h,day()).mode==="quota"?`<p>Joriy davr: ${quotaCount(h,day())}/${spanAt(h,day()).target} · ${spanAt(h,day()).first} — ${spanAt(h,day()).last}</p>`:""}
 ${eligible(h,day())?btn("Bugungi holat", "markOptions("+i+",'"+day()+"')","full"):""}
 ${ruleAt(h,day()).unit === "daqiqa" && !isLimit(h,day()) && eligible(h, day()) ? btn("◷ Taymer · " + goalAt(h,day()) + " daqiqa", "startTimer(" + i + ")", "primary full") : ""}
 ${noteHistory(i)}
 ${btn("Tahrirlash", "edit(" + i + ")", "full")}${btn("Arxivlash", "archiveHabit("+i+")", "full")}`,
  );

}
function habitBreakdown(h){const days=seq(30).map(j=>day(j-29)),counts={yes:0,skip:0,partial:0,over:0,no:0,off:0};let measured=0,total=0;const unit=ruleAt(h,day()).unit;for(const k of days){counts[statusOf(h,k)]++;if(eligible(h,k)&&!skipped(h,k)&&hasValue(h,k)&&ruleAt(h,k).unit===unit){total+=h.log[k];measured++;}}
 return `<div class="habit-miniheat" style="--habit-color:${colorOf(h)}">${days.map(k=>`<span class="${statusOf(h,k)}" title="${k}: ${esc(amountLabel(h,k))}"></span>`).join("")}</div><div class="habit-breakdown"><span>✓ ${counts.yes} bajarilgan</span><span>◔ ${counts.partial} qisman</span><span>↷ ${counts.skip} o‘tkazilgan</span>${counts.over?`<span>! ${counts.over} limit oshgan</span>`:""}<span>○ ${days.filter(k=>due(h,k)&&k<day()&&!done(h,k)).length} rejada bajarilmagan</span></div>${!isBinary(h,day())?`<p>Jami: <b>${Number(total.toFixed(2))} ${esc(unit)}</b> · O‘lchangan kun: ${measured} · O‘rtacha: <b>${measured?Number((total/measured).toFixed(2)):0}</b></p>`:""}<small>Erkin jadvalda majburiy davr yakuni hisoblanadi.</small>`;}
function archiveHabit(i){if(!confirm("Odat arxivlansinmi? Tarixi saqlanadi."))return;let h=s.habits[i];h.end=day(1);save();go();}
function restoreHabit(i){let h=s.habits[i];if(h.end&&h.end<day())(h.pauses||=[]).push({from:h.end,to:day()});delete h.end;save();go();}
let clock;
function startTimer(i) {
  const h=s.habits[i], current=s.runningTimer;
  if(current&&current.id!==h.id)return toast("Avval faol taymerni yakunlang.");
  if(!current&&isLimit(h,day()))return toast("Limitli odat uchun taymer mavjud emas");
  if(!current){s.runningTimer={id:h.id,key:day(),left:goalAt(h,day())*60000,end:Date.now()+goalAt(h,day())*60000};save();}
  modal(h.name,'<h1 id="clock"></h1><p>Taymer boshqa bo‘limda ham davom etadi.</p>'+btn("Pauza / Davom ettirish","pauseTimer()","full")+btn("To‘xtatish","stopTimer()","full"));
  $("#timerBadge").hidden=false;tickTimer();
}
function pauseTimer(){let t=s.runningTimer;if(!t)return;if(t.end){t.left=Math.max(0,t.end-Date.now());t.end=0;}else t.end=Date.now()+t.left;save();tickTimer();}
function stopTimer(){delete s.runningTimer;save();box.close();$("#timerBadge").hidden=true;}
function openTimer(){let i=s.habits.findIndex(h=>h.id===s.runningTimer?.id);if(i>=0)startTimer(i);}
function tickTimer(){let t=s.runningTimer;if(!t)return;let ms=t.end?Math.max(0,t.end-Date.now()):t.left,seconds=Math.ceil(ms/1000);if($("#clock"))$("#clock").textContent=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");if(!ms&&t.end){let i=s.habits.findIndex(h=>h.id===t.id);delete s.runningTimer;if(i>=0){const k=t.key, diff=Math.round((new Date(k+"T12:00")-new Date(day()+"T12:00"))/86400000);record(i,diff,goalAt(s.habits[i],k),true);$("#timerBadge").hidden=true;}else save();}}
clock=setInterval(tickTimer,500);
function markOptions(i,k){const h=s.habits[i],t=dateIndex(k)-dateIndex(day());if(!eligible(h,k)||k>day())return;const binary=isBinary(h,k);modal(h.name,`<p>${k} · ${esc(scheduleLabel(h,k))}</p>${binary?btn("✓ Bajarildi","record("+i+","+t+",1)","full primary")+btn("× Bajarilmadi","record("+i+","+t+",0)","full"):btn("Miqdor kiritish","mark("+i+","+t+",true)","full primary")}${btn("↷ O‘tkazib yuborish","skipHabit("+i+","+t+")","full")}${btn("Belgini olib tashlash","clearHabit("+i+","+t+")","full")}${noteLink(i,k)}`);}
function clearHabit(i,t){const h=s.habits[i],k=day(t);if(!eligible(h,k)||k>day())return;delete h.log[k];if(h.skips)delete h.skips[k];save();go();}
function skipHabit(i,t){const h=s.habits[i],k=day(t);if(!eligible(h,k)||k>day())return;(h.skips||={})[k]=true;delete h.log[k];save();go();}
function stepAmount(delta){const input=$("#habitAmount");input.value=Number(Math.max(0,Math.min(1000000,(Number(input.value)||0)+delta)).toFixed(2));}
function mark(i,t,forceInput=false){const h=s.habits[i],k=day(t);if(!eligible(h,k)||k>day())return;
 if(!forceInput&&isBinary(h,k))return record(i,t,done(h,k)?0:1);
 const goal=goalAt(h,k),step=ruleAt(h,k).unit==="litr"?.25:1;
 modal(h.name,`<form onsubmit="event.preventDefault();record(${i},${t},+this.amount.value)"><label>${k} · ${isLimit(h,k)?"Ko‘pi bilan":"Kamida"} ${goal} ${esc(ruleAt(h,k).unit)}<div class="row"><button type="button" aria-label="Kamaytirish" onclick="stepAmount(-${step})">−</button><input id="habitAmount" name="amount" type="number" step="any" min="0" max="1000000" required value="${hasValue(h,k)?h.log[k]:goal}"><button type="button" aria-label="Oshirish" onclick="stepAmount(${step})">＋</button></div></label><button class="primary full">Saqlash</button></form>${btn("Belgini olib tashlash","clearHabit("+i+","+t+")","full")}${btn("↷ O‘tkazib yuborish","skipHabit("+i+","+t+")","full")}${noteLink(i,k)}`);
}

function record(i, t, v, timerFinished=false) {
  let h = s.habits[i],
    k = day(t),
    before = s.coins;
  if(!eligible(h,k)||k>day()||!Number.isFinite(v)||v<0||v>1000000)return error(Error("Qiymat yaroqsiz"));
  if(h.skips)delete h.skips[k];
  h.log[k] = v;
  function award(id, value) {
    if (!s.earned.includes(id)) {
      s.coins += value;
      s.earned.push(id);
    }
  }
  if (done(h, k)) {
    award(h.id + k, 10);
    if (stats(k).p === 100) award("full" + k, 50);
    for (let [n, value] of [
      [7, 100],
      [30, 500],
      [100, 2000],
    ])
      if (streak(h) >= n) award(h.id + "milestone" + n, value);
  }
  save();
  if(timerFinished&&box.open&&!$("#clock")){$("#wallet").textContent="🪙 "+s.coins;toast("Taymer yakunlandi");}else go();
  if (s.coins > before)
    toast("+" + (s.coins - before) + " tanga • Bog‘ingiz o‘sdi!");
}
function marra() {
  main.innerHTML =
    '<div class="row"><h1>Mening bog‘im</h1>' +
    btn("Do‘kon", "shop()", "primary") +
    '</div><section class="scene"><canvas></canvas><small>↔ Aylantirish uchun suring</small></section><section><div class="row"><b>Markaziy daraxt</b>🔥 ' +
    streak() +
    " kun</div>" +
    bar(stats(day()).p) +
    active()
      .map((h) =>
        btn(
          esc(h.icon + " " + h.name) + " · " + count(h) + " kun",
          "detail(" + s.habits.indexOf(h) + ")",
          "full",
        ),
      )
      .join("") +
    btn("Birga daraxt ekish", "tab=2;go(2)", "primary full") +
    "</section>";
  draw();
}
function shop() {
  modal(
    "Do‘kon · 🪙 " + s.coins,
    "<p>Muz kechagi uzilishni qoplaydi. Sizda " +
      s.ice +
      " ta muz bor.</p>" +
      (s.ice ? btn("Kecha uchun muz ishlatish", "freeze()", "full") : "") +
      goods
        .map(
          (g, i) =>
            '<article class="row"><b>' +
            g +
            "</b><button " +
            (s.coins < prices[i] || s.items.includes(i) ? "disabled" : "") +
            ' onclick="buy(' +
            i +
            ')">' +
            (s.items.includes(i) ? "Olindi" : prices[i] + " 🪙") +
            "</button></article>",
        )
        .join(""),
  );
}
function buy(i) {
  if (s.coins < prices[i] || s.items.includes(i)) return;
  s.coins -= prices[i];
  if (i) s.items.push(i);
  else s.ice++;
  save();
  go(1);
  shop();
}
function freeze() {
  let k = day(-1);
  if (!s.ice || s.frozen.includes(k) || !stats(k).n || stats(k).p === 100)
    return error(Error("Kecha uchun muz kerak emas"));
  s.ice--;
  s.frozen.push(k);
  save();
  go();
}
function report() {
  main.innerHTML =
    "<h1>Statistika</h1><section><h2>Oxirgi 7 kun</h2>" +
    seq(7)
      .map((i) => {
        let a = stats(day(i - 6));
        return (
          '<div class="row"><b>' +
          week[date(i - 6).getDay()] +
          '</b><div class="grow">' +
          bar(a.p) +
          "</div>" +
          a.count +
          "/" +
          a.n +
          "</div>"
        );
      })
      .join("") +
    '</section><div class="grid">' +
    [7, 30, 365, 0]
      .map((n) => {
        let data = n ? seq(n).map((i) => stats(day(-i))) : [];
        return (
          "<article><small>" +
          (n ? n + " kunlik natija" : "Ketma-ketlik") +
          "</small><h2>" +
          (n
            ? Math.round(
                (100 * sum(data.map((x) => x.count))) /
                  (sum(data.map((x) => x.n)) || 1),
              ) + "%"
            : streak() + " kun") +
          "</h2></article>"
        );
      })
      .join("") +
    "</div><section><h3>Odat kuchi · 90 kun</h3>" +
    active()
      .map((h) => {
        const p=habitMetrics(h).score;
        return esc(h.name) + " · " + p + "%" + bar(p);
      })
      .join("") +
    "</section>";
}

function profile() {
  main.innerHTML =
    "<h1>Profil</h1><section><h2>" +
    esc(me ? "@" + me : "Mehmon") +
    "</h2><p>" +
    (me
      ? "Hisob serverda saqlanadi."
      : "Mehmon ma’lumotlari faqat shu brauzerda saqlanadi.") +
    "</p>" +
    (me
      ? btn("Chiqish", "logout()")+btn("Qayta kirish","login()","full")
      : btn("Kirish yoki hisob ochish", "login()", "primary")) +
    "</section><section><h3>Maxfiylik</h3>" +
    Object.entries({
      habits: "Odatlar",
      tasks: "Kunlik ishlar",
      stats: "Statistika",
      garden: "Bog‘im",
    })
      .map(
        ([k, name]) =>
          `<label>${name}<select onchange="s.privacy['${k}']=this.value;save()">${opts(scopes, s.privacy[k])}</select></label>`,
      )
      .join("") +
    "<small>Alohida odatning sozlamasi ham ruxsat berishi kerak. Tanlanganlarni Tarmoq bo‘limida belgilang.</small></section><section><h3>Arxiv</h3>" +
    s.habits
      .map((h, i) =>
        h.end
          ? btn(
              esc(h.name) + " · tiklash",
              "restoreHabit("+i+")",
              "full",
            )
          : "",
      )
      .join("") +
    btn("Ma’lumotlarni yuklab olish", "backup()", "full") + btn("Odatlarni CSV yuklash","exportHabitsCSV()","full") + (!me?'<label class="import-label">Zaxira nusxasini tiklash<input type="file" accept="application/json,.json" onchange="restoreBackup(this)"></label>':btn("Sinxronizatsiyani tekshirish","flushSync()","full")+btn("Server nusxasini tiklash (zaxira bilan)","resolveSync()","full")+btn("Tiklash kodini yaratish","recoveryCode()","full")+btn("Hisobni o‘chirish","deleteAccount()","full")) + '<label>Ko‘rinish<select onchange="setTheme(this.value)">'+opts({auto:"Tizimga mos",light:"Yorug‘",dark:"Tungi"},localStorage.getItem("odat.theme")||"auto")+'</select></label>' +
    "</section>" + updates.card();
 main.insertAdjacentHTML("beforeend",notificationCard())
 main.querySelector("section").insertAdjacentHTML("afterbegin",choosePhoto(s.photo,true))
 refreshAlerts()
 updates.refreshApk?.();
}
function exportHabitsCSV(){const cell=v=>'"'+String(v??"").replace(/^[\s]*[=+@-]|^[\t\r\n]/,"'$&").replaceAll('"','""')+'"';const rows=[["Odat","Sana","Holat","Miqdor","Maqsad","Maqsad turi","Birlik","Izoh"]];for(const h of s.habits){const keys=new Set([...Object.keys(h.log),...Object.keys(h.skips||{}),...Object.keys(h.notes||{})]);for(const k of [...keys].sort())rows.push([h.name,k,skipped(h,k)?"O‘tkazildi":done(h,k)?"Bajarildi":"Bajarilmadi",hasValue(h,k)?h.log[k]:"",goalAt(h,k),isLimit(h,k)?"max":"min",ruleAt(h,k).unit,h.notes?.[k]||""]);}const url=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(r=>r.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="Odatbek-odatlar.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function backup() {
  let a = document.createElement("a");
  a.download = "odatbek-" + day() + ".json";
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(s)], { type: "application/json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function setTheme(v){localStorage.setItem("odat.theme",v);document.documentElement.dataset.theme=v;}
setTheme(localStorage.getItem("odat.theme")||"auto");
function validBackup(o){
 const str=(v,n)=>typeof v==="string"&&v.length<=n, num=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max, dt=v=>str(v,10)&&/^\d{4}-\d{2}-\d{2}$/.test(v), days=v=>Array.isArray(v)&&v.length>0&&v.length<=7&&v.every(d=>Number.isInteger(d)&&d>=0&&d<=6), rule=r=>r&&num(r.goal,r.direction==="max"?0:.1,100000)&&(!r.direction||["min","max"].includes(r.direction))&&days(r.days)&&str(r.unit,20)&&(!r.mode||["weekdays","interval","quota"].includes(r.mode))&&(!r.mode||r.mode==="weekdays"||Number.isInteger(r.interval)&&num(r.interval,1,365))&&(r.mode!=="quota"||Number.isInteger(r.times)&&num(r.times,1,r.interval)), dict=v=>v&&typeof v==="object"&&!Array.isArray(v), scopes=["private","selected","friends","all"];
 return dict(o)&&Array.isArray(o.habits)&&o.habits.length<=250&&Array.isArray(o.tasks)&&o.tasks.length<=4000&&o.habits.every(h=>dict(h)&&str(h.id,100)&&str(h.name,50)&&(!h.description||str(h.description,160))&&(!h.color||Object.hasOwn(habitColors,h.color))&&(h.pinned===undefined||typeof h.pinned==="boolean")&&rule(h)&&dt(h.start)&&(!h.end||dt(h.end))&&dict(h.log)&&Object.entries(h.log).every(([k,v])=>dt(k)&&num(v,0,1000000))&&(!h.rules||Array.isArray(h.rules)&&h.rules.every(r=>rule(r)&&dt(r.from)))&&(!h.pauses||Array.isArray(h.pauses)&&h.pauses.every(r=>dt(r.from)&&dt(r.to)))&&(!h.skips||dict(h.skips)&&Object.entries(h.skips).every(([k,v])=>dt(k)&&v===true))&&(!h.notes||dict(h.notes)&&Object.entries(h.notes).every(([k,v])=>dt(k)&&str(v,1000))))&&o.tasks.every(t=>dict(t)&&str(t.name,80)&&dt(t.date)&&typeof t.ok==="boolean")&&dict(o.privacy)&&["habits","tasks","garden","stats"].every(k=>scopes.includes(o.privacy[k]))&&Array.isArray(o.selected)&&o.selected.every(v=>str(v,24))&&Array.isArray(o.items)&&o.items.every(i=>Number.isInteger(i)&&i>=1&&i<=5)&&Number.isInteger(o.coins)&&num(o.coins,0,1e9)&&Number.isInteger(o.ice)&&num(o.ice,0,1e6)&&Array.isArray(o.frozen)&&o.frozen.every(dt)&&Array.isArray(o.earned)&&o.earned.every(v=>str(v,200));
}
async function restoreBackup(el){
 try{const f=el.files[0];if(!f||f.size>2000000)throw Error("JSON fayl 2 MB dan kichik bo‘lsin");const obj=JSON.parse(await f.text());if(!validBackup(obj)||!Array.isArray(obj.habits)||!Array.isArray(obj.tasks)||obj.habits.some(h=>!h||typeof h.name!=="string"||typeof h.id!=="string"||!Number.isFinite(h.goal)||h.goal<(h.direction==="max"?0:.1)||!Array.isArray(h.days)||!h.log||typeof h.start!=="string")||obj.tasks.some(t=>!t||typeof t.name!=="string"||typeof t.date!=="string"))throw Error("Zaxira fayli yaroqsiz");if(!confirm("Joriy mehmon ma’lumotlari almashtirilsinmi?"))return;backup();let next=hydrate(obj);delete next.revision;delete next.runningTimer;const old=s;s=next;try{save();}catch(e){s=old;throw e;}go(4);toast("Zaxira tiklandi");}catch(e){error(e);}finally{el.value="";}
}
async function recoveryCode(){if(!confirm("Yangi tiklash kodi eski kodni bekor qiladi. Davom etasizmi?"))return;try{const a=await api("recovery");modal("Tiklash kodi",`<p>Bu kodni xavfsiz joyga yozib oling. U faqat bir marta ko‘rsatiladi.</p><p><strong>${esc(a.code)}</strong></p>`);}catch(e){error(e);}}
function resetPassword(){modal("Parolni tiklash",`<form onsubmit="doReset(event)"><label>Login<input name="user" required></label><label>Tiklash kodi<input name="code" required></label><label>Yangi parol<input name="password" minlength="8" type="password" required></label><button class="full primary">Parolni tiklash</button></form>`)}
async function doReset(e){e.preventDefault();try{await api("reset",Object.fromEntries(new FormData(e.target)));login();toast("Parol yangilandi");}catch(e){error(e);}}
function deleteAccount(){modal("Hisobni o‘chirish",`<p>Barcha server ma’lumotlari va postlar qaytarib bo‘lmas tarzda o‘chiriladi. Avval zaxira yuklab oling.</p><form onsubmit="confirmDelete(event)"><label>Parol<input name="password" type="password" required></label><button class="full danger">Hisobni butunlay o‘chirish</button></form>`);}
async function confirmDelete(e){e.preventDefault();try{await saveQueue;await api("deleteAccount",Object.fromEntries(new FormData(e.target)));localStorage.removeItem("odat.account");me="";pendingSave=false;syncConflict=false;s=hydrate(readLocal("odat.guest",fresh()));network=null;chat=[];syncStatus();go(0);}catch(e){error(e);}}
async function reconnect() {
  try {
    let a = await api("session");
    online = true;
    if (a.me && (!me||a.me===me)) {
      location.reload();
      return;
    }
    login();
  } catch (e) {
    modal(
      "Server kerak",
      "<p>Tarmoq uchun serverga ulaning. Mehmon rejimida odatlar va bog‘ ishlaydi.</p>" +
        btn("Qayta ulanish", "login()", "full"),
    );
  }
}
function login() {
  if (!online) return reconnect();
  modal(
    "Odatbek hisobi",
    `<form onsubmit="authUser(event)"><label>Login<input required name="user" autocomplete="username" pattern="[a-zA-Z0-9_]{3,24}"></label><label>Parol · kamida 8 belgi<input required type="password" minlength="8" name="password"></label><button value="login" class="primary full">Kirish</button><button value="register" class="full">Hisob ochish</button><p class="muted">Yangi hisobga mehmon odatlari va ishlaringiz ko‘chadi. Mavjud hisobga kirishda mehmon ma’lumotlari shu qurilmada qoladi.</p></form>${btn("Parolni unutdingizmi?","resetPassword()","full")}`,
  );
}
async function authUser(e) {
  e.preventDefault();
  const op = e.submitter.value;
  try {
    const data=Object.fromEntries(new FormData(e.target));
    if(me&&(op==="register"||data.user.trim().toLowerCase()!==me))throw Error("Boshqa hisobdan oldin joriy hisobdan chiqing.");
    let a = await api(op,data);
    const priorOwner=me;
    if(me&&pendingSave&&me!==a.me)throw Error("Avval eski hisobdagi ma’lumotga zaxira oling.");
    me = a.me;
    online = true;
    chat = [];
    if (op === "register") {
      save();
      await saveQueue;
      if (s.revision&&!pendingSave) localStorage.removeItem("odat.guest");
    } else if(pendingSave&&priorOwner===a.me){syncConflict=false;await flushSync();} else {s=hydrate(a.state||fresh());pendingSave=false;syncConflict=false;persist();}
    go();
  } catch (e) {
    error(e);
  }
}
async function logout() {
  try {
    await flushSync();
    if(pendingSave)return error(Error("Saqlanmagan o‘zgarish bor. Avval sinxronizatsiya qiling yoki server nusxasini tiklang."));
    await api("logout");
    localStorage.removeItem("odat.account");
    me = "";
    s = hydrate(readLocal("odat.guest",fresh()));syncStatus();
    network = null;
    chat = [];
    go(0);
  } catch (e) {
    error(e);
  }
}
async function social() {
  main.innerHTML =
    '<div class="row"><h1>Tarmoq</h1>' + btn("↻ Yangilash", "go()") + "</div>";
  if (!me) {
    main.innerHTML +=
      "<section><h2>Birga daraxt eking</h2><canvas></canvas><p>Do‘stlaringizni kuzatish, yutuq ulashish va marafon boshlash uchun hisobga kiring.</p>" +
      btn("Hisobga kirish", "login()", "primary full") +
      "</section>";
    garden($("main canvas"), 3, [], [], true);
    return;
  }
  main.innerHTML +=
    '<div class="tabs">' +
    ["Lenta", "Do‘stlar", "Marafon"]
      .map((x, i) => btn(x, "tab=" + i + ";go()", i === tab ? "active" : ""))
      .join("") +
    '</div><div id="data">Yuklanmoqda…</div>';
  let target = $("#data");
  try {
    await saveQueue;
    let data = await api("network");
    if (!target.isConnected) return;
    network = data;
    target.innerHTML = [feed, people, pairs][tab]();
    if (tab === 2)
      network.pairs.forEach(([id, a, b, title, goal, days, start, marks]) =>
        garden($("#tree" + id), joint(marks), [], [], true),
      );
  } catch (e) {
    target.textContent = e.message;
  }
}
async function act(op, data) {
  try {
    await api(op, data);
    go(2);
  } catch (e) {
    error(e);
  }
}
function feed() {
  return (
    btn("＋ Yutuq ulashish", "publish()", "primary full") +
    (network.posts
      .map(
        ([
          id,
          user,
          body,
          scope,
          media,
          likes,
          comments,
        ]) => `<article><div class="row">${btn("@" + esc(user), "view('" + user + "')", "plain")}<small>${esc(scopes[scope])}</small></div><p>${esc(body)}</p>
 ${media ? '<div id="media' + id + '">' + btn("Rasm yoki videoni ochish", "media(" + id + ")") + "</div>" : ""}
 <div class="row">${btn((JSON.parse(likes).includes(me) ? "❤️" : "♡") + " " + JSON.parse(likes).length, "act('like',{id:" + id + "})")}${btn("Izoh · " + JSON.parse(comments).length, "comment(" + id + ")")}${me === user ? btn("O‘chirish", "act('delete',{id:" + id + "})") : btn("Shikoyat", "reportPost("+id+")")}</div>
 ${JSON.parse(comments)
   .map(([u, v]) => "<p><b>@" + esc(u) + "</b> " + esc(v) + "</p>")
   .join("")}</article>`,
      )
      .join("") ||
      "<section>Hali post yo‘q. Birinchi yutug‘ingizni ulashing.</section>")
  );
}
async function media(id) {
  try {
    let url = await api("media", { id }),
      node = document.createElement(
        url.startsWith("data:video") ? "video" : "img",
      );
    node.controls = true;
    node.src = url;
    $("#media" + id).replaceChildren(node);
  } catch (e) {
    error(e);
  }
}
function reportPost(id){modal("Post haqida shikoyat",`<form onsubmit="event.preventDefault();act('report',{id:${id},reason:this.reason.value})"><textarea required maxlength="300" name="reason" placeholder="Sabab"></textarea><button class="primary full">Yuborish</button></form>`);}
function comment(id) {
  modal(
    "Izoh",
    `<form onsubmit="event.preventDefault();act('comment',{id:${id},body:this.body.value})"><input name="body" required maxlength="400"><button>Yuborish</button></form>`,
  );
}
function publish() {
  modal(
    "Yangi post",
    `<form onsubmit="sendPost(event)"><textarea name="body" maxlength="1500" placeholder="Bugungi yutug‘im…"></textarea><label>Rasm yoki video · 5 MB gacha<input type="file" name="media" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"></label><select name="scope">${opts(scopes, "private")}</select><button class="primary full">Ulashish</button></form>`,
  );
}
async function sendPost(e) {
  e.preventDefault();
  let d = Object.fromEntries(new FormData(e.target)),
    f = d.media;
  if (f.size > 5000000) return error(Error("Fayl 5 MB dan oshdi"));
  d.media = "";
  if (f.size) {
    let r = new FileReader();
    d.media = await new Promise((resolve) => {
      r.onload = () => resolve(r.result);
      r.readAsDataURL(f);
    });
  }
  act("post", d);
}
function people() {
  return (
    '<input type="search" placeholder="Login bo‘yicha izlash" oninput="document.querySelectorAll(\'[data-user]\').forEach(el=>el.hidden=!el.dataset.user.includes(this.value.toLowerCase()))">' +
    (network.users
      .map((u) => {
        let to = network.follows.find(([a, b]) => a === me && b === u),
          from = network.follows.find(([a, b]) => a === u && b === me);
        function follow(label, action) {
          return btn(
            label,
            "act('follow',{user:'" + u + "',action:'" + action + "'})",
          );
        }
        if(network.blocked?.includes(u))return `<article data-user="${u}"><b>@${u}</b>${btn("Blokdan chiqarish", "act('block',{user:'"+u+"',action:'remove'})","full")}</article>`;
        return `<article data-user="${u}"><div class="row">${btn("@" + u, "view('" + u + "')", "plain")}${to ? follow(to[2] ? "Kuzatishni to‘xtatish" : "So‘rovni qaytarish", "cancel") : follow("Kuzatish", "ask")}</div>
 ${btn("Bloklash","blockUser('"+u+"')","full")}${from ? (from[2] ? `<p><label><input type="checkbox" ${s.selected.includes(u) ? "checked" : ""} onchange="selectUser('${u}',this.checked)"> Tanlangan kuzatuvchi</label></p>` + follow("Kuzatuvchini olib tashlash", "remove") : "<p>Sizni kuzatmoqchi</p>" + follow("Qabul qilish", "accept") + follow("Rad etish", "remove")) : ""}</article>`;
      })
      .join("") ||
      "<section>Boshqa foydalanuvchi hali ro‘yxatdan o‘tmagan.</section>")
  );
}
function blockUser(u){if(confirm("Bu foydalanuvchini bloklaysizmi? Kuzatish va marafonlar bekor qilinadi."))act("block",{user:u});}
function selectUser(u, flag) {
  s.selected = s.selected.filter((x) => x !== u);
  if (flag) s.selected.push(u);
  save();
}
async function view(u) {
  try {
    let who = me,
      a = await api("view", { user: u });
    if (who !== me || page !== 2) return;
    modal(
      "@" + u,
      (a.garden ? "<canvas></canvas>" : "") +
        (a.stats
          ? "<p>Bugun " +
            Number(a.stats.today) +
            "% · 🔥 " +
            Number(a.stats.streak) +
            " kun</p>"
          : "") +
        (a.habits
          ? "<h3>Odatlar</h3>" +
            a.habits
              .filter((h) => !h.end)
              .map(
                (h) =>
                  "<p>" +
                  esc(h.name) +
                  " · " +
                  (hasValue(h,day())?Number(h.log[day()]):"–") +
                  " / " +
                  (h.direction==="max"?"≤ ":"")+Number(h.goal) +
                  " " +
                  esc(h.unit) +
                  "</p>",
              )
              .join("")
          : "") +
        (a.tasks
          ? "<h3>Bugungi ishlar</h3>" +
            a.tasks
              .filter((t) => t.date === day())
              .map((t) => "<p>" + (t.ok ? "✓ " : "○ ") + esc(t.name) + "</p>")
              .join("")
          : "") +
        (!Object.keys(a).length ? "<p>Profil yopiq</p>" : ""),
    );
    if (a.garden)
      garden(
        $("#panel canvas"),
        a.garden.level,
        a.garden.trees,
        a.garden.items,
      );
  } catch (e) {
    error(e);
  }
}
const joint = (marks) =>
  Object.values(JSON.parse(marks)).filter((v) => Object.keys(v).length === 2)
    .length;
function pairs() {
  return (
    btn("＋ Birga daraxt ekish", "invite()", "primary full") +
    network.pairs
      .map(([id, a, b, title, goal, days, start, marks]) => {
        let n = joint(marks),
          log = JSON.parse(marks)[network.today] || {},
          other = me === a ? b : a;
        function pairBtn(label, action) {
          return btn(
            label,
            "act('pair',{id:" + id + ",action:'" + action + "'})",
            "full",
          );
        }
        let end =
          start &&
          new Date(start).getTime() + days * 86400000 <=
            new Date(network.today).getTime();
        return `<section><b>@${other} · ${esc(title)}</b><p>Kuniga ${goal} marta · ${days} kun</p><canvas style="height:200px" id="tree${id}"></canvas>${start ? bar((100 * n) / days) + n + " / " + days + " kun · " + (n === days ? "🏅 Marra!" : end ? "Yakunlandi" : (log[other] ? "Do‘stingiz bajardi" : "Do‘stingiz kutilmoqda") + (log[me] ? "<p>✓ Siz bajardingiz</p>" : pairBtn("Bugun bajardim", "mark"))) : me === b ? pairBtn("Qabul qilish", "accept") : "Taklif yuborildi"}${pairBtn("Bekor qilish", "cancel")}</section>`;
      })
      .join("")
  );
}
function invite() {
  let friends = network.follows
    .filter(([a, b, ok]) => a === me && ok)
    .map((r) => r[1]);
  if (!friends.length)
    return modal(
      "Yangi marafon",
      "<p>Avval kuzatish so‘rovingiz tasdiqlanishi kerak.</p>" +
        btn("Do‘st izlash", "tab=1;go(2)"),
    );
  modal(
    "Yangi marafon",
    `<form onsubmit="event.preventDefault();act('invite',Object.fromEntries(new FormData(this)))"><label>Do‘st<select name="user">${opts(Object.fromEntries(friends.map((x) => [x, x])))}</select></label><label>Vazifa<input name="title" value="20 daqiqa kitob o‘qish" maxlength="80" required></label><label>Kuniga necha marta<input type="number" min="1" name="goal" value="1" required></label><label>Muddat (kun)<input name="days" type="number" min="1" max="365" value="30" required></label><button class="primary">Taklif yuborish</button></form>`,
  );
}
function advice(q) {
  let rows = active()
    .map((h) => {
      let keys = seq(7)
        .map((i) => day(-i))
        .filter((k) => due(h, k));
      return { h, n: keys.length, c: keys.filter((k) => done(h, k)).length };
    })
    .sort((a, b) => b.n - b.c - (a.n - a.c));
  if (/maqsad|bosqich|qadam/i.test(q))
    return (
      "Maqsad: " +
      q +
      "\n1. Bugun 5 daqiqa ajrating.\n2. Keyingi 7 kun shu ishni bir vaqtda takrorlang.\n3. Yakshanba kuni statistikani ko‘rib, 5 kun uddalagan bo‘lsangiz, maqsadni 10 daqiqaga oshiring."
    );
  if (!rows.length)
    return "Birinchi odatingizni qo‘shing. Masalan, nonushtadan keyin 5 daqiqa kitob o‘qish.";
  if (/reja|tartib/i.test(q))
    return (
      "Bugungi reja\n" +
      (rows
        .filter((x) => due(x.h, day()) && !done(x.h, day()))
        .map(
          ({ h }, i) =>
            (h.time || ["Ertalab", "Tushda", "Kechqurun"][Math.min(i, 2)]) +
            " · " +
            h.name +
            " — " +
            h.goal +
            " " +
            h.unit,
        )
        .join("\n") || "Bugungi vazifalar tugadi.")
    );
  let { h, n, c } = rows[0];
  return (
    "Oxirgi 7 kun\n" +
    rows.map((x) => x.h.name + " · " + x.c + "/" + x.n).join("\n") +
    "\n" +
    (n > c
      ? h.name +
        " uchun avval " +
        Math.min(h.goal, Math.ceil(h.goal / 3)) +
        " " +
        h.unit +
        "dan boshlang. Qolgan qismini keyinroq bajaring."
      : "Rejadagi odatlaringiz bajarildi. Ertaga ham shu vaqtda davom eting.")
  );
}
function coach() {
  modal(
    "✦ Nurina",
    `<p class="muted">Mahalliy maslahatlar qoida asosida ishlaydi. AI tanlansa, so‘nggi suhbat va haftalik tahlil serverda sozlangan AI xizmatiga yuboriladi.</p><div id="chat"></div><div class="tabs">${btn("Haftalik tahlil", "ask('Tahlil')")}${btn("Kun tartibi", "ask('Reja')")}</div>
 <form onsubmit="event.preventDefault();ask(this.q.value);this.reset()"><input name="q" required maxlength="500" placeholder="Maqsad yoki savol"><button class="primary">Yuborish</button></form><label><input type="checkbox" id="ai"> AI xizmatidan foydalanish</label>`,
  );
  bubbles();
}
function bubbles() {
  if ($("#chat"))
    $("#chat").innerHTML = chat
      .map(
        (m) =>
          '<p class="bubble ' +
          (m.role === "user" ? "mine" : "") +
          '">' +
          esc(m.content) +
          "</p>",
      )
      .join("");
}
async function ask(q) {
  let ai = $("#ai").checked,
    thread = chat;
  chat.push({ role: "user", content: q });
  bubbles();
  let answer = advice(q);
  if (ai)
    try {
      answer = await api("coach", {
        messages: [
          ...chat.slice(-6),
          {
            role: "user",
            content: "Haftalik holat: " + advice("") + "\nSavol: " + q,
          },
        ],
      });
    } catch (e) {
      answer = e.message + " · Mahalliy tavsiya\n" + answer;
    }
  if (thread === chat) {
    chat.push({ role: "assistant", content: answer });
    bubbles();
    if (box.open) box.scrollTop = box.scrollHeight;
  }
}
const nativeAlerts = window.OdatAlerts;
function photo(value,alt="Rasm"){
 return typeof value==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value)?'<img class="thumb" src="'+value+'" alt="'+alt+'">':''
}
function choosePhoto(value,profile=false){
 return `<div class="photo-field" data-profile="${profile}"><div class="preview">${photo(value)}</div>
 <label class="pick">${profile?'Profil rasmi':'Rasm qo‘shish'}<input type="file" accept="image/jpeg,image/png,image/webp" onchange="readPicture(this)"></label>
 <button type="button" onclick="removePicture(this)" ${value?'':'hidden'}>Olib tashlash</button></div>`
}
function removePicture(button){
 const field=button.closest(".photo-field")
 field.querySelector(".preview").replaceChildren()
 field.querySelector("input").value=""
 button.hidden=true
 if(field.dataset.profile==="true"){delete s.photo;save();go(4)}
}
async function readPicture(el){
 const file=el.files[0];if(!file)return
 const field=el.closest(".photo-field"),profile=field.dataset.profile==="true"
 const submit=field.closest("form")?.querySelector("button.primary")
 if(submit)submit.disabled=true
 el.disabled=true
 let url
 try{
  if(file.size>20000000||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error()
  const img=new Image()
  url=URL.createObjectURL(file);img.src=url;await img.decode()
  if(!field.isConnected)return
  const canvas=document.createElement("canvas"),size=profile?256:160
  canvas.width=canvas.height=size
  let ctx=canvas.getContext("2d"),w=img.naturalWidth,h=img.naturalHeight,d=Math.min(w,h)
  ctx.fillStyle='#e5f8ee';ctx.fillRect(0,0,size,size)
  ctx.drawImage(img,(w-d)/2,(h-d)/2,d,d,0,0,size,size)
  const src=canvas.toDataURL('image/jpeg',.78)
  if(JSON.stringify(s).length+src.length>800000){toast("Joy yetmayapti. Eski rasmlardan birini olib tashlang.");return}
  if(profile){s.photo=src;save();go(4);toast("Profil rasmi saqlandi")}
  else{field.querySelector('.preview').innerHTML=photo(src);field.querySelector('button').hidden=false}
 }catch{error(Error('20 MB gacha JPG, PNG yoki WebP rasm tanlang.'))}
 finally{if(url)URL.revokeObjectURL(url);if(submit)submit.disabled=false;el.disabled=false}
}
let browserPermission;
function hasAlerts(){
 return (browserPermission?.state||window.Notification?.permission)==="granted"
}
if(!nativeAlerts&&window.Notification&&navigator.permissions){
 navigator.permissions.query({name:"notifications"}).then(result=>{
  browserPermission=result
  result.onchange=refreshAlerts
  refreshAlerts()
 }).catch(()=>{})
}
function notificationCard(){
 return '<section><h3>Bildirishnomalar</h3><p id="alertState" class="muted"></p><button onclick="requestAlerts(true)" class="primary full">Sinov bildirishnomasi</button><button onclick="toggleAlerts()" class="full" id="toggleAlerts"></button></section>'
}
function muted(){return localStorage.getItem("odat.muted")==="1"}
function refreshAlerts(){
 let on=nativeAlerts?nativeAlerts.enabled():hasAlerts()
 if(nativeAlerts)syncAlarms()
 const label=$('#alertState');if(!label)return
 label.textContent=(muted()?"Eslatmalar o‘chiq. ":on?"Ruxsat berilgan. ":"Bildirishnomaga ruxsat kerak. ")+(nativeAlerts?"Odat vaqtini tanlang. Android quvvatni tejaganda eslatma kechikishi mumkin.":"Brauzerda eslatma uchun ilovani ochiq qoldiring.")
 $('#toggleAlerts').textContent=muted()||!on?"Eslatmalarni yoqish":"Eslatmalarni o‘chirish"
}
function toggleAlerts(){
 const allowed=nativeAlerts?nativeAlerts.enabled():hasAlerts()
 if(muted()||!allowed){localStorage.removeItem("odat.muted");requestAlerts(false)}
 else localStorage.setItem("odat.muted","1")
 refreshAlerts()
}
async function requestAlerts(test){
 if(nativeAlerts){nativeAlerts.request(test);return}
 if(!window.Notification){toast("Brauzer bildirishnomani qo‘llamaydi");return}
 try{
 const permission=hasAlerts()?"granted":await Notification.requestPermission()
 if(permission!=="granted")return toast("Sayt sozlamalaridan bildirishnomaga ruxsat bering")
 if(test)await webAlert("Sinov bildirishnomasi","test")
 }catch{toast("Bildirishnomani yuborib bo‘lmadi")}
 finally{refreshAlerts()}
}
async function webAlert(text,tag){
 const reg=await navigator.serviceWorker?.getRegistration()
 if(reg?.active)await reg.showNotification("Odatbek",{body:text,tag})
 else new Notification("Odatbek",{body:text,tag})
}
function syncAlarms(){
 if(!nativeAlerts)return
 const tomorrow=new Date();tomorrow.setHours(24,0,0,0)
 const entries=muted()?[]:active().filter(h=>h.time&&(!ruleAt(h,day()).mode||ruleAt(h,day()).mode==="weekdays")).map(h=>{
  const [hour,min]=h.time.split(':').map(Number)
  return {name:h.name,minute:hour*60+min,mask:ruleAt(h,day()).days.reduce((m,d)=>m|(1<<d),0),skipUntil:done(h,day())||skipped(h,day())||(ruleAt(h,day()).mode==="quota"&&quotaCount(h,day())>=spanAt(h,day()).target)?tomorrow.getTime():0}
 })
 nativeAlerts.schedule(JSON.stringify(entries))
}

setInterval(() => {
  if (day() !== last && !box.open) {
    last = day();
    offset = 0;
    go();
  }
  let tm = new Date().toTimeString().slice(0, 5);
  for (let h of active())
    if (
      (!nativeAlerts||["interval","quota"].includes(ruleAt(h,day()).mode)) && !muted() && h.time === tm &&
      eligible(h, day()) && !skipped(h,day()) && (ruleAt(h,day()).mode!=="quota"||quotaCount(h,day())<spanAt(h,day()).target) &&
      !done(h, day()) &&
      h.notified !== day()
    ) {
      h.notified = day();
      toast(h.name);
      if (hasAlerts())
        webAlert(h.name,h.id+day()).catch(()=>{});
    }
}, 15000);
$("#wallet").before($("#coach"));
$("#coach").after(Object.assign(document.createElement("button"),{id:"timerBadge",textContent:"◷",title:"Faol taymer",onclick:openTimer,hidden:true}));
$("header").insertAdjacentHTML(
  "afterend",
  '<div id="sync" role="alert"></div>',
);
async function init() {
  // Render local state immediately, even when the network hangs.
  go(0);
  if(me&&pendingSave)syncStatus("Qurilmada saqlandi · sinxronizatsiya kutilmoqda");
  try{
    const a=await api("session");online=true;
    if(a.me===me&&pendingSave){await flushSync();}
    else if(a.me){if(me&&pendingSave&&a.me!==me){syncStatus("Boshqa hisob ochilgan. Mahalliy zaxira oling.");return;}me=a.me;s=hydrate(a.state||fresh());pendingSave=false;persist();go(0);}
    else if(me){syncStatus("Server seansi tugagan. Mahalliy ma’lumot saqlangan; Profil orqali qayta kiring.");}
  }catch{}
}
window.addEventListener("online",()=>flushSync());
setInterval(()=>{if(pendingSave&&!document.hidden)flushSync();},30000);
init();updates.start();

