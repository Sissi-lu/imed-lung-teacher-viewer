"""Prebuilt extension-only drills. The original ten sheets keep their progress keys."""
import base64
import hashlib
import io
import json
import math
from pathlib import Path
import random
import tempfile
from zipfile import ZipFile

import numpy as np
from PIL import Image

from case_reports import B203_WORKBOOK
from drills import BANK, COUNT

ADVANCED = BANK.with_name('advanced.zip')
SEGMENTS = {
    '右上叶': ['尖段', '后段', '前段'],
    '右中叶': ['内侧段', '外侧段'],
    '右下叶': ['背段', '内基底段', '前基底段', '外基底段', '后基底段'],
    '左上叶': ['尖后段', '前段', '上舌段', '下舌段'],
    '左下叶': ['背段', '前内基底段', '外基底段', '后基底段']
}
LABELS = {'location':'肺叶与肺段', 'enhance':'强化', 'risk':'Lu-RADS', 'screening':'Lung-RADS v2022'}
OPTIONS = {
    'location':[l+'|'+s for l,segments in SEGMENTS.items() for s in segments],
    'enhance':['轻度强化', '轻中度强化', '中度强化', '明显强化'],
    'risk':['3','4A','4B','4C'],
    'screening':['2','3','4A','4B']
}


def targets(root, course):
    path = root / B203_WORKBOOK.parent / 'game_targets.jsonl'
    with path.open(encoding='utf8') as records:
        for row in map(json.loads, records):
            cid = str(row['case_id'])
            if cid not in course.extension or not row.get('SEG_Mask'):
                continue
            seg = Path(row['mask_path'])
            if not seg.is_absolute():
                seg = root / (seg.relative_to('data') if seg.parts[:1]==('data',) else seg)
            if seg.resolve() != (root/'Pulm'/cid/(cid+'.seg.nrrd')).resolve() or not seg.is_file():
                continue
            yield cid, course.reports[cid]['referenceAnswers'], row


def baseline(density, diameter, solid=None):
    """ACR Lung-RADS v2022 baseline teaching scenarios, no modifying findings."""
    if density == '纯磨玻璃':
        return ('2', '纯磨玻璃结节小于 30 mm') if diameter < 30 else ('3', '纯磨玻璃结节达到 30 mm')
    if density == '部分实性':
        if diameter < 6:
            return '2', '结节总平均径小于 6 mm'
        if solid < 6:
            return '3', '总平均径至少 6 mm，实性成分小于 6 mm'
        if solid < 8:
            return '4A', '实性成分达到 6 mm，未达 8 mm'
        return '4B', '实性成分达到 8 mm 或以上'
    if density != '实性':
        raise ValueError('不支持的结节类型')
    if diameter < 6:
        return '2', '实性结节小于 6 mm'
    if diameter < 8:
        return '3', '实性结节达到 6 mm，未达 8 mm'
    if diameter < 15:
        return '4A', '实性结节达到 8 mm，未达 15 mm'
    return '4B', '实性结节达到 15 mm 或以上'


def number(value):
    try:
        n = float(value)
        return n if math.isfinite(n) else None
    except (TypeError, ValueError):
        return None


def report_prompt(ref, source):
    """Require a literal report category. Never infer a 4A/4B/4C suffix."""
    grade = ref.get('risk')
    if (grade not in OPTIONS['risk'] or source.get('source') != '报告'
            or source.get('evidence') != '原文：'+grade):
        return None
    if not all((number(ref.get(k)) or 0) > 0 for k in ('long','short')):
        return None
    facts = [ref['density'], f"{ref['long']} × {ref['short']} mm"]
    for key, label in [('shape',''),('boundary','边界'),('lobulation','分叶'),
                       ('spiculation','毛刺'),('enhance',''),('comparison','既往对比')]:
        value = ref.get(key)
        if value and value not in ('无法判断','无法可靠评估','无法评估','资料不足'):
            facts.append(value+label if value in ('有','无') else label+value)
    return ' · '.join(facts)


