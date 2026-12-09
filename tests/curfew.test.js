// Curfew follows these hours: the lines the app hands over (curfewLines). A reference week, each kind of day, then a sweep
// over two years of days with random marks, events, ladder levels, tuning and a work timer.
const L=require('./load.js')(process.argv[2]);
let fails=0,checks=0;const seen=new Map();
function ok(c,m){checks++;if(!c){fails++;const k=m.replace(/\d{4}-\d\d-\d\d/g,'DATE').replace(/\d\d:\d\d/g,'HH:MM');if(!seen.has(k)) seen.set(k,m);}}
const T=L.toMin,H=L.hm,MIN=60000,HOUR=3600000,DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const base=()=>({officeDays:[3],overrides:{},dayMarks:{},alarm:true,ladder:{level:0,prev:0,from:'',wins:0,last:'',hist:{}}});
const tue=new Date(2026,11,1),at=(d,h,m)=>new Date(2026,11,1+d,h,m||0).getTime();
// What Curfew makes of the lines (OrdersLink): per kind, in order, joined where they overlap or touch.
// S, W and N are firm; s is a study block that is the user's pick (the office morning), which Curfew never holds.
function read(text){
  const by={S:[],W:[],N:[],s:[]};
  text.split('\n').forEach(l=>{const p=l.split('|');if(by[p[0]]) by[p[0]].push([+p[1],+p[2]]);});
  for(const k in by){
    const out=[];
    by[k].sort((a,b)=>a[0]-b[0]).forEach(s=>{if(out.length&&s[0]<=out[out.length-1][1]) out[out.length-1][1]=Math.max(out[out.length-1][1],s[1]); else out.push(s.slice());});
    by[k]=out;
  }
  return by;
}
const fmt=t=>{const d=new Date(t);return DOW[d.getDay()]+' '+H(d.getHours()*60+d.getMinutes());};
const show=sp=>sp.map(s=>fmt(s[0])+'-'+fmt(s[1]).slice(4)).join(' | ');
const on=(sp,d)=>sp.filter(s=>L.ymd(new Date(s[0]))===L.ymd(new Date(2026,11,1+d)));
const lines=(st,now)=>L.curfewLines(now||new Date(2026,11,1,9,0),st||base(),7);

// ---- the reference week: with nothing set, the firm hours are exactly Curfew's fixed weekly times (its ready-made
// schedules), and the office morning is the one soft block
{
  const R=read(lines());
  ok(show(R.S)==='Mon 08:45-10:00 | Mon 20:20-20:50 | Tue 08:45-10:00 | Tue 20:20-20:50 | Thu 08:45-10:00 | Thu 20:20-20:50 | Fri 08:45-10:00 | Sat 08:10-10:55 | Sat 16:00-17:30 | Sun 08:10-10:55 | Mon 08:45-10:00 | Mon 20:20-20:50','study, Monday to Monday: '+show(R.S));
  ok(show(R.s)==='Wed 07:25-08:30','the office morning is study by default, and soft (it can still turn into the gym): '+show(R.s));
  ok(show(R.W)==='Mon 10:00-11:50 | Mon 13:00-19:00 | Tue 10:00-11:50 | Tue 13:00-19:00 | Wed 10:00-11:50 | Wed 13:00-19:00 | Thu 10:00-11:50 | Thu 13:00-19:00 | Fri 10:00-11:50 | Fri 13:00-19:00 | Mon 10:00-11:50 | Mon 13:00-19:00','work: '+show(R.W));
  ok(show(R.N)==='Mon 22:15-06:45 | Tue 22:15-06:45 | Wed 22:15-06:45 | Thu 22:15-06:45 | Fri 23:15-07:30 | Sat 23:15-07:30 | Sun 22:15-06:45 | Mon 22:15-06:45','the night, from the wind-down to the alarm: '+show(R.N));
  const raw=lines().split('\n');
  ok(raw.every(l=>/^[SWNs]\|\d{13}\|\d{13}$/.test(l)),'every line is a kind, a start and an end in milliseconds');
  ok(raw.filter(l=>l[0]==='N').length===24,'the night is three lines a day (wind-down, reading, sleep) that Curfew joins: '+raw.filter(l=>l[0]==='N').length);
  ok(Math.min(...raw.map(l=>+l.split('|')[1]))>=at(-1,0)&&Math.max(...raw.map(l=>+l.split('|')[2]))<=at(7,12),'yesterday and the next seven days, nothing else');
  // the prep for tomorrow's study is study in the plan, but not a phone-in-the-drawer block
  const prep=L.timeline(tue,base()).filter(b=>b.key==='prep')[0];
  ok(prep&&prep.cat==='study'&&!R.S.some(s=>s[0]<prep.endAt.getTime()&&s[1]>prep.startAt.getTime()),'the evening prep is left out: '+(prep&&H(prep.start)+'-'+H(prep.end)));
  ok(lines(base(),new Date(2026,11,1,9,0))===lines(base(),new Date(2026,11,1,23,59)),'the same lines all day while nothing changes');
  ok(lines(base(),new Date(2026,11,1,23,59))!==lines(base(),new Date(2026,11,2,0,0)),'and new ones the next day');
}

