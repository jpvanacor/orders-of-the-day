// Phone and PC sharing: the rules that decide what survives when two devices change things (the logic script's sync* functions).
const fs=require('fs'),path=require('path');
const L=require('./load.js')();
let fails=0,n=0;function ok(c,m){n++;if(!c){fails++;console.log('  FAIL '+m);}}
const TODAY=new Date(2026,11,7),CUTS=L.syncCuts(TODAY);
const clone=o=>JSON.parse(JSON.stringify(o));
const base=()=>({S:{officeDays:[3],overrides:{'2026-12-07':'office'},dayMarks:{'2026-12-05':'off'},events:{'2026-12-08':[{id:'a',start:600,end:660,title:'Dentist às 10'}]},gymPick:{'2026-12-09':true},
    rounds:{'2026-12-07':{'work2.2':'IC 00891.001.078/2021: despacho','work1.2':'PP 01542: prorrogação'}},where:{'2026-12-07':[[780,'Coffee shop']]},places:{home:'Living room table',office:'Office desk',read:'',away:['Coffee shop',"Parents' house"]},
    tune:{wake:400,trip:10,train:45,prep:30},timerTarget:445,ladder:{level:20,prev:25,from:'2026-12-06',wins:1,last:'2026-12-06',hist:{'2026-12-06':{r:'win',how:'scan',m:4}}},alarm:true,
    urgent:{from:'2026-12-07',until:'2026-12-13'},sound:false,awake:true,awakeApp:true,askedNotif:true,lastBackup:5,planPane:'ref',workEnd:{day:'2026-12-07',min:1100},notify:false,warn:false,water:false,live:false,
    alarmPractice:false,alarmCheck:false,deskAlert:true},
  C:{'2026-12-06':['wake.scan','wake.water'],'2026-12-07':['wake.scan','snack.am','a/b']},
  T:{day:'2026-12-07',target:445,startedAt:1000,pausedAt:null,pausedTotal:0,stoppedAt:null},
  F:{day:'2026-12-07',cat:'work',end:9000,n:2,done:0,phase:'focus',phaseStart:100,phaseEnd:200},
  FL:{'2026-12-07':[{s:300,e:400,c:'study',d:1},{s:1000,e:1100,c:'study',d:1},{s:20,e:90,c:'work',d:0}]},
  W:{'2026-12-07':[50,10,300,5]},
  H:{'2026-11-23':{study:[10,20],cups:3},'2026-11-30':{study:[5,20],cups:1}}});
const shared=d=>{const S={};Object.keys(d.S).forEach(k=>{if(!L.SYNC_LOCAL[k]) S[k]=d.S[k];});return L.syncCanon({S,C:Object.fromEntries(Object.entries(d.C).map(([k,v])=>[k,v.slice().sort()])),T:d.T,F:d.F,
  FL:Object.fromEntries(Object.entries(d.FL).map(([k,v])=>[k,v.slice().sort((a,b)=>a.s-b.s)])),W:Object.fromEntries(Object.entries(d.W).map(([k,v])=>[k,v.slice().sort((a,b)=>a-b)])),H:d.H});};
const stampAll=(sh,d,t,auto,scope)=>L.syncStamp(sh,L.syncUnits(d),scope||null,t,!!auto,CUTS);
const build=(sh,localS)=>L.syncBuild(L.syncValues(sh),localS||{});