def select(root, course):
    rng = random.Random(203)
    groups = {field:[] for field in LABELS}
    rows = sorted(targets(root, course), key=lambda r:int(r[0]))
    rng.shuffle(rows)
    locations, enhancements, grades, reports = {}, {}, {}, {}
    for cid, ref, row in rows:
        fields = row['fields']
        sources = row['game_answers']
        lobe, segment = ref.get('lobe'), ref.get('segment')
        if (segment in SEGMENTS.get(lobe, ()) and sources['肺段']['source']=='报告'
                and sources['肺段']['value']==segment and sources['肺叶']['value']==lobe):
            locations.setdefault(lobe, {}).setdefault(segment, cid)
        hu = [number(fields.get(k+'_hu')) for k in ('noncontrast','arterial','venous')]
        answer = ref.get('enhance')
        if (answer in OPTIONS['enhance'] and None not in hu and
                fields.get('enhancement_status')=='已行增强' and sources['强化']['source']=='报告'
                and sources['强化']['value']==answer):
            delta = max(hu[1:])-hu[0]
            enhancements.setdefault(answer, []).append(dict(cid=cid, answer=answer,
                context='平扫 %g · 动脉期 %g · 静脉期 %g HU' % tuple(hu),
                reason=f'峰值较平扫增加 {delta:g} HU，分级以原报告为准。'))
        prompt = report_prompt(ref, sources['Lu-RADS'])
        if prompt:
            reports.setdefault(ref['risk'], []).append(dict(cid=cid, answer=ref['risk'],context=prompt))
        density = ref.get('density')
        axes = [number(ref.get(k)) for k in ('long','short')]
        if density not in ('实性','纯磨玻璃','部分实性') or None in axes or min(axes)<=0:
            continue
        mean = round(sum(axes)/2, 1)
        solid = number(fields.get('solid_component_mm'))
        context = f'基线筛查 · {density}结节 · 平均径 {mean:g} mm'
        if density=='部分实性':
            if solid is None or not 0 < solid < mean:
                continue
            context += f' · 实性成分平均径 {solid:g} mm'
        grade, reason = baseline(density, mean, solid)
        grades.setdefault((density,grade), []).append(dict(cid=cid, answer=grade,
                                                          context=context, reason=reason+'。'))

    for lobe in SEGMENTS:
        for seg,cid in list(locations[lobe].items())[:2]:
            groups['location'].append(dict(cid=cid, answer=lobe+'|'+seg))
    for answer, count in zip(OPTIONS['enhance'], (2,2,3,3)):
        groups['enhance'].extend(enhancements[answer][:count])
    for grade, count in zip(OPTIONS['risk'], (2,3,3,2)):
        ranked = sorted(reports[grade], key=lambda q:q['context'].count(' · '), reverse=True)
        groups['risk'].extend(ranked[:count])
    for density, quotas in [('实性',(1,1,2,1)), ('纯磨玻璃',(2,0,0,0)), ('部分实性',(0,1,1,1))]:
        for grade,count in zip(OPTIONS['screening'],quotas):
            groups['screening'].extend(grades.get((density,grade), [])[:count])
    for field, items in groups.items():
        if len({q['cid'] for q in items})!=COUNT:
            raise ValueError(f'{field} 题库不足 {COUNT} 例')
        rng.shuffle(items)
    return groups


def stack(read_frame, target, depth, geometry):
    if not geometry['verified']:
        raise ValueError('定位题需要已确认方向的轴位 CT')
    frames = []
    for i in range(max(0,target-45), min(depth,target+46)):
        if i==target:
            frames.append(None)  # reuse the lossless target with its marker
            continue
        ct = read_frame(i)
        if geometry['flipX']:
            ct = ct[:,::-1]
        if geometry['flipY']:
            ct = ct[::-1]
        image = Image.fromarray(np.clip((ct+1350.)*255/1500,0,255).astype('uint8'))
        buf = io.BytesIO()
        image.thumbnail((448,448), Image.Resampling.LANCZOS)
        image.save(buf,'JPEG',quality=80)
        frames.append(base64.b64encode(buf.getvalue()).decode())
    if geometry['reverseZ']:
        frames.reverse()
    return json.dumps(frames).encode()


def build(root, course, extract):
    groups = select(root,course)
    path = root/ADVANCED
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as folder:
        tmp = Path(folder)/path.name
        with ZipFile(tmp,'w') as archive:
            archive.writestr('manifest.json',json.dumps(groups,ensure_ascii=False))
            seen = set()
            for field, items in groups.items():
                for item in items:
                    cid = item['cid']
                    if cid in seen:
                        continue
                    seen.add(cid)
                    image, thumb, frames = extract(cid, field=='location')
                    archive.writestr(cid+'.png',image)
                    archive.writestr(cid+'.jpg',thumb)
                    if frames:
                        archive.writestr(cid+'.json',frames)
                print(LABELS[field], len(items), flush=True)
        tmp.chmod(0o600)
        load(root,course,tmp)
        tmp.replace(path)


def load(root, course, path=None):
    path = path or root/ADVANCED
    with ZipFile(path) as archive:
        manifest = archive.read('manifest.json')
        selected = json.loads(manifest)
        if selected != select(root,course):
            raise ValueError('新增专项与当前数据不一致')
        version = hashlib.sha256(manifest).hexdigest()[:16]
        groups, categories, images, stacks = {}, [], {}, {}
        for n,field in enumerate(LABELS,10):
            items = []
            for i,q in enumerate(selected[field]):
                cid = q['cid']
                key = f'{n:02}-{i:02}'
                images[key] = archive.read(cid+'.png')
                preview = base64.b64encode(archive.read(cid+'.jpg')).decode()
                if field=='location':
                    stacks[key] = archive.getinfo(cid+'.json').filename
                lobe = '' if field=='location' else course.reports[cid]['referenceAnswers'].get('lobe','')
                items.append(dict(id=key,preview=preview,lobe=lobe,**{k:v for k,v in q.items() if k!='cid'}))
            categories.append(dict(field=field,label=LABELS[field],count=len(items)))
            groups[field] = dict(options=OPTIONS[field],items=items)
        return dict(version=version,groups=groups,categories=categories,images=images,stacks=stacks,path=path)


def read_stack(bank, key):
    with ZipFile(bank['path']) as archive:
        if hashlib.sha256(archive.read('manifest.json')).hexdigest()[:16] != bank['version']:
            raise ValueError('题库已更新，请重启服务')
        return archive.read(bank['stacks'][key])
