// A stand-in for GitHub's file API, shared by the simulated devices of a test.
// What it copies from the real API, as it answered on 7 Dec 2026 (read-only calls) and as its documentation says:
//   GET  /repos/{repo}                       200 {private:true|false} · 401 bad token · 404 no such repository for this token
//   GET  /repos/{repo}/contents/{file}       200 {sha, encoding:"base64", content (in 60-character lines)} with an ETag header ·
//                                            304 when If-None-Match carries that ETag · 404 no such file
//   PUT  /repos/{repo}/contents/{file}       201 created · 200 updated · 409 when sha is not the file's current one ·
//                                            422 when the file exists and no sha is given · 403 when the token can't write
// A web page may only send the request headers GitHub's CORS answer allows (Authorization, Content-Type, If-Match,
// If-Modified-Since, If-None-Match, If-Unmodified-Since, X-Requested-With): a request with any other custom header is
// dropped here, the way the browser would drop it after GitHub's preflight.
const crypto=require('crypto');
module.exports=function fakeGitHub(o){
  o=o||{};
  const gh={repo:o.repo||'joao/orders-sync',token:o.token||'github_pat_test',private:o.private!==false,readOnly:false,down:false,status:0,
    files:{},puts:0,gets:0,notModified:0,log:[],beforePut:null,badHeaders:[]};
  const sha=t=>crypto.createHash('sha1').update(t).digest('hex');
  const CORS={'access-control-allow-origin':'*','access-control-expose-headers':'ETag, Link, Location, Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Used'};
  const ALLOWED=['authorization','content-type','if-match','if-modified-since','if-none-match','if-unmodified-since','x-requested-with'];
  const json=(route,status,body,extra)=>route.fulfill({status,headers:Object.assign({'content-type':'application/json; charset=utf-8'},CORS,extra||{}),body:JSON.stringify(body)});
  gh.text=name=>gh.files[name||'orders-data.json']?gh.files[name||'orders-data.json'].text:null;
  gh.data=name=>{const t=gh.text(name);return t==null?null:JSON.parse(t);};
  gh.write=(text,name)=>{gh.files[name||'orders-data.json']={text,sha:sha(text+Math.random())};};
  gh.handler=async route=>{
    const req=route.request(),u=new URL(req.url()),m=req.method(),h=req.headers();
    const pre='/repos/'+gh.repo;
    if(!u.pathname.startsWith('/repos/')||u.pathname.includes('/releases/')) return route.fallback();
    const custom=Object.keys(h).filter(k=>/^(x-|if-|authorization$|content-type$)/.test(k)&&!ALLOWED.includes(k));
    if(custom.length){gh.badHeaders.push(custom.join(','));return route.abort('failed');}
    gh.log.push(m+' '+u.pathname.replace(pre,'')+(h['if-none-match']?' (if-none-match)':''));
    if(gh.down) return route.abort('internetdisconnected');
    if(gh.status) return json(route,gh.status,{message:'Server Error'});
    if(h.authorization!=='Bearer '+gh.token) return json(route,401,{message:'Bad credentials'});
    if(u.pathname!==pre&&!u.pathname.startsWith(pre+'/')) return json(route,404,{message:'Not Found'});
    if(u.pathname===pre) return json(route,200,{full_name:gh.repo,private:gh.private,visibility:gh.private?'private':'public'});
    const name=decodeURIComponent(u.pathname.slice((pre+'/contents/').length)),f=gh.files[name];
    if(m==='GET'){
      gh.gets++;
      if(!f) return json(route,404,{message:'Not Found'});
      const etag='"'+f.sha+'"';
      if(h['if-none-match']===etag||h['if-none-match']==='W/'+etag){gh.notModified++;return route.fulfill({status:304,headers:Object.assign({etag},CORS)});}
      const b64=Buffer.from(f.text,'utf8').toString('base64').replace(/(.{60})/g,'$1\n');
      return json(route,200,{name,path:name,sha:f.sha,size:Buffer.byteLength(f.text),type:'file',encoding:'base64',content:b64},{etag});
    }
    if(m==='PUT'){
      if(gh.readOnly) return json(route,403,{message:'Resource not accessible by personal access token'});
      let body=null;try{body=JSON.parse(req.postData()||'');}catch(e){}
      if(!body||typeof body.message!=='string'||typeof body.content!=='string') return json(route,422,{message:'Invalid request.'});
      // a test can let another device get in first
      if(gh.beforePut){const fn=gh.beforePut;gh.beforePut=null;await fn();}
      const cur=gh.files[name];
      if(cur&&!body.sha) return json(route,422,{message:'Invalid request.\n\n"sha" wasn\'t supplied.'});
      if(cur&&body.sha!==cur.sha) return json(route,409,{message:name+' does not match '+body.sha});
      if(!cur&&body.sha) return json(route,422,{message:'sha given for a file that does not exist'});
      const text=Buffer.from(body.content,'base64').toString('utf8'),s=sha(text+(++gh.puts));
      gh.files[name]={text,sha:s,message:body.message};
      return json(route,cur?200:201,{content:{name,path:name,sha:s},commit:{sha:sha('c'+gh.puts),message:body.message}});
    }
    return json(route,405,{message:'Method Not Allowed'});
  };
  // each device gets its own line to GitHub, which a test can cut (net.offline=true)
  gh.attach=async ctx=>{
    const net={offline:false};
    await ctx.route(/api\.github\.com/,route=>{
      const path=new URL(route.request().url()).pathname;
      if(net.offline&&path.startsWith('/repos/')&&!path.includes('/releases/')) return route.abort('internetdisconnected');
      return gh.handler(route);
    });
    return net;
  };
  return gh;
};