console.log('what is shared, and what stays on the device');
{
  const d=base(),u=L.syncUnits(d),sh={};
  const local=Object.keys(L.SYNC_LOCAL);
  ok(local.every(k=>!Object.keys(u).some(p=>p==='s/'+k||p.startsWith('s/'+k+'/'))),'no device-only setting is among the units');
  ok(u['s/alarm']===true&&u['s/ladder'].level===20&&u['s/overrides/2026-12-07']==='office'&&u['s/events/2026-12-08'][0].title==='Dentist às 10'&&u['s/rounds']['2026-12-07']['work2.2']==='IC 00891.001.078/2021: despacho'&&u['s/where']['2026-12-07'][0][1]==='Coffee shop'&&u['s/places'].home==='Living room table'&&u['c/2026-12-07/a/b']===1&&u.t&&u.f&&u['fl/2026-12-07/300']&&u['w/2026-12-07/300']===1&&u['h/2026-11-30'],
    'settings, each day of the day maps, each tick, the timer, the focus round, each session, each cup and each week are units');
  ok(stampAll(sh,d,1000)===Object.keys(u).length,'a first stamp writes every unit');
  const back=build(sh,{sound:true,planPane:'week',officeDays:[1,2],alarm:false});
  ok(shared(back)===shared(d),'units → state gives the same shared data back');
  ok(back.S.sound===true&&back.S.planPane==='week'&&!('awake' in back.S)&&!('workEnd' in back.S),'this device\'s own settings are kept, the other device\'s never arrive');
  ok(JSON.stringify(back.C['2026-12-07'].slice().sort())===JSON.stringify(['a/b','snack.am','wake.scan']),'an item id with a slash in it survives');
  ok(JSON.stringify(back.W['2026-12-07'])==='[5,10,50,300]'&&back.FL['2026-12-07'].map(x=>x.s).join()==='20,300,1000','cups and sessions come back in time order');
  const e2=L.syncUnits({S:{events:{'2026-12-09':[],'2026-12-10':[{id:'b'}]},gymPick:{'2026-12-09':false,'2026-12-10':true},overrides:{'2026-12-09':null}},C:{'2026-12-09':[]}});
  ok(Object.keys(e2).sort().join()==='s/events/2026-12-10,s/gymPick/2026-12-10','a day with no event left, a pick taken back and a day with no tick are not units');
  const other=L.syncBuild({'s/sound':'false','s/notify':'false','s/officeDays':'[1]','s/planPane/x':'1'},{sound:true});
  ok(other.S.sound===true&&!('notify' in other.S)&&!('planPane' in other.S)&&JSON.stringify(other.S.officeDays)==='[1]','a device-only setting found in a shared copy is not taken');
  ok(stampAll(sh,back,2000)===0,'stamping the rebuilt state changes nothing (no echo)');
  // every settings key the app uses is either shared on purpose or kept local on purpose
  const html=fs.readFileSync(process.env.APP_HTML||path.join(__dirname,'..','index.html'),'utf8'),keys={};
  (html.match(/(?<![\w.])settings\.[A-Za-z]+/g)||[]).forEach(m=>{keys[m.slice(9)]=1;});
  const SHARED=['officeDays','overrides','urgent','dayMarks','events','gymPick','tune','timerTarget','ladder','alarm','places','where','rounds'];
  // where a day's work happens and the places: each is one plain setting, on purpose (and so is "rounds", which version 48
  // used for round names and which now only stays, empty, for a device still on that version).
  // A device still on version 47 hands back a plain setting it does not know; a day map it does not know, it would wipe.
  const e3=L.syncUnits({S:{rounds:{'2026-12-10':{'work2.2':'IC 1: despacho'}},where:{'2026-12-10':[[780,'Coffee shop']]},places:{home:'Office room desk',office:'Office desk',read:'',away:['Coffee shop']}}});
  ok(Object.keys(e3).sort().join()==='s/places,s/rounds,s/where'&&!L.SYNC_DAYMAPS.rounds&&!L.SYNC_DAYMAPS.where,'the day\'s place and the places are shared, each as one setting: '+Object.keys(e3).sort());
  const b3=L.syncBuild({'s/rounds':JSON.stringify({'2026-12-10':{'work2.2':'IC 1: despacho'}}),'s/where':JSON.stringify({'2026-12-10':[[780,'Coffee shop']]}),'s/places':JSON.stringify({home:'Office room desk'})},{});
  ok(b3.S.rounds['2026-12-10']['work2.2']==='IC 1: despacho'&&b3.S.where['2026-12-10'][0][1]==='Coffee shop'&&b3.S.places.home==='Office room desk','and they come back on the other device: '+JSON.stringify(b3.S));
  const unknown=Object.keys(keys).filter(k=>!L.SYNC_LOCAL[k]&&!SHARED.includes(k));
  ok(unknown.length===0,'every setting in the app is listed as shared or as local (not listed: '+unknown.join(', ')+')');
  ok(SHARED.every(k=>!L.SYNC_LOCAL[k])&&Object.keys(L.SYNC_DAYMAPS).every(k=>SHARED.includes(k)),'the shared list and the local list don\'t overlap');
}

