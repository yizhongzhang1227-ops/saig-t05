import {zipSync,strToU8} from 'three/addons/libs/fflate.module.js';
import {PRICES,esc,dim,TYPES,m,qtyUnit} from './model.mjs';
import {pointRows} from './solve.mjs';
const col=i=>String.fromCharCode(65+i);
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ss='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const typ='application/vnd.openxmlformats-officedocument.spreadsheetml.';
const fill=x=>`<fill><patternFill patternType="solid"><fgColor rgb="FF${x}"/><bgColor indexed="64"/></patternFill></fill>`;
const font=(size,color,bold)=>`<font>${bold?'<b/>':''}<sz val="${size}"/><color rgb="FF${color}"/><name val="Microsoft YaHei"/></font>`;
const fmt=(f,n,no=0)=>`<xf numFmtId="${no}" fontId="${f}" fillId="${n}" borderId="0" xfId="0" applyFill="1" applyFont="1" applyAlignment="1" applyNumberFormat="1"><alignment horizontal="${no?'right':'left'}" vertical="center" indent="1" wrapText="1"/></xf>`;
const styles=xml+`<styleSheet xmlns="${ss}"><fonts count="5">${font(10,'24364B',false)}${font(10,'FFFFFF',true)}${font(15,'FFFFFF',true)}${font(10,'1458C8',false)}${font(11,'0A604B',true)}</fonts><fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${['12342F','347668','EFF5F3','E6F0FF','DAF4EA'].map(fill).join('')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10">${[fmt(0,0),fmt(2,2),fmt(1,3),fmt(0,4),fmt(0,0,4),fmt(0,4,4),fmt(3,5,4),fmt(4,6),fmt(4,6,4),fmt(0,0,10)].join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
const value=(v,s,f='')=>({v,s,f});
function sheet(name,txt,cols,widths,rows){
 let last=col(cols.length-1);
 let a=[[value(name,1)],[value(txt,3)],cols.map(k=>value(k,2)),...rows];
 let rws=a.map((row,i)=>`<row r="${i+1}" ht="${i===0?33:i===1?35:i===2?25:29}" customHeight="1">${row.map((k,j)=>{
 const cell=typeof k==='object'?k:{v:k,s:undefined},n=typeof cell.v==='number';
 const style=cell.s??(n?4+i%2:i%2?3:0);
 return `<c r="${col(j)}${i+1}" s="${style}" t="${n?'n':'inlineStr'}">${cell.f?'<f>'+esc(cell.f)+'</f>':''}${n?'<v>'+cell.v+'</v>':'<is><t xml:space="preserve">'+esc(cell.v)+'</t></is>'}</c>`
 }).join('')}</row>`).join('');
 return xml+`<worksheet xmlns="${ss}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/><cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rws}</sheetData><mergeCells count="2"><mergeCell ref="A1:${last}1"/><mergeCell ref="A2:${last}2"/></mergeCells><pageMargins left="0.25" right="0.25" top="0.38" bottom="0.35" header="0.15" footer="0.15"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="${rows.length>24?0:1}"/></worksheet>`;
}
export function xlsx(c,l){
 const keys=Object.keys(PRICES);
 const title=c.name+'　'+c.venue,n=l.items.length,end=3+n;
 const money=l.items.map((o,i)=>[o.id,o.label,o.spec,o.unit,o.qty,value(o.price/100,4+i%2,`'示例价表'!D${4+keys.indexOf(o.key)}`),value(o.amount/100,4+i%2,`ROUND(E${i+4}*F${i+4},2)`)]);
 money.push(['','','','','','未税小计',value(l.subtotal/100,4,`SUM(G4:G${end})`)],['','','','','税率',value(c.tax/100,9),value(l.tax/100,4,`ROUND(G${end+1}*F${end+2},2)`)],['','','','','',value('含税合计',7),value(l.total/100,8,`G${end+1}+G${end+2}`)]);
 const books=[
 ['报价单',sheet(title+'　/　'+(l.problem||l.over?'待复核报价':'布置报价'),'金额单位为人民币元。蓝色单价请在「示例价表」修改，金额按行四舍五入。按一场核算，未含场租与餐饮。',['点位','物料','规格 / 尺寸','单位','计价数量','未税单价','未税金额'],[16,27,32,12,16,19,20],money)],
 ['物料清单',sheet(title+'　/　物料清单','长度单位为米。舞台按地面面积，主视觉与合影背景按正面面积计量，控制台含基础配线。',['点位','名称','材质 / 配置','规格 / 尺寸','计量依据','数量','单位'],[16,23,35,30,20,13,11],l.items.map(o=>[o.id,o.label,o.material,o.spec,o.why,o.qty,o.unit]))],
 ['点位坐标',sheet(title+'　/　点位坐标',`${dim(c.width,c.length)}，图左上为原点，X 向右，Y 向下。矩形按左上角定位，B 区范围包含通道。均为方案示意，搭建前须复尺。`,['编号','点位','X / m','Y / m','宽 / m','深 / m','说明'],[15,30,15,15,15,15,41],pointRows(c,l).map(o=>[o.id,o.label,o.x,o.y,o.w,o.d,o.memo]))],
 ['分席明细',sheet(title+'　/　B 区明细','每行对应一个物理布置单元，坐标为左上角，方向与平面图一致。工作坊按桌统计，晚宴按圆桌统计。',['编号','排号','X / m','Y / m','占宽 / m','占深 / m','数量（'+qtyUnit(c.type)+'）'],[19,15,16,16,17,17,22],l.cells.map(o=>[o.id,o.r+1,o.x,o.y,o.w,o.d,o.n]))],
 ['示例价表',sheet('场序　/　单场活动参考单价','自拟演示价，仅用于方案试算。修改蓝色单价会联动本工作簿报价，不会改动网页工程。',['物料编码','名称','单位','未税单价','材质 / 服务范围'],[22,27,16,19,53],keys.map(k=>[k,PRICES[k][0],PRICES[k][2],value(c.prices[k],6),PRICES[k][1]]))]
 ];
 const files={};
 const file=(name,data)=>files[name]=strToU8(data);
 const rel=(n,t,f)=>`<Relationship Id="rId${n}" Type="${R}/${t}" Target="${f}"/>`;
 const rels=s=>xml+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${s}</Relationships>`;
 file('[Content_Types].xml',xml+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${typ}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${typ}styles+xml"/>${books.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="${typ}worksheet+xml"/>`).join('')}</Types>`);
 file('_rels/.rels',rels(rel(1,'officeDocument','xl/workbook.xml')));
 file('xl/workbook.xml',xml+`<workbook xmlns="${ss}" xmlns:r="${R}"><sheets>${books.map(([n],i)=>`<sheet name="${n}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
 file('xl/_rels/workbook.xml.rels',rels(books.map((_,i)=>rel(i+1,'worksheet',`worksheets/sheet${i+1}.xml`)).join('')+rel(books.length+1,'styles','styles.xml')));
 file('xl/styles.xml',styles);
 books.forEach((b,i)=>file(`xl/worksheets/sheet${i+1}.xml`,b[1]));
 return zipSync(files,{level:6})
}
