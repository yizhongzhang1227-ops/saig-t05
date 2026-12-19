
'use strict';
const str=String,copy=o=>JSON.parse(JSON.stringify(o)),opt=(arr,k)=>arr.find(a=>a.id===k),uid=()=>Math.random().toString(36).slice(2,12);
const unitSet=['㎡','m','件','盏','只','支','把','班','人班','车次','套','台','组','张','个','项','人天','天','块'];
function sample(withBugs=false){
 const materials=[
 ['M01','桁架喷绘背景','黑底喷绘布与桁架','㎡','128'],
 ['M02','异形迎宾牌','15 mm 雪弗板覆哑膜','㎡','96'],
 ['M03','桌面台卡','亚克力双面台签','个','32'],
 ['M04','地贴导视','防滑背胶覆膜','㎡','68.5'],
 ['M05','灯箱画面','软膜 UV 印刷','㎡','118'],
 ['M06','展位楣板','高精写真裱板','㎡','76.8'],
 ['M07','舞台围边','黑色阻燃绒布','m','42'],
 ['M08','灯光设备','LED 染色灯含底座','台','150'],
 ['M09','安装与撤场','现场安装及回收','项','860']
 ].map(([id,name,spec,u,price])=>({id,name,spec,u,price}));
 const points=[
 ['A01','主舞台背景','M01','8','3.5','1'],
 ['A02','入口迎宾区','M02','1.2','2.4','2'],
 ['A03','签到台','M03','','','6'],
 ['B01','通道导向','M04','0.8','0.45','12'],
 ['B02','品牌灯箱','M05','2.4','1.8','2'],
 ['B03','市集摊位','M06','2.5','0.4','16'],
 ['C01','舞台围边','M07','14','','1'],
 ['C02','舞台灯位','M08','','','8'],
 ['C03','全场执行','M09','','','1']
 ].map(([id,name,sku,w,h,q])=>({id,name,sku,w,h,q}));
 let x={title:'江岸冬日创意市集',client:'江岸市集项目组（示例）',serial:'JA-261218-01',date:'2026-12-18',stdTax:'6',tax:'6',original:'',literal:'',materials,points,lines:[]};
 x.lines=points.map(p=>fromPoint(x,p));
 if(withBugs){x.lines[0].w='8.5';x.lines[1].price='116';x.lines[5].q='12';x.lines.splice(3,1);x.lines.push({...x.lines.find(r=>r.pt==='C02'),id:uid()})}
 return x
}
function fromPoint(x,p){let m=opt(x.materials,p.sku);return {id:uid(),pt:p.id,sku:p.sku,w:p.w,h:p.h,q:p.q,price:m.price,manual:''}}
function numberOK(v,k){
 const a=str(v??'').trim(),r={tax:/^\d{1,3}(\.\d{1,2})?$/,d:/^\d{1,4}(\.\d{1,3})?$/,q:/^\d{1,6}$/,price:/^\d{1,9}(\.\d{1,2})?$/,cash:/^\d{1,24}(\.\d{1,2})?$/};
 return r[k].test(a)&&(k==='tax'?+a<=100:k==='cash'||k==='price'?true:+a>0)
}
function fix(v,n=2){let [a,b='']=str(v).trim().split('.');return BigInt(a+b.padEnd(n,'0').slice(0,n))}
const rounded=(n,d)=>(n+d/2n)/d;
function digits(n,k=2){let sign=n<0n?'-':'',s=str(n<0n?-n:n).padStart(k+1,'0');return sign+s.slice(0,-k)+'.'+s.slice(-k)}
const cash=v=>v===null?'—':digits(v).replace(/\B(?=(\d{3})+\.)/g,',');
const qtyfmt=n=>digits(n,6).replace(/\.?0+$/,'');
function upper(cents){
 if(cents===null)return '待补全数据';
 const digit='零壹贰叁肆伍陆柒捌玖',units=['','万','亿','兆','京','垓','秭','穰','沟'];
 const yuan=cents/100n,jiao=Number(cents/10n%10n),fen=Number(cents%10n);
 let chunks=[],v=yuan;
 while(v){chunks.unshift(Number(v%10000n));v/=10000n}
 let txt='',zero=false;
 chunks.forEach((a,i)=>{
   if(!a){zero=!!txt;return}
   if(txt&&(zero||a<1000))txt+='零';
   zero=false;
   let s='',gap=false;
   for(let j=3;j>=0;j--){let d=Math.floor(a/10**j)%10;if(d){if(gap)s+='零';s+=digit[d]+'仟佰拾'.charAt(3-j);gap=false}else gap=!!s}
   txt+=s+units[chunks.length-1-i]
 });
 txt=(txt||'零')+'元';
 if(jiao)txt+=digit[jiao]+'角';else if(fen&&yuan)txt+='零';
 return '人民币'+txt+(fen?digit[fen]+'分':jiao?'':'整')
}
const norm=v=>v.replace(/\s+/g,'').replace(/^人民币/,'').replaceAll('圆','元').replace(/正$/,'整').replace(/角整$/,'角');
function measure(m,r){
 if(!m||!numberOK(r.q,'q'))return null;
 let z=BigInt(r.q)*1000000n;
 if(['㎡','m'].includes(m.u)){
   if(!numberOK(r.w,'d'))return null;
   z=z*fix(r.w,3)/1000n;
   if(m.u==='㎡'){if(!numberOK(r.h,'d'))return null;z=z*fix(r.h,3)/1000n}
 }
 return m.u==='㎡'?rounded(z,10000n)*10000n:z
}
function lineCalc(x,r){
 let m=opt(x.materials,r.sku),vol=measure(m,r),sub=vol!==null&&numberOK(r.price,'price')?rounded(vol*fix(r.price),1000000n):null;
 return {vol,sub,m}
}
function compute(x){
 let issues=[],nums={},byLine={},items=x.lines.map(r=>({r,...lineCalc(x,r)})),base=0n,net=0n;
 const add=(type,loc,now,expect,id='',k='',value=null)=>{
   const issue={type,loc,now,expect,id,k,value};issues.push(issue);
   if(id)(byLine[id]??=[]).push(issue)
 };
 let seen=new Set();
 for(let p of x.points){
   let row=fromPoint(x,p),line=lineCalc(x,row);
   if(line.sub===null)throw Error('基准资料有空值，请先检查点位与价格表');
   base+=line.sub;
   if(!x.lines.some(r=>r.pt===p.id))add('漏报点位',p.id+' '+p.name,'无报价行',line.m.name+' · ¥'+cash(line.sub),'','missing',p.id);
 }
 for(let {r,m,sub} of items){
  let p=opt(x.points,r.pt),loc=r.pt+' '+(p?.name||'未知点位');
  if(sub===null)net=null;else if(net!==null)net+=sub;
  if(!p){add('未知点位',loc,'无基准','删除多余行',r.id,'delete');continue}
  if(seen.has(r.pt)){add('重复报价',loc,'同一点位重复计入','保留首行，删除此行',r.id,'delete');continue}
  seen.add(r.pt);
  let expected=fromPoint(x,p);
  if(r.sku!==p.sku){add('物料不符',loc,m?.name||'无',opt(x.materials,p.sku).name+'（恢复整行）',r.id,'reset',expected);continue}
  for(let [key,title,kind] of [['w','宽度','d'],['h','高度','d'],['q','数量','q'],['price','单价','price']]){
   if(key==='w'&&!['㎡','m'].includes(m.u)||key==='h'&&m.u!=='㎡')continue;
   const invalid=!numberOK(r[key],kind);
   if(invalid||+r[key]!==+expected[key]){
    let suffix=kind==='d'?' m':key==='price'?' 元':'';
    add((invalid?'无效':'')+title+(invalid?'':'偏差'),loc,(r[key]||'空值')+suffix,expected[key]+suffix,r.id,key,expected[key])
   }
  }
  if(r.manual!==''&&sub!==null&&(!numberOK(r.manual,'cash')||fix(r.manual)!==sub))add('行金额错误',loc,r.manual+' 元',cash(sub)+' 元',r.id,'manual','');
 }
 if(!numberOK(x.tax,'tax')||+x.tax!==+x.stdTax)add('税率偏差','整单税率',(x.tax||'空值')+'%',x.stdTax+'%','','tax',x.stdTax);
 const tax=net!==null&&numberOK(x.tax,'tax')?rounded(net*fix(x.tax),10000n):null,
 total=tax===null?null:net+tax,cap=upper(total),standard=base+rounded(base*fix(x.stdTax),10000n);
 if(total!==null&&x.original&&(!numberOK(x.original,'cash')||fix(x.original)!==total))add('小写不符','原单合计',x.original+' 元',cash(total)+' 元','','original',digits(total));
 if(total!==null&&x.literal&&norm(x.literal)!==norm(cap))add('大写不符','原单大写',x.literal,cap,'','literal',cap);
 return {net,tax,total,cap,standard,issues,items,byLine,seen,delta:total===null?null:total-standard}
}
function repair(x,t){
 if(t.k==='missing'){let p=opt(x.points,t.value);let pos=x.lines.findIndex(r=>x.points.indexOf(opt(x.points,r.pt))>x.points.indexOf(p));x.lines.splice(pos===-1?x.lines.length:pos,0,fromPoint(x,p))}
 else if(t.k==='delete')x.lines=x.lines.filter(r=>r.id!==t.id);
 else if(t.k==='reset')Object.assign(opt(x.lines,t.id),t.value,{id:t.id});
 else if(t.id)opt(x.lines,t.id)[t.k]=t.value;
 else x[t.k]=t.value;
}
function checkData(x){
 const fail=()=>{throw Error('项目格式或基准数据不正确，请选择本工具导出的 JSON 文件')};
 const field=(a,keys)=>keys.split(' ').every(k=>typeof a[k]==='string'&&a[k].length<=240);
 if(!x||!field(x,'title client serial date stdTax tax literal original')||!numberOK(x.stdTax,'tax'))fail();
 for(let part of ['materials','points','lines']){
  let a=x[part];if(!Array.isArray(a)||a.length>400||new Set(a.map(el=>el.id)).size!==a.length||!a.every(el=>/^[A-Za-z0-9_-]{1,24}$/.test(el.id)&&!Object.hasOwn(Object.prototype,el.id)))fail()
 }
 for(let m of x.materials)if(!field(m,'name spec u price')||!m.name||!numberOK(m.price,'price')||!unitSet.includes(m.u))fail();
 for(let p of x.points)if(!field(p,'name sku w h q')||!p.name||measure(opt(x.materials,p.sku),p)===null)fail();
 for(let r of x.lines)if(!field(r,'pt sku w h q price manual')||!opt(x.materials,r.sku)||!opt(x.points,r.pt))fail();
 compute(x);return x
}

export {fromPoint,compute,repair,checkData,numberOK,uid,cash,digits,qtyfmt,upper}
