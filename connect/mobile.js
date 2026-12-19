window.Coop=(()=>{
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmt=t=>new Date(t).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})
const roles={field:'师傅助手',worker:'施工师傅',manager:'老板助手',owner:'负责人',ack:'老板助手',follow:'老板助手'}
const status={hold:'待复核',todo:'未打卡',fix:'需整改',pass:'已验收'}
const drafts=new Map(),open=new Set(),retry=new Map(),pending=new Set()
const button=(act,t,v='',cls='')=>'<button type="button" data-g="'+act+'" data-u="'+esc(v)+'" class="cc-btn '+cls+'">'+t+'</button>'
const badge=n=>n?'<span class="cc-n">'+n+'</span>':''
const last=ch=>ch?.items.filter(i=>i.author!=='ack').at(-1)||ch?.items.at(-1)
const sort=(d)=>[...d.points].sort((a,b)=>{const x=d.team.threads[a.id],y=d.team.threads[b.id];return (+!!y?.unread)-(+!!x?.unread)||(y?.last||0)-(x?.last||0)})
function directory(d,sel){
 return sort(d).map(p=>{
 const h=d.team.threads[p.id],m=last(h)
 return '<button class="cc-point '+(sel===p.id?'current':'')+'" data-g="select" data-u="'+esc(p.id)+'"><div class="cc-row"><b>'+esc(p.id+' · '+(p.label||p.name))+'</b>'+badge(h?.unread)+'<small>'+esc(status[p.status])+'</small></div><span>'+esc(m?.text||'暂无消息')+'</span></button>'
 }).join('')
}
function thread(d,id,owner=false){
 const h=d.team.threads[id]||{items:[],unread:0,last:0},role=owner?'owner':'worker',p=d.points.find(x=>x.id===id),other=owner?'worker':'owner'
 if(!p)return ''
 const chips=owner?['进度怎么样？','请补拍近景','需要我协调什么？']:['已收到，正在处理','报预计时间','遇到困难']
 const lines=h.items.map(m=>{
  const mine=m.author===role,robot=!['owner','worker'].includes(m.author)
  const read=h.seen?.[other]>=m.seq
  return '<div class="cc-event '+(mine?'me ':robot?'agent ':'')+(['late','blocked','issue'].includes(m.kind)?'urgent':'')+'"><div class="cc-from"><strong>'+esc(roles[m.author])+'</strong><time>'+fmt(m.at)+'</time>'+(mine?'<small>'+(read?'对方已读':'已送到工作台')+'</small>':'')+'</div><div class="cc-bubble">'+esc(m.text)+'</div></div>'
 }).join('')
 const timer=h.timer?'<div class="cc-clock">'+fmt(h.timer.at)+'　'+({eta:'到时未更新，自动追问',review:'待复核提醒',response:'未回复时自动追问',decision:'回复提醒'})[h.timer.kind]+'</div>':''
 const draft=drafts.get(id)||{text:'',mode:'',mins:10}
 const label=owner?'回复师傅，或交代下一步安排':'给负责人留言，例如缺少哪项物料'
 return '<div class="cc-box" data-thread="'+esc(id)+'"><div class="cc-header"><h3>'+esc(id+' · '+(p.label||p.name))+'</h3>'+(h.unread?button('read','标为已读 '+h.unread,id):'<small>已阅</small>')+'</div>'+timer+
 '<div class="cc-feed">'+(lines||'<div class="cc-empty">暂无消息，可直接留言。打卡后，师傅助手会把进度同步到这里。</div>')+'</div><div class="cc-compose"><div class="cc-chips">'+chips.map((x,i)=>button('chip',x,String(i),!owner&&i===draft.mode?'active':'')).join('')+'</div>'+
 (!owner?'<div class="cc-tools" '+(draft.mode==='1'||draft.mode==='2'?'':'hidden')+'><label class="cc-eta" '+(draft.mode!=='1'?'hidden':'')+'>预计 <input type="number" min="1" max="600" value="'+esc(draft.mins)+'"> 分钟后反馈</label><span class="cc-block" '+(draft.mode!=='2'?'hidden':'')+'>优先提醒负责人</span>'+button('clear','取消标记')+'</div>':'')+
 '<div class="cc-row cc-input"><textarea aria-label="协作消息" maxlength="300" rows="2" placeholder="'+(draft.mode==='2'?'请说明遇到的困难':label)+'">'+esc(draft.text)+'</textarea>'+button('send',pending.has(id)?'发送中':'发送',id,'send')+'</div><small class="cc-foot">本项目持码成员可见。助手回执不代表本人已读。</small></div></div>'
}
function inline(d,p){
 const h=d.team?.threads[p.id],m=last(h),expanded=open.has(p.id)
 return '<div class="cc-inline"><button type="button" class="cc-open" data-g="toggle" data-u="'+p.id+'"><strong>与负责人沟通</strong>'+badge(h?.unread)+'<span>'+(expanded?'收起 ↑':'留言 ↗')+'</span></button>'+(!expanded&&m?'<div class="cc-blurb">'+esc(roles[m.author]+' · '+m.text)+'</div>':'')+(expanded?thread(d,p.id):'')+'</div>'
}
function after(){
 document.querySelectorAll('.cc-feed').forEach(el=>el.scrollTop=el.scrollHeight)
 if(focus){const t=document.querySelector('.cc-box textarea');if(t&&document.activeElement===document.body){t.focus({preventScroll:true});t.setSelectionRange(focus.start,focus.end)}}
 focus=null
}
let focus=null
function before(){
 const t=document.activeElement
 if(t?.matches('.cc-box textarea'))focus={start:t.selectionStart,end:t.selectionEnd}
}
function mount({data,owner,send,draw,notice,extra}){
 document.addEventListener('input',e=>{
 const t=e.target.closest('.cc-box');if(!t)return
 const id=t.dataset.thread,prev=drafts.get(id)||{mode:''}
 drafts.set(id,{mode:prev.mode,text:t.querySelector('textarea').value,mins:t.querySelector('.cc-eta input')?.value||10})
 })
 document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-g]');if(!b||b.disabled)return
 const a=b.dataset.g,v=b.dataset.u,t=b.closest('.cc-box'),id=t?.dataset.thread||v,d=data(),h=d?.team.threads[id]
 try{
  if(a==='toggle'){if(open.has(v))open.delete(v);else open.add(v);draw();return}
  if(a==='chip'||a==='clear'){
    const text=t.querySelector('textarea'),dr=drafts.get(id)||{text:'',mins:10}
    if(a==='clear')dr.mode=''
    else if(owner||v==='0'){dr.text=b.textContent;dr.mode=''}
    else{dr.mode=v;if(v==='1'&&!dr.text)dr.text='我会按预计时间更新进度。';if(v==='2'&&dr.text==='我会按预计时间更新进度。')dr.text=''}
    drafts.set(id,dr);draw()
    const field=document.querySelector(v==='1'&&!owner?'.cc-eta input':'.cc-box textarea');field?.focus()
    return
  }
  if(a==='read'||a==='send'){
    if(pending.has(id))return
    let body={act:a,point:id,upto:h?.last||0}
    if(a==='send'){
     const dr=drafts.get(id)||{},text=t.querySelector('textarea').value.trim()
     if(!text)throw Error('请先写一句话')
     let mins=dr.mode==='1'?+t.querySelector('.cc-eta input').value:0
     if(dr.mode==='1'&&(!Number.isInteger(mins)||mins<1||mins>600))throw Error('请填写 1 至 600 分钟')
     Object.assign(body,{text,blocked:dr.mode==='2',mins})
     const signature=JSON.stringify([id,text,mins,body.blocked])
     if(!retry.has(signature))retry.set(signature,Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join(''))
     body.job=retry.get(signature)
    }
    b.disabled=true;pending.add(id);b.textContent=a==='send'?'发送中…':'更新中…'
    try{
      const res=await send(body)
      if(res?.error)throw Error(res.error)
      if(a==='send'){
       if(drafts.get(id)?.text?.trim()===body.text)drafts.delete(id)
       for(let [k,value] of retry)if(value===body.job)retry.delete(k)
      }
    }finally{pending.delete(id);draw()}
    return
  }
  if(extra)await extra(a,v)
 }catch(err){notice(err.message||'发送未完成，请重试')}
 })
}
return {mount,thread,directory,inline,before,after,sort,button,badge,esc,fmt}
})()

