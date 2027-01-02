// Dependency-free regression tests for home rendering, habit state and pointer gestures.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const storage = new Map(), timers = new Map(); let timerId=0;
const main={innerHTML:''}, box={}, panel={}, notices={};
const ctx=vm.createContext({console, Date, Intl, Map, Set, TextEncoder,
  localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
  document:{querySelector:q=>({'main':main,'dialog':box,'#panel':panel,'#toast':notices}[q]||null),querySelectorAll:()=>[],documentElement:{dataset:{}}},
  window:{}, navigator:{}, setTimeout:fn=>{timers.set(++timerId,fn);return timerId;},clearTimeout:id=>timers.delete(id),setInterval:()=>0,
});
const source=fs.readFileSync(__dirname+'/app.js','utf8').split('$("#wallet").before($("#coach"));')[0];
vm.runInContext(source,ctx);
const run=code=>vm.runInContext(code,ctx);
run(`s=fresh(); s.habits=[{id:'h1',name:'NEMIS TILI',icon:'📚',start:day(-30),goal:1,days:[0,1,2,3,4,5,6],unit:'marta',log:{},notes:{},skips:{},color:'green'},{id:'h2',name:'Kitob',icon:'📖',start:day(-30),goal:20,days:[0,1,2,3,4,5,6],unit:'daqiqa',log:{},notes:{},skips:{},color:'blue'}];s=hydrate(s);`);
assert.match(run('cellView(s.habits[0],0,0,true)'), /selected-day[^>]*>○/);
assert.match(run('cellView(s.habits[0],0,-1,false)'), /missed[^>]*>×/);
run('s.habits[0].log[day()]=1;s.habits[0].notes[day()]= "secret"');
assert.match(run('cellView(s.habits[0],0,0,true)'), /has-note[^>]*>✓/);
assert.doesNotMatch(run('cellView(s.habits[0],0,0,true)'), /secret/);
run('s.habits[0].log[day()]=0');
assert.match(run('cellView(s.habits[0],0,0,true)'), /missed[^>]*>×/);
run('s.habits[1].log[day()]=12');
assert.match(run('cellView(s.habits[1],1,0,true)'), /partial numeric[^>]*>12/);
run('s.habits[0].skips[day(-2)]=true; s.habits[0].start=day(-20);s.habits[0].pauses=[{from:day(-4),to:day(-3)}]');
assert.match(run('cellView(s.habits[0],0,-2,false)'), /skip binary[^>]*>↷/);
assert.match(run('cellView(s.habits[0],0,-4,false)'), /disabled[^>]*>–/);
assert.match(run(`cellView({...s.habits[0],start:day(-6),rules:[{from:day(-6),goal:1,days:[0,1,2,3,4,5,6],unit:'marta',mode:'quota',interval:7,times:3}],log:{},skips:{},pauses:[]},0,-5,false)`), /no binary[^>]*>○/);
run('home()'); assert.match(main.innerHTML,/habit-summary/);assert.match(main.innerHTML,/Haftalik/);assert.match(main.innerHTML,/Jadval va filtrlar/);assert.equal((main.innerHTML.match(/data-day=/g)||[]).length,14);assert.match(main.innerHTML,/Kunlik ishlar/);
run('matrixSize=14;home()');assert.equal((main.innerHTML.match(/data-day=/g)||[]).length,28);
run('matrixSize=30;home()');assert.equal((main.innerHTML.match(/data-day=/g)||[]).length,60);
// Actual mark()/record() use existing reward and persistence behavior.
run('go=()=>{};s.habits=s.habits.slice(0,1);mark(0,0);');assert.equal(run('s.habits[0].log[day()]'),1);assert.equal(run('s.coins'),60);run('mark(0,0);mark(0,0)');assert.equal(run('s.coins'),60);assert.equal(JSON.parse(storage.get('odat.guest')).habits[0].notes[run('day()')],'secret');
// Fake event target exercises the real delegated gesture state machine.
const handlers={}, calls=[]; const el={dataset:{index:'0',offset:'-2',day:run('day(-2)')}};
const sheet={addEventListener:(n,fn)=>handlers[n]=fn};ctx.sheet=sheet;ctx.calls=calls;
run('mark=(i,t)=>calls.push(["mark",i,t]);editNote=(i,k)=>calls.push(["note",i,k]);markOptions=(i,k)=>calls.push(["options",i,k]);bindHabitGestures(sheet)');
const evt=(extra={})=>({target:{closest:()=>el},button:0,pointerId:1,pointerType:'touch',clientX:0,clientY:0,preventDefault(){},...extra});
function fireTimers(){for(const [id,fn] of [...timers]){timers.delete(id);fn();}}
handlers.pointerdown(evt());handlers.pointerup(evt());handlers.click(evt());assert.deepEqual(calls.map(x=>x[0]),['mark']);
handlers.pointerdown(evt());fireTimers();handlers.pointerup(evt());handlers.click(evt());assert.deepEqual(calls.map(x=>x[0]),['mark','note']);
handlers.pointerdown(evt());handlers.pointermove(evt({clientX:40}));fireTimers();assert.deepEqual(calls.map(x=>x[0]),['mark','note']);
handlers.pointerdown(evt());handlers.contextmenu(evt());handlers.pointerup(evt());handlers.click(evt());assert.deepEqual(calls.map(x=>x[0]),['mark','note','note']);
handlers.contextmenu(evt({button:2,pointerType:'mouse'}));handlers.keydown(evt({shiftKey:true,key:'Enter'}));assert.deepEqual(calls.map(x=>x[0]),['mark','note','note','options','options']);
console.log('PASS: home rendering, 7/14/30-day grid, status, notes, reward and pointer gestures');
