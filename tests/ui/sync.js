// Phone and PC sharing, in a browser: a simulated phone (the Android app, with its mocked plugins) and a simulated PC (the
// web page) exchange through a stand-in for GitHub's file API (github.js). And the alerts of the web page on a computer.
const OUT=process.env.OUT||require('os').tmpdir();
const {chromium}=require('playwright'),mock=require('./mock.js'),fake=require('./github.js');
// ONLY=share|week|alerts runs one part; FAILFAST=1 stops at the first failure; APP_URL points at another copy of the app.
const ONLY=process.env.ONLY||'';
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c){fails++;if(process.env.FAILFAST) process.exit(1);}}
const URL_=process.env.APP_URL||'http://127.0.0.1:8765/index.html',TOKEN='github_pat_test';
const get=(p,k)=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),k);
const status=p=>p.$eval('#syncStatus',e=>e.textContent);
const hidden=(p,sel)=>p.$eval(sel,e=>e.hidden);
const press=(p,sel)=>p.evaluate(s=>document.querySelector(s).click(),sel);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const canon=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canon).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}';
async function until(fn,ms){const end=Date.now()+(ms||6000);for(;;){if(await fn()) return true;if(Date.now()>end) return false;await sleep(100);}}
// one exchange, started by hand, and waited for
async function share(p){await press(p,'#syncNow');await sleep(150);await until(()=>p.evaluate(()=>!document.getElementById('syncNow').disabled),8000);await sleep(150);}
async function device(b,gh,at,native,opts){
  const ctx=await b.newContext({viewport:native?{width:412,height:915}:{width:1366,height:820},timezoneId:'America/Sao_Paulo',locale:'en-US'});
  await mock(ctx,at,Object.assign({native},opts||{}));
  const net=await gh.attach(ctx);
  // notifications of the web page are recorded instead of shown; the test decides whether the window is in front
  await ctx.addInitScript(()=>{
    window.__notes=[];window.__front=true;
    class N{constructor(title,o){window.__notes.push({title,body:o&&o.body,tag:o&&o.tag});}
      static get permission(){return sessionStorage.getItem('perm')||'default';}
      static requestPermission(cb){window.__asked=(window.__asked||0)+1;sessionStorage.setItem('perm','granted');if(cb) cb('granted');return Promise.resolve('granted');}
      close(){}}
    window.Notification=N;
    document.hasFocus=()=>window.__front;
    const W=window.Worker;window.__workers=0;
    window.Worker=function(u){window.__workers++;return new W(u);};
  });
  const p=await ctx.newPage();p.errs=[];p.ctx=ctx;p.net=net;
  p.on('pageerror',e=>p.errs.push(String(e)));
  await p.goto(URL_);await p.waitForTimeout(native?1600:1200);
  return p;
}
async function connect(p,repo,token){
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(150);
  await p.fill('#syncRepo',repo);await p.fill('#syncToken',token);await p.click('#syncGo');
  await until(()=>p.evaluate(()=>!document.getElementById('syncGo').disabled&&!/Checking with GitHub/.test(document.getElementById('syncStatus').textContent)),8000);
  await sleep(200);
}
const phoneSeed={settings:{ladder:{level:20,prev:20,from:'',wins:1,last:'2026-12-06',hist:{'2026-12-06':{r:'win',how:'scan',m:4}}},officeDays:[3],timerTarget:445,alarm:true,sound:true,warn:true},
  checks:{'2026-12-06':['wake.scan','wake.water'],'2026-12-07':['wake.scan']}};

