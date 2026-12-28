// Office days: the gym is the user's pick, day by day. Without it the morning is study; with it, the gym. Either way
// the shower follows and the door is at 09:00. What the app shows, lets you change, and hands to Android.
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
const next=async p=>(await p.$eval('#nextTime',e=>e.textContent))+' '+(await p.$eval('#nextTitle',e=>e.textContent));
const items=(p,sel)=>p.$$eval(sel+' li',l=>l.map(x=>x.querySelector('label span').textContent+(x.querySelector('.appgo')?' ['+x.querySelector('.appgo').textContent+']':'')));
const fmt=t=>new Date(t).toLocaleString('en-GB',{timeZone:'America/Sao_Paulo',weekday:'short',hour:'2-digit',minute:'2-digit'}).replace(',','');
// the pick control: null when hidden, else which side is pressed and whether it can be changed
const pick=(p,id)=>p.$eval('#'+id,e=>e.hidden?null:[...e.querySelectorAll('button')].map(b=>b.textContent+(b.getAttribute('aria-pressed')==='true'?'*':'')+(b.disabled?' (closed)':'')).join(' '));
// the study hours handed to Curfew for one weekday: firm (S) and soft (s)
const hours=async(p,day)=>{const l=(await p.evaluate(()=>window.__plan[window.__plan.length-1])).split('\n').map(x=>x.split('|')).filter(q=>/^[Ss]$/.test(q[0])&&fmt(+q[1]).startsWith(day));return l.map(q=>q[0]+' '+fmt(+q[1]).slice(4)+'-'+fmt(+q[2]).slice(4)).join(' | ');};
const picks=p=>p.evaluate(()=>JSON.stringify(JSON.parse(localStorage.getItem('ood.settings.v1')).gymPick||{}));
const wait=(p,ms)=>p.waitForTimeout(ms);
const FIT='com.fitbod.fitbod',ANKI='com.ichi2.anki';
(async()=>{
  const b=await chromium.launch();
  console.log('Android app, Wednesday 07:10, office on Wednesdays: nothing picked');
  let p=await open(b,'2026-12-09T07:10:00-03:00',{apps:[FIT,ANKI]});
  ok((await pick(p,'gymNow'))==='Study* Gym','the Now tab asks about this morning, and study is the default: '+await pick(p,'gymNow'));
  ok((await now(p))==='Breakfast 07:05–07:25'&&(await next(p))==='07:25 Anki: true or false cards','breakfast now, study next (the cards first): '+await next(p));
  await p.screenshot({path:OUT+'/o-pick.png'});
  await p.click('#tab-day');await wait(p,500);
  let rl=await rail(p);
  ok(rl.slice(0,6).join(' > ')==='06:45 Wake up 20m > 07:05 Breakfast 20m > 07:25 Anki: true or false cards 25m > 07:50 Study document, topic by topic 40m > 08:30 Shower and get ready 30m > 09:00 Commute 1h','the morning: '+rl.slice(0,6).join(' > '));
  ok((await pick(p,'dayGym'))==='Study* Gym'&&(await p.$eval('#dayGymHint',e=>e.hidden)),'the Day tab has the same pick: '+await pick(p,'dayGym'));
  ok(!rl.some(x=>/Gym/.test(x))&&!(await p.$$eval('#rail .appgo',l=>l.map(x=>x.textContent))).includes('Open Fitbod'),'no gym in the day, and no Fitbod button');
  ok((await hours(p,'Wed'))==='s 07:25-08:30','Curfew gets the morning study as a soft block: '+await hours(p,'Wed'));
  let alerts=(await p.evaluate(()=>window.__sched.filter(n=>n.title==='Leave the gym').map(n=>new Date(n.schedule.at).getTime()))).map(fmt);
  ok(alerts.length===4&&!alerts.some(a=>a.startsWith('Wed')),'no "Leave the gym" alert today: '+alerts.join(', '));

  console.log('one tap: the gym this morning');
  await p.click('#tab-now');await wait(p,300);
  await p.click('#gymNow button[data-gym="1"]');await wait(p,1300);
  ok((await pick(p,'gymNow'))==='Study Gym*'&&(await next(p))==='07:25 Gym'&&(await picks(p))==='{"2026-12-09":true}','picked: '+(await pick(p,'gymNow'))+', next '+(await next(p))+', saved '+await picks(p));
  await p.click('#tab-day');await wait(p,500);
  rl=await rail(p);
  ok(rl.slice(2,5).join(' > ')==='07:25 Gym 1h05 > 08:30 Shower and snack 30m > 09:00 Commute 1h','the morning now: '+rl.slice(2,5).join(' > '));
  ok((await items(p,'#rail .stop:nth-child(3)')).join(' / ')==='Gym bag, out the door / Today\'s Fitbod workout, 45 min [Open Fitbod] / Leave at 08:20, 10 min home','the gym block, with its Fitbod button: '+(await items(p,'#rail .stop:nth-child(3)')).join(' / '));
  ok((await items(p,'#rail .stop:nth-child(4)')).join(' / ')==='Shower / Post-workout snack: a banana and a yogurt or a shake / Hang the laundry','then the shower, the snack and the laundry: '+(await items(p,'#rail .stop:nth-child(4)')).join(' / '));
  ok((await hours(p,'Wed'))==='','Curfew gets no study block for this morning: the phone is free for the workout');
  alerts=(await p.evaluate(()=>window.__sched.filter(n=>n.title==='Leave the gym').map(n=>new Date(n.schedule.at).getTime()))).map(fmt);
  ok(alerts.includes('Wed 08:20')&&alerts.length===5,'and today has its "Leave the gym" alert: '+alerts.join(', '));
  const live=(await p.evaluate(()=>window.__live[window.__live.length-1].data)).split('\n').map(l=>l.split('|')).filter(x=>x[0]==='B'&&fmt(+x[1]).startsWith('Wed')).map(x=>fmt(+x[1]).slice(4)+' '+x[5]);
  ok(live.includes('07:25 Gym')&&live.includes('08:30 Shower and snack'),'the live notification\'s plan follows: '+live.slice(0,5).join(' > '));
  await p.screenshot({path:OUT+'/o-day.png'});

  console.log('07:40, the gym block is running: the pick can still change');
  await p.evaluate(()=>window.__setNow('2026-12-09T07:40:00-03:00'));await wait(p,1600);
  await p.click('#tab-now');await wait(p,300);
  ok((await now(p))==='Gym 07:25–08:30'&&(await pick(p,'gymNow'))==='Study Gym*','the Now card: '+await now(p));
  await p.click('#gymNow button[data-gym="0"]');await wait(p,1300);
  ok((await now(p))==='Anki: true or false cards 07:25–07:50'&&(await picks(p))==='{}'&&(await hours(p,'Wed'))==='s 07:25-08:30','back to study: '+(await now(p))+', Curfew gets '+await hours(p,'Wed'));
  ok((await p.$eval('#nowDetail',e=>e.textContent))==="Or the gym, if you pick it. Phone in the drawer. Today's subject, before the text. Note the topics you get wrong.",'and the card says the gym is still there to pick: '+await p.$eval('#nowDetail',e=>e.textContent));
  await p.click('#gymNow button[data-gym="1"]');await wait(p,1300);
  ok((await now(p))==='Gym 07:25–08:30'&&(await hours(p,'Wed'))==='','and to the gym again: '+await now(p));
  ok(/^Your pick for this office day\. 10 min there, 45 min of Fitbod, 10 min back\.$/.test(await p.$eval('#nowDetail',e=>e.textContent)),'the gym card says whose idea it was: '+await p.$eval('#nowDetail',e=>e.textContent));

  console.log('08:35, the block is over: the pick is closed');
  await p.evaluate(()=>window.__setNow('2026-12-09T08:35:00-03:00'));await wait(p,1600);
  ok((await pick(p,'gymNow'))===null&&(await now(p))==='Shower and snack 08:30–09:00','gone from the Now tab: '+await now(p));
  await p.click('#tab-day');await wait(p,400);
  ok((await pick(p,'dayGym'))==='Study (closed) Gym* (closed)','the Day tab shows what it was, and no longer changes: '+await pick(p,'dayGym'));
  await p.click('#dayGym button[data-gym="0"]',{force:true}).catch(()=>{});await wait(p,400);
  ok((await picks(p))==='{"2026-12-09":true}','a tap on it does nothing');
  await p.click('#tab-plan');await p.click('#planMark [data-pane="week"]');await wait(p,400);
  const tile=await p.$$eval('#planScore .tile',l=>l.map(x=>x.textContent)[0]);
  ok(/of 3 training sessions$/.test(tile),'the week score counts today\'s workout as planned: '+tile);
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('Tuesday evening: picking for tomorrow');
  p=await open(b,'2026-12-08T21:00:00-03:00',{apps:[FIT,ANKI]});
  ok((await pick(p,'gymNow'))===null,'nothing to pick on a home day\'s Now tab');
  await p.click('#tab-day');await wait(p,500);
  ok((await pick(p,'dayGym'))===null,'nor on its Day tab');
  const clothes=()=>p.$$eval('#rail .stop li label .txt',l=>l.map(x=>x.textContent).filter(t=>/Lay out/.test(t)).join());
  ok((await clothes())==='Lay out tomorrow\'s clothes, and the gym bag in case you train','tonight: '+await clothes());
  await p.click('#dayChips .chip:nth-child(3)');await wait(p,500);
  ok((await pick(p,'dayGym'))==='Study* Gym','Wednesday in the Day tab can be picked ahead: '+await pick(p,'dayGym'));
  await p.click('#dayGym button[data-gym="1"]');await wait(p,1300);
  rl=await rail(p);
  ok((await pick(p,'dayGym'))==='Study Gym*'&&rl.includes('07:25 Gym 1h05')&&(await hours(p,'Wed'))==='','picked for Wednesday: '+rl.slice(2,4).join(' > '));
  await p.click('#dayChips .chip:nth-child(2)');await wait(p,500);
  ok((await clothes())==='Lay out tomorrow\'s clothes and gym bag','and tonight now says: '+await clothes());
  // the day after, Thursday at home, is an order as before
  await p.click('#dayChips .chip:nth-child(4)');await wait(p,500);
  rl=await rail(p);
  ok((await pick(p,'dayGym'))===null&&rl.includes('07:25 Gym 1h05')&&rl.includes('08:45 Anki: true or false cards 25m')&&rl.includes('09:10 Study document, topic by topic 50m'),'Thursday at home has no pick: the gym is the order: '+rl.slice(2,6).join(' > '));
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('a late alarm on an office day: no room for the gym');
  p=await open(b,'2026-12-09T07:30:00-03:00',{settings:{gymPick:{'2026-12-09':true},ladder:{level:20,prev:20,from:'',wins:0,last:'',hist:{}}}});
  ok((await pick(p,'gymNow'))===null,'nothing to pick on the Now tab');
  await p.click('#tab-day');await wait(p,500);
  rl=await rail(p);
  ok(rl.slice(0,6).join(' > ')==='07:05 Wake up 20m > 07:25 Breakfast 20m > 07:45 Anki: true or false cards 20m > 08:05 Study document, topic by topic 25m > 08:30 Shower and get ready 30m > 09:00 Commute 1h','ladder +20: study, even though the gym was picked: '+rl.slice(0,6).join(' > '));
  ok((await pick(p,'dayGym'))===null&&(await p.$eval('#dayGymHint',e=>e.hidden?'':e.textContent))==='No room for the gym on this office morning: it needs the alarm by 07:00.','and the Day tab says why: '+await p.$eval('#dayGymHint',e=>e.textContent));
  ok((await hours(p,'Wed'))==='S 07:45-08:30','with no choice left, Curfew gets that study as a firm block: '+await hours(p,'Wed'));
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await wait(p,400);
  const lt=await p.$eval('#ladderText',e=>e.textContent);
  ok(/No room to pick the gym on office days: it needs the alarm by 07:00\. /.test(lt)&&!/Office days: /.test(lt),'the ladder text says it too: '+lt.slice(0,150));
  p=await open(b,'2026-12-09T08:30:00-03:00',{settings:{ladder:{level:60,prev:60,from:'',wins:0,last:'',hist:{}}}});
  ok((await now(p))==='Shower and get ready 08:25–09:00','ladder +60: no study, 35 minutes to shower and leave: '+await now(p));
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('the texts');
  p=await open(b,'2026-12-08T10:20:00-03:00',{});
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await wait(p,400);
  ok(/^On office days the gym is your pick, that morning: without it you study at home until 08:30\./.test(await p.$eval('#officeHint',e=>e.textContent)),'Settings: '+await p.$eval('#officeHint',e=>e.textContent));
  let pv=await p.$eval('#tunePreview',e=>e.textContent);
  ok(/Office days: up 06:45, study 07:25–08:30 \(or the gym if you pick it\), out at 09:00, lights out 22:45 the night before\./.test(pv),'the Tuning preview: '+pv);
  await p.click('#planMark [data-pane="ref"]');await wait(p,300);
  const gym=await p.$$eval('#pane-ref dl.ref dt',x=>x.map(e=>e.textContent+': '+[...e.nextElementSibling.querySelectorAll('li')].filter(l=>!l.hidden).map(l=>l.textContent).join(' | ')).filter(t=>/^Gym: /.test(t))[0]);
  ok(gym==='Gym: Weekdays at home: 10 min there, 45 min of Fitbod, 10 min back. | Office days: only if you pick it that morning. | Weekends: the gym or a walk.','Reference: '+gym);
  // a gym too long for any office morning
  p=await open(b,'2026-12-08T10:20:00-03:00',{settings:{tune:{trip:20,train:75}}});
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await wait(p,400);
  pv=await p.$eval('#tunePreview',e=>e.textContent);
  ok(/Office days: up 06:45, study 07:25–08:30 \(no room for the gym\), out at 09:00/.test(pv),'with the longest gym the preview says there is no room: '+pv);
  ok(/No room to pick the gym on office days: it needs the alarm by 06:10\. /.test(await p.$eval('#ladderText',e=>e.textContent)),'and the ladder text says what it would take');
  // with the gym picked for the next office day, the preview shows that
  p=await open(b,'2026-12-08T10:20:00-03:00',{settings:{gymPick:{'2026-12-09':true}}});
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await wait(p,400);
  pv=await p.$eval('#tunePreview',e=>e.textContent);
  ok(/Office days: up 06:45, gym 07:25–08:30 \(your pick\), out at 09:00/.test(pv),'and with the gym picked for tomorrow: '+pv);

  console.log('today turned into a home day, and back');
  p=await open(b,'2026-12-09T07:10:00-03:00',{apps:[FIT]});
  await p.click('#dtHome');await wait(p,700);
  ok((await pick(p,'gymNow'))===null&&(await next(p))==='07:25 Gym','a home day: the gym is the order, nothing to pick: '+await next(p));
  await p.click('#dtOffice');await wait(p,700);
  ok((await pick(p,'gymNow'))==='Study* Gym'&&(await next(p))==='07:25 Anki: true or false cards','an office day again: study unless picked: '+await next(p));
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
