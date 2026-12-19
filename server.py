#!/usr/bin/env python3
"""点验 1.0 • local, single-process project host, Python 3.9+."""
import os,sys,json,secrets,re,time,threading,subprocess,base64,hashlib,ipaddress,socket,shutil,io,zipfile
from datetime import datetime
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from xml.sax.saxutils import escape

import agents
from semantic import evaluate, ENGINE
os.umask(0o077)
BASE=Path(__file__).resolve().parent
WEB=BASE/'web'
HOME=Path(os.getenv('DY_DATA',Path.home()/'Library/Application Support/Dianyan28'))
MEDIA=HOME/'photos'
MEDIA.mkdir(parents=True,exist_ok=True)
if sys.version_info[:2]==(3,12):sys.path.insert(0,str(BASE/'pushlib'))
PORT=int(os.getenv('DY_PORT','8828'))
LOCAL='127.0.0.1:'+str(PORT)
LOCK=threading.Condition(threading.RLock())
VISION=threading.BoundedSemaphore(2)
MODEL=HOME/('vision-'+hashlib.sha256((BASE/'inspect.swift').read_bytes()).hexdigest()[:10])
STATUS={'pass':'已验收','fix':'需整改','hold':'待复核','todo':'未打卡'}
LIMIT=18*1024**2
def now(): return int(time.time()*1000)
def stamp(v):return datetime.fromtimestamp(v/1000).strftime('%Y-%m-%d %H:%M:%S') if v else ''
def local_ip():
    force=os.environ.get('DY_LAN')
    if force:return force
    for dev in ['en0','en1','en2','en3','en4','en5','bridge100','en6','en7']:
        try:
            val=subprocess.check_output(['/usr/sbin/ipconfig','getifaddr',dev],stderr=subprocess.DEVNULL,timeout=1).decode().strip()
            if ipaddress.ip_address(val).is_private:return val
        except Exception:pass
    return ''
LAN=local_ip()
try:
    _name=subprocess.check_output(['/usr/sbin/scutil','--get','LocalHostName'],timeout=3).decode().strip().lower()
    BONJOUR=(_name+'.local:'+str(PORT)) if re.fullmatch('[a-zA-Z0-9-]{1,63}',_name) else ''
except Exception:BONJOUR=''
bridge=None
def compile_model():
    if not MODEL.exists() and shutil.which('swiftc'):
        try:
            tmp=MODEL.with_suffix('.build')
            subprocess.run(['swiftc',str(BASE/'inspect.swift'),'-o',str(tmp)],timeout=130,check=True)
            tmp.replace(MODEL)
        except Exception:print('本地视觉引擎未能编译，改为人工复核。',flush=True)
def encode(obj):return json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode()
def save(pr):
    pr['rev']+=1
    f=HOME/(pr['id']+'.json')
    with f.with_suffix('.tmp').open('wb') as a:
        a.write(encode(pr));a.flush();os.fsync(a.fileno())
    f.with_suffix('.tmp').replace(f)
    projects[pr['id']]=pr
    LOCK.notify_all()
def empty_point(d):
    return {**d,'status':'todo','ver':0,'history':[],'req':d.get('req') or (d.get('memo','')+' · '+d.get('spec','')),'ref':d.get('ref','')}
def fresh(layout,demo=False):
    pr={**layout,'id':secrets.token_hex(6),'created':now(),'key':secrets.token_urlsafe(21),'rev':0,'demo':demo,'jobs':{}}
    pr['points']=[empty_point(p) for p in layout['points']]
    return pr
