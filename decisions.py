"""A single, versioned set of evidence and decisions for preview and every export."""
import io,os,time,threading,zipfile,math,re
from datetime import datetime
from pathlib import Path
from collections import Counter
from functools import lru_cache
LOCK=threading.RLock()
STATUS={'todo':'缺现场照片','hold':'待决策','fix':'退回整改','pass':'验收通过'}
INK='#172b42';GRAY='#50647a';FIRE='#ce501c';TEAL='#08705a'
COL={'todo':'#596979','hold':'#a75a02','pass':TEAL,'fix':'#bc352d','archive':'#53617c'}
def stamp(t):return datetime.fromtimestamp(t/1000).strftime('%Y-%m-%d %H:%M:%S') if t else '—'
def realreason(t):
    return t and t.strip() not in ('已通过现场验收。','已确认布置。','通过','同意','无','已验收','不通过','退回','合格','OK','ok','已通过','待定')
def new_record(d):
    def val(k,label,n):
        s=' '.join(str(d.get(k) or '').split())
        if not s or len(s)>n:raise ValueError('请填写'+label+'，最多 '+str(n)+' 字')
        return s
    name=val('reviewer','复核人姓名或工号',32);role=val('role','复核岗位',24);reason=val('note','具体判断依据',300)
    if len(reason)<4 or not realreason(reason):raise ValueError('请写明实际符合或不符合的内容，至少 4 字')
    return {'reviewer':name,'role':role,'text':reason}
def data(pr,enrich=lambda a:a):
    current=[];past=[]
    for p in pr['points']:
        shot={};roundnum=0;last=None;events=[];index=0
        for a in p['history']:
            if a['type']=='hold':
                if shot and not last:events.append((shot,{},roundnum,index))
                shot=enrich(a);roundnum+=1;last=None
            elif a['type'] in ('pass','fix'):
                last=a;index+=1;events.append((shot,a,roundnum,index))
        if not last:events.append((shot,{},roundnum,index))
        for i,(photo,act,rnd,decision) in enumerate(events):
            k=act.get('type','hold' if photo else 'todo')
            isPast=i<len(events)-1
            sup=act.get('supplement',{})
            ai=photo.get('ai',{});why=sup.get('text') or act.get('text','')
            name=sup.get('reviewer') or act.get('reviewer','')
            role=sup.get('role') or act.get('role','')
            missing=bool(act and (not name or not role or not realreason(why)))
            verdict=STATUS[k]
            reviewer=(name or '旧记录未留名')+(' · '+role if role else '') if act else '待指派' if photo else '尚未进入复核'
            if not act:
                if isPast:verdict='补拍前记录';why='本次提交未单独作出决定，后续已有新照片。';reviewer='本轮无签认'
                elif photo:why='已提交照片，尚未由负责人签认。'+('系统提示差异，需要人工判定。' if ai.get('kind')=='warn' else '请对照要求作出决定。')
                else:why='未提交现场照片，缺少验收依据。'
            elif not realreason(why):why='原记录没有具体依据，需由复核人补录。'
            code=f"{p['id']}-R{rnd:02d}"+(f'-D{decision:02d}' if act else '')
            todo={'fix':'按退回意见整改，补拍后再次复核。','hold':'选择通过或退回，登记复核人及理由。','todo':'联系师傅补拍，收到照片后再验收。','pass':'保留证据，归入已验收档案。'}[k]
            if missing:todo='补录身份及依据。'+('请一并跟进整改。' if k=='fix' else '')
            if isPast:todo='已由后续记录接续，不重复计入进度。'
            if sup:reviewer+='（补录）'
            q=dict(id=p['id'],label=p['label'],status=k,verdict=verdict,number=code,round=rnd,archive=isPast,missing=missing,
                reason=why,reviewer=reviewer,person=name,role=role,next=todo,ai=ai.get('text','未进行图像评估'),aiKind=ai.get('kind',''),
                time=stamp(act.get('time')),extra=stamp(sup.get('time')) if sup else '',submitted=stamp(photo.get('time')),
                ref=photo.get('ref',p.get('ref','')),photo=photo.get('photo',''),req=photo.get('req',p.get('req','')),
                sample=bool(photo.get('sample')),priority=0 if k=='fix' or (k=='hold' and ai.get('kind')=='warn') else {'hold':1,'todo':2,'pass':3 if missing else 4}[k])
            (past if isPast else current).append(q)
    current.sort(key=lambda r:(r['priority'],r['id']))
    c=Counter(q['status'] for q in current);n=len(current);miss=sum(q['missing'] for q in current)
    summary=f"待决策 {c['hold']}    需整改 {c['fix']}    缺照片 {c['todo']}    资料待补 {miss}    已验收 {c['pass']}/{n}    通过率 {c['pass']/n:.1%}"
    return dict(title=pr['name'],venue=pr['venue'],summary=summary,rows=current,past=past,demo=pr['demo'],created=stamp(int(time.time()*1000)),code=pr['id'][:6].upper()+'-'+str(pr['rev']),pending=sum(q['status']!='pass' for q in current))
