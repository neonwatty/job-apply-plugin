// Opt-in synthetic QA transport. The operator performs the requested actions in
// a single, visible Chrome tab. Never expose this harness to live Stores or data.
import { createServer, request } from 'node:https';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { application, portal } from './greenhouse_recovery_portal.mjs';

const strip = `<script>
const submissionHeaders = (() => {
  const strip = document.createElement('aside');
  strip.style='margin-top:45px;border-top:1px solid #ccc;padding:8px;font:14px system-ui';
  strip.innerHTML='<strong>Job Apply QA</strong><pre>Idle</pre><label>Visible browser observation <textarea rows="1"></textarea></label><span></span>';
  document.documentElement.append(strip);
  const text=strip.querySelector('pre'), input=strip.querySelector('textarea'),status=strip.querySelector('span');
  let q, busy=false, marker;
  function clearRequest(){
    q=null;
    marker=undefined;
    input.value='';
    text.textContent='Idle';
  }
  async function read(){
    if(busy)return;
    if(q?.action==='click' && Date.parse(q.useBefore)<=Date.now())clearRequest();
    if(q)return;
    busy=true;
    try {
      const next=await(await fetch('/qa/status',{cache:'no-store'})).json();
      if(next && !(next.action==='click' && Date.parse(next.useBefore)<=Date.now())){
        marker=next.marker;
        delete next.marker;
        q=next;
        text.textContent=JSON.stringify(q);
      }
    }finally{busy=false}
  }
  input.onkeydown=async e=>{
    if(e.key!=='Enter'||busy||!q)return;
    e.preventDefault();
    busy=true;
    try{
      const result=await fetch('/qa/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({n:q.n,value:JSON.parse(input.value)})});
      status.textContent=result.ok?'Recorded '+q.n:'Not recorded';
      clearRequest();
    }finally{busy=false}
  };
  setInterval(read,125);
  return () => ({'x-job-apply-attempt':marker,'x-test-fetch':crypto.randomUUID()});
})();
</script>`;

// No retry, pooling, redirect following, cookies or attempt header on delivery.
// The original HTTPS simulator counts only what actually reaches it.
function forward(url, ca, bytes) {
  return new Promise((resolve,reject)=>{
    const req=request(url,{method:'POST',agent:false,ca,timeout:4000},res=>{
      const parts=[];
      res.on('data',part=>parts.push(part));
      res.on('error',reject);
      res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(parts).toString()}));
    });
    req.on('timeout',()=>req.destroy(Error('Timeout')));
    req.on('error',reject);
    req.end(bytes);
  });
}

export async function existingHost(id,mode,tls) {
  const backend=await portal(mode,tls);
  const {recorded}=backend;
  const fetches=new Set(), sockets=new Set();
  let pending, operations, origin, loaded=false, ingress=0, denied=0, forwarded=0;
  const relay=(action,extra={},signal)=>new Promise((resolve,reject)=>{
    if(pending || signal?.aborted)throw Error('Browser unavailable');
    const stop=()=>{
      clearTimeout(timer);
      signal?.removeEventListener('abort',cancel);
      pending=undefined;
    };
    const cancel=()=>{stop();reject(Error('Browser operation expired'));};
    const timer=setTimeout(cancel,300000);
    signal?.addEventListener('abort',cancel,{once:true});
    pending={request:{id,n:randomUUID().slice(0,8),action,...extra},finish:value=>{stop();resolve(value);}};
  });
  async function route(req,res) {
    const deny=()=>{res.writeHead(403);res.end();};
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'");
    if(req.headers.host!==origin.slice(8)||!operations)return deny();
    if(req.method==='GET' && req.url==='/job' && !loaded){
      loaded=true;
      res.setHeader('Content-Type','text/html');
      return res.end(application(mode,true)+strip);
    }
    if(!loaded || req.headers['sec-fetch-site']!=='same-origin')return deny();
    if(req.method==='GET' && req.url==='/qa/status'){
      res.setHeader('Content-Type','application/json');
      return res.end(JSON.stringify(pending?.request??null));
    }
    if(req.headers.origin!==origin || req.method!=='POST')return deny();
    const parts=[];
    let length=0;
    for await(const part of req){
      if((length+=part.length)>65536)return deny();
      parts.push(part);
    }
    const bytes=Buffer.concat(parts);
    if(req.url==='/qa/report' && req.headers['content-type']==='application/json'){
      const {n,value}=JSON.parse(bytes.toString());
      if(!pending || n!==pending.request.n || !value?.location?.startsWith(origin+'/'))return deny();
      pending.finish(value);
      return res.end('ok');
    }
    if(req.url==='/upload'){
      const value=await operations.upload(bytes, async data=>{
        const reply=await forward(backend.local+'/upload',tls.cert,data);
        if(reply.status!==200)throw Error('Upload failed');
        return reply.body;
      });
      return res.end(value);
    }
    if(req.url!=='/submit')return deny();
    ingress++;
    sockets.add(req.socket);
    fetches.add(req.headers['x-test-fetch']);
    const response=await operations.receive(req.headers['x-job-apply-attempt'],bytes,data=>{
      forwarded++;
      return forward(backend.local+'/submit',tls.cert,data);
    });
    if(!response){denied++;return res.destroy();}
    res.writeHead(response.status);
    res.end(response.body);
  }
  const server=createServer(tls,(req,res)=>route(req,res).catch(()=>res.destroy()));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  origin='https://127.0.0.1:'+server.address().port;
  return {
    origin, relay,
    bind(tab){if(operations)throw Error('Already bound');operations=tab;},
    counts:()=>({requests:fetches.size,ingress,sockets:sockets.size,denied,forwarded,
      posts:recorded.posts,accepted:recorded.accepted,uploads:recorded.uploads}),
    close(){
      operations?.close();
      for(const s of [backend.server,server]){s.closeAllConnections();s.close();}
    },
  };
}
