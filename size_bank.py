"""Offline CT measurement questions. Only the builder needs scipy and scikit-image."""
import base64
import hashlib
import io
import json
import math
import random
import tempfile
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageDraw, ImageFont

BANK = Path('derived/lung_drills_v1/measure.zip')
SEED = 203


def axes(mask, spacing):
    """Farthest pair on the half-pixel contour and longest internal perpendicular chord."""
    from skimage.measure import find_contours
    from scipy.spatial import ConvexHull, distance
    curves = find_contours(mask, .5)
    if len(curves) != 1 or not np.array_equal(curves[0][0], curves[0][-1]):
        return None
    xy = curves[0][:-1, ::-1]
    points = xy * spacing
    hull = points[ConvexHull(points).vertices]
    dist = distance.cdist(hull, hull)
    i,j = np.unravel_index(dist.argmax(), dist.shape)
    a,b = hull[i],hull[j]
    length = dist[i,j]
    u = (b-a)/length
    basis = np.array([u,[-u[1],u[0]]])
    x,y = ((points-a) @ basis.T).T
    xx,yy = np.roll(x,-1),np.roll(y,-1)
    best = (0,None)
    # Between projected vertices all chord lengths vary linearly.
    for at in np.unique(x):
        for t in (at-1e-7, at+1e-7):
            cut = (x>t)!=(xx>t)
            hits = np.sort(y[cut]+(yy[cut]-y[cut])*(t-x[cut])/(xx[cut]-x[cut]))
            for lo,hi in zip(hits[::2],hits[1::2]):
                if hi-lo > best[0]:
                    best = (hi-lo, np.array([[t,lo],[t,hi]]) @ basis + a)
    if best[1] is None:
        return None
    return (float(length),float(best[0])),np.array([[a,b],best[1]]) / spacing,xy


def inspect(cid, ref, mask, counts, spacing, geometry, read):
    from scipy.ndimage import label, find_objects
    if not geometry['verified'] or not all(math.isfinite(v) and v>0 for v in spacing):
        return
    z = np.flatnonzero(counts)
    if not len(z):
        return
    target = int(counts.argmax())
    # Reject multiple components, unresolved contours and a cropped target.
    region = find_objects((mask[z[0]:z[-1]+1]>0).astype('uint8'),max_label=1)[0]
    if label(mask[z[0]:z[-1]+1][region],np.ones((3,3,3)))[1]!=1:
        return
    if ref.get('boundary')!='清楚' or counts[target]<25:
        return
    result = axes(mask[target]>0,spacing[:2])
    if not result:
        return
    dims,lines,outline = result
    out = {}
    for key,vals,fields in [('axial',dims,['long','short']),('height',[len(z)*spacing[2]],['height'])]:
        if key=='height' and not (4<=len(z)<=25 and z[-1]-z[0]+1==len(z)):
            continue
        try:
            report = [float(ref[f]) for f in fields]
        except (KeyError, ValueError, TypeError):
            continue
        if not all(math.isfinite(v) and v>0 for v in report):
            continue
        error = max(abs(m-r)/r for m,r in zip(vals,report))
        if error<=.2:
            out[key]=dict(cid=cid,kind=key,values=list(vals),report=report,error=error,
                          spacing=spacing,frames=z.tolist(),target=target,lines=lines.tolist())
    return out


def scan(course, extract):
    pools = {'axial':[], 'height':[]}
    for cid in sorted(course.extension,key=int):
        ref=course.reports[cid]['referenceAnswers']
        if ref.get('boundary')!='清楚':
            continue
        result=extract(cid,lambda *args: inspect(cid,ref,*args))
        for k,q in (result or {}).items():
            pools[k].append(q)
    for k,pool in pools.items():
        print(k,'<=10%',sum(q['error']<=.10 for q in pool),'<=20%',len(pool),flush=True)
    return pools


