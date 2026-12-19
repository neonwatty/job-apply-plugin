import { createServer } from 'node:https';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';

export function application(mode, guarded = false) {
  return `<!doctype html><meta charset="utf-8">
    <h1>Synthetic Engineer</h1>
    <form action="/submit" method="post">
    <label>First name<input required id="contact.first_name" name="contact.first_name"></label>
    <label>Phone country<select required name="contact.phone_country" id="contact.phone_country"><option></option><option>Canada +1</option></select></label>
    <label>Resume<input required type="file" id="resume.file"></label><output></output>
    <label>Require sponsorship?<select required name="authorization.sponsorship_select" id="authorization.sponsorship_select"><option></option><option>No</option></select></label>
    <label>Website<input name="profile.website" id="profile.website"></label>
    <label>Office<input name="office" id="office"></label>
    <label>Time zone<input name="timezone" id="timezone"></label>
    <button id="final.apply" type="submit">Submit application</button>
    </form><div role="alert"></div><script>
    const mode=${JSON.stringify(mode)};
    const form=document.forms[0], error=document.querySelector('[role=alert]');
    const file=document.querySelector('[type=file]');
    let upload;
    file.onchange=async()=>{
      upload = await (await fetch('/upload',{method:'POST',body:file.files[0]})).text();
      if(upload) document.querySelector('output').textContent='Resume accepted';
    };
    let clicks=0;
    form.querySelector('button').onclick=()=>{
      clicks++;
      const keys = mode==='batch' ? ['profile.website','office','timezone'] :
        mode==='exhaust' ? ['profile.website','office','timezone'].slice(0,clicks) :
        ['twice','stuck','pause'].includes(mode) ? ['profile.website','office'].slice(0,clicks) : [];
      for(const key of keys) form.elements.namedItem(key).required=true;
      if(mode==='stuck' && clicks>1) form.elements.namedItem('profile.website').value='';
      error.replaceChildren();
    };
    form.addEventListener('invalid',event=>{
      const field=event.target;
      field.setAttribute('aria-invalid','true');
      const label=document.createElement('div');
      label.id='message-'+field.id;
      label.textContent=field.labels[0].textContent+' is required';
      field.setAttribute('aria-describedby',label.id);
      error.append(label);
    },true);
    form.oninput=e=>{
      const field=e.target;
      if(field.validity.valid) {
        field.removeAttribute('aria-invalid');
        document.getElementById('message-'+field.id)?.remove();
      }
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      if(mode==='unknown') return;
      const result=await fetch('/submit',{method:'POST',${guarded ? "headers:submissionHeaders()," : ''}body:JSON.stringify({fields:Object.fromEntries(new FormData(form)),upload})});
      if(!result.ok) {
        const field=form.elements.namedItem('office');
        field.required=true;
        field.setAttribute('aria-invalid','true');
        field.setAttribute('aria-describedby','message-office');
        error.innerHTML='<div id="message-office">Office is required</div>';
        return;
      }
      const receipt=await result.text();
      const finish=()=>{
        const target=mode==='wrong'?'other':'job';
        history.pushState({},'', '/'+target+'/confirmation');
        document.body.innerHTML='<h1>Thank you for applying to Synthetic!</h1><p id="receipt"></p>';
        document.querySelector('#receipt').textContent=receipt;
      };
      if(mode==='late') {
        const check=document.createElement('button');
        check.textContent='View receipt';
        check.onclick=finish;
        document.body.append(check);
      } else setTimeout(finish,mode==='delay'?250:0);
    };
    </script>`;
}

export async function portal(mode,tls) {
  const recorded={posts:0,accepted:0,uploads:0,receipts:[]};
  const server=createServer(tls,async(req,res)=>{
    if(req.url==='/job' && req.method==='GET') {
      res.setHeader('Content-Type','text/html');
      return res.end(application(mode));
    }
    if(req.method!=='POST'||!['/upload','/submit'].includes(req.url)||req.headers['x-job-apply-attempt']){
      res.statusCode=400;
      return res.end();
    }
    const parts=[];
    for await (const chunk of req) parts.push(chunk);
    const bytes=Buffer.concat(parts);
    if(req.url==='/upload'){
      recorded.uploads++;
      return res.end(bytes.equals(Buffer.from('PRIVATE-RESUME'))?'file-accepted':'');
    }
    recorded.posts++;
    const {fields,upload}=JSON.parse(bytes.toString());
    const expected={
      'contact.first_name':'Avery','contact.phone_country':'Canada +1',
      'authorization.sponsorship_select':'No',
      'profile.website':['twice','batch'].includes(mode)?'https://example.invalid/portfolio':'',
      office:['twice','batch'].includes(mode)?'Juniper':'',timezone:mode==='batch'?'Mountain':''
    };
    if(upload!=='file-accepted'||JSON.stringify(fields)!==JSON.stringify(expected)){
      res.statusCode=422;return res.end('invalid');
    }
    if(mode==='server-error'){
      res.statusCode=422;
      return res.end('Review application');
    }
    recorded.accepted++;
    // Simulate an ambiguous response after the employer has already committed the record.
    if(mode==='error-after-acceptance'){
      res.statusCode=500;
      return res.end('Review application');
    }
    const receipt=randomUUID();
    recorded.receipts.push(receipt);
    if(mode==='lost')return res.destroy();
    res.end(receipt);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {recorded,server,local:'https://127.0.0.1:'+server.address().port};
}
