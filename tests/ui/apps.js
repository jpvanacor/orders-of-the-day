// Open buttons: items that name another app get a button that opens it, only in the Android app and only when that app is on the phone.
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
const btns=(p,root)=>p.$$eval(root+' .checks li',l=>l.map(x=>x.querySelector('.s').textContent.slice(0,34)+(x.querySelector('.appgo')?' ['+x.querySelector('.appgo').textContent+']':'')));
const ANKI='com.ichi2.anki',FIT='com.fitbod.fitbod',CEN='io.github.jpvanacor.central';
(async()=>{
  const b=await chromium.launch();
  console.log('Android app with Anki, Fitbod and Central on the phone');
  let p=await open(b,'2026-12-01T09:00:00-03:00',{apps:[ANKI,FIT,CEN]});
  let l=await btns(p,'#nowChecks');
  ok(l.join(' / ')==="Phone in the drawer / Today's true or false cards",'the study block has no button, the phone is in the drawer: '+l.join(' / '));
  await p.click('#tab-day');await p.waitForTimeout(500);
  const gym=await p.$$eval('#rail .stop',l=>l.filter(x=>x.querySelector('.ttl').textContent==='Gym').map(x=>[...x.querySelectorAll('.appgo')].map(a=>a.textContent).join())[0]);
  ok(gym==='Open Fitbod','the gym\'s workout item opens Fitbod: '+gym);
  // Wednesday at the office: Anki on the commute, both ways
  p=await open(b,'2026-12-02T09:10:00-03:00',{apps:[ANKI,FIT,CEN]});
  l=await btns(p,'#nowChecks');
  ok(l.join(' / ')==='Anki or an audio class [Open Anki]','the commute: '+l.join(' / '));
  await p.click('#nowChecks .appgo');await p.waitForTimeout(300);
  ok(JSON.stringify(await p.evaluate(()=>window.__opened))===JSON.stringify([ANKI])&&!(await p.$eval('#nowChecks input[data-item="commute.anki"]',e=>e.checked)),'the button opens Anki and does not tick the item');
  await p.click('#nowChecks label[for$="commute-anki"]');await p.waitForTimeout(300);
  ok(await p.$eval('#nowChecks input[data-item="commute.anki"]',e=>e.checked),'the item itself still ticks');
  await p.screenshot({path:OUT+'/a-now.png',clip:{x:0,y:150,width:412,height:420}});
  await p.click('#tab-day');await p.waitForTimeout(500);
  const anki=await p.$$eval('#rail .stop',l=>l.filter(x=>x.querySelector('.appgo')&&x.querySelector('.appgo').textContent==='Open Anki').map(x=>x.querySelector('.ttl').textContent).join());
  ok(anki==='Commute,Commute home','in the whole day, only the two commutes offer Anki: '+anki);
  // Sunday: the weekly review names Central twice, and no longer TickTick
  p=await open(b,'2026-12-06T17:40:00-03:00',{apps:[ANKI,FIT,CEN]});
  l=await btns(p,'#nowChecks');
  ok(l.includes('Log the week\'s spending in Central [Open Central]')&&l.includes('Plan the week in Central [Open Central]')&&!l.some(x=>/TickTick/.test(x)),'the weekly review: '+l.filter(x=>/Central|TickTick/.test(x)).join(' / '));
  await p.click('#nowChecks li:has-text("Log the week\'s spending") .appgo');await p.waitForTimeout(300);
  ok((await p.evaluate(()=>window.__opened.join()))===CEN,'it opens Central');
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('only Anki on the phone');
  p=await open(b,'2026-12-06T17:40:00-03:00',{apps:[ANKI]});
  l=await btns(p,'#nowChecks');
  ok(!l.some(x=>/\[/.test(x)),'no button for an app that is not installed: '+l.filter(x=>/Central/.test(x)).join(' / '));
  console.log('none of them, an old app without the plugin, and the web page');
  p=await open(b,'2026-12-01T09:00:00-03:00',{apps:[]});
  ok(!(await p.$('.appgo'))&&p.errs.length===0,'no apps: no buttons, no errors');
  p=await open(b,'2026-12-01T09:00:00-03:00',{native:false});
  ok(!(await p.$('.appgo'))&&p.errs.length===0,'on the web: no buttons, no errors');
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