def seed(sample=True):
    cafe=json.loads((BASE/'cafe.json').read_text())
    refs={'A01':'stage','A02':'stage','A03':'side','B':'iso','C01':'iso','C02':'iso','C04':'iso','C05':'guide'}
    req={'A01':'陶橙色主视觉，6 × 3 m 主屏居中，舞台前沿布置 4 盏地灯。','A02':'面对主舞台，左侧黑色音箱安装到支架。','A03':'面对主舞台，右侧黑色音箱安装到支架。','B':'共 80 席，分 6 排，中间留 2 m 通道。','C01':'入口左侧，签到台正面朝向来宾。','C02':'入口右侧，检查控台、显示器及布线。','C04':'后场左侧，茶歇台长 1.8 m，桌面清理完毕。','C05':'入口导视用陶橙色，箭头指向右侧，放置在入口右侧。'}
    for p in cafe['points']:
        p['ref']=refs[p['id']]+'.jpg';p['req']=req[p['id']]
    pr=fresh(cafe,True)
    if sample:
        for j,(code,s,img) in enumerate([('B','pass','iso'),('A02','pass','stage'),('A03','pass','side'),('C01','pass','iso'),('C05','fix','wrong'),('C02','hold','iso')]):
            p=point(pr,code);t=now()-(11-j*2)*60000
            p.update(status=s,ver=1,history=[dict(type='hold',time=t,photo=img+'.jpg',sample=True,ref=p['ref'],req=p['req'],ai={'kind':'review','text':'演示记录，请人工核对现场细节。','engine':'示例数据'})])
            if s!='hold':
                p['history'].append(dict(type=s,time=t+30000,sample=True,text='请换成陶橙色的导视牌，保留向右箭头。' if s=='fix' else '已确认布置。'))
                p['ver']+=1
    else:pr['name']+=' · 新场次'
    return pr
def point(pr,code):return next(x for x in pr['points'] if x['id']==code)
def snapshot(pr,admin):
    o={k:v for k,v in pr.items() if k not in ('key','jobs','plan','ledger','team')}
    o['team']=agents.summary(pr,'owner' if admin else 'worker')
    if admin:
        info=bridge.owner(pr) if bridge else None
        o['team']['macState']=desk.macstate
        o['team']['paired']=bool(info)
        o['team']['push']=info['state'] if info else '未绑定手机'
        o['team']['subscribed']=bool(info and info.get('sub'))
    o['points']=[{**p,'history':[enrich(a) for a in p['history']]} for p in pr['points']]
    if admin:
        o['plan']=pr.get('plan')
        o['ledger']=pr.get('ledger',{})
        o['semantic']=(ENGINE/'compare').exists() and (ENGINE/'vision.onnx').exists()
        o['url']=('http://'+LAN+':'+str(PORT)+'/w/'+pr['key']+'/') if LAN else ''
        o['bonjour']='http://'+BONJOUR+'/w/'+pr['key']+'/' if BONJOUR else ''
        o['remote']=bridge.describe(pr) if bridge else {'available':False,'status':'off'}
        o['choices']=[{k:p[k] for k in ('id','name','venue','demo')} for p in sorted(projects.values(),key=lambda p:-p['created'])]
        o['engine']=MODEL.exists()
        o['online']=connections.get(pr['key'],0)+(bridge.online(pr) if bridge else 0)
    else:
        o['points']=[{**p,'history':p['history'][-2:]} for p in o['points']]
        o['cells']=[];o['obs']=[]
    return o
def stored(name):
    if re.fullmatch(r'[a-z]{2,10}\.jpg',name):return WEB/'art'/name
    if re.fullmatch('[0-9a-f]{32}\\.jpg',name):return MEDIA/name
    raise ValueError('图片名无效')
def photo(s,folder=MEDIA):
    if not s.startswith('data:image/jpeg;base64,'):raise ValueError('请上传 JPG、PNG 或手机相机照片')
    raw=base64.b64decode(s.split(',',1)[1],validate=True)
    if not raw.startswith(b'\xff\xd8\xff') or not raw.endswith(b'\xff\xd9') or len(raw)>4200000:raise ValueError('图片格式或大小不符合要求')
    name=secrets.token_hex(16)+'.jpg'
    (folder/name).write_bytes(raw)
    return name
rechecked={}
def enrich(a):
    if a.get('photo') in rechecked:
        return {**a,'ai':rechecked[a['photo']],'rechecked':True}
    return a
def analyze(pic,ref,p):
    fallback={'kind':'review','text':'请对照要求人工核实，未判为不符。','engine':'人工复核','version':2}
    try:
        with VISION:
            path=stored(ref) if ref else None
            cmd=[str(MODEL),str(pic)]+([str(path)] if path else [])
            m=json.loads(subprocess.check_output(cmd,stderr=subprocess.DEVNULL,timeout=12))
            return evaluate(pic,path,p['id'],p.get('kind',''),p['req'],m)
    except Exception:return fallback
