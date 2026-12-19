"""Opt-in, session-scoped Web Push. No recipient or credentials in the package."""
import base64, json, re, os, sys, secrets
from pathlib import Path
from urllib.parse import urlsplit
def load():
    from pywebpush import webpush
    from py_vapid import Vapid
    return webpush,Vapid
def setup(owner):
    from cryptography.hazmat.primitives.asymmetric.ec import generate_private_key,SECP256R1
    from cryptography.hazmat.primitives.serialization import Encoding,PublicFormat
    private=generate_private_key(SECP256R1())
    owner.update(private=private,pub=base64.urlsafe_b64encode(private.public_key().public_bytes(Encoding.X962,PublicFormat.UncompressedPoint)).decode().rstrip('='),sub=None,state='未订阅')
def subscription(data):
    if not isinstance(data,dict):raise ValueError('无效订阅')
    url=data.get('endpoint','');u=urlsplit(url)
    allowed=('web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com','updates-autopush.stage.mozaws.net','android.googleapis.com')
    if not (u.scheme=='https' and (u.netloc in allowed or re.fullmatch(r'[a-z0-9-]+\.notify\.windows\.com',u.netloc)) and u.path.startswith('/') and len(url)<2800 and not u.fragment):raise ValueError('浏览器推送服务暂不支持')
    keys=data.get('keys',{})
    if not all(re.fullmatch('[a-zA-Z0-9_-]{18,128}={0,2}',keys.get(k,'')) for k in ('auth','p256dh')):raise ValueError('浏览器订阅缺少密钥')
    return dict(endpoint=url,keys={k:keys[k] for k in ('auth','p256dh')})
def send_push(owner,item,transport=None):
    import requests
    from pywebpush import WebPushException
    webpush,Vapid=load()
    class NoRedirect(requests.Session):
        def post(self,*a,**kw):
            kw['allow_redirects']=False
            return super().post(*a,**kw)
    rec=owner.get('sub')
    if not rec:return
    try:
        with (transport or NoRedirect()) as session:
            resp=webpush(subscription_info=rec,data=json.dumps(item,ensure_ascii=False),vapid_private_key=Vapid(private_key=owner['private']),vapid_claims={'sub':owner['origin']},ttl=900,timeout=9,headers={'Urgency':'normal'},requests_session=session)
        status=resp.status_code
    except WebPushException as err:
        status=getattr(err.response,'status_code',0)
    if owner.get('sub') is not rec:return
    if status in (404,410):
        owner['sub']=None;owner['state']='订阅过期，请重新开启'
    elif 200<=status<300:owner['state']='推送服务已接收，未确认手机展示'
    else:owner['state']='推送暂未送达，请查站内消息'
