"""Read-only laboratory data service. Run under the deploying user's account."""
import argparse,gzip,json,os,struct,threading,re
from urllib.parse import parse_qs, urlsplit
from zipfile import BadZipFile
from pathlib import Path
import exam
import rounds
import drills
import advanced_drills
import size_bank
import practice_review
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import numpy as np
import base64, urllib.request, urllib.error
from account_store import Store, DEFAULT_ROOT, ApiError
from account_http import AccountHandler
from case_catalog import DEFAULT_CASE_LIMIT, select_grouped_practice_cases, select_practice_cases
from case_reports import DEFAULT_DATA_ROOT, B203_GRADING_POLICY, B203_WORKBOOK, read_b203_reports, read_original_reports
from practice_api import submit as submit_practice, download as download_practice, frame as practice_frame

ROOT=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument('--data-root',default=os.environ.get('DATA_ROOT', DEFAULT_DATA_ROOT))
parser.add_argument('--host',default='0.0.0.0')
parser.add_argument('--port',type=int,default=18765)
parser.add_argument('--case-limit',type=int,default=DEFAULT_CASE_LIMIT,
                    help='默认 30 启用分级训练，其他值切换为旧版自由练习')
parser.add_argument('--sam-api-url',default='http://127.0.0.1:8766')
parser.add_argument('--practice-output-root',default='/data5/zhangzhixuan/Med3DVLM/practice_records')
parser.add_argument('--user-data-root',default=DEFAULT_ROOT)
parser.add_argument('--build-size-drills',action='store_true',help='生成数目与尺寸真实病例题库后退出')
parser.add_argument('--build-drills', action='store_true', help='预生成专项题库后退出')
parser.add_argument('--build-advanced-drills', action='store_true', help='生成定位、强化及分级专项后退出')
parser.add_argument('--secure-cookie',action='store_true')
args=parser.parse_args(); DATA=Path(args.data_root).resolve()
if args.case_limit < 0:
 parser.error('--case-limit 必须大于或等于 0')
ROWS=read_original_reports(DATA)
def case_paths(cid):
 if not re.fullmatch(r'\d+',cid): raise ValueError('无效病例编号')
 p=DATA/'Pulm'/cid
 if not p.is_dir(): raise FileNotFoundError('病例不存在')
 return p,ROWS.get(cid,{})
# 原先从检查号定位 Word，并将表格解析为结构化报告。
# doc = DATA / '10月6日新一批报告' / (row.get('M', '') + '.docx')
# docSections = sections(doc)
B203_REPORTS = read_b203_reports(DATA)
if not (DATA / B203_WORKBOOK).is_file():
 print('缺少 B203 出题表，当前仅提供原始 Excel 报告', flush=True)
elif not (DATA / B203_GRADING_POLICY).is_file():
 print('B203 出题表目录缺少评分配置，网页仅按完成度计分', flush=True)
