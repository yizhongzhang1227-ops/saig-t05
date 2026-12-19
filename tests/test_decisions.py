"""Run in an isolated temporary directory on macOS with python -m unittest discover -s tests -v."""
import tempfile,os,unittest,sys,io,zipfile,json,threading,urllib.request,urllib.error,copy,base64
from pathlib import Path
folder=tempfile.TemporaryDirectory()
os.environ['DY_DATA']=folder.name
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server as s, decisions as d
import pypdfium2 as pdfium
from PIL import Image
from xml.etree import ElementTree as ET
class ReportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.http=s.ThreadServer(('127.0.0.1',0),s.Handler)
        s.PORT=cls.http.server_port;s.LOCAL='127.0.0.1:'+str(s.PORT)
        cls.origin='http://'+s.LOCAL
        threading.Thread(target=cls.http.serve_forever,daemon=True).start()
    @classmethod
    def tearDownClass(cls):
        cls.http.shutdown();cls.http.server_close()
    def setUp(self):
        self.pr=s.seed();self.p=s.point(self.pr,'C02')
        with s.LOCK:s.projects.clear();s.save(self.pr)
    def call(self,path,body=None):
        r=urllib.request.Request(self.origin+path,data=json.dumps(body).encode() if body!=None else None,headers={'Content-Type':'application/json','Origin':self.origin})
        try:
            with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(r,timeout=40) as a:return a.status,a.read()
        except urllib.error.HTTPError as e:return e.code,e.read()
    def review(self,**kw):
        return dict(point='C02',ver=self.p['ver'],action='pass',reviewer='林岚（模拟）',role='现场主管',note='核对音视频接线和台面，符合要求。')|kw
    def test_01_order(self):
        items=d.data(self.pr)['rows'];self.assertEqual([r['id'] for r in items[:4]],['C05','C02','A01','C04'])
        self.assertEqual(items[-1]['verdict'],'验收通过')
    def test_02_no_invented_evidence(self):
        a=next(r for r in d.data(self.pr)['rows'] if r['id']=='A01')
        self.assertFalse(a['photo']);self.assertEqual(a['reviewer'],'尚未进入复核')
    def test_03_required(self):
        for key in ['reviewer','role','note']:
            for action in ['pass','fix']:
                self.assertEqual(self.call('/review',self.review(**{key:''},action=action))[0],400)
        self.assertEqual(self.call('/review',self.review(note='已通过现场验收。'))[0],400)
        self.assertEqual(self.p['status'],'hold')
    def test_04_superseded(self):
        r=self.review();self.assertEqual(self.call('/review',r)[0],200)
        self.assertEqual(self.call('/review',r)[0],409)
        disk=json.loads((s.HOME/(self.pr['id']+'.json')).read_text())
        self.assertEqual(s.point(disk,'C02')['history'][-1]['reviewer'],r['reviewer'])
    def test_05_backfill(self):
        old={'type':'pass','time':s.now(),'text':'已通过现场验收。'}
        self.p['history'].append(old.copy());self.p['status']='pass'
        q=next(a for a in d.data(self.pr)['rows'] if a['id']=='C02')
        self.assertTrue(q['missing']);self.assertIn('未留名',q['reviewer'])
        self.assertEqual(self.call('/supplement',self.review())[0],200)
        self.assertTrue(all(self.p['history'][-1][k]==v for k,v in old.items()))
        self.assertEqual(self.p['status'],'pass')
        self.assertEqual(self.call('/supplement',self.review())[0],400)
    def test_06_private(self):
        root='/w/'+self.pr['key']
        self.assertFalse('evidence' in json.loads(self.call(root+'/state')[1]))
        for ext in ['xlsx','pdf','png']:self.assertEqual(self.call(root+'/report.'+ext)[0],404)
        for op in ['/review','/supplement']:self.assertEqual(self.call(root+op,self.review())[0],403)
    def test_07_excel(self):
        status,buf=self.call('/report.xlsx');self.assertEqual(status,200)
        with zipfile.ZipFile(io.BytesIO(buf)) as z:
            nodes=ET.fromstring(z.read('xl/drawings/drawing1.xml'))
            self.assertEqual(len(nodes),14)
            text=z.read('xl/sharedStrings.xml').decode()
            for v in ('设计参考','现场打卡','林岚','现场主管','缺少现场照片','陶橙色','决策单'):self.assertIn(v,text)
    def test_08_pdf_png(self):
        code,buf=self.call('/report.pdf');self.assertEqual(code,200)
        with pdfium.PdfDocument(buf) as doc:
            self.assertEqual(len(doc),4)
            full=''.join(p.get_textpage().get_text_range() for p in doc)
            self.assertTrue(full.index('C05')<full.index('C02')<full.index('A02'))
            self.assertIn('缺少现场照片',full)
        code,buf=self.call('/report.png');self.assertEqual(code,200)
        png=Image.open(io.BytesIO(buf));self.assertTrue(png.height>6000)
    def test_09_history(self):
        self.call('/review',self.review(action='fix',note='台面仍有杂物，请清理后重新拍摄。'))
        self.p['history'].append(self.p['history'][0].copy());self.p['status']='hold'
        self.call('/review',self.review())
        info=d.data(self.pr);self.assertEqual(len(info['rows']),8)
        self.assertEqual(info['past'][0]['status'],'fix')
        code,buf=self.call('/report.xlsx');self.assertEqual(code,200)
        self.assertIn('xl/worksheets/sheet2.xml',zipfile.ZipFile(io.BytesIO(buf)).namelist())
    def test_10_long_reason(self):
        note='检查主舞台左侧、灯具、主屏的边框和布线。'*14+'末尾核对完毕'
        self.assertEqual(self.call('/review',self.review(note=note))[0],200)
        with pdfium.PdfDocument(self.call('/report.pdf')[1]) as doc:
            text=''.join(p.get_textpage().get_text_range() for p in doc)
            self.assertIn('末尾核对完毕',text.replace('\r','').replace('\n',''))
    def test_11_stale(self):
        self.assertEqual(self.call('/report.xlsx?rev=outdated')[0],409)
    def test_12_empty_cannot_approve(self):
        self.assertEqual(self.call('/review',self.review(point='A01',ver=0))[0],400)
if __name__=='__main__':unittest.main()