def choose(pools):
    # Reserve scarce candidates first within each tier.
    rng=random.Random(SEED)
    used=set()
    chosen={'axial':[], 'height':[]}
    for limit in (.1,.2):
        for k in sorted(chosen,key=lambda k:sum(q['error']<=limit for q in pools[k])):
            batch=[q for q in pools[k] if q['error']<=limit and q['cid'] not in used]
            rng.shuffle(batch)
            for q in batch:
                if len(chosen[k])==(6 if k=='axial' else 4):
                    break
                chosen[k].append(q)
                used.add(q['cid'])
    if len(used)!=10:
        raise ValueError('符合偏差条件的独立病例不足 6 + 4 例')
    return chosen['axial']+chosen['height']


def positions():
    slots=[0,1,2,3]*2+[0,2]
    random.Random(SEED).shuffle(slots)
    return slots


def choices(q,rng,slot):
    axial=q['kind']=='axial'
    truth=[round(x,1) for x in q['values']] if axial else q['report']
    def fmt(v):
        return ' × '.join(f'{n:.1f}' if axial else f'{n:g}' for n in v)+' mm'
    # Keep a margin on each dimension, even if the learner uses the report.
    offsets=[-.25,.25,-.45,.45,-.65,.65,.85]
    offsets[0:2]=rng.sample(offsets[:2],2)
    offsets[2:4]=rng.sample(offsets[2:4],2)
    options=[truth]
    for step in offsets:
        trial=[round(x*(1+step),1) for x in truth]
        if all(abs(d-v)>abs(a-v)+.5 for source in (q['values'],q['report'])
               for a,d,v in zip(truth,trial,source)):
            options.append(trial)
        if len(options)==4:
            break
    if len(set(map(fmt,options)))!=4:
        raise ValueError('无法生成无歧义的选项')
    options.pop(0)
    rng.shuffle(options)
    options.insert(slot,truth)
    return list(map(fmt,options)),fmt(truth)


def encode(image,fmt='PNG'):
    buf=io.BytesIO()
    image.save(buf,fmt,quality=90)
    return buf.getvalue()


def label_axes(answer,q):
    draw=ImageDraw.Draw(answer)
    font=ImageFont.truetype('DejaVuSans.ttf',27)
    for x,color,diameter in zip((12,540),('#ffd049','#59c8ff'),q['values']):
        draw.rounded_rectangle((x,12,x+215,58),8,fill='#10232e')
        draw.line((x+12,35,x+60,35),fill=color,width=5)
        draw.text((x+72,16),f'{diameter:.1f} mm',fill=color,font=font)


