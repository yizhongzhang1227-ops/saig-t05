"""Two local rule-driven assistants, shared project mailbox and time-based follow-up."""
import os,time,re,secrets,json,threading,subprocess,queue,base64,sys,hashlib
from pathlib import Path
from urllib.parse import urlsplit
from collections import Counter
def now():return int(time.time()*1000)
def new_id():return secrets.token_hex(12)
def short(t,n=180):return ' '.join(str(t).split())[:n]
def roll(pr):
    t=Counter(x['status'] for x in pr['points'])
    return f"已验收 {t['pass']}/{len(pr['points'])}，待复核 {t['hold']}，需整改 {t['fix']}，未打卡 {t['todo']}。"
def setup(pr):
    if 'team' in pr:return pr['team']
    group=pr['team']={'seq':0,'chats':{},'dedup':{},'delay':10,'mac':not bool(os.environ.get('DY_DATA'))}
    for p in pr['points']:
        if not p['history'] or p['history'][-1].get('sample'):continue
        a=p['history'][-1]
        if p['status']=='hold':
            emit(pr,p,'field','photo','此前已提交现场照片，等待负责人复核。',ts=a['time'])
        elif a.get('text'):emit(pr,p,'owner','review',a['text'],ts=a['time'])
    return group
def thread(pr,p):
    return setup(pr)['chats'].setdefault(p['id'],{'task':new_id(),'items':[],'reads':{'worker':0,'owner':0},'timer':None})
def emit(pr,p,author,kind,text,ts=None):
    c=thread(pr,p);g=pr['team'];g['seq']+=1
    receiver='owner' if author in ('field','worker','manager') else 'worker'
    item={'seq':g['seq'],'messageId':new_id(),'taskId':c['task'],'point':p['id'],'at':ts or now(),'author':author,'kind':kind,'to':receiver,'text':short(text,440),'replyTo':c['items'][-1]['messageId'] if c['items'] else ''}
    c['items'].append(item)
    return item
def schedule(pr,p,kind,minutes=None):
    c=thread(pr,p)
    minutes=setup(pr)['delay'] if minutes is None else minutes
    c['timer']={'at':now()+60000*minutes,'kind':kind,'source':c['items'][-1]['messageId']} if minutes else None
def summary(pr,role):
    g=setup(pr);out={};count=0
    for k,ch in g['chats'].items():
        visible=[m for m in ch['items'] if role=='owner' or m['author']!='manager']
        unread=sum(1 for m in visible if m['to']==role and m['seq']>ch['reads'][role])
        count+=unread
        out[k]={'items':visible[-120:],'unread':unread,'seen':ch['reads'],'timer':ch['timer'] if role=='owner' else None,'last':visible[-1]['seq'] if visible else 0}
    state={'threads':out,'unread':count,'seq':g['seq']}
    if role=='owner':state.update(delay=g['delay'],mac=g['mac'],digest=roll(pr))
    return state

class FieldAgent:
    def report(self,pr,p,entry):
        ai=entry.get('ai',{})
        what='已补拍' if sum(x['type']=='hold' for x in p['history'])>1 else '首次打卡'
        headline={'same':'未见明显冲突','warn':'发现差异','review':'需要核对'}.get(ai.get('kind'),'待复核')
        note=short(entry.get('note',''))
        item=emit(pr,p,'field','issue' if ai.get('kind')=='warn' else 'photo',what+' · '+headline+'。'+short(ai.get('text',''),165)+(' 师傅补充「'+note+'」' if note else ''))
        return manager.receive(pr,p,item)
    def relay(self,pr,p,text,mins,blocked):
        item=emit(pr,p,'worker','blocked' if blocked else 'eta' if mins else 'chat',text)
        return manager.receive(pr,p,item,mins)
class ManagerAgent:
    def receive(self,pr,p,item,mins=0):
        kind=item['kind']
        if kind in ('photo','issue'):
            info='已提醒负责人复核。最终结果以负责人操作为准。'
            schedule(pr,p,'review')
        elif kind=='eta':
            info=f'已记录预计 {mins} 分钟后反馈。到时仍无更新，我会主动跟进。'
            schedule(pr,p,'eta',mins)
        elif kind=='blocked':
            info='已将困难列为优先事项，等待负责人回复。'
            schedule(pr,p,'decision')
        else:
            info='留言已转交负责人，等待本人查看。'
            schedule(pr,p,'decision')
        emit(pr,p,'ack','receipt',info)
        return item
    def assign(self,pr,p,text,kind='chat'):
        m=emit(pr,p,'owner',kind,text)
        if kind=='pass':thread(pr,p)['timer']=None
        else:schedule(pr,p,'response')
        return m
    def tick(self,pr,stamp):
        events=[]
        for p in pr['points']:
            ch=setup(pr)['chats'].get(p['id'])
            if not ch or not ch['timer'] or ch['timer']['at']>stamp:continue
            timer=ch['timer'];ch['timer']=None
            k=timer['kind']
            if k in ('eta','response'):
                txt='已到预计反馈时间' if k=='eta' else '仍未收到师傅回复'
                emit(pr,p,'follow','follow','请更新现场进度。若已完成请拍照，若有困难请说明原因。')
                events.append((p,emit(pr,p,'manager','late',txt+'，已代你向师傅追问一次。')))
            elif k=='review' and p['status']=='hold':
                events.append((p,emit(pr,p,'manager','late','照片仍待你复核。请查看现场图，再决定通过或退回。')))
            elif k=='decision':
                events.append((p,emit(pr,p,'manager','late','师傅正在等待回复，请确认下一步安排。')))
        return events