cache={}; lock=threading.Lock()
def load(cid, *, for_drill=False):
 with lock:
  if not for_drill and cid in cache: return cache[cid]
  p,row=case_paths(cid)
  with gzip.open(p/(cid+'.nii.gz'),'rb') as f: raw=f.read(348) if for_drill else f.read()
  e='<' if struct.unpack('<i',raw[:4])[0]==348 else '>'
  if struct.unpack(e+'i',raw[:4])[0]!=348: raise ValueError('仅支持NIfTI-1')
  dims=struct.unpack(e+'8h',raw[40:56])[1:4]; spacing=struct.unpack(e+'8f',raw[76:108])[1:4]
  typ=struct.unpack(e+'h',raw[70:72])[0]; dtype={2:'u1',4:'i2',8:'i4',16:'f4',64:'f8',512:'u2'}[typ]
  off=int(struct.unpack(e+'f',raw[108:112])[0]); slope,inter=struct.unpack(e+'2f',raw[112:120]); slope=slope or 1
  if not for_drill:ct=np.frombuffer(raw,dtype=e+dtype,count=int(np.prod(dims)),offset=off).astype(np.float32)*(slope)+inter
  # Display native axial grid; validate segmentation geometry before overlay.
  mp=p/(cid+'.seg.nrrd'); mask=np.zeros(int(np.prod(dims)),dtype=np.uint8); labels=[]; warning=''
  if mp.exists():
   data=mp.read_bytes(); split=b'\n\n' if b'\n\n' in data else b'\r\n\r\n'; h,payload=data.split(split,1); h=h.decode(); fields={}
   for line in h.splitlines():
    if ':' in line and not line.startswith('#'):
     k,v=line.split(':',1); fields[k]=v.strip()
   shape=tuple(map(int,fields['sizes'].split()))
   if shape!=dims or fields.get('type') not in ('unsigned char','uchar','uint8'): warning='标签网格或类型暂不支持，未叠加'
   else:
    candidate=np.frombuffer(gzip.decompress(payload) if fields.get('encoding')=='gzip' else payload,dtype=np.uint8)
    # Slicer uses LPS; NIfTI sform uses RAS. Reject unverified geometry.
    sform=struct.unpack(e+'h',raw[254:256])[0]
    directions=re.findall(r'\(([^)]+)\)',fields.get('space directions',''))
    origin=[float(v) for v in fields.get('space origin','(0,0,0)').strip('()').split(',')]
    affine=np.array(struct.unpack(e+'12f',raw[280:328])).reshape(3,4)
    seg=np.array([[float(v) for v in d.split(',')] for d in directions]).T
    if fields.get('space')=='left-posterior-superior': seg[:2]*=-1; origin=np.array(origin)*[-1,-1,1]
    if sform and seg.shape==(3,3) and np.allclose(seg,affine[:,:3],atol=.001) and np.allclose(origin,affine[:,3],atol=.01) and candidate.size==mask.size:
     mask=candidate; labels=[int(n) for n in np.unique(mask) if n]
    else: warning='标签与CT空间坐标未通过校验，未叠加'
  z=mask.reshape(dims[::-1]); counts=np.count_nonzero(z,axis=(1,2)); target=int(np.argmax(counts)) if counts.any() else dims[2]//2
  display_affine=np.array(struct.unpack(e+'12f',raw[280:328])).reshape(3,4)[:,:3]
  diag=np.diag(display_affine)
  axial=bool(struct.unpack(e+'h',raw[254:256])[0] and np.all(np.abs(diag)>1e-5) and np.allclose(display_affine,np.diag(diag),atol=1e-4))
  display_geometry={'flipX':bool(axial and diag[0]>0),'flipY':bool(axial and diag[1]>0),'reverseZ':bool(axial and diag[2]>0),'verified':axial}
  if for_drill:
   if not labels:raise ValueError(f'病例 {cid} 无有效 SEG：{warning}')
   plane=dims[0]*dims[1]; fmt=np.dtype(e+dtype)
   with gzip.open(p/(cid+'.nii.gz'),'rb') as f:
    def read_frame(i):
     f.seek(off+i*plane*fmt.itemsize)
     frame=np.frombuffer(f.read(plane*fmt.itemsize),dtype=fmt).reshape(dims[1],dims[0])
     return np.clip(frame.astype(np.float32)*slope+inter,-32768,32767).astype('<i2')
    if callable(for_drill):return for_drill(z,counts,spacing,display_geometry,read_frame)
    frames=None
    if for_drill=='location':
     frames=advanced_drills.stack(read_frame,target,dims[2],display_geometry)
    pair=drills.render(read_frame(target),z[target],display_geometry)
    return pair if for_drill is True else (*pair,frames)
  meta={'caseId':cid,'examId':row.get('M','未匹配'),'patientAge':row.get('H','').strip(),'patientSex':row.get('D','').strip(),'dims':dims,'spacing':spacing,'target':target,'maskVoxels':int(np.count_nonzero(mask)),'labelCount':len(labels),'labels':labels,'hasMask':bool(labels),'warning':warning,'sections':[],'structuredSource':'','referenceAnswers':{},'findings':row.get('P','未找到Excel影像所见'),'diagnosis':row.get('Q','未找到Excel诊断意见'),'source':'Sheet3 · 第'+str(row.get('row','?'))+'行 · 序号'+cid,'excelRow':row.get('row','?'),'orientationVerified':axial,'displayGeometry':display_geometry}
  meta.update(B203_REPORTS.get(cid, {}))
  result={'meta':meta,'ct':gzip.compress(np.clip(ct,-32768,32767).astype('<i2').tobytes(),compresslevel=1),'mask':gzip.compress(mask.tobytes(),compresslevel=1)}
  cache.clear();cache[cid]=result;return result
def eligible_reports():
 return {cid:r for cid,r in B203_REPORTS.items() if (DATA/'Pulm'/cid/(cid+'.nii.gz')).is_file()}

if args.build_drills or args.build_advanced_drills or args.build_size_drills:
 course=rounds.Course(None,eligible_reports(),args.practice_output_root)
 if args.build_size_drills:
  size_bank.build(DATA,course,lambda cid,f:load(cid,for_drill=f))
 if args.build_drills:
  drills.build(DATA/drills.BANK,course,lambda cid:load(cid,for_drill=True))
 if args.build_advanced_drills:
  advanced_drills.build(DATA,course,lambda cid,stack:load(cid,for_drill='location' if stack else 'single'))
 raise SystemExit(0)

