from pathlib import Path
import argparse
import os
import gzip,json,struct
import numpy as np
from case_reports import DEFAULT_DATA_ROOT, B203_GRADING_POLICY, read_b203_reports, read_original_reports

ROOT=Path(__file__).resolve().parent
parser=argparse.ArgumentParser(description='生成静态 30 号示例病例')
parser.add_argument('--data-root',default=os.environ.get('DATA_ROOT', DEFAULT_DATA_ROOT))
source=Path(parser.parse_args().data_root).resolve()
case=source/'Pulm'/'30'
report=read_b203_reports(source).get('30', {})
row=read_original_reports(source)['30']
DATA=ROOT/'data'; DATA.mkdir(exist_ok=True)
policy=source/B203_GRADING_POLICY
if policy.is_file():
 (DATA/policy.name).write_bytes(policy.read_bytes())
with gzip.open(case/'30.nii.gz','rb') as f: raw=f.read()
e='<' if struct.unpack('<i',raw[:4])[0]==348 else '>'
dims=struct.unpack(e+'8h',raw[40:56])[1:4]
dtype={2:'u1',4:'i2',8:'i4',16:'f4',64:'f8',512:'u2'}[struct.unpack(e+'h',raw[70:72])[0]]
offset=int(struct.unpack(e+'f',raw[108:112])[0])
slope,intercept=struct.unpack(e+'2f',raw[112:120]); slope=slope or 1
ct=np.frombuffer(raw,dtype=e+dtype,count=int(np.prod(dims)),offset=offset).astype(np.float32)*slope+intercept
(DATA/'ct.bin.gz').write_bytes(gzip.compress(ct.astype('<i2').tobytes()))
nrrd=(case/'30.seg.nrrd').read_bytes()
separator=b'\n\n' if b'\n\n' in nrrd else b'\r\n\r\n'
header,payload=nrrd.split(separator,1)
mask=np.frombuffer(gzip.decompress(payload),dtype=np.uint8)
assert mask.size==ct.size
(DATA/'mask.bin.gz').write_bytes(gzip.compress(mask.tobytes()))
zyx=mask.reshape(dims[::-1]); pts=np.argwhere(zyx>0)
target=int(np.argmax(np.count_nonzero(zyx,axis=(1,2))))
# 静态示例此前从 Word 模板生成结构化报告。
# doc=Document(source/'ZX5057258.docx')
meta={'dims':dims,'spacing':list(struct.unpack(e+'8f',raw[76:108])[1:4]),'target':target,'maskVoxels':int(len(pts)),'maskSlices':[int(pts[:,0].min()),int(pts[:,0].max())],'caseId':'030','examId':row.get('M','未匹配'),'date':row.get('O',''),'findings':row.get('P',''),'diagnosis':row.get('Q',''),'sections':[],'referenceAnswers':{},'source':f"Sheet3 · 第{row['row']}行 · 序号30"}
meta.update(report)
(DATA/'case.json').write_text(json.dumps(meta,ensure_ascii=False),encoding='utf-8')
print('Prepared',dims,'target slice',target+1,'mask voxels',len(pts))
