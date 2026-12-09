// Loads <script id="logic"> from index.html into a sandbox and returns it.
const fs=require('fs'),vm=require('vm');
module.exports=function load(file){
  const html=fs.readFileSync(file||process.env.APP_HTML||require('path').join(__dirname,'..','index.html'),'utf8');
  const m=html.match(/<script id="logic">([\s\S]*?)<\/script>/);
  if(!m) throw new Error('no logic script');
  const ctx={console};
  vm.createContext(ctx);
  vm.runInContext(m[1]+'\n;this.__api={dayContext,dayBlocks,timeline,findNow,monthSpecials,tuneOf,TUNE,morningShift,dayFlags,wakeShift,hm,toMin,fmtMin,ymd,addDays,startOfDay,weekScore,weekFlags,snackPlan,curfewLines,TRAIN_DAYS,syncCanon,syncUnits,syncBuild,syncCuts,syncGone,syncStamp,syncNewer,syncMerge,syncValues,syncPack,syncUnpack,syncFile,syncRead,syncDays,SYNC_LOCAL,SYNC_DAYMAPS,SYNC_KEEP,'+
    '_gym:typeof GYM!=="undefined"?GYM:null,_cap:typeof OFFICE_CAP!=="undefined"?OFFICE_CAP:null};',ctx);
  // Newer names: absent when an older index.html is loaded for comparison.
  ['stretches','placesOf','whereOf','roundNames','ROUND','PRAZOS','PLACES'].forEach(n=>{ctx.__api[n]=vm.runInContext('typeof '+n+'!=="undefined"?'+n+':undefined',ctx);});
  return ctx.__api;
};