// ---- each kind of day, Tuesday 1 December 2026
{
  let st=base();st.dayMarks['2026-12-01']='sick';
  let R=read(lines(st));
  ok(on(R.S,0).length===0&&on(R.W,0).length===0,'a sick day: no study, no work');
  ok(show(on(R.N,0))==='Tue 21:30-06:45'&&show(on(R.N,-1))==='Mon 23:15-08:30','its night starts at 21:30, and the night before is the late one, to the 08:30 wake-up: '+show(on(R.N,-1))+' / '+show(on(R.N,0)));
  st.dayMarks['2026-12-02']='sick';
  R=read(lines(st));
  ok(show(on(R.N,0))==='Tue 21:30-08:30','two sick days in a row: the longest night there is, 11 hours: '+show(on(R.N,0)));

  st=base();st.dayMarks['2026-12-01']='off';
  R=read(lines(st));
  ok(show(on(R.S,0))==='Tue 08:10-10:55 | Tue 16:00-17:30'&&on(R.W,0).length===0,'a day off: the long morning study and the afternoon one, no work: '+show(on(R.S,0)));
  ok(show(on(R.N,-1))==='Mon 23:15-07:30','the night before a day off is the late one: '+show(on(R.N,-1)));

  st=base();st.urgent={from:'2026-12-01',until:'2026-12-01'};
  R=read(lines(st));
  ok(on(R.S,0).length===0&&show(on(R.W,0))==='Tue 07:25-09:15 | Tue 09:45-11:50 | Tue 12:45-19:00 | Tue 20:20-21:20','an urgent day: work from 07:25, a last block at night, no study: '+show(on(R.W,0)));

  st=base();st.overrides['2026-12-01']='office';
  R=read(lines(st));
  ok(show(on(R.s,0))==='Tue 07:25-08:30'&&on(R.S,0).length===0&&show(on(R.W,0))==='Tue 10:00-11:50 | Tue 13:00-19:00','an office day: the morning study is soft, nothing else is study, the commutes are free: '+show(on(R.s,0)));
  st.gymPick={'2026-12-01':true};
  R=read(lines(st));
  ok(on(R.s,0).length===0&&on(R.S,0).length===0&&show(on(R.W,0))==='Tue 10:00-11:50 | Tue 13:00-19:00','the gym picked for it: no study block at all that morning, the phone is free for the workout');
  st.gymPick={};st.ladder={level:20,prev:20,from:'',wins:0,last:'',hist:{}};
  R=read(lines(st));
  ok(on(R.s,0).length===0&&show(on(R.S,0))==='Tue 07:45-08:30','a late alarm leaves no room for the gym: the office study is firm like any other: '+show(on(R.S,0)));
  st=base();st.overrides['2026-12-01']='office';st.events={'2026-12-01':[{id:'a',start:T('07:50'),end:T('08:05'),title:'Call'}]};
  R=read(lines(st));
  ok(show(on(R.s,0))==='Tue 07:25-07:50 | Tue 08:05-08:30'&&on(R.S,0).length===0,'an event in the middle of the office study: both halves stay soft: '+show(on(R.s,0)));

  // the ladder moves the alarm, the morning and the night before
  st=base();st.ladder={level:15,prev:15,from:'',wins:0,last:'',hist:{}};
  R=read(lines(st));
  ok(show(on(R.N,-1))==='Mon 22:30-07:00'&&show(on(R.S,0))==='Tue 09:00-10:00 | Tue 20:20-20:50','ladder +15: the night runs 22:30 to 07:00 and study starts at 09:00: '+show(on(R.N,-1))+' / '+show(on(R.S,0)));

  // tuning: an earlier goal
  st=base();st.tune={wake:T('06:15')};
  R=read(lines(st));
  ok(show(on(R.N,-1))==='Mon 21:45-06:15'&&show(on(R.S,0))==='Tue 08:15-10:00 | Tue 20:20-20:45'&&show(on(R.N,0))==='Tue 21:45-06:15','goal 06:15: the night runs 21:45 to 06:15, morning study gets the half hour, the shorter evening takes 5 minutes from the evening one: '+show(on(R.N,-1))+' / '+show(on(R.S,0)));

  // the work timer moves the end of work, today only
  st=base();st.workEnd={day:'2026-12-01',min:T('19:40')};
  R=read(lines(st));
  ok(show(on(R.W,0))==='Tue 10:00-11:50 | Tue 13:00-19:40'&&show(on(R.W,1))==='Wed 10:00-11:50 | Wed 13:00-19:00','the work timer says 19:40: '+show(on(R.W,0)));
  st.workEnd={day:'2026-12-01',min:T('16:00')};
  R=read(lines(st));
  ok(show(on(R.W,0))==='Tue 10:00-11:50 | Tue 13:00-16:00','work done at 16:00: '+show(on(R.W,0)));

  // one-off events
  st=base();st.events={'2026-12-01':[{id:'a',start:T('09:15'),end:T('09:40'),title:'Call'}]};
  R=read(lines(st));
  ok(show(on(R.S,0))==='Tue 08:45-09:15 | Tue 09:40-10:00 | Tue 20:20-20:50','an event in the middle of study: free during it, study around it: '+show(on(R.S,0)));
  st.events={'2026-12-01':[{id:'a',start:T('15:00'),end:T('16:00'),title:'Dentist'},{id:'b',start:T('17:00'),end:T('17:30'),title:'Bank'}]};
  R=read(lines(st));
  ok(show(on(R.W,0))==='Tue 10:00-11:50 | Tue 13:00-15:00 | Tue 16:00-17:00 | Tue 17:30-19:00','two events cut work in three: '+show(on(R.W,0)));
  st.events={'2026-12-01':[{id:'p',start:T('21:00'),end:T('23:59'),title:'Party'}]};
  R=read(lines(st));
  ok(show(on(R.N,0))==='Tue 23:59-06:45','a late event: the night starts when it ends: '+show(on(R.N,0)));
  st.events={'2026-12-01':[{id:'p',start:T('22:20'),end:T('22:40'),title:'Call home'}]};
  R=read(lines(st));
  ok(/^Tue 22:15-22:20 \| Tue 22:40-06:45$/.test(show(on(R.N,0)))||/^Tue 22:40-06:45$/.test(show(on(R.N,0))),'an event inside the wind-down: free during it: '+show(on(R.N,0)));
}