class BaseHandler(SimpleHTTPRequestHandler):
 protocol_version='HTTP/1.1'
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT),**kw)
 def do_GET(self):
  path=self.path.split('?',1)[0]
  try:
   if path=='/data/teaching-grading-policy.js':
    policy=DATA/B203_GRADING_POLICY
    if not policy.is_file():return self.send_error(404)
    return self.send_bytes(policy.read_bytes(),'application/javascript; charset=utf-8')
   learning=re.fullmatch(r'/api/learning/imaging-basics-v3/(questions\.json|(?:images|answers)/[NLQ]\d{2}\.png)',path)
   if learning:
    bank_root=(DATA/'imaging-basics-v3').resolve()
    resource=(bank_root/learning.group(1)).resolve()
    if not resource.is_relative_to(bank_root) or not resource.is_file():
     return self.send_json({'error':'学习题库资源尚未配置，请检查数据根目录下的 imaging-basics-v3。'},404)
    mime='application/json; charset=utf-8' if resource.suffix=='.json' else 'image/png'
    return self.send_bytes(resource.read_bytes(),mime)
   if path=='/api/sam/health':return self.sam_request('GET','/health')
   archive=re.fullmatch(r'/api/practice/submissions/([^/]+)/download',path)
   if archive:return self.send_bytes(download_practice(args.practice_output_root,archive.group(1)),'application/zip')
   course=getattr(self,'course',None)
   if course and (path=='/api/rounds/drill' or path.startswith('/api/rounds/drill/')):
    banks=self.drill_banks
    if not banks:raise ApiError('专项题库尚未就绪，请联系管理员生成题库',503)
    if path=='/api/rounds/drill':
     field=parse_qs(urlsplit(self.path).query).get('field',['density'])[0]
     bank=next((b for b in banks if field in b['groups']),None)
     if not bank:raise ApiError('请选择专项')
     key=f"learning:drills:{bank['version']}:{field}"
     progress=self.store.get_progress(self.user,key)
     return self.send_json(dict(version=bank['version'],categories=[c for b in banks for c in b['categories']],
                                key=key,progress=progress,**bank['groups'][field]))
    match=re.fullmatch('/api/rounds/drill/([a-f0-9]{16})/([0-9]{2}-[0-9]{2})[.](png|json)',path)
    bank=match and next((b for b in banks if b['version']==match[1]),None)
    if not bank or match[2] not in bank['images']:
     raise ApiError('题图不存在，请刷新题库',404)
    if match[3]=='json':
     if match[2] not in bank.get('stacks',{}):raise ApiError('序列不存在',404)
     return self.send_bytes(advanced_drills.read_stack(bank,match[2]),'application/json')
    return self.send_bytes(bank['images'][match[2]],'image/png')
   if path=='/api/cases':
    if course:return self.send_json(course.catalog(self.user))
    # 原先列出 Pulm 中所有有 CT 的病例，并追加个人上传的影像。
    # cases=[]
    # for p in (DATA/'Pulm').iterdir():
    #  if p.is_dir() and p.name.isdigit() and (p/(p.name+'.nii.gz')).is_file():
    #   r=ROWS.get(p.name,{})
    #   cases.append({'id':p.name,'examId':r.get('M','未匹配'),'hasStructuredReport':p.name in B203_REPORTS,'hasMask':(p/(p.name+'.seg.nrrd')).is_file(),'hasReport':bool(r.get('P'))})
    # with self.store.db() as db:
    #  imports=db.execute("SELECT id,name FROM resources WHERE user_id=? AND kind='upload'",(self.user['id'],)).fetchall()
    # return self.send_json({'server':'70服务器','cases':sorted(cases,key=lambda c:int(c['id']))+[{'id':r['id'],'name':r['name'],'examId':r['name'],'hasMask':False,'hasStructuredReport':False,'hasReport':False} for r in imports]})
    eligible={}
    for cid, report in B203_REPORTS.items():
     p=DATA/'Pulm'/cid
     if not (p/(cid+'.nii.gz')).is_file() or not (p/(cid+'.seg.nrrd')).is_file():
      continue
     eligible[cid]=report
    cases=[]
    practice={cid:r for cid,r in eligible.items() if not exam.is_exam_case(cid)}
    if args.case_limit == DEFAULT_CASE_LIMIT:
     selected=select_grouped_practice_cases(practice)
    else:
     selected=[(cid,difficulty,None) for cid,difficulty in select_practice_cases(practice,args.case_limit)]
    for cid, difficulty, mode in selected:
     if mode=='innovation' and not rounds.SAM_ENABLED:mode='application'
     row=ROWS.get(cid,{})
     cases.append({'id':cid,'examId':row.get('M','未匹配'),'hasStructuredReport':True,
                   'hasMask':True,'hasReport':bool(row.get('P')),'difficulty':difficulty,'practiceMode':mode})
    return self.send_json({'server':'70服务器','samEnabled':rounds.SAM_ENABLED,'cases':cases+exam.catalog(eligible)})
   match=re.fullmatch(r'/api/cases/(\d+|upload_[0-9a-f]{32})/(meta|ct|mask)',path)
   if match:
    cid,kind=match.groups()
    role=course.authorize(self.case_reader(cid),cid,practice=kind=='mask') if course else None
    if kind=='mask':exam.practice_only(cid)
    result=self.load_case(cid)
    if kind=='meta':
     if role in ('exam','check','review'):
      meta=result['meta']
      return self.send_json({**{k:meta[k] for k in exam.PUBLIC_FIELDS if k in meta},
                             'exam':True,'examId':'考核病例' if role!='exam' else '考试病例',
                             'check':role!='exam','retake':role=='review'})
     if exam.is_exam_case(cid):return self.send_json(exam.public_metadata(result['meta'],self.store,self.user,cid))
     return self.send_json(result['meta'])
    return self.send_bytes(result[kind],'application/octet-stream')
   if path.startswith('/api/'):return self.send_error(404)
   # Serve only UI resources. No arbitrary directory listings or dataset paths.
   allowed={'/accounts.js','/accounts.css','/account-workspace.js','/','/index.html','/style.css','/game.css','/app.js','/game.js','/result-provider.js','/cases.js','/demo-tour.js','/demo-tour.css','/exam.js','/exam.css','/localization.js','/teaching.js','/teaching.css','/measurement.js','/cartoon.js','/cartoon.css','/assets/imed-ilr.svg','/assets/lab-emblem.png','/assets/eilr-logo.png','/practice.js','/practice.css','/image-info.js','/learning.js','/learning-bank.js','/learning.css'}
   allowed.update({'/size-view.js','/drills.js','/drills.css','/practice-review.js','/training-history.js','/rounds.js','/chapters.js','/rounds.css'})
   allowed.update(f'/assets/segment-atlas/{n:02}.jpg' for n in range(1,29))
   allowed.update({'/assets/segment-case.gif','/assets/report-ct-1.gif', '/assets/report-ct-2.gif', '/assets/report-ct-3.gif', '/assets/report-ct-4.gif', '/assets/report-ct-5.gif', '/assets/report-ct-6.jpg', '/assets/report-ct-7.jpg', '/assets/report-ct-8.gif', '/assets/report-ct-9.jpg', '/assets/report-ct-10.jpg', '/assets/report-ct-11.jpg', '/assets/report-ct-12.gif', '/assets/report-ct-13.gif', '/assets/report-ct-14.jpg', '/assets/report-ct-15.gif', '/assets/report-ct-16.gif', '/assets/report-ct-17.gif', '/assets/report-ct-18.jpg', '/assets/report-ct-19.jpg', '/assets/report-ct-20.jpg', '/assets/report-ct-21.jpg', '/assets/report-ct-22.gif', '/assets/report-ct-23.gif', '/assets/report-ct-24.jpg', '/assets/report-ct-25.jpg', '/assets/report-ct-26.gif', '/assets/report-ct-27.gif', '/assets/report-ct-28.gif'})
   if path not in allowed:return self.send_error(404)
   super().do_GET()
  except ApiError as ex:self.send_json({'error':str(ex)},ex.status)
  except (FileNotFoundError,ValueError,KeyError) as ex:self.send_json({'error':str(ex)},400)
  except Exception as ex:
   print(type(ex).__name__,str(ex),flush=True);self.send_json({'error':'病例读取失败，请查看服务日志'},500)
 def sam_request(self,method,path,data=None):
  try:
   request=urllib.request.Request(args.sam_api_url+path,data=json.dumps(data).encode() if data is not None else None,method=method,headers={'Content-Type':'application/json'})
   with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request,timeout=120) as response:
    body=response.read()
    if method=='POST' and path=='/sessions':self.store.own_resource(json.loads(body)['sessionId'],self.user,'sam')
    return self.send_bytes(body,'application/json')
  except urllib.error.HTTPError as ex:return self.send_bytes(ex.read(),'application/json',ex.code)
  except Exception:return self.send_json({'error':'SAM服务暂不可用，请检查独立服务后重试'},503)
 def do_POST(self):
  try:
   size=int(self.headers.get('Content-Length','0'))
   if not 0<size<=8*1024*1024:return self.send_json({'error':'请求体大小无效'},400)
   data=json.loads(self.rfile.read(size))
   path=self.path.split('?',1)[0]
   course=getattr(self,'course',None)
   if not rounds.SAM_ENABLED:
    if path.startswith('/api/sam/') or (path in ('/api/exams/submissions','/api/practice/submissions') and data.get('mode')=='innovation'):
     raise ApiError('当前未开放辅助分割',403)
   if course:
    if path=='/api/rounds/draw':return self.send_json(course.draw(self.user,data.get('level')))
    if path=='/api/rounds/finish':
     result=course.finish(self.user,data,self.load_case)
     if result.get('demoDone'):
      result['demoToken']=practice_review.begin_demo(self.user,data)
     return self.send_json(result)
    if path=='/api/exams/submissions':
     return self.send_json(course.assess(self.user,data,self.load_case))
    if path=='/api/practice/submissions':
     role=course.validate_mode(self.user,str(data.get('caseId','')),data.get('mode'),practice=True)
     if role=='demo':
      return self.send_json(submit_practice(data,self.load_case))
    if path=='/api/sam/sessions':
     course.validate_mode(self.user,str(data.get('caseId','')),'innovation')
    if path in ('/api/practice/review','/api/practice/ask'):
     course.authorize(self.user,str(data.get('caseId','')),practice=True)
   if path=='/api/exams/submissions':
    return self.send_json(exam.submit(data,self.load_case,self.store,self.user))
   if path=='/api/practice/ask':
    return self.send_json(practice_review.ask(data,self.store,self.user,self.load_case))
   if path=='/api/practice/review':
    return self.send_json(practice_review.generate(data,self.store,self.user,self.load_case,args.practice_output_root))
   if path=='/api/practice/submissions':
    exam.practice_only(data.get('caseId'))
    result=submit_practice(data,self.load_case,args.practice_output_root)
    self.store.own_resource(result['submissionId'],self.user,'submission')
    return self.send_json(result)
   if path=='/api/sam/sessions':
    result=self.load_case(str(data['caseId']))
    return self.sam_request('POST','/sessions',{'imagePng':base64.b64encode(practice_frame(result,data['sliceIndex'])).decode()})
   if re.fullmatch(r'/api/sam/sessions/[0-9a-f]{32}/predict',path):return self.sam_request('POST',path[len('/api/sam'):],data)
   return self.send_error(404)
  except ApiError as ex:self.send_json({'error':str(ex)},ex.status)
  except (ValueError,KeyError,TypeError,FileNotFoundError) as ex:self.send_json({'error':str(ex)},400)
  except Exception as ex:
   print(type(ex).__name__,str(ex),flush=True);self.send_json({'error':'提交失败，请查看服务日志'},500)
 def do_DELETE(self):
  if re.fullmatch(r'/api/sam/sessions/[0-9a-f]{32}',self.path):return self.sam_request('DELETE',self.path[len('/api/sam'):])
  self.send_error(404)
 def send_json(self,value,status=200):return self.send_bytes(json.dumps(value,ensure_ascii=False).encode(),'application/json; charset=utf-8',status)
 def send_bytes(self,b,mime,status=200):
  self.send_response(status);self.send_header('Content-Type',mime);self.send_header('Content-Length',str(len(b)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.end_headers();self.wfile.write(b)
class Handler(AccountHandler,BaseHandler):
 store=Store(args.user_data_root)
 secure_cookie=args.secure_cookie
 clinical_load=staticmethod(load)
 grade_preview=staticmethod(exam.preview_practice)

exam.open_store(Handler.store)
if args.case_limit == DEFAULT_CASE_LIMIT:
 eligible=eligible_reports()
 Handler.course=rounds.Course(Handler.store,eligible,args.practice_output_root)
 Handler.drill_banks=[]
 for flag,build in (('--build-drills',lambda:drills.load_bank(DATA/drills.BANK,Handler.course)),
                    ('--build-advanced-drills',lambda:advanced_drills.load(DATA,Handler.course)),
                    ('--build-size-drills',lambda:size_bank.load_bank(DATA/size_bank.BANK,Handler.course))):
  try:
   Handler.drill_banks.append(build())
  except (OSError,ValueError,KeyError,BadZipFile) as error:
   print('专项训练暂不可用，请运行 python remote_server.py',flag,error,flush=True)

print('Serving laboratory UI on port',args.port,'data',DATA,flush=True)
ThreadingHTTPServer((args.host,args.port),Handler).serve_forever()
