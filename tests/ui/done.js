// The Done button's round trip, web side: what the plan offers, what a press ticks, and what goes back to Android.
const OUT=process.env.OUT||require('os').tmpdir();
const {chromium}=require('playwright'),mock=require('./mock.js');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
const L30={ladder:{level:30,prev:30,from:'',wins:0,last:'',hist:{}}};
async function open(b,at,opts){
  const ctx=await b.newContext({viewport:{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US'});
  await mock(ctx,at,opts||{});
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html');await p.waitForTimeout(2200);
  return p;
}
const blocks=p=>p.evaluate(()=>{const c=window.__live[window.__live.length-1];return c.data.split('\n').map(l=>l.split('|')).filter(x=>x[0]==='B');});
const ticks=p=>p.evaluate(()=>(JSON.parse(localStorage.getItem('ood.checks.v1')||'{}')['2026-12-01']||[]).slice().sort());
const T=s=>new Date(s).getTime();
(async()=>{
  const b=await chromium.launch();
  console.log('Tuesday 09:20, ladder +30, in the Study block');
  let p=await open(b,'2026-12-01T09:20:00-03:00',{settings:L30});
  let B=await blocks(p);
  const find=(B,ref)=>B.filter(x=>x[8]===ref)[0];
  ok(B.every(x=>x.length===9&&/^\d{4}-\d\d-\d\d\/[a-z0-9]+(\.\d+)?$/.test(x[8])),'every block carries its name ('+B[0][8]+', ...)');
  ok(find(B,'2026-12-01/study')[4]==='a','Study offers Done: flags "'+find(B,'2026-12-01/study')[4]+'"');
  ok(find(B,'2026-12-01/work1')[4]==='a'&&find(B,'2026-12-01/work2.3')[4]==='a','the rounds of work offer Done: the prazos round (SIM and eproc to tick) and a round to name (Round done)');
  ok(find(B,'2026-12-01/people')[4]==='','Time with people (no checklist) offers none');
  ok(find(B,'2026-12-01/wind')[4]==='a'&&find(B,'2026-12-01/bed')[4]==='q'&&find(B,'2026-12-01/sleep')[4]==='qh','Wind down offers Done; Read in bed and Sleep keep their flags');
  const calls0=await p.evaluate(()=>window.__live.length);

  console.log('Done pressed on the notification while the app is open');
  await p.evaluate(t=>window.__pressDone('2026-12-01/study',t),T('2026-12-01T09:40:00-03:00'));
  await p.waitForTimeout(2500);
  ok(JSON.stringify(await ticks(p))===JSON.stringify(['study.anki','study.phone']),'both Study items are ticked: '+JSON.stringify(await ticks(p)));
  ok((await p.$$eval('#nowChecks input',els=>els.every(e=>e.checked))),'and the Now card shows them ticked');
  B=await blocks(p);
  ok((await p.evaluate(()=>window.__live.length))>calls0&&find(B,'2026-12-01/study')[4]==='ad','the plan goes back to Android with Study marked done: flags "'+find(B,'2026-12-01/study')[4]+'"');
  ok((await p.evaluate(()=>window.__pendingDone.length))===0,'the press was collected once');

  console.log('unticking in the app brings the button back');
  await p.locator('#nowChecks input').first().uncheck();await p.waitForTimeout(2000);
  B=await blocks(p);
  ok(find(B,'2026-12-01/study')[4]==='a','Study offers Done again: flags "'+find(B,'2026-12-01/study')[4]+'"');

  console.log('items with their own time');
  await p.evaluate(t=>window.__pressDone('2026-12-01/early',t),T('2026-12-01T08:10:00-03:00'));
  await p.waitForTimeout(1500);
  let t=await ticks(p);
  ok(t.includes('early.go')&&t.includes('early.session')&&!t.includes('early.back'),'Done at 08:10 in the Gym ticks the bag and the workout, not "Leave at 08:50"');
  await p.evaluate(t=>window.__pressDone('2026-12-01/early',t),T('2026-12-01T08:55:00-03:00'));
  await p.waitForTimeout(1500);
  ok((await ticks(p)).includes('early.back'),'Done at 08:55 ticks the leaving item too');
  await p.evaluate(t=>{window.__pressDone('2026-12-01/nothing',t);window.__pressDone('garbage',t);window.__pressDone('2026-11-30/study',t);},T('2026-12-01T09:00:00-03:00'));
  await p.waitForTimeout(1500);
  const y=await p.evaluate(()=>JSON.parse(localStorage.getItem('ood.checks.v1'))['2026-11-30']||[]);
  ok(p.errs.length===0&&y.includes('study.anki'),'unknown names are ignored, another day\'s block is ticked on its own day');

  console.log('presses made while the app was closed');
  p=await open(b,'2026-12-01T09:20:00-03:00',{settings:L30,pendingDone:[{ref:'2026-12-01/wake',at:T('2026-12-01T07:30:00-03:00')},{ref:'2026-12-01/breakfast',at:T('2026-12-01T07:50:00-03:00')}]});
  await p.waitForTimeout(1500);
  t=await ticks(p);
  ok(['wake.scan','wake.water','wake.bed','breakfast.eat','breakfast.dishes'].every(x=>t.includes(x)),'they are ticked when the app starts: '+t.length+' items');
  B=await blocks(p);
  ok(p.errs.length===0,'no page errors');

  console.log('live notification off');
  p=await open(b,'2026-12-01T09:20:00-03:00',{settings:Object.assign({live:false},L30)});
  const before=await p.evaluate(()=>window.__live.length);
  await p.locator('#nowChecks input').first().check();await p.waitForTimeout(2000);
  ok((await p.evaluate(()=>window.__live.length))===before,'ticking does not push a plan');
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
