// The tuning panel: four numbers in Plan > Settings, what the preview says, and what the plan, the alarm times and the texts do with them.
const OUT=process.env.OUT||require('os').tmpdir();
const {chromium}=require('playwright'),mock=require('./mock.js');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
const hm=t=>new Date(t).toLocaleString('en-GB',{timeZone:'America/Sao_Paulo',weekday:'short',hour:'2-digit',minute:'2-digit'});
async function open(b,at,opts){
  const ctx=await b.newContext({viewport:{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US'});
  await mock(ctx,at,opts||{});
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html');await p.waitForTimeout(1800);
  return p;
}
const vals=p=>p.$$eval('#tuneRows .tune-v',l=>l.map(x=>x.getAttribute('data-tune')+'='+x.querySelector('b').textContent).join(' '));
const press=async(p,k,sign,n)=>{for(let i=0;i<(n||1);i++){await p.click('#tuneRows .tune-v[data-tune="'+k+'"] .sbtn:'+(sign<0?'first-child':'last-child'));await p.waitForTimeout(120);}await p.waitForTimeout(250);};
const preview=p=>p.$eval('#tunePreview',e=>e.textContent);
const tune=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('ood.settings.v1')).tune);
const rail=p=>p.$$eval('#rail .stop',l=>l.map(x=>x.querySelector('.t').textContent+' '+x.querySelector('.ttl').textContent+' '+x.querySelector('.len').textContent));
(async()=>{
  const b=await chromium.launch();
  console.log('Android app, Tuesday 10:20, office on Wednesdays');
  const p=await open(b,'2026-12-01T10:20:00-03:00',{});
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(400);
  ok((await vals(p))==='wake=06:45 trip=10 min train=45 min prep=30 min'&&(await p.$eval('#tuneReset',e=>e.hidden)),'the usual numbers, nothing to reset: '+await vals(p));
  let pv=await preview(p);
  ok(/^Home days: up 06:45 · gym 07:25–08:30 · study 08:45–10:00 · lights out 22:45 the night before\. Office days: up 06:45 · study 07:25–08:30, or the gym if you pick it · out at 09:00 · lights out 22:45 the night before\. With the wake ladder where it is now\. Weekends keep their 07:30\.$/.test(pv),'the preview: '+pv);
  ok((await p.$eval('#refGym',e=>e.textContent))==='Weekdays at home: 10 min there, 45 min of Fitbod, 10 min back · office days: only if you pick it that morning','Reference says where the gym is an order and where it is a pick');
  await p.screenshot({path:OUT+'/t-usual.png',fullPage:true});
  // a longer gym: 15 minutes each way, 60 of workout
  await press(p,'trip',1,1);await press(p,'train',1,3);
  ok((await vals(p))==='wake=06:45 trip=15 min train=60 min prep=30 min'&&JSON.stringify(await tune(p))==='{"wake":405,"trip":15,"train":60,"prep":30}','two taps later: '+await vals(p));
  pv=await preview(p);
  ok(/Home days: up 06:45 · gym 07:25–08:55 · study 09:10–10:00 · lights out 22:45/.test(pv)&&/Office days: up 06:45 · study 07:25–08:30 \(no room for the gym\) · out at 09:00 · lights out 22:45/.test(pv),'the preview follows on home days; the office morning stays as it was, and a 90-minute gym no longer fits it: '+pv);
  ok(!(await p.$eval('#tuneReset',e=>e.hidden))&&(await p.$eval('#refGym',e=>e.textContent))==='Weekdays at home: 15 min there, 60 min of Fitbod, 15 min back · office days: only if you pick it that morning','Reference names the new gym, and there is something to reset');
  await p.waitForTimeout(1600);
  let wk=await p.evaluate(()=>window.__wake.times.slice(0,3));
  ok(hm(wk[0])==='Wed 06:45'&&hm(wk[1])==='Thu 06:45','a longer gym moves no alarm: '+wk.map(hm).join(', '));
  await p.click('#tab-day');await p.click('#dayChips .chip:nth-child(4)');await p.waitForTimeout(500);
  let rl=await rail(p);
  ok(rl.includes('07:25 Gym 1h30')&&rl.includes('08:55 Shower and snack 15m')&&rl.includes('09:10 Anki: true or false cards 20m')&&rl.includes('09:30 Study document, topic by topic 30m'),'Thursday in the Day tab: '+rl.slice(2,6).join(' > '));
  // the wake goal
  await p.click('#tab-plan');await p.waitForTimeout(300);
  await press(p,'wake',-1,6);
  pv=await preview(p);
  ok(/Home days: up 06:15 · gym 06:55–08:25 · study 08:40–10:00 · lights out 22:15/.test(pv)&&/Office days: up 06:15 · study 06:55–08:30, or the gym if you pick it · out at 09:00 · lights out 22:15/.test(pv),'goal 06:15, and half an hour earlier the long gym fits an office morning again: '+pv);
  await p.waitForTimeout(1600);
  wk=await p.evaluate(()=>window.__wake.times.slice(0,3));
  ok(hm(wk[0])==='Wed 06:15'&&hm(wk[1])==='Thu 06:15','the alarm times handed to Android follow the goal: '+wk.map(hm).join(', '));
  const live=(await p.evaluate(()=>window.__live[window.__live.length-1].data)).split('\n').map(l=>l.split('|'));
  const lights=live.filter(x=>x[0]==='B'&&x[5]==='Sleep')[0];
  ok(lights&&hm(+lights[1])==='Tue 22:15','tonight\'s lights out in the live plan: '+(lights&&hm(+lights[1])));
  ok((await p.$eval('#alarmGoal',e=>e.textContent))==='06:15'&&/At the goal: 06:15 on weekdays, 07:30 on weekends\./.test(await p.$eval('#ladderText',e=>e.textContent)),'the alarm texts name the new goal');
  await press(p,'wake',-1,3);
  ok(/wake=06:00/.test(await vals(p))&&(await p.$eval('#tuneRows .tune-v[data-tune="wake"] .sbtn:first-child',e=>e.disabled)),'it stops at 06:00');
  // the prep, to its top
  await press(p,'prep',1,6);
  ok(/prep=60 min/.test(await vals(p))&&(await p.$eval('#tuneRows .tune-v[data-tune="prep"] .sbtn:last-child',e=>e.disabled)),'the prep stops at 60 min');
  await p.click('#tab-day');await p.click('#dayChips .chip:nth-child(7)');await p.waitForTimeout(500);
  rl=await rail(p);
  ok(rl.some(x=>/^17:30 Prep tomorrow's study 1h$/.test(x))&&rl.some(x=>/^16:00 Cook for the week 1h$/.test(x))&&rl.some(x=>/^17:00 Weekly review 30m$/.test(x)),'Sunday: cooking 16:00, the weekly review 17:00, prep 17:30 for an hour: '+rl.filter(x=>/Weekly|Prep/.test(x)).join(' > '));
  await p.screenshot({path:OUT+'/t-day.png'});
  // survives a restart, then back to the usual
  await p.reload();await p.waitForTimeout(1800);
  await p.click('#tab-plan');await p.waitForTimeout(400);
  ok((await vals(p))==='wake=06:00 trip=15 min train=60 min prep=60 min','after a restart the numbers are still there: '+await vals(p));
  await p.screenshot({path:OUT+'/t-tuned.png',fullPage:true});
  await p.click('#tuneReset');await p.waitForTimeout(500);
  ok((await vals(p))==='wake=06:45 trip=10 min train=45 min prep=30 min'&&(await tune(p))===undefined&&(await p.$eval('#tuneReset',e=>e.hidden)),'Back to the usual: '+await vals(p));
  ok(/Home days: up 06:45 · gym 07:25–08:30 · study 08:45–10:00/.test(await preview(p)),'and the plan is the usual one again');
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('a late goal on a high ladder, no office days');
  const q=await open(b,'2026-12-01T10:20:00-03:00',{settings:{officeDays:[],tune:{wake:435},ladder:{level:60,prev:60,from:'',wins:0,last:'',hist:{}}}});
  await q.click('#tab-plan');await q.click('#planMark [data-pane="settings"]');await q.waitForTimeout(400);
  pv=await preview(q);
  ok(/^Home days: up 07:45 · gym 08:25–09:30 · study 09:45–10:00 · lights out 23:45 the night before\. With/.test(pv)&&!/Office/.test(pv),'goal 07:15 at ladder +60 is held at 07:45, no office line: '+pv);
  ok(/Goal: 07:15\. Weekdays stop at 07:45, the latest the morning allows\./.test(await q.$eval('#ladderText',e=>e.textContent)),'the ladder text says where it stops');
  ok(q.errs.length===0,'no page errors'+(q.errs.length?': '+q.errs.join(' | '):''));
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
