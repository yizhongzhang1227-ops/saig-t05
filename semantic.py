import struct,subprocess,json,math
from pathlib import Path
ENGINE=Path(__file__).resolve().parent/'engine'
vectors=json.loads((ENGINE/'text.json').read_text())
def dot(a,b):return sum(i*j for i,j in zip(a,b))
def semantic(pic,ref):
 data=subprocess.check_output([str(ENGINE/'compare'),str(Path(pic).resolve()),str(Path(ref).resolve())],cwd=ENGINE,timeout=12,stderr=subprocess.DEVNULL)
 array=struct.unpack('2048f',data)
 vecs=[]
 for i in range(0,2048,512):
    seq=array[i:i+512];norm=math.sqrt(dot(seq,seq))
    vecs.append([t/norm for t in seq])
 labels=[{k:round(100*dot(v,t),2) for k,t in vectors.items()} for v in vecs]
 sims=[round(dot(a,b),3) for a in vecs[:2] for b in vecs[2:]]
 return labels,sims

# The feature distance is supporting information only. Never reject on global distance alone.
HUES='红橙 橙 黄 黄绿 绿 青绿 青 蓝 蓝紫 紫 品红 玫红'.split()
TYPES={'stage':('主舞台',['stage','screen','hall']),'zone':('观众区',['chair','hall']),'sound':('扩声设备',['sound']),'tea':('茶歇区',['tea']),'guide':('导视牌',['guide']),'console':('音视频控台',['console']),'wall':('合影背景',['wall']),'sign':('签到台',['sign'])}
HUMAN={'stage':'按要求核对屏幕尺寸、居中位置和地灯数量。','zone':'核对座位或桌位数量、排距和通道。','sound':'核对左右声道、支架和现场试听。','guide':'核对文字、方向和实际安装位置。','tea':'核对台面物料、数量与位置。','wall':'核对文字、尺寸和固定位置。','console':'核对线缆连接并现场联调。','sign':'核对台面物料、正面朝向及位置。'}
def evaluate(pic,reference,record,kind,rule,metrics):
    photo=metrics['photo'];ref=metrics.get('ref');dist=metrics.get('distance')
    model='Apple Vision';signal=None;best=0;match=False;director=False;scene='';weak=''
    try:
        labels,sims=semantic(pic,reference or pic)
        best=max(sims) if reference else 0
        model='CLIP + Vision'
        tag,targets=TYPES.get(kind,('当前点位',[]))
        for votes in labels[:2]:
            ranks=sorted(votes,key=votes.get,reverse=True)
            if kind=='stage':
                if 'stage' in ranks[:3] and (('hall' in ranks[:3] or 'screen' in ranks[:3]) and votes['stage']>=24):
                    match=True
                    scene='会场与舞台相关特征吻合。' if 'hall' in ranks[:3] else '可见舞台和屏幕相关特征。'
                    if 'screen' in ranks[:3] and 'hall' in ranks[:3]:scene='会场、屏幕及舞台均为主要画面特征。'
                elif 'screen' in ranks[:3]:weak='画面有屏幕相关特征，舞台全貌仍需确认。'
            elif any(t in ranks[:2] and votes[t]>=24 for t in targets):
                match=True;scene='画面与'+tag+'的场景特征接近。'
            if ranks[0]=='guide' and votes['guide']-votes['stage']>4.5:director=True
        if director and kind=='stage' and not match and all(r['guide']>r['stage']+4.5 for r in labels[:2]):signal='两种取景都更接近独立导视牌。请核对是否选错主舞台点位。'
        if kind=='guide' and all(r['stage']>r['guide']+4.5 and r['stage']>28 for r in labels[:2]):signal='两种取景都更接近舞台全景，请核对入口导视点位。'
    except Exception:
        model='Vision · 保守模式'
    if dist is None:model='本机色彩检查' if model.startswith('Vision') else model
    def output(k,t,s,c):
        return dict(kind=k,text=t,engine=model,version=2,checks=[['场景',s],['主色',c],['人审',HUMAN.get(kind,'对照本点位的施工要求逐项确认。')]],distance=round(dist,3) if dist!=None else None)
    if photo['contrast']<.053 or photo['brightness']<.06 or photo['brightness']>.96:
        return output('review','画面细节不足，建议补拍。','明暗或对比度不足，无法判定。','暂不判断。')
    sc=scene or weak or '取景与参考图不同，未能确认主体。'
    if signal:return output('warn',signal,signal,'请先核对拍摄对象。')
    if not ref:return output('review','未提供本点位参考图，请对照要求确认。',sc,'没有可比对的参考色。')
    color='光线或彩色区域不足，暂不判断颜色。'
    colorSpecified=kind in ('stage','guide','wall','sign') or any(v in rule for v in ('主色','配色','颜色','色系','红色','黑色','白色','蓝色','绿色','黄色','橙色'))
    if not colorSpecified:color='未指定主色，不按整图颜色验收。'
    elif min(photo['sat'],ref['sat'])>.027 and max(photo['hues'])>=.34 and max(ref['hues'])>=.34:
        a,b=[r['hues'].index(max(r['hues'])) for r in (ref,photo)]
        overlap=sum(min(i,j) for i,j in zip(photo['hues'],ref['hues']))
        if min(abs(a-b),12-abs(a-b))>=2 and overlap<.29:
            color='参考图偏'+HUES[a]+'色，实拍偏'+HUES[b]+'色。'
            if best>=.80 or (dist!=None and dist<=.65):
                return output('warn','主色差异明显。'+color+'请核对物料版本和灯光。',sc,color)
            color+='视角差异较大，请核对灯光和目标区域。'
            return output('review','有色彩差异，但取景不一致，需对照确认。',sc,color)
        if overlap>.42:color='可比的主要色彩接近。'
        else:color='色彩分布不同，受光线影响，需人工核对。'
    if match:
        return output('same','场景基本相符，未发现明确冲突。',sc,color)
    if dist!=None and dist<.50 and best>.86:
        return output('same','画面特征接近，未发现明确冲突。','参考图与实拍的视觉特征接近。',color)
    return output('review','暂不能确认主体，未判为不符。',sc,color)
