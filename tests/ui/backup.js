// Backup: save and restore, as a web page (download + file input) and as the Android app (mocked file picker plugin).
const OUT=process.env.OUT||require('os').tmpdir();
const {chromium}=require('playwright'),mock=require('./mock.js'),fs=require('fs'),path=require('path');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
const seed={settings:{ladder:{level:20,prev:20,from:'',wins:1,last:'2026-11-30',hist:{'2026-11-30':{r:'win',how:'scan',m:4}}},officeDays:[3],timerTarget:445},
  checks:{'2026-11-29':['wake.scan','wake.water'],'2026-11-30':['wake.scan','early.go','early.session'],'2026-12-01':['wake.scan']}};
const stored=p=>p.evaluate(()=>{const o={};for(const k of ['ood.settings.v1','ood.checks.v1','ood.focuslog.v1','ood.water.v1']) o[k]=JSON.parse(localStorage.getItem(k)||'null');return o;});
(async()=>{
  const b=await chromium.launch();
  // ---------- web
  console.log('web page');
  let ctx=await b.newContext({viewport:{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US',acceptDownloads:true});
  await mock(ctx,'2026-12-01T11:20:00-03:00',{native:false,settings:seed.settings,checks:seed.checks});
  let p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html');await p.waitForTimeout(1200);
  await p.evaluate(()=>localStorage.setItem('ood.focuslog.v1',JSON.stringify({'2026-12-01':[{s:1,e:2,c:'study',d:1}]})));
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(300);
  ok(/No backup saved yet/.test(await p.$eval('#backupStatus',e=>e.textContent)),'status: '+await p.$eval('#backupStatus',e=>e.textContent));
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#backupSave')]);
  const file=path.join(OUT,'bk-'+dl.suggestedFilename());await dl.saveAs(file);
  const bk=JSON.parse(fs.readFileSync(file,'utf8'));
  ok(dl.suggestedFilename()==='orders-backup-2026-12-01.json','file name: '+dl.suggestedFilename());
  ok(bk.app==='orders-of-the-day'&&bk.version>=31&&bk.data['ood.settings.v1'].ladder.level===20&&Object.keys(bk.data['ood.checks.v1']).length===3&&bk.data['ood.focuslog.v1']['2026-12-01'].length===1,'the file holds the settings, 3 days of ticks and the focus history ('+fs.statSync(file).size+' bytes)');
  ok(/Last backup saved: Tue 1 December, 11:20/.test(await p.$eval('#backupStatus',e=>e.textContent)),'status: '+await p.$eval('#backupStatus',e=>e.textContent));
  // change things, then bring the backup back
  await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('ood.settings.v1'));s.ladder.level=55;s.officeDays=[1,2];localStorage.setItem('ood.settings.v1',JSON.stringify(s));localStorage.setItem('ood.checks.v1',JSON.stringify({'2026-12-01':['x.y']}));localStorage.removeItem('ood.focuslog.v1');});
  await p.reload();await p.waitForTimeout(1200);await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(300);
  ok((await stored(p))['ood.settings.v1'].ladder.level===55,'(data changed: ladder 55, other ticks, no focus history)');
  // a wrong file first
  const bad=path.join(OUT,'bk-bad.json');fs.writeFileSync(bad,'{"hello":1}');
  await p.setInputFiles('#backupFile',bad);await p.waitForTimeout(400);
  ok(/isn't an Orders backup/.test(await p.$eval('#backupStatus',e=>e.textContent))&&(await p.$eval('#backupStatus',e=>e.classList.contains('warn')))&&(await p.$eval('#backupGo',e=>e.hidden)),'a wrong file is refused: '+await p.$eval('#backupStatus',e=>e.textContent));
  fs.writeFileSync(bad,'not json at all');
  await p.setInputFiles('#backupFile',bad);await p.waitForTimeout(400);
  ok(/isn't an Orders backup/.test(await p.$eval('#backupStatus',e=>e.textContent)),'so is a file that is not JSON');
  // the real one: cancel first, then restore
  await p.setInputFiles('#backupFile',file);await p.waitForTimeout(400);
  ok(/This backup is from Tue 1 December, 11:20, with 3 days of ticks\. Restoring it replaces everything/.test(await p.$eval('#backupStatus',e=>e.textContent))&&!(await p.$eval('#backupGo',e=>e.hidden))&&(await p.$eval('#backupSave',e=>e.hidden)),'picked: '+await p.$eval('#backupStatus',e=>e.textContent));
  await p.screenshot({path:OUT+'/b-picked.png'});
  await p.click('#backupCancel');await p.waitForTimeout(200);
  ok((await p.$eval('#backupGo',e=>e.hidden))&&(await stored(p))['ood.settings.v1'].ladder.level===55,'Cancel leaves everything as it was');
  // (the Restore button clears the input before opening the picker, so the same file can be picked twice)
  await p.evaluate(()=>{document.getElementById('backupFile').value='';});
  await p.setInputFiles('#backupFile',file);await p.waitForTimeout(400);
  await Promise.all([p.waitForNavigation(),p.click('#backupGo')]);await p.waitForTimeout(1500);
  let st=await stored(p);
  ok(st['ood.settings.v1'].ladder.level===20&&JSON.stringify(st['ood.settings.v1'].officeDays)==='[3]'&&st['ood.settings.v1'].timerTarget===445,'after the restore: ladder 20, office Wednesday, timer 7h25');
  ok(Object.keys(st['ood.checks.v1']).length===3&&st['ood.checks.v1']['2026-11-30'].includes('early.session')&&!JSON.stringify(st['ood.checks.v1']).includes('x.y'),'the ticks are the backup\'s');
  ok(st['ood.focuslog.v1']&&st['ood.focuslog.v1']['2026-12-01'].length===1,'the focus history is back');
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(300);
  ok(errs.length===0,'no page errors'+(errs.length?': '+errs.join(' | '):''));

  // ---------- Android app (mocked picker)
  console.log('Android app');
  ctx=await b.newContext({viewport:{width:412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US'});
  await mock(ctx,'2026-12-01T11:20:00-03:00',{settings:seed.settings,checks:seed.checks});
  p=await ctx.newPage();const errs2=[];p.on('pageerror',e=>errs2.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html');await p.waitForTimeout(1800);
  await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(300);
  await p.click('#backupSave');await p.waitForTimeout(500);
  const sent=await p.evaluate(()=>window.__bk);
  ok(sent&&sent.name==='orders-backup-2026-12-01.json'&&JSON.parse(sent.text).data['ood.settings.v1'].ladder.level===20,'Save hands the file to the picker plugin: '+(sent&&sent.name));
  ok(/Last backup saved/.test(await p.$eval('#backupStatus',e=>e.textContent)),'status: '+await p.$eval('#backupStatus',e=>e.textContent));
  await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('ood.settings.v1'));s.ladder.level=5;localStorage.setItem('ood.settings.v1',JSON.stringify(s));});
  await p.reload();await p.waitForTimeout(1800);await p.click('#tab-plan');await p.click('#planMark [data-pane="settings"]');await p.waitForTimeout(300);
  await p.click('#backupLoad');await p.waitForTimeout(500);
  ok(/This backup is from Tue 1 December/.test(await p.$eval('#backupStatus',e=>e.textContent)),'Restore reads the picked file: '+(await p.$eval('#backupStatus',e=>e.textContent)).slice(0,70));
  await Promise.all([p.waitForNavigation(),p.click('#backupGo')]);await p.waitForTimeout(2200);
  ok((await stored(p))['ood.settings.v1'].ladder.level===20,'after the restore the ladder is 20 again');
  const wk=await p.evaluate(()=>window.__wake&&window.__wake.times&&window.__wake.times.length);
  ok(wk>0&&(await p.evaluate(()=>window.__live.length))>0,'and the alarm times and the live plan were handed to Android again');
  ok(errs2.length===0,'no page errors'+(errs2.length?': '+errs2.join(' | '):''));
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
