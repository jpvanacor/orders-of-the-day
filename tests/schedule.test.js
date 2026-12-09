// Checks the day plans over two years, every ladder level, with and without office days, sick days, days off and urgent weeks.
const L=require('./load.js')(process.argv[2]);
const strictNew=process.argv[3]!=='old';
let fails=0,checks=0,days=0;
const seen=new Map();
function fail(msg){fails++;const k=msg.replace(/\d{4}-\d\d-\d\d/,'DATE').replace(/lv\d+/,'lvN');if(!seen.has(k)){seen.set(k,msg);}}
function ok(cond,msg){checks++;if(!cond) fail(msg);}
const t0=new Date(2026,10,1);
const marks={'2026-11-25':'sick','2026-12-02':'off','2026-12-09':'sick','2027-01-13':'off','2027-02-17':'normal'};
// The gym is picked for every other day of the two years. It only counts on office days, and only while it fits.
const gymPick={};for(let i=-2;i<740;i+=2) gymPick[L.ymd(L.addDays(t0,i))]=true;
const fitsGym=shift=>445+shift+65+15<=540;
for(const office of [[],[3],[1,3,5]]){
  for(let lv=0;lv<=60;lv+=5){
    const settings={officeDays:office,overrides:{},dayMarks:marks,alarm:true,urgent:{from:'2027-03-01',until:'2027-03-14'},gymPick:gymPick,
      ladder:{level:lv,prev:lv,from:'',wins:0,last:'',hist:{}}};
    for(let i=0;i<730;i+=(lv%15===0?1:7)){
      // R: the day as it is shown, in rounds. B: the same day with every stretch of work or study put back in one piece.
      const d=L.addDays(t0,i),c=L.dayContext(d,settings),R=L.dayBlocks(c),B=L.stretches(R),tag=`lv${lv} off[${office}] ${L.ymd(d)} dow${c.dow}`;
      days++;
      for(const X of [R,B]) for(let j=0;j<X.length;j++){
        const b=X[j];
        ok(b.key==='sleep'?b.end===b.start:b.end>b.start,`${tag}: block ${b.key} has no length`);
        if(j>0) ok(X[j-1].end===b.start,`${tag}: gap or overlap before ${b.key} (${L.fmtMin(X[j-1].end)} vs ${L.fmtMin(b.start)})`);
      }
      ok(new Set(R.map(b=>b.key)).size===R.length,`${tag}: two blocks share a key`);
      ok(B[B.length-1].key==='sleep',`${tag}: last block is not sleep`);
      // Tomorrow starts exactly at the "Wake at" time, and work nights get 8 hours from lights out.
      const n=L.dayContext(L.addDays(d,1),settings),NB=L.dayBlocks(n);
      ok(NB[0].start===L.toMin(c.nextWake),`${tag}: "Wake at ${c.nextWake}" but tomorrow starts ${L.fmtMin(NB[0].start)}`);
      const sl=B[B.length-1].start;
      if(!c.lateTomorrow&&!n.sick&&!c.sick) ok(NB[0].start+1440-sl===480,`${tag}: ${L.fmtMin(sl)} to ${L.fmtMin(NB[0].start)} is not 8 hours`);
      // The alarm block is tomorrow's first block.
      const wk=NB.filter(b=>b.key==='wake')[0];
      if(!n.sick) ok(wk&&wk.start===NB[0].start,`${tag}: tomorrow's wake block is not first`);
      // Ids are unique inside the day.
      const ids=B.flatMap(b=>b.items.map(x=>x.id));
      ok(new Set(ids).size===ids.length,`${tag}: duplicate item ids`);
      // Evening prep: one 30-min block the night before every study morning, never before a sick or urgent day.
      const preps=B.filter(b=>b.key==='prep'), expectPrep=!c.sick&&!n.sick&&!n.urgent;
      if(strictNew){
        ok(c.prepTomorrow===expectPrep,`${tag}: prepTomorrow flag wrong`);
        ok(preps.length===(expectPrep?1:0),`${tag}: ${preps.length} prep blocks, expected ${expectPrep?1:0}`);
        if(preps.length){
          const p=preps[0],wind=B.filter(b=>b.key==='wind')[0];
          ok(p.end-p.start===30&&p.cat==='study',`${tag}: prep block not 30 min of study`);
          ok(p.items.map(x=>x.id).join()==='prep.cards,prep.materials',`${tag}: prep items wrong`);
          ok(p.start>=16*60&&wind&&p.end<=wind.start,`${tag}: prep not in the evening before the wind-down`);
        }
        const ppl=B.filter(b=>b.key==='people')[0];
        if(ppl) ok(ppl.end-ppl.start>=25,`${tag}: people time under 25 min`);
        if(c.weekday&&!c.urgent&&!c.off&&!c.office&&c.dow!==5&&!c.sick){
          const s2=B.filter(b=>b.key==='study2')[0];
          ok(s2&&s2.start===20*60+20&&s2.end-s2.start===(expectPrep?30:60),`${tag}: evening study not ${expectPrep?30:60} min from 20:20`);
          if(expectPrep) ok(preps[0].start===s2.end,`${tag}: prep does not follow the evening study`);
        }
        if(c.dow===0&&!c.sick){
          // The weekly reset is two blocks: an hour of cooking, then half an hour with the week.
          const wk=B.filter(b=>b.key==='weekly')[0],ck=B.filter(b=>b.key==='cook')[0];
          ok(wk&&ck&&ck.end-ck.start===60&&wk.start===ck.end&&wk.end-wk.start===30,`${tag}: weekly reset is not 60 min of cooking and 30 of review`);
          ok(ck.items.map(x=>x.id).join()==='cook.cook,cook.beef'&&wk.items.slice(0,5).map(x=>x.id).join()==='weekly.journal,weekly.score,weekly.money,weekly.plan,weekly.recycling',`${tag}: the weekly reset lost an item`);
          if(expectPrep) ok(preps[0].start===18*60&&wk.end===18*60,`${tag}: Sunday prep not 18:00 after the weekly reset`);
        }
      }
      if(c.sick) continue;
      // Snacks: three of them, each inside a block.
      ok(['snack.am','snack.pm','snack.eve'].every(s=>ids.includes(s)),`${tag}: a snack is missing`);
      if(!strictNew) continue;
      const by=k=>B.filter(b=>b.key===k)[0];
      const gymB=B.filter(b=>b.items.some(x=>/\.session$/.test(x.id)))[0];
      // The gym: an order on weekdays at home and weekday days off. On an office day only when it was picked for that day
      // and still fits before 09:00. Never an urgent workday, a sick day or the weekend's own choice.
      const choice=d2=>d2.weekday&&!d2.off&&!d2.sick&&!d2.urgent&&d2.office&&fitsGym(d2.shift),picked=d2=>!!gymPick[d2.key];
      const hasGym=d2=>!d2.sick&&d2.weekday&&(d2.off||(!d2.urgent&&(!d2.office||(choice(d2)&&picked(d2)))));
      const gymToday=hasGym(c);
      ok(!!gymB===gymToday,`${tag}: ${gymB?'a':'no'} gym block, expected ${gymToday?'one':'none'}`);
      ok(ids.includes('shower.post')===(gymToday&&!c.off),`${tag}: the post-workout snack does not go with the morning workout`);
      ok(c.gymChoice===choice(c)&&c.gymPick===picked(c),`${tag}: gymChoice ${c.gymChoice} or gymPick ${c.gymPick} is wrong`);
      // The one block that is the user's pick: only on an office morning with the choice, and it says which way it went.
      const pk=B.filter(b=>b.pick);
      ok(R.filter(b=>b.pick).every(b=>b.pick===pk[0].pick),`${tag}: the rounds of the pick block disagree`);
      ok(pk.length===(choice(c)?1:0)&&(!pk.length||pk[0].pick===(picked(c)?'gym':'study')),`${tag}: the pick block is wrong (${pk.map(b=>b.key+':'+b.pick)})`);
      // The night before says whether to pack the gym bag: yes, no, or in case you train.
      const gymTomorrow=hasGym(n),clothes=B.flatMap(b=>b.items).filter(x=>x.id==='wind.clothes')[0];
      ok(c.trainTomorrow===gymTomorrow,`${tag}: trainTomorrow is ${c.trainTomorrow}, tomorrow ${gymTomorrow?'has':'has no'} gym`);
      ok(clothes&&clothes.text===(gymTomorrow?"Lay out tomorrow's clothes and gym bag":choice(n)?"Lay out tomorrow's clothes, and the gym bag in case you train":"Lay out tomorrow's clothes"),`${tag}: "${clothes&&clothes.text}" the night before a day ${gymTomorrow?'with':choice(n)?'that may have':'without'} gym`);
      if(c.weekday&&!c.urgent&&!c.off){
        ok(by('wake').end-by('wake').start===20,`${tag}: wake block is not 20 min`);
        ok(by('breakfast').end-by('breakfast').start===20,`${tag}: breakfast is not 20 min`);
        if(c.office){
          const cm=by('commute'),sh=by('shower'),st=by('study'),bf=by('breakfast').end;
          ok(cm&&cm.start===540,`${tag}: commute not at 09:00`);
          ok(c.shift===lv&&by('wake').start===405+lv,`${tag}: office weekday shift ${c.shift} is not the ladder ${lv}`);
          if(gymToday){
            // Picked: the gym right after breakfast, then the shower and the snack, out the door at 09:00. No study that morning.
            ok(gymB.key==='early'&&gymB.pick==='gym'&&gymB.start===bf&&gymB.end-gymB.start===65&&/^Your pick for this office day\. /.test(gymB.detail),`${tag}: the picked gym is not 65 min after breakfast`);
            const back=gymB.items.filter(x=>/\.back$/.test(x.id))[0];
            ok(back&&back.at===gymB.end-10&&back.alert==='Leave the gym',`${tag}: the picked gym has no leave alert`);
            ok(sh&&sh.start===gymB.end&&sh.end===540&&sh.end-sh.start>=15&&sh.title==='Shower and snack'&&/Leave at 09:00\.$/.test(sh.detail),`${tag}: no 15 minutes or more to shower after the picked gym`);
            ok(!st,`${tag}: a study block on a gym morning at the office`);
          } else {
            // Not picked (or no room for it): study from breakfast to 08:30 when 15 minutes or more are left, then shower and out at 09:00.
            ok(!B.some(b=>b.cat==='body'),`${tag}: an office morning has a workout nobody picked`);
            ok(sh&&sh.end===540&&sh.end-sh.start>=30&&sh.title==='Shower and get ready',`${tag}: no half hour or more to shower and leave at 09:00`);
            if(510-bf>=15) ok(st&&st.start===bf&&st.end===510&&sh.start===510&&st.cat==='study'&&st.items.map(x=>x.id).join()===(510-bf>=40?'study.phone,study.anki,study.2.done':'study.phone,study.anki')&&(choice(c)?st.pick==='study'&&/^Or the gym, if you pick it\. /.test(st.detail):!st.pick&&/^No room for the gym this morning\. /.test(st.detail)),`${tag}: office study is not breakfast to 08:30, or says the wrong thing about the gym: ${st&&st.detail}`);
            else ok(!st&&sh.start===bf,`${tag}: an office study block under 15 min`);
          }
        } else {
          ok(gymB&&gymB.end-gymB.start===65,`${tag}: gym block is not 65 min`);
          ok(gymB&&gymB.start===by('breakfast').end,`${tag}: gym does not follow breakfast`);
          const back=gymB&&gymB.items.filter(x=>/\.back$/.test(x.id))[0];
          ok(back&&back.at===gymB.end-10&&back.alert==='Leave the gym',`${tag}: no leave alert 10 min before the gym block ends`);
          ok(by('shower').start===gymB.end,`${tag}: shower does not follow the gym`);
          const st=by('study');
          ok(st&&st.end===600&&st.end-st.start>=15,`${tag}: home study is missing or under 15 min`);
          ok(c.shift===lv,`${tag}: home weekday shift ${c.shift} is not the ladder ${lv}`);
        }
      }
      if(c.weekday&&c.urgent&&!c.off){
        ok(by('wake').end-by('wake').start===20&&by('breakfast').end-by('breakfast').start===20,`${tag}: urgent wake/breakfast not 20+20`);
        ok(by('uwork1').end-by('uwork1').start>=35,`${tag}: urgent first work block under 35 min`);
      }
      if(!c.weekday||c.off){
        ok(by('wake').end-by('wake').start===40,`${tag}: weekend wake block is not 40 min`);
        const mv=B.filter(b=>b.cat==='body')[0];
        ok(mv&&mv.start===L.toMin('10:55')&&mv.end===720,`${tag}: weekend move block is not 10:55-12:00`);
        if(c.weekday&&c.off) ok(gymB&&gymB.items.some(x=>x.alert==='Leave the gym'&&x.at===710),`${tag}: holiday gym has no leave alert at 11:50`);
        if(!c.weekday) ok(!B.some(b=>b.items.some(x=>x.alert)),`${tag}: weekend gym-or-walk has a leave alert`);
      }
    }
  }
}
const s=L.weekScore(new Date(2026,10,18,12,0),{officeDays:[3],overrides:{},dayMarks:{},alarm:true,ladder:{level:30,prev:30,from:'',wins:0,last:'',hist:{}}},{'2026-11-16':['early.go','early.session','early.back']});
ok(s.train.plan===2&&s.train.done===1,'weekScore training count by Wednesday noon, with Wednesday at the office: '+JSON.stringify(s.train));
// the same week with the alarm at the goal and the gym picked for that Wednesday: three planned
const s2=L.weekScore(new Date(2026,10,18,12,0),{officeDays:[3],overrides:{},dayMarks:{},alarm:true,gymPick:{'2026-11-18':true},ladder:{level:0,prev:0,from:'',wins:0,last:'',hist:{}}},{'2026-11-16':['early.go','early.session','early.back'],'2026-11-18':['early.session']});
ok(s2.train.plan===3&&s2.train.done===2,'and with the gym picked for that Wednesday: '+JSON.stringify(s2.train));

