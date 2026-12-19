export const COLORS={
 tide:{label:'江蓝',dark:'#051643',base:'#174ED7',glow:'#38CEFC',lit:'#eeffff',stage:'#123788',accent:'#407bff',en:'FLOW  /  FORUM'},
 terra:{label:'陶橙',dark:'#471e19',base:'#b8351a',glow:'#ffb350',lit:'#fff7dc',stage:'#a13020',accent:'#dd592f',en:'URBAN  /  LAB'},
 jade:{label:'松石',dark:'#05322f',base:'#027163',glow:'#A2E874',lit:'#f6fff2',stage:'#006054',accent:'#159a7e',en:'GREEN  /  LAB'},
 iris:{label:'紫罗兰',dark:'#1f1040',base:'#6523ad',glow:'#ff92df',lit:'#fff6fe',stage:'#4c2071',accent:'#8d59db',en:'FUTURE  /  NIGHT'}
};
export const TYPES={forum:'发布会',lab:'工作坊',banquet:'圆桌晚宴',fair:'创意市集'};
export const TIERS={plus:'旗舰',balance:'标准',eco:'精简'};
export const READ={forum:'集中面向主屏，入场后沿中轴分流，两侧留作走动与摄影空间。',lab:'双人桌面向讲师，分组讨论时左右结对，保留中间演示路径。',banquet:'每桌最多 8 位，按两翼分桌，中央留给致辞、合影和上菜转场。',fair:'两侧摊位面向来客，统一楣板和桌陈，入口导视引导分区参观。'};
export const PRICES={
 deck:['模块舞台','铝架覆板、地毯包边','㎡',115],led:['主视觉 LED 屏','室内 LED 模组及地面支架','㎡',420],print:['主视觉软膜','铝框、哑光喷印布','㎡',98],
 pa:['扩声音箱','有源全频箱、地面支架','只',420],spot:['染色灯','铝壳 LED 地灯','盏',98],mic:['无线话筒','手持无线麦、接收机','支',140],
 chair:['活动椅','钢架、软包坐垫','把',16],desk:['双人课桌','钢架木面','张',74],dinner:['宴会圆桌','木面覆布','张',132],
 stall:['市集展台','铝架、覆膜板、楣板','组',385],welcome:['签到台','板材、哑面贴膜','组',320],guide:['入口导视','金属底座、双面画板','件',155],
 photo:['合影背景','铝合金框架、绷布画面','㎡',105],bar:['茶歇台','木面、围布，不含餐饮','组',245],console:['控台及配线','音视频控制器及线材','套',580],
 ops:['搭拆人工','进场搭设、撤场与基础调试','人班',410],truck:['市内运输','运送与撤回，单场往返','车次',680]};