console.log('one device: what a change writes');
{
  const d=base(),sh={};stampAll(sh,d,1000);
  d.C['2026-12-07'].push('lunch.eat');
  ok(stampAll(sh,d,2000,false,'c')===1&&JSON.stringify(sh['c/2026-12-07/lunch.eat'])==='[2000,2000,"1"]','a tick: one new version, decided now');
  d.C['2026-12-07']=d.C['2026-12-07'].filter(x=>x!=='snack.am');
  ok(stampAll(sh,d,3000,false,'c')===1&&JSON.stringify(sh['c/2026-12-07/snack.am'])==='[3000,3000]','an untick: the unit is marked removed');
  d.T.stoppedAt=5000;
  ok(stampAll(sh,d,6000,true,'t')===1&&sh.t[0]===1000&&sh.t[1]===6000,'the app stopping the timer by itself keeps the person\'s time (1000) and gets its own (6000)');
  d.T=null;
  ok(stampAll(sh,d,7000,true,'t')===1&&sh.t.length===2&&sh.t[0]===1000,'the app clearing yesterday\'s timer: removed, still the person\'s old time');
  d.T={day:'2026-12-07',target:445,startedAt:8000};
  ok(stampAll(sh,d,8000,false,'t')===1&&sh.t[0]===8000,'a new timer started by the person: decided now');
  d.S.officeDays=[2,4];d.W['2026-12-07'].push(99);
  ok(stampAll(sh,d,9000,false,'s')===1&&!sh['w/2026-12-07/99'],'a stamp for the settings looks at the settings only');
  ok(stampAll(sh,d,9100,false,'w')===1,'and the cup is written when the water is saved');
  // a clock that is behind
  const v=sh['s/officeDays'].slice();
  d.S.officeDays=[5];
  stampAll(sh,d,100,false,'s');
  ok(sh['s/officeDays'][1]===v[1]+1&&sh['s/officeDays'][0]===v[1]+1,'with the clock behind, the new version still sits above the one it replaces');
  // old days
  const old=base();old.C['2026-11-10']=['wake.scan'];old.S.overrides['2026-11-10']='home';old.FL['2026-11-05']=[{s:1,e:2,c:'work',d:1}];old.FL['2026-11-10']=[{s:3,e:4,c:'work',d:1}];old.H['2026-09-01']={cups:1};
  const sh2={};stampAll(sh2,old,1000);
  ok(!sh2['c/2026-11-10/wake.scan']&&!sh2['s/overrides/2026-11-10']&&!sh2['fl/2026-11-05/1']&&sh2['fl/2026-11-10/3']&&!sh2['h/2026-09-01'],'days older than the app keeps (21 days, 30 for focus, 75 for history) are not shared');
  ok(stampAll(sh2,old,2000)===0,'and they never count as a change (the app still has them in memory until it is opened again)');
  // the last day kept and the first day dropped, for each kind (today is 7 December)
  const edge={S:{overrides:{'2026-11-16':'home','2026-11-15':'home'}},C:{'2026-11-16':['a'],'2026-11-15':['a']},W:{'2026-11-16':[1],'2026-11-15':[1]},
    FL:{'2026-11-07':[{s:1,e:2}],'2026-11-06':[{s:1,e:2}]},H:{'2026-09-23':{cups:1},'2026-09-22':{cups:1}}},she={};
  stampAll(she,edge,1000);
  ok(Object.keys(she).sort().join()==='c/2026-11-16/a,fl/2026-11-07/1,h/2026-09-23,s/overrides/2026-11-16,w/2026-11-16/1','the day 21 days back is still shared and the one before is not; 30 days for focus sessions, 75 for history');
  const sh3={'c/2026-11-10/x':[1,1,'1'],'c/2026-12-07/wake.scan':[1,1,'1'],'x/future/kind':[5,5,'{"a":1}']};
  stampAll(sh3,{S:{},C:{}},2000);
  ok(!sh3['c/2026-11-10/x']&&sh3['c/2026-12-07/wake.scan'].length===2,'an old day leaves the record without a trace; a recent tick that is gone is marked removed');
  ok(JSON.stringify(sh3['x/future/kind'])==='[5,5,"{\\"a\\":1}"]','a kind of unit from a newer version is carried along untouched');
  const sh4={'s/warn':[5,5,'true'],'s/officeDays':[5,5,'[1]']};
  stampAll(sh4,{S:{warn:false}},3000);
  ok(JSON.stringify(sh4['s/warn'])==='[5,5,"true"]'&&sh4['s/officeDays'].length===2,'a setting that is local here but arrived from another version is left alone, not marked removed');
}

