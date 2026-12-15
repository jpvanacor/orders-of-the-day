// The wake alarm, web side: what is handed to Android, what the settings say, and the wake ladder counted from the
// line Android writes when the alarm stops. A morning is counted once and never looked at again: there is no
// still-up check and no rule for a phone that was turned off (both existed from version 36 to 49).
const OUT=process.env.OUT||require('os').tmpdir();
const {chromium}=require('playwright'),mock=require('./mock.js');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
const T=s=>new Date('2026-12-01T'+s+':00-03:00').getTime();
async function open(b,at,opts){
  const ctx=await b.newContext({viewport:{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US'});
  await mock(ctx,at,opts||{});
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(String(e)));
  await p.goto(process.env.APP_URL||'http://127.0.0.1:8765/index.html');await p.waitForTimeout(1800);
  return p;
}
const stored=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('ood.settings.v1')));
const ladder=async p=>(await stored(p)).ladder;
const look=async p=>{await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForTimeout(700);};
const settingsPane=async p=>{await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(300);};
// Monday was a win; one more win moves the alarm from +30 to +25
const seed=x=>Object.assign({ladder:{level:30,prev:30,from:'',wins:1,last:'2026-11-30',hist:{'2026-11-30':{r:'win',how:'scan',m:4}}}},x||{});
const line=(stop,how)=>'2026-12-01|'+T('07:15')+'|'+T(stop)+'|'+how;
const errs=p=>ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));
(async()=>{
  const b=await chromium.launch();

  console.log('what the settings say and what Android is told');
  // (the phone still has the switch of the still-up check stored, On, from an earlier version)
  let p=await open(b,'2026-12-01T07:19:00-03:00',{settings:seed({alarmCheck:true})});
  const told=await p.evaluate(()=>window.__wake);
  ok(told&&Object.keys(told).sort().join()==='enabled,note,practice,times'&&told.enabled===true,'Android is told the alarm, the practice switch, the times and the note, and nothing about a check: '+Object.keys(told||{}).sort());
  ok(!('alarmCheck' in await stored(p)),'the old switch of the still-up check is no longer stored');
  await settingsPane(p);
  const sec=await p.$eval('#alarmSec',e=>e.textContent.replace(/\s+/g,' '));
  ok(/It only stops when you scan the code by the shower\./.test(sec)&&!/still.up|Still up|turned off|Turning the phone off|rings again|within 2 hours/i.test(sec),'the Wake alarm section says: it only stops with the code. Nothing about a still-up check or a phone turned off');
  ok(await p.$$eval('#alarmCheckTog, #checkBar, #checkText, #checkGo',x=>x.length)===0,'no still-up switch in the settings and no still-up bar anywhere in the app');
  ok((await p.$$eval('#alarmSec .switchrow button.switch',bs=>bs.map(x=>x.id))).join()==='alarmTog,alarmPracticeTog','its switches are the alarm and the practice mornings: '+(await p.$$eval('#alarmSec .switchrow button.switch',bs=>bs.map(x=>x.id))).join());
  const ltxt=await p.$eval('#ladderText',e=>e.textContent);
  ok(/A miss \(late scan, practice stop, the sentence, no scan\): 5 minutes later\./.test(ltxt),'the ladder names its misses, and they are four: '+ltxt.slice(0,220));
  await p.screenshot({path:OUT+'/l-settings.png',fullPage:true});
  errs(p);

  console.log('scanned at 07:18 (3 minutes): the second win in a row');
  p=await open(b,'2026-12-01T07:19:00-03:00',{settings:seed(),wakeStatus:{wakeLog:line('07:18','scan')}});
  let L=await ladder(p);
  ok(L.level===25&&L.prev===30&&L.from==='2026-12-02'&&L.wins===0&&L.last==='2026-12-01','the ladder moves to +25 from tomorrow: '+JSON.stringify([L.level,L.prev,L.from,L.wins]));
  ok(JSON.stringify(L.hist['2026-12-01'])==='{"r":"win","how":"scan","m":3}','the morning is kept as a win, 3 minutes, and nothing more: '+JSON.stringify(L.hist['2026-12-01']));
  ok(await p.$$eval('.urgentbar',bs=>bs.filter(x=>!x.hidden&&/still|up\?/i.test(x.textContent)).length)===0,'no bar on the Now tab asks anything');
  // ten, thirteen, forty minutes later, and the next day: the morning stays what it was
  for(const t of ['2026-12-01T07:28:05-03:00','2026-12-01T07:31:30-03:00','2026-12-01T08:00:00-03:00']){
    await p.evaluate(x=>window.__setNow(x),t);await look(p);
    L=await ladder(p);
    ok(L.level===25&&L.hist['2026-12-01'].r==='win','at '+t.slice(11,16)+' the win stands: +'+L.level);
  }
  // whatever an old state on the phone might still report about a check, the page does not read it
  await p.evaluate(([log,due])=>{window.__st.checkState='ask';window.__st.checkDue=due;window.__st.checkLog=log;},['2026-12-01|'+T('07:28')+'|'+T('07:31')+'|miss',T('07:31')]);
  await look(p);await look(p);
  L=await ladder(p);
  ok(L.level===25&&L.hist['2026-12-01'].r==='win'&&await p.$$eval('#checkBar',x=>x.length)===0,'a "missed check" reported by the phone changes nothing: the win stands, no bar');
  await settingsPane(p);
  let hist=await p.$eval('#ladderHist',e=>e.textContent);
  ok(/Tue ✓ 3 min/.test(hist)&&/Mon ✓ 4 min/.test(hist)&&/\+25 min/.test(await p.$eval('#ladderLevel',e=>e.textContent)),'the ladder shows it: '+hist);
  errs(p);

  console.log('the misses');
  for(const [what,log,how,shown,m] of [['a 25-minute scan',line('07:40','scan'),'scan','25 min',25],['the typed sentence',line('07:17','sentence'),'sentence','sentence',2],['a practice stop',line('07:16','practice'),'practice','practice',1],['no scan at all',line('08:15','timeout'),'timeout','no scan',60]]){
    p=await open(b,'2026-12-01T09:00:00-03:00',{settings:seed(),wakeStatus:{wakeLog:log}});
    L=await ladder(p);
    ok(L.level===35&&L.prev===30&&L.from==='2026-12-02'&&L.wins===0&&L.hist['2026-12-01'].r==='miss'&&L.hist['2026-12-01'].how===how&&L.hist['2026-12-01'].m===m,what+' is a miss: the win in hand is gone and the alarm moves 5 minutes later: '+JSON.stringify([L.level,L.wins,L.hist['2026-12-01']]));
    await settingsPane(p);
    hist=await p.$eval('#ladderHist',e=>e.textContent);
    ok(hist.includes('Tue ✗ '+shown),'shown as "'+shown+'": '+hist);
    await look(p);await look(p);
    ok((await ladder(p)).level===35,'looked at again, it is counted once');
    errs(p);
  }
  await p.click('#tab-day');await p.click('#dayChips .chip:nth-child(4)');await p.waitForTimeout(400);
  const wk=await p.$eval('#rail .stop .t',e=>e.textContent);
  ok(wk==='07:20','Thursday\'s alarm follows: '+wk+' (06:45 + 35)');

  console.log('a morning with no line is no morning for the ladder');
  // (the phone was turned off on the alarm: nothing was written, so nothing is counted)
  p=await open(b,'2026-12-01T09:00:00-03:00',{settings:seed(),wakeStatus:{wakeLog:''}});
  L=await ladder(p);
  ok(L.level===30&&L.wins===1&&L.last==='2026-11-30'&&!L.hist['2026-12-01'],'the ladder stays where it was, with its win in hand: '+JSON.stringify([L.level,L.wins,L.last]));
  errs(p);

  console.log('lines and mornings left by versions 36 to 49');
  // an "off" line still in the phone's log for a morning not counted yet: it is not a scan, so it is a miss
  p=await open(b,'2026-12-01T09:00:00-03:00',{settings:seed(),wakeStatus:{wakeLog:line('07:40','off')}});
  L=await ladder(p);
  ok(L.level===35&&L.hist['2026-12-01'].r==='miss'&&L.hist['2026-12-01'].how==='off','an old "off" line counts like any morning without a scan: '+JSON.stringify(L.hist['2026-12-01']));
  // mornings already counted keep their words in the history, and their extra field is harmless
  p=await open(b,'2026-12-03T09:00:00-03:00',{settings:{ladder:{level:40,prev:35,from:'2026-12-03',wins:0,last:'2026-12-02',hist:{'2026-11-30':{r:'win',how:'scan',m:4,was:[30,30,'',0]},'2026-12-01':{r:'miss',how:'check',m:3},'2026-12-02':{r:'miss',how:'off',m:25}}}},wakeStatus:{wakeLog:'2026-12-03|'+new Date('2026-12-03T07:25:00-03:00').getTime()+'|'+new Date('2026-12-03T07:27:00-03:00').getTime()+'|scan'}});
  L=await ladder(p);
  ok(L.level===40&&L.wins===1&&L.hist['2026-12-03'].r==='win','an old history does not get in the way: Thursday\'s scan is a win ('+JSON.stringify([L.level,L.wins])+')');
  await settingsPane(p);
  hist=await p.$eval('#ladderHist',e=>e.textContent);
  ok(/Tue ✗ no tap/.test(hist)&&/Wed ✗ phone off/.test(hist)&&/Thu ✓ 2 min/.test(hist),'and the old mornings still read as what they were: '+hist);
  errs(p);

  console.log('the level moved by hand');
  p=await open(b,'2026-12-01T07:19:00-03:00',{settings:seed(),wakeStatus:{wakeLog:line('07:18','scan')}});
  await settingsPane(p);
  await p.click('#ladderEarlier');await p.click('#ladderEarlier');await p.waitForTimeout(300);
  L=await ladder(p);
  ok(L.level===15&&L.wins===0&&L.hist['2026-12-01'].r==='win','two taps on Earlier: +15, and this morning is still a win ('+L.level+')');
  await p.click('#ladderLater');await p.waitForTimeout(300);
  await look(p);await look(p);
  L=await ladder(p);
  ok(L.level===20&&L.hist['2026-12-01'].r==='win','one tap on Later: +20. Nothing takes it back afterwards ('+L.level+')');
  errs(p);

  // a win in hand does not survive a level set by hand: the count starts again from the new level
  p=await open(b,'2026-12-01T07:19:00-03:00',{settings:seed()});
  await settingsPane(p);
  await p.click('#ladderEarlier');await p.waitForTimeout(300);
  L=await ladder(p);
  ok(L.level===25&&L.wins===0,'with one win in hand, a tap on Earlier gives +25 and starts the count again: '+JSON.stringify([L.level,L.wins]));
  errs(p);

  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
  process.exitCode=fails?1:0;
})();
