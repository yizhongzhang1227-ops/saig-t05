import {COLORS,esc,m,dim,f2,qtyUnit} from './model.mjs';
export function planSVG(c,l,{blank=false,active='',under=true,exporting=false,legend=true}={}){
 const p=COLORS[c.style],W=c.width,D=c.length;
 const scale=Math.min(660/W,720/D),x0=95,y0=85;
 const sw=f2(W*scale),sh=f2(D*scale),vWidth=sw+204,vHeight=sh+175;
 const font=clampfont(scale),XX=x=>f2(x0+scale*x),YY=y=>f2(y0+scale*y),u=n=>f2(n*scale);
 function clampfont(s){return Math.max(11,Math.min(18,s*.52))}
 const text=(x,y,s,sz=15,color='#3f5266',w=500,more='')=>`<text x="${x}" y="${y}" font-size="${sz}" fill="${color}" font-weight="${w}" ${more}>${esc(s)}</text>`;
 const line=(x1,y1,x2,y2,color='#8d9caf',b=1,extra='')=>`<line x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}" stroke="${color}" stroke-width="${b}" ${extra}/>`;
 const rect=(o,fill,stroke='#0000',r=1,op=1,more='')=>`<rect x="${XX(o.x)}" y="${YY(o.y)}" width="${u(o.w)}" height="${u(o.d)}" rx="${r}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="1.3" ${more}/>`;
 const arrow='marker-start="url(#arL)" marker-end="url(#arR)"';
 const underlay=c.underlay&&under;
 let inner='',tag='',grid='';
 for(let a=0;a<=W;a+=W>32?2:1){grid+=line(XX(a),y0,XX(a),YY(D),a%5?'#e4ebee':'#c6d4da',.8)}
 for(let b=0;b<=D;b+=D>32?2:1){grid+=line(x0,YY(b),XX(W),YY(b),b%5?'#e4ebee':'#c6d4da',.8)}
 if(underlay){
 const [x,y,w,h]=c.crop;
 inner+=`<image href="${esc(c.underlay)}" x="${x0-sw*x/w}" y="${y0-sh*y/h}" width="${sw/w}" height="${sh/h}" preserveAspectRatio="none" clip-path="url(#room)" opacity="0.5"/>`
 }
 inner+='<'+'g opacity="'+(underlay?.35:.94)+'">'+grid+'</g>';
 if(!blank){
 const a=l.aisle;
 inner+=rect(a,'#c6f0e5','#73bcab',0,.7,'stroke-dasharray="6 5"')+rect(l.access,'#c6f0e5','#73bcab',0,.55,'stroke-dasharray="6 5"');
 const cy=YY(a.y+a.d*.53);
 inner+=line(XX(W/2),YY(D-.2),XX(W/2),YY(a.y+.24),'#178d73',2,'stroke-dasharray="6 6" marker-end="url(#flow)"');
 if(u(a.w)>16){
 inner+=`<g transform="translate(${XX(W/2)} ${cy}) rotate(-90)"><rect x="-60" y="-10" width="120" height="20" fill="#dcf7f0" rx="4"/>${text(0,1,'主通道 '+a.w+' m',14,'#096b57',600)}</g>`
 }
 for(const a of l.cells){
 const x=XX(a.x+a.w/2),y=YY(a.y+a.d/2);
 const seat=(xx,yy,r=0)=>`<g transform="translate(${xx} ${yy}) rotate(${r})"><rect x="${-u(.25)}" y="${-u(.254)}" width="${u(.5)}" height="${u(.51)}" fill="#d6e3ef" stroke="#526e88" stroke-width=".85" rx="${u(.085)}"/>${line(-u(.203),u(.15),u(.203),u(.15),'#526e88',Math.min(2,u(.09)))}</g>`;
 if(c.type==='forum')inner+=seat(x,y);
 else if(c.type==='lab'){
 inner+=rect({...a,d:.55},'#b7cee2','#53728b',2);
 for(let k=0;k<a.n;k++)inner+=seat(x+u(a.n===1?0:k?.35:-.35),YY(a.y+.977));
 }else if(c.type==='banquet'){
 inner+=`<circle cx="${x}" cy="${y}" r="${u(.75)}" fill="#cbdaeb" stroke="#53728b"/>`;
 for(let j=0;j<a.n;j++){let t=2*Math.PI*j/a.n;inner+=seat(x+u(Math.sin(t)),y+u(Math.cos(t)),-t*180/Math.PI)}
 inner+=text(x,y,a.id.slice(1),Math.min(13,u(.55)),'#365b7b')
 }else inner+=rect(a,'#d0dfec','#53728b',2)+text(x,y,a.id,Math.min(13,u(.44)),'#365b7b',600);
 }
 for(const row of l.rows){
 const y=YY(row.y+(l.cells[0]?.d||.55)/2); if(!l.cells.length||u(l.pitch)<16&&row.idx%2===0)continue;
 tag+=text(XX(W)+30,y,`${row.count}${c.type==='fair'?'摊':'席'}`,Math.min(14,u(l.pitch)*.86),'#506783')
 }
 if(l.bzone)tag+=text(XX(W)+30,YY(l.bzone.y)-20,'B 区',13,p.stage,650);
 for(const o of l.points){
 const x=XX(o.x+o.w/2),y=YY(o.y+o.d/2),isStage=o.kind==='stage',color=isStage?p.base:o.kind==='sound'?'#233548':o.kind==='console'?'#606184':'#b26e2c';
 const move=o.id.startsWith('C')&&!exporting;
 inner+=`<g data-pid="${o.id}" ${move?'style="cursor:move"':''}>${rect(o,color,active===o.id?'#f7841e':color,isStage?4:2,.96)}`;
 if(active===o.id)inner+=rect({x:o.x-.12,y:o.y-.12,w:o.w+.24,d:o.d+.24},'none','#f7841e',3,1,'stroke-dasharray="4 2"');
 if(isStage){
 const pw=u(o.sw),zy=YY(o.y+.21);
 inner+=line(x-pw/2,zy,x+pw/2,zy,p.glow,4);
 for(let j=0;j<o.lights;j++)inner+=`<circle cx="${x+pw*.968*(j/(o.lights-1)-.5)}" cy="${YY(o.y+.6)}" r="${u(.095)}" fill="#defcff"/>`;
 const fs=Math.min(20,u(o.w)*.141,u(o.d)*.24);
 inner+=text(x,y,'A01  主舞台',fs,'white',650);
 if(u(o.d)>45)inner+=text(x,y+fs*1.1,dim(o.w,o.d),fs*.8,'#fafcff',500)
 }else{
 const scaleTag=Math.min(14,Math.max(10,u(.45)));
 if(u(o.w)>30&&u(o.d)>12)inner+=text(x,y+.3,o.id,Math.min(scaleTag,u(o.d)*.85),'white',650);
 else{
 const dx=o.kind==='sound'?(o.id==='A02'?-26:26):0,dy=o.kind==='sound'?-15:o.kind==='wall'||o.kind==='guide'?(YY(D)-y<40?YY(D)-y+15:-18):-18;
 tag+=line(x,y,x+dx,y+dy,color,1.4)+`<rect x="${x+dx-15}" y="${y+dy-8}" width="30" height="16" rx="3" fill="${color}"/>`+text(x+dx,y+dy+.4,o.id,11,'white',650)
 }}
 inner+='</g>'
 }}
 for(const o of l.obs){
 inner+=rect(o,'url(#hatch)','#b34f3f',0,1);tag+=text(XX(o.x+o.w/2),YY(o.y+o.d/2),o.id,12,'#923027',700)
 }
 const center=XX(W/2),br=YY(D),rt=XX(W),gap=u(c.aisle)/2;
 tag+=line(x0-2,y0,x0-2,br,'#263b4a',4)+line(rt+2,y0,rt+2,br,'#263b4a',4)+line(x0-4,y0-1,rt+4,y0-1,'#263b4a',4);
 tag+=line(x0-4,br,center-gap,br,'#263b4a',4)+line(center+gap,br,rt+4,br,'#263b4a',4);
 tag+=text(center,br+35,'↑  主入口',16,'#06735c',700);
 for(const x of [x0,rt])tag+=line(x,y0-8,x,29);
 for(const y of [y0,br])tag+=line(24,y,x0-10,y);
 tag+=line(x0+3,47,rt-3,47,'#586877',1.3,arrow)+text(center,27,`净宽  ${W} m`,16,'#31495c',650);
 tag+=line(45,y0+3,45,br-3,'#586877',1.3,arrow)+`<g transform="translate(24 ${y0+sh/2}) rotate(-90)">${text(0,0,`进深  ${D} m`,16,'#31495c',650)}</g>`;
 tag+=text(x0+6,br+61,`网格 ${W>32?2:1} × ${D>32?2:1} m`,12,'#536d80',500,'text-anchor="start"')+text(rt,br+61,blank?'场地底图  /  演示尺寸':'示意  /  AI 辅助设计',12,'#536d80',600,'text-anchor="end"');
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" aria-label="场地点位图" viewBox="0 0 ${vWidth} ${vHeight}" width="${vWidth}" height="${vHeight}" text-anchor="middle" dominant-baseline="central" font-family="PingFang SC,Microsoft YaHei,Arial,sans-serif"><defs>
 <clipPath id="room"><rect x="${x0}" y="${y0}" width="${sw}" height="${sh}"/></clipPath>
 <pattern id="hatch" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="#fce3d9"/><path d="M0 0L9 9" stroke="#c15a45" stroke-width="1.6"/></pattern>
 <marker id="flow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10Z" fill="#178d73"/></marker>
 <marker id="arL" viewBox="0 0 10 10" refX="0" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 5L10 0L10 10Z" fill="#586877"/></marker>
 <marker id="arR" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M10 5L0 0L0 10Z" fill="#586877"/></marker>
 </defs><rect width="100%" height="100%" fill="white"/>${inner}<g pointer-events="none">${tag}</g></svg>`;
 return {svg,scale,x0,y0,vWidth,vHeight};
}
export function toImage(url){return new Promise((ok,no)=>{let img=new Image();img.onload=()=>ok(img);img.onerror=()=>no(Error('图片无法载入，请换用 JPG、PNG 或 WebP'));img.src=url})}
export async function svgPNG(p,max=1900){
 let img=await toImage('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(p.svg)),c=document.createElement('canvas');let f=Math.min(max/p.vHeight,max/p.vWidth);
 c.width=Math.round(p.vWidth*f);c.height=Math.round(p.vHeight*f);
 const g=c.getContext('2d');g.drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/png')
}

