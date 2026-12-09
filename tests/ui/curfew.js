// Curfew follows Orders: the hours the Android app hands over, and when it hands them over again.
const OUT=process.env.OUT||require('os').tmpdir();
const {chromium}=require('playwright'),mock=require('./mock.js');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
async function open(b,at,opts){
  const ctx=await b.newContext({viewport:{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US'});
  await mock(ctx,at,opts||{});
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html');await p.waitForTimeout(1800);
  return p;
}
const sent=p=>p.evaluate(()=>window.__plan);
const fmt=t=>new Date(t).toLocaleString('en-GB',{timeZone:'America/Sao_Paulo',weekday:'short',hour:'2-digit',minute:'2-digit'}).replace(',','');
// what Curfew makes of the lines: per kind, joined where they touch
function read(text){
  const by={S:[],W:[],N:[]};
  text.split('\n').forEach(l=>{const q=l.split('|');if(by[q[0]]) by[q[0]].push([+q[1],+q[2]]);});
  for(const k in by){const out=[];by[k].sort((a,b)=>a[0]-b[0]).forEach(s=>{if(out.length&&s[0]<=out[out.length-1][1]) out[out.length-1][1]=Math.max(out[out.length-1][1],s[1]); else out.push(s.slice());});by[k]=out;}
  return by;
}
const day=(sp,d)=>sp.filter(s=>fmt(s[0]).startsWith(d)).map(s=>fmt(s[0]).slice(4)+'-'+fmt(s[1]).slice(4)).join(' | ');
const last=async p=>{const l=await sent(p);return read(l[l.length-1]);};
(async()=>{
  const b=await chromium.launch();
  console.log('Android app, Tuesday 09:00');
  let p=await open(b,'2026-12-01T09:00:00-03:00',{});
  let l=await sent(p);
  ok(l.length>=1&&l.every(x=>x===l[0]),'the hours are handed over when the app opens ('+l.length+' time'+(l.length===1?'':'s')+', all the same)');
  ok(l[0].split('\n').every(x=>/^[SWNs]\|\d{13}\|\d{13}$/.test(x)),'one line per stretch: a kind, a start and an end');
  ok(l[0].split('\n').filter(x=>x[0]==='s').map(x=>fmt(+x.split('|')[1])+'-'+fmt(+x.split('|')[2]).slice(4)).join()==='Wed 07:25-08:30','the one soft stretch is tomorrow\'s office morning, which can still turn into the gym');
  let R=read(l[0]);
  ok(day(R.S,'Tue')==='08:45-10:00 | 20:20-20:50'&&day(R.W,'Tue')==='10:00-11:50 | 13:00-19:00'&&day(R.N,'Tue')==='22:15-06:45','today: study '+day(R.S,'Tue')+', work '+day(R.W,'Tue')+', the night '+day(R.N,'Tue'));
  ok(R.N.length===8&&fmt(R.N[0][0])==='Mon 22:15'&&fmt(R.N[0][1])==='Tue 06:45'&&fmt(R.N[7][0])==='Mon 22:15','last night is in it too, and seven more nights');
  const n0=l.length;
  await p.waitForTimeout(3200);
  ok((await sent(p)).length===n0,'nothing changes: nothing is handed over again as the seconds pass');

  // a sick day, marked in the Day tab
  await p.click('#tab-day');await p.waitForTimeout(400);
  await p.click('#dayMark button[data-mark="sick"]');await p.waitForTimeout(1300);
  R=await last(p);
  ok((await sent(p)).length===n0+1&&day(R.S,'Tue')===''&&day(R.W,'Tue')===''&&day(R.N,'Tue')==='21:30-06:45','marked sick: handed over again, with no study, no work and the night from 21:30: '+day(R.N,'Tue'));
  await p.click('#dayMark button[data-mark="normal"]');await p.waitForTimeout(1300);
  l=await sent(p);
  ok(l.length===n0+2&&l[l.length-1]===l[0],'back to normal: the first hours again');

  // a one-off event in the afternoon
  await p.click('#evAdd');await p.waitForTimeout(250);
  await p.fill('#evTitle','Dentist');await p.fill('#evFrom','15:00');await p.fill('#evTo','16:00');await p.waitForTimeout(150);
  await p.click('#evSave');await p.waitForTimeout(1300);
  R=await last(p);
  ok(day(R.W,'Tue')==='10:00-11:50 | 13:00-15:00 | 16:00-19:00','an event at 15:00: work is free during it: '+day(R.W,'Tue'));

  // opening the app again hands the hours over even when nothing changed (Curfew then knows they are current)
  const n1=(await sent(p)).length;
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForTimeout(400);
  l=await sent(p);
  ok(l.length===n1+1&&l[l.length-1]===l[l.length-2],'coming back to the app: handed over again, unchanged');

  // a new day: the week moves on
  await p.evaluate(()=>window.__setNow('2026-12-02T00:00:05-03:00'));await p.waitForTimeout(2600);
  l=await sent(p);R=read(l[l.length-1]);
  ok(l.length>n1+1&&fmt(R.N[0][0])==='Tue 22:15'&&fmt(R.N[R.N.length-1][0])==='Tue 22:15'&&R.N.length===8,'after midnight: handed over again, from Tuesday night to next Tuesday night');
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('Tuesday 10:20, the work timer');
  p=await open(b,'2026-12-01T10:20:00-03:00',{});
  const before=(await sent(p)).length;
  await p.click('#wtStart');await p.waitForTimeout(1500);
  R=await last(p);
  // the Day tab shows where work ends now: the block after the afternoon's work starts there
  await p.click('#tab-day');await p.waitForTimeout(500);
  const rail=await p.$$eval('#rail .stop',x=>x.map(e=>e.querySelector('.t').textContent+' '+e.querySelector('.ttl').textContent));
  // (the afternoon's work is rounds: the block after the last one starts where work ends)
  const end=(rail[rail.map(x=>/^1\d:\d\d Work round \d/.test(x)).lastIndexOf(true)+1]||'').slice(0,5);
  ok((await sent(p)).length>before&&/^\d\d:\d\d$/.test(end)&&end!=='19:00'&&day(R.W,'Tue')==='10:00-11:50 | 13:00-'+end,'the timer started: work now ends with it, at '+end+': '+day(R.W,'Tue'));
  ok(day(R.W,'Wed')==='10:00-11:50 | 13:00-19:00','tomorrow keeps the usual end');

  console.log('the Reference list, and the Anki button');
  await p.click('#tab-plan');await p.waitForTimeout(400);
  await p.click('#planMark button[data-pane="ref"]');await p.waitForTimeout(400);
  const ref=await p.$$eval('#pane-ref dl.ref dt',x=>x.map(e=>e.textContent+': '+e.nextElementSibling.textContent));
  const cur=ref.filter(x=>/^Curfew: /.test(x))[0];
  ok(cur&&/Follow Orders/.test(cur)&&/from the wind-down to the alarm/.test(cur),'Reference explains it: '+cur);
  await p.screenshot({path:OUT+'/c-ref.png'});
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('when it can\'t be handed over');
  p=await open(b,'2026-12-01T09:00:00-03:00',{planFails:true});
  await p.click('#tab-day');await p.waitForTimeout(300);
  await p.click('#dayMark button[data-mark="off"]');await p.waitForTimeout(1300);
  ok((await sent(p)).length===0&&p.errs.length===0,'the plugin fails: the app goes on, no errors');
  p=await open(b,'2026-12-01T09:00:00-03:00',{plan:false});
  await p.click('#tab-day');await p.waitForTimeout(300);
  await p.click('#dayMark button[data-mark="off"]');await p.waitForTimeout(1300);
  ok((await sent(p)).length===0&&p.errs.length===0,'an older Android app without the plugin: nothing is sent, no errors');
  p=await open(b,'2026-12-01T09:00:00-03:00',{native:false});
  ok(p.errs.length===0&&(await p.evaluate(()=>typeof window.__plan))==='undefined','on the web: nothing to hand over, no errors');
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
