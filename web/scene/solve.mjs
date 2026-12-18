import {PRICES,TIERS,READ,TYPES,COLORS,clamp,f2,m,dim,money,qtyUnit,validate} from './model.mjs';
export const overlap=(a,b,pad=0)=>a.x+a.w>b.x+1e-5-pad&&b.x+b.w>a.x+1e-5-pad&&a.y+a.d>b.y+1e-5-pad&&b.y+b.d>a.y+1e-5-pad;
export const box=(x,y,w,d)=>({x:f2(x),y:f2(y),w:f2(w),d:f2(d)});
export const bounds=(b,c)=>b.x>=0&&b.y>=0&&b.x+b.w<c.width+.0001&&b.y+b.d<c.length+.0001;
export const cfg={
 forum:{w:.52,d:.53,gap:.09,pitch:1.05,unit:1,word:'观众椅',noun:'座'},
 lab:{w:1.4,d:1.25,gap:.23,pitch:1.97,unit:2,word:'双人课桌组',noun:'桌'},
 banquet:{w:2.6,d:2.6,gap:.75,pitch:3.45,unit:8,word:'圆桌组',noun:'桌'},
 fair:{w:1.9,d:1.2,gap:.55,pitch:2.95,unit:1,word:'市集摊位',noun:'摊'}
};
function layout(c,tier,pad=0){
 const W=c.width,D=c.length,H=c.height,K=cfg[c.type],cx=f2(W/2),stageH=H>=3.6?.4:.2;
 const w=c.stage,d=c.depth,sy=.85,ax=f2(sy+d+1.35),south=D-3.75;
 const points=[],obs=c.obstacles.map((o,i)=>({...o,...box(o.x,o.y,o.w,o.d),id:'X'+(i+1).toString().padStart(2,'0'),label:o.label||'避让区',kind:'obstacle'}));
 const screens={plus:[.94,.45],balance:[.8,.4],eco:[.72,.34]};
 const sw=Math.floor((w*screens[tier][0]+.0001)*2)/2;
 const sh=Math.max(1.5,Math.floor(Math.min(sw*.55,H-stageH-.25,w*screens[tier][1]+.5)*2)/2);
 const lights=tier==='plus'?8:tier==='balance'?4:2;
 const stage={id:'A01',label:'主舞台',kind:'stage',...box(cx-w/2,sy,w,d),h:stageH,sw,sh,lights,back:tier==='eco'?'print':'led'};
 const errors=[],notes=[];
 const aisle=box(cx-c.aisle/2,ax-.75,c.aisle,D-ax+.75);
 const access=box(.35,D-3.68,W-.7,.84);
 const obstacles=[...obs,aisle,access];
 if(obs.some(o=>!bounds(o,c)))errors.push('避让区超出场地，请调整尺寸或重新标注。');
 if(obs.some(o=>overlap(o,aisle)||overlap(o,access)))errors.push('避让区占用中央或后部通道，请调整避让区或场地朝向。');
 function use(p){
 const pos=c.moves[p.id]; if(pos){p.x=pos.x;p.y=pos.y}
 if(!bounds(p,c))errors.push(p.id+' 超出房间边界');
 const h=[...obstacles,...points].find(b=>overlap(b,p,.02));if(h)errors.push(p.id+' 与'+(h.id||'预留通道')+'重叠');
 points.push(p);return p}
 use(stage);
 const boxY=f2(sy+d-.63);
 for(const [i,s] of [-1,1].entries())use({id:'A0'+(i+2),label:i?'右侧扩声':'左侧扩声',kind:'sound',...box(cx+s*(w/2+.39)-.25,boxY,.5,.5),h:1.9});
 function service(id,label,kind,a,b,h,preferred,dy,right=false){
 let best=null,score=Infinity;
 for(let iy=0;iy<=4;iy++)for(let ix=0;ix<Math.ceil(W*5);ix++){
 const xx=f2(right?W-a-.42-ix*.2:.42+ix*.2),yy=f2(D-dy+([0,-1,1,-2,2][iy]*.27));
 const q=box(xx,yy,a,b);
 if(xx<.28||xx+a>W-.28||yy<D-2.72||yy+b>D-.2)continue;
 if([...points,...obstacles].some(o=>overlap(q,o,.18)))continue;
 const v=Math.abs(xx-preferred)+iy*.3;if(v<score){score=v;best=q}
 }
 if(!best&&!c.moves[id]){errors.push('后区放不下'+label+'，请调整后区或取消附加设施');return}
 use({id,label,kind,h,...(best||box(preferred,D-dy,a,b))})
 }
 if(c.sign)service('C01','入口签到','sign',2,.65,1,cx-c.aisle/2-2.55,1.22);
 service('C02','音视频控台','console',1.5,.7,1.1,cx+c.aisle/2+.64,2.47,true);
 if(c.wall)service('C03','合影背景','wall',Math.min(3,Math.floor((W-c.aisle-2)*.5)),.38,Math.min(2.4,H-.2),W-3.5,.76,true);
 if(c.tea)service('C04','茶歇台','tea',1.8,.7,.9,.45,2.54);
 service('C05','入口导视','guide',.6,.4,1.85,cx+c.aisle/2+.33,.88,true);
 const cells=[],rows=[],capacity=[],inner=c.aisle/2+.16;
 const side=.91;
 const maxN=Math.max(0,Math.floor((W/2-inner-side+K.gap+.0001)/(K.w+K.gap)));
 const pitch=f2(K.pitch+pad);
 let maxR=Math.max(0,Math.floor((south-ax-K.d-.14)/pitch)+1);
 let target=Math.ceil(c.people/K.unit);
 let ideal=clamp(Math.ceil(Math.sqrt(target*K.pitch*1.42/(K.w+K.gap))/2),1,maxN||1);
 if(target>maxR*ideal*2)ideal=maxN;
 if(c.type==='lab'&&target%4===0&&target<=maxR*4&&maxN>=2)ideal=2;
 if(c.type==='banquet'||c.type==='fair')ideal=maxN;
 let slots=0;
 for(let r=0;r<maxR;r++){
 const arr=[],y=f2(ax+r*pitch);
 for(let j=0;j<maxN;j++)for(let side of [-1,1]){
 let q=box(cx+side*(inner+j*(K.w+K.gap)+K.w/2)-K.w/2,y,K.w,K.d);
 if(![...points,...obs].some(o=>overlap(o,q,.08))){arr.push({...q,side,j,r});slots++}
 }
 capacity.push(arr)
 }
 let required=Math.min(target,slots),rowCount=Math.min(maxR,Math.max(1,Math.ceil(required/(2*ideal))));
 while(rowCount<maxR&&capacity.slice(0,rowCount).reduce((n,row)=>n+row.length,0)<required)rowCount++;
 let left=required;
 for(let r=0;r<rowCount;r++){
 const minHave=left-capacity.slice(r+1,rowCount).reduce((n,row)=>n+row.length,0);
 const take=Math.max(minHave,Math.min(capacity[r].length,Math.ceil(left/(rowCount-r))));
 if(!take)continue;
 const sel=capacity[r].sort((a,b)=>a.j-b.j||(r%2?b.side-a.side:a.side-b.side)).slice(0,take).sort((a,b)=>a.x-b.x);
 let count=0;
 for(let unit of sel){
 let n=Math.min(K.unit,c.people-(required-left)*K.unit);count+=n;
 cells.push({...unit,id:'B'+String(cells.length+1).padStart(3,'0'),n});left--;
 }
 rows.push({idx:r+1,count,start:sel[0].x,end:f2(sel.at(-1).x+K.w),y:sel[0].y,units:sel.length});
 }
 const served=cells.reduce((n,p)=>n+p.n,0),capacityNum=slots*K.unit;
 if(served<c.people)errors.push('按当前间距只能放下 '+served+' '+qtyUnit(c.type)+'，还差 '+(c.people-served)+'。请减量、扩大场地或缩小舞台。');
 let bzone=cells.length?{id:'B',label:K.word,kind:'zone',...box(Math.min(...cells.map(p=>p.x)),cells[0].y,Math.max(...cells.map(p=>p.x+p.w))-Math.min(...cells.map(p=>p.x)),cells.at(-1).y+K.d-cells[0].y)}:null;
 if(c.type==='fair')notes.push('按摊位核算，客流、用电和展商座椅须另行确认。');
 if(obs.length)notes.push('按标注矩形避让，视线遮挡请到现场核查。');
 return {points,obs,cells,rows,stage,aisle,access,errors,notes,served,capacityNum,bzone,pitch,tier}
}
function quote(c,L) {
 const s=L.stage,items=[];
 const group=id=>L.points.filter(p=>p.kind===id),set=key=>group(key).map(p=>p.id).join(' / ');
 const add=(key,id,spec,q,why='')=>{
 const [label,material,unit]=PRICES[key],price=Math.round(100*c.prices[key]),qty=f2(q);
 const amount=Math.floor((price*Math.round(100*qty)+50)/100);
 items.push({key,id,label,material,spec,unit,price,qty,amount,why:why||qty+unit})};
 add('deck','A01',dim(s.w,s.d,s.h),s.w*s.d,`${m(s.w)} × ${m(s.d)}`);
 add(s.back,'A01',dim(s.sw,s.sh),s.sw*s.sh,`${m(s.sw)} × ${m(s.sh)}`);
 add('spot','A01',dim(.2,.2,.25),s.lights);
 add('pa',set('sound'),dim(.5,.5,1.9),group('sound').length);
 add('mic','A01',dim(.25),L.tier==='plus'?4:2);
 if(c.type==='lab')add('desk','B',dim(1.4,.55,.75),L.cells.length);
 if(c.type==='banquet')add('dinner','B','Ø 1.50 × 0.75 m',L.cells.length);
 if(c.type==='fair')add('stall','B',dim(1.9,1.2,2.3),L.cells.length);
 if(L.served&&c.type!=='fair')add('chair','B',dim(.52,.53,.86),L.served);
 for(const p of L.points.filter(p=>p.id.startsWith('C'))){
 const key=({sign:'welcome',guide:'guide',wall:'photo',tea:'bar',console:'console'})[p.kind];
 add(key,p.id,dim(p.w,p.d,p.h),p.kind==='wall'?p.w*p.h:1,p.kind==='wall'?`${p.w} × ${p.h}`:'')
 }
 add('ops','全场','8 小时 / 班',2+Math.ceil((c.type==='fair'?L.served*5:L.served)/60)+(L.tier==='plus'?1:0));
 add('truck','全场','市内往返',Math.max(1,Math.ceil((c.type==='fair'?L.served*8:L.served)/140)));
 const subtotal=items.reduce((n,o)=>n+o.amount,0),tax=Math.floor((subtotal*Math.round(c.tax*100)+5000)/10000),total=subtotal+tax;
 const delta=Math.round(c.budget*100)-total;
 return {items,subtotal,tax,total,delta,over:c.budget>0&&delta<0}
}
export function solve(c) {
 const v=validate(c);if(v)throw new Error(v);
 let options=[];
 for(let t of Object.keys(TIERS)){
 const list=[.35,.15,0].map(pad=>layout(c,t,pad));
 list.sort((a,b)=>a.errors.length-b.errors.length||b.served-a.served||b.pitch-a.pitch);
 const L=list[0],Q=quote(c,L);
 options.push({...L,...Q})
 }
 let best=options.find(l=>!l.errors.length&&!l.over)||[...options].sort((a,b)=>a.errors.length-b.errors.length||a.total-b.total)[0];
 const l=c.strategy==='auto'?best:options.find(o=>o.tier===c.strategy);
 const title=TYPES[c.type],code=TIERS[l.tier],st=COLORS[c.style],problem=l.errors.length>0;
 const screen=l.stage.back==='led'?'LED 主屏':'软膜背景';
 const sections=[
 ['场景与主视觉',`${title}采用${st.label}色系，${m(c.stage)} × ${m(c.depth)} m 主舞台搭配 ${dim(l.stage.sw,l.stage.sh)} ${screen}。${l.stage.lights} 盏地灯配合双侧扩声。`],
 ['观众与动线',`${READ[c.type]}本版排布 ${l.rows.length} 排，共 ${l.served} ${qtyUnit(c.type)}，主通道净宽按 ${c.aisle} m 预留。`],
 ['后区与执行',`由图下方中央进场，后区布置${l.points.filter(p=>p.id.startsWith('C')).map(p=>p.label).join('、')}。先复尺和核对出入口，再搭台、接线、摆位，最后联调。`]
 ];
 return {...l,sections,problem,code,options:options.map(o=>({tier:o.tier,total:o.total,over:o.over,screen:o.stage.back==='led'?'LED':'软膜',sw:o.stage.sw,sh:o.stage.sh,lights:o.stage.lights})),decision:problem?l.errors[0]:(l.over?'超预算 '+money(-l.delta)+'。可比较其他档位或减少附加项。':(c.strategy==='auto'?`对比 3 档配置与 3 种排距，选用${code}方案。`:`已锁定${code}方案。`)+(c.budget?'预算余量 '+money(l.delta)+'。':'未设预算上限。'))};
}
export function pointRows(c,L){
 let a=L.points.slice(0,3);
 if(L.bzone)a.push(L.bzone);
 a.push(...L.points.slice(3),...L.obs);
 return a.map(p=>({...p,spec:dim(p.w,p.d),memo:({stage:'含主视觉与地灯',sound:'落地支架',zone:L.rows.length+' 排，含中间通道',sign:'来宾登记',console:'调音及画面控制',wall:'高 '+p.h+' m',guide:'指引入场',tea:'餐食另计',obstacle:'不布置物料'})[p.kind]}))
}

