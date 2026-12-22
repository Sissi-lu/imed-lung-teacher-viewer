"""Fixed, pre-rendered focused exercises. No volume I/O during a study session."""
from collections import Counter
import base64
import hashlib
import io
import json
from pathlib import Path
import random
import tempfile
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageDraw

from case_reports import FIELDS, SIGNS
from curriculum import DENSITY, DEMO
from exam import CASE_IDS

BANK = Path('derived/lung_drills_v1/questions.zip')
COUNT = 10
OPTIONS = {
    'density': list(DENSITY),
    'boundary': ['清楚','模糊'],
    'shape': ['圆形','类圆形','椭圆形','不规则形','楔形'],
    'cavity': ['有','无'], 'lobulation': ['有','无'], 'spiculation': ['有','无'],
    **{sign:['有','无'] for sign in SIGNS}
}


def select(course):
    """Prefer extension cases. Fill shortfalls only with unused B203 targets."""
    rng = random.Random(203)
    excluded = {DEMO, *CASE_IDS, *course.core}
    pools = {}
    for field, options in OPTIONS.items():
        choices = {}
        for cid, report in course.reports.items():
            if cid in excluded or report.get('suitability') not in ('中', '高'):
                continue
            ref = report['referenceAnswers']
            answer = (ref.get('signs', {}) if field in SIGNS else ref).get(field)
            if answer in options:
                choices[cid] = answer
        if len(choices) < COUNT:
            raise ValueError(f'{field} 只有 {len(choices)} 例有明确参考答案')
        pools[field] = choices

    used = Counter()
    selected = {}
    for field in sorted(pools, key=lambda f: len(pools[f])):
        choices = pools[field]
        ids = sorted(choices, key=int)
        rng.shuffle(ids)
        counts = Counter()
        items = []
        for _ in range(COUNT):
            cid = min(ids, key=lambda c: (c not in course.extension, counts[choices[c]], used[c]))
            ids.remove(cid)
            counts[choices[cid]] += 1
            used[cid] += 1
            items.append(dict(cid=cid, answer=choices[cid]))
        rng.shuffle(items)
        selected[field] = items
    return {field: selected[field] for field in OPTIONS}


def render(ct, mask, geometry):
    """Full axial lung window and a separate close-up for the card."""
    y, x = np.nonzero(mask)
    if not x.size:
        raise ValueError('切片无目标标注')
    image = Image.fromarray(np.clip((ct.astype(float)+1350)*255/1500,0,255).astype('uint8')).convert('RGB')
    box = (int(x.min())-8, int(y.min())-8, int(x.max())+8, int(y.max())+8)
    ImageDraw.Draw(image).rectangle(box, outline='#63efcb', width=2)
    cx, cy = (box[0]+box[2])//2, (box[1]+box[3])//2
    half = max(64, box[2]-box[0], (box[3]-box[1])*3//2)
    thumb = image.crop((cx-half,cy-half*2//3,cx+half,cy+half*2//3))
    thumb = thumb.resize((288,192), Image.Resampling.LANCZOS)
    def encode(img, fmt):
        if geometry['flipX']:
            img = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if geometry['flipY']:
            img = img.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        output = io.BytesIO()
        img.save(output, fmt, quality=88)
        return output.getvalue()
    return encode(image, 'PNG'), encode(thumb, 'JPEG')


def build(path, course, extract):
    selected = select(course)
    ids = sorted({q['cid'] for items in selected.values() for q in items}, key=int)
    for field, items in selected.items():
        print(field, dict(Counter(q['answer'] for q in items)), flush=True)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as folder:
        tmp = Path(folder)/path.name
        with ZipFile(tmp, 'w') as archive:
            archive.writestr('manifest.json', json.dumps(selected, ensure_ascii=False))
            for i, cid in enumerate(ids, 1):
                image, thumb = extract(cid)
                archive.writestr(cid+'.png', image)
                archive.writestr(cid+'.jpg', thumb)
                if i % 5 == 0 or i == len(ids):
                    print(f'已生成 {i}/{len(ids)} 例', flush=True)
        tmp.chmod(0o600)
        load_bank(tmp, course)
        tmp.replace(path)


def load_bank(path, course):
    """Validate membership and GT before exposing only opaque question IDs."""
    with ZipFile(path) as archive:
        manifest = archive.read('manifest.json')
        selected = json.loads(manifest)
        if selected != select(course):
            raise ValueError('专项题库与当前数据不一致，请重新生成')
        version = hashlib.sha256(manifest).hexdigest()[:16]
        categories, images, groups = [], {}, {}
        for index, field in enumerate(OPTIONS):
            items = []
            for slot, item in enumerate(selected[field]):
                key = f'{index:02}-{slot:02}'
                cid = item['cid']
                images[key] = archive.read(cid+'.png')
                preview = base64.b64encode(archive.read(cid+'.jpg')).decode()
                lobe = course.reports[cid]['referenceAnswers'].get('lobe', '')
                items.append(dict(id=key, answer=item['answer'], preview=preview, lobe=lobe))
            categories.append(dict(field=field, label=FIELDS.get(field,field), count=len(items)))
            groups[field] = dict(options=OPTIONS[field], items=items)
        return dict(version=version, categories=categories, groups=groups, images=images)
