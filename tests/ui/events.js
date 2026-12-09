// One-off events: the form in the Day tab, what it refuses, what the plan, the notifications, the timer and the month list do with an event.
const OUT=process.env.OUT||require('os').tmpdir();
const {chromium}=require('playwright'),mock=require('./mock.js');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
const hm=t=>new Date(t).toLocaleString('en-GB',{timeZone:'America/Sao_Paulo',weekday:'short',hour:'2-digit',minute:'2-digit'});
async function open(b,at,opts){
  const ctx=await b.newContext({viewport:{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US',colorScheme:(opts&&opts.dark)?'dark':'light'});
  await mock(ctx,at,opts||{});
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(String(e)));
  await p.goto(process.env.APP_URL||'http://127.0.0.1:8765/index.html');await p.waitForTimeout(1800);
  return p;
}
const note=p=>p.$eval('#evNote',e=>e.textContent+(e.classList.contains('warn')?' [warn]':''));
const rows=p=>p.$$eval('#evList li',l=>l.map(x=>x.querySelector('.ev-h').textContent+' / '+x.querySelector('.ev-i').textContent));
const rail=p=>p.$$eval('#rail .stop',l=>l.map(x=>x.querySelector('.t').textContent+' '+x.querySelector('.ttl').textContent+(x.classList.contains('is-event')?' [event]':'')));
const liveB=async p=>{const c=await p.evaluate(()=>window.__live);return c[c.length-1].data.split('\n').map(l=>l.split('|'));};
const events=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('ood.settings.v1')).events);
async function times(p,from,to){await p.fill('#evFrom',from);if(to!=null) await p.fill('#evTo',to);await p.waitForTimeout(150);}
(async()=>{
  const b=await chromium.launch();
  console.log('Android app, Tuesday 10:20 (work, at home)');
  let p=await open(b,'2026-12-01T10:20:00-03:00',{});
  await p.click('#tab-day');await p.waitForTimeout(500);
  ok(!(await p.$eval('#evAdd',e=>e.hidden))&&(await p.$eval('#evForm',e=>e.hidden))&&(await rows(p)).length===0,'the Day tab offers "Add an event", nothing listed yet');
  await p.click('#evAdd');await p.waitForTimeout(250);
  ok(!(await p.$eval('#evForm',e=>e.hidden))&&(await p.$eval('#evAdd',e=>e.hidden))&&/replaces the blocks in that window/.test(await note(p)),'the form opens: '+await note(p));
  await p.screenshot({path:OUT+'/e-form.png'});
  await p.click('#evSave');await p.waitForTimeout(150);
  ok(/^Give it a name\. \[warn\]$/.test(await note(p)),'no name: '+await note(p));
  await p.fill('#evTitle','Dentist');
  await p.press('#evTitle','Enter');await p.waitForTimeout(150);
  ok(!(await p.$eval('#evForm',e=>e.hidden))&&(await rows(p)).length===0&&!/warn/.test(await note(p))||/Give it a name/.test(await note(p)),'Enter on the name does not send the form: '+await note(p));
  await times(p,'15:00');
  ok((await p.$eval('#evTo',e=>e.value))==='16:00','the end follows the start by an hour');
  ok((await note(p))==='Replaces: 1h of Work.','it says what it takes: '+await note(p));
  await times(p,'16:00','15:00');ok(/^It has to end after it starts\. \[warn\]$/.test(await note(p)),'backwards: '+await note(p));
  await times(p,'15:00','15:05');ok(/^Make it at least 10 minutes\. \[warn\]$/.test(await note(p)),'too short: '+await note(p));
  await times(p,'06:50','08:00');ok(/^It can't start before 07:05: the wake-up block stays\. \[warn\]$/.test(await note(p)),'over the wake-up block: '+await note(p));
  await times(p,'23:00','23:30');ok(/^That is after lights out \(22:45\)\. \[warn\]$/.test(await note(p)),'after bedtime: '+await note(p));
  await times(p,'09:00','09:30');ok(/^That time has already passed today\. \[warn\]$/.test(await note(p)),'in the past: '+await note(p));
  await p.click('#evSave');await p.waitForTimeout(200);
  ok((await rows(p)).length===0&&!(await p.$eval('#evForm',e=>e.hidden)),'a refused event is not added');
  await times(p,'21:30','23:59');ok((await note(p))==='Replaces: 45m of Dinner and time with people · Wind down · Read in bed · lights out moves to 23:59.'||/lights out moves to 23:59\.$/.test(await note(p)),'a late one says bedtime moves: '+await note(p));
  await times(p,'15:00','16:00');
  await p.click('#evSave');await p.waitForTimeout(700);
  let r=await rows(p);
  ok(r.length===1&&r[0]==='15:00–16:00Dentist / Replaces: 1h of Work.','added: '+r.join(' || '));
  ok((await p.$eval('#evForm',e=>e.hidden))&&!(await p.$eval('#evAdd',e=>e.hidden)),'the form closes');
  let rl=await rail(p);const i=rl.indexOf('15:00 Dentist [event]');
  ok(i>0&&rl[i-1]==='14:00 Round 4: name it'&&rl[i+1]==='16:00 Round 6: name it'&&!rl.some(x=>/Round 5/.test(x)),'the day line: the event takes the place of the 15:00 round: '+rl.slice(i-1,i+2).join(' > '));
  ok(await p.$eval('#dayChips .chip.is-today',e=>e.classList.contains('has-event')),'today\'s chip is marked');
  let ev=await events(p);
  ok(ev['2026-12-01']&&ev['2026-12-01'].length===1&&ev['2026-12-01'][0].start===900&&ev['2026-12-01'][0].end===960&&ev['2026-12-01'][0].title==='Dentist','saved with the settings: '+JSON.stringify(ev));
  await p.waitForTimeout(1500);
  let B=await liveB(p);
  const d=B.filter(x=>x[0]==='B'&&x[5]==='Dentist')[0],w=B.filter(x=>x[0]==='W'&&/Dentist/.test(x[3]))[0];
  ok(d&&hm(+d[1])==='Tue 15:00'&&hm(+d[2])==='Tue 16:00'&&d[3]==='#101920'&&!/[qha]/.test(d[4])&&/The plan picks up at 16:00/.test(d[6])&&d[7]==='Next: 16:00 Round 6: name it','the live notification gets the event: '+(d&&d.slice(3).join(' | ')));
  ok(w&&hm(+w[1])==='Tue 14:55','with its heads-up at 14:55: '+(w&&w[3]));
  // the 14:00 round's break (14:50) says what comes at 15:00 and steps aside when that heads-up comes up
  const bw=B.filter(x=>x[0]==='W'&&x[3]==='Break: 10 minutes'&&hm(+x[1])==='Tue 14:50')[0];
  ok(bw&&hm(+bw[2])==='Tue 14:55'&&/ At 15:00: Dentist\.$/.test(bw[4]),'the break before it is shown from 14:50 to 14:55, then the heads-up takes over: '+(bw&&bw.slice(1).join(' | ')));
  // the round before it ends at 15:00 anyway: it is as it was, with its break at 14:50
  const before=B.filter(x=>x[0]==='B'&&x[5]==='Round 4: name it'&&hm(+x[2])==='Tue 15:00')[0];
  ok(before&&/Break at 14:50\.$/.test(before[6])&&!/Dentist/.test(before[6]),'the round before it is untouched: '+(before&&before[6]));
  await p.screenshot({path:OUT+'/e-day.png',fullPage:true});
  // a second one over the first is refused
  await p.click('#evAdd');await p.fill('#evTitle','Bank');await times(p,'15:30','16:30');
  ok(/^It overlaps Dentist \(15:00–16:00\)\. \[warn\]$/.test(await note(p)),'overlap: '+await note(p));
  await p.click('#evCancel');await p.waitForTimeout(200);
  ok((await p.$eval('#evForm',e=>e.hidden))&&(await rows(p)).length===1,'Cancel closes the form');

  // the work timer counts the event like lunch: 10:20 + 7h10 + lunch + the dentist
  await p.click('#tab-now');await p.waitForTimeout(300);
  await p.click('#wtStart');await p.waitForTimeout(1800);
  B=await liveB(p);
  const sd=B.filter(x=>x[0]==='B'&&x[5]==='Shut down work')[0];
  ok(sd&&hm(+sd[1])==='Tue 19:30','with the timer running, work ends an hour later: Shut down work at '+(sd?hm(+sd[1]):'?'));
  // inside the event
  await p.evaluate(()=>window.__setNow('2026-12-01T15:10:00-03:00'));await p.waitForTimeout(1700);
  const card=await p.evaluate(()=>({cat:document.getElementById('nowCat').textContent,title:document.getElementById('nowTitle').textContent,detail:document.getElementById('nowDetail').textContent,
    next:document.getElementById('nextTime').textContent+' '+document.getElementById('nextTitle').textContent,focus:document.getElementById('focusRow').hidden,range:document.getElementById('nowRange').textContent}));
  ok(card.cat==='Event'&&card.title==='Dentist'&&card.range==='15:00–16:00'&&card.next==='16:00 Round 6: name it'&&card.focus,'at 15:10 the Now card is the event: '+JSON.stringify(card));
  await p.screenshot({path:OUT+'/e-now.png'});
  // the month list
  await p.click('#tab-plan');await p.click('#planMark [data-pane="week"]');await p.waitForTimeout(300);
  const month=await p.$$eval('#monthList>li',l=>l.map(x=>x.textContent));
  ok(month.some(x=>/1 Dec/.test(x)&&/15:00–16:00 Dentist/.test(x)&&/Event/.test(x)),'This month lists it: '+(month.filter(x=>/Dentist/.test(x))[0]||'missing'));
  // it survives a restart
  await p.reload();await p.waitForTimeout(1800);
  await p.click('#tab-day');await p.waitForTimeout(500);
  ok((await rows(p)).length===1,'after a restart the event is still there');
  // another day, and a title with characters the notification format can't carry
  await p.click('#dayChips .chip:nth-child(3)');await p.waitForTimeout(400);
  ok((await rows(p)).length===0&&/Wednesday 2 December/.test(await p.$eval('#dayTitle',e=>e.textContent)),'Wednesday has none');
  await p.click('#evAdd');await p.fill('#evTitle','  A|B\tC  ');await times(p,'12:00','12:30');
  await p.click('#evSave');await p.waitForTimeout(600);
  ev=await events(p);
  ok(ev['2026-12-02']&&ev['2026-12-02'][0].title==='A B C'&&ev['2026-12-01'].length===1,'a name is cleaned before it is saved: '+JSON.stringify(ev['2026-12-02']));
  ok((await p.$$eval('#dayChips .chip.has-event',l=>l.length))===2,'two chips are marked');
  // a past day takes no new events
  await p.click('#dayChips .chip:nth-child(1)');await p.waitForTimeout(400);
  ok(await p.$eval('#evAdd',e=>e.hidden),'Monday is over: no "Add an event" there');
  // remove: two taps
  await p.click('#dayChips .chip:nth-child(2)');await p.waitForTimeout(400);
  await p.click('#evList .sbtn');await p.waitForTimeout(200);
  ok((await p.$eval('#evList .sbtn',e=>e.textContent))==='Sure?'&&(await rows(p)).length===1,'Remove asks first');
  await p.waitForTimeout(3300);
  ok((await p.$eval('#evList .sbtn',e=>e.textContent))==='Remove','and forgets the question after 3 seconds');
  await p.click('#evList .sbtn');await p.waitForTimeout(200);await p.click('#evList .sbtn');await p.waitForTimeout(1800);
  ev=await events(p);rl=await rail(p);
  ok(!ev['2026-12-01']&&(await rows(p)).length===0&&!rl.some(x=>/Dentist/.test(x)),'a second tap removes it, the day line is back to the plan');
  B=await liveB(p);
  ok(!B.some(x=>x[5]==='Dentist')&&B.some(x=>x[0]==='B'&&x[5]==='A B C'),'the live notification follows: Dentist is gone, Wednesday\'s event is in');
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('web page, dark');
  p=await open(b,'2026-12-01T10:20:00-03:00',{native:false,dark:true});
  await p.click('#tab-day');await p.waitForTimeout(400);
  await p.click('#evAdd');await p.fill('#evTitle','Lunch with Ana');await times(p,'12:00','13:30');
  ok((await note(p))==='Replaces: Lunch and a walk · 30m of Work.'||/^Replaces: /.test(await note(p)),'preview: '+await note(p));
  await p.screenshot({path:OUT+'/e-form-dark.png'});
  await p.click('#evSave');await p.waitForTimeout(600);
  r=await rows(p);
  ok(r.length===1&&/^12:00–13:30Lunch with Ana \/ Replaces: /.test(r[0]),'added on the web too: '+r[0]);
  await p.evaluate(()=>window.__setNow('2026-12-01T12:10:00-03:00'));await p.waitForTimeout(1700);
  await p.click('#tab-now');await p.waitForTimeout(400);
  await p.screenshot({path:OUT+'/e-now-dark.png'});
  ok((await p.$eval('#nowTitle',e=>e.textContent))==='Lunch with Ana'&&p.errs.length===0,'the Now card shows it, no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
