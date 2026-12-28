// The look's few rules, on every screen: capitals only in the condensed face, no text strung together with middle dots,
// a dot only where it says something, bars that move without a new layout, text that can be read and is never cut.
const {chromium}=require('playwright'),mock=require('./mock.js');
let fails=0;function ok(c,m){console.log((c?'  ok   ':'  FAIL ')+m);if(!c) fails++;}
const L0={level:15,prev:15,from:'',wins:1,last:'2026-12-10',hist:{'2026-12-08':{r:'miss',how:'practice',m:1},'2026-12-09':{r:'win',how:'scan',m:5},'2026-12-10':{r:'win',how:'scan',m:2}}};
const at=s=>new Date(s).getTime();
const TIMER={day:'2026-12-10',startedAt:at('2026-12-10T10:04:00-03:00'),target:430,pausedTotal:3600000};
const week=reset=>({study:[300,960],train:[4,5],snacks:[15,21],cups:40,items:[80,200],wake:[4,7],blocks:{Study:[8,12],'House reset':reset}});
const DATA={history:{'2026-11-16':week([4,5]),'2026-11-23':week([4,5]),'2026-11-30':week([4,5])},checks:{'2026-12-10':['wake.scan']},
  focusLog:{'2026-12-10':[{s:at('2026-12-10T08:47:00-03:00'),e:at('2026-12-10T09:42:00-03:00'),c:'study',d:1}]},
  settings:{officeDays:[3],water:true,ladder:L0,events:{'2026-12-10':[{id:'a',start:960,end:1020,title:'Dentist'}]}}};
async function open(b,o){
  o=o||{};
  const ctx=await b.newContext({viewport:{width:o.w||412,height:915},timezoneId:'America/Sao_Paulo',locale:'en-US',colorScheme:o.dark?'dark':'light',reducedMotion:o.motion?'no-preference':'reduce'});
  await mock(ctx,o.at||'2026-12-10T14:05:00-03:00',Object.assign({},DATA,o.data||{},{settings:Object.assign({},DATA.settings,(o.data||{}).settings||{})}));
  if(o.timer!==false) await ctx.addInitScript(t=>{if(!localStorage.getItem('ood.timer.v1')) localStorage.setItem('ood.timer.v1',JSON.stringify(t));},TIMER);
  if(o.font) await ctx.addInitScript(f=>{document.addEventListener('DOMContentLoaded',()=>{document.documentElement.style.fontSize=f;});},o.font);
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(String(e)));
  await p.goto(process.env.APP_URL||'http://127.0.0.1:8765/index.html');await p.waitForTimeout(1500);
  return p;
}
const go=async(p,to)=>{const [t,pane]=to.split('/');await p.click('#tab-'+t);if(pane) await p.click('#planMark [data-pane="'+pane+'"]');await p.waitForTimeout(350);};
const VIEWS=['now','day','plan/week','plan/settings','plan/ref'];
// what is wrong with the text on the screen now
const text=(p,root)=>p.evaluate(root=>{
  const out={caps:[],dots:[],faint:[]},w=document.createTreeWalker(document.querySelector(root||'body'),NodeFilter.SHOW_TEXT);
  const rgb=c=>{const m=c.match(/[\d.]+/g).map(Number);return m.length<4?[...m,1]:m;};
  const lum=c=>{const f=c.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*f[0]+.7152*f[1]+.0722*f[2];};
  const over=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3])).concat(1);
  while(w.nextNode()){
    const t=w.currentNode.textContent.trim(),e=w.currentNode.parentElement;
    if(!t||/^(SCRIPT|STYLE|OPTION)$/.test(e.tagName)||!e.checkVisibility({visibilityProperty:true})||e.closest('svg')) continue;
    const s=getComputedStyle(e);
    if(s.textTransform==='uppercase'&&!/^"?Barlow Condensed/.test(s.fontFamily)) out.caps.push(t);
    if(/·/.test(t)) out.dots.push(t);
    let a=1,bg=null;const layers=[];
    for(let n=e;n;n=n.parentElement){const q=getComputedStyle(n);a*=+q.opacity;const b=rgb(q.backgroundColor);if(q.backgroundImage!=='none'&&!/^s$/.test(n.className)) {bg='picture';break;}if(b[3]>0){layers.push(b);if(b[3]===1) break;}}
    if(bg==='picture'||e.closest('button:disabled')) continue;
    let base=[255,255,255,1];layers.reverse().forEach(l=>{base=over(l,base);});
    const c=rgb(s.color);c[3]*=a;const f=over(c,base),l1=lum(f),l2=lum(base),r=(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05),big=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.6&&+s.fontWeight>=700);
    if(r<(big?3:4.5)) out.faint.push(t.slice(0,30)+' '+r.toFixed(2));
  }
  return out;
},root);
// what sticks out of the screen, or is cut by its box
const cut=p=>p.evaluate(()=>{const W=document.documentElement.clientWidth,o=[];
  if(document.documentElement.scrollWidth>W) o.push('the page scrolls sideways by '+(document.documentElement.scrollWidth-W));
  document.querySelectorAll('.trackers,.daytype,.now,.sign,.tabs,.earlier,.ladder,.chips').forEach(e=>{if(e.checkVisibility()&&e.scrollWidth>e.clientWidth+1) o.push((e.id||e.className)+' is cut by '+(e.scrollWidth-e.clientWidth));});return o;});
