// The weekly history: a finished week is kept, shown under Last weeks, and blocks skipped week after week are named.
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
const hist=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('ood.history.v1')||'null'));
const table=p=>p.$$eval('#histBox .hist>span',l=>{const t=l.map(x=>x.textContent),rows=[];for(let i=5;i<t.length;i+=5) rows.push(t.slice(i,i+5).join(' | '));return rows;});
const ms=(mo,d,h,m)=>new Date(2026,mo,d,h,m).getTime();
// last week (23-29 November): three gym sessions out of four (Wednesday is at the office: no gym), some snacks, two focused study mornings, five mornings with an alarm (3 wins)
const days=['2026-11-23','2026-11-24','2026-11-25','2026-11-26','2026-11-27','2026-11-28','2026-11-29'];
const checks={};days.forEach((k,i)=>{checks[k]=['wake.scan'];if(i<2||i===3) checks[k].push('early.go','early.session','early.back');if(i%2===0) checks[k].push('snack.am','snack.pm');});
const focusLog={'2026-11-23':[{s:ms(10,23,8,45),e:ms(10,23,9,45),c:'study',d:1}],'2026-11-24':[{s:ms(10,24,8,50),e:ms(10,24,9,35),c:'study',d:1},{s:ms(10,24,14,0),e:ms(10,24,15,0),c:'work',d:1}]};
const ladder={level:15,prev:15,from:'',wins:0,last:'2026-11-27',hist:{'2026-11-23':{r:'win',how:'scan',m:3},'2026-11-24':{r:'win',how:'scan',m:6},'2026-11-25':{r:'miss',how:'scan',m:14},'2026-11-26':{r:'win',how:'scan',m:2},'2026-11-27':{r:'miss',how:'practice',m:1}}};
(async()=>{
  const b=await chromium.launch();
  console.log('Tuesday 1 December: last week is closed when the app opens');
  let p=await open(b,'2026-12-01T10:20:00-03:00',{settings:{ladder},checks,focusLog});
  let H=await hist(p);
  ok(H&&Object.keys(H).join()==='2026-11-23','one week is kept, by its Monday; the week before had no trace and is left out: '+(H&&Object.keys(H)));
  const r=H['2026-11-23'];
  ok(r.study[0]===105&&r.study[1]>900&&r.train.join('/')==='3/4'&&r.wake.join('/')==='3/5'&&r.snacks.join('/')==='8/21','what it holds: study '+r.study+' min, gym '+r.train+' (four planned: none on the office day), wake '+r.wake+', snacks '+r.snacks);
  // (counted as blocks one could drop: the cards that open each study morning, and the short evening study of Mon, Tue and Thu.
  //  The rounds on the document and the work rounds to name are not in this count; the prazos round is.)
  ok(r.blocks['Wake up'].join('/')==='0/7'&&r.blocks.Gym.join('/')==='1/4'&&r.blocks.Study.join('/')==='3/3'&&!Object.keys(r.blocks).some(k=>/^Round|^Study document/.test(k)),'and how often each block was skipped: wake '+r.blocks['Wake up']+', gym '+r.blocks.Gym+', evening study '+r.blocks.Study+' ('+Object.keys(r.blocks).join(', ')+')');
  ok(r.blocks.Anki&&r.blocks.Anki[1]>=6&&r.blocks["Today's prazos in SIM and eproc"].join('/')==='5/5','the cards and the prazos round are counted: cards '+r.blocks.Anki+', prazos '+r.blocks["Today's prazos in SIM and eproc"]);
  await p.click('#tab-plan');await p.click('#planMark [data-pane="week"]');await p.waitForTimeout(400);
  let t=await table(p);
  ok(t.length===1&&/^23 Nov \| 1h45 \/ \d+h\d* \| 3\/4 \| 3\/5 \| 8\/21$/.test(t[0]),'Last weeks shows it: '+t.join(' || '));
  ok(!(await p.$('#histBox .sc-skip')),'one week flags nothing');
  await p.reload();await p.waitForTimeout(1500);
  ok(Object.keys(await hist(p)).length===1,'opening again does not add it twice');
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('four weeks in: blocks skipped week after week are named');
  const old=(study,reset)=>({study:[300,960],train:[4,5],snacks:[15,21],cups:40,items:[80,200],wake:[4,7],blocks:{Study:study,'House reset':reset,'Wake up':[1,7]}});
  const history={'2026-11-02':old([2,12],[5,5]),'2026-11-09':old([7,12],[4,5]),'2026-11-16':old([8,12],[1,5])};
  p=await open(b,'2026-12-01T10:20:00-03:00',{settings:{ladder},checks,focusLog,history});
  H=await hist(p);
  ok(Object.keys(H).join()==='2026-11-02,2026-11-09,2026-11-16,2026-11-23','last week joins the three already kept');
  await p.click('#tab-plan');await p.click('#planMark [data-pane="week"]');await p.waitForTimeout(400);
  t=await table(p);
  ok(t.length===4&&/^23 Nov/.test(t[0])&&/^2 Nov \| 5h \/ 16h \| 4\/5 \| 4\/7 \| 15\/21$/.test(t[3]),'newest first: '+t.map(x=>x.split(' | ')[0]).join(', '));
  const flag=await p.$eval('#histBox .sc-skip',e=>e.textContent);
  // House reset: 5/5 last week, then 1/5, 4/5, 5/5. Study: 3/3 last week (the evening study, as it is counted now), then 8/12, 7/12, 2/12 from the weeks kept. The worst ratio comes first.
  ok(flag==='Skipped half the time or more in 3 of the last 4 weeks: House reset (15 of 20) · Study (20 of 39). Change them or drop them.','the flag: '+flag);
  await p.screenshot({path:OUT+'/h-week.png',fullPage:true});
  // the backup carries it
  await p.click('#planMark [data-pane="settings"]');await p.click('#backupSave');await p.waitForTimeout(500);
  const bk=JSON.parse((await p.evaluate(()=>window.__bk)).text);
  ok(bk.data['ood.history.v1']&&Object.keys(bk.data['ood.history.v1']).length===4,'the backup file holds the history');
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('Sunday night: the week closes at midnight with the app open, and Sunday\'s card names the flags');
  const wk={};['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06'].forEach(k=>{wk[k]=['wake.scan','snack.am'];});
  const h4=Object.assign({},history,{'2026-11-23':old([9,12],[4,5])});
  p=await open(b,'2026-12-06T17:40:00-03:00',{checks:wk,history:h4});
  const card=await p.$$eval('#nowScore .sc-skip',l=>l.map(x=>x.textContent));
  ok(card.length===2&&/^Skipped half the time or more in 3 of the last 4 weeks: /.test(card[1])&&/Study/.test(card[1]),'during the weekly review the Now card names them: '+card[1]);
  await p.evaluate(()=>window.__setNow('2026-12-06T23:59:57-03:00'));await p.waitForTimeout(1500);
  ok(!(await hist(p))['2026-11-30'],'(23:59 on Sunday: this week is still open)');
  await p.waitForTimeout(5200);
  H=await hist(p);
  ok(H['2026-11-30']&&H['2026-11-30'].snacks[0]===7&&Object.keys(H).length===5,'at midnight it is closed and kept: snacks '+(H['2026-11-30']&&H['2026-11-30'].snacks));
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));

  console.log('a fresh install has no history');
  p=await open(b,'2026-12-01T10:20:00-03:00',{});
  await p.click('#tab-plan');await p.click('#planMark [data-pane="week"]');await p.waitForTimeout(300);
  ok((await hist(p))===null&&/No finished week yet/.test(await p.$eval('#histBox',e=>e.textContent)),'nothing is invented: '+await p.$eval('#histBox',e=>e.textContent));
  ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
})();
