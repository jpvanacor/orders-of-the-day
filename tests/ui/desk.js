// Desk mode: the black page with the current order and its countdown. The way in and out, the screen staying on, what it shows, and that it fits.
const OUT=process.env.OUT||require('os').tmpdir();
const {chromium}=require('playwright'),mock=require('./mock.js');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
async function open(b,at,opts,size,hash){
  const ctx=await b.newContext({viewport:size||{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US'});
  await mock(ctx,at,opts||{});
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html'+(hash||''));await p.waitForTimeout(1800);
  return p;
}
const desk=p=>p.evaluate(()=>{const d=document.getElementById('deskPage'),t=id=>document.getElementById(id).textContent;
  return d.hidden?null:{cat:t('deskCat'),place:t('deskPlace'),title:t('deskTitle'),left:t('deskLeft'),range:t('deskRange'),clock:t('deskClock'),next:t('deskNext'),c:d.style.getPropertyValue('--c'),bar:document.getElementById('deskBar').style.transform};});
const fits=p=>p.evaluate(()=>{const box=document.getElementById('deskIn').getBoundingClientRect(),l=document.getElementById('deskLeft');
  return {in:box.left>=0&&box.right<=innerWidth+1&&box.top>=0&&box.bottom<=innerHeight+1,line:l.scrollWidth<=l.clientWidth+1,h:Math.round(l.getBoundingClientRect().height),bg:getComputedStyle(document.getElementById('deskPage')).backgroundColor};});
(async()=>{
  const b=await chromium.launch();
  console.log('Android app, Tuesday 10:20, "keep the screen on" switched off');
  let p=await open(b,'2026-12-01T10:20:00-03:00',{settings:{awake:false,awakeApp:true}});
  ok(!(await p.$eval('#deskBtn',e=>e.hidden))&&(await p.$eval('#deskBtn',e=>e.textContent))==='Desk mode'&&(await desk(p))===null,'the Now tab has a "Desk mode" button, the page is closed');
  ok(!(await p.evaluate(()=>(window.__screen||[]).includes(true))),'the screen is not kept on (the setting is off)');
  await p.click('#deskBtn');await p.waitForTimeout(400);
  let d=await desk(p);
  ok(d&&d.cat==='Work'&&d.place==='Living room table'&&/^translateX\(-66\.\d\d?%\)$/.test(d.bar)&&d.title==='Work round 1'&&/^39:5\d$/.test(d.left)&&d.range==='10:00–11:00'&&d.clock==='10:20'&&d.next==='Next 11:00 Work round 2'&&d.c==='#AEB8C4','it shows the order, its place, the countdown (a third of the bar) and what comes next: '+JSON.stringify(d));
  let f=await fits(p);
  ok(f.in&&f.line&&f.bg==='rgb(0, 0, 0)'&&f.h>=70,'black, and it fits a 412 px phone with digits '+f.h+' px tall');
  ok((await p.evaluate(()=>location.hash))==='#desk'&&(await p.evaluate(()=>window.__screen[window.__screen.length-1]))===true,'the screen is kept on while it is open');
  await p.screenshot({path:OUT+'/d-portrait.png'});
  const l1=d.left;await p.waitForTimeout(2100);d=await desk(p);
  ok(d.left!==l1,'the countdown runs: '+l1+' then '+d.left);
  await p.evaluate(()=>window.__setNow('2026-12-01T11:50:03-03:00'));await p.waitForTimeout(1700);
  d=await desk(p);
  ok(d&&d.title==='Defrost lunch'&&d.cat==='Meal'&&d.c==='#FF9468'&&/^9:5\d$/.test(d.left)&&d.next==='Next 12:00 Lunch and a walk','at 11:50 it moves on to the next order: '+JSON.stringify(d));
  await p.mouse.click(200,400);await p.waitForTimeout(500);
  ok((await desk(p))===null&&(await p.evaluate(()=>location.hash))!=='#desk'&&(await p.evaluate(()=>window.__screen[window.__screen.length-1]))===false,'a tap leaves it, and the screen may sleep again');
  ok(!(await p.$eval('#view-now',e=>e.hidden))&&!(await p.evaluate(()=>document.body.classList.contains('fp-open'))),'back on the Now tab, scrolling again');
  // the back gesture leaves it too
  await p.click('#deskBtn');await p.waitForTimeout(300);
  await p.goBack();await p.waitForTimeout(400);
  ok((await desk(p))===null,'Back leaves it');
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('the night: it closes when Sleep starts');
  p=await open(b,'2026-12-01T22:40:00-03:00',{});
  await p.click('#deskBtn');await p.waitForTimeout(300);
  d=await desk(p);
  ok(d&&d.title==='Read in bed'&&d.next==='Next 22:45 Sleep','22:40: '+JSON.stringify(d&&[d.title,d.left,d.next]));
  await p.evaluate(()=>window.__setNow('2026-12-01T22:45:02-03:00'));await p.waitForTimeout(1900);
  ok((await desk(p))===null,'at 22:45 it closes by itself');
  ok(await p.$eval('#deskBtn',e=>!e.hidden),'(the button stays)');
  await p.click('#deskBtn');await p.waitForTimeout(300);
  ok((await desk(p))===null,'and it does not open during Sleep');
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('on its side (915 x 412), a long title, and a narrow phone');
  p=await open(b,'2026-12-01T21:30:00-03:00',{},{width:915,height:412},'#desk');
  d=await desk(p);f=await fits(p);
  ok(d&&f.in&&f.line,'opened straight from #desk, it fits a phone lying on its side: '+JSON.stringify([d&&d.title,f.h+' px digits']));
  await p.screenshot({path:OUT+'/d-landscape.png'});
  p=await open(b,'2026-12-01T19:20:00-03:00',{},{width:320,height:640});
  await p.click('#deskBtn');await p.waitForTimeout(300);
  d=await desk(p);f=await fits(p);
  ok(d&&f.in&&f.line,'320 px: '+JSON.stringify([d&&d.title,d&&d.left,f.h+' px digits']));
  await p.screenshot({path:OUT+'/d-narrow.png'});
  ok((await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)),'and the Now tab has no sideways scroll with the new button');
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('web page');
  p=await open(b,'2026-12-01T10:20:00-03:00',{native:false});
  await p.click('#deskBtn');await p.waitForTimeout(300);
  ok((await desk(p))!==null&&p.errs.length===0,'it opens on the web too, no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
