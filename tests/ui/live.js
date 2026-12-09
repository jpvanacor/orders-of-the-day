// The live notification, web side: what the app hands to Android, what is left for the ordinary notifications, the switch, and the fallback.
const OUT=process.env.OUT||require('os').tmpdir();
const {chromium}=require('playwright'),mock=require('./mock.js'),fs=require('fs');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
const hm=t=>new Date(t).toLocaleString('en-GB',{timeZone:'America/Sao_Paulo',weekday:'short',hour:'2-digit',minute:'2-digit'});
async function open(b,at,opts){
  const ctx=await b.newContext({viewport:{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US'});
  await mock(ctx,at,opts||{});
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html');await p.waitForTimeout(2200);
  return p;
}
const lnTitles=p=>p.evaluate(()=>window.__sched.map(n=>n.title));
(async()=>{
  const b=await chromium.launch();
  console.log('live on (the default), Tuesday 07:51, ladder +30, water on');
  let p=await open(b,'2026-12-01T07:51:00-03:00',{settings:{water:true,ladder:{level:30,prev:30,from:'',wins:0,last:'',hist:{}}}});
  let calls=await p.evaluate(()=>window.__live);
  ok(calls.length>=1&&calls[calls.length-1].enabled===true,'the app handed a plan to the Live plugin ('+calls.length+' call'+(calls.length===1?'':'s')+')');
  const data=calls[calls.length-1].data;fs.writeFileSync(OUT+'/live-data.txt',data);
  const lines=data.split('\n'),B=lines.filter(l=>l.startsWith('B|')).map(l=>l.split('|')),W=lines.filter(l=>l.startsWith('W|')).map(l=>l.split('|'));
  ok(B.every(x=>x.length===9)&&W.every(x=>x.length===5),B.length+' blocks and '+W.length+' heads-ups, all well formed');
  ok(B.every((x,i)=>i===0||+B[i-1][2]===+x[1]),'blocks follow each other with no gap');
  const now=new Date('2026-12-01T07:51:00-03:00').getTime();
  ok(+B[0][1]<=now&&now<+B[0][2]&&B[0][5]==='Breakfast','the first block is the one running now: '+B[0][5]+' '+B[0][6]);
  ok(B[0][7]==='Next: 07:55 Gym','it names what comes next: '+B[0][7]);
  ok(+B[B.length-1][2]-now>6.5*86400000,'the plan covers the coming week (to '+hm(+B[B.length-1][2])+')');
  const sleep=B.filter(x=>x[5]==='Sleep'),bed=B.filter(x=>x[5]==='Read in bed');
  ok(sleep.length>=7&&sleep.every(x=>x[4]==='qh'),'Sleep blocks are hidden and silent ('+sleep.length+')');
  ok(bed.length>=7&&bed.every(x=>x[4]==='q'),'Read in bed is shown without a sound');
  ok(B.filter(x=>!/Sleep|Read in bed/.test(x[5])).every(x=>!/[qh]/.test(x[4])),'every other block rings');
  ok(B.some(x=>/Drink a cup of water/.test(x[6])),'a water reminder near a block start rides on the block: '+(B.filter(x=>/Drink a cup/.test(x[6]))[0]||[])[6]);
  // two kinds travel as heads-ups: the 5-minute heads-up before a block, and a round's break (its last 10 minutes)
  const BR=W.filter(x=>x[3]==='Break: 10 minutes'),HU=W.filter(x=>x[3]!=='Break: 10 minutes');
  ok(HU.length>50&&HU.every(x=>+x[2]-+x[1]===300000&&/^In 5 min: /.test(x[3]))&&HU.every(x=>B.some(y=>+y[1]===+x[2])),'each heads-up is 5 minutes before a block start');
  ok(BR.length>=25&&BR.every(x=>+x[2]-+x[1]===600000&&B.some(y=>+y[1]===+x[2]&&x[4].endsWith(': '+y[5]+'.'))&&B.some(y=>+y[2]===+x[2]&&+y[1]<+x[1])),'each break is the last 10 minutes of a round, up until the next one starts, and names it: '+BR.length+' breaks, e.g. '+(BR[0]||[]).slice(3).join(' | '));
  ok(!HU.some(h=>BR.some(r=>+h[1]<+r[2]&&+h[2]>+r[1])),'a heads-up and a break are never up together');
  let t=await lnTitles(p);
  ok(!t.includes('Gym')&&!t.includes('Study')&&!t.some(x=>/^In 5 min: (?!work time)/.test(x)),'ordinary notifications no longer include block starts or their heads-ups');
  ok(t.includes('Snack time')&&t.includes('Leave the gym')&&t.includes('Drink a cup of water')&&t.includes('Open Orders today'),'snacks, the gym alert, water and the keep-open reminder are still ordinary notifications ('+t.length+' in all)');
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(400);
  ok(!(await p.$eval('#liveRow',e=>e.hidden))&&(await p.$eval('#liveTog',e=>e.textContent))==='On','the switch shows On');
  console.log('       status: '+await p.$eval('#notifStatus',e=>e.textContent));
  await p.screenshot({path:OUT+'/l-plan.png',clip:{x:0,y:0,width:412,height:915}});

  await p.click('#notifTest');await p.waitForTimeout(500);
  ok((await p.evaluate(()=>window.__liveTests))===1&&/rings now/i.test(await p.$eval('#notifTest',e=>e.textContent)),'Send a test rings the live notification: "'+await p.$eval('#notifTest',e=>e.textContent)+'"');
  console.log('switch it off');
  await p.click('#liveTog');await p.waitForTimeout(1500);
  calls=await p.evaluate(()=>window.__live);
  ok(calls[calls.length-1].enabled===false&&calls[calls.length-1].data==='','Android is told to remove it');
  t=await lnTitles(p);
  ok(t.includes('Gym')&&t.includes('Study')&&t.some(x=>/^In 5 min: Gym/.test(x)),'every block has its own notification again ('+t.length+' in all)');
  console.log('       status: '+await p.$eval('#notifStatus',e=>e.textContent));
  await p.click('#liveTog');await p.waitForTimeout(1500);
  calls=await p.evaluate(()=>window.__live);
  ok(calls[calls.length-1].enabled===true&&!(await lnTitles(p)).includes('Gym'),'and back on');
  ok(p.errs.length===0,'no page errors');

  // with it off (or nothing to show), the test is the ordinary one
  await p.click('#liveTog');await p.waitForTimeout(1200);
  await p.evaluate(()=>{window.__liveTests=0;});
  await p.waitForTimeout(4500);await p.click('#notifTest');await p.waitForTimeout(600);
  ok((await p.evaluate(()=>window.__liveTests))===0&&/wait 5 s/.test(await p.$eval('#notifTest',e=>e.textContent))&&(await p.evaluate(()=>window.__sched.length===1&&/each block/.test(window.__sched[0].body))),'with it off, Send a test sends the ordinary test');
  console.log('heads-ups off');
  p=await open(b,'2026-12-01T07:51:00-03:00',{settings:{warn:false}});
  calls=await p.evaluate(()=>window.__live);
  const wOff=calls[calls.length-1].data.split('\n').map(l=>l.split('|')).filter(x=>x[0]==='W');
  ok(wOff.length>=25&&wOff.every(x=>x[3]==='Break: 10 minutes')&&/^B\|/m.test(calls[calls.length-1].data),'no 5-minute heads-ups are handed over; blocks still are, and so are the breaks of the rounds: '+wOff.length);

  console.log('all reminders off');
  p=await open(b,'2026-12-01T07:51:00-03:00',{settings:{notify:false}});
  calls=await p.evaluate(()=>window.__live);
  ok(calls.length>=1&&calls[calls.length-1].enabled===false,'the live notification is switched off too');

  console.log('the Live plugin fails');
  p=await open(b,'2026-12-01T07:51:00-03:00',{liveFails:true});
  await p.waitForTimeout(1500);
  t=await lnTitles(p);
  ok(t.includes('Gym')&&t.some(x=>/^In 5 min: Gym/.test(x)),'fallback: every block gets its own notification ('+t.length+')');
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(300);
  ok(!(await p.$eval('#liveNote',e=>e.hidden)),'and the Plan tab says so');
  ok(p.errs.length===0,'no page errors');

  console.log('the timer moves the evening');
  p=await open(b,'2026-12-01T10:20:00-03:00',{});
  await p.click('#wtStart');await p.waitForTimeout(1800);
  calls=await p.evaluate(()=>window.__live);
  const sd=calls[calls.length-1].data.split('\n').map(l=>l.split('|')).filter(x=>x[0]==='B'&&x[5]==='Shut down work')[0];
  ok(sd&&hm(+sd[1])==='Tue 18:30','after Start, the live plan has Shut down work at '+(sd?hm(+sd[1]):'?'));

  console.log('web app without Android');
  p=await open(b,'2026-12-01T07:51:00-03:00',{native:false});
  ok(p.errs.length===0&&(await p.$eval('#notifSec',e=>e.hidden)),'no errors, and no notification settings on the web');
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
