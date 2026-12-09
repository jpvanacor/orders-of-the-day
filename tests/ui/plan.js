// The Plan tab: its three parts, which section lives where, the part it reopens on, and the week score (study in focus minutes).
const OUT=process.env.OUT||require('os').tmpdir();
const {chromium}=require('playwright'),mock=require('./mock.js');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
async function open(b,at,opts,size){
  const ctx=await b.newContext({viewport:size||{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US',colorScheme:(opts&&opts.dark)?'dark':'light'});
  await mock(ctx,at,opts||{});
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(String(e)));
  await p.goto(process.env.APP_URL||'http://127.0.0.1:8765/index.html');await p.waitForTimeout(1800);
  return p;
}
const ms=(d,h,m)=>new Date(2026,d>=30?10:11,d,h,m).getTime();
// what can be seen in the Plan tab right now: the pressed part and the headings of the visible sections
const seen=p=>p.evaluate(()=>{
  const shown=e=>e.getClientRects().length>0;
  return {pressed:[...document.querySelectorAll('#planMark button')].filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.textContent),
    heads:[...document.querySelectorAll('#view-plan .sec')].filter(shown).map(s=>s.querySelector('h2').firstChild.textContent.trim()),
    version:shown(document.getElementById('appVersion'))?document.getElementById('appVersion').textContent:''};
});
const tiles=p=>p.$$eval('#planScore .tile',t=>t.map(x=>x.querySelector('b').textContent+' '+x.querySelector('small').textContent));
const part=async(p,name)=>{await p.click('#planMark [data-pane="'+name+'"]');await p.waitForTimeout(450);};
(async()=>{
  const b=await chromium.launch();
  // Tuesday 1 December 2026, 09:00: a home day, in the morning study block (08:45-10:00). Monday had 50 minutes of focused study.
  const checks={'2026-11-30':['early.go','early.session','early.back','snack.am','snack.pm'],'2026-12-01':['early.go','early.session']};
  const focusLog={'2026-11-30':[{s:ms(30,8,45),e:ms(30,9,35),c:'study',d:1},{s:ms(30,14,0),e:ms(30,14,50),c:'work',d:1}]};
  console.log('Android app, Tuesday 09:00');
  let p=await open(b,'2026-12-01T09:00:00-03:00',{checks,focusLog});
  const where=await p.evaluate(()=>({all:document.querySelectorAll('#view-plan .sec').length,
    week:document.querySelectorAll('#pane-week>.sec').length,settings:document.querySelectorAll('#pane-settings>.sec').length,ref:document.querySelectorAll('#pane-ref>.sec').length}));
  ok(where.all===17&&where.week===4&&where.settings===11&&where.ref===2,'every section sits in one part (Places is in Settings): '+JSON.stringify(where));
  await p.click('#tab-plan');await p.waitForTimeout(400);
  let s=await seen(p);
  ok(s.pressed.join()==='Week'&&s.heads.join(' | ')==='This week | Last weeks | This month | Urgent mode','it opens on Week: '+s.heads.join(' | '));
  let t=await tiles(p);
  ok(t.length===5,'five tiles: '+t.join(' / '));
  ok(t[0]==='2 of 2 training sessions','training: '+t[0]);
  ok(t[1]==='0h50 of 2h30 study, in focus sessions','study counts Monday\'s focus session in a study block, not the one during work: '+t[1]);
  ok(t[2]==='2 of 3 snacks','snacks have their own tile: '+t[2]);
  const skip=await p.$eval('#planScore .sc-skip',e=>e.textContent);
  ok(/^Most skipped: (\S.*? ×\d+)( · \S.*? ×\d+){0,2}$/.test(skip)&&!/Work ×/.test(skip),'up to three skipped blocks are named: '+skip);
  await p.screenshot({path:OUT+'/p-week.png',fullPage:true});

  // a focus session running now is counted up to this minute, and the tile is fresh when the tab opens
  // (09:10: the cards are over and the document round starts, 50 minutes with no break: one session of 50)
  await p.evaluate(()=>window.__setNow('2026-12-01T09:10:00-03:00'));await p.waitForTimeout(1600);
  await p.click('#tab-now');await p.waitForTimeout(300);
  await p.click('#focusGo');await p.waitForTimeout(500);
  await p.click('#fpClose');await p.waitForTimeout(400);
  await p.evaluate(()=>window.__setNow('2026-12-01T09:20:00-03:00'));await p.waitForTimeout(1600);
  await p.click('#tab-plan');await p.waitForTimeout(400);
  t=await tiles(p);
  ok(t[1]==='1h of 2h50 study, in focus sessions','10 minutes into a session, the study tile has moved: '+t[1]);

  // left open on Week, the tile follows the clock (it is drawn again when the minute turns)
  await p.evaluate(()=>window.__setNow('2026-12-01T09:29:58-03:00'));await p.waitForTimeout(3600);
  t=await tiles(p);
  ok(t[1]==='1h10 of 3h study, in focus sessions','and it keeps up while the tab stays open: '+t[1]);

  await part(p,'settings');
  s=await seen(p);
  ok(s.pressed.join()==='Settings'&&s.heads.join(' | ')==='Office days | Places | Tuning | Wake alarm | Notifications | Sound and screen | Phone and PC | Backup','Settings in the app: '+s.heads.join(' | '));
  ok(/^Version \d+ · Android app$/.test(s.version),'the version is shown in the app: '+s.version);
  ok((await p.evaluate(()=>JSON.parse(localStorage.getItem('ood.settings.v1')).planPane))==='settings','the part is remembered');
  await p.screenshot({path:OUT+'/p-settings.png',fullPage:true});
  await part(p,'ref');
  s=await seen(p);
  ok(s.pressed.join()==='Reference'&&s.heads.join(' | ')==='Every week | Rules'&&s.version==='','Reference: '+s.heads.join(' | '));
  await p.screenshot({path:OUT+'/p-ref.png',fullPage:true});
  await p.reload();await p.waitForTimeout(1800);
  await p.click('#tab-plan');await p.waitForTimeout(400);
  s=await seen(p);
  ok(s.pressed.join()==='Reference'&&s.heads.join(' | ')==='Every week | Rules','after a restart the Plan tab opens where it was left: '+s.pressed.join());

  // urgent mode: its bar on the Now tab leads to the control, wherever the Plan tab was left
  await part(p,'week');
  await p.click('#urgentEnds .endbtn');await p.waitForTimeout(600);
  await part(p,'settings');
  await p.click('#tab-now');await p.waitForTimeout(300);
  ok(!(await p.$eval('#urgentBar',e=>e.hidden)),'urgent mode is on, its bar shows on the Now tab');
  await p.click('#urgentBar');await p.waitForTimeout(1100);
  s=await seen(p);
  const top=await p.$eval('#urgentSec',e=>Math.round(e.getBoundingClientRect().top));
  ok(s.pressed.join()==='Week'&&top>=0&&top<600,'the bar opens Plan on Week with Urgent mode in view (top at '+top+' px)');
  ok(!(await p.$eval('#urgentOn',e=>e.hidden))&&(await p.$eval('#urgentState',e=>e.textContent))==='On','and its controls are the "on" ones');
  await p.screenshot({path:OUT+'/p-urgent.png'});
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  // Sunday's weekly reset shows the same score on the Now card
  console.log('Android app, Sunday 17:40 (the weekly review, after the hour of cooking)');
  p=await open(b,'2026-12-06T17:40:00-03:00',{checks,focusLog:{'2026-12-05':[{s:ms(5,8,30),e:ms(5,9,25),c:'study',d:1}]}});
  const card=await p.evaluate(()=>({title:document.getElementById('nowTitle').textContent,hidden:document.getElementById('nowScore').hidden,
    tiles:[...document.querySelectorAll('#nowScore .tile')].map(x=>x.querySelector('b').textContent+' '+x.querySelector('small').textContent)}));
  ok(card.title==='Weekly review'&&!card.hidden&&card.tiles.length===5&&/^0h55 of \d+h\d* study, in focus sessions$/.test(card.tiles[1]),'the Now card carries the five tiles: '+card.tiles.join(' / '));
  await p.screenshot({path:OUT+'/p-sunday.png',fullPage:true});
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('web page');
  p=await open(b,'2026-12-01T09:00:00-03:00',{native:false,checks,focusLog});
  await p.click('#tab-plan');await p.waitForTimeout(300);
  await part(p,'settings');
  s=await seen(p);
  ok(s.heads.join(' | ')==='Office days | Places | Tuning | Sound and screen | Alerts on this computer | Phone and PC | Backup | Android app | On your home screen','Settings on the web: '+s.heads.join(' | '));
  ok(/^Version \d+ · web app$/.test(s.version),'the version is shown: '+s.version);
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('a narrow phone (320 px), dark');
  p=await open(b,'2026-12-01T09:00:00-03:00',{checks,focusLog,dark:true},{width:320,height:640});
  await p.click('#tab-plan');await p.waitForTimeout(400);
  const fit=await p.$$eval('#planMark button',bs=>bs.map(x=>({w:x.clientWidth,need:x.scrollWidth,h:x.offsetHeight})));
  ok(fit.every(f=>f.need<=f.w&&f.h===fit[0].h),'the three names fit on one line: '+JSON.stringify(fit));
  ok((await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)),'no sideways scroll');
  await p.screenshot({path:OUT+'/p-narrow.png',fullPage:true});
  await part(p,'settings');
  ok((await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)),'none in Settings either');
  await p.screenshot({path:OUT+'/p-narrow-settings.png',fullPage:true});
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
