import {solve,pointRows} from './scene/solve.mjs'
import {sample,validate,TIERS,TYPES,COLORS,PRICES,parseBrief,money,labels,ranges,qtyUnit} from './scene/model.mjs'
import {renderRoom} from './scene/scene.mjs'
import {planSVG} from './scene/plan.mjs'
import {findChanges} from './scene/opt.mjs'
import {materialize,pack} from './scene/book.mjs'
import {xlsx} from './scene/xlsx.mjs'
import {compute,repair,fromPoint,cash,qtyfmt,checkData,uid} from './bill.mjs'
const $=s=>document.querySelector(s),clone=a=>JSON.parse(JSON.stringify(a))
export function init(api){
const {get,esc:E,btn:B,icon:I,detail,go,tag,stats,hint,sheet,close,request,jpeg}=api
let scene,layout,quote,quoteRev,editor,preview,angle='front',focus='',locked=false,busy=false
const pj=()=>get().project
const nameOf=p=>pj().points.find(t=>t.id===p)?.label||'全场服务'
const makeBill=(c,l)=>{
 let x={title:c.name,client:c.venue,serial:'T05-'+pj().id.slice(-6).toUpperCase(),date:new Date().toLocaleDateString('sv-SE'),tax:String(c.tax),stdTax:String(c.tax),original:'',literal:'',materials:[],points:[],lines:[]}
 l.items.forEach((o,i)=>{
  let id='L'+String(i+1).padStart(2,'0'),sku=o.key.toUpperCase(),area=o.unit==='㎡'
  const [w,h]=area?o.why.split(' × '):['','']
  if(!x.materials.some(m=>m.id===sku))x.materials.push({id:sku,name:o.label,spec:o.material,u:o.unit,price:(o.price/100).toFixed(2)})
  let p={id,name:o.id+' '+o.label,sku,w,h,q:String(area?1:o.qty),point:o.id,kind:o.key,spec:o.spec}
  x.points.push(p);x.lines.push(fromPoint(x,p))
 })
 checkData(x)
 if(compute(x).standard!==BigInt(l.total))throw Error('方案和清单金额不一致，请重新核对计量数据')
 return x
}
function model(){
 const p=pj()
 if(scene===undefined){
   scene=p.plan||(p.demo?{...sample(),style:'terra',width:16,length:22,stage:8,people:80,wall:false,budget:18000,name:p.name,venue:p.venue,brief:'江岸咖啡冬季新品发布会，80 人，16 × 22 米旧仓展厅。陶橙色，主舞台 8 × 3 米，保留签到台和茶歇，不需要合影墙。'}:null)
   if(scene){
     layout=solve(scene)
     const ref=pointRows(scene,layout).filter(x=>x.kind!=='obstacle')
     if(ref.length!==p.points.length||ref.some(q=>!p.points.some(t=>t.id===q.id&&t.x===q.x&&t.y===q.y))){scene=null;return}
   }
 }
 if(scene&&(!quote||quoteRev!==(p.ledger?.v||0))&&!locked){
   quoteRev=p.ledger?.v||0;quote=quoteRev?clone(p.ledger.value):makeBill(scene,layout)
 }
}
const action=(a,t,ic='',cls='',v='')=>B('s-'+a,t,ic,cls,v)
const head=(n,sub,tools)=>'<div class="line title"><div><h1>'+n+'</h1><p>'+E(sub)+'</p></div><div class="row">'+tools+'</div></div>'
const row=(k,l)=>'<div class="line dataLine"><small>'+k+'</small><b>'+l+'</b></div>'
const empty=()=>'<section class="card noPlan">'+I('Layers',36)+'<h2>这个项目只有现场点位</h2><p>原始打卡记录保留在「点验」。新建活动或导入场序工程后，即可关联设计与报价。</p>'+action('new','新建活动方案','Plus','primary')+'</section>'
const tab=(v,n)=>B('nav',n,'ArrowRight','reverse',v)
function hub(){
 model();const p=pj(),s=stats(),r=quote&&compute(quote)
 const newest=p.points.filter(q=>q.history.length).sort((a,b)=>b.history.at(-1).time-a.history.at(-1).time)
 const summary=[['plan','26','场序','布置方案',scene?layout.served+' '+qtyUnit(scene.type)+'　·　'+Object.keys(layout.items).length+' 项物料及服务':'新建布置方案','Layers'],['quote','27','点算','报价核对',r?(r.issues.length?r.issues.length+' 项待核对':'报价与方案一致'):'等待方案','FileSpreadsheet'],['home','28','点验','施工验收',s.pass+' / '+s.n+' 已验收　·　'+s.hold+' 待复核','ClipboardCheck']]
 return head('项目总览',p.venue+'　/　'+(scene?TYPES[scene.type]+'　·　'+scene.width+' × '+scene.length+' m':'现场点位清单'),action('new','新建活动','Plus','primary'))+
 '<div class="hubHero card"><div class="heropic"><div id="roomview"></div><span class="onstage">方案效果示意</span></div><div class="baseinfo"><div class="eyebrow">项目进展</div><h2>'+E(p.name)+'</h2>'+row('含税报价',r?'¥'+cash(r.total):'—')+row('报价核对',r?(r.issues.length?'<i>'+r.issues.length+' 处差异</i>':'<b class="oktext">已对齐</b>'):'—')+row('验收进度',s.percent+'%')+'<div class="bar"><b style="width:'+s.percent+'%"></b></div>'+B('nav','查看现场进度','ArrowRight','primary reverse full','home')+'</div></div>'+
 '<div class="stages">'+summary.map(([id,k,n,t,d,ic])=>'<button class="card stageTile" data-act="nav" data-v="'+id+'"><div class="line"><span class="squareicon">'+I(ic,22)+'</span><small>T05　/　'+k+'</small></div><h2>'+n+' <span>·</span> '+t+I('ArrowUpRight')+'</h2><p>'+d+'</p></button>').join('')+'</div>'+
 '<section class="card recent"><div class="line"><h2>最近验收</h2>'+B('nav','全部点位','ChevronRight','plain reverse','list')+'</div>'+newest.slice(0,3).map(q=>'<button class="recLine" data-act="point" data-v="'+q.id+'"><b>'+q.id+'　'+E(q.label)+'</b><p>'+E(q.history.at(-1).text||q.history.at(-1).ai?.text)+'</p>'+tag(q.status)+I('ChevronRight',15)+'</button>').join('')+(!newest.length?'<p>还没有打卡记录。请在「手机打卡」获取点位码。</p>':'')+'</section>'
}
const cameras={front:'正面',side:'侧面',iso:'鸟瞰',back:'入口',floor:'平面图'}
const tabs=()=>'<div class="row modebar">'+Object.entries(cameras).map(([k,n])=>action('cam',n,'',angle===k?'sel':'',k)).join('')+'</div>'
function paint(){
 let el=$('#roomview');if(!el)return
 let editing=editor&&get().view==='plan',c=editing?editor:scene,l=editing?preview:layout
 if(!c){el.innerHTML='<div class="noimg">此项目尚未创建布置方案</div>';return}
 const v=get().view==='hub'?'front':angle
 const def=pj().demo&&!editing&&!pj().plan&&v!=='floor'&&v!=='back'
 if(def){el.innerHTML='<img alt="江岸咖啡 · 方案效果示意" src="/art/'+(v==='front'?'stage':v)+'.jpg">';return}
 if(v==='floor'){el.innerHTML=planSVG(c,l).svg;return}
 if(c.photo&&v==='input'){el.innerHTML='<img src="'+E(c.photo)+'">';return}
 el.replaceChildren(renderRoom(c,l,v,1280,768))
}
function plan(){
 model();if(!scene&&!editor)return empty()
 if(editor)return editPage()
 return head('场序 · 布置方案','方案、用料与验收要求共用点位编号。',action('edit','调整方案','Pencil')+action('pack','导出方案包','Download')+B('nav','核对报价','ArrowRight','primary reverse','quote'))+
 '<div class="stagework"><section class="card room"><div class="line"><h2>空间预览</h2>'+tabs()+'</div><div id="roomview"></div><p>'+E(layout.sections[0][1])+'</p></section><section class="card specification"><h2>活动参数</h2>'+row('活动形式',TYPES[scene.type])+row('配置',TIERS[layout.tier]+' · '+COLORS[scene.style].label)+row('场地尺寸',[scene.width,scene.length,scene.height].join(' × ')+' m')+row('主舞台',scene.stage+' × '+scene.depth+' m')+row('实际容纳',layout.served+' '+qtyUnit(scene.type))+row('主通道',scene.aisle+' m')+row('含税预算',scene.budget?money(Math.round(scene.budget*100)):'未限定')+row('标准报价',money(layout.total))+
 (layout.over?'<p class="over">超出预算 '+money(-layout.delta)+'</p>':'')+action('json','导出场序工程','Download','full')+'</section></div>'+
 '<section class="card breakdown"><div class="line"><h2>点位与用料</h2><span>总计 '+pj().points.length+' 个点位</span></div>'+pj().points.map(p=>'<div class="linkpoint"><b>'+E(p.id+' · '+p.label)+'</b><span>'+E(p.spec)+'</span><p>'+E(layout.items.filter(a=>a.id.split(' / ').includes(p.id)).map(i=>i.label+' × '+(i.id.includes(' / ')?1:i.qty)+i.unit).join('，'))+'</p>'+action('items','核价','','light',p.id)+B('point','验收','','light',p.id)+'</div>').join('')+'</section>'
}
function field(k,lab,numeric=true){
 return '<label>'+lab+'<input name="'+k+'" '+(numeric?'type="number" step="any" min="0"':'maxlength="46"')+' value="'+E(editor[k])+'"></label>'
}
const chooser=(k,t,opts)=>'<label>'+t+'<select name="'+k+'">'+Object.entries(opts).map(([v,n])=>'<option value="'+v+'" '+(editor[k]===v?'selected':'')+'>'+E(n.label||n)+'</option>').join('')+'</select></label>'
const upload=(id,label,accept)=>'<label class="btn picker">'+I('Upload')+label+'<input type="file" id="'+id+'" accept="'+accept+'"></label>'
function editPage(){
 return head('编辑布置方案','确认后生成独立项目，现有项目的二维码、报价和验收记录保留。',action('abort','退出编辑','X')+action('apply','更新预览','RefreshCw')+action('publish','生成新项目并核价','ArrowRight','primary reverse'))+
 '<div class="editor"><section id="brief" class="card"><div class="line"><h2>活动需求</h2>'+upload('fileplan','导入工程','.json')+'</div><div class="row templates">'+action('preset','发布会','','light','0')+action('preset','工作坊','','light','1')+action('preset','空白场地','','light','-1')+'</div><textarea id="words" rows="3" placeholder="例如，80 人，16 × 22 米，橙色主题，预算 18000 元">'+E(editor.brief)+'</textarea>'+action('parse','从简报填写参数','ScanSearch','plain')+
 '<div class="fields">'+field('name','项目名称',false)+field('venue','场地名称',false)+chooser('type','活动类型',TYPES)+chooser('style','主视觉',COLORS)+field('people','人数 / 摊位数')+field('budget','预算（元）')+Object.keys(ranges).filter(k=>!['people','budget'].includes(k)).map(k=>field(k,labels[k]+(k==='tax'?'（%）':'（m）'))).join('')+chooser('strategy','配置档位',{auto:'按预算自动选择',...TIERS})+chooser('shell','场地风格',{brick:'旧仓展厅',wood:'木调礼堂'})+'</div><div class="row options">'+[['tea','茶歇'],['sign','签到'],['wall','合影墙']].map(([k,v])=>'<label><input type="checkbox" name="'+k+'" '+(editor[k]?'checked':'')+'>'+v+'</label>').join('')+'</div>'+
 '<div class="row files">'+upload('sitephoto','场地照片','image/*')+upload('underlay','平面底图','image/*')+'</div><p id="filehint">'+E([editor.photoName,editor.planName].filter(Boolean).join(' · '))+'</p></section>'+
 '<div><section class="card room"><div class="line"><h2>预览</h2>'+tabs()+'</div><div id="roomview"></div><div class="line est"><h2>'+money(preview.total)+'</h2><span>'+preview.served+' '+qtyUnit(editor.type)+' · '+TIERS[preview.tier]+'配置</span>'+action('positions','点位坐标','MapPin')+action('rates','价格表','Settings2')+'</div><p class="'+(preview.problem||preview.over?'over':'')+'">'+E(preview.decision)+'</p></section><section class="card alternatives"><div class="line"><h2>预算比选</h2>'+action('adjust','试算调整方案','SlidersHorizontal')+'</div><div id="alts"><p>根据预算比较舞台尺寸、配套和配置档位。选中后先预览，再生成项目。</p></div></section></div></div>'
}
function readForm(){
 const cloneC=clone(editor)
 for(const el of document.querySelectorAll('#brief [name]')){
   if(el.type==='number'&&el.value==='')throw Error('请补全数值')
   cloneC[el.name]=el.type==='number'?+el.value:el.type==='checkbox'?el.checked:el.value.trim()
 }
 cloneC.brief=$('#words').value
 if(cloneC.shell!==editor.shell&&!editor.photo)cloneC.source=cloneC.shell==='wood'?1:0
 return cloneC
}
function setDraft(c,redraw=true){
 let msg=validate(c);if(msg)throw Error(msg)
 const l=solve(c)
 editor=c;preview=l
 if(redraw)go('plan',false)
}
function acceptInput(c){
 if(!c||typeof c.name!=='string'||typeof c.venue!=='string'||!Array.isArray(c.obstacles)||c.obstacles.length>100||!c.moves)throw Error('请选用场序的有效工程文件')
 for(const k of ['photo','underlay'])if(c[k]&&!/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(c[k]))throw Error('场地图片格式不支持')
 if(!Array.isArray(c.crop)||c.crop.length!==4||!c.crop.every(Number.isFinite))throw Error('底图参数异常')
 if(![...Object.values(c.moves),...c.obstacles].every(r=>[r.x,r.y,r.w||0,r.d||0].every(Number.isFinite)))throw Error('点位数据不正确')
 setDraft(c,false)
}
function budgetOptions(){
 setDraft(readForm());const r=findChanges(editor,preview,editor.budget,true,true);alternatives=r.choices
 $('#alts').innerHTML=alternatives.map((o,i)=>'<div class="line opt"><div><b>'+o.reason+' · '+money(o.cost)+'</b><p>'+E(o.changes.join('，'))+'</p></div>'+action('adopt','预览','','light',String(i))+'</div>').join('')||'<p>暂无可用方案，请调整场地参数。</p>'
}
let alternatives=[]
async function create(c){
 acceptInput(c)
 const l=preview
 if(l.problem||l.served<c.people)throw Error(l.errors[0]||'场地容量不足，请先调整')
 const points=pointRows(c,l).filter(r=>r.kind!=='obstacle').map(r=>{
  let mat=l.items.filter(o=>o.id.split(' / ').includes(r.id)).map(o=>o.label+' '+(o.id.includes('/')?1:o.qty)+o.unit)
  return {...r,req:[r.spec,r.id==='A01'?COLORS[c.style].label+'主视觉，'+l.stage.sw+' × '+l.stage.sh+' m 主屏居中':r.memo,...mat].join(' · ')}
 })
 makeBill(c,l)
 const refs={}
 for(let v of ['front','side','iso','back'])refs[v]=renderRoom(c,l,v,1200,720).toDataURL('image/jpeg',.87)
 const resp=await request('create',{layout:{width:c.width,length:c.length,name:c.name,venue:c.venue,style:c.style,points,cells:l.cells,obs:l.obs},plan:c,refs},35000)
 location.assign('/?id='+resp.id+'&tab=quote')
}
function save(n,blob){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
function refsFor(p){
 return p.point.split(' / ').filter(k=>pj().points.some(item=>item.id===k)).map(k=>B('point',E(k),'','linkgo',k)).join('')||'<small>全场</small>'
}
function inputs(r,i,m){
 return '<div class="editinputs">'+[['w','宽',m.u==='㎡'],['h','长 / 高',m.u==='㎡'],['q','数量',true],['price','单价',true],['manual','手填金额',true]].filter(a=>a[2]).map(([k,t])=>'<label>'+t+'<input name="'+k+'" type="number" min="0" step="any" placeholder="自动" value="'+E(r[k])+'"></label>').join('')+'</div>'
}
function quotePage(){
 model();if(!scene)return empty()
 const a=compute(quote),delta=a.delta===null?'—':cash(a.delta)
 const summary=[['含税报价','¥'+cash(a.total)],['未税小计','¥'+cash(a.net)],['税额 · '+E(quote.tax)+'%','¥'+cash(a.tax)],['与方案报价之差',delta==='—'?'—':(a.delta>0?'＋':'')+delta]]
 return head('点算 · 报价审核',quote.lines.length+' 条报价明细　/　'+pj().points.length+' 个施工点位　·　核对基准来自当前布置方案',action('compare','核对原单','ScanSearch')+action('xls','导出报价','Download')+B('nav','进入点验','ArrowRight','primary reverse','home'))+
 '<div class="billmetrics">'+summary.map(([k,v])=>'<div class="card"><small>'+k+'</small><h2>'+v+'</h2></div>').join('')+'</div>'+
 '<section class="card audit '+(a.issues.length?'dirty':'')+'"><div class="line"><div><h2>'+I(a.issues.length?'CircleAlert':'CircleCheck',20)+(a.issues.length?'发现 '+a.issues.length+' 处差异':'核对通过')+'</h2><p>'+E(a.cap)+'</p></div><div class="row">'+(a.issues.length?action('fixall','按方案修正全部','CheckCheck'):'')+action('simulate','试改 5 处','ScanSearch','light')+'</div></div>'+
 a.issues.map((r,i)=>'<div class="issue"><b>'+E(r.type)+'</b><span>'+E(r.loc)+'</span><p>'+E(r.now)+' → '+E(r.expect)+'</p>'+action('repair','修正','','light',String(i))+'</div>').join('')+'</section>'+
 '<section class="card billtable"><div class="line panelhead"><h2>物料清单</h2><div class="row">'+(focus?action('items','显示全部','X','plain'):'')+action('editrates','调整基准价格','Settings2','plain')+action('csv','导出当前明细','Download','plain')+'</div></div>'+
 '<div class="scroll"><table><thead><tr><th>关联点位</th><th>物料 / 规格</th><th>计量</th><th>单价</th><th>未税小计</th><th>操作</th></tr></thead><tbody>'+
 a.items.map(({r,m,vol,sub})=>{
   const q=quote.points.find(t=>t.id===r.pt)
   if(focus&&!q.point.split(' / ').includes(focus))return ''
   return '<tr class="'+(a.byLine[r.id]?'bad':'')+'"><td>'+refsFor(q)+'</td><td><b>'+E(m.name)+'</b><small>'+E(m.material||m.spec)+'　'+E(m.u==='㎡'?r.w+' × '+r.h+' m':q.spec)+'</small></td><td>'+E(vol===null?'—':qtyfmt(vol))+' '+E(m.u)+'</td><td>'+E(r.price)+'</td><td><strong>¥'+cash(sub)+'</strong></td><td>'+action('change','编辑','Pencil','plain',r.id)+'</td></tr>'
 }).join('')+'</tbody></table></div><div class="line billfoot"><p>含税合计　¥'+cash(a.total)+'　·　'+E(a.cap)+'</p>'+B('nav','查看点位图','Map','plain','home')+'</div></section>'
}
async function update(mutate){
 if(locked)throw Error('请等待本次保存')
 locked=true
 try{
  const next=clone(quote);mutate(next);checkData(next)
  let resp=await request('ledger',{v:quoteRev,value:next})
  quoteRev=resp.v;quote=next;pj().ledger={v:quoteRev,value:next};close();go('quote',false);hint('报价已保存到本项目')
 }finally{locked=false}
}
function editLine(id){
 const r=quote.lines.find(o=>o.id===id),m=quote.materials.find(t=>t.id===r.sku)
 sheet('quoteedit',id,'编辑报价行','<div id="qform"><h3>'+E(quote.points.find(t=>t.id===r.pt).name)+'</h3><p>'+E(m.spec)+'　/　'+E(m.u)+'</p>'+inputs(r,id,m)+'<div class="row">'+action('omit','移除此行','Trash2','danger',id)+action('duplicate','复制一行','Copy','',id)+action('saveLine','保存核对','Check','primary',id)+'</div></div>','wide')
}
function editCompare(){
 sheet('auditEdit','','原报价核对','<div id="qform">'+[['tax','税率（%）'],['original','原单小写合计（选填）'],['literal','原单大写合计（选填）']].map(([k,t])=>'<label class="field">'+t+'<input name="'+k+'" maxlength="110" value="'+E(quote[k])+'"></label>').join('')+action('submitCompare','保存并核对','Check','primary full')+'</div>')
}
function csv(){
 let a=compute(quote)
 let rows=[['点位','物料','计量','单位','单价','未税小计','审核'],...a.items.map(({r,m,vol,sub})=>[quote.points.find(q=>q.id===r.pt).point,m.name,vol===null?'':qtyfmt(vol),m.u,r.price,cash(sub),a.byLine[r.id]?.map(t=>t.type).join('、')||'已核']),['未税',cash(a.net)],['税额',cash(a.tax)],['含税',cash(a.total)],['大写',a.cap],...a.issues.map(r=>['差异',r.type,r.loc,r.now,r.expect])]
 save('点算-'+scene.name+'-当前核对.csv',new Blob(['\ufeff'+rows.map(row=>row.map(v=>'"'+String(v).replace(/^[=+@-]/,v=>"'"+v).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv'}))
}
let confirmJob
function confirmDiff(actionId){
 confirmJob=actionId
 sheet('diff','','确认更新报价','<p>本次操作会更改当前项目的核对表，场序基准及现场验收记录保留。</p><div class="row">'+B('close','取消')+action('confirm','确认更新','Check','primary')+'</div>')
}
function billSummary(key){
 model();if(!scene)return ''
 const q=compute(quote)
 const entries=quote.points.filter(t=>t.point.split(' / ').includes(key))
 const changed=entries.filter(t=>q.issues.some(i=>i.value===t.id||quote.lines.some(r=>r.id===i.id&&r.pt===t.id)))
 return '<div class="sceneBridge"><div class="line"><span>'+entries.length+' 项关联物料　'+(changed.length?changed.length+' 项需核对':'')+'</span>'+action('items','查看关联报价','ArrowRight','plain reverse',key)+'</div><p>'+entries.map(t=>E(quote.materials.find(m=>m.id===t.sku).name)+' '+(t.point.includes('/')?'1':E(layout.items.find(i=>i.key===t.kind)?.qty))+E(quote.materials.find(m=>m.id===t.sku).u)).join('　·　')+'</p></div>'
}
function editorFields(o){for(let el of document.querySelectorAll('#qform [name]'))o[el.name]=el.value.trim()}
async function run(k,v){
 model()
 switch(k){
 case 'cam':angle=v;document.querySelector('.modebar').outerHTML=tabs();paint();break
 case 'items':focus=v;close();go('quote');break
 case 'editrates':angle='front';setDraft(clone(scene));await run('rates','');break
 case 'new':case 'edit':angle='front';setDraft(k==='edit'&&scene?clone(scene):sample(-1));break
 case 'preset':setDraft(sample(+v));break
 case 'apply':setDraft(readForm());break
 case 'parse':{let c=readForm(),r=parseBrief(c.brief,c);setDraft({...c,...r.d});hint(r.keys.length?'已识别 '+r.keys.join('、'):'未识别到新参数，可直接修改下方数值');break}
 case 'adjust':budgetOptions();break
 case 'adopt':setDraft(alternatives[+v].cfg);break
 case 'positions':{
 setDraft(readForm(),false)
 const input=(v,k)=>'<input type="number" min="0" step="0.01" name="'+k+'" value="'+v+'">'
 sheet('positions','','调整施工点位','<p>坐标单位为米，以场地左上角为原点，按每个点位左上角定位。观众区会自动避开障碍。</p><div id="posList">'+preview.points.map(p=>'<div class="move" data-key="'+p.id+'"><b>'+p.id+' · '+E(p.label)+'</b><label>X '+input(p.x,'x')+'</label><label>Y '+input(p.y,'y')+'</label></div>').join('')+'</div><h3 class="histtitle">新增避让区（可选）</h3><div class="fields" id="avoid">'+['X','Y','宽','深'].map((t,j)=>'<label>'+t+input('',['x','y','w','d'][j])+'</label>').join('')+'</div><div class="line">'+action('resetpos','恢复自动布局','RotateCcw')+action('setpos','应用坐标','Check','primary')+'</div>','wide')
 break}
 case 'resetpos':setDraft({...editor,moves:{},obstacles:[]});close();break
 case 'setpos':{
 let c=clone(editor)
 for(const line of document.querySelectorAll('#posList .move')){
  let id=line.dataset.key,at=preview.points.find(t=>t.id===id),v=[...line.querySelectorAll('input')]
  if(v.some(t=>t.value===''||!Number.isFinite(+t.value)))throw Error('请填写有效坐标')
  let x=+v[0].value,y=+v[1].value
  if(x!==at.x||y!==at.y)c.moves[id]={x,y}
 }
 const fields=[...document.querySelectorAll('#avoid input')]
 if(fields.some(t=>t.value!=='')){
  if(fields.some(t=>t.value===''||+t.value<0))throw Error('请补全避让区四个数值')
  let obj=Object.fromEntries(fields.map(t=>[t.name,+t.value]))
  if(obj.w<.1||obj.d<.1||obj.x+obj.w>c.width||obj.y+obj.d>c.length)throw Error('避让区须在场地内且宽深至少 0.1 米')
  c.obstacles.push({...obj,label:'避让区'})
 }
 const l=solve(c);if(l.problem)throw Error(l.errors[0])
 angle='floor';setDraft(c);close();break}
 case 'rates':{
 setDraft(readForm(),false)
 sheet('rates','','参考价格表','<p>按未税单价核算，调整后可生成新项目。</p><div id="rates" class="fields">'+Object.entries(PRICES).map(([k,[n,t,u]])=>'<label>'+n+'（元 / '+u+'）<input type="number" step=".01" name="'+k+'" value="'+editor.prices[k]+'"></label>').join('')+'</div>'+action('setRates','应用价格','Check','primary full'),'wide');break}
 case 'setRates':{
 let c=clone(editor);for(let el of document.querySelectorAll('#rates input'))c.prices[el.name]=Number(el.value);setDraft(c);close();break}
 case 'abort':editor=null;preview=null;go('plan');break
 case 'publish':await create(readForm());break
 case 'json':save('场序-'+scene.name+'.json',new Blob([JSON.stringify({format:'SCENE-26',version:1,project:scene})],{type:'application/json'}));break
 case 'xls':if(compute(quote).issues.length){hint('存在差异，请先修正，或导出当前明细留作复核');return}save(scene.name+'-报价与物料.xlsx',new Blob([xlsx(scene,layout)]));break
 case 'pack':{
  if(busy)return
  busy=true
  try{
   hint('生成布置提案、效果图和物料文件…')
   let image=scene.photo||''
   if(!image&&scene.source!==-1)image=await jpeg(await (await fetch('/studio/'+scene.shell+'.jpg')).blob())
   const a=await materialize(scene,layout,image,hint)
   const blob=await pack(scene,layout,a,hint);save(scene.name+'-场序方案.zip',blob);hint('已导出设计方案和基准报价')
  }finally{busy=false}
  break}
 case 'compare':editCompare();break
 case 'submitCompare':await update(editorFields);break
 case 'change':editLine(v);break
 case 'saveLine':await update(x=>editorFields(x.lines.find(i=>i.id===v)));break
 case 'omit':await update(x=>x.lines=x.lines.filter(o=>o.id!==v));break
 case 'duplicate':await update(x=>x.lines.push({...x.lines.find(i=>i.id===v),id:uid()}));break
 case 'repair':await update(x=>repair(x,compute(x).issues[+v]));break
 case 'fixall':case 'simulate':confirmDiff(k);break
 case 'confirm':await update(x=>{
   if(confirmJob==='simulate'){
     if(compute(x).issues.length)throw Error('请先修正已有差异，再做演示')
     x.lines[0].w=String(+x.lines[0].w+.5);x.lines[1].price=String(+x.lines[1].price+15);x.lines[2].q=String(+x.lines[2].q+2)
     x.lines.splice(4,1);x.lines.push({...x.lines[3],id:uid()})
   }else{
    for(let m=0;m<1200;m++){let first=compute(x).issues[0];if(!first)return;repair(x,first)}
    throw Error('仍有差异，请逐项处理')
   }
 });break
 case 'csv':csv();break
 }
}
async function loadFile(el){
 const f=el.files[0];if(!f)return
 if(el.id==='fileplan'||el.id==='import'){
  if(f.size>24000000)throw Error('工程文件过大')
  let s=JSON.parse(await f.text());if(s.format!=='SCENE-26')throw Error('文件不是场序工程')
  acceptInput(s.project);close();go('plan');hint('已导入工程，请确认后生成独立项目');return
 }
 const data=await jpeg(f);let c=readForm()
 if(el.id==='underlay'){c.underlay=data;c.planName=f.name;c.crop=[0,0,1,1];angle='floor'}
 else{c.photo=data;c.photoName=f.name;c.source=-1}
 setDraft(c);hint('已载入 '+f.name)
}
return {hub,plan,quotePage,run,paint,loadFile,billSummary,active:()=>!!editor,reset:()=>{focus='';angle='front'},editable:()=>locked}
}
