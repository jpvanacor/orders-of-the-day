// One-off events: an event takes its window out of the day's plan. Fixed cases first, then random events over two years of days.
const L=require('./load.js')(process.argv[2]);
let fails=0,checks=0;const seen=new Map();
function ok(c,m){checks++;if(!c){fails++;const k=m.replace(/\d{4}-\d\d-\d\d/g,'DATE').replace(/\d\d:\d\d/g,'HH:MM');if(!seen.has(k)) seen.set(k,m);}}
const T=L.toMin,H=L.hm;
const base=()=>({officeDays:[3],overrides:{},dayMarks:{},alarm:true,ladder:{level:0,prev:0,from:'',wins:0,last:'',hist:{}}});
const tue=new Date(2026,11,1);
function plan(evs,settings,day){
  const st=settings||base();st.events={[L.ymd(day||tue)]:evs.map((e,i)=>({id:'x'+i,start:T(e[0]),end:T(e[1]),title:e[2]}))};
  return L.dayBlocks(L.dayContext(day||tue,st));
}
const show=B=>B.map(b=>b.key+' '+H(b.start)+'-'+H(b.end)).join(', ');
const get=(B,k)=>B.filter(b=>b.key===k)[0];

// ---- fixed cases: Tuesday 1 December 2026, a home day at the 06:45 goal
{
  const B0=plan([]);
  ok(!B0.some(b=>b.cat==='event')&&get(B0,'work2').start===T('13:00'),'no events, the usual plan: '+show(B0));
  // the afternoon's work is six rounds of an hour: 13:00 (work2), 14:00 (work2.2) ... 18:00 (work2.6)
  ok(B0.filter(b=>b.group==='work2').map(b=>b.key+' '+H(b.start)).join()==='work2 13:00,work2.2 14:00,work2.3 15:00,work2.4 16:00,work2.5 17:00,work2.6 18:00','the afternoon is six rounds: '+show(B0.filter(b=>b.group==='work2')));
  // the dentist takes exactly the 15:00 round: the round is gone, the ones around it are as they were
  let B=plan([['15:00','16:00','Dentist']]),S=L.stretches(B);
  let ev=get(B,'evx0'),w=get(S,'work2'),w2=get(S,'work2~');
  ok(ev&&ev.start===T('15:00')&&ev.end===T('16:00')&&ev.cat==='event'&&ev.title==='Dentist'&&ev.items.length===0,'the event is a block of its own: '+show(B));
  ok(!get(B,'work2.3')&&!get(B,'work2.3~')&&get(B,'work2.2').end===T('15:00')&&get(B,'work2.2').breakAt===T('14:50')&&!/Dentist/.test(get(B,'work2.2').detail)&&get(B,'work2.4').start===T('16:00')&&!/Dentist/.test(get(B,'work2.4').detail),'the 15:00 round is gone and its neighbors are untouched: '+show(B.filter(b=>/work2|ev/.test(b.key))));
  ok(w&&w.start===T('13:00')&&w.end===T('15:00')&&w2&&w2.start===T('16:00')&&w2.end===T('19:00')&&w2.cat==='work','as stretches: work until 15:00, and again from 16:00: '+show(S));
  ok(get(B,'work2.4').items.map(i=>i.id).join()==='work2.4.done,snack.pm'&&get(B,'work2.4').items[1].at===T('16:00')&&/^16:00 snack/.test(get(B,'work2.4').items[1].text),'the 16:00 snack lands in the round after the event');
  ok(/^Not part of the routine\. The plan picks up at 16:00\.$/.test(ev.detail),'the event says when the plan picks up');
  // an event inside one round cuts that round in two: both parts keep what the round is, and say why
  B=plan([['15:15','15:35','Call']],Object.assign(base(),{rounds:{'2026-12-01':{'work2.3':'IC 123: despacho'}}}));
  let h=get(B,'work2.3'),t2=get(B,'work2.3~');
  ok(h&&h.start===T('15:00')&&h.end===T('15:15')&&h.title==='IC 123: despacho'&&/Stops at 15:15 for Call\.$/.test(h.detail)&&h.breakAt==null&&!/Break at/.test(h.detail),'the round stops at 15:15, says why, and has no break left: '+(h&&h.detail));
  ok(t2&&t2.start===T('15:35')&&t2.end===T('16:00')&&t2.title==='IC 123: despacho'&&t2.cat==='work'&&t2.group==='work2'&&t2.round===h.round&&t2.ask&&t2.name==='IC 123: despacho'&&t2.place===h.place&&/^Back to it after Call\.$/.test(t2.detail)&&t2.breakAt==null,'and continues at 15:35 as the same round, too short for a break: '+JSON.stringify(t2));
  // a round cut at its start keeps its break when 40 minutes or more are left, and loses it under that
  B=plan([['14:00','14:20','Call']]);
  ok(get(B,'work2.2').start===T('14:20')&&get(B,'work2.2').breakAt===T('14:50')&&/Starts at 14:20, after Call\. Break at 14:50\.$/.test(get(B,'work2.2').detail),'40 minutes left: the break stays, said last: '+get(B,'work2.2').detail);
  B=plan([['14:00','14:25','Call']]);
  ok(get(B,'work2.2').start===T('14:25')&&get(B,'work2.2').breakAt==null&&!/Break at/.test(get(B,'work2.2').detail),'35 minutes left: no break: '+get(B,'work2.2').detail);
  // an event over a break takes it
  B=plan([['13:45','14:00','Call']]);
  ok(get(B,'work2').end===T('13:45')&&get(B,'work2').breakAt==null&&!/Break at/.test(get(B,'work2').detail),'an event over the break of a round takes the break: '+get(B,'work2').detail);
  // a snack inside the event waits for its end
  B=plan([['15:30','16:30','Dentist']]);
  const sn=B.flatMap(b=>b.items.map(i=>[b.key,i])).filter(x=>x[1].id==='snack.pm')[0];
  ok(sn&&sn[0]==='work2.4'&&sn[1].at===T('16:30')&&/^16:30 snack: /.test(sn[1].text),'a snack inside the event moves to its end: '+(sn&&sn[1].text));
  // ...but not more than two hours
  B=plan([['15:30','18:30','Family']]);
  ok(!B.some(b=>b.items.some(i=>i.id==='snack.pm'))&&B.some(b=>b.items.some(i=>i.id==='snack.eve')),'a snack that would wait more than 2 hours is dropped, the others stay');
  // an early appointment: the gym is cut short, the shower goes, study starts late with its checklist
  B=plan([['08:00','09:00','Blood test']]);
  const g=get(B,'early'),st=get(B,'study');
  ok(g&&g.end===T('08:00')&&!g.items.some(i=>typeof i.at==='number')&&g.items.some(i=>/session$/.test(i.id))&&/Stops at 08:00 for Blood test\./.test(g.detail),'the gym stops at 08:00 and loses its "leave" alert: '+(g&&g.items.map(i=>i.id)));
  ok(!get(B,'shower')&&st&&st.start===T('09:00')&&st.items.length>=2&&/Starts at 09:00, after Blood test\./.test(st.detail),'the shower is gone, study starts at 09:00 with its checklist: '+show(B));
  // the wake-up block is never touched
  B=plan([['06:00','07:30','Airport']]);
  ok(get(B,'wake').start===T('06:45')&&get(B,'wake').end===T('07:05')&&get(B,'evx0').start===T('07:05')&&get(B,'evx0').end===T('07:30'),'an event over the wake-up block starts after it: '+show(B.slice(0,4)));
  B=plan([['05:00','06:50','Too early']]);
  ok(!B.some(b=>b.cat==='event')&&show(B)===show(B0),'an event that ends inside the wake-up block leaves the day alone');
  // the night: an event pushes bedtime, never the other way
  B=plan([['21:00','23:59','Party']]);
  ok(B[B.length-1].key==='sleep'&&B[B.length-1].start===T('23:59')&&!get(B,'wind')&&!get(B,'bed')&&get(B,'evx0').end===T('23:59'),'a late event moves lights out to its end: '+show(B.slice(-3)));
  const tl=L.timeline(tue,Object.assign(base(),{events:{'2026-12-01':[{id:'p',start:T('21:00'),end:T('23:59'),title:'Party'}]}}));
  const zz=tl[tl.length-1];
  ok(zz.key==='sleep'&&H(zz.startAt.getHours()*60+zz.startAt.getMinutes())==='23:59'&&zz.endAt.getDate()===2&&H(zz.endAt.getHours()*60+zz.endAt.getMinutes())==='06:45','sleep then runs from 23:59 to Wednesday\'s alarm at 06:45: '+zz.endAt);
  B=plan([['23:00','23:30','After bedtime']]);
  ok(!B.some(b=>b.cat==='event')&&show(B)===show(B0),'an event that starts after bedtime is left out');
  // two events; one overlapping an earlier one is left out
  B=plan([['14:00','14:30','Call'],['16:30','17:00','Bank'],['16:45','17:30','Clash']]);
  S=L.stretches(B);
  ok(B.filter(b=>b.cat==='event').map(b=>b.title).join()==='Call,Bank'&&get(S,'work2').end===T('14:00')&&get(S,'work2~').start===T('14:30')&&get(S,'work2~').end===T('16:30')&&get(S,'work2~~')&&get(S,'work2~~').start===T('17:00'),'two events cut work in three, a third that overlaps is left out: '+show(S.filter(b=>/work2|ev/.test(b.key))));
  ok(get(B,'work2.2').start===T('14:30')&&get(B,'work2.4').end===T('16:30')&&get(B,'work2.5').start===T('17:00'),'the rounds around them start and stop at the events: '+show(B.filter(b=>/work2|ev/.test(b.key))));
  // leftovers under 10 minutes join a neighbor: lunch 12:00-13:00, event 12:05-12:55
  B=plan([['12:05','12:55','Bank']]);
  ok(!get(B,'lunch')&&!get(B,'lunch~')&&get(B,'evx0').start===T('12:05')&&get(B,'work2').start===T('12:55')&&B[B.indexOf(get(B,'evx0'))-1].end===T('12:05'),'5-minute leftovers join the blocks around: '+show(B.slice(B.indexOf(get(B,'evx0'))-1,B.indexOf(get(B,'evx0'))+2)));
  // a whole block replaced: lunch
  B=plan([['12:00','13:00','Lunch with Ana']]);
  ok(!get(B,'lunch')&&get(B,'evx0').start===T('12:00')&&get(B,'work2').start===T('13:00')&&!/after Lunch with Ana/.test(get(B,'work2').detail),'an event exactly over a block replaces it and leaves the neighbors as they were');
  // the month list names it
  const ms=L.monthSpecials(tue,Object.assign(base(),{events:{'2026-12-03':[{id:'d',start:T('15:00'),end:T('16:00'),title:'Dentist'}]}}));
  const d3=ms.filter(g=>g.key==='2026-12-03')[0];
  ok(d3&&d3.items.some(i=>i.tag==='Event'&&i.text==='15:00–16:00 Dentist'),'the month list shows it: '+JSON.stringify(d3&&d3.items));
  // the week score: an event's blocks are not planned study, and nothing breaks
  const sc=L.weekScore(new Date(2026,11,1,12,0),Object.assign(base(),{events:{'2026-12-01':[{id:'s',start:T('08:45'),end:T('10:00'),title:'Course'}]}}),{},{});
  const sc0=L.weekScore(new Date(2026,11,1,12,0),base(),{},{});
  ok(sc0.study.plan-sc.study.plan===75,'an event over the morning study takes 75 minutes out of the planned study: '+sc0.study.plan+' vs '+sc.study.plan);
  // damaged entries are ignored
  const bad=base();bad.events={'2026-12-01':[null,{id:1,start:'x',end:5,title:'a'},{id:2,start:900,end:800,title:'b'},{id:3,start:900,end:960,title:''},{id:4,start:T('15:00'),end:T('16:00'),title:'Good'}]};
  B=L.dayBlocks(L.dayContext(tue,bad));
  ok(B.filter(b=>b.cat==='event').length===1&&get(B,'ev4').title==='Good','damaged events are ignored, the good one stays');
}

