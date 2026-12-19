// T05 browser edition: the same decision records feed the dashboard and exports.
const statusText={todo:'缺现场照片',hold:'待决策',fix:'退回整改',pass:'验收通过'}
const nextText={fix:'按退回意见整改，补拍后再次复核。',hold:'选择通过或退回，登记复核人及理由。',todo:'联系师傅补拍，收到照片后再验收。',pass:'保留证据，归入已验收档案。'}
const colors={todo:'#596979',hold:'#a75a02',pass:'#08705a',fix:'#bc352d'}
const pad=i=>String(i).padStart(2,'0')
function stamp(t){
 if(!t)return '—'
 const d=new Date(t)
 if(!Number.isFinite(d.getTime()))return '—'
 return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+[d.getHours(),d.getMinutes(),d.getSeconds()].map(pad).join(':')
}
const hasReason=t=>!!t?.trim()&&!['已通过现场验收。','已确认布置。','通过','同意','无','已验收','不通过','退回','合格','OK','ok','已通过','待定'].includes(t.trim())

export function decision(project){
 const rows=[],past=[],counts={todo:0,hold:0,pass:0,fix:0}
 for(const p of project.points||[]){
  let shot=null,act=null,round=0,num=0
  const events=[]
  for(const e of p.history||[]){
   if(e.type==='hold'){
    if(shot&&!act)events.push({shot,act,round,num})
    shot=e;round++;act=null
   }else if(e.type==='pass'||e.type==='fix'){
    act=e;num++;events.push({shot,act,round,num})
   }
  }
  if(!act)events.push({shot,act,round,num})
  events.forEach(({shot,act,round,num},i)=>{
   const archive=i<events.length-1, status=act?.type||(shot?'hold':'todo')
   const sup=act?.supplement, person=sup?.reviewer||act?.reviewer||'', role=sup?.role||act?.role||''
   const ai=shot?.ai||{}
   let reason=sup?.text||act?.text||'',verdict=statusText[status],next=nextText[status]
   let reviewer=act?(person||'旧记录未留名')+(role?' · '+role:''):shot?'待指派':'尚未进入复核'
   const missing=!!act&&(!person||!role||!hasReason(reason))
   if(!act){
    if(archive){verdict='补拍前记录';reason='本次提交未单独作出决定，后续已有新照片。';reviewer='本轮无签认'}
    else if(shot)reason='已提交照片，尚未由负责人签认。'+(ai.kind==='warn'?'系统提示差异，需要人工判定。':'请对照要求作出决定。')
    else reason='未提交现场照片，缺少验收依据。'
   }else if(!hasReason(reason))reason='原记录没有具体依据，需由复核人补录。'
   if(missing)next='补录身份及依据。'+(status==='fix'?'请一并跟进整改。':'')
   if(archive)next='已由后续记录接续，不重复计入进度。'
   if(sup)reviewer+='（补录）'
   const priority=status==='fix'||(status==='hold'&&ai.kind==='warn')?0:status==='hold'?1:status==='todo'?2:missing?3:4
   const row={id:p.id,label:p.label,status,verdict,number:p.id+'-R'+pad(round)+(act?'-D'+pad(num):''),round,archive,missing,
    reason,reviewer,person,role,next,ai:ai.text||'未进行图像评估',aiKind:ai.kind||'',time:stamp(act?.time),extra:sup?stamp(sup.time):'',submitted:stamp(shot?.time),
    ref:shot?.ref??p.ref??'',photo:shot?.photo||'',req:shot?.req??p.req??'',sample:!!shot?.sample,priority}
   if(!archive)counts[status]++
   ;(archive?past:rows).push(row)
  })
 }
 rows.sort((a,b)=>a.priority-b.priority||String(a.id).localeCompare(String(b.id)))
 const total=rows.length,pass=counts.pass,miss=rows.filter(r=>r.missing).length,rate=(total?100*pass/total:0).toFixed(1)
 return {title:project.name||'当前项目',venue:project.venue||'',rows,past,created:stamp(Date.now()),demo:!!project.demo,
   pending:total-pass,code:String(project.id||'WEB').slice(0,6).toUpperCase()+'-'+(+project.rev||0),
   summary:'待决策 '+counts.hold+'　需整改 '+counts.fix+'　缺照片 '+counts.todo+'　资料待补 '+miss+'　已验收 '+pass+'/'+total+'　通过率 '+rate+'%'}
}

