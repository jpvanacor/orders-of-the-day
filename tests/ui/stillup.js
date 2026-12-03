// The still-up check, web side: the switch, what is handed to Android, the bar on the Now tab, and what a missed check does to the wake ladder.
const OUT=process.env.OUT||require('os').tmpdir();
const {chromium}=require('playwright'),mock=require('./mock.js');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
const T=s=>new Date('2026-12-01T'+s+':00-03:00').getTime();
async function open(b,at,opts){
  const ctx=await b.newContext({viewport:{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US'});
  await mock(ctx,at,opts||{});
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html');await p.waitForTimeout(1800);
  return p;
}
const ladder=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('ood.settings.v1')).ladder);
const bar=p=>p.evaluate(()=>{const b=document.getElementById('checkBar');return b.hidden?null:{text:document.getElementById('checkText').textContent,go:!document.getElementById('checkGo').hidden,off:b.getAttribute('aria-disabled')};});
const look=async p=>{await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForTimeout(700);};
// Monday was a win; one more win moves the alarm from +30 to +25
const seed=()=>({ladder:{level:30,prev:30,from:'',wins:1,last:'2026-11-30',hist:{'2026-11-30':{r:'win',how:'scan',m:4}}}});
const scan='2026-12-01|'+T('07:15')+'|'+T('07:18')+'|scan';
(async()=>{
  const b=await chromium.launch();
  console.log('the switch');
  let p=await open(b,'2026-12-01T07:19:00-03:00',{settings:seed()});
  ok((await p.evaluate(()=>window.__wake&&window.__wake.check))===true,'on by default: Android is told to run the check');
  ok((await bar(p))===null,'no bar on the Now tab while nothing is pending');
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(300);
  ok((await p.$eval('#alarmCheckTog',e=>e.textContent))==='On'&&/no tap at the still-up check/.test(await p.$eval('#ladderText',e=>e.textContent)),'Settings shows it On, and the ladder text names the new kind of miss');
  await p.screenshot({path:OUT+'/s-settings.png',fullPage:true});
  await p.click('#alarmCheckTog');await p.waitForTimeout(500);
  ok((await p.evaluate(()=>window.__wake.check))===false&&(await p.$eval('#alarmCheckTog',e=>e.textContent))==='Off'&&!/still-up check/.test(await p.$eval('#ladderText',e=>e.textContent)),'switched off: Android is told, the ladder text drops it');
  await p.click('#alarmCheckTog');await p.waitForTimeout(500);
  ok((await p.evaluate(()=>window.__wake.check))===true,'and back on');
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('scanned at 07:18 (3 minutes), the app is opened at 07:19: a win, and the check is waiting');
  p=await open(b,'2026-12-01T07:19:00-03:00',{settings:seed(),wakeStatus:{wakeLog:scan,check:true,checkState:'wait',checkAt:T('07:28'),checkDue:0,checkLog:''}});
  let L=await ladder(p);
  ok(L.level===25&&L.prev===30&&L.from==='2026-12-02'&&L.wins===0&&L.hist['2026-12-01'].r==='win'&&Array.isArray(L.hist['2026-12-01'].was),'the second win in a row moves the ladder to +25 from tomorrow: '+JSON.stringify([L.level,L.prev,L.from,L.wins]));
  ok(!L.hist['2026-11-30'].was,'only the newest morning keeps where the ladder stood');
  let k=await bar(p);
  ok(k&&k.text==='Still-up check at 07:28: tap the notification when it comes'&&!k.go&&k.off==='true','the bar announces it: '+JSON.stringify(k));
  await p.screenshot({path:OUT+'/s-wait.png'});
  await p.click('#checkBar',{force:true});await p.waitForTimeout(200);
  ok(!(await p.evaluate(()=>window.__confirmed)),'tapping the bar before the question does nothing');
  // 07:28: Android asks
  await p.evaluate(([due])=>{window.__setNow('2026-12-01T07:28:05-03:00');window.__st.checkState='ask';window.__st.checkDue=due;},[T('07:31')]);
  await look(p);
  k=await bar(p);
  ok(k&&k.text==='Still up? Tap here by 07:31'&&k.go&&k.off==='false','at 07:28 the bar asks: '+JSON.stringify(k));
  await p.screenshot({path:OUT+'/s-ask.png'});
  await p.click('#checkBar');await p.waitForTimeout(500);
  ok((await p.evaluate(()=>window.__confirmed))===1&&(await bar(p))===null,'a tap on the bar answers it, the bar goes');
  await p.evaluate(([log])=>{window.__st.checkLog=log;},['2026-12-01|'+T('07:28')+'|'+T('07:29')+'|ok']);
  await look(p);
  L=await ladder(p);
  ok(L.level===25&&L.hist['2026-12-01'].r==='win','answered: the win stands');
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('same morning, but the question gets no tap');
  p=await open(b,'2026-12-01T07:19:00-03:00',{settings:seed(),wakeStatus:{wakeLog:scan,check:true,checkState:'wait',checkAt:T('07:28'),checkDue:0,checkLog:''}});
  ok((await ladder(p)).level===25,'(counted as a win at first)');
  await p.evaluate(([log])=>{window.__setNow('2026-12-01T07:40:00-03:00');window.__st.checkState='';window.__st.checkAt=0;window.__st.checkLog=log;},['2026-12-01|'+T('07:28')+'|'+T('07:31')+'|miss']);
  await look(p);
  L=await ladder(p);
  ok(L.level===35&&L.prev===30&&L.from==='2026-12-02'&&L.wins===0,'the win is taken back and a miss counted: +35 from tomorrow: '+JSON.stringify([L.level,L.prev,L.from,L.wins]));
  ok(L.hist['2026-12-01'].r==='miss'&&L.hist['2026-12-01'].how==='check'&&!L.hist['2026-12-01'].was,'the morning is a miss in the history: '+JSON.stringify(L.hist['2026-12-01']));
  ok((await bar(p))===null,'no bar is left');
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(300);
  const hist=await p.$eval('#ladderHist',e=>e.textContent);
  ok(/Tue ✗ no tap/.test(hist)&&/\+35 min/.test(await p.$eval('#ladderLevel',e=>e.textContent)),'the ladder shows it: '+hist);
  await look(p);await look(p);
  ok((await ladder(p)).level===35,'looking again does not count it twice');
  await p.click('#tab-day');await p.click('#dayChips .chip:nth-child(4)');await p.waitForTimeout(400);
  const wk=await p.$eval('#rail .stop .t',e=>e.textContent);
  ok(wk==='07:20','Thursday\'s alarm follows: '+wk+' (06:45 + 35)');
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('the level is moved by hand between the scan and the missed check');
  p=await open(b,'2026-12-01T07:19:00-03:00',{settings:seed(),wakeStatus:{wakeLog:scan,check:true,checkState:'wait',checkAt:T('07:28'),checkDue:0,checkLog:''}});
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(300);
  await p.click('#ladderEarlier');await p.click('#ladderEarlier');await p.waitForTimeout(300);
  L=await ladder(p);
  ok(L.level===15&&!L.hist['2026-12-01'].was,'two taps on Earlier: +15, set by hand ('+L.level+')');
  await p.evaluate(([log])=>{window.__st.checkState='';window.__st.checkAt=0;window.__st.checkLog=log;},['2026-12-01|'+T('07:28')+'|'+T('07:31')+'|miss']);
  await look(p);
  L=await ladder(p);
  ok(L.level===20&&L.hist['2026-12-01'].r==='miss'&&L.hist['2026-12-01'].how==='check','the miss counts from the level set by hand: +20, not back to +35 ('+L.level+')');
  await look(p);
  ok((await ladder(p)).level===20&&p.errs.length===0,'once, and no page errors');

  console.log('the app is only opened later: the scan and the missed check arrive together');
  p=await open(b,'2026-12-01T09:00:00-03:00',{settings:seed(),wakeStatus:{wakeLog:scan,check:true,checkState:'',checkAt:0,checkDue:0,checkLog:'2026-12-01|'+T('07:28')+'|'+T('07:31')+'|miss'}});
  L=await ladder(p);
  ok(L.level===35&&L.hist['2026-12-01'].r==='miss'&&L.hist['2026-12-01'].how==='check'&&L.wins===0,'counted as a miss straight away: '+JSON.stringify([L.level,L.hist['2026-12-01']]));

  console.log('a late scan stays a late scan, whatever the check says');
  p=await open(b,'2026-12-01T09:00:00-03:00',{settings:seed(),wakeStatus:{wakeLog:'2026-12-01|'+T('07:15')+'|'+T('07:40')+'|scan',check:true,checkState:'',checkLog:'2026-12-01|'+T('07:50')+'|'+T('07:51')+'|ok'}});
  L=await ladder(p);
  ok(L.level===35&&L.hist['2026-12-01'].r==='miss'&&L.hist['2026-12-01'].how==='scan'&&L.hist['2026-12-01'].m===25,'a 25-minute scan is a miss of its own: '+JSON.stringify(L.hist['2026-12-01']));
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('the phone was turned off on the alarm: Android writes "off" for that morning');
  p=await open(b,'2026-12-01T09:00:00-03:00',{settings:seed(),wakeStatus:{wakeLog:'2026-12-01|'+T('07:15')+'|'+T('07:40')+'|off',check:true,checkState:'',checkLog:''}});
  L=await ladder(p);
  ok(L.level===35&&L.wins===0&&L.hist['2026-12-01'].r==='miss'&&L.hist['2026-12-01'].how==='off','a miss: the win in hand is gone and the alarm moves 5 minutes later: '+JSON.stringify([L.level,L.wins,L.hist['2026-12-01']]));
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(300);
  const offHist=await p.$eval('#ladderHist',e=>e.textContent),ltxt=await p.$eval('#ladderText',e=>e.textContent),sec=await p.$eval('#alarmSec',e=>e.textContent);
  ok(/Tue ✗ phone off/.test(offHist)&&/Mon ✓ 4 min/.test(offHist),'the ladder shows it: '+offHist);
  ok(/no scan, the phone turned off/.test(ltxt),'the ladder text names it as a miss');
  ok(/Turning the phone off does not end it: the morning counts as a miss, and the alarm rings again when the phone is back on within 2 hours\./.test(sec),'and the alarm\'s own line says what turning the phone off does');
  await p.screenshot({path:OUT+'/s-off.png',fullPage:true});
  // The alarm that came back is scanned: the morning's line stays "off". Android sends the same log again.
  await look(p);
  L=await ladder(p);
  ok(L.level===35&&L.hist['2026-12-01'].how==='off','looked at again, it is counted once');
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('scanned in time, then the phone off through the still-up question: Android logs the question as missed');
  p=await open(b,'2026-12-01T09:00:00-03:00',{settings:seed(),wakeStatus:{wakeLog:scan,check:true,checkState:'',checkAt:0,checkDue:0,checkLog:'2026-12-01|'+T('07:28')+'|'+T('08:05')+'|miss'}});
  L=await ladder(p);
  ok(L.level===35&&L.hist['2026-12-01'].r==='miss'&&L.hist['2026-12-01'].how==='check','the fast scan does not save the morning: '+JSON.stringify(L.hist['2026-12-01']));
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
