"""Read-only SAIG writing suggestions. The only browser input is a topic from a fixed list."""
import json
import os
import re
import subprocess
import threading
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

MODEL = "deepseek-v4.1-flash-1214"
TOPICS = {
    'plan': ['布置方案交接', '已有初步点位与物料表，如何在进场前核对场地、用料与动线？'],
    'tight': ['布置方案超出预算', '场地布置可能超出预算，如何保留核心点位并按优先级复核附加项？'],
    'quote': ['报价复核', '物料报价未显示规则差异，在交付前如何人工核对点位、计量单位和报价版本？'],
    'delta': ['报价存在差异', '现场报价与点位基准存在差异，如何优先查重漏和复核计量、数量或单价？不要推测具体差额。'],
    'fix': ['现场有整改项', '布置现场有点位需整改，如何让负责人与施工人员明确整改内容并补拍复核？'],
    'check': ['验收交接', '施工点位待核对或归档，如何对应参考图、实际照片、签认人与验收依据？'],
}
SYSTEM = ("你是活动执行团队的交接编辑。根据给出的通用场景，直接写两句连贯的中文祈使句，"
          "每句给出可执行的一个复核步骤，合计45至90个汉字。说明具体对照对象。"
          "只写正文。不要附带格式、标题、问候、网址、金额、人名或预设具体数据。"
          "不要编造已检查的结果，不要代替人工批准、施工决策或出片确认。")
APP = Path('/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness')
BRIDGE = Path(os.environ.get('SAIG_LOCAL_BRIDGE', Path.home() / 'Library/Application Support/SAIG-Fanda/赛事通道.mjs'))
LIMIT = threading.BoundedSemaphore(2)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError("redirect")


def advise(topic):
    _, prompt = TOPICS[topic]
    if os.environ.get('SAIG_OFFLINE') == '1':
        raise RuntimeError('offline')
    payload = dict(model=MODEL, temperature=0.2, max_tokens=2048, stream=False,
                   thinking={'type':'disabled'},
                   messages=[{'role':'system', 'content':SYSTEM}, {'role':'user','content':prompt}])
    data = json.dumps(payload, ensure_ascii=False).encode()
    endpoint = os.environ.get('SAIG_CHAT_URL', '').strip()
    if endpoint:
        url = urlsplit(endpoint)
        if url.scheme != 'https' or not url.hostname or url.username or url.password or url.query or url.fragment:
            raise ValueError('invalid endpoint')
        request = urllib.request.Request(endpoint, data,
            headers={'Content-Type':'application/json', 'Authorization':'Bearer ' + os.environ['SAIG_API_KEY']})
        with urllib.request.build_opener(NoRedirect).open(request, timeout=17) as reply:
            result = json.loads(reply.read(65000))
        text = result['choices'][0]['message']['content']
    else:
        if not APP.is_file() or not BRIDGE.is_file():
            raise RuntimeError('no channel')
        response = subprocess.run([str(APP), str(BRIDGE)], input=data, capture_output=True, check=True,
                                  timeout=17, env={**os.environ, 'ELECTRON_RUN_AS_NODE':'1'})
        result = json.loads(response.stdout)
        if result.get('status'):
            raise RuntimeError('channel unavailable')
        text = result['answer']
    if result.get('model') != MODEL:
        raise ValueError('unexpected model')
    text = ' '.join(text.split())
    if not 25 <= len(text) <= 180 or re.search(r'[<>]|https?://|[0-9]{5,}|\bsk-', text):
        raise ValueError('invalid response')
    return {'model': MODEL, 'text':text}


def reply(data):
    """Only accept an enumerated situation. Never forward the HTTP body."""
    if not isinstance(data, dict) or set(data) != {'topic'} or type(data['topic']) is not str or data['topic'] not in TOPICS:
        return {'error': '不支持的场景'}, 400
    if not LIMIT.acquire(blocking=False):
        return {'error': '正忙'}, 429
    try:
        try:
            return advise(data['topic']), 200
        except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, IndexError, AttributeError, RuntimeError):
            return {'error': '实时建议暂不可用'}, 503
    finally:
        LIMIT.release()