// A minimal, store-only ZIP writer for OOXML. All user input is written as inline text.
const bytes=s=>new TextEncoder().encode(s)
const xmlEscape=x=>String(x??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function zip(parts){
 const chunks=[],central=[]
 let offset=0,count=0,dirSize=0
 function header(...values){
  const a=new Uint8Array(values.reduce((s,v)=>s+(Array.isArray(v)?4:2),0)),v=new DataView(a.buffer)
  let pos=0
  for(const x of values)if(Array.isArray(x)){v.setUint32(pos,x[0],true);pos+=4}else{v.setUint16(pos,x,true);pos+=2}
  return a
 }
 for(const [name,data] of Object.entries(parts)){
  const f=bytes(name),b=bytes(data),len=b.length
  let crc=-1
  for(let val of b){crc^=val;for(let i=0;i<8;i++)crc=(crc>>>1)^(crc&1?0xedb88320:0)}
  const mid=[20,0,0,0,33,[~crc],[len],[len],f.length,0]
  const local=header([0x04034b50],...mid)
  const dir=header([0x02014b50],20,...mid,0,0,0,[0],[offset])
  chunks.push(local,f,b);central.push(dir,f);offset+=local.length+f.length+len;dirSize+=dir.length+f.length;count++
 }
 return new Blob([...chunks,...central,header([0x06054b50],0,0,count,count,[dirSize],[offset],0)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
function excel(d){
 const namespace='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
 const sheet=rows=>{
  const cols=['点位','名称','记录编号','状态','复核人','判断依据','施工要求','视觉提示','下一步','打卡时间','复核时间','补录时间','打卡图','资料完整性']
  const data=[[d.title,d.venue,d.code,d.created],[d.summary,'浏览器评审版 · 本表为文字明细，图像请见 PDF 或长图'],cols,...rows.map(r=>[r.id,r.label,r.number,r.verdict,r.reviewer,r.reason,r.req,r.ai,r.next,r.submitted,r.time,r.extra,r.photo?r.sample?'模拟图':'有照片':'缺照片',r.missing?'待补录':'—'])]
  return '<worksheet xmlns="'+namespace+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+[18,30,19,20,30,54,48,48,42,24,24,24,14,16].map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+data.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((x,j)=>'<c t="inlineStr" r="'+String.fromCharCode(65+j)+(i+1)+'"><is><t xml:space="preserve">'+xmlEscape(x)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData><autoFilter ref="A3:N'+data.length+'"/></worksheet>'
 }
 const relationships=(list)=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+list.map(([type,path],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+path+'"/>').join('')+'</Relationships>'
 return zip({
  '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  '_rels/.rels':relationships([['officeDocument','xl/workbook.xml']]),
  'xl/workbook.xml':'<workbook xmlns="'+namespace+'" xmlns:r="'+rel+'"><sheets><sheet name="决策单" sheetId="1" r:id="rId1"/><sheet name="历史记录" sheetId="2" r:id="rId2"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':relationships([['worksheet','worksheets/sheet1.xml'],['worksheet','worksheets/sheet2.xml']]),
  'xl/worksheets/sheet1.xml':sheet(d.rows),
  'xl/worksheets/sheet2.xml':sheet(d.past)
 })
}

function download(content,filename){
 const url=URL.createObjectURL(content),link=document.createElement('a')
 link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),45000)
}
const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
const toImage=(c,mime='image/png')=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('图片生成失败，请改用打印或 Excel。')),mime,.92))
async function pages(d,im){
 const W=1200,H=1698,ink='#132c43',gray='#4d6579',green='#026a57'
 const media=new Map()
 async function load(k){
  if(!k||media.has(k))return
  const src=await im(k)
  if(!src)return
  const u=new URL(src,document.baseURI)
  if(u.origin!==location.origin&&!['data:','blob:'].includes(u.protocol))return
  const image=new Image();image.src=src
  try{await image.decode();media.set(k,image)}catch{}
 }
 const all=[...d.rows,...d.past]
 for(const k of new Set(all.flatMap(r=>[r.ref,r.photo])))await load(k)
 const measure=canvas(1,1).getContext('2d'),font='21px "PingFang SC","Microsoft YaHei",sans-serif'
 measure.font=font
 function wrap(value){
  let ls=['']
  for(const c of String(value||'—')){
   if(c==='\n'||measure.measureText(ls.at(-1)+c).width>937)ls.push('')
   if(c!=='\n')ls[ls.length-1]+=c
  }
  return ls
 }
 const groups=[]
 for(const sub of [d.rows,d.past]){
  let acc=[],height=0
  for(const r of sub){
   const lines=[['复核人',r.reviewer+(r.missing?' · 资料待补':'')],['判断依据',r.reason],['施工要求',r.req],['视觉提示',r.ai],['下一步',r.next]].map(([k,v])=>[k,wrap(v)])
   const h=494+lines.reduce((s,[,ls])=>s+ls.length*30+7,0)
   if(height+h>1385&&acc.length){groups.push(acc);acc=[];height=0}
   acc.push({r,lines,h});height+=h
  }
  if(acc.length)groups.push(acc)
 }
 if(!groups.length)groups.push([])
 return {count:groups.length, draw(index){
  const c=canvas(W,H),ctx=c.getContext('2d')
  const box=(x,y,w,h,col)=>{ctx.fillStyle=col;ctx.fillRect(x,y,w,h)}
  const text=(x,y,value,size=21,col=ink,max=1080,bold=false)=>{ctx.font=(bold?'600 ':'')+size+'px "PingFang SC","Microsoft YaHei",sans-serif';ctx.fillStyle=col;ctx.fillText(value,x,y,max)}
  const group=groups[index],archive=group[0]?.r.archive
  box(0,0,W,H,'white');box(0,0,W,12,'#d45019')
  text(56,68,'点验   /   '+(archive?'历史决策与此前打卡':'施工进度与验收决策单'),26,green,720,true)
  text(823,68,d.code+'    ·    '+(index+1)+' / '+groups.length,21,gray,318)
  text(56,130,d.title,41,ink,1080,true);text(56,173,d.venue+'　·　'+d.created+'　·　浏览器评审版',22,gray)
  box(55,195,1090,56,'#e2f2ee');text(76,232,d.summary,24,green,1045,true)
  let top=275
  for(const {r,lines,h} of group){
   ctx.save();ctx.translate(0,top);const scale=Math.min(1,1348/h);ctx.scale(1,scale)
   box(55,0,1090,h-20,'#f3f6f9');const col=archive?gray:colors[r.status];box(55,21,8,37,col)
   text(80,50,r.id+'　'+r.label+'　/　'+r.verdict,29,col,803,true);text(900,49,r.number,20,gray,210)
   function photo(x,label,key){
    text(x,90,label,20,gray,500);box(x,104,505,271,'#e0e7ee')
    const img=media.get(key)
    if(img){const factor=Math.min(505/img.width,271/img.height),w=img.width*factor,y=img.height*factor;ctx.drawImage(img,x+(505-w)/2,104+(271-y)/2,w,y)}
    else text(x+120,244,key?'原图不可用，待核查':'暂未提供图片',23,gray,370)
   }
   photo(80,'设计参考',r.ref);photo(613,r.sample?'现场打卡 · 模拟图':'现场打卡',r.photo)
   text(80,413,'打卡 '+r.submitted+'　 复核 '+r.time+(r.extra?'　 补录 '+r.extra:''),19,gray,1035)
   let y=455
   for(const [name,ls] of lines){text(80,y,name,21,green,98,true);for(const line of ls){text(202,y,line,21,ink,913);y+=30}y+=7}
   ctx.restore();top+=h*scale
  }
  text(56,1663,'资料仅供项目内部使用。视觉提示由人工复核，历史记录不重复计入进度。',19,gray)
  return c
 }}
}

async function pdf(doc){
 const chunks=[],positions=[0];let length=0
 function put(x){const a=typeof x==='string'?bytes(x):x;chunks.push(a);length+=a.length}
 function start(id){positions[id]=length;put(id+' 0 obj\n')}
 put('%PDF-1.4\n');start(1);put('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
 start(2);put('<< /Type /Pages /Count '+doc.count+' /Kids ['+Array.from({length:doc.count},(_,i)=>(3+3*i)+' 0 R').join(' ')+'] >>\nendobj\n')
 for(let i=0;i<doc.count;i++){
  const id=3+i*3,im=await toImage(doc.draw(i),'image/jpeg')
  start(id);put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>\nendobj\n')
  start(id+1);put('<< /Type /XObject /Subtype /Image /Width 1200 /Height 1698 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+im.size+' >>\nstream\n')
  put(new Uint8Array(await im.arrayBuffer()));put('\nendstream\nendobj\n')
  const ops='q 595 0 0 842 0 0 cm /Im Do Q\n';start(id+2);put('<< /Length '+ops.length+' >>\nstream\n'+ops+'endstream\nendobj\n')
 }
 const xref=length;put('xref\n0 '+positions.length+'\n0000000000 65535 f \n')
 for(const n of positions.slice(1))put(String(n).padStart(10,'0')+' 00000 n \n')
 put('trailer\n<< /Size '+positions.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n')
 return new Blob(chunks,{type:'application/pdf'})
}

export async function exportReport(project,fmt,imageUrl=x=>x){
 const d=decision(project),name='点验-'+d.title.replace(/[\\/:*?"<>|]/g,'-')+'-验收决策单-'+d.code
 if(fmt==='excel'||fmt==='xlsx'){download(excel(d),name+'.xlsx');return '已导出当前与历史两个工作表。对照图片见 PDF 或长图。'}
 const doc=await pages(d,imageUrl)
 if(fmt==='pdf'){download(await pdf(doc),name+'.pdf');return '已下载 '+doc.count+' 页验收决策单'}
 if(doc.count>9){download(await pdf(doc),name+'.pdf');return '报告较长，已改为下载分页 PDF。'}
 const out=canvas(1200,1698*doc.count),ctx=out.getContext('2d')
 for(let i=0;i<doc.count;i++)ctx.drawImage(doc.draw(i),0,1698*i)
 const image=await toImage(out)
 const copy=fmt==='copyReport'||fmt==='copy'
 if(copy&&navigator.clipboard?.write&&window.ClipboardItem){
  try{await navigator.clipboard.write([new ClipboardItem({'image/png':image,'text/plain':new Blob([d.title+'\n'+d.summary],{type:'text/plain'})})]);return '已复制进度摘要和决策单长图'}catch{}
 }
 download(image,name+'.png')
 return copy?'暂时无法复制，已下载长图。':'已下载验收决策单长图'
}