console.log('two devices: which version wins');
{
  const N=L.syncNewer;
  ok(N([5,5,'1'],[4,9,'1'])&&!N([4,9,'1'],[5,5,'1']),'a later decision by a person beats an earlier one, whatever the app did after');
  ok(N([5,7,'1'],[5,6,'2'])&&!N([5,6,'2'],[5,7,'1']),'same decision: the later write wins');
  ok(N([5,5,'1'],[5,5])&&!N([5,5],[5,5,'1']),'same times: a value beats a removal');
  ok(N([5,5,'2'],[5,5,'1'])&&!N([5,5,'1'],[5,5,'1']),'same times, both values: decided by the text, the same on every device; equal is not newer');
  // phone and PC each tick something, then exchange
  const a=base(),b=clone(a),A={},B={};stampAll(A,a,1000);Object.assign(B,clone(A));
  a.C['2026-12-07'].push('lunch.eat');stampAll(A,a,2000,false,'c');
  b.C['2026-12-07'].push('work.start');stampAll(B,b,2500,false,'c');
  let file=clone(A);                                   // the phone uploads
  let m=L.syncMerge(B,file,CUTS);                      // the PC reads
  ok(m.take.join()==='c/2026-12-07/lunch.eat'&&m.give,'the PC takes the phone\'s tick and still has its own to give');
  file=clone(B);m=L.syncMerge(A,file,CUTS);
  ok(m.take.join()==='c/2026-12-07/work.start'&&!m.give,'the phone takes the PC\'s tick and has nothing left to give');
  ok(L.syncCanon(A)===L.syncCanon(B)&&build(A).C['2026-12-07'].length===5,'both ticks survive on both');
  // untick on the PC, the phone still shows it ticked
  const bb=build(B);bb.C['2026-12-07']=bb.C['2026-12-07'].filter(x=>x!=='lunch.eat');stampAll(B,bb,3000,false,'c');
  m=L.syncMerge(A,clone(B),CUTS);
  ok(m.take.join()==='c/2026-12-07/lunch.eat'&&!build(A).C['2026-12-07'].includes('lunch.eat'),'an untick on the PC unticks it on the phone');
  const aa=build(A);aa.C['2026-12-07'].push('lunch.eat');stampAll(A,aa,2900,false,'c');   // the phone's clock is behind the PC's
  m=L.syncMerge(B,clone(A),CUTS);
  ok(build(B).C['2026-12-07'].includes('lunch.eat'),'ticked again on the phone, whose clock is behind: it still wins, because it came after');
  // the PC slept: yesterday's timer in its memory, the phone has started today's
  const p={},q={};
  let ds=base();ds.T={day:'2026-12-06',target:445,startedAt:100,stoppedAt:900};
  stampAll(p,ds,900);Object.assign(q,clone(p));
  ds.T=null;stampAll(p,ds,5000,true,'t');               // phone: new day, the app clears it
  ds.T={day:'2026-12-07',target:445,startedAt:6000};stampAll(p,ds,6000,false,'t');   // phone: work started
  let dq=base();dq.T=null;stampAll(q,dq,9000,true,'t');  // PC wakes later and clears yesterday's timer too
  m=L.syncMerge(q,clone(p),CUTS);
  ok(m.take.includes('t')&&build(q).T&&build(q).T.startedAt===6000&&!m.give,'the PC tidying up after it woke does not delete the timer started on the phone meanwhile');
  // ... and a stale automatic stop does not undo a pause and resume made elsewhere
  const p2={},q2={};
  ds=base();ds.T={day:'2026-12-07',target:60,startedAt:0,pausedAt:null,pausedTotal:0,stoppedAt:null};
  stampAll(p2,ds,10);Object.assign(q2,clone(p2));
  ds.T.pausedAt=1000;stampAll(p2,ds,1000,false,'t');
  ds.T.pausedAt=null;ds.T.pausedTotal=500;stampAll(p2,ds,1500,false,'t');
  dq=base();dq.T={day:'2026-12-07',target:60,startedAt:0,pausedAt:null,pausedTotal:0,stoppedAt:3600000,doneSeen:true};stampAll(q2,dq,4000000,true,'t');
  L.syncMerge(q2,clone(p2),CUTS);
  ok(build(q2).T.stoppedAt==null&&build(q2).T.pausedTotal===500,'the PC\'s automatic stop, worked out from old data, loses to the pause and resume made on the phone');
  // ... but a real change made later on the stale device stands
  const p3={},q3={};ds=base();stampAll(p3,ds,10);Object.assign(q3,clone(p3));
  ds.S.officeDays=[1];stampAll(p3,ds,1000,false,'s');
  dq=base();dq.S.officeDays=[5];stampAll(q3,dq,2000,false,'s');
  L.syncMerge(q3,clone(p3),CUTS);L.syncMerge(p3,clone(q3),CUTS);
  ok(JSON.stringify(build(p3).S.officeDays)==='[5]'&&JSON.stringify(build(q3).S.officeDays)==='[5]','of two real changes to the same setting, the later one stands on both');
  // urgent mode set on the phone; the PC still has last week's, expired, and removes it when it loads
  const p4={},q4={};ds=base();ds.S.urgent={from:'2026-11-30',until:'2026-12-06'};stampAll(p4,ds,10);Object.assign(q4,clone(p4));
  ds.S.urgent={from:'2026-12-07',until:'2026-12-13'};stampAll(p4,ds,1000,false,'s');
  dq=clone(ds);dq.S.urgent=undefined;delete dq.S.urgent;stampAll(q4,dq,2000,true,'s');
  L.syncMerge(q4,clone(p4),CUTS);
  ok(build(q4).S.urgent&&build(q4).S.urgent.until==='2026-12-13','an expired urgent mode removed by the app on one device does not remove the new one set on the other');
  // nothing to do
  const s1={},s2={};stampAll(s1,base(),10);Object.assign(s2,clone(s1));
  m=L.syncMerge(s1,s2,CUTS);
  ok(m.take.length===0&&!m.give&&m.moved===0,'two equal records: nothing to take, nothing to give, nothing to store');
  s2['s/officeDays']=[s2['s/officeDays'][0],s2['s/officeDays'][1]+5,s2['s/officeDays'][2]];
  m=L.syncMerge(s1,s2,CUTS);
  ok(m.take.length===0&&m.moved===1&&!m.give,'a newer version with the same value: the record moves, the state does not');
  // near the end of the 21 days a unit does not start an upload by itself
  const s3={'c/2026-11-17/x':[5,5,'1']},s4={};
  ok(!L.syncMerge(s3,s4,CUTS).give&&s3['c/2026-11-17/x'],'a tick two days from leaving does not start an upload by itself');
  ok(L.syncMerge({'c/2026-11-19/x':[5,5,'1']},{},CUTS).give,'a tick three days from leaving still does');
  const s5={};m=L.syncMerge(s5,{'c/2026-11-10/x':[5,5,'1'],'c/2026-12-01/y':[5,5,'1']},CUTS);
  ok(m.take.join()==='c/2026-12-01/y'&&!s5['c/2026-11-10/x'],'a day the other device has not dropped yet is not taken');
  // history keeps eight weeks on every device
  const hs={},hr={};
  ['2026-10-05','2026-10-12','2026-10-19','2026-10-26','2026-11-02','2026-11-09','2026-11-16','2026-11-23'].forEach((k,i)=>{hs['h/'+k]=[0,10+i,'{"cups":1}'];});
  hr['h/2026-11-30']=[0,50,'{"cups":2}'];hr['h/2026-09-28']=[0,5,'{"cups":9}'];
  m=L.syncMerge(hs,hr,CUTS);
  ok(Object.keys(hs).length===8&&hs['h/2026-11-30']&&!hs['h/2026-10-05']&&!hs['h/2026-09-28'],'a ninth week arriving pushes the oldest out');
  ok(m.take.sort().join()==='h/2026-10-05,h/2026-11-30','the state is told about the week that came and the week that left');
  m=L.syncMerge(hs,hr,CUTS);
  ok(m.take.length===0,'the same file read again changes nothing');
}

