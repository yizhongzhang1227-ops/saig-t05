import { localRequest, photoURL } from './local.js'
import { decision, exportReport } from './report-local.js'
import {icons} from './icons.js'
import {drawMap} from './map.js'
import {solve,pointRows} from './scene/solve.js'
import {COLORS} from './scene/model.js'
const $=s=>document.querySelector(s),app=$('#app'),pop=$('#popup'),toast=$('#toast')
const params=new URLSearchParams(location.search),worker=params.get('role')==='worker',base=location.pathname
let project=null,view=params.get('tab')||'hub',pid=params.get('id')||'sample',
selected=params.get('p')||'',modal='',modalId='',live=false,stream=null,retry=0,filter='all',q='',temp=null,busy=false,stopped=false,editing=''
const states={todo:'未打卡',hold:'待复核',fix:'需整改',pass:'已验收'},co={todo:'#8895a9',hold:'#df8a03',fix:'#db4141',pass:'#089868'}
const pages={hub:['LayoutDashboard','项目总览'],plan:['Layers','场序 · 布置方案'],quote:['FileSpreadsheet','点算 · 报价审核'],home:['ClipboardCheck','点验 · 施工验收'],inbox:['MessageSquare','协作消息'],list:['ClipboardList','点位清单'],log:['History','验收记录'],report:['FileText','进度报告'],phone:['QrCode','模拟打卡'],projects:['Layers','项目管理']}
if(!Object.hasOwn(pages,view))view='hub'
const esc=t=>String(t??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
const icon=(name,size=18)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+(icons[name]||'')+'</svg>'
const btn=(a,label,ic='',style='',v='')=>'<button type="button" class="btn '+style+'" data-act="'+a+'" data-v="'+esc(v)+'">'+(ic?icon(ic):'')+label+'</button>'
const tag=k=>'<span class="badge '+k+'"><i></i>'+states[k]+'</span>'
const brand='<div class="brand"><img src="./mark.svg" width="34" alt=""><b>点验</b></div>'
const presence=()=>'<span class="presence">本机评审 · 模拟数据</span>'
const sync=()=>'<span class="sync '+(live?'':'off')+'"><i></i>'+(live?'本浏览器保存':'读取中')+'</span>'
const im=photoURL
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
async function request(route,body){
  let value=await localRequest(pid,worker,route,body)
  if(route==='state')value.evidence=decision(value)
  return value
}
async function load(){
 let n=await request('state',null,6200)
 if(project&&n.id===project.id&&n.rev<project.rev&&live)return
 const first=!project,old=project
 project=n
 if(first){
   pid=n.id;if(!worker){if(['remote','bonjour','lan'].includes(params.get('method')))method=params.get('method')}
   if(!point(selected))selected=''
   document.title=(worker?'点验 · ':'活动工作台 · ')+project.name
   if(worker)await restore()
 }
 if(first||n.rev!==old.rev||!worker&&n.engine!==old.engine){
   if(!(view==='plan'&&studio?.active()&&!worker&&!first))render()
   if(modal==='detail'&&(point(modalId)?.ver!==old?.points.find(p=>p.id===modalId)?.ver||!!submitted(point(modalId))?.rechecked!==!!submitted(old.points.find(p=>p.id===modalId))?.rechecked)){const id=modalId;close();detail(id)}
   if(modal==='qr'){
     if(n.points.some((p,i)=>p.ver!==old.points[i]?.ver&&p.status==='hold'&&(!modalId||modalId===p.id)))close()
     else qrPanel(modalId)
   }
   if(modal==='map')sheet('map','','施工点位图',floorplan(true),'large')
   if(old){
      const diff=n.points.find((p,i)=>p.ver!==old.points[i]?.ver)
      if(diff&&(!worker||diff.id===selected))hint(diff.label+' · '+states[diff.status])
      else if(view!=='inbox'&&n.team?.unread>old.team?.unread)hint(worker?'负责人有新消息，请查看点位对话':'师傅助手发来新进展，打开协作消息查看')
   }
 }
}
function listen(){
  if(!stream){
    if(window.BroadcastChannel){
      stream=new BroadcastChannel('t05-local-20261219')
      stream.onmessage=(ev)=>{if(ev.data===pid)load().catch(()=>setLive(false))}
    }else stream={close(){}}
  }
  setLive(true)
}
async function start(){
 try{await load();listen();flush()}
 catch(e){
 if(e.status===404&&pid!=='sample'&&!project){pid='sample';return start()}
 app.innerHTML='<div class="loader">'+brand+'<t05-appearance></t05-appearance><h3>'+(e.status===403?'请重新扫码':'浏览器本地存储不可用')+'</h3><p>请检查是否允许浏览器使用本地存储，或使用系统浏览器重试。</p>'+btn('retry','重新连接','RefreshCw')+'</div>'
 if(!e.status)retry=setTimeout(start,4000)
 }}
window.addEventListener('online',()=>{if(project&&!stopped){listen();load().catch(()=>{});flush()}})
window.addEventListener('offline',()=>setLive(false))
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&project&&!stopped){load().catch(()=>setLive(false));if(!live)listen();flush()}})
setInterval(()=>{if(!project||stopped||document.hidden)return
  if(!live||!window.BroadcastChannel){load().then(()=>{if(stream?.readyState===2)listen()}).catch(()=>setLive(false))}
  if(worker)flush()
},3800)
setInterval(()=>{if(!document.hidden&&project&&!stopped)load().catch(()=>setLive(false))},18000)

