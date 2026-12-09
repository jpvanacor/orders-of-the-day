// Work follows the timer, in the browser: start, lunch pause, a late return, the automatic stop. Also the collapsed Earlier panel.
const OUT=process.env.OUT||require('os').tmpdir();
const {chromium}=require('playwright'),mock=require('./mock.js');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
(async()=>{
  const b=await chromium.launch();
  const ctx=await b.newContext({viewport:{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US'});
  await mock(ctx,'2026-12-01T10:20:00-03:00',{checks:{'2026-12-01':['wake.scan']}});
  const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html');await p.waitForTimeout(1500);
  const day=async()=>{await p.click('#tab-day');await p.waitForTimeout(300);const t=await p.$$eval('#view-day .stop',els=>els.map(e=>e.innerText.replace(/\s+/g,' ').trim()));await p.click('#tab-now');await p.waitForTimeout(200);return t;};
  const row=async re=>(await day()).filter(x=>re.test(x))[0]||'';
  const wt=async()=>(await p.$eval('#workTimer',e=>e.innerText.replace(/\s+/g,' ').trim()));
  // block starts now travel in the live notification's plan
  const sched=async re=>(await p.evaluate(()=>{const c=window.__live[window.__live.length-1];return (c?c.data:'').split('\n').map(l=>l.split('|')).filter(x=>x[0]==='B').map(x=>new Date(+x[1]).toTimeString().slice(0,5)+' '+new Date(+x[1]).getDate()+' '+x[5]);})).filter(x=>re.test(x));
  const set=async t=>{await p.evaluate(x=>window.__setNow(x),t);await p.waitForTimeout(2300);};

  console.log('10:20, before the timer starts');
  ok(/13:00 Round 3: name it 1h/.test(await row(/^13:00/))&&/18:00 Round 8: name it 1h/.test(await row(/^18:00/))&&/19:00 Shut down work/.test(await row(/^19:00/)),'work is six rounds of an hour from 13:00 (ends 19:00): '+await row(/^13:00/)+' ... '+await row(/^18:00/));
  // --- idea 12
  const eN=await p.$eval('#earlierN',e=>e.innerText),bodyHidden=await p.$eval('#earlierBody',e=>e.hidden);
  ok(/items/.test(eN)&&bodyHidden,'Earlier panel is one line, closed: "'+eN+'"');
  const h1=(await p.$eval('#earlier',e=>e.getBoundingClientRect().height));
  ok(h1<60,'closed panel height is '+Math.round(h1)+'px');
  await p.click('#earlierToggle');await p.waitForTimeout(300);
  ok(!(await p.$eval('#earlierBody',e=>e.hidden))&&(await p.$$eval('#earlierList input',x=>x.length))>0&&(await p.getAttribute('#earlierToggle','aria-expanded'))==='true','a tap opens the list with its checkboxes');
  await p.screenshot({path:OUT+'/f-earlier-open.png'});
  const before=parseInt(eN,10);
  await p.locator('#earlierList input').first().check();await p.waitForTimeout(2200);
  ok(parseInt(await p.$eval('#earlierN',e=>e.innerText),10)===before-1,'ticking one item lowers the count to '+(before-1));
  await p.click('#earlierToggle');await p.waitForTimeout(300);
  ok(await p.$eval('#earlierBody',e=>e.hidden),'a second tap closes it');
  await p.screenshot({path:OUT+'/f-now-closed.png',fullPage:true});

  console.log('10:20, start the timer');
  await p.click('#wtStart');await p.waitForTimeout(1500);
  ok(/ends about 18:30/.test(await wt()),'tracker: '+await wt());
  ok(/13:00 Round 3: name it 1h/.test(await row(/^13:00/))&&/18:00 Round 8: name it 30m/.test(await row(/^18:00/))&&/18:30 Shut down work/.test(await row(/^18:30/)),'work now ends 18:30: only the last round moved: '+await row(/^18:00/));
  ok(/^18:30 Shut down work/.test(await row(/Shut down/)),'shutdown at 18:30: '+await row(/Shut down/));
  ok(/^18:45 Dinner/.test(await row(/Dinner/)),'dinner at 18:45');
  ok(/^22:15 Wind down/.test(await row(/Wind down/)),'wind-down still 22:15');
  ok((await sched(/18:30 1 Shut down work/)).length===1&&(await sched(/19:00 1 Shut down/)).length===0,'the Shut down notification moved to 18:30');

  console.log('12:00, pause for lunch');
  await set('2026-12-01T12:00:00-03:00');
  await p.click('#wtPause');await p.waitForTimeout(1200);
  ok(/paused, ends about 18:30/.test(await wt()),'tracker: '+await wt());
  await set('2026-12-01T12:40:00-03:00');
  ok(/^18:30 Shut down work/.test(await row(/Shut down/)),'at 12:40, still paused: shutdown stays 18:30');

  console.log('13:20, back 20 minutes late');
  await set('2026-12-01T13:20:00-03:00');
  ok(/ends about 18:50/.test(await wt()),'tracker while still paused: '+await wt());
  ok(/^18:50 Shut down work/.test(await row(/Shut down/)),'shutdown moved to 18:50');
  await p.click('#wtPause');await p.waitForTimeout(1200);
  ok(/ends 18:50/.test(await wt())&&!/about/.test(await wt()),'after Resume: '+await wt());
  ok((await sched(/18:50 1 Shut down work/)).length===1,'the Shut down notification is at 18:50');

  console.log('18:50, the timer ends by itself');
  await set('2026-12-01T18:50:30-03:00');
  ok(/worked, 10:20–18:50/.test(await wt()),'tracker: '+await wt());
  ok(/Shut down work/i.test(await p.$eval('#nowTitle',e=>e.innerText)),'the Now card says: '+await p.$eval('#nowTitle',e=>e.innerText));
  ok(/^18:50 Shut down work/.test(await row(/Shut down/)),'plan keeps shutdown at 18:50');
  await p.screenshot({path:OUT+'/f-day-end.png',fullPage:true});

  console.log('reload keeps the plan');
  await p.reload();await p.waitForTimeout(1500);
  ok(/^18:50 Shut down work/.test(await row(/Shut down/)),'after a reload, shutdown is still 18:50');

  console.log('next morning: back to the usual plan');
  await set('2026-12-02T08:00:00-03:00');await p.reload();await p.waitForTimeout(1500);
  ok(/13:00 Round 3: name it 1h/.test(await row(/^13:00/))&&/18:00 Round 8: name it 1h/.test(await row(/^18:00/)),'Wednesday is back to six rounds of an hour from 13:00: '+await row(/^18:00/));
  ok(/^19:00 Commute home/.test(await row(/Commute home/)),'the office commute home is at 19:00 again');
  console.log(errs.length?'PAGE ERRORS '+errs.join(' | '):'no page errors');
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
