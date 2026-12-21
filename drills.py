"""Optional focused questions: a marked CT slice from the extension pool only."""
import base64
import gzip
import io
import secrets
from urllib.parse import parse_qs, urlsplit

import numpy as np
from PIL import Image, ImageDraw

from account_store import ApiError
from case_reports import FIELDS, SIGNS
from curriculum import DENSITY

OPTIONS = {
    'density': list(DENSITY),
    'boundary': ['清楚','模糊'],
    'shape': ['圆形','类圆形','椭圆形','不规则形','楔形'],
    'cavity': ['有','无'], 'lobulation': ['有','无'], 'spiculation': ['有','无'],
    **{sign:['有','无'] for sign in SIGNS}
}


def question(course, load, path):
    query = parse_qs(urlsplit(path).query)
    field = query.get('field',['density'])[0]
    if field not in OPTIONS:
        raise ApiError('请选择专项')
    choices = {}
    for cid in course.extension:
        ref = course.reports[cid]['referenceAnswers']
        value = (ref.get('signs',{}) if field in SIGNS else ref).get(field)
        if value in OPTIONS[field]:
            choices[cid] = value
    if len(choices)>1:
        choices.pop(query.get('last',[''])[0],None)
    if not choices:
        raise ApiError('暂无专项题',404)
    cid = secrets.choice(list(choices))
    scan = load(cid)
    meta = scan['meta']
    if not meta.get('hasMask'):
        raise ApiError('当前题图不可用，请换一题',503)
    width,height,_ = meta['dims']
    z = meta['target']
    def slice_data(key, dtype):
        count = width*height*np.dtype(dtype).itemsize
        with gzip.GzipFile(fileobj=io.BytesIO(scan[key])) as stream:
            stream.seek(z*count)
            return np.frombuffer(stream.read(count),dtype=dtype).reshape(height,width)
    y,x = np.nonzero(slice_data('mask','u1'))
    ct = slice_data('ct','<i2')
    image = Image.fromarray(np.clip((ct.astype(float)+1350)*255/1500,0,255).astype('uint8')).convert('RGB')
    geometry = meta['displayGeometry']
    ImageDraw.Draw(image).rectangle((x.min()-8,y.min()-8,x.max()+8,y.max()+8), outline='#63efcb', width=2)
    if geometry['flipX']:
        image=image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if geometry['flipY']:
        image=image.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    output=io.BytesIO()
    image.save(output,format='PNG')
    return dict(id=cid, field=field, label=FIELDS.get(field,field), options=OPTIONS[field],
                answer=choices[cid], image=base64.b64encode(output.getvalue()).decode())
