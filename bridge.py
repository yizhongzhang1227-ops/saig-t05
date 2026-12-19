"""Temporary phone-only Cloudflare gateway. Admin stack is never a tunnel origin."""
import os,time,subprocess,threading,base64,secrets,urllib.request,ssl,re,json,io,signal,hashlib,http.client
from pathlib import Path
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from urllib.parse import urlsplit
from collections import deque
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

HERE=Path(__file__).resolve().parent/'connect'
def jsonbytes(x):return json.dumps(x,separators=(',',':'),ensure_ascii=False).encode()
def encode(x):return base64.urlsafe_b64encode(x).decode().rstrip('=')
def keyfor(secret,use):
    return AESGCM(HKDF(algorithm=SHA256(),length=32,salt=b'dy-phone-v1',info=use).derive(secret))
class GateServer(ThreadingHTTPServer):
    daemon_threads=True
    request_queue_size=32
    def handle_error(self,request,client_address):pass
class MobileBridge:
    def __init__(self,lock,port,snapshot):
        self.lock=lock;self.port=port;self.snapshot=snapshot
        self.session=None;self.reason=''
    def active(self,session):
        return session and self.session is session and session['token']==session['project']['key'] and not session['end'].is_set()
    def describe(self,p):
        s=self.session
        if not self.active(s) or s['project'] is not p:return {'status':'off','available':(HERE/'cloudflared').is_file()}
        return {'status':s['status'],'available':True,'url':s['url']+'/#'+encode(s['secret']) if s['status']=='ready' else '','note':self.reason}
    def owner(self,pr):
        s=self.session
        return s.get('owner') if self.active(s) and s['project'] is pr else None
    def pair(self,pr,mode):
        with self.lock:
            s=self.session
            if not self.active(s) or s['project'] is not pr or s['status']!='ready':raise ValueError('请先为当前项目开通跨网打卡')
            if mode=='revoke':
                s.pop('owner',None);pr['rev']+=1;self.lock.notify_all()
                return {'ok':True}
            if not s.get('owner'):
                from push_service import setup
                key=secrets.token_bytes(32)
                o={'secret':key,'origin':s['url'],'req':keyfor(key,b'owner-request'),'res':keyfor(key,b'owner-response')}
                setup(o);s['owner']=o;pr['rev']+=1;self.lock.notify_all()
            return {'url':s['url']+'/boss/#'+encode(s['owner']['secret'])}
    def owner_call(self,s,o,obj):
        from push_service import subscription
        with self.lock:
            pr=s['project']
            if o is None or self.owner(pr) is not o:raise ValueError()
            op=obj.get('op')
            if op=='state':
                rev=obj.get('rev')
                if rev==pr['rev'] and obj.get('wait'):self.lock.wait_for(lambda:self.owner(pr) is not o or pr['rev']!=rev,timeout=7)
                if self.owner(pr) is not o:raise ValueError()
                if rev==pr['rev']:return {'same':True}
                return dict(self.desk.owner_state(pr),pub=o['pub'],push=o['state'],subscribed=bool(o.get('sub')))
            if op=='team' and obj.get('act') in ('read','send'):
                return self.desk.process(pr,'owner',obj)
            if op=='subscribe':
                try:o['sub']=subscription(obj['sub'])
                except ValueError as e:return {'error':str(e)}
                o['state']='已订阅，等待新消息'
            elif op=='unsubscribe':o['sub']=None;o['state']='已关闭推送'
            elif op=='test' and o.get('sub'):return self.desk.process(pr,'owner',{'act':'test','channel':'phone'})
            else:raise ValueError()
            pr['rev']+=1;self.lock.notify_all()
            return {'ok':True}
    def online(self,p):
        s=self.session
        return sum(t>time.monotonic()-22 for t in s['seen'].values()) if self.active(s) and s['project'] is p else 0
    def change(self,s,status,note=''):
        with self.lock:
            if self.active(s):
                s['status']=status;self.reason=note
                s['project']['rev']+=1;self.lock.notify_all()
    def stop(self):
        with self.lock:
            s=self.session;self.session=None
            if s:
                s['end'].set()
                s['project']['rev']+=1;self.lock.notify_all()
                if s.get('child') and s['child'].poll()==None:
                    try:s['child'].terminate()
                    except OSError:pass
    def start(self,p):
        with self.lock:
            if self.active(self.session) and self.session['project'] is p and self.session['status'] in ('ready','opening'):return
            self.stop()
            if not (HERE/'cloudflared').is_file():raise ValueError('缺少跨网组件')
            secret=secrets.token_bytes(32)
            s={'project':p,'token':p['key'],'secret':secret,'req':keyfor(secret,b'request'),'res':keyfor(secret,b'response'),'status':'opening','url':'','end':threading.Event(),'seen':{},'calls':deque(maxlen=1000)}
            self.session=s;self.reason=''
            p['rev']+=1;self.lock.notify_all()
            threading.Thread(target=self.run,args=(s,),daemon=True).start()
    def verify(self,s,c,url,serial):
        # Check only public shell files. Never transmit the fragment, project token or content.
        for delay in (1,2,3,4):
            if s['end'].wait(delay) or not self.active(s) or s['child'] is not c or c.poll() is not None or s.get('serial')!=serial:return
            try:
                for path,name in (('/', 'index.html'),('/mobile.js','mobile.js')):
                    data=subprocess.check_output(['/usr/bin/curl','-fSs','--connect-timeout','5','--max-time','10','--proto','=https',url+path],timeout=13,stderr=subprocess.DEVNULL)
                    if data!=(HERE/name).read_bytes():raise ValueError('unexpected response')
                if self.active(s) and s['child'] is c and c.poll() is None and s.get('serial')==serial:
                    if s.get('url') and s['url']!=url:s.pop('owner',None)
                    s['url']=url;self.change(s,'ready','已从公网验证手机页面')
                return
            except Exception:pass
        if self.active(s) and s['child'] is c and c.poll() is None and s.get('serial')==serial:
            self.change(s,'opening','入口未通过公网验证，正在重建')
            c.terminate()
    def run(self,s):
        origin=GateServer(('127.0.0.1',0),Phone)
        origin.bridge=self;origin.session=s
        threading.Thread(target=origin.serve_forever,daemon=True).start()
        try:
            for attempt in range(5):
                if not self.active(s):return
                self.change(s,'opening','正在建立加密入口')
                child=subprocess.Popen([str(HERE/'cloudflared'),'tunnel','--no-autoupdate','--grace-period','3s','--protocol','http2','--url','http://127.0.0.1:'+str(origin.server_port)],stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
                s['child']=child;url='';connected=False
                def watchdog(c):
                    if not s['end'].wait(110) and c is s.get('child') and s.get('status')=='opening' and c.poll() is None:
                        c.terminate()
                threading.Thread(target=watchdog,args=(child,),daemon=True).start()
                for line in child.stdout:
                    if not self.active(s):break
                    m=re.search(r'https://[a-z0-9-]+\.trycloudflare\.com',line)
                    if m:url=m.group(0)
                    if 'Registered tunnel connection' in line and url:
                        connected=True
                        s['serial']=s.get('serial',0)+1
                        self.change(s,'opening','正在验证手机页面')
                        threading.Thread(target=self.verify,args=(s,child,url,s['serial']),daemon=True).start()
                    if connected and ('Retrying connection' in line or 'Unregistered tunnel' in line):
                        s['serial']=s.get('serial',0)+1
                        self.change(s,'reconnecting','网络变化，通道正在重连')
                if child.poll() is None:child.terminate()
                try:child.wait(6)
                except subprocess.TimeoutExpired:child.kill();child.wait()
                if s['end'].wait(2+2*attempt):return
            self.change(s,'failed','临时通道未连通，请重试或用局域网码')
        except Exception as exc:
            self.change(s,'failed','跨网组件不可用，请改用局域网')
        finally:
            child=s.get('child')
            if child and child.poll() is None:child.terminate()
            origin.shutdown();origin.server_close()
    def invoke(self,s,obj):
        if not self.active(s):raise ValueError()
        project=s['project'];mode=obj.get('op')
        client=obj.get('client','')
        if not re.fullmatch('[a-f0-9]{24}',client):raise ValueError()
        with self.lock:
            ticks=time.monotonic()
            s['seen']={k:t for k,t in s['seen'].items() if t>ticks-22}
            if client not in s['seen'] and len(s['seen'])<45:self.lock.notify_all()
            if len(s['seen'])<45 or client in s['seen']:s['seen'][client]=ticks
        if mode=='team':
            with self.lock:
                if not self.active(s) or obj.get('act') not in ('read','send'):raise ValueError()
                return self.desk.process(project,'worker',obj)
        if mode=='state':
            with self.lock:
                rev=obj.get('rev',-1)
                if rev==project['rev'] and obj.get('wait') and self.active(s):
                    self.lock.wait_for(lambda:not self.active(s) or project['rev']!=rev,timeout=7)
                if not self.active(s):raise ValueError()
                if rev==project['rev']:return {'same':True}
                state=self.snapshot(project,False)
                points=[]
                for q in state['points']:
                    h=q['history'];event=h[-1] if h else {}
                    shot=next((i for i in h[::-1] if i.get('type')=='hold'),{})
                    points.append(dict(id=q['id'],name=q['label'],req=q['req'],ver=q['ver'],status=q['status'],ref=bool(q['ref']),photo=bool(shot),message=event.get('text') or shot.get('ai',{}).get('text',''),when=event.get('time',0)))
                return {'name':state['name'],'points':points,'team':state['team'],'rev':state['rev'],'project':state['id']}
        if mode not in ('image','upload'):raise ValueError()
        with self.lock:
            q=next((i for i in project['points'] if i['id']==obj.get('point')),None)
            if not q:raise ValueError()
            if mode=='image':
                f=next((e['photo'] for e in q['history'][::-1] if e.get('photo')),None) if obj.get('shot') else q.get('ref')
                if not f or not re.fullmatch('[a-z0-9]+[.]jpg',f):raise ValueError()
                action='img/'+f
            else:
                if not re.fullmatch('[a-f0-9]{40}',str(obj.get('job',''))):raise ValueError()
                if type(obj.get('ver'))!=int or not isinstance(obj.get('photo'),str):raise ValueError()
                action='checkin'
        # Map only to the selected project's worker endpoint. Paths and headers are not client-controlled.
        h=http.client.HTTPConnection('127.0.0.1',self.port,timeout=34)
        destination='/w/'+s['token']+'/'+action
        try:
            if mode=='image':h.request('GET',destination)
            else:
                data={k:obj[k] for k in ('point','ver','job','photo')}
                h.request('POST',destination,jsonbytes(data),{'Content-Type':'application/json','Origin':'http://127.0.0.1:'+str(self.port)})
            r=h.getresponse();body=r.read()
            if r.status!=200:
                if r.status in (400,409,413):return {'error':json.loads(body).get('error','请核对照片'),'code':r.status}
                return {'error':'提交暂未完成，正在重试','code':503}
            if mode=='image':
                if not body.startswith(b'\xff\xd8'):raise ValueError()
                return {'src':'data:image/jpeg;base64,'+base64.b64encode(body).decode()}
            return {'ok':True}
        finally:h.close()

class Phone(BaseHTTPRequestHandler):
    server_version='Mobile';sys_version=''
    def log_message(self,*a):pass
    def setup(self):super().setup();self.connection.settimeout(35)
    def send(self,b=b'',status=200,mime='application/octet-stream'):
        self.send_response(status)
        for k,v in [('Cache-Control','private, no-store'),('Referrer-Policy','no-referrer'),('X-Robots-Tag','noindex, nofollow, noarchive'),('Cross-Origin-Resource-Policy','same-origin'),('X-Content-Type-Options','nosniff'),('Content-Security-Policy',"default-src 'none'; img-src 'self' data: blob:; worker-src 'self'; manifest-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"),('Content-Type',mime),('Content-Length',str(len(b)))]:self.send_header(k,v)
        self.end_headers();self.wfile.write(b)
    def do_GET(self):
        if not self.server.bridge.active(self.server.session):return self.send(status=403)
        if self.path in ('/appearance.css','/appearance.js'):
            mime='text/css' if self.path.endswith('.css') else 'text/javascript'
            return self.send((HERE.parent/'web'/self.path[1:]).read_bytes(),mime=mime+';charset=utf-8')
        if self.path in ('/boss/','/boss/boss.js','/boss/app.webmanifest','/boss/sw.js','/boss/icon.png'):
            f={'/boss/':'index.html'}.get(self.path,self.path.split('/')[-1])
            return self.send((HERE/'boss'/f).read_bytes(),mime={'html':'text/html;charset=utf-8','js':'text/javascript;charset=utf-8','webmanifest':'application/manifest+json','png':'image/png'}[f.split('.')[-1]])
        if self.path=='/':return self.send((HERE/'index.html').read_bytes(),mime='text/html; charset=utf-8')
        if self.path=='/mobile.js':return self.send((HERE/'mobile.js').read_bytes(),mime='text/javascript; charset=utf-8')
        return self.send(status=404)
    def do_POST(self):
        bridge=self.server.bridge;s=self.server.session
        owner=self.path=='/boss/sync'
        keys=s.get('owner') if owner else s
        if self.path not in ('/sync','/boss/sync') or not keys or not bridge.active(s) or self.headers.get_content_type()!='application/octet-stream':return self.send(status=403)
        try:
            n=int(self.headers.get('Content-Length','0'))
            if n<30 or n>5950000:raise ValueError()
            body=self.rfile.read(n);iv=body[:12]
            data=json.loads(keys['req'].decrypt(iv,body[12:],b'check-in-v1'))
            with bridge.lock:
                if iv in s['calls']:raise ValueError()
                s['calls'].append(iv)
            result=bridge.owner_call(s,keys,data) if owner else bridge.invoke(s,data)
            if owner and keys is not s.get('owner'):raise ValueError()
            if not bridge.active(s):raise ValueError()
            nonce=secrets.token_bytes(12)
            resp=nonce+keys['res'].encrypt(nonce,jsonbytes(result),iv)
        except Exception:return self.send(status=403)
        return self.send(resp)
