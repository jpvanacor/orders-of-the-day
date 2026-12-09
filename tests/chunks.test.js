// Chunks: work and study are never one long block. Over two years of days: the size of every round, the breaks,
// the numbering, what each round asks for, the places, and what a name or a place given by the user may change.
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
  ok(get(B,'work1').title===L.PRAZOS&&!get(B,'work1').ask&&get(B,'work1').items.slice(0,2).map(i=>i.id).join()==='work1.sim,work1.eproc'&&/^Round 1\. Every prazo that ends today, in SIM and in eproc\./.test(get(B,'work1').detail),'round 1 is the day\'s prazos, with SIM and eproc to tick: '+get(B,'work1').detail);
  ok(B.filter(b=>b.cat==='work'&&b.key!=='work1').every(b=>b.ask&&b.name===''&&b.title==='Round '+b.round+': name it'&&b.detail.startsWith(L.ROUND?'Which expediente, and what will you deliver? One line.':'')&&b.items.some(i=>i.id===b.key+'.done')),'every other round asks for its name and has "Round done" to tick');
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
  ok(get(B,'uwork1').ask&&/^The task that matters most/.test(get(B,'uwork1').detail)&&get(B,'uwork1').items.map(i=>i.id).join()==='uwork1.phone,uwork1.done'&&get(B,'work1').title===L.PRAZOS&&get(B,'work1').round===3,'an urgent morning: the early rounds are named, the prazos are still the first round of the 09:45 work: '+show(B.filter(b=>b.cat==='work')));
  ok(get(B,'uwork1.2').items.map(i=>i.id).join()==='uwork1.2.done'&&!/matters most/.test(get(B,'uwork1.2').detail)&&!/Before messages/.test(get(B,'uwork1.2').detail)&&/Before messages and email\./.test(get(B,'uwork1').detail),'what opens the stretch (phone in the drawer, the hardest task, "before messages") is said in its first round only: '+get(B,'uwork1.2').detail);
  const us=plan(sat,urg),u2=us.filter(b=>b.group==='uwork2');
  ok(u2.map(b=>b.items.filter(i=>!/^snack/.test(i.id)).map(i=>i.id.split('.').pop()).join('+')).join()==='hang+done,done,done,left+done'&&/Stop at 18:00\.$/.test(u2[3].detail)&&u2.slice(0,3).every(b=>!/Stop at/.test(b.detail)),'an urgent Saturday afternoon: the laundry in the first round, "write down what\'s left" and the stop in the last: '+u2.map(b=>b.items.map(i=>i.id).join('+')).join(' | '));
  ok(/^One task to finish tonight/.test(get(B,'uwork3').detail)&&/Stop at 21:20\.$/.test(get(B,'uwork3').detail),'the last block of an urgent night asks for one task: '+get(B,'uwork3').detail);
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
  const wk=L.weekScore(new Date(2026,11,13,23,59),st,{'2026-12-10':['work2.2.done','work1.sim']},{});
  ok(wk.items.done===2&&!Object.keys(wk.blocks).some(k=>/^Round|^Study document/.test(k))&&wk.blocks[L.PRAZOS].join()==='4,5','a ticked round counts as a ticked item; only the prazos round is among the blocks: '+JSON.stringify(wk.blocks[L.PRAZOS]));
}

