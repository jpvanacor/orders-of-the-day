// Chunks: work and study are never one long block. Over two years of days: the size of every round, the breaks,
// the numbering, that a work round is a plain division with nothing to tick, the places, and that a place given by
// the user never moves a block.
const L=require('./load.js')(process.argv[2]);
let fails=0,checks=0;const seen=new Map();
function ok(c,m){checks++;if(!c){fails++;const k=m.replace(/\d{4}-\d\d-\d\d/g,'DATE').replace(/\d\d:\d\d/g,'HH:MM').replace(/lv\d+/,'lvN');if(!seen.has(k)) seen.set(k,m);}}
const T=L.toMin,H=L.hm,R=L.ROUND;
const base=()=>({officeDays:[3],overrides:{},dayMarks:{},alarm:true,ladder:{level:0,prev:0,from:'',wins:0,last:'',hist:{}}});
const plan=(d,st)=>L.dayBlocks(L.dayContext(d,st));
const get=(B,k)=>B.filter(b=>b.key===k)[0];
const show=B=>B.map(b=>b.key+' '+H(b.start)+'-'+H(b.end)).join(', ');
const times=B=>B.map(b=>b.key+':'+b.start+'-'+b.end).join(' ');
const thu=new Date(2026,11,10),wed=new Date(2026,11,9),sat=new Date(2026,11,12),sun=new Date(2026,11,13);