def proof(r):
    return '复核 '+r['time']+('　补录 '+r['extra'] if r['extra'] else '') if r['time']!='—' else '打卡 '+r['submitted'] if r['submitted']!='—' else '等待现场照片'
def group(r):
    if r['archive']:return '历史留档'
    return ['问题优先','等待决定','缺打卡照片','资料待补','已验收'][r['priority']]
def identity(r):return r['reviewer']+(' · 待补录' if r['missing'] else '')
def thumb(store):
    from PIL import Image,ImageOps
    @lru_cache(maxsize=64)
    def get(key):
        if not key:return None
        try:
            with Image.open(store(key)) as im:
                im=ImageOps.exif_transpose(im).convert('RGB');im.thumbnail((820,480))
                b=io.BytesIO();im.save(b,'JPEG',quality=90)
                return (b.getvalue(),im.width,im.height)
        except (OSError,ValueError):return None
    return get
def pdf(d,store):
    from reportlab.pdfgen.canvas import Canvas
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.lib.utils import ImageReader
    from reportlab.lib.colors import HexColor
    for name,face in [('DY','Light'),('DYB','Medium')]:
        if name not in pdfmetrics.getRegisteredFontNames():pdfmetrics.registerFont(TTFont(name,'/System/Library/Fonts/STHeiti '+face+'.ttc',subfontIndex=1))
    img=thumb(store);buff=io.BytesIO();W=595.27;H=841.89
    doc=Canvas(buff,pagesize=(W,H),pageCompression=1)
    doc.setTitle(d['title']+' · 施工进度与验收决策单')
    def box(x,y,w,h,c,rad=0):
        doc.setFillColor(HexColor(c));doc.roundRect(x,H-y-h,w,h,rad,stroke=0,fill=1)
    def text(x,y,t,size=10,colour=INK,b=False,limit=None):
        f='DYB' if b else 'DY';s=str(t)
        if limit:size=min(size,size*limit/max(1,pdfmetrics.stringWidth(s,f,size)))
        doc.setFont(f,size);doc.setFillColor(HexColor(colour));doc.drawString(x,H-y,s)
    def wrap(t,w,sz):
        lines=[''];tw=0
        for ch in str(t):
            cw=pdfmetrics.stringWidth(ch,'DY',sz)
            if cw+tw>w:lines.append('');tw=0
            lines[-1]+=ch;tw+=cw
        return lines
    def lines(r):
        return [(k,wrap(v,444,9.5)) for k,v in [('复核人',identity(r)),('决策依据',r['reason']),('施工要求',r['req']),('视觉提示',r['ai']),('下一步',r['next'])]]
    pages=[]
    for block in [d['rows'],d['past']]:
        rows=[];used=0
        for r in block:
            f=lines(r);h=216+sum(len(ls)*13+3 for _,ls in f)+(26 if r['status']=='hold' and not r['archive'] else 0)
            if rows and used+h>694:pages.append(rows);rows=[];used=0
            rows.append((r,f,h));used+=h
        if rows:pages.append(rows)
    for page,rows in enumerate(pages,1):
        archive=rows[0][0]['archive']
        box(0,0,W,5,FIRE)
        text(28,30,'点验   /   施工进度报告     ·     '+('历史决策记录' if archive else '验收决策单'),11,TEAL,True)
        text(395,30,'单号  '+d['code']+'   /   '+str(page)+'  ·  '+str(len(pages)),9,GRAY,False,170)
        text(28,61,d['title'],19,INK,True,535)
        text(28,81,d['venue']+'   ·   '+d['created']+('   ·   演示项目' if d['demo'] else ''),9,GRAY,False,525)
        box(28,92,539,30,'#e9f2f1',6);text(39,111,d['summary'],10,TEAL,True,514)
        top=133
        for r,fields,h in rows:
            col=COL[r['status']] if not archive else GRAY
            box(28,top,539,h-10,'#f5f7fa',9)
            box(28,top+10,4,20,col,2)
            text(40,top+23,r['id']+' · '+r['label']+'   /   '+r['verdict'],13,col,True,294)
            text(345,top+23,group(r)+'     '+r['number'],9,GRAY,True,206)
            for x,key,label in [(40,r['ref'],'设计参考'),(301,r['photo'],'现场打卡'+(' · 模拟图' if r['sample'] else ''))]:
                text(x,top+43,label,9,GRAY,True)
                box(x,top+50,253,112,'#e5ebf1',4);src=img(key)
                if src:
                    blob,a,b=src;rat=min(253/a,112/b)
                    doc.drawImage(ImageReader(io.BytesIO(blob)),x+(253-a*rat)/2,H-top-50-(112+b*rat)/2,width=a*rat,height=b*rat)
                else:text(x+61,top+111,('缺少现场照片' if x==301 else '未设置参考图') if not key else '原图不可用，待核查',11,GRAY,False,158)
            text(40,top+178,proof(r),9,GRAY,False,510)
            y=top+197
            for k,ls in fields:
                text(40,y,k,9.5,TEAL if k=='复核人' else GRAY,True)
                for line in ls:text(105,y,line,9.5,INK);y+=13
                y+=3
            if r['status']=='hold' and not archive:
                text(40,y+6,'决定   [   ] 通过     [   ] 退回      签认 ________________     理由 __________________________',9.5,INK,True,510)
            top+=h
        box(28,811,539,1,'#d5dfe7')
        text(28,829,'内部验收资料   ·   复核身份为手工登记，视觉提示不代替人工决定。历史记录不重复计数。',8.5,GRAY)
        doc.showPage()
    doc.save();return buff.getvalue()
