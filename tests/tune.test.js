// Tuning: the wake goal, the gym trip, the workout and the prep length set by the user. Fixed cases, then every kind of day at the extremes.
const L=require('./load.js')(process.argv[2]);
let fails=0,checks=0;const seen=new Map();
function ok(c,m){checks++;if(!c){fails++;const k=m.replace(/\d{4}-\d\d-\d\d/g,'DATE').replace(/lv\d+/,'lvN');if(!seen.has(k)) seen.set(k,m);}}
const T=L.toMin,H=L.hm;
const base=(tune,lv,office)=>({officeDays:office||[3],overrides:{},dayMarks:{},alarm:true,tune:tune,ladder:{level:lv||0,prev:lv||0,from:'',wins:0,last:'',hist:{}}});
const mon=new Date(2026,10,30),tue=new Date(2026,11,1),wed=new Date(2026,11,2),thu=new Date(2026,11,3),sat=new Date(2026,11,5),sun=new Date(2026,11,6);
// The fixed cases below look at the stretches of the day (a morning of study in one piece), not at its rounds.
const plan=(d,st)=>L.stretches(L.dayBlocks(L.dayContext(d,st)));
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
  // on an office day the gym is a pick: with nothing picked, the gym's numbers don't move the morning
  B=plan(wed,st);
  ok(get(B,'wake').start===T('06:45')&&!get(B,'early')&&span(get(B,'study'))==='07:25-08:30'&&span(get(B,'shower'))==='08:30-09:00'&&get(B,'commute').start===T('09:00'),'an office day stays as it is with a longer gym: '+span(get(B,'wake'))+', study '+span(get(B,'study')));
  ok(/No snooze\.$/.test(get(B,'wake').detail),'and has nothing to explain: '+get(B,'wake').detail);
  M=plan(tue,st);
  ok(M[M.length-1].start===T('22:45')&&!/gym bag/.test(get(M,'wind').items[2].text),'Tuesday\'s lights out follows Wednesday\'s 06:45, and no gym bag is laid out: '+H(M[M.length-1].start));
  // an office morning has room for the whole ladder: the study gives up its time, down to none
  st=base({trip:20,train:75},30);
  B=plan(wed,st);
  ok(get(B,'wake').start===T('07:15')&&span(get(B,'study'))==='07:55-08:30'&&/Ladder: 30 minutes after the 06:45 goal\.$/.test(get(B,'wake').detail),'ladder +30 on an office day: up at 07:15, study from 07:55: '+get(B,'wake').detail);
  B=plan(thu,st);
  ok(get(B,'wake').start===T('06:55')&&/Ladder: 30 minutes after the 06:45 goal, but this morning stops at 06:55, the latest the plan allows\.$/.test(get(B,'wake').detail),'while the home day next to it stops at 06:55 to fit the longest gym: '+get(B,'wake').detail);
  B=plan(wed,base(null,60));
  ok(get(B,'wake').start===T('07:45')&&!get(B,'study')&&span(get(B,'shower'))==='08:25-09:00','ladder +60 on an office day: up at 07:45, no study, 35 minutes to shower and leave: '+span(get(B,'shower')));
  B=plan(wed,base({wake:T('07:15')},60));
  ok(get(B,'wake').start===T('07:45')&&/Ladder: 60 minutes after the 07:15 goal, but office days stop at 07:45 so you leave at 09:00\.$/.test(get(B,'wake').detail),'and past 07:45 it says why: '+get(B,'wake').detail);
  // the gym picked for an office day: it follows the numbers, and needs room before 09:00
  st=base();st.gymPick={'2026-12-02':true};
  B=plan(wed,st);
  ok(span(get(B,'early'))==='07:25-08:30'&&get(B,'early').pick==='gym'&&span(get(B,'shower'))==='08:30-09:00'&&get(B,'shower').title==='Shower and snack'&&!get(B,'study'),'the gym picked for Wednesday: gym 07:25-08:30, shower and snack to 09:00: '+span(get(B,'early')));
  ok(get(plan(tue,st),'wind').items[2].text==="Lay out tomorrow's clothes and gym bag"&&get(plan(tue,base()),'wind').items[2].text==="Lay out tomorrow's clothes, and the gym bag in case you train",'the night before: the gym bag for sure once it is picked, "in case you train" before that');
  st=base({trip:5,train:30},30);st.gymPick={'2026-12-02':true};
  B=plan(wed,st);
  ok(get(B,'wake').start===T('07:15')&&span(get(B,'early'))==='07:55-08:35'&&span(get(B,'shower'))==='08:35-09:00','a 40-minute gym still fits an office morning that starts at 07:15: '+span(get(B,'early')));
  st=base({trip:20,train:75});st.gymPick={'2026-12-02':true};
  B=plan(wed,st);
  ok(!get(B,'early')&&span(get(B,'study'))==='07:25-08:30'&&!get(B,'study').pick&&/^No room for the gym this morning\. /.test(get(B,'study').detail)&&get(plan(tue,st),'wind').items[2].text==="Lay out tomorrow's clothes",'the longest gym (115 min) never fits an office morning: the pick does nothing, and the app says so: '+get(B,'study').detail);
  B=plan(tue,base({trip:5,train:30}));
  ok(span(get(B,'early'))==='07:25-08:05'&&span(get(B,'study'))==='08:20-10:00','and gives a home morning 25 more minutes of study');
  // the prep
  st=base({prep:45});
  B=plan(tue,st);
  ok(get(B,'prep')&&get(B,'prep').end-get(B,'prep').start===45,'prep 45: the evening block is 45 minutes: '+span(get(B,'prep')));
  B=plan(sun,st);
  ok(span(get(B,'cook'))==='16:15-17:15'&&span(get(B,'weekly'))==='17:15-17:45'&&span(get(B,'prep'))==='17:45-18:30'&&get(B,'call').start===T('18:30'),'Sunday: the weekly reset (cooking, then the review) moves up so the prep still ends at 18:30: '+span(get(B,'cook'))+' '+span(get(B,'weekly')));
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
// (mulberry32: 32-bit integer steps with Math.imul, so it does not lose precision and fall into a short loop)
let seed=7;const rnd=()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};
let days=0;
// the gym is picked for every other day: it only counts on office days, and only while it fits before 09:00
const gymPick={};for(let i=-2;i<740;i+=2) gymPick[L.ymd(L.addDays(new Date(2026,10,1),i))]=true;
for(const tune of tunes){
  const tn=L.tuneOf({tune}),gymLen=tn.trip*2+tn.train,G=gymLen-65,g=tn.wake-405;
  for(const office of [[],[3],[1,3,5]]){
    for(const lv of [0,15,30,60]){
      const st={officeDays:office,overrides:{},dayMarks:marks,alarm:true,tune,gymPick,urgent:{from:'2027-03-01',until:'2027-03-14'},ladder:{level:lv,prev:lv,from:'',wins:0,last:'',hist:{}}};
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
        // by(): a block of the day with every stretch of work or study put back in one piece
        const S=L.stretches(B),by=k=>S.filter(b=>b.key===k)[0],preps=B.filter(b=>b.key==='prep');
        ok(preps.length<=1&&preps.every(p=>p.end-p.start>=15&&p.end-p.start<tn.prep+15&&p.cat==='study'),`${tag}: prep block wrong (${preps.map(span)})`);
        if(preps.length&&!st.workEnd&&!c.urgent&&(!c.weekday||c.off)) ok(preps[0].end-preps[0].start===tn.prep,`${tag}: prep is ${preps[0].end-preps[0].start} min, set to ${tn.prep}`);
        const gymB=B.filter(b=>b.items.some(x=>/\.session$/.test(x.id)))[0];
        if(c.weekday&&!c.urgent&&!c.off){
          ok(by('wake').end-by('wake').start===20&&by('breakfast').end-by('breakfast').start===20,`${tag}: wake or breakfast is not 20 min`);
          // an office day has no gym, so only the 07:45 limit holds its morning; a home day also has to fit the gym
          const want=c.office?Math.min(g+lv,60):Math.min(g+lv,60,60-G);
          ok(c.shift===want&&by('wake').start===405+want,`${tag}: the morning sits at ${c.shift}, expected ${want}`);
          if(c.office){
            const so=by('study'),sw=by('shower'),bf=by('breakfast').end,fits=bf+gymLen+15<=540,picked=!!gymPick[key];
            ok(c.gymChoice===fits&&c.gymPick===picked,`${tag}: gymChoice ${c.gymChoice}, expected ${fits}`);
            ok(by('commute')&&by('commute').start===540&&sw&&sw.end===540,`${tag}: the office morning does not end at 09:00 (${span(sw)})`);
            if(fits&&picked){
              ok(gymB&&gymB.pick==='gym'&&gymB.start===bf&&gymB.end-gymB.start===gymLen&&sw.start===gymB.end&&sw.end-sw.start>=15&&!so,`${tag}: the picked gym is not ${gymLen} min after breakfast with 15 min or more to shower (${span(gymB)}, ${span(sw)})`);
              const back=gymB.items.filter(x=>/\.back$/.test(x.id))[0];
              ok(tn.trip?!!(back&&back.at===gymB.end-tn.trip&&back.alert==='Leave the gym'):!back&&gymB.items.length===2,`${tag}: the picked gym's leave alert is not ${tn.trip} min before it ends`);
            } else {
              ok(!gymB&&!B.some(b=>b.cat==='body'),`${tag}: an office morning has a workout nobody picked, or one that does not fit`);
              ok(sw.end-sw.start>=30,`${tag}: under 30 minutes to shower and leave (${span(sw)})`);
              if(510-bf>=15) ok(so&&so.start===bf&&so.end===510&&sw.start===510&&(so.pick==='study')===fits,`${tag}: office study is not breakfast to 08:30, or its pick flag is wrong (${span(so)})`);
              else ok(!so&&sw.start===bf,`${tag}: an office study block under 15 min`);
            }
          } else {
            ok(gymB&&gymB.end-gymB.start===gymLen&&gymB.start===by('breakfast').end,`${tag}: gym is not ${gymLen} min after breakfast (${span(gymB)})`);
            const back=gymB&&gymB.items.filter(x=>/\.back$/.test(x.id))[0];
            ok(tn.trip?!!(back&&back.at===gymB.end-tn.trip&&back.alert==='Leave the gym'):!back&&gymB.items.length===2,`${tag}: the leave alert is not ${tn.trip} min before the gym ends`);
            ok(by('shower').start===gymB.end,`${tag}: shower does not follow the gym`);
            const sh=by('study');ok(sh&&sh.end===600&&sh.end-sh.start>=15,`${tag}: home study is missing or under 15 min (${span(sh)})`);
          }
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
