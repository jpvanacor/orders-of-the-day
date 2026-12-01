// Tuning: the wake goal, the gym trip, the workout and the prep length set by the user. Fixed cases, then every kind of day at the extremes.
const L=require('./load.js')(process.argv[2]);
let fails=0,checks=0;const seen=new Map();
function ok(c,m){checks++;if(!c){fails++;const k=m.replace(/\d{4}-\d\d-\d\d/g,'DATE').replace(/lv\d+/,'lvN');if(!seen.has(k)) seen.set(k,m);}}
const T=L.toMin,H=L.hm;
const base=(tune,lv,office)=>({officeDays:office||[3],overrides:{},dayMarks:{},alarm:true,tune:tune,ladder:{level:lv||0,prev:lv||0,from:'',wins:0,last:'',hist:{}}});
const mon=new Date(2026,10,30),tue=new Date(2026,11,1),wed=new Date(2026,11,2),sat=new Date(2026,11,5),sun=new Date(2026,11,6);
const plan=(d,st)=>L.dayBlocks(L.dayContext(d,st));
const get=(B,k)=>B.filter(b=>b.key===k)[0];
const span=b=>b?H(b.start)+'-'+H(b.end):'missing';

// ---- fixed cases
{
  let B=plan(tue,base());
  ok(span(get(B,'wake'))==='06:45-07:05'&&span(get(B,'early'))==='07:25-08:30'&&span(get(B,'shower'))==='08:30-08:45'&&span(get(B,'study'))==='08:45-10:00','nothing set: the usual morning');
  ok(JSON.stringify(L.tuneOf({}))==='{"wake":405,"trip":10,"train":45,"prep":30}'&&JSON.stringify(L.tuneOf({tune:{wake:'x',trip:null,train:1000,prep:-5}}))==='{"wake":405,"trip":10,"train":75,"prep":15}','missing or damaged values fall back, out-of-range ones are clamped: '+JSON.stringify(L.tuneOf({tune:{wake:'x',trip:null,train:1000,prep:-5}})));
  ok(L.tuneOf({tune:{wake:398}}).wake===400,'values snap to 5 minutes');
  // an earlier goal moves the whole weekday morning and the night before it
  let st=base({wake:T('06:15')});
  B=plan(tue,st);
  ok(span(get(B,'wake'))==='06:15-06:35'&&span(get(B,'breakfast'))==='06:35-06:55'&&span(get(B,'early'))==='06:55-08:00'&&span(get(B,'shower'))==='08:00-08:15'&&span(get(B,'study'))==='08:15-10:00','goal 06:15: the morning starts half an hour earlier, study gets the half hour: '+span(get(B,'study')));
  ok(!/Ladder/.test(get(B,'wake').detail),'at the goal there is no ladder note: '+get(B,'wake').detail);
  let M=plan(mon,st);
  ok(M[M.length-1].start===T('22:15')&&/Wake at 06:15\./.test(M[M.length-1].detail)&&L.dayContext(mon,st).nextWake==='06:15','the night before: lights out 22:15, wake at 06:15');
  ok(span(get(plan(sat,st),'wake'))==='07:30-08:10','the weekend keeps its 07:30');
  ok(/Ladder: 20 minutes after the 06:15 goal\.$/.test(get(plan(tue,base({wake:T('06:15')},20)),'wake').detail)&&get(plan(tue,base({wake:T('06:15')},20)),'wake').start===T('06:35'),'the ladder counts from the new goal');
  // a late goal with a high ladder: the home morning stops where 15 minutes of study are left
  B=plan(tue,base({wake:T('07:15')},60));
  ok(get(B,'wake').start===T('07:45')&&span(get(B,'study'))==='09:45-10:00'&&/Ladder: 60 minutes after the 07:15 goal, but this morning stops at 07:45, the latest the plan allows\.$/.test(get(B,'wake').detail),'goal 07:15 at ladder +60 stops at 07:45: '+get(B,'wake').detail);
  // a longer gym
  st=base({trip:15,train:60});
  B=plan(tue,st);
  const g=get(B,'early'),back=g.items.filter(i=>/\.back$/.test(i.id))[0];
  ok(span(g)==='07:25-08:55'&&back.at===T('08:40')&&/Leave at 08:40, 15 min home/.test(back.text)&&/15 min there, 60 min of Fitbod, 15 min back\./.test(g.detail)&&/60 min$/.test(g.items[1].text),'trip 15 + workout 60: gym 07:25-08:55, leave at 08:40: '+g.detail);
  ok(span(get(B,'shower'))==='08:55-09:10'&&span(get(B,'study'))==='09:10-10:00','the shower and study follow it');
  B=plan(wed,st);
  ok(get(B,'wake').start===T('06:35')&&span(get(B,'early'))==='07:15-08:45'&&get(B,'shower').end===T('09:00')&&get(B,'commute').start===T('09:00'),'on an office day the morning starts earlier so it still ends at 09:00: '+span(get(B,'wake')));
  ok(/Office days start at 06:35, before the 06:45 goal, so you leave at 09:00\.$/.test(get(B,'wake').detail),'and says why: '+get(B,'wake').detail);
  M=plan(tue,st);
  ok(M[M.length-1].start===T('22:35'),'Tuesday\'s lights out follows Wednesday\'s 06:35: '+H(M[M.length-1].start));
  // a shorter gym gives the time to study, and lets the ladder go later on office days
  st=base({trip:5,train:30},60);
  B=plan(wed,st);
  ok(get(B,'wake').start===T('07:25')&&span(get(B,'early'))==='08:05-08:45'&&get(B,'shower').end===T('09:00'),'a 40-minute gym lets an office morning start at 07:25: '+span(get(B,'wake')));
  B=plan(tue,base({trip:5,train:30}));
  ok(span(get(B,'early'))==='07:25-08:05'&&span(get(B,'study'))==='08:20-10:00','and gives a home morning 25 more minutes of study');
  // the prep
  st=base({prep:45});
  B=plan(tue,st);
  ok(get(B,'prep')&&get(B,'prep').end-get(B,'prep').start===45,'prep 45: the evening block is 45 minutes: '+span(get(B,'prep')));
  B=plan(sun,st);
  ok(span(get(B,'weekly'))==='16:15-17:45'&&span(get(B,'prep'))==='17:45-18:30'&&get(B,'call').start===T('18:30'),'Sunday: the weekly reset moves up so the prep still ends at 18:30: '+span(get(B,'weekly')));
  B=plan(sat,base({prep:60}));
  ok(span(get(B,'study2'))==='16:00-17:00'&&span(get(B,'prep'))==='17:00-18:00','Saturday: the afternoon study gives its last hour to a 60-minute prep');
  // the weekend gym ends at noon whatever its length
  B=plan(sat,base({trip:20,train:75}));
  const mv=B.filter(b=>b.cat==='body')[0];
  ok(mv&&span(mv)==='10:05-12:00','a 115-minute gym on Saturday runs 10:05-12:00: '+span(mv));
}