def recheck():
    compile_model()
    with LOCK:
        targets=[(pr,p,a) for pr in projects.values() for p in pr['points'] for a in p['history'] if a.get('photo') and not a.get('sample') and a.get('ai',{}).get('version',1)<2]
    for pr,p,a in targets:
        result=analyze(stored(a['photo']),a.get('ref',''),{**p,'req':a.get('req',p['req'])})
        with LOCK:
            rechecked[a['photo']]=result
            pr['rev']+=1
            LOCK.notify_all()
def excel(p):
    from collections import Counter
    counts=Counter(q['status'] for q in p['points']);n=len(p['points'])
    rows=[[p['name'],'生成时间',stamp(now()),p['venue']],['总点位',str(n),'已打卡',str(n-counts['todo']),'已验收',str(counts['pass']),'验收率',f"{counts['pass']*100/n:.1f}%"],['编号','点位','状态','打卡时间','对比提示','复核意见','施工要求','打卡次数']]
    for q in p['points']:
        h=q['history'];a=[enrich(v) for v in h if v['type']=='hold'];l=a[-1] if a else {}
        rows.append([q['id'],q['label'],STATUS[q['status']],stamp(l.get('time')),l.get('ai',{}).get('text',''),h[-1].get('text','') if h else '',q['req'],str(len(a))])
    def cells(i,row):
        return f'<row r="{i}" ht="36" customHeight="1">'+''.join(f'<c r="{chr(65+j)}{i}" t="inlineStr"><is><t>{escape(str(v))}</t></is></c>' for j,v in enumerate(row))+'</row>'
    cols=''.join(f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i,w in enumerate([32,19,26,25,68,48,66,14],1))
    m='http://schemas.openxmlformats.org/spreadsheetml/2006/main';r='http://schemas.openxmlformats.org/officeDocument/2006/relationships';pr='http://schemas.openxmlformats.org/package/2006/relationships'
    f=io.BytesIO()
    with zipfile.ZipFile(f,'w',zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>')
        for fn,kind,target in [('_rels/.rels','officeDocument','xl/workbook.xml'),('xl/_rels/workbook.xml.rels','worksheet','worksheets/sheet1.xml')]:
            z.writestr(fn,f'<Relationships xmlns="{pr}"><Relationship Id="rId1" Type="{r}/{kind}" Target="{target}"/></Relationships>')
        z.writestr('xl/workbook.xml',f'<workbook xmlns="{m}" xmlns:r="{r}"><sheets><sheet name="施工进度" sheetId="1" r:id="rId1"/></sheets></workbook>')
        z.writestr('xl/worksheets/sheet1.xml',f'<worksheet xmlns="{m}"><cols>{cols}</cols><sheetData>'+''.join(cells(i,row) for i,row in enumerate(rows,1))+f'</sheetData><autoFilter ref="A3:H{len(rows)}"/></worksheet>')
    return f.getvalue()

projects={}
desk=agents.AgentDesk(LOCK,projects,save)
connections={}
def clean(t,limit=160):return re.sub(r'[\x00-\x1f]',' ',str(t)).strip()[:limit]
def new_project(data):
    if data.get('template')=='cafe':return seed(False)
    x=data['layout']
    def num(a):return max(0,min(500,float(a)))
    def shape(q):return {k:num(q[k]) for k in ('x','y','w','d')}
    def item(q):
        code=clean(q['id'],10)
        if not re.fullmatch('[A-Za-z0-9_-]{1,10}',code) or not clean(q['label']):raise ValueError('点位编号或名称无效')
        return {**shape(q),'id':code,'label':clean(q['label'],22),'req':clean(q.get('req','')),'spec':clean(q.get('spec','')),'kind':clean(q.get('kind','desk'),20)}
    pts=[item(q) for q in x['points']]
    if not 1<=len(pts)<=100 or len({q['id'] for q in pts})!=len(pts):raise ValueError('请提供 1 至 100 个不重复的点位')
    return fresh(dict(name=clean(x['name'],48) or '新项目',venue=clean(x['venue'],32) or '活动现场',style=clean(x.get('style','terra')),width=max(1,num(x['width'])),length=max(1,num(x['length'])),points=pts,cells=[shape(q) for q in x.get('cells',[])[:1200]],obs=[shape(q) for q in x.get('obs',[])[:100]]))
class ThreadServer(ThreadingHTTPServer):
    request_queue_size=70
    daemon_threads=True
    def handle_error(self,request,address):pass
class Handler(BaseHTTPRequestHandler):
    sys_version='';server_version='Dianyan/1.0'
    def log_message(self,*a):pass
    def send(self,body,status=200,mime='application/json; charset=utf-8',extra={}):
        if not isinstance(body,bytes):body=encode(body)
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','private, no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
        for k,v in extra.items():self.send_header(k,v)
        self.end_headers();self.wfile.write(body)
    def events(self,pid,token):
        self.send_response(200)
        self.send_header('Content-Type','text/event-stream')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Accel-Buffering','no')
        self.end_headers()
        last=0;seen=-1
        if token:
            with LOCK:
                connections[token]=connections.get(token,0)+1
                LOCK.notify_all()
        try:
            while True:
                with LOCK:
                    p=projects[pid]
                    current=lambda:connections.get(p['key'],0)+(bridge.online(p) if bridge else 0) if not token else 0
                    if p['rev']==last and seen==current():LOCK.wait(5)
                    if token and p['key']!=token:break
                    data='data: '+str(p['rev'])+'\n\n' if p['rev']!=last else ': heartbeat\n\n'
                    if not token and seen!=current():
                        data+='event: presence\ndata: '+str(current())+'\n\n'
                    last=p['rev'];seen=current()
                self.wfile.write(data.encode());self.wfile.flush()
        finally:
            if token:
                with LOCK:
                    connections[token]-=1
                    LOCK.notify_all()
    def route(self,post):
        u=urlsplit(self.path);q=parse_qs(u.query);path=u.path;host=self.headers.get('Host','')
        self.connection.settimeout(24)
        admin=self.client_address[0]=='127.0.0.1' and host in (LOCAL,'localhost:'+str(PORT))
        if not admin and (host.lower() not in [h for h in [BONJOUR,(LAN+':'+str(PORT)) if LAN else ''] if h] or not ipaddress.ip_address(self.client_address[0]).is_private):return self.send({'error':'请使用点验中的项目二维码访问'},403)
        if post and (self.headers.get('Origin')!='http://'+host or self.headers.get_content_type()!='application/json'):return self.send({},403)
        if not post and path.startswith('/studio/') and admin and re.fullmatch(r'/studio/[a-z]+\.(js|css|jpg)',path):
            return self.send((WEB/path[1:]).read_bytes(),mime={'js':'text/javascript','css':'text/css','jpg':'image/jpeg'}[path.split('.')[-1]])
        if not post and re.fullmatch(r'/(?:scene/)?[a-z]+\.(?:js|mjs|css)|/art/[a-z]+\.jpg|/mark.svg',path):
            mime={'js':'text/javascript','mjs':'text/javascript','css':'text/css','jpg':'image/jpeg','svg':'image/svg+xml'}[path.split('.')[-1]]
            return self.send((WEB/path[1:]).read_bytes(),mime=mime)
        if path=='/dycheck' and admin:return self.send({'name':'dianyan28','root':str(HOME)})
        token=None
        with LOCK:
            if path.startswith('/w/'):
                admin=False
                _,_,token,tail=path.split('/',3)
                path='/'+tail
                pr=next((v for v in projects.values() if secrets.compare_digest(v['key'],token)),None)
                if not pr:return self.send('此项目入口已失效，请重新扫码。'.encode(),403,'text/plain;charset=utf-8')
            elif admin:
                pid=q.get('id',[''])[0]
                if pid and pid not in projects:return self.send({'error':'找不到此项目，请重新打开管理台'},404)
                pr=projects[pid] if pid else min(projects.values(),key=lambda p:p['created'])
            else:return self.send({'error':'请扫描专属项目二维码'},403)
            if not post:
                if path=='/':return self.send((WEB/'index.html').read_bytes(),mime='text/html; charset=utf-8')
                if path=='/state':return self.send(snapshot(pr,admin))
                if path=='/report.xlsx' and admin:return self.send(excel(pr),mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',extra={'Content-Disposition':'attachment; filename="Dianyan-'+pr['id']+'.xlsx"'})
                if path.startswith('/img/'):
                    f=path[5:]
                    if not any(f==p['ref'] or any(f in (r.get('photo'),r.get('ref')) for r in p['history']) for p in pr['points']):return self.send({},404)
                    return self.send(stored(f).read_bytes(),mime='image/jpeg')
                if path!='/events':return self.send({},404)
        if not post:return self.events(pr['id'],token)
        size=int(self.headers.get('Content-Length','0'))
        if not 0<size<LIMIT:return self.send({'error':'照片过大，请缩小后重试'},413)
        data=json.loads(self.rfile.read(size))
        with LOCK:
            if token and token!=pr['key']:return self.send({},403)
            if path=='/team':
                return self.send(desk.process(pr,'owner' if admin else 'worker',data))
            if path=='/pair' and admin:
                if not bridge:raise ValueError('请开启跨网服务')
                return self.send(bridge.pair(pr,data.get('mode','open')))
            if path=='/remote' and admin:
                if not bridge:raise ValueError('请用启动活动工作台的跨网版启动')
                mode=data.get('mode')
                if mode=='enable':bridge.start(pr)
                elif mode=='disable':bridge.stop()
                else:raise ValueError('无效操作')
                return self.send({'ok':True})
            if path=='/stop' and admin:
                self.send({'ok':True});threading.Thread(target=self.server.shutdown,daemon=True).start();return
            if path=='/create' and admin:
                new=new_project(data)
                if 'plan' in data:
                    plan=data['plan']
                    if not isinstance(plan,dict) or len(encode(plan))>7500000:raise ValueError('工程过大，请缩小底图后重试')
                    new['plan']=plan
                    refs={k:photo(v) for k,v in data.get('refs',{}).items() if k in ('front','side','back','iso','stage') and v}
                    for row in new['points']:
                        key={'stage':'front','sound':'side','sign':'back','guide':'back','tea':'back','console':'back','wall':'back'}.get(row['kind'],'iso')
                        row['ref']=refs.get(key,'')
                save(new);return self.send({'id':new['id']})
            if path=='/ledger' and admin:
                old=pr.get('ledger',{}).get('v',0)
                if data.get('v')!=old:return self.send({'error':'报价已在其他页面更新，请刷新后再编辑。'},409)
                x=data['value']
                if not isinstance(x,dict) or len(encode(x))>500000 or len(x['lines'])>400:raise ValueError('报价数据格式错误')
                pr['ledger']={'v':old+1,'value':x,'updated':now()}
                save(pr);return self.send({'v':old+1})
            if path=='/rotate' and admin:
                if bridge and bridge.session and bridge.session['project'] is pr:bridge.stop()
                pr['key']=secrets.token_urlsafe(21);save(pr);return self.send({'ok':True})
            if path not in ('/checkin','/review','/edit') or (not admin and path!='/checkin'):return self.send({'error':'权限不足'},403)
            p=point(pr,clean(data['point']))
            job=clean(data.get('job',''),80)
            if path=='/checkin' and job in pr['jobs']:return self.send({'ok':True,'repeat':True})
            def conflict():
                return self.send({'error':'此点位已更新。请核对最新状态后再提交。'},409)
            if p['ver']!=data.get('ver'):return conflict()
            if path=='/review':
                action=data['action'];msg=clean(data.get('note',''),300)
                if action not in ('fix','pass') or not p['history'] or p['status']==action:raise ValueError('当前点位不可重复验收')
                if action=='fix' and not msg:raise ValueError('请填写师傅需要整改的内容')
                agents.setup(pr);p['history'].append({'time':now(),'type':action,'text':msg or '已通过现场验收。'})
                p['status']=action;p['ver']+=1
                agents.approval(pr,p,p['history'][-1]);save(pr);return self.send({'ok':True})
            if path=='/edit':
                req=clean(data['req'],300)
                if not req:raise ValueError('请填写验收要求')
                if p['history'] and p['status']!='fix':raise ValueError('已有打卡记录，需先退回整改，再调整要求')
                if data.get('photo'):p['ref']=photo(data['photo'])
                p['req']=req;p['ver']+=1;save(pr);return self.send({'ok':True})
            if p['status']=='pass' or not job:return conflict()
            ref=p['ref']
        # Avoid persisting unused or racing uploads. Only commit a photo after rechecking the point version.
        import tempfile
        staged=tempfile.TemporaryDirectory(dir=str(HOME))
        pic=photo(data['photo'],Path(staged.name))
        ai=analyze(Path(staged.name)/pic,ref,p)
        with LOCK:
            if job in pr['jobs']:return self.send({'ok':True,'repeat':True})
            if p['ver']!=data.get('ver') or (token and token!=pr['key']):return conflict()
            (Path(staged.name)/pic).replace(stored(pic))
            entry=dict(type='hold',time=now(),photo=pic,ref=ref,req=p['req'],ai=ai,sample=bool(data.get('sample') and pr['demo']))
            agents.setup(pr);p['history'].append(entry);pr['jobs'][job]=p['id']
            p['status']='hold';p['ver']+=1
            ev=agents.field.report(pr,p,entry)
            save(pr);desk.alert(pr,p,ev)
            return self.send({'ok':True,'ai':ai})
    def dispatch(self,post):
        try:self.route(post)
        except (BrokenPipeError,ConnectionError,socket.timeout):pass
        except (KeyError,StopIteration,FileNotFoundError):self.send({'error':'找不到对应的点位或材料'},404)
        except (ValueError,TypeError,AttributeError,IndexError) as ex:self.send({'error':str(ex)[:110] if isinstance(ex,ValueError) else '请核对输入格式'},400)
        except Exception:self.send({'error':'主机未完成保存，请检查本机存储后重试'},500)
    def do_GET(self):self.dispatch(False)
    def do_POST(self):self.dispatch(True)

def launch():
    global LAN,bridge
    import webbrowser,http.client,fcntl
    lockfile=(HOME/'running.lock').open('a')
    try:fcntl.flock(lockfile,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError:
        try:
            con=http.client.HTTPConnection(LOCAL,timeout=2);con.request('GET','/dycheck')
            if json.loads(con.getresponse().read()).get('root')==str(HOME):
                if '--remote' in sys.argv:
                    try:
                        con=http.client.HTTPConnection(LOCAL,timeout=4)
                        con.request('POST','/remote','{"mode":"enable"}',{'Content-Type':'application/json','Origin':'http://'+LOCAL})
                        con.getresponse().read()
                    except Exception:pass
                if '--open' in sys.argv:webbrowser.open('http://'+LOCAL+('/?tab=phone' if '--remote' in sys.argv else '/'))
                print('工作台已在运行。停止请在管理台左下角点「停止服务」。');return
        except Exception:pass
        raise SystemExit('此数据目录已在使用中，请查看点验的原窗口。')
    with LOCK:
        for f in HOME.glob('*.json'):
            if re.fullmatch('[0-9a-f]{12}',f.stem):projects[f.stem]=json.loads(f.read_text())
        if not projects:save(seed())
    try:server=ThreadServer(('0.0.0.0' if not os.getenv('DY_LOCAL_ONLY') else '127.0.0.1',PORT),Handler)
    except OSError:raise SystemExit('端口被占用，请退出旧服务后重新打开。')
    try:
        from bridge import MobileBridge
        bridge=MobileBridge(LOCK,PORT,snapshot);bridge.desk=desk;desk.bridge=bridge
    except ImportError:print("当前环境仅启用局域网模式",flush=True)
    desk.start()
    def refresh():
        global LAN
        while True:
            time.sleep(10)
            ip=local_ip()
            with LOCK:
                if ip!=LAN:
                    LAN=ip
                    for p in projects.values():p['rev']+=1
                    LOCK.notify_all()
    threading.Thread(target=refresh,daemon=True).start()
    threading.Thread(target=recheck,daemon=True).start()
    print('活动工作台 · T05 2.2 ｜ 电脑管理台 http://'+LOCAL+'/\n在管理台选跨网码或同网备用码。\n保持此服务运行。可在管理台中停止，也可按 Control + C。',flush=True)
    if '--remote' in sys.argv and bridge:
        bridge.start(min(projects.values(),key=lambda p:p['created']))
    if '--open' in sys.argv:threading.Timer(.45,lambda:webbrowser.open('http://'+LOCAL+('/?tab=phone' if '--remote' in sys.argv else '/'))).start()
    import signal
    signal.signal(signal.SIGTERM,lambda *_:sys.exit(0))
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:
        if bridge:bridge.stop()
        server.server_close()
if __name__=='__main__':launch()