console.log('the names of the rounds');
{
  const st=base(),B0=plan(thu,st);
  st.rounds={'2026-12-10':{'work2.2':'  IC 00891.001.078/2021:  despacho\n de diligências ','work1':'not for the prazos round','nope':'x','work2.9':'no such round','work2.3':'','work2.4':'x'.repeat(200),'work2.5':'a|b'}};
  const B=plan(thu,st),r=get(B,'work2.2');
  ok(r.title==='IC 00891.001.078/2021: despacho de diligências'&&r.name===r.title&&r.ask&&/^Round 4\. Break at 14:50\.$/.test(r.detail),'a named round carries its name as its title (spaces tidied): '+r.title+' / '+r.detail);
  ok(get(B,'work1').title===L.PRAZOS&&get(B,'work2.3').title==='Round 5: name it'&&get(B,'work2.4').title.length===80&&get(B,'work2.5').title==='a b','the prazos round takes no name, an empty name is no name, a long one is cut at 80, a "|" never reaches the title');
  ok(times(B)===times(B0)&&B.map(b=>b.items.map(i=>i.id).join()).join(';')===B0.map(b=>b.items.map(i=>i.id).join()).join(';'),'a name changes no time and no checklist');
  ok(times(plan(L.addDays(thu,1),st))===times(plan(L.addDays(thu,1),base()))&&plan(L.addDays(thu,1),st).every(b=>!b.name),'and it stays on its day');
  ok(JSON.stringify(L.roundNames({rounds:{d:null,e:[1],f:{a:5,b:' ok '}}},'f'))==='{"b":"ok"}'&&JSON.stringify(L.roundNames({rounds:{d:null}},'d'))==='{}'&&JSON.stringify(L.roundNames(null,'d'))==='{}','damaged names are ignored');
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
let days=0,rounds=0,longest=0,over60=0,named=0;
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
        if(b.title===L.PRAZOS) ok(k==='work1'&&!b.ask&&!b.nostat,`${tag}: the prazos round is ${b.key}`);
        else ok(b.ask&&b.nostat&&b.round>0&&(events?true:b.items.some(x=>x.id===b.key+'.done')),`${tag}: work round ${b.key} does not ask for a name`);
      } else ok(!b.ask&&b.round==null,`${tag}: ${b.key} asks for a round name`);
    });
    // the plan stays on its 5-minute grid (an event or a wake ladder may be set to any minute; nothing else is)
    if(!events) ok(B.every(b=>b.start%5===0&&b.end%5===0),`${tag}: a block off the 5-minute grid: ${B.filter(b=>b.start%5||b.end%5).map(b=>b.key+' '+H(b.start)+'-'+H(b.end))}`);
    // the rounds of a day are numbered in order; without an event, from 1 with none missing
    const nums=B.filter(b=>b.cat==='work'&&!/~$/.test(b.key)).map(b=>b.round);
    ok(nums.every((n,j)=>j===0||n>nums[j-1])&&(events||nums.every((n,j)=>n===j+1)),`${tag}: rounds numbered ${nums}`);
    ok(B.filter(b=>b.title===L.PRAZOS&&!/~$/.test(b.key)).length<=1&&B.filter(b=>b.title==='Anki: true or false cards'&&!/~$/.test(b.key)).length<=1,`${tag}: the prazos or the cards come twice`);
    if(!events){
      // the prazos open the working day of every weekday that is worked
      const w1=B.filter(b=>b.key==='work1')[0];
      ok(!!w1===(c.weekday&&!c.off&&!c.sick)&&(!w1||w1.title===L.PRAZOS),`${tag}: the prazos round is ${w1?'there':'missing'}`);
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
    // a name or a place given to any round never moves anything
    if(i%5===0){
      const ws=B.filter(b=>b.ask);
      if(ws.length){
        const w=ws[Math.floor(rnd()*ws.length)],st2=Object.assign({},st,{rounds:{[key]:{[w.key.replace(/~+$/,'')]:'PP 01542.000.794/2026: prorrogação'}},where:{[key]:[[w.start,'Coffee shop']]}});
        const B2=L.dayBlocks(L.dayContext(d,st2)),w2=B2.filter(b=>b.key===w.key)[0];
        named++;
        ok(times(B2)===times(B)&&w2.title==='PP 01542.000.794/2026: prorrogação'&&w2.place==='Coffee shop'&&B2.filter(b=>b.title===w2.title).length===B2.filter(b=>b.key.replace(/~+$/,'')===w.key.replace(/~+$/,'')).length,`${tag}: naming ${w.key} changed the day`);
      }
    }
  }
}
console.log(`${days} days, ${rounds} rounds (${over60} longer than an hour, the longest ${longest} min), ${named} named, ${checks} checks, ${fails} fails`);
for(const m of seen.values()) console.log('  FAIL',m);
process.exitCode=fails?1:0;
