// Office days have no gym: the morning is study, then shower and out at 09:00. What the app shows and hands to Android.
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
const rail=p=>p.$$eval('#rail .stop',l=>l.map(x=>x.querySelector('.t').textContent+' '+x.querySelector('.ttl').textContent+' '+x.querySelector('.len').textContent));
const now=async p=>(await p.$eval('#nowTitle',e=>e.textContent))+' '+(await p.$eval('#nowRange',e=>e.textContent));
const items=(p,sel)=>p.$$eval(sel+' li',l=>l.map(x=>x.querySelector('label span').textContent+(x.querySelector('.appgo')?' ['+x.querySelector('.appgo').textContent+']':'')));
const fmt=t=>new Date(t).toLocaleString('en-GB',{timeZone:'America/Sao_Paulo',weekday:'short',hour:'2-digit',minute:'2-digit'}).replace(',','');
const FIT='com.fitbod.fitbod',ANKI='com.ichi2.anki';
(async()=>{
  const b=await chromium.launch();
  console.log('Android app, Wednesday 07:45, office on Wednesdays');
  let p=await open(b,'2026-12-02T07:45:00-03:00',{apps:[FIT,ANKI]});
  ok((await now(p))==='Study 07:25–08:30','the Now card: '+await now(p));
  ok((await p.$eval('#nowDetail',e=>e.textContent))==='No gym on office days: study instead. Phone in the drawer. Your Anki schedule.','and why: '+await p.$eval('#nowDetail',e=>e.textContent));
  ok((await items(p,'#nowChecks')).join(' / ')==='Phone in the drawer / Your Anki schedule','its checklist, with nothing to open: '+(await items(p,'#nowChecks')).join(' / '));
  await p.screenshot({path:OUT+'/o-now.png'});
  await p.click('#tab-day');await p.waitForTimeout(500);
  let rl=await rail(p);
  ok(rl.slice(0,5).join(' > ')==='06:45 Wake up 20m > 07:05 Breakfast 20m > 07:25 Study 1h05 > 08:30 Shower and get ready 30m > 09:00 Commute 1h','the morning: '+rl.slice(0,5).join(' > '));
  ok(!rl.some(x=>/Gym/.test(x))&&!(await p.$$eval('#rail .appgo',l=>l.map(x=>x.textContent))).includes('Open Fitbod'),'no gym anywhere in the day, and no Fitbod button');
  ok((await items(p,'#rail .stop:nth-child(4)')).join(' / ')==='Shower / Hang the laundry','the half hour before leaving: '+(await items(p,'#rail .stop:nth-child(4)')).join(' / '));
  await p.screenshot({path:OUT+'/o-day.png'});
  // the days around it keep the gym, and only Tuesday night skips the gym bag
  await p.click('#dayChips .chip:nth-child(4)');await p.waitForTimeout(500);
  rl=await rail(p);
  ok(rl.includes('07:25 Gym 1h05')&&rl.includes('08:30 Shower and snack 15m')&&rl.includes('08:45 Study 1h15'),'Thursday at home: '+rl.slice(2,5).join(' > '));
  await p.click('#dayChips .chip:nth-child(2)');await p.waitForTimeout(500);
  const tueNight=await p.$$eval('#rail .stop li label .txt',l=>l.map(x=>x.textContent).filter(t=>/Lay out/.test(t)).join());
  await p.click('#dayChips .chip:nth-child(3)');await p.waitForTimeout(500);
  const wedNight=await p.$$eval('#rail .stop li label .txt',l=>l.map(x=>x.textContent).filter(t=>/Lay out/.test(t)).join());
  ok(tueNight==='Lay out tomorrow\'s clothes'&&wedNight==='Lay out tomorrow\'s clothes and gym bag','Tuesday night: "'+tueNight+'"; Wednesday night: "'+wedNight+'"');

  // what Android gets: the "Leave the gym" alerts, the live plan and the hours for Curfew
  const alerts=(await p.evaluate(()=>window.__sched.filter(n=>n.title==='Leave the gym').map(n=>new Date(n.schedule.at).getTime()))).map(fmt);
  ok(alerts.join()==='Thu 08:20,Fri 08:20,Mon 08:20,Tue 08:20','the "Leave the gym" alerts of the coming days skip today: '+alerts.join(', '));
  const live=(await p.evaluate(()=>window.__live[window.__live.length-1].data)).split('\n').map(l=>l.split('|')).filter(x=>x[0]==='B');
  const today=live.filter(x=>fmt(+x[1]).startsWith('Wed')).map(x=>fmt(+x[1]).slice(4)+' '+x[5]);
  ok(today.includes('07:25 Study')&&today.includes('08:30 Shower and get ready')&&!today.some(x=>/Gym/.test(x)),'the live notification\'s plan for today: '+today.slice(0,5).join(' > '));
  const plan=await p.evaluate(()=>window.__plan[window.__plan.length-1]);
  const S=plan.split('\n').map(l=>l.split('|')).filter(q=>q[0]==='S'&&fmt(+q[1]).startsWith('Wed')).map(q=>fmt(+q[1]).slice(4)+'-'+fmt(+q[2]).slice(4)).join(' | ');
  ok(S==='07:25-08:30','the study hours handed to Curfew for today: '+S);

  // the week so far: two workouts planned (Monday, Tuesday), not three
  await p.click('#tab-plan');await p.click('#planMark [data-pane="week"]');await p.waitForTimeout(400);
  const tile=await p.$$eval('#planScore .tile',l=>l.map(x=>x.textContent)[0]);
  ok(/of 2 training sessions$/.test(tile),'the week score counts no workout for today: '+tile);
  await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(300);
  ok(/^On office days there is no gym: you study at home until 08:30, leave at 09:00/.test(await p.$eval('#officeHint',e=>e.textContent)),'Settings says it: '+await p.$eval('#officeHint',e=>e.textContent));
  await p.click('#planMark [data-pane="ref"]');await p.waitForTimeout(300);
  const gym=await p.$$eval('#pane-ref dl.ref dt',x=>x.map(e=>e.textContent+': '+e.nextElementSibling.textContent).filter(t=>/^Gym: /.test(t))[0]);
  ok(gym==='Gym: Weekdays at home: 10 min there, 45 min of Fitbod, 10 min back · office days: no gym · weekends: the gym or a walk','and Reference: '+gym);

  // today turned into a home day: the gym is back; and into an office day again: gone
  await p.click('#tab-now');await p.waitForTimeout(300);
  await p.click('#dtHome');await p.waitForTimeout(700);
  ok((await now(p))==='Gym 07:25–08:30'&&(await items(p,'#nowChecks')).includes('Today\'s Fitbod workout, 45 min [Open Fitbod]'),'switched to a home day: '+await now(p));
  await p.click('#dtOffice');await p.waitForTimeout(700);
  ok((await now(p))==='Study 07:25–08:30','and back to an office day: '+await now(p));
  // no office days at all: the gym every weekday, and the texts say so
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(300);
  await p.click('#officeDays .dtog:nth-child(3)');await p.waitForTimeout(600);
  await p.click('#planMark [data-pane="ref"]');await p.waitForTimeout(300);
  ok((await p.$eval('#refGym',e=>e.textContent))==='Every weekday: 10 min there, 45 min of Fitbod, 10 min back','no office days set: '+await p.$eval('#refGym',e=>e.textContent));
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('a late alarm on an office day');
  p=await open(b,'2026-12-02T08:05:00-03:00',{settings:{ladder:{level:45,prev:45,from:'',wins:0,last:'',hist:{}}}});
  await p.click('#tab-day');await p.waitForTimeout(500);
  rl=await rail(p);
  ok(rl.slice(0,5).join(' > ')==='07:30 Wake up 20m > 07:50 Breakfast 20m > 08:10 Study 20m > 08:30 Shower and get ready 30m > 09:00 Commute 1h','ladder +45: the study gives up its time: '+rl.slice(0,5).join(' > '));
  p=await open(b,'2026-12-02T08:30:00-03:00',{settings:{ladder:{level:60,prev:60,from:'',wins:0,last:'',hist:{}}}});
  ok((await now(p))==='Shower and get ready 08:25–09:00','ladder +60: no study, 35 minutes to shower and leave: '+await now(p));
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(400);
  const lt=await p.$eval('#ladderText',e=>e.textContent);
  ok(/^Alarm 07:45 on weekdays, 08:30 on weekends/.test(lt)&&!/Office days:/.test(lt),'the ladder text has one weekday time again: '+lt.slice(0,90));
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('a long gym, a high ladder');
  p=await open(b,'2026-12-01T10:20:00-03:00',{settings:{tune:{trip:20,train:75},ladder:{level:30,prev:30,from:'',wins:0,last:'',hist:{}}}});
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(400);
  const lt2=await p.$eval('#ladderText',e=>e.textContent);
  ok(/Weekdays stop at 06:55, the latest the morning allows\. Office days: 07:15, with no gym to fit in\./.test(lt2),'home days are held back by the gym, office days are not: '+lt2.slice(0,170));
  const pv=await p.$eval('#tunePreview',e=>e.textContent);
  ok(/Home days: up 06:55 · gym 07:35–09:30 · study 09:45–10:00/.test(pv)&&/Office days: up 07:15 · study 07:55–08:30 · no gym, out at 09:00 · lights out 23:15/.test(pv),'and the preview shows both: '+pv);
  await p.waitForTimeout(1400);
  const wk=await p.evaluate(()=>window.__wake.times.slice(0,2));
  ok(fmt(wk[0])==='Wed 07:15'&&fmt(wk[1])==='Thu 06:55','the alarms handed to Android: '+wk.map(fmt).join(', '));
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