console.log('the shared file');
{
  const sh={};stampAll(sh,base(),1000);sh['c/2026-12-07/gone']=[7,8];sh['c/2026-12-05/gone']=[7,8];
  const text=L.syncFile(sh,{gen:'g1',by:'the phone',at:'2026-12-07T14:02:00.000Z',version:47}),f=L.syncRead(text);
  ok(f.gen==='g1'&&f.by==='the phone'&&f.version===47&&f.when.getTime()===Date.parse('2026-12-07T14:02:00.000Z'),'gen, device, time and version come back');
  ok(L.syncCanon(f.units)===L.syncCanon(sh)&&f.units['c/2026-12-07/gone'].length===2,'every version comes back as it was, removals included');
  ok(JSON.parse(text).units['s/events/2026-12-08'][2][0].title==='Dentist às 10','values are plain JSON in the file (accents kept)');
  ok(L.syncDays(f.units)===2,'days with ticks: 2 (a day whose only tick was removed does not count)');
  const bad=t=>{try{L.syncRead(t);return '';}catch(e){return e.message;}};
  ok(/not an Orders shared copy/.test(bad('{"hello":1}'))&&/not an Orders shared copy/.test(bad('nonsense'))&&/not an Orders shared copy/.test(bad(JSON.stringify({app:'orders-of-the-day',format:1,data:{}}))),'another file, or a backup file, is refused');
  ok(/not an Orders shared copy/.test(bad(JSON.stringify({app:'another-app',kind:'shared',gen:'g',units:{}})))&&/not an Orders shared copy/.test(bad(JSON.stringify({app:'orders-of-the-day',kind:'backup',gen:'g',units:{}})))&&
    /not an Orders shared copy/.test(bad(JSON.stringify({app:'orders-of-the-day',kind:'shared',gen:'',units:{}})))&&/not an Orders shared copy/.test(bad(JSON.stringify({app:'orders-of-the-day',kind:'shared',gen:'g',units:[]}))),'so is a file of another app, of another kind, without a line name or without units');
  ok(/newer version/.test(bad(text.replace('"format":1','"format":2'))),'a file from a newer format is refused, with the reason');
  const odd=L.syncUnpack({a:[1,2,{x:1}],b:[1],c:'x',d:[1,'2',3],e:[3,4,null],f:[NaN,1,1]});
  ok(Object.keys(odd).sort().join()==='a,e'&&odd.e.length===2,'entries that are not versions are dropped; a null value is a removal');
}