function nav(){
return '<aside><div class="brand"><img src="./mark.svg" width="34" alt=""><b>活动工作台</b></div><div class="role">'+icon('Layers',15)+'蜂鸟创意　/　T05</div><nav>'+Object.entries(pages).map(([id,[ic,n]])=>(id==='list'?'<hr>':'')+btn('nav',n+(id==='inbox'?CC.badge(project.team?.unread):''),ic,id===view?'active':'',id)).join('')+'</nav><div class="navend"><div class="host">'+icon('ShieldCheck',18)+'<span>浏览器暂存<small>仅限模拟资料</small></span></div>'+btn('stopAsk','新建演示副本','Plus','plain')+'</div></aside>'
}
function header(){
 return '<header><div class="projecthead"><button data-act="nav" data-v="projects" class="proj">'+icon('Building2',19)+'<strong>'+esc(project.name)+'</strong>'+icon('ChevronDown',15)+'</button>'+(project.demo?'<span class="demo">演示项目</span>':'')+'</div><div class="row">'+presence()+sync()+'<t05-appearance></t05-appearance>'+btn('nav',CC.badge(project.team?.unread),'Bell','square cc-bell','inbox')+btn('qr','模拟打卡','Smartphone','primary')+'</div></header>'
}
function title(n,sub,tools=''){return '<div class="line title"><div><h1>'+n+'</h1><p>'+sub+'</p></div><div class="row">'+tools+'</div></div>'}
function metrics(){
 let s=stats()
 return '<div class="cards"><button data-act="filter" data-v="pass" class="card progress"><div class="row"><span>验收完成率</span><small>'+s.pass+' / '+s.n+' 已验收</small></div><strong>'+s.percent+'<em>%</em></strong><div class="bar"><b style="width:'+s.percent+'%"></b></div></button>'+
 [['todo','CircleDashed','缺打卡照片'],['hold','Clock3','等待负责人确认'],['fix','CircleAlert','等待补拍']].map(([k,i,l])=>'<button class="card metric '+k+'" data-act="filter" data-v="'+k+'"><div>'+states[k]+'<strong>'+s[k]+'</strong><small>'+l+'</small></div><span>'+icon(i,22)+'</span></button>').join('')+'</div>'
}
function legend(){return '<div class="legend">'+['pass','hold','fix','todo'].map(k=>tag(k)).join('')+'</div>'}
function floorplan(big=false){
 return '<section class="card map"><div class="line panelhead"><h2>'+icon('Layers')+'施工点位图</h2>'+(big?'<t05-appearance></t05-appearance>':'')+btn(big?'close':'expand',big?'关闭':'放大',big?'X':'Maximize','plain')+'</div><div class="gridbg">'+drawMap(project,co,esc)+'</div><div class="line legendline">'+legend()+'<small>点选查看详情</small></div></section>'
}
function todoPanel(){
 let todo=project.points.filter(p=>['hold','fix'].includes(p.status)).sort((a,b)=>last(b).time-last(a).time)
 return '<section class="card todo"><div class="line panelhead"><h2>待跟进 <small class="count">'+todo.length+'</small></h2>'+btn('filter','查看全部','ChevronRight','plain reverse','work')+'</div><div class="tasks">'+(todo.length?todo.map(p=>'<button data-act="point" data-v="'+p.id+'" class="task"><div class="line"><b>'+p.id+' · '+esc(p.label)+'</b>'+tag(p.status)+'</div><div class="row">'+picture(submitted(p)?.photo,'thumb')+'<div><p>'+esc(textAi(p))+'</p><small>'+time(last(p).time)+' · '+(p.status==='hold'?(submitted(p)?.ai.kind==='warn'?'发现差异':'收到打卡'):'已退回')+'</small></div></div></button>').join(''):'<div class="empty">暂无待复核或整改的点位</div>')+'</div></section>'
}
function events(rows,full=false){
 return rows.length?rows.map(e=>'<button class="event" data-act="point" data-v="'+e.point.id+'"><span class="eventico '+e.type+'">'+icon(({hold:'Camera',pass:'Check',fix:'RotateCcw'})[e.type],16)+'</span>'+(full?picture(e.pic,'thumb'):'')+'<div><b>'+esc(e.point.label)+'</b> '+({hold:'提交了照片',pass:'验收通过',fix:'退回整改'})[e.type]+(full?'<p>'+esc((e.supplement?.reviewer||e.reviewer?[(e.supplement||e).reviewer,(e.supplement||e).role].join(' · ')+'　':'')+(e.supplement?.text||e.text||e.ai?.text||''))+'</p>':'')+'</div><small>'+(full&&e.sample?'演示 · ':'')+time(e.time,full)+'</small></button>').join(''):'<div class="empty">暂无验收记录</div>'
}
function home(){
 let s=stats()
 return title('点验 · 施工验收',esc(project.venue)+'　/　'+s.n+' 个点位　·　'+(s.n-s.todo)+' 个已打卡',btn('nav','导出报告','Download','','report'))+metrics()+'<div class="split">'+(s.n<=10?floorplan():listBox())+'<div class="sidecol">'+todoPanel()+'<section class="card activity"><div class="line panelhead"><h2>最新动态</h2>'+btn('nav','全部记录','ChevronRight','plain reverse','log')+'</div>'+events(liveEvents().slice(0,3))+'</section></div></div>'
}
function table(items,report=false){
 return '<div class="scroll"><table><thead><tr><th>点位</th><th>状态</th><th>最近打卡</th><th>验收说明</th>'+(report?'':'<th>操作</th>')+'</tr></thead><tbody>'+items.map(p=>'<tr><td><strong>'+p.id+'　'+esc(p.label)+'</strong></td><td>'+tag(p.status)+'</td><td>'+time(submitted(p)?.time,true)+'</td><td class="comment">'+esc(textAi(p))+'</td>'+(report?'':'<td><div class="row">'+btn('point','查看','','light',p.id)+btn('qr','','QrCode','square',p.id)+'</div></td>')+'</tr>').join('')+'</tbody></table>'+(items.length?'':'<div class="empty">没有符合条件的点位</div>')+'</div>'
}
function listBox(){
 let list=project.points.filter(p=>(filter==='all'||filter===p.status||filter==='work'&&['hold','fix'].includes(p.status))&&(p.id+p.label+p.req).toLowerCase().includes(q.toLowerCase()))
 return '<section class="card list">'+table(list)+'</section>'
}
function listPage(){
 return title('点位清单','点开任意点位，查看参考图、拍摄记录和验收要求。',btn('nav','选择打卡点位','Printer','','phone'))+'<div class="line controls"><div class="row chips">'+Object.entries({all:'全部',work:'待跟进',...states}).map(([k,t])=>btn('filter',t,'',k===filter?'on':'',k)).join('')+'</div><label class="search">'+icon('Search',16)+'<input id="search" placeholder="搜索点位或要求" value="'+esc(q)+'"></label></div><div id="listBox">'+listBox()+'</div>'
}
function decisionForm(p,a,draft){
 if(!a)return ''
 let d=project.evidence.rows.find(x=>x.id===p.id),missing=d.missing
 let who=sessionStorage.getItem('t05-eval-reviewer')||'',role=sessionStorage.getItem('t05-eval-role')||''
 let prior=p.status==='hold'?'':('<section class="decisionPrior"><strong>'+esc(d.verdict)+'　·　'+esc(d.reviewer)+'</strong><p>'+esc(d.reason)+'</p></section>')
 if(p.status==='fix'&&!missing)return prior
 return prior+'<div class="verify idverify"><h3>'+(missing?'补录原决定的复核信息':p.status==='pass'?'重新退回整改':'填写验收决定')+'</h3><div class="revFields"><label>复核人姓名或工号<input id="reviewer" maxlength="32" placeholder="请使用演示姓名或编号" value="'+esc(who)+'"></label><label>岗位 / 身份<input id="role" maxlength="24" placeholder="例如　现场主管" value="'+esc(role)+'"></label></div><label>验收或退回的具体原因<textarea id="note" maxlength="300" rows="2" placeholder="请写明核对了哪些要求，哪些通过或仍需整改">'+esc(draft)+'</textarea></label><div class="row">'+(missing?btn('review','补录原决定','Save','primary','supplement'):'')+(p.status!=='fix'?btn('review','退回整改','RotateCcw','danger','fix'):'')+(p.status==='hold'?btn('review','验收通过','Check','green','pass'):'')+'</div><p>身份由复核人登记，系统不代签。'+(missing?'补录单独留痕，不改变原验收状态。':'通过或退回均须说明依据。')+'</p></div>'
}
function evCard(r){
 const yes=r.status==='pass',todo=r.status==='todo'
 const action=r.archive?'':btn('point',r.missing?'补录资料':r.status==='hold'?'作出决定':todo?'进入打卡':yes?'查看记录':'跟进整改','ChevronRight','reverse '+(r.status==='hold'?'primary':''),r.id)
 const pic=(file,caption,lack)=>'<figure><figcaption>'+caption+'</figcaption>'+(file?'<button class="raw" data-act="zoom" data-v="'+esc(file)+'">'+picture(file,'',caption)+'</button>':'<div class="noimg">'+icon('Image',24)+lack+'</div>')+'</figure>'
 const line=(k,v)=>'<div class="evLine"><span>'+k+'</span><b>'+esc(v)+'</b></div>'
 return '<section class="evidenceRow card" data-key="'+r.id+'"><div class="line evTop"><h2>'+esc(r.id+' · '+r.label)+'<span class="badge '+r.status+'"><i></i>'+esc(r.verdict)+'</span>'+(r.missing?'<small class="supp">资料待补</small>':'')+'</h2><small>'+esc(r.number)+'</small></div><div class="evGrid"><div class="evPair">'+pic(r.ref,'设计参考','未提供参考图')+pic(r.photo,'现场打卡'+(r.sample?' · 模拟图':''),'缺少现场照片')+'</div><div class="evInfo">'+line('复核人',r.reviewer)+line('判断依据',r.reason)+line('下一步',r.next)+'<details><summary>施工要求与视觉提示</summary>'+line('施工要求',r.req)+line('视觉提示',r.ai)+'</details></div></div><div class="line evBottom"><small>打卡 '+r.submitted+'　　复核 '+r.time+(r.extra?'　　补录 '+r.extra:'')+'</small>'+action+'</div></section>'
}
function report(){
 const d=project.evidence
 if(!d)return '<section class="card empty">请重新启动 2.3 版工作台，读取最新验收记录。</section>'
 const groups=[['问题与待决策',d.rows.filter(p=>p.priority<3)],['待补录复核资料',d.rows.filter(p=>p.priority===3)],['已验收归档',d.rows.filter(p=>p.priority===4)],['历史决策与此前打卡',d.past]]
 return title('进度报告','按问题和待决策事项排序。补拍保留上一轮记录。',btn('copyReport','复制图文','Copy')+btn('long','长图','Image')+btn('print','打印','Printer')+btn('pdf','下载 PDF','FileDown')+btn('excel','导出 Excel','Download','primary'))+
 '<div class="rptBody"><section class="card evTitle"><div class="line"><h2>'+icon('ClipboardCheck',22)+'验收决策单</h2><span>单号 '+esc(d.code)+'</span></div><h3>'+esc(d.title)+'</h3><div class="evCount">'+esc(d.summary)+'</div><p>'+esc(d.venue)+'　·　'+d.created+'　·　仅供项目内部使用</p></section>'+
 groups.map(([t,items])=>!items.length?'':'<div class="evGroup"><h2>'+t+' <small>'+items.length+'</small></h2>'+items.map(evCard).join('')+'</div>').join('')+'<p class="foot">复核人由本人登记，视觉提示仅供参考。历史记录不重复计入进度。</p></div>'
}
async function exportFile(kind){
 hint('正在生成本页报告…')
 hint(await exportReport(project,kind,im))
}
let method=''
const workURL=(id='')=>'./?role=worker&id='+encodeURIComponent(pid)+(id?'&p='+encodeURIComponent(id):'')
function codes(){
 return title('师傅端模拟打卡','同一浏览器内切换角色或打开新标签体验验收。完整跨设备服务需在本机运行源码。',btn('qr','全部点位','Smartphone'))+'<div class="projectlist">'+project.points.map(p=>'<section class="card pitem">'+picture(p.ref,'thumb')+'<div><h3>'+esc(p.id)+' · '+esc(p.label)+'</h3><p>'+esc(p.req)+'</p></div>'+tag(p.status)+btn('qr','去打卡','ArrowRight','',p.id)+'</section>').join('')+'</div>'
}
function projectsPage(){
 return title('项目管理','每个项目独立保存点位、照片和验收进度。',btn('create','导入 / 手动建点','FileUp')+btn('s-new','新建活动','Plus','primary'))+'<div class="projectlist">'+project.choices.map(x=>'<section class="card pitem"><span class="building">'+icon('Building2',24)+'</span><div><h3>'+esc(x.name)+'</h3><p>'+esc(x.venue)+(x.demo?'　·　演示':'')+'</p></div>'+(x.id===pid?'<span class="demo">使用中</span>':btn('switch','进入','ArrowRight','',x.id))+'</section>').join('')+'</div><section class="card setting"><h2>浏览器评审版</h2><p>当前仅使用本机 IndexedDB，数据留在此浏览器，其他设备不共享。可新建一份演示副本，原有项目不会被清空。</p>'+btn('stopAsk','新建演示副本','Plus','primary')+'</section>'
}
function notice(){
 const text=worker?'师傅端 · 本浏览器内模拟，勿用真实照片':'浏览器评审版 · 仅用模拟材料，数据仅存本机'
 const help=view==='plan'?'调整方案 → 切换视角 → 导出方案包':view==='quote'?'试改 5 处 → 对照差异 → 修正后导出':view==='home'?'模拟打卡 → 主舞台 → 试拍演示图 → 负责人复核':''
 return '<div class="review-band"><b>'+text+'</b><span>'+help+'</span><div>'+(worker?'<a href="./?id='+pid+'&tab=home'+(selected?'&point='+encodeURIComponent(selected):'')+'">返回负责人复核 →</a>':btn('stopAsk','新演示','Plus','plain'))+'<button data-act="about">版本说明</button></div></div>'
}
// The static review site keeps a checked set of model examples. The local service
// gets just one of six keys, never the project, prices, locations, or photos.
const guidance = {
  "plan": [
    "布置方案交接",
    "带着初步点位图到现场逐点核对场地尺寸、承重与电源位置，并把与物料表不符处标注出来。按动线图沿人员与物料通路实走一遍，核对通道净宽、卸货口和临时堆放点是否与物料表所标位置一致。"
  ],
  "tight": [
    "布置方案超出预算",
    "请对照活动方案与预算表逐项标注不可删的核心点位及其布置费用，锁定核心点位预算范围。再按优先级清单对照报价单与实际使用需求复核附加布置项，将可删减项整理后提交负责人确认。"
  ],
  "quote": [
    "报价复核",
    "请将报价中的每个点位逐项对照图纸点位表和现场确认记录，核实名称、位置与数量是否对应。再将计量单位对照清单及合同约定单位，并把报价版本与最新版本号、日期和变更记录比对，标注差异待人工复核。"
  ],
  "delta": [
    "报价存在差异",
    "先对照点位基准清单逐项核对现场报价的项目名称、点位数量和计量单位，标记漏项、重项及口径不一致项。再依据图纸或现场计量记录复核已标记项的数量与单价取值依据，列出需人工确认的差异清单。"
  ],
  "fix": [
    "现场有整改项",
    "请负责人对照现场点位图和整改清单，向施工人员逐项指认待整改点位并让其复述确认。请施工人员整改后按原拍摄角度补拍点位照片，由负责人对照整改清单逐项核验并留存复核记录。"
  ],
  "check": [
    "验收交接",
    "复核施工点位时，将参考图、实际照片与签认人逐项对照标注，标出不一致和缺失项。归档前，对照验收依据核对点位编号、影像资料和签认记录是否齐全，缺项如实列明待补。"
  ]
}
function showAdvice() {
    const topic = view === 'plan' ? ($('.stagework .over') ? 'tight' : 'plan')
        : view === 'quote' ? ($('.audit.dirty') ? 'delta' : 'quote')
        : stats().fix ? 'fix' : 'check'
    const [title, sample] = guidance[topic]
    sheet('advice', '', 'AI 复核建议',
        '<h3>'+title+'</h3><p id="adviceSource" role="status"></p>' +
        '<div class="intro" id="adviceText"></div>' +
        '<p>DeepSeek V4.1 Flash 1214 [11] · 供人工复核</p>' +
        '<p>按问题类别匹配预生成示例。未读取项目原文，实时生成需运行新版工作台。</p>')
    const source = $('#adviceSource'), text = $('#adviceText')
    source.textContent = '离线示例'
    text.textContent = sample
}

