// The focus page: under today's skyline, this week's city, one lot per day with that day's sessions.
const OUT=process.env.OUT||require('os').tmpdir();
const {chromium}=require('playwright'),mock=require('./mock.js');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
async function open(b,at,opts,size){
  const ctx=await b.newContext({viewport:size||{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US'});
  await mock(ctx,at,opts||{});
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html#focus');await p.waitForTimeout(1800);
  return p;
}
const ms=(mo,d,h,m)=>new Date(2026,mo,d,h,m).getTime();
const week=p=>p.evaluate(()=>{const s=document.querySelector('#fpWeek svg');if(!s) return null;
  return {days:[...s.querySelectorAll('text')].map(t=>t.textContent).join(''),today:[...s.querySelectorAll('text')].findIndex(t=>t.getAttribute('fill')==='#F3F6F9'),buildings:s.querySelectorAll('g').length,faded:[...s.querySelectorAll('g')].filter(g=>g.getAttribute('opacity')!=='1').length,
    stats:document.getElementById('fpStats').textContent,h:Math.round(document.getElementById('fpWeek').getBoundingClientRect().height),scene:Math.round(document.getElementById('fpScene').getBoundingClientRect().height)};});
(async()=>{
  const b=await chromium.launch();
  // Wednesday 2 December: two sessions on Monday, three on Tuesday (one stopped early), one today
  const focusLog={'2026-11-30':[{s:ms(10,30,8,45),e:ms(10,30,9,40),c:'study',d:1},{s:ms(10,30,14,0),e:ms(10,30,14,50),c:'work',d:1}],
    '2026-12-01':[{s:ms(11,1,8,45),e:ms(11,1,9,20),c:'study',d:1},{s:ms(11,1,9,25),e:ms(11,1,9,40),c:'study',d:0},{s:ms(11,1,14,0),e:ms(11,1,15,0),c:'work',d:1}],
    '2026-12-02':[{s:ms(11,2,10,5),e:ms(11,2,10,50),c:'work',d:1}],'2026-11-29':[{s:ms(10,29,9,0),e:ms(10,29,10,0),c:'study',d:1}]};
  console.log('Wednesday 11:00, six sessions this week');
  let p=await open(b,'2026-12-02T11:00:00-03:00',{focusLog,settings:{officeDays:[]}});
  let w=await week(p);
  ok(w&&w.days==='MTWTFSS'&&w.today===2,'seven lots, Monday to Sunday, today marked: '+(w&&w.days)+', today is lot '+(w&&w.today+1));
  ok(w.buildings===6&&w.faded===1,'six buildings, the one stopped early faded; last Sunday\'s is not in this week: '+w.buildings+' ('+w.faded+' faded)');
  ok(w.stats==='Today: 1 building · 45 min of focus\nThis week: 5 buildings · 4h05','the lines under it: '+w.stats.replace('\n',' / '));
  ok(w.h>=40&&w.h<=90&&w.scene>=190,'the strip is '+w.h+' px tall and leaves the skyline '+w.scene+' px');
  await p.screenshot({path:OUT+'/c-week.png'});
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));
  console.log('nothing today yet, and an empty week');
  p=await open(b,'2026-12-03T09:00:00-03:00',{focusLog,settings:{officeDays:[]}});
  w=await week(p);
  ok(w.stats==='Nothing built yet today.\nThis week: 5 buildings · 4h05'&&w.today===3,'Thursday morning: '+w.stats.replace('\n',' / '));
  p=await open(b,'2026-12-10T09:00:00-03:00',{settings:{officeDays:[]}},{width:320,height:640});
  w=await week(p);
  ok(w&&w.days==='MTWTFSS'&&w.buildings===0&&/^Today's skyline is empty/.test(w.stats)&&w.scene>=150,'an empty week on a small phone: seven empty lots, the skyline keeps '+w.scene+' px');
  ok((await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))&&p.errs.length===0,'no sideways scroll, no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