// ---- every kind of day, at the extremes: the plan stays whole
const marks={'2026-11-25':'sick','2026-12-02':'off','2026-12-09':'sick','2027-01-13':'off','2027-02-17':'normal'};
const tunes=[{wake:360},{wake:435},{trip:20,train:75},{trip:0,train:30},{prep:60},{prep:15},{wake:360,trip:20,train:75,prep:60},{wake:435,trip:20,train:75,prep:60},
  {wake:435,trip:0,train:30,prep:15},{wake:360,trip:0,train:30,prep:60},{wake:390,trip:15,train:60,prep:45}];
let seed=7;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;};
let days=0;
for(const tune of tunes){
  const tn=L.tuneOf({tune}),gymLen=tn.trip*2+tn.train,G=gymLen-65,g=tn.wake-405;
  for(const office of [[],[3],[1,3,5]]){
    for(const lv of [0,15,30,60]){
      const st={officeDays:office,overrides:{},dayMarks:marks,alarm:true,tune,urgent:{from:'2027-03-01',until:'2027-03-14'},ladder:{level:lv,prev:lv,from:'',wins:0,last:'',hist:{}}};
      for(let i=0;i<730;i+=(lv===0?1:3)){
        const d=L.addDays(new Date(2026,10,1),i),key=L.ymd(d);
        st.workEnd=i%7===0?{day:key,min:[900,1020,1110,1200,1290][i%5]}:undefined;
        st.events=i%11===0?{[key]:[{id:'a',start:Math.floor(rnd()*200)*5+300,end:0,title:'E'}]}:undefined;
        if(st.events) st.events[key][0].end=Math.min(1439,st.events[key][0].start+[30,60,120,240][i%4]);
        const c=L.dayContext(d,st),B=L.dayBlocks(c),tag=`${JSON.stringify(tune)} lv${lv} off[${office}] ${key} dow${c.dow}${st.events?' +event':''}${st.workEnd?' +timer':''}`;
        days++;
        for(let j=0;j<B.length;j++){
          const b=B[j];
          ok(b.key==='sleep'?b.end===b.start:b.end>b.start,`${tag}: block ${b.key} has no length (${span(b)})`);
          if(j>0) ok(B[j-1].end===b.start,`${tag}: gap or overlap before ${b.key} (${H(B[j-1].end)} vs ${H(b.start)})`);
          b.items.forEach(it=>{if(typeof it.at==='number') ok(it.at>=b.start&&it.at<b.end,`${tag}: ${it.id} at ${H(it.at)} is outside ${b.key}`);});
        }
        ok(B[B.length-1].key==='sleep'&&B[B.length-1].start<=1439,`${tag}: last block is not sleep`);
        const ids=B.flatMap(b=>b.items.map(x=>x.id));
        ok(new Set(ids).size===ids.length&&new Set(B.map(b=>b.key)).size===B.length,`${tag}: duplicate ids or keys`);
        const tl=L.timeline(d,st);
        ok(tl.every((b,j)=>j===0||tl[j-1].endAt.getTime()===b.startAt.getTime())&&tl[tl.length-1].endAt>tl[tl.length-1].startAt,`${tag}: the timeline has a gap`);
        if(st.events) continue;
        // without an event in the way: the fixed points of each kind of day
        const n=L.dayContext(L.addDays(d,1),Object.assign({},st,{workEnd:undefined,events:undefined})),NB=L.dayBlocks(n);
        ok(NB[0].start===T(c.nextWake),`${tag}: "Wake at ${c.nextWake}" but tomorrow starts ${H(NB[0].start)}`);
        const sl=B[B.length-1].start;
        if(!c.lateTomorrow&&!n.sick&&!c.sick) ok(NB[0].start+1440-sl===480,`${tag}: ${H(sl)} to ${H(NB[0].start)} is not 8 hours`);
        if(c.sick) continue;
        ok(['snack.am','snack.pm','snack.eve'].every(x=>ids.includes(x)),`${tag}: a snack is missing`);
        const by=k=>B.filter(b=>b.key===k)[0],preps=B.filter(b=>b.key==='prep');
        ok(preps.length<=1&&preps.every(p=>p.end-p.start>=15&&p.end-p.start<tn.prep+15&&p.cat==='study'),`${tag}: prep block wrong (${preps.map(span)})`);
        if(preps.length&&!st.workEnd&&!c.urgent&&(!c.weekday||c.off)) ok(preps[0].end-preps[0].start===tn.prep,`${tag}: prep is ${preps[0].end-preps[0].start} min, set to ${tn.prep}`);
        const gymB=B.filter(b=>b.items.some(x=>/\.session$/.test(x.id)))[0];
        if(c.weekday&&!c.urgent&&!c.off){
          ok(by('wake').end-by('wake').start===20&&by('breakfast').end-by('breakfast').start===20,`${tag}: wake or breakfast is not 20 min`);
          ok(gymB&&gymB.end-gymB.start===gymLen&&gymB.start===by('breakfast').end,`${tag}: gym is not ${gymLen} min after breakfast (${span(gymB)})`);
          const back=gymB&&gymB.items.filter(x=>/\.back$/.test(x.id))[0];
          ok(tn.trip?!!(back&&back.at===gymB.end-tn.trip&&back.alert==='Leave the gym'):!back&&gymB.items.length===2,`${tag}: the leave alert is not ${tn.trip} min before the gym ends`);
          ok(by('shower').start===gymB.end,`${tag}: shower does not follow the gym`);
          const want=Math.min(g+lv,60,(c.office?15:60)-G);
          ok(c.shift===want&&by('wake').start===405+want,`${tag}: the morning sits at ${c.shift}, expected ${want}`);
          if(c.office){ok(by('commute')&&by('commute').start===540&&by('shower').end<=540,`${tag}: the office morning does not end at 09:00`);const so=by('study');if(so) ok(so.end-so.start>=10,`${tag}: office study under 10 min`);}
          else {const sh=by('study');ok(sh&&sh.end===600&&sh.end-sh.start>=15,`${tag}: home study is missing or under 15 min (${span(sh)})`);}
        }
        if(c.weekday&&c.urgent&&!c.off){
          ok(by('wake').start===405+Math.min(g+lv,60,c.office?30:60)&&by('uwork1').end-by('uwork1').start>=35,`${tag}: urgent morning wrong (${span(by('wake'))}, ${span(by('uwork1'))})`);
        }
        if(!c.weekday||c.off){
          ok(by('wake').start===T('07:30')+lv&&by('wake').end-by('wake').start===40,`${tag}: weekend wake is not 07:30 + the ladder`);
          const mv=B.filter(b=>b.cat==='body')[0];
          ok(mv&&mv.end===720&&mv.end-mv.start===gymLen,`${tag}: weekend move block is not ${gymLen} min ending at 12:00 (${span(mv)})`);
        }
        const ppl=B.filter(b=>b.key==='people')[0];
        if(ppl) ok(ppl.end-ppl.start>=15||ppl.items.length>0,`${tag}: people time under 15 min (${span(ppl)})`);
      }
    }
  }
}
console.log(`${days} days at tuned values, ${checks} checks, ${fails} fails`);
for(const m of seen.values()) console.log('  FAIL',m);
process.exitCode=fails?1:0;
