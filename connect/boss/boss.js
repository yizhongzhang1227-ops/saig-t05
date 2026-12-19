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

;const $=s=>document.querySelector(s),fix=s=>document.getElementById(s),CC=Coop
const enc=new TextEncoder(),dec=new TextDecoder(),sub=crypto.subtle
const rand=n=>crypto.getRandomValues(new Uint8Array(n)),toBytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),x=>x.charCodeAt(0))
let reqKey,resKey,d=null,sel='',expired=false,refreshing=false
function tip(t){$('#notice').textContent=t}
async function call(obj){
 let iv=rand(12)
 const data=await sub.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('check-in-v1')},reqKey,enc.encode(JSON.stringify(obj)))
 const b=new Uint8Array(data.byteLength+12);b.set(iv);b.set(new Uint8Array(data),12)
 const ac=new AbortController(),t=setTimeout(()=>ac.abort(),26000)
 try{
  const r=await fetch('/boss/sync',{method:'POST',body:b,signal:ac.signal,headers:{'Content-Type':'application/octet-stream'},redirect:'error',cache:'no-store',credentials:'omit'})
  if(r.status===403){expired=true;throw Error('配对已撤销或地址已变，请重新绑定。')}
  if(!r.ok)throw Error('网络连接中断，稍后重试。')
  let res=new Uint8Array(await r.arrayBuffer())
  let ans=JSON.parse(dec.decode(await sub.decrypt({name:'AES-GCM',iv:res.slice(0,12),additionalData:iv},resKey,res.slice(12))))
  if(ans.error)throw Error(ans.error)
  return ans
 }finally{clearTimeout(t)}
}
const apple=()=>/iPhone|iPod|iPad/.test(navigator.userAgent)||(/Mac/.test(navigator.platform)&&navigator.maxTouchPoints>1)
const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone
function show(){
 if(!d)return
 CC.before()
 const appleHelp=apple()&&!standalone(),t=d.team,chip=CC.button
 $('#title').textContent=d.name
 $('#content').innerHTML='<section class="digest"><b>老板助手 · '+t.unread+' 条未读</b><p>'+CC.esc(t.digest)+'</p></section><div class="pushcard"><div><h3>锁屏进度提醒</h3><p>'+CC.esc(d.push)+'</p></div>'+
 (appleHelp?'<p>请在 Safari 点「分享 → 添加到主屏幕」，再从新图标进入并允许通知。若需再次配对，请先复制下面的专用链接。</p>'+chip('copy','复制我的配对链接'):d.subscribed?'<div class="pushbtn">'+chip('test','测试通知')+chip('off','停止推送')+'</div>':chip('on','开启通知','','send'))+'</div>'+
 '<p class="privacy">订阅后，手机可在页面关闭时接收节点进度。锁屏不显示留言原文、照片或报价。</p>'+
 (sel?'<div class="toprow">'+chip('back','← 全部对话')+'<span>'+CC.esc(CC.fmt(Date.now()))+' 更新</span></div><div class="conversation">'+CC.thread(d,sel,true)+'</div>':'<div class="dir">'+CC.directory(d,'')+'</div>')
 CC.after()
}
async function refresh(wait=false){
 const x=await call({op:'state',rev:d?.rev??-1,wait})
 $('#live').textContent='● 已连接'
 if(!x.same&&(!d||x.rev>=d.rev)){
   d=x
   if(!x.points.some(p=>p.id===sel))sel=''
   show()
 }
}
async function poll(){
 if(expired||refreshing)return
 if(document.hidden&&d){setTimeout(poll,3000);return}
 refreshing=true
 try{await refresh(!!d)}
 catch(e){$('#live').textContent='连接中断';if(expired){$('#content').innerHTML='';setup('请使用电脑上的最新老板配对链接重新进入。');return}}
 finally{refreshing=false;if(!expired)setTimeout(poll,d?850:2500)}
}
async function reg(){if(!('serviceWorker' in navigator&&'PushManager'in window&&'Notification'in window))throw Error('此浏览器不支持系统推送。仍可查看站内消息。')
 await navigator.serviceWorker.register('/boss/sw.js',{scope:'/boss/'});return await navigator.serviceWorker.ready}
async function pushOn(){
 if(!('Notification'in window))throw Error('请改用支持推送的浏览器。iPhone 请先添加到主屏幕。')
 const perm=await Notification.requestPermission()
 if(perm!=='granted')throw Error('还没有获得系统通知权限，请到手机通知设置中开启。')
 const sw=await reg()
 let existing=await sw.pushManager.getSubscription()
 if(existing&&existing.options.applicationServerKey&&String(new Uint8Array(existing.options.applicationServerKey))!==String(toBytes(d.pub))){await existing.unsubscribe();existing=null}
 const sub=existing||await sw.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:toBytes(d.pub)})
 await call({op:'subscribe',sub:sub.toJSON()});await refresh()
 tip('已订阅，点「测试通知」检查本机是否收到。')
}
function setup(text){
 $('#title').textContent='老板手机配对'
 $('#content').innerHTML='<div class="pushcard"><p>'+text+'</p><textarea id="invite" placeholder="粘贴电脑端生成的老板专用链接"></textarea>'+CC.button('bind','连接工作台','','send')+'</div>'
}
CC.mount({owner:true,data:()=>d,notice:tip,draw:show,send:async body=>{let x=await call({op:'team',...body});await refresh();return x},extra:async(k,v)=>{
 if(k==='bind'){let token=$('#invite').value.trim().split('#').at(-1);if(!/^[a-zA-Z0-9_-]{43}$/.test(token))throw Error('请输入有效链接');location.replace('/boss/#'+token);location.reload();return}
 if(k==='copy'){await navigator.clipboard.writeText(location.origin+'/boss/#'+localStorage.getItem('dy-lead'));tip('已复制。请仅在自己的设备上使用。');return}
 if(k==='select'||k==='back'){sel=k==='back'?'':v;show();return}
 if(k==='on')await pushOn()
 if(k==='off'){await call({op:'unsubscribe'});await refresh();const s=await reg();const current=await s.pushManager.getSubscription();if(current)await current.unsubscribe();tip('推送已关闭。')}
 if(k==='test'){await call({op:'test'});tip('已请求发送测试通知。手机是否显示取决于系统通知权限和专注模式。')}
}})
;(async()=>{
 const code=location.hash.slice(1)||localStorage.getItem('dy-lead')||''
 if(!/^[a-zA-Z0-9_-]{43}$/.test(code))return setup('用老板专用码配对，或在此粘贴链接。')
 localStorage.setItem('dy-lead',code);history.replaceState(null,'','/boss/')
 const root=await sub.importKey('raw',toBytes(code),'HKDF',false,['deriveKey'])
 const key=p=>sub.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('dy-phone-v1'),info:enc.encode('owner-'+p)},root,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 ;[reqKey,resKey]=await Promise.all([key('request'),key('response')])
 poll()
})().catch(()=>setup('打开失败，请使用老板专用链接。'))
navigator.serviceWorker?.addEventListener('message',e=>{if(d&&d.points.some(p=>p.id===e.data.point)){sel=e.data.point;show();refresh().catch(()=>{})}})
document.addEventListener('visibilitychange',()=>{if(d&&!document.hidden&&!expired)refresh().catch(()=>{})})
