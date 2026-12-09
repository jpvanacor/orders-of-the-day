// Rounds on the screen: naming a round, its place, its break, the alerts on the phone, and the Places in Plan > Settings.
const {chromium}=require('playwright'),mock=require('./mock.js');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
const L0={ladder:{level:0,prev:0,from:'',wins:0,last:'',hist:{}}};
async function open(b,at,opts){
  const ctx=await b.newContext({viewport:{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US'});
  await mock(ctx,at,opts||{});
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(String(e)));
  await p.goto(process.env.APP_URL||'http://127.0.0.1:8765/index.html');await p.waitForTimeout(2200);
  return p;
}
const txt=(p,sel)=>p.$eval(sel,e=>e.textContent.replace(/\s+/g,' ').trim());
const saved=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('ood.settings.v1')));
const T=s=>new Date(s).getTime();
// the Day list as [time, title, sub line] per block
const rail=p=>p.$$eval('#rail li.stop',ls=>ls.map(li=>[(li.querySelector('time')||li.querySelector('.t')||{textContent:''}).textContent.trim(),li.querySelector('.ttl').textContent.trim(),(li.querySelector('.sub')||{textContent:''}).textContent.trim()]));
const NAME='IC 00891.001.078/2021: despacho de diligências';
(async()=>{
  const b=await chromium.launch();

  console.log('Thursday 14:05 at home: the fourth round of work, not named yet');
  let p=await open(b,'2026-12-10T14:05:00-03:00',{settings:L0,live:false});
  ok(await txt(p,'#nowCat')==='Work · Round 4'&&await txt(p,'#nowTitle')==='Round 4: name it','the card says which round it is and asks for its name: '+await txt(p,'#nowCat')+' / '+await txt(p,'#nowTitle'));
  ok(await txt(p,'#nowRange')==='14:00–15:00'&&await txt(p,'#nowWhere')==='Living room table'&&/^Which expediente, and what will you deliver\? One line\. Break at 14:50\.$/.test(await txt(p,'#nowDetail')),'its hour, its place and its order: '+await txt(p,'#nowRange')+' · '+await txt(p,'#nowWhere')+' · '+await txt(p,'#nowDetail'));
  ok(await p.isVisible('#nowRound input')&&await txt(p,'#nowRound label')==='Name this round'&&await txt(p,'#nowRound button')==='Set','a field to name the round, with a Set button');
  ok(/1 × 45 min/.test(await txt(p,'#focusVal'))&&/until 14:50/.test(await txt(p,'#focusSub')),'a focus session offered here stops at the break: '+await txt(p,'#focusVal')+' '+await txt(p,'#focusSub'));
  await p.fill('#nowRound input','  '+NAME+'  ');await p.press('#nowRound input','Enter');await p.waitForTimeout(500);
  ok(await txt(p,'#nowTitle')===NAME&&await p.$eval('#nowTitle',e=>e.classList.contains('long'))&&await txt(p,'#nowDetail')==='Round 4. Break at 14:50.','Enter names it: the name is the title, set smaller: '+await txt(p,'#nowTitle'));
  ok(await txt(p,'#nowRound label')==='This round'&&await txt(p,'#nowRound button')==='Change'&&await p.inputValue('#nowRound input')===NAME,'the field now offers to change it');
  let s=await saved(p);
  ok(s.rounds&&s.rounds['2026-12-10']&&s.rounds['2026-12-10']['work2.2']===NAME&&Object.keys(s.rounds).length===1,'kept for that day, under that round: '+JSON.stringify(s.rounds));
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'nothing sticks out of the screen');

  console.log('what the phone will be told');
  await p.waitForTimeout(1500);
  let N=await p.evaluate(()=>window.__sched.map(n=>({t:new Date(n.schedule.at).getTime(),title:n.title,body:n.body,ch:n.channelId})));
  const at=(t,ch)=>N.filter(n=>n.t===T(t)&&(!ch||n.ch===ch));
  ok(at('2026-12-10T15:00:00-03:00','blocks').length===1&&at('2026-12-10T15:00:00-03:00','blocks')[0].title==='Round 5: name it'&&/^15:00–16:00 · Living room table · Which expediente, and what will you deliver\? One line\. Break at 15:50\.$/.test(at('2026-12-10T15:00:00-03:00','blocks')[0].body),'the next round rings at 15:00 with its hour, place and question: '+JSON.stringify(at('2026-12-10T15:00:00-03:00')));
  ok(at('2026-12-10T14:50:00-03:00').length===1&&at('2026-12-10T14:50:00-03:00')[0].title==='Break: 10 minutes'&&at('2026-12-10T14:50:00-03:00')[0].ch==='headsup'&&at('2026-12-10T14:50:00-03:00')[0].body==='Stand up, drink water, leave the table. At 15:00: Round 5: name it.','the break rings at 14:50, softly like a heads-up, and says what comes at 15:00: '+JSON.stringify(at('2026-12-10T14:50:00-03:00')));
  ok(at('2026-12-10T14:55:00-03:00').length===0&&at('2026-12-10T15:55:00-03:00').length===0,'no 5-minute heads-up in the middle of a break');
  ok(at('2026-12-10T18:55:00-03:00','headsup').length===1&&/^In 5 min: Shut down work$/.test(at('2026-12-10T18:55:00-03:00','headsup')[0].title)&&at('2026-12-10T18:50:00-03:00').length===0,'the last round has no break, so its end keeps the heads-up: '+JSON.stringify(at('2026-12-10T18:55:00-03:00')));
  ok(at('2026-12-11T10:00:00-03:00','blocks').length===1&&at('2026-12-11T10:00:00-03:00','blocks')[0].title==="Today's prazos in SIM and eproc"&&at('2026-12-11T10:50:00-03:00')[0].title==='Break: 10 minutes','tomorrow opens work with the prazos at 10:00, break at 10:50');
  ok(at('2026-12-11T08:45:00-03:00','blocks')[0].title==='Anki: true or false cards'&&at('2026-12-11T09:10:00-03:00','blocks')[0].title==='Study document, topic by topic','and the study with the cards at 08:45, the document at 09:10');
  ok(N.filter(n=>n.title==='Break: 10 minutes').length>=25&&N.length<450,'a week of alerts fits what Android allows: '+N.length+' in all, '+N.filter(n=>n.title==='Break: 10 minutes').length+' breaks');

  console.log('the Day list');
  await p.click('#tab-day');await p.waitForTimeout(600);
  let R=await rail(p);
  const row=(R,t)=>R.filter(x=>x[1]===t)[0];
  ok(!!row(R,NAME)&&/^Living room table · Round 4\. Break at 14:50\.$/.test(row(R,NAME)[2]),'the named round is there under its name, with its place first: '+JSON.stringify(row(R,NAME)));
  ok(R.filter(x=>/^Round \d: name it$/.test(x[1])).length===6&&!!row(R,"Today's prazos in SIM and eproc")&&!!row(R,'Anki: true or false cards'),'the other six rounds still ask for a name; the prazos and the cards are in the list');
  // a round that has not started can be named ahead; one that is over cannot
  const forms=await p.$$eval('#rail li.stop',ls=>ls.filter(li=>li.querySelector('.roundform')).map(li=>li.querySelector('.ttl').textContent.trim()));
  ok(forms.join('|')===[NAME,'Round 5: name it','Round 6: name it','Round 7: name it','Round 8: name it'].join('|'),'the running round and the ones to come can be named here, the ones that are over cannot: '+forms.join(' | '));
  const li5=p.locator('#rail li.stop',{hasText:'Round 5: name it'});
  await li5.locator('summary').click();await li5.locator('input.roundin').fill('PP 01542.000.794/2026: prorrogação');await li5.locator('.roundform button').click();await p.waitForTimeout(500);
  s=await saved(p);R=await rail(p);
  ok(s.rounds['2026-12-10']['work2.3']==='PP 01542.000.794/2026: prorrogação'&&s.rounds['2026-12-10']['work2.2']===NAME&&!!row(R,'PP 01542.000.794/2026: prorrogação'),'the 15:00 round named ahead from the list: '+JSON.stringify(s.rounds));
  await p.click('#tab-now');await p.waitForTimeout(300);
  ok(await txt(p,'#nowTitle')===NAME&&await txt(p,'#nextTitle')==='PP 01542.000.794/2026: prorrogação','Now still shows round 4, and what comes next by its name: '+await txt(p,'#nextTitle'));

  console.log('the break');
  await p.evaluate(()=>window.__setNow('2026-12-10T14:49:57-03:00'));await p.waitForTimeout(1500);
  ok(await txt(p,'#nowDetail')==='Round 4. Break at 14:50.'&&!(await p.$eval('#nowCard',e=>e.classList.contains('on-break'))),'at 14:49 the round is still on');
  await p.waitForTimeout(3500);
  ok(await txt(p,'#nowDetail')==='Break until 15:00. Stand up, drink water, leave the table.'&&await p.$eval('#nowCard',e=>e.classList.contains('on-break'))&&await txt(p,'#nowTitle')===NAME,'at 14:50 the card says break, until 15:00: '+await txt(p,'#nowDetail'));

  console.log('typing a name while the hour turns');
  await p.evaluate(()=>window.__setNow('2026-12-10T14:59:56-03:00'));await p.waitForTimeout(1200);
  await p.fill('#nowRound input','');await p.type('#nowRound input','IC 123: ofício');
  await p.waitForTimeout(6000);
  ok(await txt(p,'#nowCat')==='Work · Round 5'&&await p.inputValue('#nowRound input')==='IC 123: ofício'&&await p.evaluate(()=>document.activeElement&&document.activeElement.classList.contains('roundin')),'the next round started, and the text being typed is still in the field: '+await p.inputValue('#nowRound input'));
  await p.press('#nowRound input','Enter');await p.waitForTimeout(600);
  s=await saved(p);
  ok(s.rounds['2026-12-10']['work2.2']==='IC 123: ofício'&&s.rounds['2026-12-10']['work2.3']==='PP 01542.000.794/2026: prorrogação','it went to the round it was typed for (round 4), not to the one that started: '+JSON.stringify(s.rounds['2026-12-10']));
  ok(await txt(p,'#nowTitle')==='PP 01542.000.794/2026: prorrogação'&&await p.inputValue('#nowRound input')==='PP 01542.000.794/2026: prorrogação','and the card now holds round 5 with its own name');
  // the same in the Day list: a name being typed for a later round survives the redraw at the next hour
  await p.click('#tab-day');await p.waitForTimeout(400);
  const li7=p.locator('#rail li.stop',{hasText:'Round 7: name it'});
  await li7.locator('summary').click();
  await p.evaluate(()=>window.__setNow('2026-12-10T15:59:56-03:00'));await p.waitForTimeout(1200);
  await li7.locator('input.roundin').type('NF 77: arquivamento');
  await p.waitForTimeout(6000);
  ok(await p.evaluate(()=>{const a=document.activeElement;return !!(a&&a.classList.contains('roundin')&&a.value==='NF 77: arquivamento');}),'in the Day list too, the hour turning does not wipe what is being typed');
  await p.keyboard.press('Enter');await p.waitForTimeout(600);
  s=await saved(p);
  ok(s.rounds['2026-12-10']['work2.5']==='NF 77: arquivamento'&&(await rail(p)).some(x=>x[0]==='17:00'&&x[1]==='NF 77: arquivamento'),'and Enter gives it to the 17:00 round: '+JSON.stringify(s.rounds['2026-12-10']));
  await p.evaluate(()=>window.__setNow('2026-12-10T15:01:00-03:00'));await p.waitForTimeout(1500);
  await p.click('#tab-now');await p.waitForTimeout(300);
  // taking a name back
  await p.fill('#nowRound input','');await p.click('#nowRound button');await p.waitForTimeout(500);
  s=await saved(p);
  ok(await txt(p,'#nowTitle')==='Round 5: name it'&&!('work2.3' in s.rounds['2026-12-10'])&&s.rounds['2026-12-10']['work2.2']==='IC 123: ofício','an empty name takes the name back: '+JSON.stringify(s.rounds));
  await p.reload();await p.waitForTimeout(2200);
  await p.click('#tab-day');await p.waitForTimeout(500);
  ok(!!row(await rail(p),'IC 123: ofício'),'the names are still there after the app is opened again');
  ok(p.errs.length===0,'no page errors: '+p.errs.join(' | '));

  console.log('somewhere else today');
  p=await open(b,'2026-12-10T14:05:00-03:00',{settings:L0});
  ok((await p.$$eval('#nowPlace option',os=>os.map(o=>o.textContent+(o.selected?'*':'')))).join('|')==="Living room table*|Office desk|Coffee shop|Parents' house",'Where offers the places: '+(await p.$$eval('#nowPlace option',os=>os.map(o=>o.textContent+(o.selected?'*':'')))).join('|'));
  await p.selectOption('#nowPlace','Coffee shop');await p.waitForTimeout(500);
  s=await saved(p);
  ok(await txt(p,'#nowWhere')==='Coffee shop'&&JSON.stringify(s.where)==='{"2026-12-10":[[840,"Coffee shop"]]}','this round is now at the coffee shop, from 14:00 of that day: '+JSON.stringify(s.where));
  await p.click('#tab-day');await p.waitForTimeout(500);
  R=await rail(p);
  const placeAt=t=>R.filter(x=>x[0]===t).map(x=>x[2].split(' · ')[0])[0];
  ok(placeAt('13:00')==='Living room table'&&placeAt('14:00')==='Coffee shop'&&placeAt('18:00')==='Coffee shop'&&placeAt('19:15')==='Living room table'&&placeAt('20:20')==='Living room table'&&placeAt('12:00')==='Living room table','the rounds from 14:00 on are there; lunch was at home, and from dinner on it is home again: '+['12:00','13:00','14:00','18:00','19:15','20:20'].map(t=>t+' '+placeAt(t)).join(', '));
  await p.click('#tab-now');await p.selectOption('#nowPlace','Living room table');await p.waitForTimeout(500);
  s=await saved(p);
  ok(await txt(p,'#nowWhere')==='Living room table'&&JSON.stringify(s.where)==='{"2026-12-10":[[840,"@home"]]}','and back to the table: '+JSON.stringify(s.where));
  // the live notification carries the round, its place and a Done button
  await p.waitForTimeout(1500);
  const live=await p.evaluate(()=>{const c=window.__live[window.__live.length-1];return c.data.split('\n').map(l=>l.split('|'));});
  const lb=live.filter(x=>x[0]==='B'&&x[8]==='2026-12-10/work2.2')[0];
  ok(lb&&lb[5]==='Round 4: name it'&&/^14:00–15:00 · Living room table · Which expediente/.test(lb[6])&&lb[4]==='a'&&lb[7]==='Next: 15:00 Round 5: name it','the live notification gets the round with its place, and offers Done: '+JSON.stringify(lb));
  ok(!live.some(x=>x[0]==='W'&&+x[1]===T('2026-12-10T14:55:00-03:00'))&&live.some(x=>x[0]==='W'&&+x[1]===T('2026-12-10T18:55:00-03:00')),'and no heads-up inside a break');
  // the break travels with it: shown from 14:50 until the next round starts at 15:00, then it goes away by itself
  const lw=live.filter(x=>x[0]==='W'&&+x[1]===T('2026-12-10T14:50:00-03:00'))[0];
  ok(lw&&+lw[2]===T('2026-12-10T15:00:00-03:00')&&lw[3]==='Break: 10 minutes'&&lw[4]==='Stand up, drink water, leave the table. At 15:00: Round 5: name it.','the live notification gets the break, from 14:50 until 15:00: '+JSON.stringify(lw));
  const ws=live.filter(x=>x[0]==='W').map(x=>[+x[1],+x[2]]).sort((a,b)=>a[0]-b[0]);
  ok(ws.every((w,j)=>w[1]>w[0]&&(j===0||ws[j-1][1]<=w[0])),'no two of its heads-ups are up at the same time');
  // the home screen widget gets the same round, with its place before its order
  const wl=(await p.evaluate(()=>window.__widget||'')).split('\n').map(l=>l.split('|')).filter(x=>+x[0]===T('2026-12-10T14:00:00-03:00'))[0];
  ok(wl&&wl[3]==='Round 4: name it'&&/^Living room table · Which expediente/.test(wl[4]),'the widget gets the round with its place: '+JSON.stringify(wl));
  const sched=await p.evaluate(()=>window.__sched.map(n=>[new Date(n.schedule.at).getTime(),n.title]));
  ok(!sched.some(x=>x[1]==='Break: 10 minutes')&&!sched.some(x=>/^Round \d/.test(x[1]))&&sched.some(x=>/snack/i.test(x[1])),'with the live notification on, rounds and breaks are left to it: no separate notification piles up for them (the snacks keep theirs)');
  ok(p.errs.length===0,'no page errors: '+p.errs.join(' | '));

  console.log('Wednesday at the office');
  p=await open(b,'2026-12-09T14:05:00-03:00',{settings:L0});
  ok(await txt(p,'#nowWhere')==='Office desk'&&(await p.$$eval('#nowPlace option',os=>os.filter(o=>o.selected).map(o=>o.textContent))).join()==='Office desk','work is at the office desk: '+await txt(p,'#nowWhere'));
  p=await open(b,'2026-12-09T12:10:00-03:00',{settings:L0});
  ok(await p.isHidden('#nowWhere')&&await p.isHidden('#nowPlaceRow')&&await p.isHidden('#nowRound'),'lunch at the office names no place and asks for no name');
  // the office morning is two blocks now (the cards, then the document): the pick stays open through both
  p=await open(b,'2026-12-09T08:00:00-03:00',{settings:L0});
  ok(await txt(p,'#nowTitle')==='Study document, topic by topic'&&await p.isVisible('#gymNow')&&await p.$$eval('#gymNow button',bs=>bs.length===2&&bs.every(x=>!x.disabled)),'at 08:00, in the document round, study or the gym can still be picked');
  p=await open(b,'2026-12-10T12:10:00-03:00',{settings:L0});
  ok(await txt(p,'#nowWhere')==='Living room table'&&await p.isHidden('#nowPlaceRow')&&await p.isHidden('#nowRound'),'lunch at home says the table, and offers no other place: only work and study move');

  console.log('Plan > Settings > Places');
  p=await open(b,'2026-12-10T14:05:00-03:00',{settings:L0});
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(400);
  ok(await p.inputValue('#plHome')==='Living room table'&&await p.inputValue('#plOffice')==='Office desk'&&await p.inputValue('#plRead')===''&&await p.inputValue('#plAway')==="Coffee shop, Parents' house",'the places as they come: '+await p.inputValue('#plHome')+' / '+await p.inputValue('#plAway'));
  await p.fill('#plHome','Office room desk');await p.fill('#plRead','Sofa');await p.fill('#plAway','Café, Parents\' house, café ,');await p.click('#placeSave');await p.waitForTimeout(500);
  s=await saved(p);
  ok(JSON.stringify(s.places)==='{"home":"Office room desk","office":"Office desk","read":"Sofa","away":["Café","Parents\' house","café"]}'&&/^Saved\./.test(await txt(p,'#placeHint')),'saved: '+JSON.stringify(s.places));
  await p.click('#tab-now');await p.waitForTimeout(300);
  ok(await txt(p,'#nowWhere')==='Office room desk'&&(await p.$$eval('#nowPlace option',os=>os.map(o=>o.textContent))).join('|')==="Office room desk|Office desk|Café|Parents' house|café",'the round and the list of places follow: '+await txt(p,'#nowWhere'));
  await p.click('#tab-day');await p.waitForTimeout(400);
  R=await rail(p);
  ok(R.filter(x=>x[0]==='12:00')[0][2].startsWith('Office room desk · ')&&R.filter(x=>x[0]==='19:15')[0][2].startsWith('Office room desk · '),'so do the meals');
  ok(p.errs.length===0,'no page errors: '+p.errs.join(' | '));

  await b.close();
  console.log(fails?fails+' FAILED':'all passed');
  process.exitCode=fails?1:0;
})();
