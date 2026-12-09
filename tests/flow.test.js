// "Work follows the timer": every 5 minutes of possible timer end, on home, office and Friday workdays, at several ladder levels.
const L=require('./load.js')(process.argv[2]);
let fails=0,checks=0,cases=0;const seen=new Map();
function ok(c,m){checks++;if(!c){fails++;const k=m.replace(/\d{4}-\d\d-\d\d/,'D').replace(/E\d\d:\d\d/,'E').replace(/lv\d+/,'lv');if(!seen.has(k)) seen.set(k,m);}}
const T=L.toMin,F=L.fmtMin;
// days: Mon 30 Nov .. Fri 4 Dec 2026 (Wed office), plus a Thursday before a sick Friday
const marks={'2026-12-11':'sick'};
const days=['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-10'];
for(const office of [[3],[]]) for(let lv=0;lv<=60;lv+=5) for(const k of days){
  const [y,mo,dd]=k.split('-').map(Number),d=new Date(y,mo-1,dd);
  const base={officeDays:office,overrides:{},dayMarks:marks,alarm:true,ladder:{level:lv,prev:lv,from:'',wins:0,last:'',hist:{}}};
  const c0=L.dayContext(d,base),N=L.dayBlocks(c0),by0=x=>N.filter(b=>b.key===x)[0];
  const W0=by0('wind').start;
  for(let E=T('11:00');E<=T('24:00')+120;E+=5){
    cases++;
    // B: the day in rounds. by(): a block of the day with every stretch of work or study put back in one piece.
    const s=Object.assign({},base,{workEnd:{day:k,min:E}}),c=L.dayContext(d,s),B=L.dayBlocks(c),S=L.stretches(B),by=x=>S.filter(b=>b.key===x)[0];
    const tag=`${k} dow${c.dow}${c.office?' office':''} lv${lv} E${F(E)}`;
    ok(c.workEnd===E,`${tag}: context has no workEnd`);
    for(let j=0;j<B.length;j++){
      ok(B[j].key==='sleep'?B[j].end===B[j].start:B[j].end>B[j].start,`${tag}: block ${B[j].key} has no length`);
      if(j) ok(B[j-1].end===B[j].start,`${tag}: gap or overlap before ${B[j].key}`);
    }
    const ids=B.flatMap(b=>b.items.map(x=>x.id));
    ok(new Set(ids).size===ids.length,`${tag}: duplicate ids`);
    ok(new Set(B.map(b=>b.key)).size===B.length,`${tag}: duplicate block keys`);
    ok(['snack.am','snack.pm','snack.eve'].every(x=>ids.includes(x)),`${tag}: a snack is missing`);
    // bedtime and the morning do not move
    for(const key of ['wind','bed','sleep']) ok(by(key)&&by(key).start===by0(key).start&&by(key).end===by0(key).end,`${tag}: ${key} moved`);
    const am=x=>x.filter(b=>b.end<=T('13:00')).map(b=>[b.key,b.start,b.end].join()).join(';');
    ok(am(B)===am(N),`${tag}: the morning changed`);
    // work ends with the timer, inside its limits
    const after=c.office?100:60,cap=W0-after,want=Math.max(T('13:00'),Math.min(cap,E)),w2=by('work2');
    if(want>T('13:00')) ok(w2&&w2.start===T('13:00')&&w2.end===want,`${tag}: work2 should end ${F(want)}, got ${w2?F(w2.end):'none'}`);
    else ok(!w2,`${tag}: work2 should be gone`);
    // the rounds of the afternoon: the last one says how it ends; the ones before it are where they always are,
    // on the hour from 13:00, so a timer that moves the end never moves a round that is already running or done
    const rs=B.filter(b=>b.group==='work2'),lastR=rs[rs.length-1],usual=N.filter(b=>b.group==='work2');
    if(w2) ok(/work timer|sleep on time/.test(lastR.detail)&&(E>cap)===/sleep on time/.test(lastR.detail)&&rs.slice(0,-1).every(b=>!/work timer|sleep on time/.test(b.detail)),`${tag}: work2 note wrong: ${lastR.detail}`);
    rs.forEach((b,j)=>{
      ok(b.start===T('13:00')+60*j&&b.key===(j?'work2.'+(j+1):'work2'),`${tag}: round ${b.key} does not start on the hour (${F(b.start)})`);
      if(j<rs.length-1) ok(b.end-b.start===60&&b.breakAt===b.end-10,`${tag}: round ${b.key} is not an hour with its break`);
      else ok(b.end-b.start>=(rs.length>1?20:1)&&b.end-b.start<80&&b.breakAt==null,`${tag}: the last round is ${b.end-b.start} min or has a break`);
      if(usual[j]&&j<rs.length-1&&j<usual.length-1) ok(usual[j].key===b.key&&usual[j].start===b.start&&usual[j].end===b.end,`${tag}: the timer moved round ${b.key}`);
    });
    const first=c.office?by('commute2'):by('shutdown');
    ok(first&&first.start===want&&first.end-first.start===(c.office?60:15),`${tag}: ${c.office?'commute home':'shutdown'} not right after work`);
    const din=by('dinner'),free=by('free');
    // dinner keeps its length; a spare 5 or 10 minutes before the wind-down may be added to it when nothing else fits
    const dFull=c.office?40:45,dLen=din?din.end-din.start:0;
    ok(dLen===dFull||(dLen>dFull&&dLen<dFull+15&&din.end===W0),`${tag}: dinner length ${dLen}`);
    ok(din&&din.start>T('17:30'),`${tag}: dinner at 17:30 or before`);
    ok(!!free===(first.end<=T('17:30')),`${tag}: free block presence`);
    if(free) ok(free.end-free.start>=30,`${tag}: free block under 30 min`);
    if(free) ok(free.start===first.end&&free.end===T('18:00')&&din.start===T('18:00'),`${tag}: free block times`);
    else ok(din.start===first.end,`${tag}: dinner not right after`);
    ok(din.items.some(x=>/defrost/.test(x.id))||first.items.some(x=>/defrost/.test(x.id)),`${tag}: nobody defrosts dinner`);
    // the rest of the evening: what was given up, and in which order
    const room=W0-din.end,reset=by('reset'),st=by('study2'),pr=by('prep'),pp=by('people');
    const len=b=>b?b.end-b.start:0,stFull=c.office||c.dow===5?0:(c.prepTomorrow?30:60),prFull=c.prepTomorrow?30:0;
    ok(!pp||(len(pp)>=15&&pp.end===W0),`${tag}: people block under 15 min or not ending at the wind-down`);
    ok(len(st)===0||len(st)>=15,`${tag}: study2 under 15 min`);
    ok(len(pr)===0||len(pr)>=15,`${tag}: prep under 15 min`);
    ok(len(reset)===0||len(reset)===20||(len(reset)>20&&len(reset)<35&&!pp),`${tag}: reset length ${len(reset)}`);
    // a part that can't shrink enough goes whole, which can leave people a little over the half hour (never more than 45 min)
    if(len(pp)>45) ok(len(reset)>=20&&len(st)===stFull&&len(pr)===prFull,`${tag}: something was cut while people time is over 45 min`);
    if(stFull&&len(st)<stFull&&len(st)>0) ok(len(pp)>=30&&len(pp)<=40,`${tag}: study shrunk but people time is ${len(pp)}`);
    if(!reset) ok(len(st)===0,`${tag}: reset dropped before the evening study`);
    if(prFull&&len(pr)<prFull) ok(!reset&&!st&&!pp,`${tag}: prep cut before the others`);
    if(prFull) ok((len(pr)>0)===(room>=15),`${tag}: prep presence with ${room} min of room`);
    if(room>=stFull+prFull+20+30) ok(len(pp)===room-stFull-prFull-20,`${tag}: people time should take the spare room`);
    // the usual end gives the usual plan
    if(E===T('19:00')) ok(B.map(b=>[b.key,b.start,b.end].join()).join(';')===N.map(b=>[b.key,b.start,b.end].join()).join(';'),`${tag}: 19:00 differs from the usual plan`);
  }
  // other days ignore a stale value
  const s2=Object.assign({},base,{workEnd:{day:'2026-01-01',min:T('17:00')}});
  ok(L.dayBlocks(L.dayContext(d,s2)).map(b=>b.start+'-'+b.end).join()===N.map(b=>b.start+'-'+b.end).join(),`${k}: a stale workEnd changed the day`);
}
// days that never follow the timer: weekend, day off, urgent, sick
for(const [k,extra] of [['2026-12-05',{}],['2026-12-25',{}],['2026-12-01',{urgent:{from:'2026-12-01',until:'2026-12-02'}}],['2026-12-01',{dayMarks:{'2026-12-01':'sick'}}]]){
  const [y,mo,dd]=k.split('-').map(Number),d=new Date(y,mo-1,dd);
  const base=Object.assign({officeDays:[3],overrides:{},dayMarks:{},alarm:true,ladder:{level:0,prev:0,from:'',wins:0,last:'',hist:{}}},extra);
  const a=L.dayBlocks(L.dayContext(d,base)).map(b=>b.key+b.start+'-'+b.end).join();
  const b=L.dayBlocks(L.dayContext(d,Object.assign({},base,{workEnd:{day:k,min:T('16:00')}}))).map(b=>b.key+b.start+'-'+b.end).join();
  ok(a===b,`${k} ${JSON.stringify(extra)}: this kind of day should ignore the timer`);
}
console.log(`${cases} timer ends, ${checks} checks, ${fails} fails`);
for(const m of seen.values()) console.log('  FAIL',m);
