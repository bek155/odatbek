const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{webcrypto}=require('node:crypto');
const code=fs.readFileSync('app.js','utf8'),prefix=code.slice(0,code.indexOf('function go('));const mem=new Map();
function context(){let status={textContent:''};return vm.createContext({console,crypto:webcrypto,structuredClone,navigator:{onLine:false},document:{querySelector:()=>status},localStorage:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)},setTimeout,clearTimeout});}
(async()=>{
 let c=context();vm.runInContext(prefix,c);vm.runInContext(`syncAlarms=()=>{};s.habits=[{id:'h1',start:day(-3),name:'Kitob',days:seq(7),goal:1,unit:'marta',log:{[day(-1)]:1},rules:[{from:day(-3),goal:1,days:seq(7),unit:'marta'}],pauses:[]}];`,c);
 assert.equal(vm.runInContext('stats(day(-1)).p',c),100);
 vm.runInContext(`s.habits[0].goal=2;s.habits[0].rules.push({from:day(),goal:2,days:seq(7),unit:'marta'})`,c);
 assert.equal(vm.runInContext('stats(day(-1)).p',c),100);assert.equal(vm.runInContext('goalAt(s.habits[0],day())',c),2);
 vm.runInContext('me="test_user";save();',c);assert.ok(mem.get('odat.account'));
 let d=context();vm.runInContext(prefix,d);assert.equal(vm.runInContext('me',d),'test_user');assert.equal(vm.runInContext('pendingSave',d),true);assert.equal(vm.runInContext('stats(day(-1)).p',d),100);
 vm.runInContext(`navigator.onLine=true;api=async()=>({revision:1,economy:{coins:60,earned:['h1'],items:[],ice:0,frozen:[]}})`,d);await vm.runInContext('flushSync()',d);assert.equal(vm.runInContext('pendingSave',d),false);assert.equal(vm.runInContext('s.coins',d),60);assert.equal(JSON.parse(mem.get('odat.account')).pending,false);
 vm.runInContext(`syncAlarms=()=>{};api=async()=>{throw Error('Boshqa qurilmada o‘zgarish bor')};save()`,d);await vm.runInContext('saveQueue',d);assert.equal(vm.runInContext('syncConflict',d),true);assert.equal(JSON.parse(mem.get('odat.account')).pending,true);
 console.log('PASS: history, offline reload, sync acknowledgement and conflict preservation');
})().catch(e=>{console.error(e);process.exit(1)});
