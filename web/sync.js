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