// ---- the sweep: two years of days, every ladder level, with random marks, events, tuning and a work timer
// (mulberry32: 32-bit integer steps with Math.imul, so it does not lose precision and fall into a short loop)
let seed=20261201;function rand(){seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;}
function rnd(n){return Math.floor(rand()*n);}
const start=new Date(2026,0,1);
let days=0,longestN=0,longestS=0,longestW=0,mostS=0,mostW=0;
for(let i=0;i<730;i++){
  const day=L.addDays(start,i),key=L.ymd(day);
  for(let v=0;v<6;v++){
    const st=base();
    st.officeDays=[[3],[2,4],[],[1,2,3,4,5]][rnd(4)];
    st.ladder={level:rnd(13)*5,prev:rnd(13)*5,from:rnd(2)?key:'',wins:0,last:'',hist:{}};
    if(rnd(3)===0) st.tune={wake:360+rnd(16)*5,trip:rnd(5)*5,train:30+rnd(10)*5,prep:15+rnd(10)*5};
    for(let d=-1;d<=7;d++){
      const k=L.ymd(L.addDays(day,d)),r=rnd(12);
      if(r===0) st.dayMarks[k]='sick'; else if(r===1) st.dayMarks[k]='off';
      if(rnd(4)===0){
        const evs=[],n=1+rnd(3);
        for(let e=0;e<n;e++){const s=T('05:00')+rnd(220)*5;evs.push({id:'e'+d+'_'+e,start:s,end:Math.min(1439,s+10+rnd(40)*5),title:'Event '+e});}
        (st.events=st.events||{})[k]=evs;
      }
    }
    if(rnd(5)===0) st.urgent={from:L.ymd(L.addDays(day,-rnd(3))),until:L.ymd(L.addDays(day,rnd(4)))};
    if(rnd(3)===0) st.workEnd={day:key,min:T('12:00')+rnd(130)*5};
    if(rnd(2)===0){st.gymPick={};for(let d=-1;d<=7;d++) if(rnd(2)===0) st.gymPick[L.ymd(L.addDays(day,d))]=true;}
    const now=new Date(day.getFullYear(),day.getMonth(),day.getDate(),rnd(24),rnd(60));
    const text=L.curfewLines(now,st,7),raw=text.split('\n'),tag=key+' v'+v;
    days++;
    ok(raw.length>0&&raw.every(l=>/^[SWNs]\|\d{13}\|\d{13}$/.test(l)),tag+': a line is not kind|start|end');
    // exactly the plan's blocks: every study block but the prep, every work block, and the night
    // (a stretch of work or study is one line, whatever number of rounds it is shown in)
    const want=[],kindOf=b=>{const kb=b.key.replace(/[.~].*$/,'');return (kb==='wind'||kb==='bed'||kb==='sleep')?'N':b.cat==='work'?'W':(b.cat==='study'&&kb!=='prep')?(b.pick?'s':'S'):'';};
    const mins={S:0,s:0,W:0,N:0};
    for(let d=-1;d<7;d++){
      const tl=L.timeline(L.addDays(day,d),st);
      L.stretches(tl).forEach(b=>{const kind=kindOf(b);if(kind&&b.endAt>b.startAt) want.push(kind+'|'+b.startAt.getTime()+'|'+b.endAt.getTime());});
      // counted round by round, without putting anything together: the lines must cover the same time
      tl.forEach(b=>{const kind=kindOf(b);if(kind) mins[kind]+=b.endAt-b.startAt;});
    }
    ok(text===want.join('\n'),tag+': the lines are not the plan\'s study, work and night blocks');
    for(const kind of 'SsWN') ok(raw.filter(l=>l[0]===kind).reduce((a,l)=>a+(+l.split('|')[2])-(+l.split('|')[1]),0)===mins[kind],tag+': the '+kind+' lines do not cover the time of the '+kind+' rounds');
    // no line of work or study is a single round of a longer stretch: two lines of one kind never touch
    raw.forEach((l,j)=>{if(j&&'SsW'.includes(l[0])&&raw[j-1][0]===l[0]) ok(raw[j-1].split('|')[2]!==l.split('|')[1],tag+': two '+l[0]+' lines touch: a stretch was sent in pieces');});
    const R=read(text),all=[];
    for(const k in R) R[k].forEach(s=>all.push([s[0],s[1],k]));
    all.sort((a,b)=>a[0]-b[0]);
    for(let j=0;j<all.length;j++){
      const s=all[j],len=s[1]-s[0];
      ok(len>0,tag+': an empty stretch');
      ok(j===0||all[j-1][1]<=s[0],tag+': two stretches overlap: '+fmt(all[j>0?j-1:0][0])+' and '+fmt(s[0]));
      // Curfew cuts anything past 14 hours: nothing real may come near that
      ok(len<=12*HOUR,tag+': a stretch of '+(len/HOUR).toFixed(1)+' h, '+s[2]+' '+fmt(s[0]));
      if(s[2]==='N') longestN=Math.max(longestN,len); else if(s[2]==='W') longestW=Math.max(longestW,len); else longestS=Math.max(longestS,len);
    }
    for(let d=-1;d<7;d++){
      const dd=L.addDays(day,d),tl=L.timeline(dd,st),next=L.timeline(L.addDays(dd,1),st)[0];
      const sameDay=s=>L.ymd(new Date(s[0]))===L.ymd(dd);
      const nights=R.N.filter(sameDay),sleep=tl[tl.length-1],wake=tl.filter(b=>b.key==='wake')[0]||tl[0];
      // the night always ends at the next day's first block, the alarm, and covers sleep from lights out
      ok(nights.length>=1&&nights[nights.length-1][1]===next.startAt.getTime(),tag+': the night of '+L.ymd(dd)+' does not end at the next alarm');
      ok(nights.length>=1&&nights[nights.length-1][0]<=sleep.startAt.getTime(),tag+': lights out on '+L.ymd(dd)+' is not inside the night');
      // the first block of the day (the alarm and the scan) is free of all three
      ok(!all.some(s=>s[0]<tl[0].endAt.getTime()&&s[1]>tl[0].startAt.getTime()),tag+': a stretch covers the first block of '+L.ymd(dd));
      const sum=k=>R[k].filter(sameDay).reduce((a,s)=>a+s[1]-s[0],0),study=sum('S')+sum('s');
      mostS=Math.max(mostS,study);mostW=Math.max(mostW,sum('W'));
      ok(study<=6.5*HOUR,tag+': '+(study/HOUR).toFixed(1)+' h of study on '+L.ymd(dd));
      // soft study only on an office morning that can still go either way and was left as study; never next to a workout.
      // It ends at 08:30, or a few minutes later when an event right after it leaves the shower no room (always before 09:00).
      const c0=L.dayContext(dd,st),soft=R.s.filter(sameDay),gymNow=tl.some(b=>b.pick==='gym');
      ok(soft.length===0||(c0.office&&c0.gymChoice&&!c0.gymPick&&!gymNow&&soft.every(x=>x[1]<new Date(dd.getFullYear(),dd.getMonth(),dd.getDate(),9,0).getTime())),tag+': a soft study block where there is no choice, on '+L.ymd(dd));
      ok(!(c0.office&&c0.gymChoice&&c0.gymPick)||!R.S.concat(R.s).some(x=>sameDay(x)&&x[0]<new Date(dd.getFullYear(),dd.getMonth(),dd.getDate(),9,0).getTime()),tag+': study hours on a gym morning at the office, on '+L.ymd(dd));
      ok(sum('W')<=12.5*HOUR,tag+': '+(sum('W')/HOUR).toFixed(1)+' h of work on '+L.ymd(dd));
      const c=L.dayContext(dd,st);
      if(c.sick) ok(study===0&&sum('W')===0,tag+': study or work on the sick day '+L.ymd(dd));
      if(c.urgent&&!c.sick) ok(study===0,tag+': study on the urgent day '+L.ymd(dd));
    }
  }
}
const h=x=>(x/HOUR).toFixed(2)+' h';
console.log(`curfew: ${days} days of lines, ${checks} checks. Longest night ${h(longestN)}, study stretch ${h(longestS)}, work stretch ${h(longestW)}; most study in a day ${h(mostS)}, most work ${h(mostW)}.`);
if(fails){console.log(fails+' FAILED');[...seen.values()].slice(0,25).forEach(m=>console.log('  '+m));process.exit(1);}
console.log('all passed');