// The week score: Tuesday 1 December 2026, 15:00, home days, at the 06:45 goal.
{
  const st={officeDays:[],overrides:{},dayMarks:{},alarm:true,ladder:{level:0,prev:0,from:'',wins:0,last:'',hist:{}}},at=(d,h,m)=>new Date(2026,11,d,h,m).getTime();
  const now=new Date(2026,11,1,15,0);
  // Monday: study 08:45-10:00 (75), evening study 20:20-20:50 (30), prep 20:50-21:20 (30). Tuesday so far: study 08:45-10:00 (75).
  let w=L.weekScore(now,st,{},{});
  ok(w.study.plan===75+30+30+75&&w.study.done===0,'study planned so far is 3h30, none focused: '+JSON.stringify(w.study));
  ok(w.snacks.plan===3+1&&w.snacks.done===0,'snacks due so far: 3 on Monday, 1 on Tuesday: '+JSON.stringify(w.snacks));
  ok(!w.skipped.some(x=>x[0]==='Work'),'Work is not "skipped" for an unticked snack: '+JSON.stringify(w.skipped));
  ok(!w.skipped.some(x=>x[0]==='Snacks')&&w.skipped.length===3&&w.skipped.every(x=>x[1]>=1),'missed snacks stay in their own count, the list names three blocks: '+JSON.stringify(w.skipped));
  // focus sessions: 50 min of study on Monday, 25 on Tuesday, one in a work block (not study), one still running
  const log={'2026-11-30':[{s:at(0,8,45),e:at(0,9,35),c:'study',d:1},{s:1,e:60001,c:'work',d:1}],
    '2026-12-01':[{s:at(1,9,0),e:at(1,9,25),c:'study',d:0},{s:at(1,14,50),e:at(1,15,30),c:'study',d:0}]};
  w=L.weekScore(now,st,{},log);
  ok(w.study.done===50+25+10,'study counts focus minutes, only in study blocks, a running session up to now: '+w.study.done);
  // ticking the snack and a block's own list
  w=L.weekScore(now,st,{'2026-11-30':['snack.am','snack.pm','snack.eve','study.phone'],'2026-12-01':['snack.am']},log);
  ok(w.snacks.done===4&&w.snacks.plan===4,'ticked snacks count: '+JSON.stringify(w.snacks));
  ok(w.skipped.filter(x=>x[0]==='Study').every(x=>x[1]<=2),'a study block with one item ticked is not skipped: '+JSON.stringify(w.skipped));
  // a snack whose minute hasn't come is not due yet (16:00 on Tuesday, it is 15:00)
  ok(L.weekScore(new Date(2026,11,1,10,29),st,{},{}).snacks.plan===3&&L.weekScore(new Date(2026,11,1,10,30),st,{},{}).snacks.plan===4,'a snack is due from its own minute');
  // the gym's "leave" item has its own time too: an unticked one never makes the Gym block skipped by itself
  w=L.weekScore(now,st,{'2026-12-01':['early.go','early.session']},{});
  ok(!w.skipped.some(x=>x[0]==='Gym'&&x[1]>1),'a gym with its workout ticked is not skipped: '+JSON.stringify(w.skipped));
  // a damaged entry, one with no end, and one that starts after "now" count nothing
  ok(L.weekScore(now,st,{},{'2026-12-01':[null,{s:at(1,9,0),c:'study'},{s:at(1,16,0),e:at(1,16,30),c:'study'}]}).study.done===0,'damaged and future focus entries count nothing');
  // the monthly backup order says where the button is
  const third=L.timeline(new Date(2026,11,20),st).filter(b=>b.key==='weekly')[0];
  ok(third&&third.items.some(i=>i.id==='weekly.obackup'&&/Plan tab, Settings, Backup/.test(i.text)),'the monthly backup order points to Plan, Settings, Backup');
}
// The week's blocks, for the history: [skipped, planned] per block that ended with a checklist of its own.
{
  const st={officeDays:[],overrides:{},dayMarks:{},alarm:true,ladder:{level:0,prev:0,from:'',wins:0,last:'',hist:{}}};
  const sun=new Date(2026,11,6,23,59,59);
  let w=L.weekScore(sun,st,{'2026-11-30':['study.phone','wake.scan'],'2026-12-01':['study.anki'],'2026-12-03':['snack.am']},{});
  // Study blocks in a week of home days: 5 mornings, 4 evenings (Mon-Thu), 2 on Saturday, 1 on Sunday
  // Counted: the block that opens each study morning (the cards, 7 of them) and the short evening study (Mon-Thu, 4).
  // The rounds on the document are not blocks one could drop from the plan, so they are not in this count.
  ok(w.blocks.Anki&&w.blocks.Anki[1]===7&&w.blocks.Anki[0]===5,'a full week has 7 card blocks, 5 skipped when 2 were ticked: '+JSON.stringify(w.blocks.Anki));
  ok(w.blocks.Study&&w.blocks.Study[1]===4&&w.blocks.Study[0]===4,'and 4 evening study blocks, none ticked: '+JSON.stringify(w.blocks.Study));
  ok(!Object.keys(w.blocks).some(k=>/^(Round|Study document)/.test(k)),'rounds are not counted as blocks to drop: '+Object.keys(w.blocks));
  ok(w.blocks["Today's prazos in SIM and eproc"]&&w.blocks["Today's prazos in SIM and eproc"][1]===5,'the prazos round is counted, once per workday: '+JSON.stringify(w.blocks["Today's prazos in SIM and eproc"]));
  ok(w.blocks['Wake up'][1]===7&&w.blocks['Wake up'][0]===6&&w.blocks.Work===undefined,'wake-ups 6 of 7 skipped: '+JSON.stringify(w.blocks['Wake up']));
  ok(w.skipped.length===3&&w.skipped.every(x=>w.blocks[x[0]][0]===x[1]),'the top three come from the same counts');
  // flags: 3 of the last 4 weeks, planned twice or more, skipped at least half the time
  const wk=(a,b,c)=>({blocks:{'House reset':a,'Study':b,'Weekly reset':c}});
  ok(L.weekFlags([wk([3,5],[1,12],[1,1]),wk([4,5],[2,12],[1,1])]).length===0,'two weeks are not enough to flag anything');
  let f=L.weekFlags([wk([3,5],[1,12],[1,1]),wk([4,5],[2,12],[1,1]),wk([1,5],[0,12],[1,1]),wk([5,5],[6,12],[0,1])]);
  ok(f.length===1&&f[0].name==='House reset'&&f[0].skipped===13&&f[0].planned===20,'skipped half or more in 3 of 4 weeks is flagged, with the totals: '+JSON.stringify(f));
  f=L.weekFlags([wk([2,5],[6,12],[1,1]),wk([4,5],[6,12],[1,1]),wk([1,5],[7,12],[1,1]),wk([5,5],[1,12],[1,1]),wk([5,5],[12,12],[1,1])]);
  ok(f.length===1&&f[0].name==='Study','only the last 4 weeks count, and a block planned once a week is never flagged: '+JSON.stringify(f));
  ok(L.weekFlags(null).length===0&&L.weekFlags([{},{},{blocks:null}]).length===0,'missing data flags nothing');
}
console.log(`${days} days, ${checks} checks, ${fails} fails`);
for(const m of seen.values()) console.log('  FAIL',m);