(async()=>{
  const b=await chromium.launch();
  let p,r;
  for(const dark of [false,true]){
    console.log('the text of every screen, '+(dark?'dark':'light'));
    p=await open(b,{dark});
    for(const v of VIEWS){
      await go(p,v);r=await text(p);
      ok(!r.caps.length&&!r.dots.length&&!r.faint.length,v+': capitals only in the condensed face, no middle dots, all of it at 4.5:1 or more'+(r.caps.length+r.dots.length+r.faint.length?' '+JSON.stringify(r):''));
    }
    await go(p,'now');
    for(const [name,open,root,close] of [['desk mode','#deskBtn','#deskPage','#deskPage'],['the focus page','#focusVal','#focusPage','#fpClose']]){
      await p.click(open);await p.waitForTimeout(300);r=await text(p,root);
      ok(!r.caps.length&&!r.dots.length&&!r.faint.length,name+': the same'+(r.caps.length+r.dots.length+r.faint.length?' '+JSON.stringify(r):''));
      ok(await p.evaluate(()=>getComputedStyle(document.querySelector('.wrap')).visibility)==='hidden',name+': what is behind it rests');
      await p.click(close);await p.waitForTimeout(400);
      ok(await p.evaluate(()=>getComputedStyle(document.querySelector('.wrap')).visibility)==='visible',name+': and is back when it closes');
    }
    ok(!p.errs.length,'no page errors'+p.errs.join());
    await p.context().close();
  }

  console.log('what the phone is told, too');
  p=await open(b);await p.waitForTimeout(1500);
  r=await p.evaluate(()=>({notes:window.__sched.map(n=>n.title+' / '+n.body),live:window.__live.map(x=>x.data).join('\n'),widget:window.__widget}));
  ok(r.notes.length>20&&r.live.length>1000&&r.widget.length>1000&&!/·/.test(r.notes.join()+r.live+r.widget),'no middle dots in the reminders, the live notification or the widget');
  const rider=r.live.split('\n').filter(l=>/Drink a cup of water/.test(l)).map(l=>l.split('|')[6]);
  ok(rider.length>3&&rider.every(l=>/^\d\d:\d\d–\d\d:\d\d(, [^.]+)?\. (.*\. )?Drink a cup of water\.$/.test(l)&&!/\.\./.test(l)),'the cup of water that rides along is its own sentence: '+rider[0]);
  const q=await open(b,{data:{settings:{ladder:Object.assign({},L0,{level:0,prev:0})}}});await q.waitForTimeout(1500);
  r=await q.evaluate(()=>window.__live[window.__live.length-1].data.split('\n').map(l=>l.split('|')[6]).filter(l=>/^11:00.*water/.test(l)));
  ok(r[0]==='11:00–11:50, Living room table. Drink a cup of water.','also after a line that has only a time and a place: '+r[0]);
  await q.context().close();

  console.log('dots, bars and the point on the timeline');
  const seen=(sel)=>p.$eval(sel,e=>e.checkVisibility());
  ok(await seen('#workTimer .trk-k i')&&!await seen('#waterRow .trk-k i')&&!await seen('#focusRow .trk-k i'),'a dot beside a timer means it runs: work has one, focus and water have none');
  const bar=(id)=>p.evaluate(id=>{const s=document.getElementById(id),t=s.parentElement,a=s.getBoundingClientRect(),b=t.getBoundingClientRect();return {part:(a.right-b.left)/b.width,wide:Math.abs(a.width-b.width)<1,clip:getComputedStyle(t).overflowX};},id);
  let x=await bar('nowBar'),y=await bar('wtBar');
  ok(Math.abs(x.part-5/60)<.01&&x.wide&&x.clip==='hidden','the current order is 5 minutes in, and its bar shows it: '+(x.part*100).toFixed(1)+'%');
  ok(Math.abs(y.part-181/430)<.01&&y.wide&&y.clip==='hidden','the work timer\'s bar shows 3h01 of 7h10: '+(y.part*100).toFixed(1)+'%');
  await go(p,'day');
  x=await p.evaluate(()=>{const s=document.querySelector('.stop.is-now .seg').getBoundingClientRect(),h=document.querySelector('.stop.is-now .here').getBoundingClientRect();return {part:(h.top-s.top)/s.height,same:Math.abs(h.height-s.height)<1};});
  ok(Math.abs(x.part-5/60)<.01&&x.same,'the point on the timeline is as far down its stretch: '+(x.part*100).toFixed(1)+'%');
  x=await p.$$eval('#dayChips .chip',l=>l.map(c=>c.querySelector('.cn').textContent+(getComputedStyle(c,'::after').content==='none'?'':'*')).join(' '));
  ok(x==='7 8 9 10* 11 12 13','in the week, a dot on the one day with an event: '+x);
  await go(p,'plan/settings');
  x=await p.$$eval('#ladderSteps i',l=>{const box=l[0].parentElement.getBoundingClientRect();return l.map(i=>{const q=i.getBoundingClientRect();return (i.className||'-')+(Math.abs(q.top-box.top)<1&&q.left>=box.left-1&&q.right<=box.right+1&&q.width>10?'':' OUT');});});
  ok(x.length===13&&x.join()==='on,on,on,on,on,on,on,on,on,here,-,-,-','the wake ladder shows all 13 steps in their row, the one you are on included: '+x.join());
  await p.context().close();

  console.log('with movement on: nothing is laid out again while a bar moves');
  p=await open(b,{motion:true});await p.waitForTimeout(1500);
  const cdp=await p.context().newCDPSession(p);await cdp.send('Performance.enable');
  const m=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(q=>[q.name,q.value]));
  for(const v of ['now','day']){
    await go(p,v);await p.waitForTimeout(1500);
    const a=await m();await p.waitForTimeout(4000);const z=await m();
    ok((z.LayoutCount-a.LayoutCount)/4<=3,v+': '+((z.LayoutCount-a.LayoutCount)/4).toFixed(1)+' layouts a second');
  }
  ok(await p.evaluate(()=>document.getAnimations().length)>0,'(there is movement)');
  await go(p,'now');await p.waitForTimeout(1500);
  r=0;for(let i=0;i<12;i++){r+=await p.evaluate(()=>document.getAnimations().filter(a=>a.transitionProperty).length);await p.waitForTimeout(170);}
  ok(r===0,'between two seconds the bars stand still: nothing glides all day long'+(r?' ('+r+' of 12 looks found one gliding)':''));
  await p.context().close();
  p=await open(b,{motion:false});
  for(const v of ['now','day']){await go(p,v);ok(await p.evaluate(()=>document.getAnimations().length)===0,v+': none at all when the phone asks for less movement');}
  await p.context().close();

  console.log('a tap just past the edge of a small button still counts');
  p=await open(b);
  const near=(sel,dy)=>p.evaluate(([sel,dy])=>{const e=[...document.querySelectorAll(sel)].filter(q=>q.checkVisibility())[0];e.scrollIntoView({block:'center'});const q=e.getBoundingClientRect(),h=document.elementFromPoint(q.left+q.width/2,dy<0?q.top+dy:q.bottom+dy);return {hit:!!h&&(h===e||e.contains(h)),h:q.height};},[sel,dy]);
  for(const [v,sel] of [['now','#waterAdd'],['now','#deskBtn'],['day','#evAdd'],['day','.rail summary'],['plan/settings','#placeSave']]){
    await go(p,v);const u=await near(sel,-5),d=await near(sel,5);
    ok(u.hit&&d.hit,sel+' ('+Math.round(u.h)+' px tall) takes a tap 5 px above and below it');
  }
  await p.context().close();

  console.log('small phones and very large text');
  for(const [w,font] of [[320,'100%'],[360,'130%'],[412,'200%']]){
    p=await open(b,{w,font});
    const bad=[];
    for(const v of VIEWS){await go(p,v);(await cut(p)).forEach(c=>bad.push(v+': '+c));}
    ok(!bad.length,w+' px wide with text at '+font+': nothing is cut and nothing scrolls sideways'+(bad.length?' '+bad.join('; '):''));
    await p.context().close();
  }
  console.log(fails?fails+' FAILED':'all passed');
  await b.close();
  process.exit(fails?1:0);
})();