export const stdPrices=()=>Object.fromEntries(Object.entries(PRICES).map(([k,v])=>[k,v[3]]));
export const sources=[{id:0,name:'Events Hall Interior',url:'https://polyhaven.com/a/events_hall_interior',floor:'工业展厅',shell:'brick'},
{id:1,name:'School Hall',url:'https://polyhaven.com/a/school_hall',floor:'木地板礼堂',shell:'wood'}];
export function sample(n=0){
 const c={source:n,photo:'',photoName:'',underlay:'',planName:'',crop:[0,0,1,1],obstacles:[],moves:{},prices:stdPrices(),tax:6,style:'tide',strategy:'auto',aisle:2,depth:3,
 width:18,length:24,height:6,stage:10,budget:32000,people:96,sign:true,wall:true,tea:true,type:'forum',shell:'brick',name:'江岸创想发布会',venue:'A 厅 · 旧仓展厅',brief:'办一场 96 人发布会，预算 3.2 万，蓝色主视觉，入口设签到、合影和茶歇。',note:'',applyPalette:false};
 if(n===1)Object.assign(c,{type:'lab',style:'terra',shell:'wood',people:40,width:14,length:19,height:5,stage:7,depth:2.5,budget:16500,aisle:1.8,name:'城市共创工作坊',venue:'B 厅 · 木调礼堂',wall:false,brief:'40 人工作坊，需要双人课桌和茶歇，暖橙色，取消合影，预算 16500 元。'});
 if(n===-1)Object.assign(c,{source:-1,brief:'',name:'新活动',venue:'自定义场地',wall:false,tea:false});
 return c;
}
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const f2=x=>Math.round((x+Number.EPSILON)*100)/100;
export const money=c=>'¥'+(c/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
export const m=x=>String(f2(x));
export const dim=(...v)=>v.map(m).join(' × ')+' m';
export const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
export const clone=o=>JSON.parse(JSON.stringify(o));
export const ranges={width:[9,60],length:[11,80],height:[2.8,15],people:[1,600],budget:[0,10000000],stage:[3,20],depth:[1.5,7],tax:[0,50],aisle:[1.2,4]};
export const labels={width:'净宽',length:'进深',height:'净高',people:'需求量',budget:'含税预算',stage:'舞台宽',depth:'舞台深',tax:'税率',aisle:'主通道'};
export function validate(c){
 if(!c||typeof c!=='object')return '项目数据格式不对';
 for(const [key,[min,max]] of Object.entries(ranges)){
  const n=c[key];if(!Number.isFinite(n)||n<min||n>max||key==='people'&&n%1!==0||Math.abs(n-f2(n))>1e-6)return labels[key]+`需要在 ${min}–${max} 之间`+(key==='people'?'，请输入整数':'，最多两位小数');
 }
 if(!Object.hasOwn(TYPES,c.type)||!Object.hasOwn(COLORS,c.style)||!['brick','wood'].includes(c.shell)||!['auto',...Object.keys(TIERS)].includes(c.strategy))return '未识别的活动选项';
 if(c.stage+1.6>c.width)return '舞台太宽，两侧需合计留出至少 1.6 m 供设备使用';
 if(c.depth+6.5>c.length)return '舞台太深，没有足够空间排布观众与后区';
 if(!c.name?.trim()||!c.venue?.trim())return '请补全活动名和场地名';
 if(Object.keys(PRICES).some(k=>!(typeof c.prices?.[k]==='number'&&c.prices[k]>=0&&c.prices[k]<=100000&&Math.abs(c.prices[k]-f2(c.prices[k]))<1e-6)))return '单价须在 0–100000 元之间，最多两位小数';
 return '';
}
export const qtyUnit=t=>t==='fair'?'个摊位':'人';
export function parseBrief(input,c){
 let t=input.normalize('NFKC').toLowerCase().replace(/(\d),(?=\d{3}(?:\D|$))/g,'$1').replace(/[零〇一二两三四五六七八九十百千]+(?=\s*(?:人|名|位|个|桌|家|米|元|万|组|席|把))/g,s=>{let n=0,num=0;for(const a of s){let z=({十:10,百:100,千:1000})[a];if(z){n+=(num||1)*z;num=0}else num='零一二三四五六七八九'.indexOf(a.replace('两','二').replace('〇','零'))}return String(n+num)});
 t=t.replace(/(\d+)\s*个\s*人/g,'$1人').replace(/(\d+(?:\.\d+)?)\s*(?:米|m)(?:宽的?|的)?(?:主)?舞台/g,'舞台宽$1米').replace(/(\d+(?:\.\d+)?)\s*(?:米|m)(?:宽的?|的)?(?:主)?(?:通道|走道|过道)/g,'通道宽$1米').replace(/(\d+)\s*位(?=\s|[。,.，]|$)/g,'$1人').replace(/(\d+)\s*人(?:左右|上下|规模)/g,'$1人');
 let d={},warnings=[],keys=[];
 function put(k,v,l){d[k]=v;keys.push(l)}
 const matches=[['fair',/集市|市集|摊位|展销|快闪|展位|摆摊/],['banquet',/晚宴|宴会|年会|酒席|婚礼|婚宴|圆桌|晚餐/],['lab',/工作坊|培训|授课|课桌|教室|研习|课堂|研修|动手/],['forum',/发布会|大会|论坛|讲座|演讲|剧院|路演|峰会|开幕|典礼|沙龙|讲堂|会议|颁奖/]];
 const mode=matches.find(([k,re])=>re.test(t))?.[0]||c.type;
 if(mode!==c.type||matches.some(([,re])=>re.test(t)))put('type',mode,TYPES[mode]);
 let name=input.match(/[《「“](.+?)[》」”]/);if(name)put('name',name[1].slice(0,24),'活动名称');
 let z=t.match(/(\d+)\s*(?:人|位(?:嘉宾|来宾|观众|客户|同学|参会者)|名|席|把椅)/),p=t.match(/(\d+)\s*(?:个|组|家)?\s*(?:摊位|展位|摊主|商户|摊\b)/),tables=t.match(/(\d+)\s*桌/);
 if(mode==='fair'&&p)put('people',+p[1],p[1]+' 个摊位');
 else if(mode==='fair'&&z)warnings.push('市集按摊位计量，请补充摊位数，客流量另行复核');
 else if(z)put('people',+z[1],z[1]+' 人');
 else if(mode==='banquet'&&tables)put('people',+tables[1]*8,tables[1]+' 桌，每桌 8 位');
 else if((mode==='fair')!==(c.type==='fair'))warnings.push('活动类型已变，请复核数量单位');
 let b=t.match(/(?:预算|造价|限额|总价|总共|控制在|不超过|上限|经费|花费|¥|报价)[^0-9，。,]{0,10}(\d+(?:\.\d+)?)\s*(万|w|千|k)?/i)||t.match(/(\d+(?:\.\d+)?)\s*(万|w|千|k)\s*(?:元|块|内|以|[,，。]|$)/i);
 if(b){let n=f2(+b[1]*({万:1e4,w:1e4,千:1e3,k:1e3}[b[2]]||1));put('budget',n,n+' 元')}
 let room=t.replace(/(?:舞台|主舞台|台子|台面)\s*(?:尺寸|宽|为|改为|改成|要|用|做)?\s*(\d+(?:\.\d+)?)\s*(?:m|米)?\s*[×x*乘]\s*(\d+(?:\.\d+)?)\s*(?:m|米)?/g,(_,a,b)=>{put('stage',+a,'舞台宽 '+a+' m');put('depth',+b,'舞台深 '+b+' m');return ''});
 let dim=room.match(/(\d+(?:\.\d+)?)\s*(?:米|m)?\s*(?:×|x|\*|乘以?|米乘)\s*(\d+(?:\.\d+)?)\s*(?:米|m)?/);
 if(dim){put('width',+dim[1],'净宽 '+dim[1]+' m');put('length',+dim[2],'进深 '+dim[2]+' m')}
 for(const [k,rx] of [['stage',/舞台(?:宽|宽度)(?:为|改成)?\s*([\d.]+)/],['depth',/舞台(?:深|进深|深度)(?:为|改成)?\s*([\d.]+)/],['width',/(?<!舞台|主屏|通道|走道|过道|中轴|道净|台净)(?:场地宽|净宽|宽)(?:度|为)?\s*([\d.]+)\s*(?:米|m)/],['length',/(?<!舞台|走道|过道|通道)(?:进深|场地长|长)(?:度|为)?\s*([\d.]+)\s*(?:米|m)/],['height',/(?:净高|层高|限高)\s*([\d.]+)/],['aisle',/(?:过道|通道|走道|中轴)(?:净宽|宽|留)?\s*([\d.]+)/]]){
 let hit=room.match(rx);if(hit)put(k,+hit[1],labels[k]+hit[1]+' m')}
 let st=[['tide',/蓝|科技|冷色/],['terra',/橙|橘|暖|红|陶土/],['jade',/绿|翠|自然|森林|环保|松石/],['iris',/紫|浪漫|粉/]].find(([,r])=>r.test(t));if(st)put('style',st[0],COLORS[st[0]].label);
 for(const [k,kw,txt] of [['wall','合影|拍照|打卡|签名墙','合影'],['sign','签到|接待|登记','签到'],['tea','茶歇|茶点|饮品|咖啡|水吧','茶歇']]){
 if(new RegExp(kw).test(t)){const yes=!new RegExp('(取消|不用|不要|不需要|无|不设|去掉|免|撤掉|不做|不加|移除|不含|不安排|不留|没有)\\s*(?:设置|安排|设|做|加|提供|再)?\\s*('+kw+')').test(t);put(k,yes,(yes?'含':'无')+txt)}
 }
 const option=[['eco',/节省|省钱|精简|最低价|低成本|便宜/],['balance',/标准版|标准档/],['plus',/豪华|旗舰|高配/],['auto',/自动选|自动比|自动档/]].find(([,r])=>r.test(t));
 if(option)put('strategy',option[0],TIERS[option[0]]||'自动比选');
 if(d.width&&d.stage===undefined&&c.stage+1.6>d.width&&d.width>=9){d.stage=Math.floor((d.width-2)*2)/2;keys.push('适配舞台宽 '+d.stage+' m')}
 return {d,keys,warnings}
}
