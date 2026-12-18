import {icons} from './icons.js'
import {drawMap} from './map.js'
import {solve,pointRows} from './scene/solve.mjs'
import {COLORS} from './scene/model.mjs'
const $=s=>document.querySelector(s),app=$('#app'),pop=$('#popup'),toast=$('#toast')
const params=new URLSearchParams(location.search),worker=location.pathname.startsWith('/w/'),base=location.pathname
let project=null,view=params.get('tab')||'home',pid=worker?'':(params.get('id')||localStorage.getItem('dy-current')||''),
selected=params.get('p')||'',modal='',modalId='',live=false,stream=null,retry=0,filter='all',q='',temp=null,busy=false,stopped=false,editing=''
const states={todo:'未打卡',hold:'待复核',fix:'需整改',pass:'已验收'},co={todo:'#8895a9',hold:'#df8a03',fix:'#db4141',pass:'#089868'}
const pages={home:['LayoutDashboard','现场总览'],list:['ClipboardList','点位清单'],log:['History','验收记录'],report:['FileText','进度报告'],phone:['QrCode','手机打卡'],projects:['Layers','项目管理']}
if(!Object.hasOwn(pages,view))view='home'
const esc=t=>String(t??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
const icon=(name,size=18)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+(icons[name]||'')+'</svg>'
const btn=(a,label,ic='',style='',v='')=>'<button type="button" class="btn '+style+'" data-act="'+a+'" data-v="'+esc(v)+'">'+(ic?icon(ic):'')+label+'</button>'
const tag=k=>'<span class="badge '+k+'"><i></i>'+states[k]+'</span>'
const brand='<div class="brand"><img src="/mark.svg" width="34" alt=""><b>点验</b></div>'
const presence=()=>'<span class="presence">'+icon('Smartphone',15)+(project.online||0)+' 个打卡页在线</span>'
const sync=()=>'<span class="sync '+(live?'':'off')+'"><i></i>'+(live?'实时同步':'正在重连')+'</span>'
const api=u=>base+u+(!worker&&pid?'?id='+pid:'')
const im=f=>f?api('img/'+f):''
const picture=(f,cls='',alt='')=>f?'<img class="'+cls+'" src="'+im(f)+'" alt="'+esc(alt)+'">':'<div class="noimg '+cls+'">'+icon('Image',30)+'暂未设置参考图</div>'
const point=id=>project.points.find(p=>p.id===id)
const last=p=>p.history.at(-1)||{}
const submitted=p=>p.history.filter(e=>e.type==='hold').at(-1)
const time=(t,day=false)=>t?new Date(t).toLocaleString('zh-CN',{...(day?{month:'2-digit',day:'2-digit'}:{}),hour:'2-digit',minute:'2-digit',second:day?'2-digit':undefined,hour12:false}):'—'
const textAi=p=>last(p).text||submitted(p)?.ai?.text||p.req
const stats=()=>{let a={todo:0,hold:0,fix:0,pass:0,n:project.points.length};project.points.forEach(p=>a[p.status]++);a.percent=Number((100*a.pass/a.n).toFixed(1));return a}
const overview=()=>{let s=stats();return '共 '+s.n+' 个点位，已打卡 '+(s.n-s.todo)+' 个，已验收 '+s.pass+' 个，待复核 '+s.hold+' 个，需整改 '+s.fix+' 个，未打卡 '+s.todo+' 个。验收完成率 '+s.percent+'%。'}
const liveEvents=()=>project.points.flatMap(p=>p.history.map((e,i)=>({...e,point:p,pic:p.history.slice(0,i+1).filter(x=>x.photo).at(-1)?.photo}))).sort((a,b)=>b.time-a.time)
function hint(t){toast.textContent=t;toast.className='show';clearTimeout(hint.id);hint.id=setTimeout(()=>toast.className='',3400)}
function setLive(on){if(live===on)return;live=on;document.querySelectorAll('.sync').forEach(el=>el.outerHTML=sync())}
async function request(route,body,timeout=19000){
 let ac=new AbortController(),t=setTimeout(()=>ac.abort(),timeout)
 try{
 const r=await fetch(api(route),{cache:'no-store',signal:ac.signal,...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
 let data=await r.json().catch(()=>({}))
 if(!r.ok)throw Object.assign(new Error(data.error||'项目入口失效，请重新扫码'),{status:r.status})
 return data
 }finally{clearTimeout(t)}
}
async function load(){
 let n=await request('state',null,6200)
 if(project&&n.id===project.id&&n.rev<project.rev)return
 const first=!project,old=project
 project=n
 if(first){
   if(!worker){pid=n.id;localStorage.setItem('dy-current',pid)}
   if(!point(selected))selected=''
   document.title='点验 · '+project.name
   if(worker)await restore()
 }
 if(first||n.rev!==old.rev||!worker&&n.engine!==old.engine){
   render()
   if(modal==='detail'&&point(modalId)?.ver!==old?.points.find(p=>p.id===modalId)?.ver){const id=modalId;close();detail(id)}
   if(modal==='qr'){
     if(n.points.some((p,i)=>p.ver!==old.points[i]?.ver&&p.status==='hold'&&(!modalId||modalId===p.id)))close()
     else qrPanel(modalId)
   }
   if(modal==='map')sheet('map','','施工点位图',floorplan(true),'large')
   if(old){
      const diff=n.points.find((p,i)=>p.ver!==old.points[i]?.ver)
      if(diff&&(!worker||diff.id===selected))hint(diff.label+' · '+states[diff.status])
   }
 }
}
function listen(){
 stream?.close()
 const s=stream=new EventSource(api('events'))
 s.addEventListener('presence',e=>{
    if(stream===s){project.online=+e.data;document.querySelectorAll('.presence').forEach(el=>el.outerHTML=presence())}
 })
 s.onopen=()=>{if(stream===s){setLive(true);flush()}}
 s.onmessage=e=>{if(+e.data>project.rev)load().catch(()=>setLive(false))}
 s.onerror=()=>{if(stream===s)setLive(false)}
}
async function start(){
 try{await load();listen();flush()}
 catch(e){
 if(e.status===404&&pid&&!project){pid='';return start()}
 app.innerHTML='<div class="loader">'+brand+'<h3>'+(e.status===403?'请重新扫码':'等待电脑端连接')+'</h3><p>确认点验正在运行，手机与电脑处在同一局域网。</p>'+btn('retry','重新连接','RefreshCw')+'</div>'
 if(!e.status)retry=setTimeout(start,4000)
 }}
window.addEventListener('online',()=>{if(project&&!stopped){listen();load().catch(()=>{});flush()}})
window.addEventListener('offline',()=>setLive(false))
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&project&&!stopped){load().catch(()=>setLive(false));if(!live)listen();flush()}})
setInterval(()=>{if(!project||stopped||document.hidden)return
  if(!live||!worker&&!project.engine){load().then(()=>{if(stream?.readyState===2)listen()}).catch(()=>setLive(false))}
  if(worker)flush()
},3800)
setInterval(()=>{if(!document.hidden&&project&&!stopped)load().catch(()=>setLive(false))},18000)