console.log('a home day, a day at the office, the weekend');
{
  let B=plan(thu,base());
  ok(times(B.filter(b=>b.cat==='study'&&b.key!=='prep'&&b.start<T('12:00')))==='study:525-550 study.2:550-600','the morning study is the cards (25 min), then the document: '+show(B.filter(b=>b.group==='study')));
  ok(get(B,'study').title==='Anki: true or false cards'&&get(B,'study').items.map(i=>i.id).join()==='study.phone,study.anki'&&/^Study document/.test(get(B,'study.2').title)&&get(B,'study.2').items.map(i=>i.id).join()==='study.2.done','the cards keep the checklist, the document round closes with "Round done"');
  ok(times(B.filter(b=>b.cat==='work'))==='work1:600-660 work1.2:660-710 work2:780-840 work2.2:840-900 work2.3:900-960 work2.4:960-1020 work2.5:1020-1080 work2.6:1080-1140','work is eight rounds on the hour: '+show(B.filter(b=>b.cat==='work')));
  ok(B.filter(b=>b.cat==='work').map(b=>b.round).join()==='1,2,3,4,5,6,7,8','numbered 1 to 8 through the day');
  ok(B.filter(b=>b.cat==='work').every(b=>b.title==='Work round '+b.round&&b.nostat&&b.ask===undefined&&b.name===undefined&&b.items.filter(i=>!/^snack/.test(i.id)).length===0),'every round is plain: "Work round N", no task of its own, nothing to tick: '+B.filter(b=>b.cat==='work').map(b=>b.title+' ['+b.items.map(i=>i.id)+']').join(', '));
  ok(B.filter(b=>b.cat==='work').map(b=>b.detail).join('|')==='Start the work timer when you sit down: the evening follows it. Break at 10:50.||Break at 13:50.|Break at 14:50.|Break at 15:50.|Break at 16:50.|Break at 17:50.|','a round says its break, and nothing else (the first one: to start the work timer): '+B.filter(b=>b.cat==='work').map(b=>b.detail).join(' | '));
  ok(B.filter(b=>b.cat==='work').map(b=>b.breakAt==null?'-':H(b.breakAt)).join()==='10:50,-,13:50,14:50,15:50,16:50,17:50,-','a break in the last 10 minutes of each round, not in the last one before lunch and before the end');
  ok(/Start the work timer when you sit down/.test(get(B,'work1').detail)&&B.filter(b=>/work timer/.test(b.detail)).length===1,'the first round says to start the work timer, and only it');
  ok(B.filter(b=>b.cat==='work'||b.cat==='study').every(b=>b.place==='Living room table')&&get(B,'breakfast').place==='Living room table'&&get(B,'lunch').place==='Living room table'&&get(B,'dinner').place==='Living room table'&&get(B,'defrost').place===''&&get(B,'shower').place===''&&get(B,'people').place==='','work, study and meals are at the table; the rest names no place');
  ok(/^Laptop closed while you eat/.test(get(B,'lunch').detail)&&get(B,'lunch').items[0].text==='Lunch at the table, laptop closed','lunch at home is at the same table, laptop closed');
  ok(get(B,'study2').title==='Study'&&get(B,'study2').end-get(B,'study2').start===30&&!get(B,'study2.2'),'the 30-minute evening study stays one block');
  B=plan(wed,base());
  ok(B.filter(b=>b.cat==='work').every(b=>b.place==='Office desk')&&B.filter(b=>b.cat==='study').every(b=>b.place==='Living room table')&&get(B,'lunch').place===''&&/^Away from the desk/.test(get(B,'lunch').detail)&&get(B,'dinner').place==='Living room table'&&get(B,'breakfast').place==='Living room table','an office day: work at the office desk, lunch names no place, breakfast, study and dinner at home');
  ok(times(B.filter(b=>b.group==='study'))==='study:445-470 study.2:470-510'&&B.filter(b=>b.group==='study').every(b=>b.pick==='study')&&/^Or the gym, if you pick it\. /.test(get(B,'study').detail),'the office morning: cards, then the document, both still "your pick": '+show(B.filter(b=>b.group==='study')));
  B=plan(sat,base());
  ok(times(B.filter(b=>b.group==='study'))==='study:490-520 study.2:520-565 study.3:565-610 study.4:610-655'&&B.filter(b=>b.group==='study').map(b=>b.breakAt==null?'-':H(b.breakAt)).join()==='-,09:15,10:00,-','Saturday morning: 30 minutes of cards, then three rounds of 45 on the document: '+show(B.filter(b=>b.group==='study')));
  ok(B.filter(b=>b.group==='study').slice(1).map(b=>b.title).join('|')==='Study document, round 1 of 3|Study document, round 2 of 3|Study document, round 3 of 3','the document rounds say which one they are');
  ok(times(B.filter(b=>b.group==='study2'))==='study2:960-1005 study2.2:1005-1050'&&/^Study document: continue/.test(get(B,'study2').title)&&B.filter(b=>b.title==='Anki: true or false cards').length===1,'the afternoon study continues the document, with no second round of cards');
  ok(times(B.filter(b=>b.start>=T('18:00')&&b.start<T('23:15')))==='free:1080-1170 dinner:1170-1215 people:1215-1395'&&get(B,'dinner').place===''&&get(B,'free').cat==='people'&&!get(B,'free').group&&!get(B,'people').group,'Saturday evening: dinner is its own block at 19:30, the rest stays open: '+show(B.filter(b=>b.start>=T('18:00'))));
  B=plan(sun,base());
  ok(times(B.filter(b=>b.start>=T('16:30')&&b.start<T('22:15')))==='cook:990-1050 weekly:1050-1080 prep:1080-1110 call:1110-1140 dinner:1140-1185 people:1185-1335'&&get(B,'dinner').place==='Living room table'&&get(B,'dinner').items.map(i=>i.id).join()==='dinner.dishes','Sunday: an hour of cooking, half an hour with the week, and dinner at 19:00 as its own block: '+show(B.filter(b=>b.start>=T('16:30'))));
  const off=base();off.dayMarks={'2026-12-10':'off'};B=plan(thu,off);
  ok(times(B.filter(b=>b.start>=T('18:00')&&b.start<T('22:15')))==='free:1080-1170 dinner:1170-1215 people:1215-1335'&&get(B,'dinner').items.map(i=>i.id).join()==='dinner.defrost,dinner.dishes','a day off: dinner at 19:30 with its checklist: '+show(B.filter(b=>b.start>=T('18:00'))));
  const urg=base();urg.urgent={from:'2026-12-07',until:'2026-12-13'};B=plan(thu,urg);
  ok(get(B,'uwork1').title==='Work round 1'&&get(B,'uwork1').detail==='Hardest task first. Before messages and email. Break at 08:15.'&&get(B,'uwork1').items.map(i=>i.id).join()==='uwork1.phone,uwork1.hard'&&get(B,'work1').title==='Work round 3','an urgent morning opens as it did before the rounds: the hardest task first, the phone in the drawer: '+get(B,'uwork1').detail+' ['+get(B,'uwork1').items.map(i=>i.id)+']');
  ok(get(B,'uwork1.2').items.length===0&&get(B,'uwork1.2').detail===''&&!B.filter(b=>b.cat==='work'&&b.key!=='uwork1').some(b=>/Hardest|Before messages/.test(b.detail)),'what opens the stretch is said in its first round only: "'+get(B,'uwork1.2').detail+'"');
  const us=plan(sat,urg),u2=us.filter(b=>b.group==='uwork2');
  ok(u2.map(b=>b.items.filter(i=>!/^snack/.test(i.id)).map(i=>i.id.split('.').pop()).join('+')).join()==='hang,,,left'&&/Stop at 18:00\.$/.test(u2[3].detail)&&u2.slice(0,3).every(b=>!/Stop at/.test(b.detail)),'an urgent Saturday afternoon: the laundry in the first round, "write down what\'s left" and the stop in the last: '+u2.map(b=>b.items.map(i=>i.id).join('+')).join(' | '));
  ok(get(B,'uwork3').detail==='One task, then stop at 21:20.'&&get(B,'uwork3').items.map(i=>i.id).join()==='uwork3.one','the last block of an urgent night: one task, then stop: '+get(B,'uwork3').detail);
}