console.log('many random changes on three devices');
{
  // a small random generator, so a failure can be repeated
  function rnd(seed){let t=seed>>>0||1;return()=>{t+=0x6D2B79F5;let r=Math.imul(t^(t>>>15),1|t);r^=r+Math.imul(r^(r>>>7),61|r);return((r^(r>>>14))>>>0)/4294967296;};}
  const DAYS=['2026-12-05','2026-12-06','2026-12-07'],ITEMS=['a','b','c','d'];
  let badRuns=0,lost=0,runs=300,syncs=0;
  for(let run=0;run<runs;run++){
    const r=rnd(run+1),pick=a=>a[Math.floor(r()*a.length)];
    const devs=[0,1,2].map(i=>({d:{S:{officeDays:[],overrides:{},dayMarks:{},events:{},gymPick:{},timerTarget:430},C:{},T:null,F:null,FL:{},W:{},H:{}},sh:{},skew:[0,-90000,45000][i]}));
    let file={},now=1e12;
    // every version ever written, to work out the expected winner another way
    const all={};
    const note=dev=>{Object.keys(dev.sh).forEach(p=>{const e=dev.sh[p];(all[p]=all[p]||[]).push(e);});};
    const lastUser={};   // path → [real time, value text] of the last change a person made anywhere
    function change(dev){
      const k=Math.floor(r()*7),d=dev.d;let scope,auto=false,paths=[];
      if(k===0){const day=pick(DAYS),id=pick(ITEMS),a=d.C[day]||(d.C[day]=[]),i=a.indexOf(id);if(i<0) a.push(id); else a.splice(i,1);if(!a.length) delete d.C[day];scope='c';paths=['c/'+day+'/'+id];}
      else if(k===1){d.S.officeDays=[1+Math.floor(r()*5)];scope='s';paths=['s/officeDays'];}
      else if(k===2){const day=pick(DAYS);if(d.S.overrides[day]) delete d.S.overrides[day]; else d.S.overrides[day]=pick(['home','office']);scope='s';paths=['s/overrides/'+day];}
      else if(k===3){d.T=d.T&&r()<0.4?null:{day:'2026-12-07',startedAt:Math.floor(r()*1e6),stoppedAt:null};scope='t';paths=['t'];}
      else if(k===4){if(!d.T) return;d.T=r()<0.5?null:Object.assign({},d.T,{stoppedAt:Math.floor(r()*1e6),doneSeen:true});scope='t';auto=true;}   // the app, by itself
      else if(k===5){const day=pick(DAYS);(d.W[day]=d.W[day]||[]).push(Math.floor(r()*1e5));scope='w';paths=['w/'+day];}
      else {d.S.timerTarget=300+5*Math.floor(r()*40);scope='s';paths=['s/timerTarget'];}
      const before=L.syncCanon(dev.sh);
      L.syncStamp(dev.sh,L.syncUnits(d),scope,now+dev.skew,auto,CUTS);
      if(!auto&&L.syncCanon(dev.sh)!==before) paths.forEach(p=>{if(dev.sh[p]) lastUser[p]={dev,v:dev.sh[p]};});
      note(dev);
    }
    function sync(dev){
      syncs++;
      L.syncStamp(dev.sh,L.syncUnits(dev.d),null,now+dev.skew,true,CUTS);note(dev);
      const m=L.syncMerge(dev.sh,file,CUTS);
      if(m.take.length){const b=L.syncBuild(L.syncValues(dev.sh),dev.d.S);dev.d=b;}
      if(m.give) file=clone(dev.sh);
    }
    for(let step=0;step<60;step++){
      now+=1000+Math.floor(r()*120000);
      const dev=pick(devs);
      if(r()<0.6) change(dev); else sync(dev);
    }
    for(let round=0;round<2;round++) devs.forEach(sync);
    const texts=devs.map(v=>L.syncCanon(v.sh)),states=devs.map(v=>shared(L.syncBuild(L.syncValues(v.sh),{})));
    let same=texts[0]===texts[1]&&texts[1]===texts[2]&&states[0]===states[1]&&states[1]===states[2]&&texts[0]===L.syncCanon(file);
    // the state each device has in memory is the one its record describes
    devs.forEach(v=>{if(shared(v.d)!==shared(L.syncBuild(L.syncValues(v.sh),{}))) same=false;});
    // the winner worked out another way: of all versions ever written, the highest by (u, t, value)
    Object.keys(all).forEach(p=>{
      let best=all[p][0];
      all[p].forEach(e=>{if(e[0]>best[0]||(e[0]===best[0]&&(e[1]>best[1]||(e[1]===best[1]&&(e.length>best.length||(e.length===best.length&&e.length>2&&e[2]>best[2])))))) best=e;});
      if(L.syncCanon(devs[0].sh[p])!==L.syncCanon(best)) same=false;
    });
    if(!same) badRuns++;
  }
  ok(badRuns===0,runs+' random histories (changes on three devices with clocks 90 s behind and 45 s ahead, '+syncs+' exchanges in any order): all three end with the same data, equal to the highest version of every unit worked out separately ('+badRuns+' differ)');
  // one device at a time: the last change always stands, whatever the clocks say
  let wrong=0,turns=0;
  for(let run=0;run<200;run++){
    const r=rnd(1000+run),devs=[0,1].map(i=>({d:{S:{officeDays:[],overrides:{},dayMarks:{},events:{},gymPick:{}},C:{},T:null,F:null,FL:{},W:{},H:{}},sh:{},skew:i?-3600000*Math.floor(r()*3):3600000*Math.floor(r()*3)}));
    let file={},now=1e12,want=null;
    const sync=dev=>{const m=L.syncMerge(dev.sh,file,CUTS);if(m.take.length) dev.d=L.syncBuild(L.syncValues(dev.sh),dev.d.S);if(m.give) file=clone(dev.sh);};
    for(let step=0;step<12;step++){
      const dev=devs[Math.floor(r()*2)];now+=60000;
      sync(dev);                                             // it has the newest before it changes anything
      const kind=Math.floor(r()*3);
      if(kind===0){dev.d.S.officeDays=[1+Math.floor(r()*5),step];}
      else if(kind===1){const a=dev.d.C['2026-12-07']||(dev.d.C['2026-12-07']=[]);const i=a.indexOf('x');if(i<0) a.push('x'); else a.splice(i,1);if(!a.length) delete dev.d.C['2026-12-07'];}
      else dev.d.T=dev.d.T?null:{startedAt:step};
      L.syncStamp(dev.sh,L.syncUnits(dev.d),null,now+dev.skew,false,CUTS);
      want=shared(dev.d);turns++;
      sync(dev);
    }
    devs.forEach(sync);devs.forEach(sync);
    if(shared(devs[0].d)!==want||shared(devs[1].d)!==want) wrong++;
  }
  ok(wrong===0,'200 histories of changes made in turn on two devices whose clocks are up to 2 hours apart ('+turns+' changes): the last change always stands ('+wrong+' wrong)');
}
console.log(fails?fails+' of '+n+' checks FAILED':'all '+n+' sharing checks passed');
process.exit(fails?1:0);