function nav(){
return '<aside>'+brand+'<div class="role">'+icon('Monitor',15)+'负责人工作台</div><nav>'+Object.entries(pages).map(([id,[ic,n]])=>(id==='phone'?'<hr>':'')+btn('nav',n,ic,id===view?'active':'',id)).join('')+'</nav><div class="navend"><div class="host">'+icon('ShieldCheck',18)+'<span>本机存储<small>仅项目内部使用</small></span></div>'+btn('stopAsk','停止服务','Power','plain')+'</div></aside>'
}
function header(){
 return '<header><div class="projecthead"><button data-act="nav" data-v="projects" class="proj">'+icon('Building2',19)+'<strong>'+esc(project.name)+'</strong>'+icon('ChevronDown',15)+'</button>'+(project.demo?'<span class="demo">演示项目</span>':'')+'</div><div class="row">'+presence()+sync()+btn('qr','手机打卡码','QrCode','primary')+'</div></header>'
}
function title(n,sub,tools=''){return '<div class="line title"><div><h1>'+n+'</h1><p>'+sub+'</p></div><div class="row">'+tools+'</div></div>'}
function metrics(){
 let s=stats()
 return '<div class="cards"><button data-act="filter" data-v="pass" class="card progress"><div class="row"><span>验收完成率</span><small>'+s.pass+' / '+s.n+' 已验收</small></div><strong>'+s.percent+'<em>%</em></strong><div class="bar"><b style="width:'+s.percent+'%"></b></div></button>'+
 [['todo','CircleDashed','缺打卡照片'],['hold','Clock3','等待负责人确认'],['fix','CircleAlert','等待补拍']].map(([k,i,l])=>'<button class="card metric '+k+'" data-act="filter" data-v="'+k+'"><div>'+states[k]+'<strong>'+s[k]+'</strong><small>'+l+'</small></div><span>'+icon(i,22)+'</span></button>').join('')+'</div>'
}
function legend(){return '<div class="legend">'+['pass','hold','fix','todo'].map(k=>tag(k)).join('')+'</div>'}
function floorplan(big=false){
 return '<section class="card map"><div class="line panelhead"><h2>'+icon('Layers')+'施工点位图</h2>'+btn(big?'close':'expand',big?'关闭':'放大',big?'X':'Maximize','plain')+'</div><div class="gridbg">'+drawMap(project,co,esc)+'</div><div class="line legendline">'+legend()+'<small>点选查看详情</small></div></section>'
}
function todoPanel(){
 let todo=project.points.filter(p=>['hold','fix'].includes(p.status)).sort((a,b)=>last(b).time-last(a).time)
 return '<section class="card todo"><div class="line panelhead"><h2>待跟进 <small class="count">'+todo.length+'</small></h2>'+btn('filter','查看全部','ChevronRight','plain reverse','work')+'</div><div class="tasks">'+(todo.length?todo.map(p=>'<button data-act="point" data-v="'+p.id+'" class="task"><div class="line"><b>'+p.id+' · '+esc(p.label)+'</b>'+tag(p.status)+'</div><div class="row">'+picture(submitted(p)?.photo,'thumb')+'<div><p>'+esc(textAi(p))+'</p><small>'+time(last(p).time)+' · '+(p.status==='hold'?(submitted(p)?.ai.kind==='warn'?'发现差异':'收到打卡'):'已退回')+'</small></div></div></button>').join(''):'<div class="empty">暂无待复核或整改的点位</div>')+'</div></section>'
}
function events(rows,full=false){
 return rows.length?rows.map(e=>'<button class="event" data-act="point" data-v="'+e.point.id+'"><span class="eventico '+e.type+'">'+icon(({hold:'Camera',pass:'Check',fix:'RotateCcw'})[e.type],16)+'</span>'+(full?picture(e.pic,'thumb'):'')+'<div><b>'+esc(e.point.label)+'</b> '+({hold:'提交了照片',pass:'验收通过',fix:'退回整改'})[e.type]+(full?'<p>'+esc(e.text||e.ai?.text)+'</p>':'')+'</div><small>'+(full&&e.sample?'演示 · ':'')+time(e.time,full)+'</small></button>').join(''):'<div class="empty">暂无验收记录</div>'
}
function home(){
 let s=stats()
 return title('现场总览',esc(project.venue)+'　/　'+s.n+' 个点位　·　'+(s.n-s.todo)+' 个已打卡',btn('nav','导出报告','Download','','report'))+metrics()+'<div class="split">'+(s.n<=10?floorplan():listBox())+'<div class="sidecol">'+todoPanel()+'<section class="card activity"><div class="line panelhead"><h2>最新动态</h2>'+btn('nav','全部记录','ChevronRight','plain reverse','log')+'</div>'+events(liveEvents().slice(0,3))+'</section></div></div>'
}
function table(items,report=false){
 return '<div class="scroll"><table><thead><tr><th>点位</th><th>状态</th><th>最近打卡</th><th>验收说明</th>'+(report?'':'<th>操作</th>')+'</tr></thead><tbody>'+items.map(p=>'<tr><td><strong>'+p.id+'　'+esc(p.label)+'</strong></td><td>'+tag(p.status)+'</td><td>'+time(submitted(p)?.time,true)+'</td><td class="comment">'+esc(textAi(p))+'</td>'+(report?'':'<td><div class="row">'+btn('point','查看','','light',p.id)+btn('qr','','QrCode','square',p.id)+'</div></td>')+'</tr>').join('')+'</tbody></table>'+(items.length?'':'<div class="empty">没有符合条件的点位</div>')+'</div>'
}
function listBox(){
 let list=project.points.filter(p=>(filter==='all'||filter===p.status||filter==='work'&&['hold','fix'].includes(p.status))&&(p.id+p.label+p.req).toLowerCase().includes(q.toLowerCase()))
 return '<section class="card list">'+table(list)+'</section>'
}
function listPage(){
 return title('点位清单','点开任意点位，查看参考图、拍摄记录和验收要求。',btn('nav','批量打印打卡码','Printer','','phone'))+'<div class="line controls"><div class="row chips">'+Object.entries({all:'全部',work:'待跟进',...states}).map(([k,t])=>btn('filter',t,'',k===filter?'on':'',k)).join('')+'</div><label class="search">'+icon('Search',16)+'<input id="search" placeholder="搜索点位或要求" value="'+esc(q)+'"></label></div><div id="listBox">'+listBox()+'</div>'
}
function summary(){
 return [project.name+'｜施工进度',new Date().toLocaleString('zh-CN'),overview(),...project.points.filter(x=>x.status!=='pass').map(p=>p.id+' '+p.label+' · '+states[p.status]+(p.status==='todo'?'':' — '+textAi(p)))].join('\n')
}
function report(){
 const missing=project.points.filter(p=>p.status==='todo').map(p=>p.id+' '+p.label).join('、')
 return title('进度报告','按点位的最新状态统计，重复提交只计一次。',btn('copyReport','复制简报','Copy')+btn('long','长图','Image')+btn('print','打印 / PDF','Printer')+btn('excel','导出 Excel','Download','primary'))+'<section class="card rpt"><div class="line">'+brand+tagReport()+'</div><h2>'+esc(project.name)+'</h2><p>'+esc(project.venue)+'　·　'+new Date().toLocaleString('zh-CN')+'</p><div class="intro">'+esc(overview())+(missing?'<br>缺打卡照片　'+esc(missing):'')+'</div>'+table(project.points,true)+'<p class="foot">仅供项目内部使用　·　验收完成率 = 已验收点位数 ÷ 总点位数</p></section>'
}
function tagReport(){return '<small>'+(project.demo?'演示数据　·　':'')+'施工进度与现场验收</small>'}
function qr(url){
 let code=qrcode(0,'M');code.addData(url);code.make()
 return '<div class="qr">'+code.createSvgTag({cellSize:6,margin:24,scalable:true})+'</div>'
}
function phoneURL(id){return project.url+(id?'?p='+id:'')}
function codes(){
 return title('手机打卡','连接同一可信 Wi-Fi，师傅扫码即可进入对应点位。',btn('qr','项目入口','QrCode')+btn('print','打印点位码','Printer','primary'))+(project.url?'<div class="codes">'+project.points.map(p=>'<div class="card code">'+qr(phoneURL(p.id))+'<h3>'+p.id+' · '+esc(p.label)+'</h3><p>'+esc(project.name)+'</p>'+btn('qr','查看大码','Maximize','plain',p.id)+'</div>').join('')+'</div>':'<div class="empty">请先连接局域网，约 10 秒后会自动更新。</div>')+'<p class="foot">二维码仅供项目成员使用。切换网络、主机地址变化或重置入口后，请重新打印。</p>'
}
function projectsPage(){
 return title('项目管理','每个项目独立保存点位、照片和验收进度。',btn('create','新建项目','Plus','primary'))+'<div class="projectlist">'+project.choices.map(x=>'<section class="card pitem"><span class="building">'+icon('Building2',24)+'</span><div><h3>'+esc(x.name)+'</h3><p>'+esc(x.venue)+(x.demo?'　·　演示':'')+'</p></div>'+(x.id===pid?'<span class="demo">使用中</span>':btn('switch','进入','ArrowRight','',x.id))+'</section>').join('')+'</div><section class="card setting"><h2>本机服务</h2><p>视觉比对　'+(project.engine?'Apple Vision 已就绪':'引擎准备中或不可用，可继续人工验收')+'</p><p>仅在项目内部可信网络使用。持码者可以查看本项目点位和照片、提交打卡，验收限本机。重置后原有二维码立即失效。</p>'+btn('rotateAsk','重置本项目打卡码','RefreshCw')+'</section>'
}
function render(){
 if(!project||stopped)return
 if(worker)return drawPhone()
 app.innerHTML=nav()+'<main>'+header()+'<div class="content">'+({home,list:listPage,log:()=>title('验收记录','按最新操作排序。点击记录可回看对应点位的全部照片。')+'<section class="card logs">'+events(liveEvents(),true)+'</section>',phone:codes,report,projects:projectsPage})[view]()+'</div></main>'
}
function sheet(name,id,title,body,wide=''){
 modal=name;modalId=id
 pop.innerHTML='<div class="backdrop"><section class="dialog '+wide+'" role="dialog" aria-modal="true"><div class="line dhead"><h2>'+title+'</h2>'+btn('close','','X','square')+'</div><div class="dbody">'+body+'</div></section></div>'
 document.body.classList.add('locked')
}
function close(){pop.innerHTML='';modal='';modalId='';document.body.classList.remove('locked')}
function qrPanel(id=''){
 let p=point(id),url=phoneURL(id)
 sheet('qr',id,'手机打卡码',project.url?'<div class="qrpanel"><h2>'+esc(p?p.id+' · '+p.label:project.name)+'</h2><p>手机和电脑连接同一可信 Wi-Fi，用相机扫码</p>'+qr(url)+presence()+'<p class="mono">'+esc(new URL(url).host)+'　·　仅项目内部使用</p><div class="row">'+btn('copyURL','复制入口','Copy','',id)+btn('try','预览手机端','Smartphone','primary',id)+'</div><p>扫码打不开时，请检查两端是否可互访。公共 Wi-Fi 可能隔离设备，可换用个人热点。</p></div>':'<p>未检测到局域网地址。请连接手机热点或可信 Wi-Fi。</p>')
}
function compare(ai){
 if(!ai)return ''
 return '<div class="verdict '+ai.kind+'"><div class="line"><b>'+icon(ai.kind==='warn'?'CircleAlert':'ScanSearch')+({warn:'疑似不符',same:'初检接近',review:'建议复核'})[ai.kind]+'</b><small>'+esc(ai.engine)+'</small></div><p>'+esc(ai.text)+'</p></div>'
}
function detail(id){
 let p=point(id),a=submitted(p),h=last(p),open=p.status!=='pass',draft=modal==='detail'&&modalId===id?$('#note')?.value||'':''
 let timeline=p.history.map((e,i)=>'<div class="historyrow">'+(e.photo?'<button class="raw" data-act="zoom" data-v="'+e.photo+'">'+picture(e.photo,'thumb')+'</button>':'<span class="eventico '+e.type+'">'+icon(e.type==='fix'?'RotateCcw':'Check')+'</span>')+'<div><b>'+({hold:'提交打卡',pass:'验收通过',fix:'退回整改'})[e.type]+'</b><small>　'+time(e.time,true)+(e.sample?' · 演示':'')+'</small><p>'+esc(e.text||e.ai?.text)+'</p></div></div>').reverse().join('')
 const ref=a?.ref||p.ref
 sheet('detail',id,esc(p.id+' · '+p.label),'<div class="line dtop">'+tag(p.status)+'<div class="row">'+(!a||p.status==='fix'?btn('edit','编辑要求','Pencil','plain',id):'')+btn('qr','点位码','QrCode','plain',id)+'</div></div><p class="req">'+esc(p.req)+'</p>'+
 '<div class="pictures">'+[['设计参考',ref],['最近打卡'+(a?.sample?' · 演示':''),a?.photo]].map(([n,f])=>'<div><small>'+n+'</small>'+(f?'<button data-act="zoom" class="raw pic" data-v="'+f+'">'+picture(f)+'</button>':'<div class="noimg pic">'+icon('Image',28)+(n==='设计参考'?'请添加参考图':'等待师傅拍照')+'</div>')+'</div>').join('')+'</div>'+
 (a&&ref?'<details class="overlay"><summary>叠图比对</summary><div class="overlayimg">'+picture(ref)+picture(a.photo,'topphoto')+'</div><label>参考图 <input type="range" id="opacity" value="50" min="0" max="100"> 现场图</label></details>':'')+compare(a?.ai)+
 (p.status==='fix'?'<div class="alert">整改要求　'+esc(h.text)+'</div>'+((a?.ref!==p.ref||a?.req!==p.req)?'<p>以上为历史打卡对比，最新参考图已更新至师傅端。</p>':''):'')+
 (a&&p.status!=='fix'?'<div class="verify"><textarea id="note" maxlength="300" placeholder="填写验收意见，退回整改时必填">'+esc(draft)+'</textarea><div class="row">'+btn('review','退回整改','RotateCcw','danger','fix')+(open?btn('review','验收通过','Check','green','pass'):'')+'</div></div>':'')+
 (!a?btn('qr','扫码拍照打卡','QrCode','primary full',id):'')+(timeline?'<h3 class="histtitle">打卡与验收记录</h3>'+timeline:''),'wide')
}
function edit(id){
 const p=point(id);temp=null
 sheet('edit',id,'编辑验收要求','<h3>'+esc(p.label)+'</h3><p>参考图建议与现场保持相似角度，便于本机比对。</p><div id="editphoto">'+picture(p.ref,'editimg')+'</div><label class="btn picker">'+icon('ImagePlus')+'更换参考图<input type="file" id="attach" accept="image/*"></label><label class="field">施工要求<textarea id="req" maxlength="300">'+esc(p.req)+'</textarea></label>'+btn('update','保存要求','Save','primary full',id))
}
function createPage(){
 sheet('create','','新建项目','<div class="choose"><label class="btn picker">'+icon('FileUp')+'导入「场序」工程 JSON<input type="file" accept=".json,application/json" id="import"></label>'+btn('blank','复制空白江岸咖啡案例','Layers')+'</div><p>导入点位、位置和尺寸，后续在点位详情中添加各自的效果图。原项目保持不变。</p><hr><h3>手动创建</h3><label class="field">项目名称<input id="newname" placeholder="例如　春季品牌发布会" maxlength="48"></label><label class="field">场地<input id="venue" placeholder="一号展厅" maxlength="32"></label><label class="field">点位名称，每行一个<textarea rows="5" id="pts" placeholder="主舞台&#10;入口签到&#10;茶歇台"></textarea></label><p>手动点位按顺序示意排布。超过 10 个点位时采用清单视图。</p>'+btn('manual','创建项目','Plus','primary full'))
}
async function make(body){
 let p=await request('create',body);location.assign('/?id='+p.id+'&tab=list')
}
async function fromScene(file){
 if(file.size>28000000)throw Error('请导入不超过 28 MB 的场序工程')
 let f=JSON.parse(await file.text())
 if(f.format!=='SCENE-26'||!f.project)throw Error('请使用场序导出的「09 可编辑工程.json」')
 let p=f.project
 if(p.width>500||p.length>500||p.people>2000||p.obstacles?.length>100)throw Error('该工程超出点验支持范围')
 const l=solve(p)
 if(l.errors.length)throw Error('请先在场序校正布局：'+l.errors[0])
 let points=pointRows(p,l).filter(a=>a.kind!=='obstacle').map(a=>({...a,req:a.spec+' · '+a.memo+(a.id==='A01'?'，'+COLORS[p.style].label+'主视觉':a.id==='B'?'，合计 '+l.served:'')}))
 await make({layout:{width:p.width,length:p.length,name:p.name,venue:p.venue,style:p.style,points,cells:l.cells,obs:l.obs}})
}
async function manual(){
 const names=$('#pts').value.split('\n').map(t=>t.trim()).filter(Boolean)
 if(!$('#newname').value.trim()||names.length<1||names.length>100)throw Error('请填写项目名称及 1 到 100 个点位')
 let n=Math.ceil(names.length/2)
 let points=names.map((label,i)=>({id:'P'+String(i+1).padStart(2,'0'),label,x:i%2?10:3,y:2+Math.floor(i/2)*17/n,w:2,d:.85,req:'按该点位施工要求核对布置并拍照。'}))
 await make({layout:{name:$('#newname').value,venue:$('#venue').value,width:16,length:22,points}})
}
function copy(t){
 if(!navigator.clipboard){sheet('link','','请复制以下内容','<textarea rows="6" readonly>'+esc(t)+'</textarea>');return}
 navigator.clipboard.writeText(t).then(()=>hint('已复制')).catch(()=>sheet('link','','请复制以下内容','<textarea rows="6" readonly>'+esc(t)+'</textarea>'))
}
function drawPhone(){
 const p=point(selected),a=p&&submitted(p),h=p&&last(p)
 const list=project.points.map(x=>'<button data-act="pick" data-v="'+x.id+'" class="mobilepoint">'+picture(x.ref,'mini')+'<div><small>'+esc(x.id)+'</small><h3>'+esc(x.label)+'</h3></div>'+tag(x.status)+icon('ChevronRight',16)+'</button>').join('')
 let queued=p&&queue.find(e=>e.point===p.id)
 const camera=(id,text,ic,css,cap)=>'<label class="btn picker '+css+'">'+icon(ic,22)+text+'<input type="file" id="'+id+'" accept="image/*" '+(cap?'capture="environment"':'')+'></label>'
 const submit=p&&!queued&&p.status!=='pass'
 let body=p?'<div class="line mobiletop">'+btn('pick','全部点位','ArrowLeft','plain')+tag(p.status)+'</div><h1><small>'+esc(p.id)+'</small>'+esc(p.label)+'</h1>'+
 (p.status==='fix'?'<div class="alert"><b>请整改后重新拍照</b><p>'+esc(h.text)+'</p></div>':'')+
 '<div class="reference">'+(p.ref?'<button data-act="zoom" data-v="'+p.ref+'" class="raw">'+picture(p.ref)+'</button><span>设计参考</span>':'<div class="noimg">'+icon('Image')+'按下方施工要求拍摄</div>')+'</div><div class="mreq"><b>施工要求</b><p>'+esc(p.req)+'</p></div>'+
 (a?'<div class="latest"><div class="line"><h3>'+(p.status==='pass'?'负责人已验收':p.status==='fix'?'上次打卡':'已提交，等待复核')+'</h3><small>'+time(a.time)+'</small></div><div class="row"><button class="raw" data-act="zoom" data-v="'+a.photo+'">'+picture(a.photo,'thumb')+'</button><p>'+esc(p.status==='pass'?h.text:a.ai?.text)+'</p></div></div>':'')+
 (queued?'<section class="queue">'+picture('', 'hidden')+'<img src="'+queued.photo+'" class="thumb"><b>'+(queued.block?'待处理的照片':busy?'正在同步照片…':'照片已暂存，联网后自动同步')+'</b><p>'+esc(queued.block||'请保留此页面，等待电脑确认。')+'</p><div class="row">'+btn('download','保存副本','Download','',p.id)+(queued.block&&p.status!=='pass'?btn('resend','按最新状态重发','','primary',p.id):'')+btn('discard','移出队列','','',p.id)+'</div></section>':'')+
 (submit?'<div class="capture"><p>确认拍摄或选图后自动提交，仅项目内使用。</p><div class="row">'+camera('camera',a?'重新拍照':'拍照打卡','Camera','primary',true)+camera('album','相册','Images','',false)+'</div></div>':'')+
 (submit&&project.demo&&['A01','C05'].includes(p.id)?'<details class="samples"><summary>用演示图试打卡</summary><div class="row">'+btn('sample','蓝色错版','Image','','bad')+btn('sample','陶橙正确版','Image','','ok')+'</div><p>使用示意图并标记为演示记录。</p></details>':'')
 :'<h1>选择打卡点位</h1><div class="mList">'+list+'</div>'
 app.innerHTML='<article class="mobile"><div class="line mobilebrand">'+brand+sync()+'</div><div class="mproject">'+esc(project.name)+(project.demo?'　·　演示':'')+'</div>'+(!p&&queue.length?'<div class="alert">本机有 '+queue.length+' 张照片待同步。'+queue.map(x=>btn('pick',esc(x.point),'','plain',x.point)).join('')+'</div>':'')+body+'<p class="foot">'+icon('ShieldCheck',14)+'照片仅供项目内部验收</p></article>'
}
async function jpeg(file){
 if(file.size>36000000)throw Error('照片过大，请选择较小的图片')
 let img=new Image(),url=URL.createObjectURL(file)
 try{img.src=url;await img.decode()
 const ratio=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas')
 c.width=Math.round(img.naturalWidth*ratio);c.height=Math.round(img.naturalHeight*ratio)
 let ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height)
 return c.toDataURL('image/jpeg',.86)
 }catch{throw Error('手机未能解码图片，请选用 JPG 或 PNG')}finally{URL.revokeObjectURL(url)}
}
let queue=[],db=null,storageOK=true
function storage(mode,task){
 return new Promise((res,rej)=>{
 if(!db)return rej(Error('无暂存空间'))
 const tx=db.transaction('queue',mode),cmd=task(tx.objectStore('queue'))
 tx.oncomplete=()=>res(cmd.result);tx.onabort=tx.onerror=()=>rej(tx.error)
 })
}
async function restore(){
 try{
 db=await new Promise((resolve,reject)=>{const op=indexedDB.open('dianyan-local',1);op.onupgradeneeded=()=>op.result.createObjectStore('queue',{keyPath:'job'});op.onsuccess=()=>resolve(op.result);op.onerror=reject})
 queue=(await storage('readonly',s=>s.getAll())).filter(x=>x.pid===project.id)
 }catch{storageOK=false}
}
async function keep(e){try{await storage('readwrite',s=>s.put(e))}catch{storageOK=false;hint('暂存不可用，请保持此页打开直至上传成功')}}
async function remove(e){
 try{await storage('readwrite',s=>s.delete(e.job))}catch{}
 queue=queue.filter(x=>x.job!==e.job)
}
async function check(file,sample=false,pt=point(selected)){
 if(!pt||queue.some(e=>e.point===pt.id))throw Error('有照片正在同步')
 hint('正在处理照片…')
 const entry={pid:project.id,job:Array.from(crypto.getRandomValues(new Uint32Array(5))).join('-'),point:pt.id,ver:pt.ver,photo:await jpeg(file),sample}
 queue.push(entry);await keep(entry);render();flush()
}
async function flush(){
 if(!worker||busy||!queue.length||!project||queue.every(x=>x.block))return
 busy=true
 try{
 for(let v of [...queue]){
 if(v.block)continue
 try{
 await request('checkin',v);await remove(v);await load().catch(()=>setLive(false));hint('打卡成功，电脑已收到')
 }catch(e){
 if(e.status&&e.status<500){v.block=e.message;await keep(v);await load().catch(()=>{})}
 else{setLive(false);hint(storageOK?'连接中断，照片已暂存':'暂未上传，请不要关闭页面');break}
 }
 }
 }finally{busy=false;drawPhone()}
}
function actInfo(e){return (e.target.closest('[data-act]')||{}).dataset||{}}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if($('#zoom'))$('#zoom').remove();else close()}
 if(e.key==='Enter'&&e.target.matches('g[data-act]'))detail(e.target.dataset.v)
})
document.addEventListener('input',e=>{
 if(e.target.id==='opacity')$('.topphoto').style.opacity=e.target.value/100
 if(e.target.id==='search'){q=e.target.value;$('#listBox').innerHTML=listBox()}
})
document.addEventListener('change',async e=>{
 const f=e.target.files?.[0];if(!f)return
 try{
 if(e.target.id==='attach'){temp=await jpeg(f);$('#editphoto').innerHTML='<img class="editimg" src="'+temp+'">'}
 if(e.target.id==='camera'||e.target.id==='album')await check(f)
 if(e.target.id==='import')await fromScene(f)
 }catch(err){hint(err.message)}
 e.target.value=''
})
document.addEventListener('click',async e=>{
 const {act:a,v}=actInfo(e)
 if(e.target.matches('.backdrop')){close();return}
 if(!a)return
 const b=e.target.closest('button')
 if(b)b.disabled=true
 try{
 switch(a){
 case 'close':close();break
 case 'retry':clearTimeout(retry);start();break
 case 'nav':view=v;filter='all';q='';close();render();window.scrollTo(0,0);break
 case 'filter':filter=v;view='list';q='';render();break
 case 'point':detail(v);break
 case 'expand':sheet('map','','施工点位图',floorplan(true),'large');break
 case 'qr':qrPanel(v);break
 case 'copyURL':copy(phoneURL(v));break
 case 'try':window.open(phoneURL(v),'_blank','noopener');break
 case 'pick':selected=v;history.replaceState(null,'',base+(v?'?p='+v:''));render();window.scrollTo(0,0);break
 case 'edit':editing=point(v).ver;edit(v);break
 case 'zoom':document.body.insertAdjacentHTML('beforeend','<div id="zoom" data-act="unzoom">'+picture(v)+btn('unzoom','关闭','X')+'</div>');break
 case 'unzoom':$('#zoom')?.remove();break
 case 'update':await request('edit',{point:v,ver:editing,req:$('#req').value,photo:temp});await load();detail(v);hint('要求已更新');break
 case 'review':{
 let id=modalId;await request('review',{action:v,note:$('#note').value,point:id,ver:point(id).ver});close();await load();hint(v==='pass'?'已验收通过':'已退回，整改意见已同步');break}
 case 'copyReport':copy(summary());break
 case 'long':exportLong();break
 case 'print':window.print();break
 case 'excel':location.href=api('report.xlsx');break
 case 'switch':location.href='/?id='+v;break
 case 'manual':await manual();break
 case 'create':createPage();break
 case 'blank':await make({template:'cafe'});break
 case 'sample':{
 const p=point(selected),name=p.id==='A01'?(v==='bad'?'blue':'stage'):(v==='bad'?'wrong':'guide')
 await check(await (await fetch('/art/'+name+'.jpg')).blob(),true,p);break}
 case 'discard':sheet('discard',v,'移出暂存队列','<p>这张照片还没有同步。如需保留，请先保存副本。</p>'+btn('drop','确认移出','','danger',v));break
 case 'drop':await remove(queue.find(x=>x.point===v));close();render();break
 case 'download':{let el=document.createElement('a');el.href=queue.find(x=>x.point===v).photo;el.download=v+'-点验.jpg';el.click();break}
 case 'resend':{let r=queue.find(x=>x.point===v);r.block='';r.ver=point(v).ver;await keep(r);flush();break}
 case 'rotateAsk':sheet('rotate','','重置打卡码','<p>本项目原有二维码和已打开的手机页面将失效。请先确认所有手机照片已同步。</p>'+btn('rotate','确认重置','RefreshCw','danger'));break
 case 'rotate':await request('rotate',{});await load();qrPanel();break
 case 'stopAsk':sheet('stop','','停止点验服务','<p>电脑和手机将断开连接，已保存的记录会保留。下次双击「启动点验」继续。</p>'+btn('stop','停止服务','Power','danger'));break
 case 'stop':await request('stop',{});stopped=true;stream.close();close();app.innerHTML='<div class="loader">'+brand+'<h3>服务已停止</h3>双击「启动点验.command」可恢复。</div>';break
 }
 }catch(err){hint(err.message||'操作未完成，请重试');if(err.status===409)load().catch(()=>{})}
 finally{if(b)b.disabled=false}
})
start()
function exportLong(){
 const canvas=document.createElement('canvas'),s=stats()
 canvas.width=1080;canvas.height=490+project.points.length*126
 const g=canvas.getContext('2d'),bar=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
 function txt(t,x,y,px=26,color='#223048',bold=500,max=940){
    g.font=bold+' '+px+'px -apple-system, "PingFang SC", sans-serif'
    g.fillStyle=color
    let v=t
    if(g.measureText(v).width>max){while(v.length&&g.measureText(v+'…').width>max)v=v.slice(0,-1);v+='…'}
    g.fillText(v,x,y)
 }
 bar(0,0,1080,canvas.height,'white');bar(0,0,1080,14,'#ff611e')
 txt('点验   /   施工进度报告',60,84,30,'#d95112',650)
 txt(new Date().toLocaleString('zh-CN'),704,84,23,'#667287')
 txt(project.name,60,174,47,'#1b283f',700)
 txt(project.venue+(project.demo?'   ·   演示数据':''),60,224,26,'#62728b')
 bar(60,260,960,116,'#f4f7f9')
 txt(s.percent+'%',88,337,54,'#07855d',720)
 txt('已验收 '+s.pass+'/'+s.n+'    待复核 '+s.hold+'    需整改 '+s.fix+'    未打卡 '+s.todo,360,330,29,'#253247',570,624)
 project.points.forEach((p,i)=>{
 const y=450+i*126
 bar(60,y-22,6,29,co[p.status]);txt(p.id+'    '+p.label,87,y,31,'#1b283f',620,655)
 txt(states[p.status],905,y,27,co[p.status],630)
 txt(textAi(p),87,y+49,25,'#526173',450,914)
 bar(60,y+82,960,1,'#e3e7ed')
 })
 txt('仅项目内部使用   ·   长文本已节选，详见工作台或 Excel 进度表',60,canvas.height-35,22,'#718298')
 const a=document.createElement('a');a.download='点验-'+project.name+'-进度报告.png';a.href=canvas.toDataURL('image/png');a.click()
}
