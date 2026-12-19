import {COLORS,TYPES,TIERS,PRICES,sources,esc as E,dim,money,m,qtyUnit,f2} from './model.mjs';
import {pointRows} from './solve.mjs';
import {planSVG,svgPNG} from './plan.mjs';
import {renderRoom} from './scene.mjs';
import {xlsx} from './xlsx.mjs';
import {zipSync,strToU8} from 'three/addons/libs/fflate.module.js';
import html2canvas from 'html2canvas';
export const attribution='Dimitrios Savva / Jarod Guest · Poly Haven · CC0';
export const cleanName=c=>c.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,32).trim()||'活动布置';
const placard=`<style>
*{box-sizing:border-box}html{background:#e3e7e6}body{margin:0;font:16px/1.52 "PingFang SC","Microsoft YaHei",Arial,sans-serif;color:#1c322f;-webkit-print-color-adjust:exact;print-color-adjust:exact}h1,h2,h3,h4,p,figure{margin:0}
main{width:1200px;margin:auto}section{width:1200px;height:848px;background:white;position:relative;overflow:hidden;padding:38px 52px 46px;margin:20px auto;break-after:page}section:last-child{break-after:auto}
header,footer,.row,.stat,.two,.notes,.photo{display:flex;align-items:center;justify-content:space-between}header{border-bottom:1.5px solid #144d43;padding-bottom:13px;margin-bottom:20px;color:#0c5949}header b{letter-spacing:.09em;font:700 17px Arial}header i{color:#65736f;font:500 13px Arial;letter-spacing:.16em}h1{font-size:35px;line-height:1.24;max-width:850px;letter-spacing:-.015em}h2{font-size:30px;line-height:1.36}h3{font-size:18px;margin-bottom:7px}h4{font-size:17px;color:#125e4f;margin-bottom:6px}small{font-size:14px;color:#62746f}footer{position:absolute;bottom:23px;left:52px;right:52px;color:#6a7973;font-size:13px;border-top:1px solid #d9e1de;padding-top:10px}footer b{color:#15463b}
.hero{display:block;width:728px;height:437px}.two{align-items:flex-start;gap:27px;margin:18px 0}.right{flex:1}.right p{font-size:16px;color:#40554d}aside{background:#eef4f2;color:#214d44;padding:13px 17px;margin-top:18px;font-size:15px}
.stat{margin-top:25px;border-bottom:1px solid #d6dfdc;border-top:1px solid #d6dfdc;padding:17px 1px}.stat b{display:block;font-size:24px;line-height:1.3;margin-top:3px}article+article{margin-top:21px}
.table{width:100%;border-collapse:collapse;font-size:15px;line-height:1.35;margin-top:16px}th,td{padding:9px 11px;text-align:left}th{font-weight:580;color:white;background:#184d43}td{border-bottom:1px solid #dce4e1}tr:nth-child(even){background:#f3f6f5}.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.plan{width:510px;height:580px;display:flex;align-items:center;justify-content:center}
.plan img{max-width:100%;max-height:100%}.coord{font-size:14px;margin-top:0}.coord td,.coord th{padding:7px 6px}.photo{gap:18px;justify-content:flex-start;margin:17px 0}.photo img{width:181px;height:113px}.photo div{font-size:13px;line-height:1.5;max-width:340px}a{color:#175a51}.fig{width:534px}.fig img{display:block;width:534px;height:320.4px;margin-bottom:14px}.fig p{font-size:15px;color:#40554d}.notes{align-items:flex-start;border-top:1px solid #dbe5e2;padding-top:19px;margin-top:22px;gap:28px;font-size:15px}.notes div{flex:1}.footbox{position:absolute;left:52px;right:52px;bottom:83px}.tight td,.tight th{padding:6px 10px}.totals{margin:18px 0 0;display:flex;align-items:flex-start;gap:48px;justify-content:space-between}.totals>div{width:420px}.totals .row{padding-top:4px}.total{font-weight:bold;color:#12584b;font-size:23px;border-top:1px solid #307365;margin-top:5px}.kicker{color:#147161;font-size:15px;font-weight:600;margin-top:6px}.tools{width:1200px;display:flex;align-items:center;justify-content:space-between;margin:22px auto;font-size:15px}.tools button{background:#0a6252;color:white;border:0;border-radius:6px;padding:12px 21px;font:inherit;cursor:pointer}
@page{size:A4 landscape;margin:0}@media print{html,body{background:white}body{zoom:.934}section{margin:0;break-inside:avoid}nav.tools{display:none}}
</style>`;
const table=(h,a,nums=[],cs='')=>`<table class="table ${cs}"><thead><tr>${h.map((x,i)=>`<th class="${nums.includes(i)?'num':''}">${E(x)}</th>`).join('')}</tr></thead><tbody>${a.map(row=>'<tr>'+row.map((x,i)=>`<td class="${nums.includes(i)?'num':''}">${E(x)}</td>`).join('')+'</tr>').join('')}</tbody></table>`;
const cut=(s,n)=>Array.from(s).length<=n?s:Array.from(s).slice(0,n-1).join('')+'…';
export function book(c,l,asset){
 const title=E(c.name),venue=E(c.venue),src=sources[c.source],comment=E(c.note||'本方案按所示矩形范围布置。实施前须由场地方核实出入口、用电、承重、吊挂、无障碍及疏散条件。');
 const status=l.problem?'待调整草案':l.over?'超预算草案':'客户沟通稿';
 const page=(n,en,cn,inside)=>`<section><header><b>场序　/　SCENE</b><i>${en}　　　 0${n}　／　05</i></header>${n>1?`<div class="row"><h2>${cn}</h2><small>${title}　 / 　${venue}</small></div>`:''}${inside}<footer><span>${status}　 / 　AI 辅助设计，所有效果图仅为示意。尺寸以现场复尺为准。</span><b>${cn}　　0${n}</b></footer></section>`;
 const stat=arr=>`<div class="stat">${arr.map(([a,b])=>`<div><small>${a}</small><b>${E(b)}</b></div>`).join('')}</div>`;
 const imgs=(src,label)=>`<img alt="${label}" src="${src}">`;
 let html=page(1,'EVENT DESIGN','布置方案',`<div class="row"><h1>${title}</h1><small>${venue}　 / 　${TYPES[c.type]}</small></div>
 <div class="two"><img class="hero" alt="正面效果示意" src="${asset.front}"><div class="right">${l.sections.map(([name,txt])=>`<article><h4>${name}</h4><p>${E(txt)}</p></article>`).join('')}</div></div>
 ${stat([['场地净宽 × 进深',dim(c.width,c.length)],['主舞台',dim(c.stage,c.depth)],['已排 / 需求',l.served+' / '+c.people+' '+qtyUnit(c.type)],['配置',l.code+'方案'],['含税估价',money(l.total)]])}
 <p style="margin-top:13px;font-size:15px;color:#486058">${l.problem||l.over?E(l.decision):'执行备注　'+comment}</p>`);
 const coord=pointRows(c,l);
 html+=page(2,'FLOOR PLAN','平面与点位',`<div class="two"><div class="plan">${imgs(asset.plan,'平面点位图')}</div><div class="right">
 <div class="kicker">定位基准　/　左上角为原点，X 向右、Y 向下，单位 m</div>
 <p style="font-size:14px;margin:4px 0 11px">表中 X、Y 为各占地矩形左上角。B 区外框包含通道，分席坐标见工作簿。</p>
 ${table(['编号','点位','X','Y','宽 × 深'],coord.map(a=>[a.id,cut(a.label,9),a.x.toFixed(2),a.y.toFixed(2),m(a.w)+' × '+m(a.d)]),[2,3,4],'coord')}
 <div class="photo">${asset.input?imgs(asset.input,'场地参考图'):''}<div><b>${src?'参考场地照片':c.photo?'客户提供的场地照片':'基于输入的场地尺寸'}</b><br>${src?`<a href="${src.url}">${src.name}</a><br>${attribution}<br>演示尺寸为自拟数据，照片仅用于空间风格参考。`:'按输入尺寸绘图，未从照片推算精确尺寸。'}${c.underlay?'<br>已叠加客户底图。':''}</div></div></div></div>
 <div class="footbox"><small>舞台位于图上方。主通道 ${m(c.aisle)} m，排距 ${m(l.pitch)} m。${l.obs.length?'已标 '+l.obs.length+' 个避让区。':''}本图仅用于方案沟通，不作为施工或疏散审批依据。</small></div>`);
 html+=page(3,'SPATIAL VIEWS','空间效果示意',`<div class="two"><div class="fig">${imgs(asset.side,'侧面效果示意')}<h3>01　面向主舞台</h3><p>${E(COLORS[c.style].label)}主视觉，${l.stage.back==='led'?'LED 显示屏':'软膜背景'} ${dim(l.stage.sw,l.stage.sh)}。舞台高 ${l.stage.h} m，左右各设一只音箱。</p></div><div class="fig">${imgs(asset.iso,'轴测效果示意')}<h3>02　全场轴测</h3><p>按点位布置 ${l.rows.length} 排${E(l.bzone?.label||'观众区')}，后区预留签到或服务空间。轴测图省略部分墙体和顶面，便于查看布局。</p></div></div>
 <div class="notes"><div><h4>入场与接待</h4>${c.sign?'签到台设在 C01，配合 C05 导视分流。':'以 C05 入口导视引导来宾。'}${c.wall?'合影安排在 C03。':''}${c.tea?'茶歇设在 C04，餐饮另计。':''}</div><div><h4>安装与联调</h4>先核实舞台净空和屏幕规格，后区控台与音箱联调。按排号逐区核对数量，入场前走一遍实际路线。</div><div><h4>图像说明</h4>效果图按点位与输入尺寸实时建模。墙体、窗、屋顶和光照为示意，实际饰面与光环境以现场为准。</div></div>`);
 html+=page(4,'MATERIAL SCHEDULE','物料与服务清单',`<p class="kicker">计量单位　/　规格按宽 × 深 × 高或宽 × 高标注，尺寸单位 m</p>
 ${table(['点位','物料 / 服务','规格','材质 / 配置','数量','单位'],l.items.map(o=>[o.id,o.label,o.spec,o.material,o.qty,o.unit]),[4],l.items.length>13?'tight':'')}
 <div class="footbox"><small>面积项按实际规格相乘。主屏与背景按正面、舞台按占地计量。基础家具与设施以当次排布为准。制作前需复核现场尺度与物料规格。</small></div>`);
 html+=page(5,'COST BREAKDOWN','活动布置报价',`<p class="kicker">${l.code}方案　/　人民币元，按单场计价。单价未税，税率和价格均为自拟参考值。</p>
 ${table(['点位','项目','计量依据','数量','单位','未税单价','未税小计'],l.items.map(o=>[o.id,o.label,o.why,o.qty,o.unit,money(o.price),money(o.amount)]),[3,5,6],'tight')}
 <div class="totals"><div><h4>报价范围</h4><small>含表内物料、搭拆及运输，不含场租、餐饮、内容制作、增容及审批费用。逐行金额四舍五入至分，再按未税总额计税。${c.budget?'本轮预算 '+money(Math.round(100*c.budget))+'，'+(l.over?'超出':'余量')+' '+money(Math.abs(l.delta))+'。':''}</small></div><div><div class="row"><span>未税合计</span><b>${money(l.subtotal)}</b></div><div class="row"><span>税额（${c.tax}%）</span><b>${money(l.tax)}</b></div><div class="row total"><span>含税合计</span><span>${money(l.total)}</span></div></div></div>`);
 return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=1240"><title>${title} ｜ 活动布置方案</title>${placard}</head><body><nav class="tools"><strong>${title}　 / 　${status}</strong><button onclick="window.print()">打印或另存 PDF</button></nav><main>${html}</main></body></html>`;
}
export function imageBytes(s){return Uint8Array.from(atob(s.split(',')[1]),k=>k.charCodeAt(0))}
const wait=()=>new Promise(r=>setTimeout(r,20));
export async function materialize(c,l,input,progress=()=>{}){
 const plan=planSVG(c,l,{exporting:true}),floor=planSVG(c,l,{blank:true,under:false,exporting:true});
 let a={input:input||'',vector:plan.svg,empty:floor.svg,plan:await svgPNG(plan)};
 for(const [i,mode] of ['front','side','iso'].entries()){progress('生成效果图 '+(i+1)+' / 3');await wait();a[mode]=renderRoom(c,l,mode,1800,1080).toDataURL('image/jpeg',.94)}
 a.html=book(c,l,a);return a
}
function pdfJpegs(images){
 const chunks=[],offsets=[];let size=0;
 function part(s){let b=typeof s==='string'?strToU8(s):s;chunks.push(b);size+=b.length}
 function obj(i,s=''){offsets[i]=size;part(i+' 0 obj\n'+s)}
 const end=()=>part('\nendobj\n');
 part('%PDF-1.4\n%âãÏÓ\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');end();
 obj(2,`<< /Type /Pages /Count ${images.length} /Kids [${images.map((_,i)=>3+i*3+' 0 R').join(' ')}] >>`);end();
 for(const [i,k] of images.entries()){
 let id=3+3*i,ins='q 841.89 0 0 595.28 0 0 cm /Img Do Q';
 obj(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Resources << /XObject << /Img ${id+2} 0 R >> >> /Contents ${id+1} 0 R >>`);end();
 obj(id+1,`<< /Length ${ins.length} >>\nstream\n${ins}\nendstream`);end();
 obj(id+2,`<< /Type /XObject /Subtype /Image /Width ${k.w} /Height ${k.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${k.a.length} >>\nstream\n`);part(k.a);part('\nendstream');end()
 }
 const ix=size;part(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);for(let j=1;j<offsets.length;j++)part(String(offsets[j]).padStart(10,'0')+' 00000 n \n');
 part(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${ix}\n%%EOF`);return new Blob(chunks,{type:'application/pdf'})
}
export async function toPDF(html,progress=()=>{}){
 const frame=document.createElement('iframe');frame.style='position:fixed;top:0;left:-3200px;width:1280px;height:950px;pointer-events:none;visibility:visible;border:none';frame.setAttribute('aria-hidden','true');
 const ready=new Promise(ok=>frame.onload=ok);frame.srcdoc=html;document.body.append(frame);
 try{
 await ready;const doc=frame.contentDocument;await doc.fonts.ready;await Promise.all([...doc.images].map(im=>im.decode()));
 let images=[];
 for(let [i,el]of Array.from(doc.querySelectorAll('section')).entries()){
 progress(`排版客户方案　${i+1} / 5`);await wait();
 let cn=await html2canvas(el,{scale:2,logging:false,backgroundColor:'#fff',windowWidth:1280,windowHeight:980,scrollX:0,scrollY:0});
 images.push({a:imageBytes(cn.toDataURL('image/jpeg',.945)),w:cn.width,h:cn.height});cn.width=0
 }
 return pdfJpegs(images)
 }finally{frame.remove()}
}
export async function pack(c,l,a,progress=()=>{}){
 const pdf=await toPDF(a.html,progress);
 progress('整理交付文件');await wait();
 const files={'01 布置提案.pdf':new Uint8Array(await pdf.arrayBuffer()),'02 客户提案（可打印）.html':strToU8(a.html),'03 平面点位图.png':imageBytes(a.plan),'04 平面点位图.svg':strToU8(a.vector),'05 正面效果示意.jpg':imageBytes(a.front),'06 侧面效果示意.jpg':imageBytes(a.side),'07 轴测效果示意.jpg':imageBytes(a.iso),'08 物料与报价.xlsx':xlsx(c,l)};
 return new Blob([zipSync(files,{level:3})],{type:'application/zip'})
}