// ---- random events over two years: the plan always stays whole
// (mulberry32: 32-bit integer steps with Math.imul, so it does not lose precision and fall into a short loop)
let seed=20261201;const rnd=()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};
const pick=a=>a[Math.floor(rnd()*a.length)];
const marks={'2026-11-25':'sick','2026-12-02':'off','2026-12-09':'sick','2027-01-13':'off'};
let days=0,placed=0,dropped=0,shortLeft=0;
for(const office of [[],[3],[1,3,5]]){
  for(const lv of [0,5,10,25,30,60]){
    for(let i=0;i<730;i++){
      const d=L.addDays(new Date(2026,10,1),i),key=L.ymd(d);
      const st={officeDays:office,overrides:{},dayMarks:marks,alarm:true,urgent:{from:'2027-03-01',until:'2027-03-14'},ladder:{level:lv,prev:lv,from:'',wins:0,last:'',hist:{}}};
      if(i%9===0) st.workEnd={day:key,min:pick([900,1020,1110,1200,1290])};
      const B0=L.dayBlocks(L.dayContext(d,st));
      const n=pick([1,1,1,2,3]),evs=[];
      for(let k=0;k<n;k++){
        const s=Math.floor(rnd()*288)*5+(rnd()<.15?Math.floor(rnd()*5):0),len=pick([5,10,15,20,30,45,60,60,90,120,180,240,480]);
        evs.push({id:'e'+k,start:s,end:Math.min(1439,s+len),title:'Event '+k});
      }
      st.events={[key]:evs};
      const c=L.dayContext(d,st),B=L.dayBlocks(c),tag=`lv${lv} off[${office}] ${key} [${evs.map(e=>H(e.start)+'-'+H(e.end)).join(' ')}]`;
      days++;
      // whole: same first block, no gaps, lengths, sleep last
      // (a sick day has no wake-up block: there an event may take the first block's place, at the same minute)
      ok(B[0].start===B0[0].start&&(B[0].key===B0[0].key||(c.sick&&B[0].cat==='event')),`${tag}: the day no longer starts with ${B0[0].key} at ${H(B0[0].start)}`);
      const wk0=B0.filter(b=>b.key==='wake')[0],wk=B.filter(b=>b.key==='wake')[0];
      if(wk0) ok(wk&&wk.start===wk0.start&&wk.end>=wk0.end,`${tag}: the wake-up block was cut`);
      for(let j=0;j<B.length;j++){
        const b=B[j];
        ok(b.key==='sleep'?b.end===b.start:b.end>b.start,`${tag}: block ${b.key} has no length`);
        if(j>0) ok(B[j-1].end===b.start,`${tag}: gap or overlap before ${b.key}`);
        b.items.forEach(it=>{if(typeof it.at==='number') ok(it.at>=b.start&&it.at<b.end,`${tag}: ${it.id} at ${H(it.at)} is outside ${b.key}`);});
        // a break is inside its round, 10 minutes before a full hour of it ends, and the round says so; no round says it without one
        if(b.breakAt!=null) ok(b.breakAt>b.start&&b.breakAt<b.end&&b.end-b.start>=40&&b.detail.endsWith(' Break at '+H(b.breakAt)+'.'),`${tag}: the break of ${b.key} at ${H(b.breakAt)} is wrong (${H(b.start)}-${H(b.end)}: ${b.detail})`);
        else ok(!/Break at/.test(b.detail),`${tag}: ${b.key} speaks of a break it does not have`);
      }
      const sl=B[B.length-1],sl0=B0[B0.length-1];
      ok(sl.key==='sleep'&&sl.start>=sl0.start-9&&sl.start<=1439,`${tag}: sleep starts ${H(sl.start)}, was ${H(sl0.start)}`);
      ok(new Set(B.map(b=>b.key)).size===B.length,`${tag}: duplicate block keys`);
      const ids=B.flatMap(b=>b.items.map(x=>x.id));
      ok(new Set(ids).size===ids.length,`${tag}: duplicate item ids`);
      // each event that fits is there exactly as asked (clamped to the wake-up block and 23:59), the others are not
      const floor=wk0?wk0.end:B0[0].start;let last=-1;
      c.events.forEach(e=>{
        const s=Math.max(e.start,floor),en=Math.min(e.end,1439),b=B.filter(x=>x.key==='ev'+e.id)[0];
        const bedNow=(()=>{let t=sl0.start;B.filter(x=>x.cat==='event'&&x.key!=='ev'+e.id&&x.start<s).forEach(x=>{if(x.end>t) t=x.end;});return t;})();
        const fits=en-s>=5&&s<bedNow;
        if(fits){placed++;ok(b&&b.start===s&&b.end===en&&b.cat==='event',`${tag}: event ${e.id} should be ${H(s)}-${H(en)}, is ${b?H(b.start)+'-'+H(b.end):'missing'}`);}
        else {dropped++;ok(!b,`${tag}: event ${e.id} should have been left out`);}
        last=e.end;
      });
      ok(B.filter(b=>b.cat==='event').length<=c.events.length,`${tag}: more event blocks than events`);
      // blocks that no event touches are as they were (a neighbor may have grown by under 10 minutes)
      B.filter(b=>b.cat!=='event'&&b.key!=='sleep'&&!/~/.test(b.key)).forEach(b=>{
        const o=B0.filter(x=>x.key===b.key)[0];
        ok(!!o,`${tag}: block ${b.key} was not in the plan`);
        if(!o) return;
        const touched=B.some(x=>x.cat==='event'&&x.start<o.end&&x.end>o.start);
        if(!touched) ok(Math.abs(b.start-o.start)<10&&Math.abs(b.end-o.end)<10&&b.start<=o.start&&b.end>=o.end,`${tag}: untouched block ${b.key} moved from ${H(o.start)}-${H(o.end)} to ${H(b.start)}-${H(b.end)}`);
        else ok(b.start>=o.start-9&&b.end<=o.end+9,`${tag}: cut block ${b.key} grew`);
      });
      // a cut block shorter than 10 minutes only survives when it had no neighbor to join
      B.forEach((b,j)=>{
        if(b.cat==='event'||b.key==='sleep') return;
        const o=B0.filter(x=>x.key===b.key.replace(/~+$/,''))[0];
        if(b.end-b.start<10&&o&&o.end-o.start>=10){
          shortLeft++;
          const prevEv=j>0&&B[j-1].cat==='event',nextEv=j+1<B.length&&B[j+1].cat==='event';
          // before an event, with another event (or nothing) before it; or squeezed between two events
          ok(nextEv&&(j===0||prevEv),`${tag}: a ${b.end-b.start}-minute leftover of ${b.key} was kept at ${H(b.start)}`);
        }
      });
      // the timeline and "now" still work across the day and into the night
      const tl=L.timeline(d,st);
      ok(tl.length===B.length&&tl.every((b,j)=>j===0||tl[j-1].endAt.getTime()===b.startAt.getTime())&&tl[tl.length-1].endAt>tl[tl.length-1].startAt,`${tag}: the timeline has a gap`);
      for(const hh of [3,9,12,15,18,21,23]){
        const r=L.findNow(new Date(d.getFullYear(),d.getMonth(),d.getDate(),hh,Math.floor(rnd()*60)),st);
        ok(r&&r.block&&r.next,`${tag}: no current block at ${hh}h`);
      }
    }
  }
}
// the score runs over weeks full of events
{
  const st=base();st.events={};
  for(let i=0;i<7;i++) st.events[L.ymd(L.addDays(new Date(2026,10,30),i))]=[{id:'a'+i,start:T('09:00'),end:T('11:00'),title:'A'},{id:'b'+i,start:T('15:00'),end:T('20:00'),title:'B'}];
  const w=L.weekScore(new Date(2026,11,6,22,0),st,{},{});
  ok(w.study.plan>0&&w.snacks.plan>0&&w.train.plan===4,'the week score runs over a week full of events (four workouts: Wednesday is at the office): '+JSON.stringify([w.study,w.snacks,w.train]));
}
console.log(`${days} days with events (${placed} placed, ${dropped} left out, ${shortLeft} short leftovers kept), ${checks} checks, ${fails} fails`);
for(const m of seen.values()) console.log('  FAIL',m);
process.exitCode=fails?1:0;
