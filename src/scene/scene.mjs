import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {COLORS,TYPES,clamp,dim} from './model.mjs';
const tau=2*Math.PI;
const font='"PingFang SC","Microsoft YaHei",sans-serif';
const canv=(w,h)=>{let el=document.createElement('canvas');el.width=w;el.height=h;return el};
function graph(w,h,fn){let cn=canv(w,h),g=cn.getContext('2d');g.scale(w/1200,h/600);fn(g);return cn}
function mark(g,w,h,small=false){
 g.save();const s=Math.max(12,Math.round(w*.014));g.font='600 '+s+'px '+font;let text='示意  /  AI 辅助设计',wid=g.measureText(text).width+s*1.8;
 g.fillStyle='rgba(7,17,30,.79)';g.beginPath();g.roundRect(w-wid-s*.95,h-s*3.1,wid,s*2.1,s*.35);g.fill();g.textBaseline='middle';g.textAlign='center';g.fillStyle='white';g.fillText(text,w-s*.95-wid/2,h-s*2);g.restore()
}
function artwork(c,mode='main'){
 const p=COLORS[c.style];
 return graph(2048,1024,g=>{
 let bg=g.createLinearGradient(0,40,1130,650);bg.addColorStop(0,p.dark);bg.addColorStop(.63,p.base);bg.addColorStop(1,p.dark);g.fillStyle=bg;g.fillRect(0,0,1200,600);
 g.save();g.globalCompositeOperation='screen';const glow=(x,y,r,t)=>{let f=g.createRadialGradient(x,y,1,x,y,r);f.addColorStop(0,t+'aa');f.addColorStop(1,t+'00');g.fillStyle=f;g.fillRect(0,0,1200,600)};
 glow(1080,410,480,p.glow);glow(30,630,420,p.base);
 for(let j=0;j<3;j++){
 g.lineWidth=j===1?1.45:1;
 for(let i=0;i<108;i++){
 let a=i/108;g.beginPath();g.moveTo(-50,410+a*170+j*30);
 g.bezierCurveTo(300,160+350*a+j*65,720,960-350*a,1260,-90+510*a+j*55);
 g.strokeStyle=p.glow;g.globalAlpha=.11+Math.pow(1-a,4)*.85;g.stroke()}}
 g.restore();g.fillStyle=p.lit;g.textAlign='left';g.font='600 19px Arial';g.fillText('20  /  26      —      '+p.en,72,85);
 for(let k=0;k<3;k++){g.beginPath();g.arc(1100+k*11,72,18,0,tau);g.strokeStyle='#ffffffbf';g.lineWidth=1.6;g.stroke()}
 let title=mode==='sign'?'签到接待':mode==='tea'?'茶歇区':c.name;
 const size=Math.min(106,1010/Math.max(4,Array.from(title).length));
 g.fillStyle='#ffffff';g.font='650 '+size+'px '+font;g.fillText(title,65,286,1060);
 g.font='500 28px '+font;g.fillStyle=p.lit;
 g.fillText(mode==='main'?TYPES[c.type]+'    /    '+c.venue:mode==='sign'?'REGISTRATION':mode==='tea'?'REFRESHMENTS':'PHOTO   /   2026',72,355,1000);
 g.fillRect(73,397,70,4);
 });
}
function mapTexture(cn,rx=1,ry=1){
 let t=new T.CanvasTexture(cn);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=4;return t
}
function surface(mode,nx,ny){
 let seed=897;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const wood=mode==='oak',brick=mode==='brick';
 let cn=canv(1024,1024),g=cn.getContext('2d');g.fillStyle=wood?'#916b4a':brick?'#b4afa7':'#aba9a6';g.fillRect(0,0,1024,1024);
 let W=wood?512:brick?128:512,H=wood?48:brick?50:512;
 for(let j=0;j<1024/H;j++)for(let i=-1;i<1024/W+1;i++){
 let x=(i+(j%2)/2)*W,y=j*H,u=rand();
 g.fillStyle=wood?`hsl(33,43%,${62+u*14}%)`:brick?`hsl(35,15%,${68+u*20}%)`:`hsl(30,4%,${67+u*5}%)`;
 g.fillRect(x+1,y+1,W-1,H-1);
 if(wood)for(let k=0;k<30;k++){g.fillStyle='rgba(90,48,0,0.09)';g.fillRect(x+rand()*W,y+rand()*H,rand()*220,.8)}
 }
 let im=g.getImageData(0,0,1024,1024);for(let i=0;i<im.data.length;i+=4){let inc=(rand()-.5)*(wood?9:18);for(let k=0;k<3;k++)im.data[i+k]+=inc}g.putImageData(im,0,0);
 return mapTexture(cn,nx,ny)
}
function soft(alpha=.42){
 let cn=canv(192,192),g=cn.getContext('2d'),gd=g.createRadialGradient(96,96,0,96,96,96);gd.addColorStop(0,'rgba(255,255,255,'+alpha+')');gd.addColorStop(.48,'rgba(255,255,255,'+alpha*.62+')');gd.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gd;g.fillRect(0,0,192,192);return mapTexture(cn)
}
export function assemble(c,L,cut=false){
 const scene=new T.Scene(),W=c.width,D=c.length,H=c.height,p=COLORS[c.style],S=L.stage,oak=c.shell==='wood';
 scene.background=new T.Color(cut?0xe5ebf1:0xebe7dd);
 const mats=new Map(),geos=new Map(),copies=new Map();
 const basic=(id,color,map)=>{if(!mats.has(id))mats.set(id,new T.MeshBasicMaterial({color,map:map||null,side:T.DoubleSide}));return mats.get(id)};
 const mat=v=>{if(typeof v!=='string')return v;if(!mats.has(v))mats.set(v,new T.MeshStandardMaterial({color:v,roughness:.74,metalness:.05}));return mats.get(v)};
 const geom=(id,fn)=>{if(!geos.has(id))geos.set(id,fn());return geos.get(id)};
 const cube=geom('cube',()=>new T.BoxGeometry(1,1,1)),pl=geom('plane',()=>new T.PlaneGeometry(1,1)),cy=geom('cyl',()=>new T.CylinderGeometry(.5,.5,1,32));
 const obj=new T.Object3D();
 const add=(g,material,x,y,z,w,h,d,ry=0,rx=0,rz=0)=>{
  let mm=mat(material),key=g.uuid+mm.uuid,batch=copies.get(key);
  if(!batch){batch={g,mm,a:[]};copies.set(key,batch)}
  obj.position.set(x,y,z);obj.rotation.set(rx,ry,rz,'YXZ');obj.scale.set(w,h,d);obj.updateMatrix();batch.a.push(obj.matrix.clone())
 };
 const box=(v,...a)=>add(cube,v,...a),cyl=(v,x,y,z,r,h)=>add(cy,v,x,y,z,r,h,r);
 const rounded=(v,x,y,z,w,h,d,r,rot=0,rx=0)=>{
 let geo=geom([w,h,d,r].join(':'),()=>new RoundedBoxGeometry(w,h,d,2,r));add(geo,v,x,y,z,1,1,1,rot,rx)
 };
 const face=(v,x,y,z,w,h,dir=0)=>add(pl,v,x,y,z,w,h,1,dir);
 const textureMat=(name,cn)=>basic(name,'white',mapTexture(cn));
 const amb=soft(.73);
 const wash=(id,color,opacity)=>{if(!mats.has(id))mats.set(id,new T.MeshBasicMaterial({color,transparent:true,opacity,map:amb,depthWrite:false,side:T.DoubleSide}));return mats.get(id)};
 const shade=wash('shade',0x291e1c,.65),bloom=wash('bloom',p.accent,.65),shine=wash('shine',0xfff9ed,.55);
 const carpet=(v,x,z,w,d,h=.006)=>add(pl,v,x,h,z,w,d,1,0,-Math.PI/2);
 const shadow=(x,z,w,d,k=0)=>carpet(shade,x,z,w,d,.009+k);
 const black='#181d25',metal='#495364',warm=basic('lit','#fff7df'),cool=basic('cool',p.glow),beam=oak?'#a59077':'#525962',main=textureMat('main',artwork(c));
 const border='#f0eee7',chairColor=oak?'#41515b':'#25314a',leg='#42474f';
 const floorMat=new T.MeshStandardMaterial({map:surface(oak?'oak':'floor',W/4,D/4),roughness:.64});mats.set('floor',floorMat);
 box(floorMat,W/2,-.115,D/2,W,.23,D);
 const wallMaterial=new T.MeshStandardMaterial({map:surface(oak?'oak':'brick',W/4,H/4),roughness:.95});mats.set('wall',wallMaterial);
 box(wallMaterial,W/2,H/2,-.13,W+.2,H,.25);
 const joists=Math.max(3,Math.ceil(D/3.6)),step=D/joists;
 for(let i=0;i<=joists;i++){
 const z=step*i;
 if(!cut){
 box(beam,W/2,H-.13,z,W,.24,.16);
 if(!oak)box(beam,W/2,H-.45,z,W,.06,.075);
 for(let j=0;j<Math.ceil(W/2);j++){
 let x=(j+.5)*(W/Math.ceil(W/2));
 if(!oak)box(beam,x,H-.27,z,.055,.55,.055,0,0,(j%2?1:-1)*.75);
 }
 }
 for(let s of [-1,1]){
 const x=W/2+s*W/2;
 if(cut&&s===1)continue;
 if(i<joists){
 const cz=z+step/2,winH=H*(oak?.49:.28);
 box('#d4cfc3',x,H/2,cz,.14,H,step+.01);
 box(oak?'#b69c79':'#96938b',x-s*.081,.56,cz,.03,1.1,step-.03);
 for(let k=0;k<5;k++)if(oak)box('#685b48',x-s*.102,.56,z+step*(k+.5)/5,.015,1.1,.025);
 box(beam,x-s*.095,H*.69,cz,.07,winH+.16,step*.82);
 box(warm,x-s*.145,H*.69,cz,.04,winH,step*.8);
 for(let m=-2;m<=2;m++)box(border,x-s*.18,H*.69,cz+m*step*.146,.025,winH,.05);
 box(border,x-s*.182,H*.69,cz,.04,.05,step*.8);
 carpet(shine,x-s*.8,cz,W*.36,step*1.45);
 }
 box(beam,x-s*.11,H/2,z,.21,H,.21);
 }}
 if(cut){
 for(const x of [0,W])box('#ccd0d3',x,.21,D/2,.15,.42,D);
 }else{
 box(oak?'#ece2d0':'#626c77',W/2,H+.07,D/2,W,.13,D);
 const lanes=Math.max(2,Math.ceil(W/3));
 for(let i=0;i<lanes;i++){
 let x=W*(.5+i)/lanes;
 box(beam,x,H-.18,D/2,.075,.135,D);
 for(let j=0;j<joists;j++){let z=(j+.5)*step;
 box(black,x,H-.25,z,.18,.16,step*.65);box(warm,x,H-.34,z,.15,.04,step*.63);
 }
 }}
 for(let k=0;k<2;k++){
 const x=k===1?W-1.6:1.6;
 box('#473931',x,1.24,.01,1.65,2.48,.14);box('#b28860',x,1.19,.09,1.53,2.37,.07);
 box('#382d21',x,1.2,.14,.015,2.38,.025)
 }
 function chair(x,z,r=0){
 const sn=Math.sin(r),cs=Math.cos(r);
 const at=(dx,dz)=>[x+dx*cs+dz*sn,z-dx*sn+dz*cs];
 shadow(x,z,.98,.94);
 for(const i of [-1,1])for(const j of [-1,1]){
 let [xx,zz]=at(.185*i,.165*j);box(leg,xx,.217,zz,.036,.43,.036,r,-.06*j,.06*i);
 let [tx,tz]=at(.19*i,.17*j);shadow(tx,tz,.17,.16,.0001)
 }
 rounded(chairColor,x,.438,z,.49,.095,.453,.042,r);
 const [xx,zz]=at(0,.216);
 rounded(chairColor,xx,.68,zz,.485,.365,.069,.032,r,.085);
 for(const i of [-1,1]){const [a,b]=at(.187*i,.2);box(leg,a,.5,b,.029,.24,.026,r,.08)}
 }
 function table(x,z,w,d,h=.76,clr='#e4c08f'){
 shadow(x,z,w*1.65,d*1.95);
 box(clr,x,h-.035,z,w,.07,d);
 for(const i of [-1,1])for(const j of [-1,1])box(leg,x+i*(w/2-.09),h*.47,z+j*(d/2-.06),.048,h*.94,.048)
 }
 const sideMat=textureMat('stall',artwork(c,'main'));
 for(const b of L.cells){
 const x=b.x+b.w/2,z=b.y+b.d/2;
 if(c.type==='forum')chair(x,z);
 if(c.type==='lab'){
 table(x,b.y+.275,1.4,.55,.75);for(let j=0;j<b.n;j++){
 let px=x+(b.n===1?0:j===0?-.35:.35);chair(px,b.y+.978);box('#faf7ed',px,.76,b.y+.29,.22,.02,.27,-.1);box(p.stage,px+.126,.764,b.y+.28,.014,.014,.17)
 }}
 if(c.type==='banquet'){
 shadow(x,z,2.7,2.7);cyl('#dfd2be',x,.343,z,1.47,.686);cyl('#fff6e6',x,.717,z,1.5,.062);cyl(p.stage,x,.835,z,.24,.17);
 for(let i=0;i<b.n;i++){let th=i*tau/b.n;chair(x+Math.sin(th)*1.005,z+Math.cos(th)*1.005,th);cyl(border,x+Math.sin(th)*.565,.762,z+Math.cos(th)*.565,.237,.026)}
 }
 if(c.type==='fair'){
 for(const s of [-1,1])box(black,x+.905*s,1.15,b.y+.07,.06,2.3,.06);
 box(border,x,1.14,b.y+.06,1.8,2.25,.06);box(p.stage,x,2.135,b.y+.13,1.9,.33,.135);
 face(sideMat,x,1.42,b.y+.105,1.74,1.04);
 table(x,b.y+.87,1.8,.62,.81);box(p.stage,x,.394,b.y+1.17,1.8,.77,.05);
 const label=textureMat('stallLabel'+b.id,graph(384,64,g=>{g.fillStyle=p.stage;g.fillRect(0,0,1200,600);g.fillStyle='white';g.font='bold 320px Arial';g.textAlign='center';g.fillText(b.id,600,410,860)}));
 face(label,x,2.135,b.y+.203,1.8,.3)
 }
 }
 for(let pnt of L.obs){
 const {x,y,w,d}=pnt;box('#8d8f94',x+w/2,H/2,y+d/2,w,H,d);box('#e2a159',x+w/2,1.15,y+d/2,w+.02,.115,d+.02)
 }
 const sx=S.x+S.w/2,sz=S.y+S.d/2,front=S.y+S.d,top=S.h;
 shadow(sx,sz,S.w*1.45,S.d*1.85);
 box(p.dark,sx,top/2,sz,S.w,top,S.d);
 box(p.stage,sx,top+.006,sz,S.w,.012,S.d);
 box(p.base,sx,top*.49,front+.004,S.w,top*.92,.015);box(cool,sx,.059,front+.017,S.w,.028,.02);
 box(cool,sx,top-.036,front+.017,S.w,.018,.02);
 const panelZ=S.y+.225;
 box(black,sx,top+S.sh/2,panelZ,S.sw+.04,S.sh+.04,.23);
 face(main,sx,top+S.sh/2,panelZ+.121,S.sw,S.sh);
 for(let i=0;i<S.lights;i++){
 let x=sx-S.sw*.485+S.sw*.97*(i/(S.lights-1)),z=S.y+.61;
 box(black,x,top+.104,z,.2,.208,.2);box(cool,x,top+.211,z,.155,.015,.145);carpet(bloom,x,z,.72,1.6,top+.017);
 }
 carpet(bloom,sx,front+.07,S.w*1.2,2.7);
 for(const a of L.points){
 const x=a.x+a.w/2,z=a.y+a.d/2,h=a.h,w=a.w,d=a.d;
 if(a.kind==='stage')continue;
 shadow(x,z,w*1.5,d*2.1);
 if(a.kind==='sound'){
 cyl(black,x,.055,z,.49,.11);cyl(black,x,.68,z,.045,1.32);
 rounded(black,x,1.57,z,.46,.66,.42,.04);box('#30343e',x,1.57,z+.206,.413,.59,.022);
 box('#ebefef',x,1.33,z+.221,.058,.016,.006)
 }else if(a.kind==='console'){
 table(x,z,w,d,.79,black);box(leg,x,.834,z,.89,.09,.44);box(black,x,.98,z-.085,.45,.24,.043);box(p.accent,x,.98,z-.062,.405,.19,.012)
 }else if(a.kind==='guide'){
 box(p.dark,x,h/2,z,w,h,.11);box(black,x,.024,z,w,.048,d);const sign=textureMat('way',graph(256,768,g=>{
 g.fillStyle=p.stage;g.fillRect(0,0,1200,600);g.scale(3,1);g.fillStyle='white';g.textAlign='center';g.font='bold 210px sans-serif';g.fillText('↑',200,205);g.font='bold 78px '+font;g.fillText('入口',200,351);g.font='bold 40px Arial';g.fillText('ENTRY',200,418)}));face(sign,x,h/2,z+.059,w,h);
 }else if(a.kind==='wall'){
 box(black,x,h/2,z,w,h,d);face(textureMat('wallart',artwork(c,'wall')),x,h/2,z+d/2+.002,w,h);face(main,x,h/2,z-d/2-.002,w,h,Math.PI)
 }else{
 box('#efe5d6',x,h/2,z,w,h-.06,d);box('#fffbf4',x,h-.033,z,w,.065,d);face(textureMat(a.kind,artwork(c,a.kind)),x,h*.47,z+d/2+.004,w,h-.07);
 if(a.kind==='tea'){for(let i=-2;i<=2;i++)cyl('#faf4e5',x+i*.26,h+.083,z,.12,.169)}
 }}
 for(const {g,mm,a} of copies.values()){
 const mesh=new T.InstancedMesh(g,mm,a.length);a.forEach((mx,i)=>mesh.setMatrixAt(i,mx));mesh.castShadow=!mm.isMeshBasicMaterial&&a.length<2000;mesh.receiveShadow=!mm.isMeshBasicMaterial;scene.add(mesh)
 }
 scene.add(new T.HemisphereLight(0xfff9f1,0xc7cce3,cut?1.93:1.68));
 const sun=new T.DirectionalLight(oak?0xffebce:0xf9fbff,cut?2.25:1.95);
 sun.position.set(W*.83,H*.94,D*.43);sun.target.position.set(W*.44,0,D*.38);
 let extent=Math.max(W,D)*.72;sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent,near:.05,far:extent*4});sun.shadow.normalBias=.012;sun.shadow.bias=-.00013;
 scene.add(sun,sun.target);
 const washLight=new T.PointLight(p.accent,60,8,2);washLight.position.set(sx,S.h+S.sh*.55,S.y+1.24);scene.add(washLight);
 if(!cut){
 const fill=new T.DirectionalLight(0xf2f6ff,.92);fill.position.set(-4,8,6);scene.add(fill);
 scene.fog=new T.FogExp2(oak?0xfff2dc:0xebf0ff,.0086)
 }
 return scene
}
function clean(scene){
 const mats=new Set(),gs=new Set();scene.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material)mats.add(o.material);if(o.isInstancedMesh)o.dispose();if(o.shadow)o.shadow.dispose()});mats.forEach(m=>{m.map?.dispose();m.dispose()});gs.forEach(g=>g.dispose())
}
function pose(c,l,angle,view,aspect){
 const {width:w,length:d,height:h}=c,s=l.stage;
 const center=s.x+s.w/2,focus=s.y+.45;
 if(view==='iso'){
 const size=Math.hypot(w,d),dist=Math.max(.99*size,.98*size/aspect);
 const cam=new T.OrthographicCamera(-dist*aspect/2,dist*aspect/2,dist/2,-dist/2,.05,size*6);
 cam.position.set(w/2+size*Math.cos(angle+1.01),size*1.27,d/2+size*Math.sin(angle+1.01));cam.lookAt(w/2,h*.35,d/2);cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
 let xs=[],ys=[];
 for(let a of [0,w])for(let b of [0,d])for(let y of [-.2,h]){const p=new T.Vector3(a,y,b).project(cam);xs.push(p.x);ys.push(p.y)}
 const halfW=dist*aspect/2,halfH=dist/2;
 const ox=(Math.max(...xs)+Math.min(...xs))*halfW/2,oy=(Math.max(...ys)+Math.min(...ys))*halfH/2;
 cam.left+=ox;cam.right+=ox;cam.top+=oy;cam.bottom+=oy;
 cam.zoom=Math.min(1.83/(Math.max(...xs)-Math.min(...xs)),1.88/(Math.max(...ys)-Math.min(...ys)));cam.updateProjectionMatrix();return cam
 }
 const end=l.bzone?l.bzone.y+l.bzone.d:d*.58;
 let z=Math.min(d-.65,Math.max(end+2.3,s.sw*1.18,9));
 let off=0,el=Math.min(h*.73,Math.max(2.5,z*.23));
 if(view==='stage'){z=Math.min(d-.6,Math.max(s.sw*.99,5.1));el=Math.min(2.2,h*.56);off=-.18*w}
 if(view==='side'){z=Math.min(d-.8,Math.max(8,end+1.2));off=.381*w;el=Math.min(h*.7,3.67)}
 if(view==='back'){z=d-.42;off=-.27*w;el=Math.min(h*.82,4.1)}
 const x=clamp(center+off+angle*w*.42,.6,w-.6);
 const hfov=view==='stage'?72:view==='back'?85:67;
 const cam=new T.PerspectiveCamera(2*Math.atan(Math.tan(hfov*Math.PI/360)/aspect)*180/Math.PI,aspect,.055,220);
 cam.position.set(x,el,z);cam.lookAt(center,Math.min(s.h+s.sh*.5,el*.66),focus+(view==='stage'?.3:Math.min((z-focus)*.2,4)));cam.updateProjectionMatrix();return cam
}
let renderer=null,context=null,active=null;
export function renderRoom(c,l,view='front',w=1500,h=900,angle=0){
 const can=canv(w,h);let g=can.getContext('2d'),cut=view==='iso';
 try{
 if(!renderer){context=canv(8,8);if(!context.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true}))throw Error('WebGL2');renderer=new T.WebGLRenderer({canvas:context,antialias:true,preserveDrawingBuffer:true});renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap}
 if(active?.l!==l||active?.cut!==cut){if(active)clean(active.scene);active={scene:assemble(c,l,cut),cut,l};renderer.shadowMap.needsUpdate=true}
 renderer.setSize(w,h,false);renderer.render(active.scene,pose(c,l,angle,view,w/h));g.drawImage(context,0,0);
 if(!cut){let grad=g.createRadialGradient(w/2,h*.45,w*.15,w/2,h*.45,w*.62);grad.addColorStop(0,'#14152300');grad.addColorStop(1,'#16162442');g.fillStyle=grad;g.fillRect(0,0,w,h)}
 can.dataset.engine='webgl'
 }catch(e){console.warn('采用画布投影',e);projected(c,l,g,w,h,view);can.dataset.engine='canvas'}
 mark(g,w,h);return can
}
function projected(c,l,g,w,h,view){
 const {width:W,length:D,height:H}=c,p=COLORS[c.style];
 const X=(x,y)=>w/2+(x-W/2)*(w/W)*(.52+1.25*y/D),Y=(y,z=0)=>h*.43+h*.61*(y/D)-z/H*h*(.38+.6*y/D);
 const poly=(color,...v)=>{g.fillStyle=color;g.beginPath();for(const [x,y,z]of v)g.lineTo(X(x,y),Y(y,z));g.closePath();g.fill()};
 g.fillStyle='#dcd9d2';g.fillRect(0,0,w,h);poly('#444755',[0,0,H],[W,0,H],[W,D,H],[0,D,H]);poly(c.shell==='wood'?'#bd9f81':'#afafb0',[0,0],[W,0],[W,D],[0,D]);
 for(let j=0;j<D;j+=2.8){for(let x of [0,W])poly('#fffaeb',[x,j,H*.79],[x,j+2,H*.79],[x,j+2,H*.42],[x,j,H*.42])}
 function draw(x,y,b,d,z,t){
 poly(t,[x,y,z],[x+b,y,z],[x+b,y+d,z],[x,y+d,z]);poly(t,[x,y+d,z],[x+b,y+d,z],[x+b,y+d],[x,y+d]);poly('#0003',[x,y+d,z],[x+b,y+d,z],[x+b,y+d],[x,y+d])
 }
 const a=l.stage;draw(a.x,a.y,a.w,a.d,a.h,p.stage);let sy=a.y+.3;g.drawImage(artwork(c),X(a.x+(a.w-a.sw)/2,sy),Y(sy,a.sh+a.h),X(a.sw,sy)-X(0,sy),Y(sy,a.h)-Y(sy,a.sh+a.h));
 [...l.points.slice(1),...l.cells,...l.obs].sort((a,b)=>a.y-b.y).forEach(v=>draw(v.x,v.y,v.w,v.d,v.h||.86,v.kind?p.stage:'#36465d'));
}