function render(){CC.before();baseRender();CC.after()}
function baseRender(){
 if(!project||stopped)return
 if(worker)return drawPhone()
 document.body.dataset.view=view
 app.innerHTML=nav()+'<main>'+notice()+header()+'<div class="content">'+({inbox,hub:studio.hub,plan:studio.plan,quote:studio.quotePage,home,list:listPage,log:()=>title('验收记录','按最新操作排序。点击记录可回看对应点位的全部照片。')+'<section class="card logs">'+events(liveEvents(),true)+'</section>',phone:codes,report,projects:projectsPage})[view]()+'</div></main>'
 if (['hub','plan','quote','home','report'].includes(view)) {
   document.querySelector('.content > .title > .row')?.insertAdjacentHTML('afterbegin',btn('advice','AI 复核建议','','light'))
 }
 if(['hub','plan'].includes(view))studio.paint()
}
function sheet(name,id,title,body,wide=''){
 modal=name;modalId=id
 pop.innerHTML='<div class="backdrop"><section class="dialog '+wide+'" role="dialog" aria-modal="true"><div class="line dhead"><h2>'+title+'</h2><t05-appearance></t05-appearance>'+btn('close','','X','square')+'</div><div class="dbody">'+body+'</div></section></div>'
 document.body.classList.add('locked')
}
function close(){pop.innerHTML='';modal='';modalId='';document.body.classList.remove('locked')}
function qrPanel(id=''){
 const target=id||'A01',p=point(target),url=workURL(p?target:'')
 sheet('worker',id,'师傅端模拟打卡','<h3>'+esc(p?p.id+' · '+p.label:project.name)+'</h3><p>先用蓝色错版提交，再到负责人端退回整改，换陶橙色样图补拍。请仅使用模拟图片。</p><div class="workers"><a class="btn primary" href="'+url+'">进入师傅端</a><a class="btn" href="'+url+'" target="_blank" rel="noopener">在新标签打开</a></div><p>两个标签共用当前浏览器数据。手机扫码、跨设备协作和本地模型请运行完整版本。</p>')
}
function compare(ai,old){
 if(!ai)return ''
 return '<div class="verdict '+ai.kind+'"><div class="line"><b>'+icon(ai.kind==='warn'?'CircleAlert':'ScanSearch')+({warn:'发现具体差异',same:'初检未见明显冲突',review:'待人工确认'})[ai.kind]+'</b><small>'+(old?'重新评估 · ':'')+esc(ai.engine)+'</small></div><p>'+esc(ai.text)+'</p>'+(ai.checks||[]).map(([n,t])=>'<div class="evidence"><b>'+esc(n)+'</b><span>'+esc(t)+'</span></div>').join('')+'</div>'
}
function detail(id){
 let p=point(id),a=submitted(p),h=last(p),open=p.status!=='pass',draft=modal==='detail'&&modalId===id?$('#note')?.value||'':''
 let timeline=p.history.map((e,i)=>'<div class="historyrow">'+(e.photo?'<button class="raw" data-act="zoom" data-v="'+e.photo+'">'+picture(e.photo,'thumb')+'</button>':'<span class="eventico '+e.type+'">'+icon(e.type==='fix'?'RotateCcw':'Check')+'</span>')+'<div><b>'+({hold:'提交打卡',pass:'验收通过',fix:'退回整改'})[e.type]+'</b><small>　'+time(e.time,true)+(e.sample?' · 演示':'')+'</small><p>'+esc((e.supplement?.reviewer||e.reviewer?[(e.supplement||e).reviewer,(e.supplement||e).role].join(' · ')+'　':'')+(e.supplement?.text||e.text||e.ai?.text||''))+'</p></div></div>').reverse().join('')
 const ref=a?.ref||p.ref
 sheet('detail',id,esc(p.id+' · '+p.label),'<div class="line dtop">'+tag(p.status)+'<div class="row">'+(!a||p.status==='fix'?btn('edit','编辑要求','Pencil','plain',id):'')+btn('qr','师傅端','QrCode','plain',id)+'</div></div><p class="req">'+esc(p.req)+'</p>'+
 '<div class="pictures">'+[['设计参考',ref],['最近打卡'+(a?.sample?' · 演示':''),a?.photo]].map(([n,f])=>'<div><small>'+n+'</small>'+(f?'<button data-act="zoom" class="raw pic" data-v="'+f+'">'+picture(f)+'</button>':'<div class="noimg pic">'+icon('Image',28)+(n==='设计参考'?'请添加参考图':'等待师傅拍照')+'</div>')+'</div>').join('')+'</div>'+
 (a&&ref?'<details class="overlay"><summary>叠图比对</summary><div class="overlayimg">'+picture(ref)+picture(a.photo,'topphoto')+'</div><label>参考图 <input type="range" id="opacity" value="50" min="0" max="100"> 现场图</label></details>':'')+compare(a?.ai,a?.rechecked)+studio.billSummary(id)+chatLink(id)+
 (p.status==='fix'?'<div class="alert">整改要求　'+esc(h.text)+'</div>'+((a?.ref!==p.ref||a?.req!==p.req)?'<p>以上为历史打卡对比，最新参考图已更新至师傅端。</p>':''):'')+
 decisionForm(p,a,draft)+
 (!a?btn('qr','进入师傅端模拟打卡','QrCode','primary full',id):'')+(timeline?'<h3 class="histtitle">打卡与验收记录</h3>'+timeline:''),'wide')
}
function edit(id){
 const p=point(id);temp=null
 sheet('edit',id,'编辑验收要求','<h3>'+esc(p.label)+'</h3><p>参考图建议与现场保持相似角度，便于本机比对。</p><div id="editphoto">'+picture(p.ref,'editimg')+'</div><label class="btn picker">'+icon('ImagePlus')+'更换参考图<input type="file" id="attach" accept="image/*"></label><label class="field">施工要求<textarea id="req" maxlength="300">'+esc(p.req)+'</textarea></label>'+btn('update','保存要求','Save','primary full',id))
}
function createPage(){
 sheet('create','','新建项目','<div class="choose"><label class="btn picker">'+icon('FileUp')+'导入「场序」工程 JSON<input type="file" accept=".json,application/json" id="import"></label>'+btn('blank','复制空白江岸咖啡案例','Layers')+'</div><p>导入点位、位置和尺寸，后续在点位详情中添加各自的效果图。原项目保持不变。</p><hr><h3>手动创建</h3><label class="field">项目名称<input id="newname" placeholder="例如　春季品牌发布会" maxlength="48"></label><label class="field">场地<input id="venue" placeholder="一号展厅" maxlength="32"></label><label class="field">点位名称，每行一个<textarea rows="5" id="pts" placeholder="主舞台&#10;入口签到&#10;茶歇台"></textarea></label><p>手动点位按顺序示意排布。超过 10 个点位时采用清单视图。</p>'+btn('manual','创建项目','Plus','primary full'))
}
async function make(body){
 let p=await request('create',body);location.assign('./?id='+p.id+'&tab=list')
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
 CC.inline(project,p)+
 (queued?'<section class="queue">'+picture('', 'hidden')+'<img src="'+queued.photo+'" class="thumb"><b>'+(queued.block?'待处理的照片':busy?'正在同步照片…':'照片已暂存，联网后自动同步')+'</b><p>'+esc(queued.block||'请保留此页面，等待电脑确认。')+'</p><div class="row">'+btn('download','保存副本','Download','',p.id)+(queued.block&&p.status!=='pass'?btn('resend','按最新状态重发','','primary',p.id):'')+btn('discard','移出队列','','',p.id)+'</div></section>':'')+
 (submit?'<div class="capture"><p>只使用模拟图片。试用可展开下方「用演示图试打卡」。</p><div class="row">'+camera('camera',a?'重新拍照':'拍照打卡','Camera','primary',true)+camera('album','相册','Images','',false)+'</div></div>':'')+
 (submit&&project.demo&&['A01','C05'].includes(p.id)?'<details class="samples" open><summary>用演示图试打卡</summary><div class="row">'+btn('sample','蓝色错版','Image','','bad')+btn('sample','陶橙正确版','Image','','ok')+'</div><p>使用示意图并标记为演示记录。</p></details>':'')
 :'<h1>选择打卡点位</h1><div class="mList">'+list+'</div>'
 app.innerHTML=notice()+'<article class="mobile"><div class="line mobilebrand">'+brand+sync()+'<t05-appearance></t05-appearance></div><div class="mproject">'+esc(project.name)+(project.demo?'　·　演示':'')+'</div>'+(!p&&queue.length?'<div class="alert">本机有 '+queue.length+' 张照片待同步。'+queue.map(x=>btn('pick',esc(x.point),'','plain',x.point)).join('')+'</div>':'')+body+'<p class="foot">'+icon('ShieldCheck',14)+'照片仅存本浏览器，请勿上传真实资料</p></article>'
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
 db=await new Promise((resolve,reject)=>{const op=indexedDB.open('t05-eval-local',1);op.onupgradeneeded=()=>op.result.createObjectStore('queue',{keyPath:'job'});op.onsuccess=()=>resolve(op.result);op.onerror=reject})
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
 await request('checkin',v);await remove(v);await load().catch(()=>setLive(false));hint('打卡成功，负责人视图已更新')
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
 if(['import','fileplan','underlay','sitephoto'].includes(e.target.id))await studio.loadFile(e.target)
 }catch(err){hint(err.message)}
 e.target.value=''
})
document.addEventListener('click',async e=>{
 if(e.target.closest('t05-appearance'))return
 const {act:a,v}=actInfo(e)
 if(e.target.matches('.backdrop')){close();return}
 if(!a)return
 const b=e.target.closest('button')
 if(b)b.disabled=true
 try{
 if(a.startsWith('s-')&&!worker){await studio.run(a.slice(2),v);return}
 switch(a){
 case 'about':sheet('about','','T05 活动工作台 · 评审版','<p>场序的布局、三维示意、物料打包与点算的金额核对在浏览器中运行。点验支持同一浏览器内的打卡、状态联动、主色比较、人工复核和报告导出。消息为本机模拟，提醒依赖浏览器打开。AI 复核建议取自 DeepSeek V4.1 Flash 1214 [11] 的离线示例，按问题类型本地匹配。实时建议需启动本机服务。</p><p>使用演示姓名和示意图。各设备独立保存。跨设备连接、推送、CLIP 与 Apple Vision 需运行源码。</p><p><a href="https://github.com/yizhongzhang1227-ops/saig-t05/blob/main/REPLAY.md" target="_blank" rel="noopener">完整版本与复演说明 ↗</a></p>');break
 case 'fresh':{const o=await request('create',{template:'demo'});location.assign('./?id='+o.id+'&tab='+view);break}
 case 'g-options':settings();break
 case 'advice':showAdvice();break
 case 'close':close();break
 case 'retry':clearTimeout(retry);start();break
 case 'nav':studio.reset();go(v);break
 case 'filter':filter=v;view='list';q='';render();break
 case 'point':detail(v);break
 case 'expand':sheet('map','','施工点位图',floorplan(true),'large');break
 case 'qr':qrPanel(v);break

 case 'pick':selected=v;history.replaceState(null,'',base+'?role=worker&id='+pid+(v?'&p='+v:''));render();window.scrollTo(0,0);break
 case 'edit':editing=point(v).ver;edit(v);break
 case 'zoom':document.body.insertAdjacentHTML('beforeend','<div id="zoom" data-act="unzoom">'+picture(v)+'<div class="row"><t05-appearance></t05-appearance>'+btn('unzoom','关闭','X')+'</div></div>');break
 case 'unzoom':$('#zoom')?.remove();break
 case 'update':await request('edit',{point:v,ver:editing,req:$('#req').value,photo:temp});await load();detail(v);hint('要求已更新');break
 case 'review':{
 let id=modalId,reviewer=$('#reviewer').value.trim(),role=$('#role').value.trim(),note=$('#note').value.trim()
 if(!reviewer||!role||note.length<4)throw Error('请填写复核人、岗位和具体理由（至少 4 字）')
 await request(v==='supplement'?'supplement':'review',{action:v,reviewer,role,note,point:id,ver:point(id).ver})
 sessionStorage.setItem('t05-eval-reviewer',reviewer);sessionStorage.setItem('t05-eval-role',role)
 close();await load();hint(v==='supplement'?'已补录，原决定不变':v==='pass'?'已验收通过':'已退回，整改意见已同步');break}
 case 'copyReport':case 'long':case 'pdf':case 'excel':await exportFile(a);break
 case 'print':if(view==='report')await Promise.all([...document.querySelectorAll('.evPair img')].map(i=>i.decode().catch(()=>{})));window.print();break
 case 'switch':location.href='./?id='+v;break
 case 'manual':await manual();break
 case 'create':createPage();break
 case 'blank':await make({template:'cafe'});break
 case 'sample':{
 const p=point(selected),name=p.id==='A01'?(v==='bad'?'blue':'stage'):(v==='bad'?'wrong':'guide')
 await check(await (await fetch('./art/'+name+'.jpg')).blob(),true,p);break}
 case 'discard':sheet('discard',v,'移出暂存队列','<p>这张照片还没有同步。如需保留，请先保存副本。</p>'+btn('drop','确认移出','','danger',v));break
 case 'drop':await remove(queue.find(x=>x.point===v));close();render();break
 case 'download':{let el=document.createElement('a');el.href=queue.find(x=>x.point===v).photo;el.download=v+'-点验.jpg';el.click();break}
 case 'resend':{let r=queue.find(x=>x.point===v);r.block='';r.ver=point(v).ver;await keep(r);flush();break}
 case 'stopAsk':sheet('freshAsk','','新建演示副本','<p>从原始示例重新开始，现有记录保留在项目管理里。</p>'+btn('fresh','新建并进入','Plus','primary'));break
 }
 }catch(err){hint(err.message||'操作未完成，请重试');if(err.status===409)load().catch(()=>{})}
 finally{if(b)b.disabled=false}
})
let studio=null
function go(v,top=true){
 view=v;filter='all';q='';close()
 history.replaceState(null,'','./?id='+pid+'&tab='+v)
 render();if(top)window.scrollTo(0,0)
}
const CC=window.Coop
let threadId=''
function chatLink(id){
 const h=project.team?.threads[id]
 return '<div class="line cc-detail"><span>现场沟通 '+CC.badge(h?.unread)+'</span>'+CC.button('select','打开对话 →',id)+'</div>'
}
function inbox(){
 const t=project.team,r=project.remote,sel=threadId&&point(threadId)?threadId:CC.sort(project)[0].id
 threadId=sel
 let active=Object.entries(t.threads).filter(i=>i[1].timer).sort((a,b)=>a[1].timer.at-b[1].timer.at)
 const row=active.length?active.map(([k,c])=>CC.button('select',k+' · '+CC.fmt(c.timer.at)+' 跟进',k)).join(''):'<small>暂无定时跟进</small>'
 return title('协作消息','师傅助手汇报现场，老板助手跟进未完成的事项。',btn('g-options','提醒设置','Settings2'))+
 '<div class="cc-summary card"><div><div class="row"><b>'+icon('Radio',16)+' 老板助手</b><small>项目简报</small></div><h2>'+esc(t.digest)+'</h2><div class="cc-timechips">'+row+'</div></div><div class="cc-notif"><strong>'+t.unread+'</strong><span>条未读</span><small>手机 · '+esc(t.push)+'<br>Mac · '+(t.mac?'已启用':'未启用')+'</small></div></div>'+
 '<div class="cc-desk card"><div class="cc-index"><h3>点位对话 <small>'+project.points.length+'</small></h3><div>'+CC.directory(project,sel)+'</div></div><div class="cc-chat">'+CC.thread(project,sel,true)+'<div class="cc-goto">'+btn('point','查看现场照片与验收','ArrowRight','plain reverse',sel)+'</div></div></div>'
}
function settings(){
 let t=project.team
 sheet('settings','','同一浏览器内的跟进提醒','<p>页面打开时在当前项目中提醒。完整的系统推送和跨设备协议需要本机服务。</p><div class="cc-choose">'+[1,5,10,15,30,60,0].map(n=>CC.button('delay',n?n+' 分钟':'关闭默认提醒',String(n),n===t.delay?'active':'')).join('')+'</div>')
}
CC.mount({data:()=>project,owner:!worker,send:async d=>{let r=await request('team',d);await load();return r},draw:()=>{render()},notice:hint,extra:async(k,v)=>{
 if(worker)return
 if(k==='select'){close();threadId=v;go('inbox',false)}
 if(k==='delay'){await request('team',{act:'prefs',delay:+v});await load();settings()}
}})

async function boot(){
 if(!worker){
   const desk=await import('./studio/desk.js')
   studio=desk.init({get:()=>({project,view}),esc,btn,icon,detail,go,tag,stats,hint,sheet,close,request,jpeg})
 }
 await start()
 if(!worker&&project&&params.has('code'))qrPanel(point(params.get('code'))?params.get('code'):'')
 else if(!worker&&project&&point(params.get('point')))detail(params.get('point'))
}
boot().catch(()=>{app.innerHTML='<div class="loader">页面加载失败，请在支持本地存储的浏览器中刷新重试。</div>'})