def png(d,store):
    import pypdfium2 as pdfium
    from PIL import Image
    inp=pdf(d,store);out=io.BytesIO()
    with pdfium.PdfDocument(inp) as reader:
        z=zipfile.ZipFile(out,'w',zipfile.ZIP_STORED) if len(reader)>10 else None
        for j in range(0,len(reader),10):
            length=min(len(reader)-j,10);strip=None
            for ix in range(length):
                page=reader[j+ix];bitmap=page.render(scale=2.0);image=bitmap.to_pil().convert('RGB')
                if strip is None:strip=Image.new('RGB',(image.width,image.height*length),'white')
                strip.paste(image,(0,image.height*ix));image.close();bitmap.close();page.close()
            tile=io.BytesIO();strip.save(tile,'PNG',compress_level=3);strip.close()
            if z:z.writestr('T05-%03d.png'%(1+j//10),tile.getvalue())
            else:return tile.getvalue(),'png'
        z.close()
    return out.getvalue(),'zip'
def excel(d,store):
    import xlsxwriter
    from PIL import Image
    stream=io.BytesIO()
    book=xlsxwriter.Workbook(stream,{'in_memory':True,'strings_to_urls':False,'strings_to_formulas':False})
    image=thumb(store)
    def style(bg='white',fg=INK,bold=False,sz=11):
        return book.add_format(dict(font_name='Microsoft YaHei',font_size=sz,font_color=fg,bold=bold,valign='vcenter',align='left',text_wrap=True,indent=1,bottom=1,bottom_color='#d6e0e9',bg_color=bg))
    dark=style(INK,'white',True,15);muted=style('#edf5f3',TEAL,True);hdr=style('#2a4860','white',True)
    headers=['决定 / 问题','点位 / 记录号','设计参考','现场打卡','复核人 / 岗位','验收或未验收原因','下一步 / 决策栏','时间记录','施工要求','视觉提示']
    widths=[17,23,33,33,26,40,36,26,36,34]
    for title,items in [('决策单',d['rows']),('历史记录',d['past'])]:
        if not items:continue
        sheet=book.add_worksheet(title);sheet.hide_gridlines(2);sheet.freeze_panes(4,2);sheet.set_landscape();sheet.set_paper(8);sheet.fit_to_pages(1,0);sheet.repeat_rows(0,3)
        sheet.set_margins(.22,.22,.35,.52);sheet.set_footer('&L内部资料 · 人工签认&R第 &P 页 / 共 &N 页')
        sheet.set_tab_color('#e75b1b' if title=='决策单' else '#426c7c')
        sheet.merge_range('A1:J1',title+'    /    '+d['title']+(' · 演示项目' if d['demo'] else ''),dark)
        sheet.merge_range('A2:J2',d['summary'] if title=='决策单' else '以下为此前提交和历史决定，不再计入进度。',muted)
        sheet.merge_range('A3:J3',d['venue']+'     /     '+d['code']+'     /     '+d['created']+'     /     签认人为手工登记，缺图和未签认均需跟进。',style('#f6f8fa',GRAY))
        for ix,h in enumerate([37,28,25,30]):sheet.set_row(ix,h)
        for i,w in enumerate(widths):sheet.set_column(i,i,w);sheet.write(3,i,headers[i],hdr)
        sheet.autofilter(3,0,3+len(items),9)
        for ix,r in enumerate(items,4):
            blank='\n□ 通过  □ 退回\n签认 ______  理由 ______' if r['status']=='hold' and not r['archive'] else ''
            vals=[group(r)+'\n'+r['verdict']+('\n资料待补' if r['missing'] else ''),r['id']+' · '+r['label']+'\n'+r['number'],'','',identity(r),r['reason'],r['next']+blank,proof(r),r['req'],r['ai']]
            bg='#f4f7fa' if ix%2 else '#ffffff';fmt=style(bg)
            height=min(408,max(114,20*math.ceil(len(r['reason'])/16),20*math.ceil(len(r['req'])/15)))
            sheet.set_row(ix,height)
            for col,val in enumerate(vals):
                sheet.write(ix,col,val,style(bg,COL[r['status']],True) if col==0 else fmt)
            for col,k in [(2,'ref'),(3,'photo')]:
                im=image(r[k])
                if im:
                    data,a,b=im;scale=min(214/a,132/b)
                    sheet.insert_image(ix,col,'evidence.jpg',{'image_data':io.BytesIO(data),'x_scale':scale,'y_scale':scale,'x_offset':max(3,round((230-a*scale)/2)),'y_offset':max(2,round((height*4/3-b*scale)/2)),'object_position':1,'description':r['number']+' '+headers[col]})
                else:sheet.write(ix,col,'原图不可用，待核查' if r[k] else ('缺少现场照片' if col==3 else '未设置参考图'),style('#f3f5f8',GRAY))
    book.close();return stream.getvalue()
def output(kind,d,store):
    with LOCK:
        if kind=='xlsx':return excel(d,store),'xlsx'
        if kind=='pdf':return pdf(d,store),'pdf'
        return png(d,store)