console.log('the week score');
{
  // Saturday 12 December, 11:00: the morning's study ran 08:10-10:55 with two 10-minute breaks. A break is not study time.
  const st=base(),sat11=new Date(2026,11,12,11,0),fri=new Date(2026,11,11,23,59);
  const w=L.weekScore(sat11,st,{},{}),w0=L.weekScore(fri,st,{},{});
  ok(w.study.plan-w0.study.plan===165-20,'planned study leaves the breaks out: Saturday morning counts '+(w.study.plan-w0.study.plan)+' min of its 165');
  // in the middle of a break, the count stands still: 09:20 is 5 minutes into the 09:15 break
  const a=L.weekScore(new Date(2026,11,12,9,15),st,{},{}).study.plan,b=L.weekScore(new Date(2026,11,12,9,20),st,{},{}).study.plan,c=L.weekScore(new Date(2026,11,12,9,30),st,{},{}).study.plan;
  ok(b===a&&c===a+5,'during a break the planned study stands still, then goes on: '+[a,b,c]);
  // the rounds to name and the document rounds are in the checklist count, never in the blocks to drop
  const wk=L.weekScore(new Date(2026,11,13,23,59),st,{'2026-12-10':['study.2.done']},{}),wk0=L.weekScore(new Date(2026,11,13,23,59),st,{},{});
  ok(wk.items.done===1&&wk.items.all===wk0.items.all&&!Object.keys(wk.blocks).some(k=>/^Work round|^Study document/.test(k))&&wk.blocks.Work===undefined,'the work rounds add nothing to tick and are not among the blocks one could drop; a ticked document round counts as a ticked item: '+Object.keys(wk.blocks).join(', '));
}

console.log('an urgent week');
{
  // In an urgent week some rounds carry an item (the phone in the drawer, "write down what's left").
  // They are ticked and counted as items, but a round is still not a block one could drop from the plan.
  const st=base();st.urgent={from:'2026-12-07',until:'2026-12-13'};
  const w=L.weekScore(new Date(2026,11,13,23,59),st,{'2026-12-10':['uwork1.phone']},{});
  ok(w.items.done===1&&!Object.keys(w.blocks).some(k=>/^Work/.test(k)),'the rounds of an urgent week are not among the blocks to drop: '+Object.keys(w.blocks).join(', '));
}

console.log('no names');
{
  // Version 48 let the user name each round (settings.rounds). That is gone: whatever is still stored changes nothing.
  const st=base(),B0=plan(thu,st);
  st.rounds={'2026-12-10':{'work2.2':'IC 00891.001.078/2021: despacho','work1':'x'}};
  const B=plan(thu,st);
  ok(JSON.stringify(B)===JSON.stringify(B0)&&L.dayContext(thu,st).rounds===undefined,'names kept from version 48 change nothing in the plan');
}

