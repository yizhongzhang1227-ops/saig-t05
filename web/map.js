// Axonometric floor drawing. Positions come from Scene, heights are schematic.
export function drawMap(project,cn,esc){
 const {width:W,length:D,points,cells}=project
 const coord=(x,y,h=0)=>[440+x*302/W-y*328/D,89+x*153/W+y*237/D-h]
 const poly=(vs,fill,stroke='none',extra='')=>'<polygon points="'+vs.map(v=>v.join(',')).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width=".8" '+extra+'/>'
 const line=(a,b,col='#dce0e5',width=1,extra='')=>'<path d="M'+a+' L'+b+'" stroke="'+col+'" fill="none" stroke-width="'+width+'" '+extra+'/>'
 const floor=(x,y,w,d,z=0)=>[coord(x,y,z),coord(x+w,y,z),coord(x+w,y+d,z),coord(x,y+d,z)]
 function block(x,y,w,d,z,h,t='#fff',l='#c2c9d2',r='#919dac'){
   const [a,b,c,e]=floor(x,y,w,d,z+h),[,u,v,k]=floor(x,y,w,d,z)
   return poly([e,c,v,k],l)+poly([b,c,v,u],r)+poly([a,b,c,e],t,'#1e334515')
 }
 const hues={terra:['#ff9750','#a23114','#d95324'],tide:['#64a4f6','#123a85','#2758ab'],jade:['#52b998','#134b42','#288362'],iris:['#ba8aff','#58258e','#7839cd']}
 const [light,dark,main]=hues[project.style]||hues.terra
 let svg='<defs><filter id="ds" x="-50%" y="-55%" width="200%" height="220%"><feDropShadow dx="0" dy="5" stdDeviation="6" flood-color="#1f3247" flood-opacity=".13"/></filter><linearGradient id="led" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+dark+'"/><stop offset=".58" stop-color="'+main+'"/><stop offset="1" stop-color="'+light+'"/></linearGradient></defs>'
 svg+='<g filter="url(#ds)">'+block(0,0,W,D,-12,12,'#f5f6f7','#cad1d9','#9eabba')+'</g>'
 for(let i=1;i<W;i+=Math.ceil(W/40))svg+=line(coord(i,0),coord(i,D),'#dfe4e9',.84)
 for(let i=1;i<D;i+=Math.ceil(D/40))svg+=line(coord(0,i),coord(W,i),'#dfe4e9',.84)
 svg+=block(0,0,W,D*.016,0,33,'white','#e1e6ed','#bac4d0')+block(0,0,W*.019,D,0,32,'white','#d3dbe5','#e4e9ee')
 for(let i of [.02,.24,.49,.74,.97])svg+=block(i*W,.018*D,.022*W,.018*D,0,37,'#fdfdfd','#bbc6d3','#98a6b6')
 for(let i of [.15,.36,.61,.86])svg+=block(.017*W,i*D,.02*W,.02*D,0,36,'#fff','#b4c1d1','#9daabb')
 for(let s of [-.058,.058]) svg+=line(coord((.5+s)*W,D*.235),coord((.5+s)*W,D*.99),'#afbcca',1.1,'stroke-dasharray="5 5"')
 const obs=project.obs||[]
 for(let o of obs)svg+=block(o.x,o.y,o.w,o.d,0,15,'#abb4bd','#8d97a1','#748291')
 const labels=[]
 function shape(p){
   const {x,y,w,d,kind:k}=p
   let o=poly(floor(x+.14,y+.15,w,d),'#18315422'),h=19
   if(k==='stage'){
    h=40
    o+=block(x,y,w,d,0,10,'#424e60','#222f43','#121e31')
    o+=block(x+w*.1,y,w*.8,.19,10,52,'#25344a','#263749','#142435')
    const [sx,sy]=coord(x+w*.1,y+.195,62),len=w*.8*302/W
    o+='<g transform="matrix(1 .5066 0 1 '+sx+' '+sy+')"><rect width="'+len+'" height="52" fill="url(#led)"/>'
    for(let j=0;j<11;j++)o+='<path d="M0 '+(38+j)+' Q '+(len*.22)+' '+(27+j)+' '+(len*.51)+' '+(39+j)+' T '+len+' '+(25+j)+'" fill="none" stroke="#ffebbb" stroke-opacity=".62" stroke-width=".6"/>'
    o+='<rect x="10" y="9" width="13" height="1.6" fill="#fff"/><rect x="10" y="12" width="6" height="1.2" fill="#fff"/><text x="'+len/2+'" y="28" font-size="9.5" font-weight="700" fill="white" text-anchor="middle">'+(project.demo?'江岸咖啡冬季新品发布会':'MAIN  STAGE')+'</text></g>'
    for(let f of [.08,.34,.64,.9])o+=block(x+f*w,y+d*.71,.19,.18,10,3,light,'#1b2b36','#132134')
    o+=block(x+w*.32,y+d,.36*w,.25,0,6,'#707c8e','#334257','#303e4d')
   }else if(k==='sound'){
    h=32;o+=block(x,y,w,d,0,3,'#455468','#192636','#182737')+block(x+w*.42,y+d*.37,.09,.11,3,17,'#4a5564','#38475e','#1a2434')+block(x,y,w,d,20,18,'#36465e','#192535','#0e1823')
   }else if(k==='zone'){
    o='';h=3
    for(let t of cells){
      let a=t.x,b=t.y,c=t.w,e=t.d
      o+=poly(floor(a+.04,b+.1,c,e),'#1f34512b')
      if(c<.8)o+=block(a,b,c*.92,e*.8,2,3,'#8493a7','#2c3b4f','#4b586c')+block(a,b+e*.68,c*.94,e*.23,1,8,'#8190a5','#475770','#24364e')
      else o+=block(a,b,c*.88,e*.68,0,11,'white','#acb9c8','#8090a3')+block(a+c*.18,b+e*.78,c*.56,e*.17,0,7,'#53657c','#36475b','#152a43')
    }
   }else if(k==='guide'||k==='wall'){
    h=29;o+=block(x,y,w,d,0,4,'#454f5b','#2b3545','#1c293c')+block(x,y+.1,w,.17,4,32,light,main,dark)
    let [u,v]=coord(x+.04,y+.28,22);o+='<text transform="translate('+u+' '+v+') skewY(26)" fill="white" font-size="9">→</text>'
   }else{
    h=15;o+=block(x,y,w,d,0,14,k==='console'?'#647182':'#fff',k==='sign'?main:'#bdc9d3',k==='sign'?dark:'#9ba8b6')
    if(k==='console')o+=block(x+w*.2,y+.04,w*.52,.12,14,10,'#35445c','#233647','#151f34')
    if(k==='tea')for(let f of [.08,.24,.42,.64,.8])o+=block(x+w*f,y+.12,.16,.2,14,4,'#f5c789','#b68e6d','#936645')
    if(k==='sign')o+=block(x+.2,y+.2,.45,.18,14,6,light,main,dark)
   }
   const b=coord(x+w/2,y+d/2,h)
   labels.push({...p,b})
   return '<g data-act="point" data-v="'+p.id+'" class="target">'+o+'</g>'
 }
 for(let p of points.slice().sort((a,b)=>(a.y+a.x*.5)-(b.y+b.x*.5)))svg+=shape(p)
 const tag=coord(W*.5,D*1.08);svg+='<g transform="translate('+tag+') rotate(26.8)"><text fill="#8290a3" font-size="13" font-weight="600" text-anchor="middle">↑　主入口</text></g>'
 const left=['A02','B','C04','C01']
 let custom=points.some(p=>p.id.startsWith('P'))
 for(let side of [0,1]){
  let stack=labels.filter((p,i)=>custom?i%2===side:+(!left.includes(p.id))===side).sort((a,b)=>a.b[1]-b.b[1])
  for(let [j,p] of stack.entries()){
    let [x,y]=p.b,co=cn[p.status],v=(stack.length===1?240:54+j*(407/(stack.length-1)))+(p.id==='C04'&&stack.length===4?32:0),u=side?709:13,anchor=u+(side?0:158)
    let inner=(side?Math.max(x+12,anchor-38):Math.min(x-12,anchor+38))
    svg+='<g data-act="point" data-v="'+p.id+'" class="target"><path d="M'+x+' '+y+' L'+inner+' '+v+' H'+anchor+'" stroke="'+co+'" stroke-opacity=".78" fill="none" stroke-width="1.45" stroke-dasharray="4 3"/><circle cx="'+x+'" cy="'+y+'" r="12" fill="'+co+'" opacity=".18"/><circle cx="'+x+'" cy="'+y+'" r="6.3" stroke="#fff" stroke-width="2.5" fill="'+co+'"/><g role="button" class="target" aria-label="'+esc(p.label)+'" tabindex="0" data-act="point" data-v="'+p.id+'"><rect x="'+u+'" y="'+(v-22)+'" width="158" height="44" rx="11" fill="white" stroke="#dfe4eb" filter="url(#ds)"/><circle cx="'+(u+17)+'" cy="'+v+'" r="5" fill="'+co+'"/><text x="'+(u+29)+'" y="'+(v+5)+'" font-size="15" font-weight="650" fill="#677386">'+p.id+'</text><text x="'+(u+66)+'" y="'+(v+5)+'" font-size="16" font-weight="650" fill="#1e293b">'+esc(p.label.slice(0,5))+'</text></g></g>'
  }
 }
 return '<svg class="drawing" viewBox="0 0 880 520" xmlns="http://www.w3.org/2000/svg">'+svg+'</svg>'
}