;'use strict'
const $=s=>document.querySelector(s),el=$('#live'),statusEl=$('#status')
const enc=new TextEncoder(),dec=new TextDecoder(),sub=globalThis.crypto?.subtle
const rand=n=>crypto.getRandomValues(new Uint8Array(n)),hex=n=>[...rand(n)].map(v=>v.toString(16).padStart(2,'0')).join('')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const state={todo:'未打卡',hold:'待复核',pass:'已验收',fix:'需整改'}
let name,project,selected='',client=hex(12),requestKey,responseKey,draftKey,mem={},db,code='',working=false,loading=false,online=false,terminal=false
const current=()=>project?.points.find(p=>p.id===selected)
function tip(t){$('#notice').textContent=t}
function link(ok){online=ok;statusEl.textContent=ok?'●  已连接 · 跨网':'正在重连…';statusEl.className=ok?'ok':''}
function drawError(msg){terminal=true;statusEl.textContent='未连接';statusEl.className='';el.innerHTML='<h3>暂时无法打卡</h3><p>'+esc(msg)+'</p><button class="retry" id="reload">重试连接</button>'}
async function derive(root,purpose){return sub.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('dy-phone-v1'),info:enc.encode(purpose)},root,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function seal(k,obj,aad){
 const iv=rand(12),data=await sub.encrypt({name:'AES-GCM',iv,additionalData:aad},k,enc.encode(JSON.stringify(obj)))
 const b=new Uint8Array(data.byteLength+12);b.set(iv);b.set(new Uint8Array(data),12);return b
}
async function openData(k,b,aad){
 const raw=await sub.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:aad},k,b.slice(12))
 return JSON.parse(dec.decode(raw))
}
async function call(obj){
 const b=await seal(requestKey,{...obj,client},enc.encode('check-in-v1'))
 const a=new AbortController(),timeout=setTimeout(()=>a.abort(),obj.op==='upload'?60000:obj.op==='image'?40000:23000)
 try{
  const resp=await fetch('/sync',{method:'POST',body:b,headers:{'Content-Type':'application/octet-stream'},signal:a.signal,credentials:'omit',cache:'no-store',redirect:'error'})
  if(resp.status===403){throw Object.assign(Error('入口已失效，请使用电脑最新打卡码。'),{denied:true})}
  if(!resp.ok)throw Error('网络暂时不可用')
  const v=await openData(responseKey,new Uint8Array(await resp.arrayBuffer()),b.slice(0,12))
  if(v.error)throw Object.assign(Error(v.error),{status:v.code})
  return v
 }finally{clearTimeout(timeout)}
}
async function store(action,id,val){
 if(!db)throw Error()
 return new Promise((ok,fail)=>{
  const tx=db.transaction('waiting','readwrite'),t=tx.objectStore('waiting'),cmd=action==='put'?t.put(val,id):action==='get'?t.get(id):t.delete(id)
  tx.oncomplete=()=>ok(cmd.result);tx.onabort=tx.onerror=fail
 })
}
async function recover(){
 try{
  db=await new Promise((ok,no)=>{const r=indexedDB.open('checkin-private',1);r.onupgradeneeded=()=>r.result.createObjectStore('waiting');r.onsuccess=()=>ok(r.result);r.onerror=no})
  for(let p of project.points){
   let v=await store('get',project.project+p.id)
   if(v)try{mem[p.id]=await openData(draftKey,v,enc.encode(p.id))}catch{}
  }
 }catch{}
}
const flag=p=>'<span class="state '+p.status+'">'+(mem[p.id]?'待上传':state[p.status])+'</span>'
const full=p=>'<span class="num">'+esc(p.id)+'</span>'+esc(p.name)
const button=(id,txt)=>'<button class="retry" id="'+id+'">'+txt+'</button>'
let lastView='',images=new Map(),loadingRefs=new Map(),prefetch=null
async function readReference(p,key,shot){
 if(!shot){
  try{
   const bin=sessionStorage.getItem('dy-ref-'+p.id)
   if(bin){
    const value=await openData(draftKey,Uint8Array.from(atob(bin),c=>c.charCodeAt(0)),enc.encode(key))
    if(value.src)return value
   }
  }catch{}
 }
 if(!shot&&prefetch&&prefetch.id===p.id){
   let cached=prefetch;prefetch=null
   const ref=await cached.promise
   if(ref)return ref
 }
 return call({op:'image',point:p.id,shot})
}
async function cacheRef(key,p,result){
 try{
  let data=await seal(draftKey,result,enc.encode(key)),str=''
  for(let i=0;i<data.length;i+=32000)str+=String.fromCharCode(...data.subarray(i,i+32000))
  sessionStorage.setItem('dy-ref-'+p.id,btoa(str))
 }catch{}
}
async function imageIn(target,p,shot){
 const key=p.id+'-'+p.ver+'-'+shot
 if(!target)return
 try{
   if(!images.has(key)){
    if(!loadingRefs.has(key))loadingRefs.set(key,readReference(p,key,shot).finally(()=>loadingRefs.delete(key)))
    let result=await loadingRefs.get(key);if(images.size>10)images.clear()
    images.set(key,result.src);if(!shot)cacheRef(key,p,result)
   }
   if(target.isConnected)target.innerHTML='<img class="'+(shot?'thumb':'')+'" alt="'+(shot?'最近一次打卡':'设计参考图')+'" src="'+images.get(key)+'">'+(shot?'':'<span>设计参考</span>')
 }catch{if(target.isConnected)target.innerHTML=button(shot?'shot':'refetch','重新加载图片')}
}
function draw(force=false){Coop.before();paintScreen(force);Coop.after()}
function paintScreen(force=false){
 if(!project||terminal)return
 const p=current(),e=p&&mem[p.id]
 const id=JSON.stringify([selected,p?p.ver:project.rev,project.team?.seq,project.team?.threads[p?.id]?.seen?.owner,project.team?.threads[p?.id]?.seen?.worker,working,Object.keys(mem),e?.block])
 if(!force&&lastView===id)return
 lastView=id;$('#name').textContent=project.name
 if(!p){
  el.innerHTML='<h1>选择打卡点位</h1>'+project.points.map(x=>'<button class="item" data-point="'+esc(x.id)+'"><div>'+full(x)+'</div>'+flag(x)+'</button>').join('');return
 }
 const capture=(id,label,cam)=>'<label class="'+(cam?'primary':'')+'">'+label+'<input id="'+id+'" type="file" accept="image/*" '+(cam?'capture="environment"':'')+'></label>'
 el.innerHTML='<div class="row spread"><button id="list">← 全部点位</button>'+flag(p)+'</div><h1>'+full(p)+'</h1>'+
 (p.message?'<section class="'+p.status+'"><b>'+({fix:'整改要求',pass:'负责人已通过',hold:'照片已送达 · 等待负责人复核'})[p.status]+'</b><p>'+esc(p.message)+'</p>'+(p.photo?'<div id="latest">'+button('shot','查看最近打卡照片')+'</div>':'')+'</section>':'')+
 (p.ref?'<figure id="ref"><small>参考图加载中，可先拍照打卡</small></figure>':'')+'<h3>施工要求</h3><p>'+esc(p.req)+'</p>'+
 Coop.inline(project,p)+
 (e?'<section><b>'+(e.block?'请先核对进度':working?'正在加密上传…':'有照片待上传')+'</b><p>'+esc(e.block||'请留在此页面，等电脑确认。')+'</p><img class="thumb" src="'+e.photo+'"><div class="row actions"><a download="打卡照片.jpg" href="'+e.photo+'">保存副本</a>'+(!working?(p.status==='pass'?'':button('send',e.block?'按新状态重发':'重新上传'))+button('discard','取消暂存'):'')+'</div></section>':p.status==='pass'?'':'<div class="action"><p class="muted">确认拍摄或选图后自动提交，请勿上传无关照片。</p><div class="row">'+capture('camera',p.status==='fix'?'整改后补拍':'拍照打卡',true)+capture('album','相册',false)+'</div></div>')
 if(p.ref)imageIn($('#ref'),p,false)
}
async function refresh(wait=false){
 if(terminal)return
 let data=await call({op:'state',rev:project?.rev??-1,wait})
 link(true)
 if(!data.same&&(!project||data.rev>=project.rev)){
  const first=!project
  project=data
  if(first)await recover()
  draw();if(first)flush()
 }
}
let timer
async function poll(){
 if(loading||terminal)return
 clearTimeout(timer)
 if(document.hidden&&project){timer=setTimeout(poll,3000);return}
 loading=true
 try{await refresh(!!project&&online);if(!working)flush()}
 catch(e){link(false);if(e.denied&&!Object.keys(mem).length)drawError(e.message)}
 finally{loading=false;if(!terminal)timer=setTimeout(poll,online?350:3000)}
}
async function toJpeg(file){
 if(file.size>35000000)throw Error('图片过大，请选择较小的照片')
 const i=new Image(),src=URL.createObjectURL(file)
 try{i.src=src;await i.decode()
  const c=document.createElement('canvas'),r=Math.min(1,1440/Math.max(i.naturalWidth,i.naturalHeight))
  c.width=Math.round(i.naturalWidth*r);c.height=Math.round(i.naturalHeight*r)
  let ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(i,0,0,c.width,c.height)
  return c.toDataURL('image/jpeg',.78)
 }finally{URL.revokeObjectURL(src)}
}
async function persist(id){try{await store('put',project.project+id,await seal(draftKey,mem[id],enc.encode(id)))}catch{tip('无法持久暂存，请保持页面打开或保存照片副本。')}}
async function remove(id){delete mem[id];try{await store('del',project.project+id)}catch{}}
async function flush(){
 if(!project||working||terminal||!Object.values(mem).some(x=>!x.block))return
 working=true;draw()
 try{
  for(let [id,job] of Object.entries(mem)){
   if(job.block)continue
   try{
    await call({...job,op:'upload'});await remove(id);tip('打卡成功，电脑已收到照片。');await refresh(false).catch(()=>link(false))
   }catch(e){
    if(e.denied||e.status&&e.status<500){job.block=e.message;await persist(id);await refresh().catch(()=>{})}
    else{tip('网络中断，恢复后会自动重试，请勿关闭页面。');link(false)}
   }
  }
 }finally{working=false;draw(true)}
}
document.addEventListener('change',async ev=>{
 let file=ev.target.files?.[0];if(!file)return
 const p=current();if(!p||mem[p.id])return
 try{tip('正在处理照片…');let photo=await toJpeg(file)
 mem[p.id]={point:p.id,ver:p.ver,job:hex(20),photo}
 tip('');await persist(p.id);draw();flush()
 }catch{tip('图片无法读取，请重新拍摄或选择 JPG、PNG。')}
})
document.addEventListener('click',async ev=>{
 let b=ev.target.closest('button');if(!b||b.hasAttribute('data-g'))return
 if(b.id==='reload'){location.reload();return}
 const p=current()
 if(b.dataset.point||b.id==='list'){
   selected=b.dataset.point||'';history.replaceState(null,'','/#'+code+(selected?'.'+selected:''));tip('');draw();scrollTo(0,0);return
 }
 if(b.id==='refetch')imageIn($('#ref'),p,false)
 if(b.id==='shot')imageIn($('#latest'),p,true)
 if(b.id==='send'&&mem[p.id]){mem[p.id].ver=p.ver;mem[p.id].block='';await persist(p.id);flush()}
 if(b.id==='discard'&&confirm('照片还未上传，确认移出暂存队列？')){await remove(p.id);tip('');draw()}
})
window.addEventListener('online',()=>{refresh().then(flush).catch(()=>link(false))})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&project)refresh().then(flush).catch(()=>link(false))})
Coop.mount({data:()=>project,owner:false,send:async d=>{const response=await call({...d,op:'team'});await refresh(false);return response},draw:()=>draw(true),notice:tip})
;(async()=>{
 if(!sub)return drawError('请用系统相机扫码，在 Safari 或 Chrome 中打开。')
 const m=location.hash.slice(1).match(/^([a-zA-Z0-9_-]{43})(?:\.([a-zA-Z0-9_-]{1,10}))?$/)
 if(!m)return drawError('缺少打卡凭证，请用系统相机重新扫描电脑上的完整二维码。')
 code=m[1];selected=m[2]||''
 const raw=Uint8Array.from(atob(code.replace(/-/g,'+').replace(/_/g,'/')+'='),s=>s.charCodeAt(0))
 const root=await sub.importKey('raw',raw,'HKDF',false,['deriveKey'])
 ;[requestKey,responseKey,draftKey]=await Promise.all(['request','response','draft'].map(n=>derive(root,n)))
 let prior=false
 try{prior=!!sessionStorage.getItem('dy-ref-'+selected)}catch{}
 if(selected&&!prior)prefetch={id:selected,promise:call({op:'image',point:selected,shot:false}).catch(()=>null)}
 poll()
})().catch(()=>drawError('浏览器无法建立加密连接，请用 Safari 或 Chrome 重新扫码。'))
