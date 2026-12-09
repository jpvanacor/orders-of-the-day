// Shared test setup: a clock that can be moved (window.__setNow), saved settings, and mocked Android plugins that record calls.
module.exports=async function(ctx,at,opts){
  // the app's update check must not hit GitHub from the tests
  await ctx.route(/api\.github\.com/,r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
  return ctx.addInitScript(([target,opts])=>{
    const RealDate=Date;
    // the moved clock survives a reload of the page
    const kept=sessionStorage.getItem('shift');
    window.__shift=kept!==null?+kept:new RealDate(target).getTime()-RealDate.now();
    class FakeDate extends RealDate{constructor(...a){if(a.length===0) super(RealDate.now()+window.__shift); else super(...a);} static now(){return RealDate.now()+window.__shift;}}
    window.Date=FakeDate;
    window.__setNow=t=>{window.__shift=new RealDate(t).getTime()-RealDate.now();sessionStorage.setItem('shift',String(window.__shift));};
    if(!sessionStorage.getItem('seeded')){
      sessionStorage.setItem('seeded','1');
      localStorage.setItem('ood.settings.v1',JSON.stringify(Object.assign({officeDays:[3],overrides:{},dayMarks:{},notify:true,warn:true,water:false,alarm:true,alarmPractice:true,
        ladder:{level:0,prev:0,from:'',wins:0,last:'',hist:{}}},opts.settings||{})));
      if(opts.checks) localStorage.setItem('ood.checks.v1',JSON.stringify(opts.checks));
      if(opts.focusLog) localStorage.setItem('ood.focuslog.v1',JSON.stringify(opts.focusLog));
      if(opts.history) localStorage.setItem('ood.history.v1',JSON.stringify(opts.history));
    }
    if(opts.native===false) return;
    const st={enabled:true,practice:true,next:0,workAt:0,wakeLog:'',ringing:false,exact:true,fullScreen:true,notifications:true,camera:true};
    window.__sched=[];window.__wake=null;window.__live=[];window.__work=[];
    // what Android reports about the wake alarm and the still-up check; a test may change it and ask the app to look again
    window.__st=opts.wakeStatus?JSON.parse(JSON.stringify(opts.wakeStatus)):null;
    const plugins={
      LocalNotifications:{checkPermissions:async()=>({display:'granted'}),requestPermissions:async()=>({display:'granted'}),createChannel:async()=>{},
        getPending:async()=>({notifications:[]}),cancel:async()=>{},schedule:async o=>{window.__sched=o.notifications;return {notifications:[]};},addListener:async()=>({remove(){}})},
      WakeAlarm:{setSchedule:async o=>{window.__wake=o;return Object.assign({},st,window.__st||{},{next:o.times[0]||0});},status:async()=>Object.assign({},st,window.__st||{}),
        confirmUp:async()=>{window.__confirmed=(window.__confirmed||0)+1;if(window.__st) window.__st.checkState='';return Object.assign({},st,window.__st||{});},setWorkAlarm:async o=>{window.__work.push(o.at);return st;},test:async()=>st,requestCamera:async()=>st,openSettings:async()=>{}},
      Screen:{keepOn:async o=>{(window.__screen=window.__screen||[]).push(!!o.on);return {on:o.on};}},OrdersWidget:{update:async o=>{window.__widget=o.blocks;return {};}}};
    if(opts.live!==false) plugins.OrdersLive={setPlan:async o=>{if(opts.liveFails) throw new Error('boom');window.__live.push(o);return {shown:!!o.enabled,exact:true,notifications:true};},test:async()=>{window.__liveTests=(window.__liveTests||0)+1;return {shown:!opts.liveHidden};},
      takeDone:async()=>({items:window.__pendingDone.splice(0)}),addListener:(ev,cb)=>{window.__liveListeners.push(cb);return Promise.resolve({remove(){}});}};
    window.__pendingDone=(opts.pendingDone||[]).slice();window.__liveListeners=[];
    window.__pressDone=(ref,at)=>{window.__pendingDone.push({ref:ref,at:at});window.__liveListeners.forEach(f=>f({}));};
    plugins.OrdersBackup={save:async o=>{if(opts.backupCancel) return {saved:false};window.__bk=o;sessionStorage.setItem('bk',o.text);return {saved:true,name:o.name};},
      open:async()=>{const t=opts.backupText!=null?opts.backupText:sessionStorage.getItem('bk');return t==null?{picked:false}:{picked:true,name:'orders-backup.json',text:t};}};
    // the other apps on the phone, and which one the page asked to open
    window.__opened=[];
    plugins.OrdersApps={has:async()=>({installed:opts.apps||[]}),open:async o=>{if(!(opts.apps||[]).includes(o.pkg)) throw new Error('That app is not on this phone');window.__opened.push(o.pkg);return {};}};
    // the hours handed to Curfew, newest last; an older app has no such plugin
    window.__plan=[];
    if(opts.plan!==false) plugins.OrdersPlan={setWindows:async o=>{if(opts.planFails) throw new Error('boom');window.__plan.push(o.data);return {at:Date.now()};}};
    window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android',Plugins:plugins,registerPlugin:n=>plugins[n]||null};
  },[at,opts||{}]);
};
