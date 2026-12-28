// Rounds on the screen: a work round is a plain division (nothing to name, nothing to tick), with its place, its break
// and its alerts; and the Places in Plan > Settings.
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
// the Day list as [time, title, sub line, has something to tick] per block
const rail=p=>p.$$eval('#rail li.stop',ls=>ls.map(li=>[(li.querySelector('.t')||{textContent:''}).textContent.trim(),li.querySelector('.ttl').textContent.trim(),(li.querySelector('.sub')||{textContent:''}).textContent.trim(),!!li.querySelector('input[type=checkbox]')]));
(async()=>{
  const b=await chromium.launch();

  console.log('Thursday 14:05 at home: the fourth round of work');
  let p=await open(b,'2026-12-10T14:05:00-03:00',{settings:L0,live:false});
  ok(await txt(p,'#nowCat')==='Work'&&await txt(p,'#nowTitle')==='Work round 4','the card says which round it is: '+await txt(p,'#nowCat')+' / '+await txt(p,'#nowTitle'));
  ok(await txt(p,'#nowRange')==='14:00–15:00'&&await txt(p,'#nowWhere')==='Living room table'&&await txt(p,'#nowDetail')==='Break at 14:50.','its hour, its place and its break: '+await txt(p,'#nowRange')+' · '+await txt(p,'#nowWhere')+' · '+await txt(p,'#nowDetail'));
  ok(await p.$$eval('#nowCard input[type=text], #nowCard form, #nowRound, .roundin',x=>x.length)===0,'nothing to name: the card has no field to type in');
  ok(await p.isHidden('#nowChecks')&&await p.$$eval('#nowChecks input',x=>x.length)===0,'and nothing to tick');
  ok(/1 × 45 min/.test(await txt(p,'#focusVal'))&&/until 14:50/.test(await txt(p,'#focusSub')),'a focus session offered here stops at the break: '+await txt(p,'#focusVal')+' '+await txt(p,'#focusSub'));
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'nothing sticks out of the screen');

  console.log('what the phone will be told');
  await p.waitForTimeout(1500);
  let N=await p.evaluate(()=>window.__sched.map(n=>({t:new Date(n.schedule.at).getTime(),title:n.title,body:n.body,ch:n.channelId})));
  const at=(t,ch)=>N.filter(n=>n.t===T(t)&&(!ch||n.ch===ch));
  ok(at('2026-12-10T15:00:00-03:00','blocks').length===1&&at('2026-12-10T15:00:00-03:00','blocks')[0].title==='Work round 5'&&at('2026-12-10T15:00:00-03:00','blocks')[0].body==='15:00–16:00, Living room table. Break at 15:50.','the next round rings at 15:00 with its hour, place and break: '+JSON.stringify(at('2026-12-10T15:00:00-03:00')));
  ok(at('2026-12-10T14:50:00-03:00').length===1&&at('2026-12-10T14:50:00-03:00')[0].title==='Break: 10 minutes'&&at('2026-12-10T14:50:00-03:00')[0].ch==='headsup'&&at('2026-12-10T14:50:00-03:00')[0].body==='Stand up, drink water, leave the table. At 15:00: Work round 5.','the break rings at 14:50, softly like a heads-up, and says what comes at 15:00: '+JSON.stringify(at('2026-12-10T14:50:00-03:00')));
  ok(at('2026-12-10T14:55:00-03:00').length===0&&at('2026-12-10T15:55:00-03:00').length===0,'no 5-minute heads-up in the middle of a break');
  ok(at('2026-12-10T18:00:00-03:00','blocks')[0].title==='Work round 8'&&at('2026-12-10T18:00:00-03:00','blocks')[0].body==='18:00–19:00, Living room table','the last round has no break to speak of: '+JSON.stringify(at('2026-12-10T18:00:00-03:00','blocks')[0]));
  ok(at('2026-12-10T18:55:00-03:00','headsup').length===1&&/^In 5 min: Shut down work$/.test(at('2026-12-10T18:55:00-03:00','headsup')[0].title)&&at('2026-12-10T18:50:00-03:00').length===0,'so its end keeps the heads-up: '+JSON.stringify(at('2026-12-10T18:55:00-03:00')));
  ok(at('2026-12-11T10:00:00-03:00','blocks').length===1&&at('2026-12-11T10:00:00-03:00','blocks')[0].title==='Work round 1'&&/^10:00–11:00, Living room table\. Start the work timer when you sit down: the evening follows it\. Break at 10:50\.$/.test(at('2026-12-11T10:00:00-03:00','blocks')[0].body)&&at('2026-12-11T10:50:00-03:00')[0].title==='Break: 10 minutes','tomorrow work opens with round 1 at 10:00, break at 10:50: '+at('2026-12-11T10:00:00-03:00','blocks')[0].body);
  ok(at('2026-12-11T08:45:00-03:00','blocks')[0].title==='Anki: true or false cards'&&at('2026-12-11T09:10:00-03:00','blocks')[0].title==='Study document, topic by topic','and the study with the cards at 08:45, the document at 09:10');
  ok(!N.some(n=>/name it|prazos|expediente/i.test(n.title+' '+n.body)),'no alert asks for a name or speaks of the prazos');
  ok(N.filter(n=>n.title==='Break: 10 minutes').length>=25&&N.length<450,'a week of alerts fits what Android allows: '+N.length+' in all, '+N.filter(n=>n.title==='Break: 10 minutes').length+' breaks');

  console.log('the Day list');
  await p.click('#tab-day');await p.waitForTimeout(600);
  let R=await rail(p);
  const W=R.filter(x=>/^Work round \d$/.test(x[1]));
  ok(W.map(x=>x[0]+' '+x[1]).join(', ')==='10:00 Work round 1, 11:00 Work round 2, 13:00 Work round 3, 14:00 Work round 4, 15:00 Work round 5, 16:00 Work round 6, 17:00 Work round 7, 18:00 Work round 8','work is eight rounds on the hour: '+W.map(x=>x[0]+' '+x[1]).join(', '));
  ok(W.filter(x=>x[0]!=='10:00'&&x[0]!=='16:00').every(x=>!x[3])&&R.filter(x=>x[0]==='14:00')[0][2]==='Living room table. Break at 14:50.'&&R.filter(x=>x[0]==='18:00')[0][2]==='Living room table','a round has nothing to tick (only the two snack times sit in their rounds), and says its place and its break: '+JSON.stringify(R.filter(x=>x[0]==='14:00')[0]));
  ok(await p.$$eval('#rail input[type=text], #rail form',x=>x.length)===0&&!R.some(x=>/name it|prazos/i.test(x[1]+x[2])),'no field to type in, and no prazos round');
  ok(!!R.filter(x=>x[1]==='Anki: true or false cards')[0]&&!!R.filter(x=>x[1]==='Study document, topic by topic')[0],'the cards and the document are in the list');
  await p.click('#tab-now');await p.waitForTimeout(300);

  console.log('the break');
  await p.evaluate(()=>window.__setNow('2026-12-10T14:49:57-03:00'));await p.waitForTimeout(1500);
  ok(await txt(p,'#nowDetail')==='Break at 14:50.'&&!(await p.$eval('#nowCard',e=>e.classList.contains('on-break'))),'at 14:49 the round is still on');
  await p.waitForTimeout(3500);
  ok(await txt(p,'#nowDetail')==='Break until 15:00. Stand up, drink water, leave the table.'&&await p.$eval('#nowCard',e=>e.classList.contains('on-break'))&&await txt(p,'#nowTitle')==='Work round 4','at 14:50 the card says break, until 15:00: '+await txt(p,'#nowDetail'));
  await p.evaluate(()=>window.__setNow('2026-12-10T14:59:57-03:00'));await p.waitForTimeout(5000);
  ok(await txt(p,'#nowTitle')==='Work round 5'&&await txt(p,'#nowDetail')==='Break at 15:50.'&&!(await p.$eval('#nowCard',e=>e.classList.contains('on-break'))),'at 15:00 the next round is on, by itself: '+await txt(p,'#nowTitle'));
  ok(p.errs.length===0,'no page errors: '+p.errs.join(' | '));

  console.log('names kept from version 48');
  p=await open(b,'2026-12-10T14:05:00-03:00',{settings:Object.assign({rounds:{'2026-12-10':{'work2.2':'IC 00891.001.078/2021: despacho'}}},L0)});
  let s=await saved(p);
  ok(await txt(p,'#nowTitle')==='Work round 4'&&JSON.stringify(s.rounds)==='{}','a name given in version 48 is not shown, and is cleared: '+JSON.stringify(s.rounds));
  ok(p.errs.length===0,'no page errors: '+p.errs.join(' | '));

  console.log('somewhere else today');
  p=await open(b,'2026-12-10T14:05:00-03:00',{settings:L0});
  ok((await p.$$eval('#nowPlace option',os=>os.map(o=>o.textContent+(o.selected?'*':'')))).join('|')==="Living room table*|Office desk|Coffee shop|Parents' house",'Where offers the places: '+(await p.$$eval('#nowPlace option',os=>os.map(o=>o.textContent+(o.selected?'*':'')))).join('|'));
  await p.selectOption('#nowPlace','Coffee shop');await p.waitForTimeout(500);
  s=await saved(p);
  ok(await txt(p,'#nowWhere')==='Coffee shop'&&JSON.stringify(s.where)==='{"2026-12-10":[[840,"Coffee shop"]]}','this round is now at the coffee shop, from 14:00 of that day: '+JSON.stringify(s.where));
  await p.click('#tab-day');await p.waitForTimeout(500);
  R=await rail(p);
  const placeAt=t=>R.filter(x=>x[0]===t).map(x=>x[2].split('. ')[0])[0];
  ok(placeAt('13:00')==='Living room table'&&placeAt('14:00')==='Coffee shop'&&placeAt('18:00')==='Coffee shop'&&placeAt('19:15')==='Living room table'&&placeAt('20:20')==='Living room table'&&placeAt('12:00')==='Living room table','the rounds from 14:00 on are there; lunch was at home, and from dinner on it is home again: '+['12:00','13:00','14:00','18:00','19:15','20:20'].map(t=>t+' '+placeAt(t)).join(', '));
  await p.click('#tab-now');await p.selectOption('#nowPlace','Living room table');await p.waitForTimeout(500);
  s=await saved(p);
  ok(await txt(p,'#nowWhere')==='Living room table'&&JSON.stringify(s.where)==='{"2026-12-10":[[840,"@home"]]}','and back to the table: '+JSON.stringify(s.where));
  // the live notification carries the round and its place; a round has nothing to tick, so it offers no Done
  await p.waitForTimeout(1500);
  const live=await p.evaluate(()=>{const c=window.__live[window.__live.length-1];return c.data.split('\n').map(l=>l.split('|'));});
  const lb=live.filter(x=>x[0]==='B'&&x[8]==='2026-12-10/work2.2')[0];
  ok(lb&&lb[5]==='Work round 4'&&lb[6]==='14:00–15:00, Living room table. Break at 14:50.'&&lb[4]===''&&lb[7]==='Next: 15:00 Work round 5','the live notification gets the round with its place, and no Done button: '+JSON.stringify(lb));
  ok(!live.some(x=>x[0]==='W'&&+x[1]===T('2026-12-10T14:55:00-03:00'))&&live.some(x=>x[0]==='W'&&+x[1]===T('2026-12-10T18:55:00-03:00')),'and no heads-up inside a break');
  // the break travels with it: shown from 14:50 until the next round starts at 15:00, then it goes away by itself
  const lw=live.filter(x=>x[0]==='W'&&+x[1]===T('2026-12-10T14:50:00-03:00'))[0];
  ok(lw&&+lw[2]===T('2026-12-10T15:00:00-03:00')&&lw[3]==='Break: 10 minutes'&&lw[4]==='Stand up, drink water, leave the table. At 15:00: Work round 5.','the live notification gets the break, from 14:50 until 15:00: '+JSON.stringify(lw));
  const ws=live.filter(x=>x[0]==='W').map(x=>[+x[1],+x[2]]).sort((a,b)=>a[0]-b[0]);
  ok(ws.every((w,j)=>w[1]>w[0]&&(j===0||ws[j-1][1]<=w[0])),'no two of its heads-ups are up at the same time');
  // the home screen widget gets the same round, with its place before its order
  const wl=(await p.evaluate(()=>window.__widget||'')).split('\n').map(l=>l.split('|')).filter(x=>+x[0]===T('2026-12-10T14:00:00-03:00'))[0];
  ok(wl&&wl[3]==='Work round 4'&&wl[4]==='Living room table. Break at 14:50.','the widget gets the round with its place: '+JSON.stringify(wl));
  const sched=await p.evaluate(()=>window.__sched.map(n=>[new Date(n.schedule.at).getTime(),n.title]));
  ok(!sched.some(x=>x[1]==='Break: 10 minutes')&&!sched.some(x=>/^Work round \d/.test(x[1]))&&sched.some(x=>/snack/i.test(x[1])),'with the live notification on, rounds and breaks are left to it: no separate notification piles up for them (the snacks keep theirs)');
  ok(p.errs.length===0,'no page errors: '+p.errs.join(' | '));

  console.log('Wednesday at the office');
  p=await open(b,'2026-12-09T14:05:00-03:00',{settings:L0});
  ok(await txt(p,'#nowWhere')==='Office desk'&&(await p.$$eval('#nowPlace option',os=>os.filter(o=>o.selected).map(o=>o.textContent))).join()==='Office desk','work is at the office desk: '+await txt(p,'#nowWhere'));
  p=await open(b,'2026-12-09T12:10:00-03:00',{settings:L0});
  ok(await p.isHidden('#nowWhere')&&await p.isHidden('#nowPlaceRow'),'lunch at the office names no place');
  // the office morning is two blocks now (the cards, then the document): the pick stays open through both
  p=await open(b,'2026-12-09T08:00:00-03:00',{settings:L0});
  ok(await txt(p,'#nowTitle')==='Study document, topic by topic'&&await p.isVisible('#gymNow')&&await p.$$eval('#gymNow button',bs=>bs.length===2&&bs.every(x=>!x.disabled)),'at 08:00, in the document round, study or the gym can still be picked');
  p=await open(b,'2026-12-10T12:10:00-03:00',{settings:L0});
  ok(await txt(p,'#nowWhere')==='Living room table'&&await p.isHidden('#nowPlaceRow'),'lunch at home says the table, and offers no other place: only work and study move');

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
  ok(R.filter(x=>x[0]==='12:00')[0][2].startsWith('Office room desk. ')&&R.filter(x=>x[0]==='19:15')[0][2].startsWith('Office room desk. '),'so do the meals');
  ok(p.errs.length===0,'no page errors: '+p.errs.join(' | '));

  await b.close();
  console.log(fails?fails+' FAILED':'all passed');
  process.exitCode=fails?1:0;
})();