console.log('the places');
{
  const st=base();
  st.where={'2026-12-10':[[T('13:00'),'Coffee shop']]};
  let B=plan(thu,st);
  ok(B.filter(b=>b.cat==='work'&&b.start<T('13:00')).every(b=>b.place==='Living room table')&&B.filter(b=>b.group==='work2').every(b=>b.place==='Coffee shop'),'"somewhere else" from 13:00 moves the afternoon\'s rounds, not the morning');
  ok(get(B,'lunch').place==='Living room table'&&get(B,'dinner').place==='Living room table'&&get(B,'study2').place==='Living room table'&&get(B,'prep').place==='Living room table','meals stay at home, and after dinner study is at home again');
  ok(times(B)===times(plan(thu,base())),'a place changes no time');
  st.where={'2026-12-10':[[T('08:00'),"Parents' house"]]};B=plan(thu,st);
  ok(get(B,'study').place==="Parents' house"&&get(B,'work1').place==="Parents' house"&&get(B,'work2.6').place==="Parents' house"&&get(B,'lunch').place==='Living room table'&&get(B,'defrost').place===''&&get(B,'breakfast').place==='Living room table','said in the morning, it moves the study and the whole working day; the meals keep saying the table: '+['study','work1','lunch','work2.6'].map(k=>k+' '+get(B,k).place).join(', '));
  st.where['2026-12-10']=[[T('15:00'),'Parents\' house'],[T('13:00'),'Coffee shop'],[T('20:20'),'Coffee shop'],['x','y'],[5000,'z'],[600,'']];
  B=plan(thu,st);
  ok(get(B,'work2').place==='Coffee shop'&&get(B,'work2.2').place==='Coffee shop'&&get(B,'work2.3').place==='Parents\' house'&&get(B,'work2.6').place==='Parents\' house'&&get(B,'study2').place==='Coffee shop'&&get(B,'work1').place==='Living room table','the latest place said counts, said again after dinner it holds there too, damaged entries are ignored');
  st.where={'2026-12-09':[[T('10:00'),'Parents\' house']]};
  B=plan(wed,st);
  ok(B.filter(b=>b.cat==='work').every(b=>b.place==='Parents\' house'),'on an office day it replaces the office desk');
  // "the table at home" and "the desk at the office" are kept as words, so a rename follows
  const w2=base();w2.where={'2026-12-10':[[T('13:00'),'@office'],[T('16:00'),'@home']]};w2.places={home:'Office room desk',office:'MP desk'};
  B=plan(thu,w2);
  ok(get(B,'work2').place==='MP desk'&&get(B,'work2.3').place==='MP desk'&&get(B,'work2.4').place==='Office room desk'&&get(B,'work1').place==='Office room desk','home and office said for a day follow the names of the places: '+B.filter(b=>b.cat==='work').map(b=>b.place).join(', '));
  const p=base();p.places={home:'  Office room desk ',office:'',read:'Sofa',away:['Café','café ','Café','','a','b','c','d','e','f','g']};
  B=plan(thu,p);
  ok(get(B,'work2').place==='Office room desk'&&get(B,'lunch').place==='Office room desk'&&plan(wed,p).filter(b=>b.cat==='work')[0].place==='Office desk'&&get(plan(sat,p),'reading').place==='Sofa'&&get(plan(sat,base()),'reading').place==='','the places can be renamed; a blank one falls back to the usual name; reading has a place once it is set');
  ok(L.placesOf(p).away.join()==='Café,café,a,b,c,d'&&L.placesOf({}).away.join()==='Coffee shop,Parents\' house'&&L.placesOf({places:{away:[]}}).away.length===0&&L.placesOf({places:{home:'a|b\nc'}}).home==='a b c','other places: no doubles, six at most, an empty list stays empty, no "|" or line break in a name');
}

