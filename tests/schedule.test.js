// Checks the day plans over two years, every ladder level, with and without office days, sick days, days off and urgent weeks.
const L=require('./load.js')(process.argv[2]);
const strictNew=process.argv[3]!=='old';
let fails=0,checks=0,days=0;
const seen=new Map();
function fail(msg){fails++;const k=msg.replace(/\d{4}-\d\d-\d\d/,'DATE').replace(/lv\d+/,'lvN');if(!seen.has(k)){seen.set(k,msg);}}
function ok(cond,msg){checks++;if(!cond) fail(msg);}
const t0=new Date(2026,10,1);
const marks={'2026-11-25':'sick','2026-12-02':'off','2026-12-09':'sick','2027-01-13':'off','2027-02-17':'normal'};
for(const office of [[],[3],[1,3,5]]){
  for(let lv=0;lv<=60;lv+=5){
    const settings={officeDays:office,overrides:{},dayMarks:marks,alarm:true,urgent:{from:'2027-03-01',until:'2027-03-14'},
      ladder:{level:lv,prev:lv,from:'',wins:0,last:'',hist:{}}};
    for(let i=0;i<730;i+=(lv%15===0?1:7)){
      const d=L.addDays(t0,i),c=L.dayContext(d,settings),B=L.dayBlocks(c),tag=`lv${lv} off[${office}] ${L.ymd(d)} dow${c.dow}`;
      days++;
      for(let j=0;j<B.length;j++){
        const b=B[j];
        ok(b.key==='sleep'?b.end===b.start:b.end>b.start,`${tag}: block ${b.key} has no length`);
        if(j>0) ok(B[j-1].end===b.start,`${tag}: gap or overlap before ${b.key} (${L.fmtMin(B[j-1].end)} vs ${L.fmtMin(b.start)})`);
      }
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
          const wk=B.filter(b=>b.key==='weekly')[0];
          ok(wk&&wk.end-wk.start===90,`${tag}: weekly reset not 90 min`);
          if(expectPrep) ok(preps[0].start===18*60&&wk.end===18*60,`${tag}: Sunday prep not 18:00 after the weekly reset`);
        }
      }
      if(c.sick) continue;
      // Snacks: three of them, each inside a block.
      ok(['snack.am','snack.pm','snack.eve'].every(s=>ids.includes(s)),`${tag}: a snack is missing`);
      if(!strictNew) continue;
      const by=k=>B.filter(b=>b.key===k)[0];
      const gymB=B.filter(b=>b.items.some(x=>/\.session$/.test(x.id)))[0];
      if(c.weekday&&!c.urgent&&!c.off){
        ok(by('wake').end-by('wake').start===20,`${tag}: wake block is not 20 min`);
        ok(by('breakfast').end-by('breakfast').start===20,`${tag}: breakfast is not 20 min`);
        ok(gymB&&gymB.end-gymB.start===65,`${tag}: gym block is not 65 min`);
        ok(gymB&&gymB.start===by('breakfast').end,`${tag}: gym does not follow breakfast`);
        const back=gymB&&gymB.items.filter(x=>/\.back$/.test(x.id))[0];
        ok(back&&back.at===gymB.end-10&&back.alert==='Leave the gym',`${tag}: no leave alert 10 min before the gym block ends`);
        ok(by('shower').start===gymB.end,`${tag}: shower does not follow the gym`);
        if(c.office){
          const cm=by('commute');
          ok(cm&&cm.start===540,`${tag}: commute not at 09:00`);
          ok(by('shower').end<=540,`${tag}: shower runs past 09:00`);
          ok(c.shift<=15,`${tag}: office alarm later than 07:00`);
          const st=by('study');
          if(st) ok(st.end-st.start>=10,`${tag}: office study under 10 min`);
        } else {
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
ok(s.train.plan===3&&s.train.done===1,'weekScore training count '+JSON.stringify(s.train));
console.log(`${days} days, ${checks} checks, ${fails} fails`);
for(const m of seen.values()) console.log('  FAIL',m);