def render(q,mask,counts,spacing,geometry,read):
    from skimage.measure import find_contours
    from drills import render as marked
    def plane(i):
        frame=read(i)
        return Image.fromarray(np.clip((frame.astype(float)+1350)*255/1500,0,255).astype('uint8')).convert('RGB')
    def orient(im):
        if geometry['flipX']:
            im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if geometry['flipY']:
            im=im.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        return im
    def contour(im,i):
        draw=ImageDraw.Draw(im)
        for curve in find_contours(mask[i]>0,.5):
            draw.line([(x,y) for y,x in curve],fill='#43f5b0',width=1)
    i=q['target']
    question,thumb=marked(read(i),mask[i],geometry)
    if q['kind']=='axial':
        im=plane(i)
        y,x=np.nonzero(mask[i])
        side=int(max(np.ptp(x),np.ptp(y)))+18
        left,top=(x.max()+x.min()-side)//2,(y.max()+y.min()-side)//2
        scale=12
        answer=im.crop((left,top,left+side,top+side)).resize((side*scale,side*scale),Image.Resampling.BICUBIC)
        draw=ImageDraw.Draw(answer)
        def project(points):
            return [((x-left+.5)*scale,(y-top+.5)*scale) for x,y in points]
        draw.line(project(find_contours(mask[i]>0,.5)[0][:,::-1]),fill='#43f5b0',width=max(2,side//16))
        for line,color in zip(q['lines'],['#ffd049','#59c8ff']):
            pts=project(line)
            draw.line(pts,fill='#10232e',width=side//8+3)
            draw.line(pts,fill=color,width=side//8+1)
            for x,y in pts:
                r=side/7
                draw.ellipse((x-r,y-r,x+r,y+r),fill=color,outline='black')
        answer=orient(answer).resize((768,768),Image.Resampling.LANCZOS)
        label_axes(answer,q)
        return question,thumb,encode(answer)
    indices=q['frames']
    grid=math.ceil(math.sqrt(len(indices)))
    y,x=np.nonzero(mask[indices[0]:indices[-1]+1].any(0))
    side=max(56,int(max(np.ptp(y),np.ptp(x))*2.1))
    left,top=(x.max()+x.min()-side)//2,(y.max()+y.min()-side)//2
    tile=240
    sheet=Image.new('RGB',(grid*tile,grid*tile))
    answer=sheet.copy()
    font=ImageFont.truetype('DejaVuSans.ttf',26)
    for slot,idx in enumerate(indices):
        if geometry['reverseZ']:
            slot=len(indices)-1-slot
        im=plane(idx)
        for dest in (sheet,answer):
            if dest is answer:
                contour(im,idx)
            crop=orient(im.crop((left,top,left+side,top+side))).resize((tile-4,tile-4),Image.Resampling.LANCZOS)
            if dest is answer:
                ImageDraw.Draw(crop).text((6,3),str(slot+1),font=font,fill='white',stroke_width=2,stroke_fill='black')
            dest.paste(crop,(slot%grid*tile+2,slot//grid*tile+2))
    return encode(sheet),thumb,encode(answer)


def build(root,course,extract):
    selected=choose(scan(course,extract))
    rng=random.Random(SEED)
    path=root/BANK
    path.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        archive=Path(tmp)/path.name
        with ZipFile(archive,'w') as z:
            for n,q in enumerate(selected):
                q['options'],q['answer']=choices(q,rng,positions()[n])
                assets=extract(q['cid'],lambda *args:render(q,*args))
                for ext,asset in zip(('png','jpg','answer'),assets):
                    z.writestr(f'{n}.{ext}',asset)
                print(n+1,q['kind'],q['answer'],round(100*q['error'],2),flush=True)
            z.writestr('manifest.json',json.dumps(selected,ensure_ascii=False))
        archive.chmod(0o600)
        load_bank(archive,course)
        archive.replace(path)


def load_bank(path,course):
    items,images=[],{}
    with ZipFile(path) as z:
        raw=z.read('manifest.json')
        selected=json.loads(raw)
        version=hashlib.sha256(raw).hexdigest()[:16]
        if len(selected)!=10 or len({q['cid'] for q in selected})!=10:
            raise ValueError('测量题库必须包含 10 个不同病例')
        rng=random.Random(SEED)
        for n,q in enumerate(selected):
            cid=q['cid']
            axial=n<6
            if cid not in course.extension or q['kind']!=('axial' if axial else 'height'):
                raise ValueError('测量题库与扩展集不一致')
            ref=course.reports[cid]['referenceAnswers']
            keys=['long','short'] if axial else ['height']
            options,answer=choices(q,rng,positions()[n])
            if (q['report']!=[float(ref[k]) for k in keys] or ref['boundary']!='清楚'
                    or q['options']!=options or q['answer']!=answer or q['error']>.2):
                raise ValueError('请重新生成测量题库')
            key=f'20-{n:02}'
            images[key]=z.read(f'{n}.png')
            images[f'21-{n:02}']=z.read(f'{n}.answer')
            item=dict(id=key,solution=f'21-{n:02}',options=options,answer=answer,
                      lobe=ref['lobe'],kind=q['kind'],spacing=q['spacing'],
                      preview=base64.b64encode(z.read(f'{n}.jpg')).decode())
            if axial:
                item.update(prompt='假设本层为病灶最大层面，哪组长径 × 短径最接近实际尺寸？',
                    reason='绿线为病灶轮廓。黄色长径连接轮廓上最远的两点，蓝色短径是病灶内垂直于长径的最长线段。')
            else:
                count=len(q['frames'])
                step=q['spacing'][2]
                item.update(prompt=f'每格为一张连续的病灶切片，层间距 {step:g} mm。哪个上下径最接近实际情况？',
                    reason=f'只数有图像的格子。{count} 张 × {step:g} mm ≈ {count*step:g} mm，报告上下径为 {answer}。')
            items.append(item)
    return dict(version=version,images=images,categories=[dict(field='measure',label='数目与尺寸',count=10)],
                groups=dict(measure=dict(items=items)))