console.log('two years of days');
let days=0,rounds=0,longest=0,over60=0,moved=0;
let seed=48;const rnd=()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};
const marks={'2026-11-25':'sick','2026-12-02':'off','2026-12-09':'sick','2027-01-13':'off'};
const FREE={people:1,sleep:1,event:1,body:1};
for(const office of [[],[3],[1,3,5]]) for(const lv of [0,10,25,45,60]) for(const variant of [0,1,2,3]){
  for(let i=0;i<730;i+=(variant?3:1)){
    const d=L.addDays(new Date(2026,10,1),i),key=L.ymd(d);
    const st={officeDays:office,overrides:{},dayMarks:marks,alarm:true,urgent:{from:'2027-03-01',until:'2027-03-14'},ladder:{level:lv,prev:lv,from:'',wins:0,last:'',hist:{}}};
    if(variant===1) st.workEnd={day:key,min:780+Math.floor(rnd()*110)*5};
    if(variant===2) st.tune={wake:[360,390,435][i%3],trip:[0,15,20][i%3],train:[30,60,75][i%3],prep:[15,45,60][i%3]};
    let events=false;
    if(variant===3){const s=420+Math.floor(rnd()*160)*5;st.events={[key]:[{id:'e',start:s,end:Math.min(1439,s+5+Math.floor(rnd()*30)*5),title:'E'}]};events=true;}
    const c=L.dayContext(d,st),B=L.dayBlocks(c),S=L.stretches(B),tag=`lv${lv} off[${office}] v${variant} ${key} dow${c.dow}`;
    days++;
    // what is a round and what is not
    B.forEach(b=>{
      const k=b.key.replace(/[.~].*$/,''),isRound=(b.cat==='work'||b.cat==='study')&&k!=='prep';
      ok(!!b.group===isRound&&(!b.group||b.group===k),`${tag}: ${b.key} ${b.group?'is':'is not'} part of a stretch (${b.cat})`);
      ok(typeof b.place==='string'&&(b.cat==='work'||b.cat==='study'?b.place!=='':true),`${tag}: ${b.key} has no place`);
      const len=b.end-b.start;
      if(isRound){
        rounds++;longest=Math.max(longest,len);if(len>60) over60++;
        ok(len<R.len+R.join,`${tag}: round ${b.key} is ${len} min`);
      } else ok(len<80||FREE[b.cat]||c.sick,`${tag}: ${b.key} (${b.cat}) is ${len} min and is not free time`);
      if(b.breakAt!=null) ok(b.group&&b.breakAt>b.start&&b.breakAt<b.end&&len>=R.rest,`${tag}: break of ${b.key}`);
      if(b.cat==='work'){
        ok(b.title==='Work round '+b.round&&b.round>0&&b.nostat&&b.ask===undefined&&b.name===undefined&&!b.items.some(x=>/\.done$/.test(x.id)),`${tag}: work round ${b.key} is not a plain round (${b.title})`);
      } else ok(b.round==null,`${tag}: ${b.key} has a round number`);
    });
    // the plan stays on its 5-minute grid (an event or a wake ladder may be set to any minute; nothing else is)
    if(!events) ok(B.every(b=>b.start%5===0&&b.end%5===0),`${tag}: a block off the 5-minute grid: ${B.filter(b=>b.start%5||b.end%5).map(b=>b.key+' '+H(b.start)+'-'+H(b.end))}`);
    // the rounds of a day are numbered in order; without an event, from 1 with none missing
    const nums=B.filter(b=>b.cat==='work'&&!/~$/.test(b.key)).map(b=>b.round);
    ok(nums.every((n,j)=>j===0||n>nums[j-1])&&(events||nums.every((n,j)=>n===j+1)),`${tag}: rounds numbered ${nums}`);
    ok(B.filter(b=>b.title==='Anki: true or false cards'&&!/~$/.test(b.key)).length<=1,`${tag}: the cards come twice`);
    if(!events){
      // on an ordinary day work has nothing to tick, as before the rounds (an urgent day keeps its few items)
      if(!c.urgent) ok(B.filter(b=>b.cat==='work').every(b=>b.items.every(x=>/^snack/.test(x.id))),`${tag}: a work round has something to tick`);
      // inside a stretch: rounds of an hour with their break, then a last one with none
      S.filter(b=>b.group).forEach(s=>{
        const rs=B.filter(b=>b.group===s.key&&b.start>=s.start&&b.end<=s.end),len=s.end-s.start;
        ok(rs.length>=1&&(len<80||rs.length>=2),`${tag}: the ${len}-minute stretch ${s.key} is ${rs.length} block`);
        rs.forEach((b,j)=>{
          const last=j===rs.length-1,l=b.end-b.start;
          if(last) ok(b.breakAt==null,`${tag}: the last round of ${s.key} has a break`);
          else if(l>=R.rest) ok(b.breakAt===b.end-R.brk,`${tag}: round ${b.key} has no break 10 minutes before its end`);
        });
        if(s.cat==='work') rs.forEach((b,j)=>{if(j<rs.length-1) ok(b.end-b.start===60&&b.start===s.start+60*j,`${tag}: work round ${b.key} is not an hour on the hour of its stretch`);});
      });
      // dinner is a block of its own on every day that is not a sick day
      ok(c.sick||B.filter(b=>b.key==='dinner').length===1,`${tag}: no dinner block`);
    }
    // the stretches hold exactly the time of their rounds
    const sum=X=>X.filter(b=>b.group).reduce((a,b)=>a+b.end-b.start,0);
    ok(sum(S)===sum(B)&&S.length<=B.length&&L.stretches(S).length===S.length,`${tag}: stretches lose or add time`);
    // a place given to any round never moves anything
    if(i%5===0){
      const ws=B.filter(b=>b.cat==='work');
      if(ws.length){
        const w=ws[Math.floor(rnd()*ws.length)],st2=Object.assign({},st,{where:{[key]:[[w.start,'Coffee shop']]}});
        const B2=L.dayBlocks(L.dayContext(d,st2)),w2=B2.filter(b=>b.key===w.key)[0];
        moved++;
        ok(times(B2)===times(B)&&w2.title===w.title&&w2.place==='Coffee shop',`${tag}: a place for ${w.key} changed the day`);
      }
    }
  }
}
console.log(`${days} days, ${rounds} rounds (${over60} longer than an hour, the longest ${longest} min), ${moved} given another place, ${checks} checks, ${fails} fails`);
for(const m of seen.values()) console.log('  FAIL',m);
process.exitCode=fails?1:0;
