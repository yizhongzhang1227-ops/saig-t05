import sample from './seed.js'
const db = new Promise((resolve,reject)=>{
 const r=indexedDB.open('saig-review-t05-v1',1)
 r.onupgradeneeded=()=>r.result.createObjectStore('projects',{keyPath:'id'})
 r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result)
})
const channel=window.BroadcastChannel?new BroadcastChannel('t05-local-20261219'):null
const bad=(msg,status=400)=>{throw Object.assign(Error(msg),{status})}
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,'0')).join('')
const clean=(v,n=300)=>String(v??'').trim().slice(0,n)
const putPic=(pr,url)=>{if(!url)return '';if(!/^data:image\/(png|jpeg|webp);base64,/.test(url))bad('请选用 JPG、PNG 或 WebP');let key='local-'+uid();pr.images[key]=url;return key}
let localImages={}
export const photoURL=k=>k?localImages[k]||(/^[a-z]+\.jpg$/.test(k)?'./art/'+k:''):''
function newProject(data={},id=uid()){
 const demo=!data.layout,model=structuredClone(data.layout||sample),now=Date.now()
 if(!model.points?.length||model.points.length>100||new Set(model.points.map(x=>x.id)).size!==model.points.length)bad('请提供 1 至 100 个不重复点位')
 const pr={id,name:clean(model.name,48)||'新项目',venue:clean(model.venue,32)||'活动场地',width:model.width,length:model.length,style:model.style||'terra',cells:model.cells||[],obs:model.obs||[],points:model.points,created:now,rev:1,images:{},demo,jobs:[],ledger:{},plan:data.plan||null,team:{threads:{},unread:0,delay:5,push:'浏览器内模拟',mac:false}}
 const refs=Object.fromEntries(Object.entries(data.refs||{}).map(([k,v])=>[k,putPic(pr,v)]))
 for(let pt of pr.points){
   if(!/^[A-Za-z0-9_-]{1,10}$/.test(pt.id)||!clean(pt.label))bad('点位编号或名称无效')
   if(!demo||data.template==='cafe')Object.assign(pt,{status:'todo',ver:0,history:[]})
   if(!demo)pt.ref=refs[({stage:'front',sound:'side',sign:'back',guide:'back',tea:'back',console:'back',wall:'back'})[pt.kind]||'iso']||''
   pt.req=clean(pt.req||[pt.spec,pt.memo].filter(Boolean).join(' · '))
   pt.history.forEach(h=>h.time+=now)
 }
 if(data.template==='cafe')pr.name+=' · 新场次'
 if(data.template==='demo')pr.name+=' · 演示副本'
 return pr
}
function notify(pr,id,author,text,kind='note'){
 const h=pr.team.threads[id]??={items:[],unread:0,last:0,seen:{}}
 let at=Date.now();h.last=at;h.items.push({text,author,at,kind,seq:at})
 if(author==='worker'||author==='field'||author==='follow')h.unread++
 if(author==='owner'||author==='manager')h.unread=0
 if(author==='owner')h.seen.owner=at
 if(author==='worker')h.seen.worker=at
}
async function analyze(url,ref){
 if(!ref)return {kind:'review',engine:'人工复核',text:'未提供参考图，需人工核实。'}
 async function color(src){
  let im=new Image();im.src=src;await im.decode()
  let c=document.createElement('canvas');c.width=c.height=72;let ctx=c.getContext('2d')
  ctx.drawImage(im,0,0,72,72)
  let pix=ctx.getImageData(0,0,72,72).data,cold=0,warm=0
  for(let i=0;i<pix.length;i+=4){
    let [r,g,b]=[pix[i],pix[i+1],pix[i+2]]
    if(r-b>50&&r-g>20)warm++
    if(b-r>45&&b-g>15)cold++
  }
  return {warm,cold,label:warm>cold?'暖色':'冷色'}
 }
 const [a,b]=await Promise.all([color(url),color(ref)])
 const ratio=x=>(x.warm-x.cold)/(x.warm+x.cold+10)
 const warn=Math.abs(ratio(a)-ratio(b))>.56&&((a.warm+a.cold)>80)&&((b.warm+b.cold)>80)
 const same=!warn&&Math.abs(ratio(a)-ratio(b))<.16&&a.warm+a.cold>80
 return {engine:'浏览器色彩规则',kind:warn?'warn':same?'same':'review',text:warn?'主色差异明显，请核对主视觉版本。':same?'主色接近，未发现明确冲突。仍需人工确认。':'主色证据有限，请人工确认。',checks:[['参考图','暖色像素 '+b.warm+'，冷色像素 '+b.cold],['现场图','暖色像素 '+a.warm+'，冷色像素 '+a.cold],['方法','72 × 72 缩图比较冷暖色占比，不能判断实物尺寸或代替验收。']]}
}
function modify(pr,worker,route,data,analysis){
 const now=Date.now()
 if(route==='ledger'){
   if(data.v!==(pr.ledger.v||0))bad('其他页面已经更新报价，请刷新重试。',409)
   pr.ledger={v:data.v+1,value:data.value,updated:now};return {v:pr.ledger.v}
 }
 if(route==='team'&&data.act==='prefs'){pr.team.delay=data.delay;return {ok:true}}
 let p=pr.points.find(x=>x.id===data.point);if(!p)bad('找不到点位')
 if(route==='team'){
  if(data.act==='send'){
   notify(pr,p.id,worker?'worker':'owner',clean(data.text),data.blocked?'blocked':'note')
   if(worker)notify(pr,p.id,'ack',data.blocked?'已标为优先事项，请等待负责人核实。':'已送达本机负责人视图。')
   let wait=data.mins||pr.team.delay
   pr.team.threads[p.id].timer=wait?{at:now+wait*60000,kind:worker?'decision':'response'}:null
  }else if(data.act==='read'&&pr.team.threads[p.id]){let t=pr.team.threads[p.id];t.unread=0;t.seen[worker?'worker':'owner']=now}
  return {ok:true}
 }
 if(route==='checkin'&&pr.jobs.includes(data.job))return {ok:true}
 if(data.ver!==p.ver)bad('点位状态已变化，请刷新后核实。',409)
 if(route==='edit'){
  if(!clean(data.req))bad('请填写验收要求');p.req=clean(data.req)
  if(data.photo)p.ref=putPic(pr,data.photo)
 }else if(route==='checkin'){
  if(p.status==='pass')bad('已验收通过，不能重复提交。',409)
  const entry={type:'hold',time:now,photo:putPic(pr,data.photo),ref:p.ref,req:p.req,sample:!!data.sample,ai:analysis}
  p.history.push(entry);pr.jobs.push(data.job);p.status='hold'
  notify(pr,p.id,'field','已提交打卡。'+analysis.text,analysis.kind==='warn'?'issue':'note')
  if(pr.team.delay)pr.team.threads[p.id].timer={at:now+pr.team.delay*60000,kind:'review'}
 }else if(route==='review'||route==='supplement'){
  if(worker||!p.history.some(x=>x.photo))bad('请先提交现场照片')
  const entry={type:data.action,time:now,text:clean(data.note),reviewer:clean(data.reviewer,32),role:clean(data.role,24)}
  if(!entry.reviewer||!entry.role||entry.text.length<4)bad('请填写模拟复核人、岗位和具体理由')
  if(route==='review'){
    if(!['pass','fix'].includes(data.action)||p.status===data.action)bad('当前状态不能重复验收')
    p.status=data.action;p.history.push(entry)
    notify(pr,p.id,'manager',(p.status==='pass'?'负责人已通过。':'退回整改。')+entry.text)
    pr.team.threads[p.id].timer=null
  }else p.history.at(-1).supplement=entry
 }else bad('此项需启动本机服务')
 p.ver++;return {ok:true}
}
export async function localRequest(id,worker,route,data){
 const store=await db;let analysis
 if(route==='checkin'){
  const snapshot=await localRequest(id,worker,'state')
  analysis=await analyze(data.photo,photoURL(snapshot.points.find(p=>p.id===data.point)?.ref))
 }
 return new Promise((resolve,reject)=>{
  const tx=store.transaction('projects','readwrite'),table=tx.objectStore('projects'),q=table.get(id)
  let result,changed=false
  tx.oncomplete=()=>{resolve(result);if(changed)channel?.postMessage(id)}
  tx.onabort=()=>reject(tx.error||Error('存储失败，请核对可用空间。'))
  q.onsuccess=()=>{
   try{
    let pr=q.result
    if(!pr){if(id!=='sample')bad('当前浏览器中没有这个项目。',404);pr=newProject({},id);table.put(pr)}
    if(route==='create'){const next=newProject(data);table.add(next);result={id:next.id};return}
    if(route!=='state'){result=modify(pr,worker,route,data,analysis);pr.rev++;table.put(pr);changed=true;return}
    for(let [key,thr] of Object.entries(pr.team.threads)){
     if(thr.timer&&thr.timer.at<=Date.now()){notify(pr,key,'follow','请核实当前点位进度并回复。','late');thr.timer=null;changed=true}
    }
    if(changed){pr.rev++;table.put(pr)}
    localImages=pr.images
    pr.team.unread=Object.values(pr.team.threads).reduce((s,t)=>s+t.unread,0)
    pr.team.digest='已验收 '+pr.points.filter(p=>p.status==='pass').length+' / '+pr.points.length+'，待复核 '+pr.points.filter(p=>p.status==='hold').length+'，需整改 '+pr.points.filter(p=>p.status==='fix').length
    result={...pr,engine:true,semantic:false,remote:{available:false,status:'off'},choices:[]}
    const cursor=table.openCursor()
    cursor.onsuccess=()=>{let c=cursor.result;if(c){let {id,venue,name,demo,created}=c.value;result.choices.push({id,venue,name,demo,created});c.continue()}else result.choices.sort((a,b)=>b.created-a.created)}
   }catch(e){tx.abort();reject(e)}
  }
 })
}