(async()=>{
  const b=await chromium.launch();
  const T='2026-12-07T10:05:00-03:00';   // a Monday, in the Work block (10:00–11:50)
  let gh=fake({token:TOKEN});

  if(!ONLY||ONLY==='share'){
  // ------------------------------------------------------------------ connecting
  console.log('connecting the phone');
  const phone=await device(b,gh,T,true,phoneSeed);
  await phone.click('#tab-plan');await phone.click('#planMark [data-pane="settings"]');await phone.waitForTimeout(150);
  ok(/Not connected/.test(await status(phone))&&!(await hidden(phone,'#syncForm'))&&(await hidden(phone,'#syncNow'))&&(await hidden(phone,'#syncBar')),'at first: not connected, the form shows');
  ok(await hidden(phone,'#deskAlertSec'),'the Android app has no "Alerts on this computer"');
  await connect(phone,'not a repository',TOKEN);
  ok(/owner\/name/.test(await status(phone))&&gh.log.length===0,'a name that is not owner/name is refused before anything is sent: '+await status(phone));
  await connect(phone,'joao/orders-sync','');
  ok(/Paste the token/.test(await status(phone))&&gh.log.length===0,'no token: '+await status(phone));
  await connect(phone,'joao/orders-sync','wrong-token');
  ok(/did not accept the token/.test(await status(phone))&&(await get(phone,'ood.sync.v1'))===null,'a wrong token: '+await status(phone));
  await connect(phone,'joao/other',TOKEN);
  ok(/cannot find joao\/other/.test(await status(phone))&&(await get(phone,'ood.sync.v1'))===null,'a repository the token cannot see: '+await status(phone));
  gh.private=false;
  await connect(phone,'joao/orders-sync',TOKEN);
  ok(/is public/.test(await status(phone))&&gh.puts===0&&(await get(phone,'ood.sync.v1'))===null,'a public repository is refused and nothing is uploaded: '+await status(phone));
  gh.private=true;gh.readOnly=true;
  await connect(phone,'joao/orders-sync',TOKEN);
  ok(/not allowed to write/.test(await status(phone))&&(await get(phone,'ood.sync.v1'))===null&&!(await hidden(phone,'#syncForm')),'a token that can only read: '+await status(phone));
  gh.readOnly=false;
  await connect(phone,'joao/orders-sync',TOKEN);
  let f=gh.data();
  ok(/^On, through joao\/orders-sync\. Last exchange: Mon 7 December, 10:0\d\.$/.test(await status(phone))&&(await hidden(phone,'#syncForm'))&&!(await hidden(phone,'#syncNow')),'connected: '+await status(phone));
  ok(f&&f.app==='orders-of-the-day'&&f.kind==='shared'&&f.by==='the phone'&&typeof f.gen==='string'&&f.gen.length>8,'the phone started the shared copy (orders-data.json, by "'+(f&&f.by)+'")');
  ok(f.units['c/2026-12-06/wake.water']&&f.units['c/2026-12-07/wake.scan']&&f.units['s/ladder'][2].level===20&&f.units['s/alarm'][2]===true&&JSON.stringify(f.units['s/officeDays'][2])==='[3]','it holds the ticks, the ladder, the alarm switch and the office days');
  ok(!Object.keys(f.units).some(k=>/^s\/(sound|awake|awakeApp|notify|warn|water|live|planPane|workEnd|lastBackup|askedNotif|alarmPractice|alarmCheck|deskAlert)(\/|$)/.test(k)),'it holds none of the phone\'s own settings (sound, screen, notifications)');
  ok(!gh.text().includes(TOKEN)&&!gh.text().includes('ood.sync'),'the token is not in the shared file');
  ok((await get(phone,'ood.sync.v1')).token===TOKEN&&(await phone.$eval('#syncToken',e=>e.value))==='','the token is kept on the phone, and the field is emptied');
  await phone.click('#backupSave');await phone.waitForTimeout(400);
  const bk=await phone.evaluate(()=>window.__bk&&window.__bk.text);
  ok(bk&&bk.includes('wake.scan')&&!bk.includes(TOKEN)&&!bk.includes('ood.sync'),'a backup file made now does not contain the token either');

  console.log('connecting the PC');
  const pc=await device(b,gh,T,false,{settings:{sound:false,officeDays:[1,2]}});
  ok(!(await hidden(pc,'#deskAlertSec')),'the web page has "Alerts on this computer"');
  await connect(pc,'https://github.com/joao/orders-sync',TOKEN);
  let txt=await status(pc);
  ok(/^A shared copy exists already, last saved from the phone on Mon 7 December, 10:0\d, with 2 days of ticks\. This device has 0 days of ticks\. Choose which one stays: the other one is replaced\.$/.test(txt),'the PC is told what is there before anything changes: '+txt);
  ok(!(await hidden(pc,'#syncTake'))&&!(await hidden(pc,'#syncMine'))&&!(await hidden(pc,'#syncCancel'))&&(await hidden(pc,'#syncGo')),'three choices: the shared copy, this device\'s data, cancel');
  ok(JSON.stringify((await get(pc,'ood.settings.v1')).officeDays)==='[1,2]'&&(await get(pc,'ood.sync.v1'))===null&&gh.puts===1,'so far nothing changed on the PC, nothing was stored, nothing was uploaded');
  await pc.click('#syncCancel');await pc.waitForTimeout(200);
  ok(!(await hidden(pc,'#syncForm'))&&(await get(pc,'ood.sync.v1'))===null,'Cancel: back to the form');
  await connect(pc,'joao/orders-sync.git',TOKEN);
  await pc.click('#syncTake');await pc.waitForTimeout(600);
  let ps=await get(pc,'ood.settings.v1'),pcs=await get(pc,'ood.checks.v1');
  ok(JSON.stringify(ps.officeDays)==='[3]'&&ps.ladder.level===20&&ps.ladder.hist['2026-12-06'].r==='win'&&ps.alarm===true&&ps.timerTarget===445,'after "Use the shared copy": office days, ladder, alarm switch and timer length are the phone\'s');
  ok(pcs['2026-12-06'].length===2&&pcs['2026-12-07'].includes('wake.scan'),'and so are the ticks');
  ok(ps.sound===false,'the PC keeps its own sound setting');
  const pre=await get(pc,'ood.presync.v1');
  ok(pre&&JSON.stringify(JSON.parse(pre.text).data['ood.settings.v1'].officeDays)==='[1,2]'&&!(await hidden(pc,'#syncUndo')),'what the PC had before is kept, with a button to put it back');
  ok(/^On, through joao\/orders-sync/.test(await status(pc))&&gh.puts===1,'the PC is connected and had nothing to upload: '+await status(pc));
  await pc.screenshot({path:OUT+'/sync-pc-settings.png',fullPage:true});

  // ------------------------------------------------------------------ both ways
  console.log('changes travel both ways');
  await pc.click('#tab-now');await pc.waitForTimeout(200);
  const item=await pc.$eval('#nowCard input[type=checkbox]',e=>e.getAttribute('data-item'));
  await pc.click('#nowCard input[type=checkbox]');
  ok(await until(()=>gh.puts===2,7000),'a tick on the PC ('+item+') is uploaded by itself within a few seconds');
  await phone.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  ok(await until(async()=>(await get(phone,'ood.checks.v1'))['2026-12-07'].includes(item),6000),'the phone has it as soon as Orders comes to the front there');
  await phone.click('#tab-now');await phone.waitForTimeout(200);
  ok(await phone.$eval('#nowCard input[data-item="'+item+'"]',e=>e.checked),'and shows it ticked, without a reload');
  // a round of work named on the PC, ahead of time (the 11:00 one), and the place of the day: both reach the phone
  const pb=gh.puts;
  await pc.click('#tab-day');await pc.waitForTimeout(300);
  const li2=pc.locator('#rail li.stop',{hasText:'Round 2: name it'});
  await li2.locator('summary').click();await li2.locator('input.roundin').fill('IC 5: despacho de diligências');await li2.locator('.roundform button').click();
  await pc.click('#tab-now');await pc.waitForTimeout(200);
  await pc.selectOption('#nowPlace','Coffee shop');
  ok(await until(()=>gh.puts>pb&&!!gh.data().units['s/rounds']&&!!gh.data().units['s/where'],9000),'a round named on the PC and "somewhere else today" are uploaded');
  await phone.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  ok(await until(async()=>{const s=await get(phone,'ood.settings.v1');return !!(s.rounds&&s.rounds['2026-12-07']&&s.rounds['2026-12-07']['work1.2']==='IC 5: despacho de diligências'&&s.where&&s.where['2026-12-07']);},6000),'the phone has both');
  ok((await phone.$eval('#nextTitle',e=>e.textContent))==='IC 5: despacho de diligências'&&(await phone.$eval('#nowWhere',e=>e.textContent))==='Coffee shop','and shows them without a reload: next is the round by its name, and this round is at the coffee shop');
  // each ticks something else before either has exchanged
  await phone.evaluate(()=>{const e=document.querySelector('#earlierToggle');if(e&&e.getAttribute('aria-expanded')!=='true') e.click();});await phone.waitForTimeout(300);
  const a1=await phone.$eval('#earlierList input[type=checkbox]',e=>e.getAttribute('data-item')+'|'+e.getAttribute('data-day'));
  await phone.click('#earlierList input[type=checkbox]');
  await pc.evaluate(()=>{const e=document.querySelector('#earlierToggle');if(e&&e.getAttribute('aria-expanded')!=='true') e.click();});await pc.waitForTimeout(300);
  const boxes=await pc.$$eval('#earlierList input[type=checkbox]',a=>a.map(e=>e.getAttribute('data-item')+'|'+e.getAttribute('data-day')));
  const b1=boxes.filter(x=>x!==a1)[0];
  await pc.click('#earlierList input[data-item="'+b1.split('|')[0]+'"]');
  await share(phone);await share(pc);await share(phone);
  let c1=(await get(phone,'ood.checks.v1'))['2026-12-07'],c2=(await get(pc,'ood.checks.v1'))['2026-12-07'];
  ok(c1.includes(a1.split('|')[0])&&c1.includes(b1.split('|')[0])&&JSON.stringify(c1.slice().sort())===JSON.stringify(c2.slice().sort()),'a tick on the phone ('+a1.split('|')[0]+') and another on the PC ('+b1.split('|')[0]+') at the same time: both survive on both');
  // untick on the PC
  await pc.click('#nowCard input[data-item="'+item+'"]');
  await share(pc);await share(phone);
  ok(!(await get(phone,'ood.checks.v1'))['2026-12-07'].includes(item)&&!(await phone.$eval('#nowCard input[data-item="'+item+'"]',e=>e.checked)),'an untick on the PC unticks it on the phone');
  // the work timer
  const workBefore=await phone.evaluate(()=>window.__work.length),planBefore=await phone.evaluate(()=>window.__plan.length);
  await pc.click('#wtStart');
  await share(pc);await share(phone);await phone.waitForTimeout(1200);
  let pt=await get(phone,'ood.timer.v1');
  ok(pt&&pt.startedAt>0&&!pt.stoppedAt&&pt.target===445,'the work timer started on the PC runs on the phone');
  ok(/Pause/.test(await phone.$eval('#wtPause',e=>e.textContent))&&!(await hidden(phone,'#wtStop')),'the phone shows it running');
  const work=await phone.evaluate(()=>window.__work.slice());
  ok(work.length>workBefore&&work[work.length-1]>Date.parse(T),'the phone set its own alarm for the end of work ('+new Date(work[work.length-1]).toISOString()+')');
  await phone.click('#wtStop');await phone.waitForTimeout(150);await phone.click('#wtStop');
  await share(phone);await share(pc);
  ok((await get(pc,'ood.timer.v1')).stoppedAt>0&&/worked/.test(await pc.$eval('#wtEnd',e=>e.textContent)),'stopped on the phone: the PC shows it stopped ('+await pc.$eval('#wtEnd',e=>e.textContent)+')');
  ok(await until(()=>phone.evaluate(()=>window.__work[window.__work.length-1]===0),4000),'and the phone took its work alarm back');
  // the day's plan
  await pc.click('#dtOffice');
  await share(pc);await share(phone);await phone.waitForTimeout(1200);
  ok((await get(phone,'ood.settings.v1')).overrides['2026-12-07']==='office'&&(await phone.$eval('#dtOffice',e=>e.getAttribute('aria-pressed')))==='true','today marked an office day on the PC: the phone shows an office day');
  ok((await phone.evaluate(()=>window.__plan.length))>planBefore,'the phone handed the new hours to Curfew');
  const sched=await phone.evaluate(()=>window.__sched.map(n=>n.title).join(' | '));
  ok(/Commute|commute|Leave|office/i.test(sched),'and set its reminders again for the office day');
  await press(pc,'#dtHome');await share(pc);await share(phone);
  // the wake ladder goes from the phone to the PC
  await phone.click('#tab-plan');await phone.waitForTimeout(150);
  await phone.click('#ladderLater');
  await share(phone);await share(pc);
  ok((await get(pc,'ood.settings.v1')).ladder.level===25,'the ladder moved on the phone (+25 min) is the PC\'s ladder too');
  // the phone's own switches stay on the phone
  await phone.click('#warnTog');await phone.waitForTimeout(200);
  const putsNow=gh.puts;await sleep(3800);
  ok((await get(phone,'ood.settings.v1')).warn===false&&gh.puts===putsNow&&!gh.data().units['s/warn'],'the phone\'s heads-up switch turned off: nothing is uploaded for it');
  ok(gh.notModified>0,'exchanges with nothing new are answered "not modified" ('+gh.notModified+' so far)');
  ok(gh.badHeaders.length===0,'no request used a header GitHub does not allow from a web page'+(gh.badHeaders.length?': '+gh.badHeaders.join(' | '):''));
  // how often an open device asks when nothing changes
  await share(pc);
  let n0=gh.log.length,p0=gh.puts,t0=await pc.evaluate(()=>Date.now());
  for(let i=1;i<=3;i++){await pc.evaluate(t=>window.__setNow(t),t0+31000*i);await sleep(1700);}
  let polls=gh.log.slice(n0);
  ok(polls.length===3&&polls.every(l=>l==='GET /contents/orders-data.json (if-none-match)')&&gh.puts===p0,'with nothing to share the open PC asks once every 30 seconds and is told "not modified": '+polls.length+' requests in 93 seconds, no upload');
  await pc.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});});
  n0=gh.log.length;
  await pc.evaluate(t=>window.__setNow(t),t0+31000*3+60000);await sleep(1700);
  const quiet=gh.log.length-n0;
  await pc.evaluate(t=>window.__setNow(t),t0+31000*3+125000);await sleep(1700);
  ok(quiet===0&&gh.log.length-n0===1,'behind other windows it asks every 2 minutes instead');
  await pc.evaluate(()=>{delete document.hidden;});

  // ------------------------------------------------------------------ harder cases
  console.log('two uploads at once');
  await phone.click('#tab-now');await pc.click('#tab-now');
  await phone.evaluate(()=>{const e=document.querySelector('#earlierToggle');if(e.getAttribute('aria-expanded')!=='true') e.click();});
  await pc.evaluate(()=>{const e=document.querySelector('#earlierToggle');if(e.getAttribute('aria-expanded')!=='true') e.click();});await sleep(400);
  const left=await pc.$$eval('#earlierList input[type=checkbox]',a=>a.filter(e=>!e.checked).map(e=>e.getAttribute('data-item')));
  const x1=left[0],x2=left[1];
  await pc.click('#earlierList input[data-item="'+x1+'"]');
  // the phone's upload lands while the PC's is on its way
  let raced=false;
  gh.beforePut=async()=>{raced=true;await phone.click('#earlierList input[data-item="'+x2+'"]');await share(phone);};
  await share(pc);
  ok(raced&&gh.log.filter(l=>l.startsWith('PUT')).length>gh.puts,'the PC\'s upload was refused once, because the phone got in first');
  ok(/^On, through/.test(await status(pc))&&(gh.data().units['c/2026-12-07/'+x1]||[]).length===3&&(gh.data().units['c/2026-12-07/'+x2]||[]).length===3,'in the same exchange it read again, merged and uploaded again: the shared copy has both ticks ('+x1+', '+x2+')');
  await share(phone);
  c1=(await get(phone,'ood.checks.v1'))['2026-12-07'];c2=(await get(pc,'ood.checks.v1'))['2026-12-07'];
  ok(c1.includes(x1)&&c1.includes(x2)&&c2.includes(x1)&&c2.includes(x2),'and so do both devices');

  console.log('no connection');
  pc.net.offline=true;
  const x3=left[2];
  await pc.click('#earlierList input[data-item="'+x3+'"]');
  await share(pc);
  txt=await status(pc);
  ok(/Could not reach GitHub\. Your changes stay on this device and are shared when it works again\. Last exchange: /.test(txt)&&(await hidden(pc,'#syncBar')),'offline: '+txt);
  ok((await get(pc,'ood.checks.v1'))['2026-12-07'].includes(x3)&&(await get(pc,'ood.syncstate.v1')).pending===true,'the tick is kept, marked as still to share');
  await pc.reload();await pc.waitForTimeout(1200);
  pc.net.offline=false;
  await pc.evaluate(()=>window.dispatchEvent(new Event('online')));
  ok(await until(async()=>(gh.data().units['c/2026-12-07/'+x3]||[]).length===3,8000),'after a reload and with the connection back, it is uploaded by itself');
  await share(phone);
  ok((await get(phone,'ood.checks.v1'))['2026-12-07'].includes(x3),'and reaches the phone');

  console.log('the PC slept through the night');
  // both have yesterday's stopped timer; the PC is cut off and stays asleep; on the phone a new day starts
  pc.net.offline=true;
  await phone.evaluate(t=>window.__setNow(t),'2026-12-08T10:02:00-03:00');
  await sleep(2500);
  ok((await get(phone,'ood.timer.v1'))===null&&(await get(pc,'ood.timer.v1'))!==null,'the next morning the phone clears yesterday\'s timer by itself; the PC, asleep, still has it');
  await phone.click('#wtStart');await share(phone);
  const started=gh.data().units.t;
  // the PC wakes half an hour later and clears yesterday's timer too: by the clock alone, that is the latest change
  await pc.evaluate(t=>window.__setNow(t),'2026-12-08T10:30:00-03:00');await phone.evaluate(t=>window.__setNow(t),'2026-12-08T10:30:00-03:00');
  await sleep(2500);await pc.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  const cleared=(await get(pc,'ood.syncunits.v1')).t;
  ok((await get(pc,'ood.timer.v1'))===null&&cleared.length===2&&started.length===3&&cleared[1]>started[1]&&cleared[0]<started[0],'the PC\'s clearing is written later than the phone\'s start (by '+Math.round((cleared[1]-started[1])/60000)+' min), but as the app\'s own doing');
  pc.net.offline=false;
  await share(pc);await share(phone);await share(pc);
  pt=await get(phone,'ood.timer.v1');const ct=await get(pc,'ood.timer.v1');
  ok(pt&&ct&&pt.day==='2026-12-08'&&!pt.stoppedAt&&ct.startedAt===pt.startedAt,'the timer started on the phone that morning is still running on both after the PC wakes and exchanges');

  console.log('the token stops working');
  gh.token='another-token';
  await share(pc);
  txt=await status(pc);
  ok(/did not accept the token.*make a new one\. Then disconnect and connect again with it\./.test(txt)&&(await pc.$eval('#syncStatus',e=>e.classList.contains('warn'))),'the PC says so: '+txt);
  await pc.click('#tab-now');await pc.waitForTimeout(200);
  ok(!(await hidden(pc,'#syncBar'))&&/stopped/.test(await pc.$eval('#syncBarText',e=>e.textContent)),'a bar on the Now tab says sharing stopped');
  await pc.screenshot({path:OUT+'/sync-pc-bar.png'});
  await pc.click('#syncBar');await pc.waitForTimeout(500);
  ok(!(await hidden(pc,'#pane-settings'))&&(await pc.$eval('#tab-plan',e=>e.getAttribute('aria-current')))==='page','tapping it opens the settings');
  gh.token=TOKEN;
  await share(pc);
  ok(/^On, through/.test(await status(pc))&&(await hidden(pc,'#syncBar')),'with the token working again it carries on, and the bar goes');
  // garbage in the file
  const good=gh.text();
  gh.write('{"something":"else"}');
  await share(pc);
  ok(/not an Orders shared copy/.test(await status(pc))&&(await get(pc,'ood.checks.v1'))['2026-12-07'].includes(x3),'a file that is not a shared copy: the PC says so and keeps its data: '+await status(pc));
  gh.write(good);await share(pc);
  ok(/^On, through/.test(await status(pc)),'the right file again: it carries on');
  // a setting removed in the shared copy, which the app fills in again by itself: that is recorded as the app's doing
  const cur=gh.data(),tAt=(await pc.evaluate(()=>Date.now()))+5000;
  cur.units['s/timerTarget']=[tAt,tAt];
  gh.write(JSON.stringify(cur));
  await share(pc);
  const filled=(await get(pc,'ood.syncunits.v1'))['s/timerTarget'];
  ok((await get(pc,'ood.settings.v1')).timerTarget===430&&filled.length===3&&filled[2]===430&&filled[0]===tAt&&filled[1]>tAt,'a setting the shared copy removed is filled in with its usual value, recorded as the app\'s own doing (not as a decision made on the PC)');
  gh.status=500;await share(pc);
  ok(/Could not reach GitHub \(GitHub answered 500\)/.test(await status(pc)),'GitHub answering with an error: '+await status(pc));
  gh.status=0;await share(pc);
  // the file is deleted from the repository
  const genWas=gh.data().gen;
  gh.files={};
  await share(pc);
  ok(gh.data()&&gh.data().gen===genWas&&gh.data().by==='the PC'&&gh.data().units['c/2026-12-07/'+x3]&&/^On, through/.test(await status(pc)),'the file deleted on GitHub: the PC puts its copy back');
  await share(phone);
  ok(/^On, through/.test(await status(phone)),'and the phone carries on with it');

  console.log('a backup restored on the phone');
  // just before, with the PC cut off, Friday is made an office day there: the phone has not seen that
  pc.net.offline=true;
  await pc.evaluate(()=>document.querySelectorAll('#officeDays button')[4].click());await sleep(300);
  ok(JSON.stringify((await get(pc,'ood.settings.v1')).officeDays)==='[3,5]','(the PC, cut off, adds Friday to the office days)');
  await phone.click('#tab-plan');await phone.click('#planMark [data-pane="settings"]');await phone.waitForTimeout(150);
  await phone.click('#backupLoad');await phone.waitForTimeout(400);
  txt=await phone.$eval('#backupStatus',e=>e.textContent);
  ok(/Restoring it replaces everything Orders has on this device now\. It also replaces the shared copy: your other devices ask before they take it\.$/.test(txt),'the phone says what a restore does while it is connected: '+txt);
  const genOld=gh.data().gen;
  phone.net.offline=true;
  await Promise.all([phone.waitForNavigation(),phone.click('#backupGo')]);await phone.waitForTimeout(1800);
  await phone.click('#tab-plan');await phone.click('#planMark [data-pane="settings"]');await phone.waitForTimeout(150);
  await share(phone);
  ok(gh.data().gen===genOld&&(await get(phone,'ood.syncstate.v1')).renew===true&&(await get(phone,'ood.sync.v1')).token===TOKEN,'restored with no connection: the phone stays connected and remembers that its data has to replace the shared copy');
  await phone.reload();await phone.waitForTimeout(1800);
  await phone.click('#tab-plan');await phone.click('#planMark [data-pane="settings"]');await phone.waitForTimeout(150);
  phone.net.offline=false;pc.net.offline=false;
  await share(phone);
  ok(gh.data().gen!==genOld&&gh.data().by==='the phone'&&JSON.stringify(gh.data().units['s/officeDays'][2])==='[3]'&&!gh.data().units.t&&/^On, through/.test(await status(phone))&&(await get(phone,'ood.syncstate.v1')).renew===false,'with the connection back (and after another reload) the restored data replaces the shared copy, as a new line of copies');
  await share(pc);
  txt=await status(pc);
  ok(/^The shared copy was replaced from the phone on /.test(txt)&&JSON.stringify((await get(pc,'ood.settings.v1')).officeDays)==='[3,5]','the PC is asked before anything of its own is replaced: '+txt);
  await pc.click('#tab-plan');await pc.waitForTimeout(150);
  await pc.click('#syncTake');await pc.waitForTimeout(600);
  const rs=await get(pc,'ood.settings.v1'),rc=await get(pc,'ood.checks.v1');
  ok(JSON.stringify(rc['2026-12-07'])==='["wake.scan"]'&&rc['2026-12-06'].length===2&&rs.ladder.level===20&&(await get(pc,'ood.timer.v1'))===null&&JSON.stringify(rs.officeDays)==='[3]','once the PC takes it, it has the backup from Monday morning too: its ticks, its ladder, its office days, no timer');
  ok(/^On, through/.test(await status(phone))&&(await get(phone,'ood.sync.v1')).token===TOKEN,'the phone is still connected after the restore');

  console.log('the brake on uploads');
  let braked=0;
  for(let i=1;i<=45&&!braked;i++){
    await pc.evaluate(()=>document.querySelector('input[type=checkbox][data-item]').click());
    await share(pc);
    if(/Too many uploads/.test(await status(pc))) braked=i;
  }
  txt=await status(pc);
  ok(braked>20&&/Too many uploads in a short time, so sharing paused for 15 minutes\. Your changes stay on this device\./.test(txt)&&(await hidden(pc,'#syncBar')),'after 40 uploads within 10 minutes the PC stops uploading (at change '+braked+'): '+txt);
  const heldAt=gh.puts,heldTick=await pc.evaluate(()=>{const e=document.querySelector('input[type=checkbox][data-item]');e.click();return e.getAttribute('data-day')+'/'+e.getAttribute('data-item')+'/'+e.checked;});
  await share(pc);
  ok(gh.puts===heldAt&&(await get(pc,'ood.syncstate.v1')).pending===true,'while it waits, changes are kept and nothing is uploaded');
  await pc.evaluate(()=>window.__setNow(Date.now()+16*60000));await sleep(300);
  await share(pc);
  const hp=heldTick.split('/'),there=(gh.data().units['c/'+hp[0]+'/'+hp[1]]||[]).length===3;
  ok(gh.puts>heldAt&&/^On, through/.test(await status(pc))&&there===(hp[2]==='true'),'16 minutes later it uploads again, with what was kept');
  await share(phone);

  console.log('disconnecting');
  const pcData=JSON.stringify(await get(pc,'ood.checks.v1'));
  await pc.click('#syncLeave');await pc.waitForTimeout(150);
  ok(/Sure\?/.test(await pc.$eval('#syncLeave',e=>e.textContent))&&(await get(pc,'ood.sync.v1'))!==null,'Disconnect asks once');
  await pc.click('#syncLeave');await pc.waitForTimeout(200);
  ok((await get(pc,'ood.sync.v1'))===null&&(await get(pc,'ood.syncstate.v1'))===null&&(await get(pc,'ood.syncunits.v1'))===null&&!(await hidden(pc,'#syncForm')),'then the token and the record are gone from the PC');
  ok(JSON.stringify(await get(pc,'ood.checks.v1'))===pcData&&pcData.length>20,'its data stays');
  const logN=gh.log.length;await sleep(1500);
  ok(gh.log.length===logN,'and nothing more is sent');

  console.log('another device replaces the shared copy');
  const pc2=await device(b,gh,'2026-12-08T10:31:00-03:00',false,{settings:{officeDays:[5],alarm:false},checks:{'2026-12-08':['x.y']}});
  await connect(pc2,'joao/orders-sync',TOKEN);
  const genBefore=gh.data().gen,phoneChecks=JSON.stringify(await get(phone,'ood.checks.v1'));
  await pc2.click('#syncMine');
  ok(await until(()=>gh.data().gen!==genBefore,8000)&&gh.data().by==='the PC'&&gh.data().units['s/alarm'][2]===false,'"Use this device\'s data" on a second PC replaces the shared copy');
  await sleep(300);
  ok(/^On, through/.test(await status(pc2)),'that PC is connected: '+await status(pc2));
  await share(phone);
  txt=await status(phone);
  ok(/^The shared copy was replaced from the PC on Tue 8 December, 1\d:\d\d, with 1 day of ticks\. This device has \d+ days of ticks\. Choose which one stays: the other one is replaced\./.test(txt),'the phone does not merge with it; it asks: '+txt);
  ok(/The wake alarm is off in the shared copy: taking it turns the alarm off on this phone\./.test(txt),'and warns that taking it would turn the wake alarm off');
  ok(JSON.stringify(await get(phone,'ood.checks.v1'))===phoneChecks&&(await get(phone,'ood.settings.v1')).alarm===true,'the phone\'s data is untouched');
  await phone.click('#tab-now');await phone.waitForTimeout(200);
  ok(!(await hidden(phone,'#syncBar'))&&/replaced/.test(await phone.$eval('#syncBarText',e=>e.textContent)),'a bar on the Now tab asks for the choice');
  await phone.screenshot({path:OUT+'/sync-phone-ask.png'});
  n0=gh.log.length;
  await phone.evaluate(()=>window.__setNow(Date.now()+65000));await sleep(2500);
  ok(gh.log.length===n0,'while it waits for the choice, the phone sends nothing, however long');
  await phone.click('#syncBar');await phone.waitForTimeout(500);
  // "Use this device's data", but the upload is refused: the question stays as it was
  gh.readOnly=true;
  const genPhone=(await get(phone,'ood.sync.v1')).gen;
  await phone.click('#syncMine');
  await until(()=>phone.evaluate(()=>!document.getElementById('syncMine').disabled&&!/Sending/.test(document.getElementById('syncStatus').textContent)),8000);await sleep(200);
  txt=await status(phone);
  ok(/not allowed to write/.test(txt)&&!(await hidden(phone,'#syncTake'))&&!(await hidden(phone,'#syncMine'))&&gh.data().by==='the PC','"Use this device\'s data" with the upload refused: the question stays, the shared copy is untouched: '+txt);
  await phone.reload();await phone.waitForTimeout(1800);
  ok((await get(phone,'ood.sync.v1')).gen===genPhone&&JSON.stringify(await get(phone,'ood.checks.v1'))===phoneChecks,'and after a reload the phone is still on its old line, with its data');
  gh.readOnly=false;
  await phone.click('#tab-plan');await phone.click('#planMark [data-pane="settings"]');await phone.waitForTimeout(150);
  await share(phone).catch(()=>{});
  await until(async()=>!(await hidden(phone,'#syncTake')),8000);
  await phone.click('#syncTake');await phone.waitForTimeout(800);
  ok(JSON.stringify(await get(phone,'ood.checks.v1'))==='{"2026-12-08":["x.y"]}'&&JSON.stringify((await get(phone,'ood.settings.v1')).officeDays)==='[5]','the phone took the other copy when told to');
  ok(!(await hidden(phone,'#syncUndo')),'"Put back what was here" is offered');
  await phone.click('#syncUndo');await phone.waitForTimeout(150);
  await Promise.all([phone.waitForNavigation(),phone.click('#syncUndo')]);await phone.waitForTimeout(1600);
  ok(JSON.stringify(await get(phone,'ood.checks.v1'))===phoneChecks&&(await get(phone,'ood.settings.v1')).alarm===true&&(await get(phone,'ood.settings.v1')).ladder.level===20,'put back: the phone has its ticks, its alarm and its ladder again');
  ok((await get(phone,'ood.sync.v1'))===null&&(await get(phone,'ood.presync.v1'))===null,'and it is disconnected, so nothing overwrites anything until it is connected again');
  // connect again, this time keeping the phone's data
  await connect(phone,'joao/orders-sync',TOKEN);
  await phone.click('#syncMine');
  ok(await until(()=>gh.data().by==='the phone',8000),'connected again with "Use this device\'s data": the shared copy is the phone\'s again');
  await sleep(300);
  await share(pc2);
  ok(/The shared copy was replaced from the phone/.test(await status(pc2))&&JSON.stringify(await get(pc2,'ood.checks.v1'))==='{"2026-12-08":["x.y"]}','and now the second PC asks before taking it');
  ok(phone.errs.length===0&&pc.errs.length===0&&pc2.errs.length===0,'no page errors'+([phone,pc,pc2].some(p=>p.errs.length)?': '+phone.errs.concat(pc.errs,pc2.errs).join(' | '):''));
  await phone.ctx.close();await pc.ctx.close();await pc2.ctx.close();
  }

  if(!ONLY||ONLY==='week'){
  // ------------------------------------------------------------------ the week closes with both devices' ticks
  console.log('a finished week is closed after the exchange');
  gh=fake({token:TOKEN});
  const week={};['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05'].forEach(d=>{week[d]=['wake.scan'];});
  const SUN='2026-12-06T21:00:00-03:00',MON='2026-12-07T08:00:00-03:00';
  const ph=await device(b,gh,SUN,true,{settings:{ladder:{level:0,prev:0,from:'',wins:0,last:'',hist:{}},alarm:true},checks:week});
  await connect(ph,'joao/orders-sync',TOKEN);
  const pd=await device(b,gh,SUN,false,{});
  await connect(pd,'joao/orders-sync',TOKEN);await pd.click('#syncTake');await pd.waitForTimeout(500);
  // Sunday night on the phone: three more ticks the PC has not seen
  await ph.evaluate(()=>{});await ph.click('#tab-now');await ph.waitForTimeout(200);
  const sunday=await ph.$$eval('#nowCard input[type=checkbox]',a=>a.length);
  for(let i=0;i<Math.min(3,sunday);i++) await ph.click('#nowCard input[type=checkbox]:not(:checked)');
  await share(ph);
  const sundayTicks=(await get(ph,'ood.checks.v1'))['2026-12-06'].length;
  pd.net.offline=true;
  await pd.evaluate(t=>window.__setNow(t),MON);await pd.reload();await pd.waitForTimeout(1500);
  ok(!(await get(pd,'ood.history.v1'))||!(await get(pd,'ood.history.v1'))['2026-11-30'],'Monday on the PC, before it has exchanged: last week is not closed yet');
  pd.net.offline=false;
  await pd.click('#tab-plan');await pd.click('#planMark [data-pane="settings"]');await pd.waitForTimeout(150);
  await share(pd);await sleep(300);
  const rec=(await get(pd,'ood.history.v1')||{})['2026-11-30'];
  ok(rec&&rec.items[0]===6+sundayTicks,'after the exchange it is closed, counting the phone\'s Sunday ticks too ('+(rec&&rec.items[0])+' ticked items = 6 + '+sundayTicks+')');
  await share(pd);
  await ph.evaluate(t=>window.__setNow(t),MON);await ph.reload();await ph.waitForTimeout(1800);
  await ph.click('#tab-plan');await ph.click('#planMark [data-pane="settings"]');await ph.waitForTimeout(150);
  await share(ph);
  ok(canon((await get(ph,'ood.history.v1')||{})['2026-11-30'])===canon(rec),'the phone has the same record for that week');
  // without sharing the week closes at once, as before
  const solo=await device(b,fake(),MON,false,{checks:week});
  ok(!!((await get(solo,'ood.history.v1'))||{})['2026-11-30'],'a device that shares nothing closes the week when it opens, as before');
  ok(ph.errs.length===0&&pd.errs.length===0&&solo.errs.length===0,'no page errors'+([ph,pd,solo].some(p=>p.errs.length)?': '+ph.errs.concat(pd.errs,solo.errs).join(' | '):''));
  await ph.ctx.close();await pd.ctx.close();await solo.ctx.close();
  }

  if(!ONLY||ONLY==='alerts'){
  // ------------------------------------------------------------------ alerts on a computer
  console.log('alerts on a computer');
  const d=await device(b,fake(),T,false,{settings:{timerTarget:60}});
  ok((await d.title())==='Orders of the Day','off: the window title is the app\'s name');
  await d.click('#tab-plan');await d.click('#planMark [data-pane="settings"]');await d.waitForTimeout(150);
  ok(/^Off\.$/.test(await d.$eval('#deskAlertStatus',e=>e.textContent))&&(await hidden(d,'#deskAlertTest')),'the switch starts off');
  await d.click('#deskAlertTog');await d.waitForTimeout(300);
  ok((await d.evaluate(()=>window.__asked))===1&&/^On\. Keep this window open/.test(await d.$eval('#deskAlertStatus',e=>e.textContent))&&!(await hidden(d,'#deskAlertTest')),'turning it on asks the browser for permission: '+await d.$eval('#deskAlertStatus',e=>e.textContent));
  ok((await d.evaluate(()=>window.__workers))===1,'a worker keeps the seconds going when the window cannot be seen');
  await d.waitForTimeout(1200);
  ok(/^5\d:\d\d · Today's prazos in SIM and eproc$/.test(await d.title()),'the title shows the time left in the current order: "'+await d.title()+'"');
  await d.click('#deskAlertTest');await d.waitForTimeout(200);
  let notes=await d.evaluate(()=>window.__notes.slice());
  ok(notes.length===1&&notes[0].title==='Orders'&&/Test/.test(notes[0].body),'Send a test shows one, even with the window in front');
  // a new order while the window is in front: the chime is enough
  await d.evaluate(t=>window.__setNow(t),'2026-12-07T11:49:57-03:00');await d.waitForTimeout(5200);
  notes=await d.evaluate(()=>window.__notes.slice());
  ok(notes.length===1,'a new order with the window in front: no notification');
  // behind other windows
  await d.evaluate(()=>{window.__front=false;});
  await d.evaluate(t=>window.__setNow(t),'2026-12-07T11:59:57-03:00');await d.waitForTimeout(5200);
  notes=await d.evaluate(()=>window.__notes.slice());
  const nowTitle=await d.$eval('#nowTitle',e=>e.getAttribute('aria-label'));
  ok(notes.length===2&&notes[1].title===nowTitle&&/^12:00–\d\d:\d\d/.test(notes[1].body)&&notes[1].tag==='orders-block','behind other windows: a notification with the new order and its hours: "'+(notes[1]&&notes[1].title)+'", "'+(notes[1]&&notes[1].body)+'"');
  // focus sessions
  await d.evaluate(t=>window.__setNow(t),'2026-12-07T13:01:00-03:00');await d.waitForTimeout(1500);
  await d.evaluate(()=>{window.__notes.length=0;});
  await d.click('#tab-now');await d.waitForTimeout(200);
  await press(d,'#focusGo');await d.waitForTimeout(600);
  await d.evaluate(()=>{if(location.hash==='#focus') history.back();});await d.waitForTimeout(400);
  // in a round of work (13:00-14:00, break at 13:50) a focus session is one stretch, up to the round's break
  const fr=await get(d,'ood.focus.v1');
  ok(fr&&fr.n===1&&new Date(fr.phaseEnd).toTimeString().slice(0,5)==='13:50'&&/· Focus 1 of 1$/.test(await d.title()),'in a round, one focus session up to its break at 13:50: "'+await d.title()+'"');
  await d.evaluate(t=>window.__setNow(t),'2026-12-07T13:49:57-03:00');await d.waitForTimeout(5200);
  notes=await d.evaluate(()=>window.__notes.slice());
  ok(notes.length===1&&notes[0].title==='Break: 10 minutes'&&notes[0].body==='Stand up, drink water, leave the table. At 14:00: Round 4: name it.'&&notes[0].tag==='orders-break'&&/^9:5\d · Break$/.test(await d.title()),'the round\'s break is said once, not twice (the focus session ending there stays quiet): '+JSON.stringify(notes.map(n=>n.title))+', title "'+await d.title()+'"');
  await d.evaluate(t=>window.__setNow(t),'2026-12-07T13:59:57-03:00');await d.waitForTimeout(5200);
  notes=await d.evaluate(()=>window.__notes.slice());
  ok(notes.length===2&&notes[1].title==='Round 4: name it'&&/^14:00–15:00 · Living room table · Which expediente/.test(notes[1].body)&&notes[1].tag==='orders-block','and the next round says its hour, its place and its question: "'+(notes[1]&&notes[1].body)+'"');
  // the last round of the day (18:00-19:00) has no break of its own: there a focus round splits in two, with its own break
  await d.evaluate(t=>window.__setNow(t),'2026-12-07T18:00:30-03:00');await d.waitForTimeout(1500);
  await d.evaluate(()=>{window.__notes.length=0;});
  await press(d,'#focusGo');await d.waitForTimeout(600);
  await d.evaluate(()=>{if(location.hash==='#focus') history.back();});await d.waitForTimeout(400);
  const fo=await get(d,'ood.focus.v1');
  ok(fo&&fo.n>=2&&/· Focus 1 of \d$/.test(await d.title()),'a focus round of '+(fo&&fo.n)+' sessions: the title counts the session down: "'+await d.title()+'"');
  await d.evaluate(t=>window.__setNow(t),fo.phaseEnd-2000);await d.waitForTimeout(4200);
  notes=await d.evaluate(()=>window.__notes.slice());
  ok(notes.length===1&&/^Break: stand up/.test(notes[0].title)&&/Session 2 of \d starts at \d\d:\d\d\./.test(notes[0].body)&&/· Break$/.test(await d.title()),'the break: "'+(notes[0]&&notes[0].title)+'", "'+(notes[0]&&notes[0].body)+'", title "'+await d.title()+'"');
  const fo2=await get(d,'ood.focus.v1');
  await d.evaluate(t=>window.__setNow(t),fo2.phaseEnd-2000);await d.waitForTimeout(4200);
  notes=await d.evaluate(()=>window.__notes.slice());
  ok(notes.length===2&&/^Session 2 of \d: back to it$/.test(notes[1].title),'back to work: "'+(notes[1]&&notes[1].title)+'", "'+(notes[1]&&notes[1].body)+'"');
  // the work timer's end
  await press(d,'#focusStop');await d.waitForTimeout(150);await press(d,'#focusStop');await d.waitForTimeout(300);
  await d.evaluate(()=>{window.__notes.length=0;});
  await press(d,'#wtStart');await d.waitForTimeout(400);
  const tm=await get(d,'ood.timer.v1');
  await d.evaluate(t=>window.__setNow(t),tm.startedAt+60*60000-2000);await d.waitForTimeout(4500);
  notes=(await d.evaluate(()=>window.__notes.slice())).filter(n=>n.tag==='orders-work');
  ok(notes.length===1&&notes[0].title==='Work time done'&&/^1h00 of work since \d\d:\d\d\. The timer stopped\./.test(notes[0].body),'the end of the work time: "'+(notes[0]&&notes[0].title)+'", "'+(notes[0]&&notes[0].body)+'"');
  await d.waitForTimeout(2500);
  ok((await d.evaluate(()=>window.__notes.filter(n=>n.tag==='orders-work').length))===1,'it is said once');
  // off again
  await d.click('#tab-plan');await d.waitForTimeout(150);
  await d.click('#deskAlertTog');await d.waitForTimeout(1300);
  ok((await d.title())==='Orders of the Day'&&(await get(d,'ood.settings.v1')).deskAlert===false,'turned off: the title is the app\'s name again');
  await d.evaluate(()=>{window.__notes.length=0;});
  const here=await d.evaluate(()=>Date.now());
  await d.evaluate(t=>window.__setNow(t),'2026-12-07T18:59:57-03:00');await d.waitForTimeout(5200);
  ok((await d.evaluate(()=>window.__notes.length))===0,'and a new order brings no notification');
  ok(d.errs.length===0,'no page errors'+(d.errs.length?': '+d.errs.join(' | '):''));
  }
  await b.close();
  console.log(fails?fails+' FAILED':'all passed');
  process.exit(fails?1:0);
})().catch(e=>{console.log('  FAIL the test itself stopped: '+(e&&e.stack||e));process.exit(1);});