field=FieldAgent(); manager=ManagerAgent()
def handle(pr,role,data):
    g=setup(pr);pid=data.get('point');action=data.get('act')
    if role not in ('worker','owner'):raise ValueError('角色无效')
    if action=='prefs' and role=='owner':
        val=data.get('delay',g['delay'])
        if val not in (0,1,5,10,15,30,60):raise ValueError('时间无效')
        if val!=g['delay']:
            g['delay']=val
            for ch in g['chats'].values():
                if ch['timer'] and ch['timer']['kind']!='eta':
                    if val:ch['timer']['at']=now()+val*60000
                    else:ch['timer']=None
        if 'mac' in data:g['mac']=data['mac'] is True
        return None,None
    p=next((t for t in pr['points'] if t['id']==pid),None)
    if not p:raise ValueError('请先选择点位')
    ch=thread(pr,p)
    if action=='read':
        upto=min(int(data.get('upto',0)),g['seq'])
        ch['reads'][role]=max(ch['reads'][role],upto)
        return p,None
    if action!='send':raise ValueError('消息操作无效')
    job=data.get('job','')
    if not re.fullmatch('[0-9a-f]{24,48}',job):raise ValueError('消息编号无效')
    if role+job in g['dedup']:return p,None
    text=short(data.get('text',''),300)
    if not text:raise ValueError('请填写消息')
    mins=int(data.get('mins',0))
    if not 0<=mins<=600:raise ValueError('请核对预计时间')
    if role=='worker' and mins:text+=f'（预计 {mins} 分钟后反馈）'
    ch['reads'][role]=max(ch['reads'][role],min(g['seq'],int(data.get('upto',0))))
    if role=='owner':event=manager.assign(pr,p,text)
    else:event=field.relay(pr,p,text,mins,data.get('blocked') is True)
    g['dedup'][role+job]=event['messageId']
    return p,event

def approval(pr,p,a):
    ch=thread(pr,p)
    ch['reads']['owner']=setup(pr)['seq']
    return manager.assign(pr,p,('已验收通过。' if a['type']=='pass' else '退回整改。')+a['text'],a['type'])

def notify_text(pr,p,event):
    label={'photo':'师傅已提交照片','issue':'发现差异，请复核','blocked':'师傅遇到困难','late':'有待跟进事项','chat':'师傅发来新消息','eta':'师傅更新了预计时间','test':'这是测试通知'}.get(event['kind'],'现场有更新')
    return {'title':'点验 · '+p['id']+' '+label,'body':roll(pr),'point':p['id'],'seq':event.get('seq',0)}

class AgentDesk:
    def __init__(self,lock,projects,save):
        self.lock=lock;self.projects=projects;self.save=save;self.bridge=None
        self.queue=queue.Queue();self.macstate='尚未测试'
    def start(self):
        threading.Thread(target=self.clock,daemon=True).start()
        threading.Thread(target=self.deliver,daemon=True).start()
    def clock(self):
        while True:
            time.sleep(4)
            with self.lock:
                for pr in list(self.projects.values()):
                    events=manager.tick(pr,now())
                    if events:
                        self.save(pr)
                        for p,ev in events:self.alert(pr,p,ev)
    def alert(self,pr,p,ev,channel='both'):
        if not ev or ev['to']!='owner':return
        data=notify_text(pr,p,ev)
        if channel!='phone' and setup(pr)['mac']:self.queue.put(('mac',pr,data,None))
        if channel!='mac' and self.bridge:
            owner=self.bridge.owner(pr)
            if owner and owner.get('sub'):self.queue.put(('phone',pr,data,owner))
    def deliver(self):
        while True:
            transport,pr,data,owner=self.queue.get()
            try:
                if transport=='mac':
                    if not setup(pr)['mac']:continue
                    # Keep untrusted chat content out of the command, title and lock screen.
                    result=subprocess.run(['/usr/bin/osascript','-e','on run a','-e','display notification (item 2 of a) with title (item 1 of a)','-e','end run',data['title'],data['body']],timeout=9,capture_output=True)
                    self.macstate='已请求系统显示' if result.returncode==0 else '未能请求系统显示'
                elif self.bridge and self.bridge.owner(pr) is owner and owner.get('sub'):
                    from push_service import send_push
                    send_push(owner,data)
            except Exception:
                if owner:owner['state']='推送暂未送出，请检查网络或重新授权'
                else:self.macstate='未能请求系统显示'
            finally:
                with self.lock:pr['rev']+=1;self.lock.notify_all()
    def process(self,pr,role,d):
        with self.lock:
            if d.get('act')=='test' and role=='owner':
                self.alert(pr,pr['points'][0],{'kind':'test','to':'owner'},d.get('channel','mac'))
                return {'ok':True}
            p,item=handle(pr,role,d)
            self.save(pr)
            if p and item:self.alert(pr,p,item)
            return {'ok':True}
    def owner_state(self,pr):
        return {'name':pr['name'],'rev':pr['rev'],'team':summary(pr,'owner'),
          'points':[dict(id=p['id'],label=p['label'],status=p['status']) for p in pr['points']]}
